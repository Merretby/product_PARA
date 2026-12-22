#!/usr/bin/env python3
"""Extract the Paramazar catalogue from the source PDF.

    python scripts/extract_catalogue.py path/to/Paramazar-selection-produits-photos.pdf

Every product is one bordered card. Text and images are attached to a card
because they lie inside its rectangle; extraction order is never relied upon.
The index at the front of the PDF is parsed separately and used as a check.
"""
import argparse
import hashlib
import io
import json
import re
import unicodedata
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WEBP_QUALITY = 82

# (font size, colour) identifies the role of each piece of text.
ROLES = {
    (6.5, 0xFFFFFF): "number",
    (6.6, 0x111827): "name",
    (7.5, 0x1F2937): "price",
    (7.0, 0x9CA3AF): "no_photo",
    (12.0, 0x0F4C3A): "category",
    (8.0, 0x6B7280): "category_info",
}
INDEX_RANGE = re.compile(r"^n° (\d+) – (\d+)$")
HEADER_INFO = re.compile(r"^(\d+) produits? · n° (\d+) – (\d+)$")
PRICE = re.compile(r"^(\d{1,3}(?: \d{3})*),(\d{2}) Dhs$")


def clean(text):
    """Collapse spaces; turn Arabic presentation glyphs back into letters."""
    text = "".join(
        unicodedata.normalize("NFKC", c) if "\ufb50" <= c <= "\ufeff" else c for c in text
    )
    return re.sub(r"\s+", " ", text.replace("\u00a0", " ")).strip()


def spans_of(page):
    for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"]:
        for line in block.get("lines", []):
            yield from line["spans"]


def join_name(spans):
    """Rebuild a wrapped name. A line ending in a hyphen/slash was split inside a word."""
    rows = []
    for s in sorted(spans, key=lambda s: s["origin"][1]):
        if rows and abs(rows[-1][0]["origin"][1] - s["origin"][1]) < 2.5:
            rows[-1].append(s)
        else:
            rows.append([s])
    name = ""
    for row in rows:
        latin = sorted((s for s in row if s["font"] != "DejaVuSans"), key=lambda s: s["bbox"][0])
        arabic = sorted((s for s in row if s["font"] == "DejaVuSans"), key=lambda s: -s["bbox"][0])
        text = clean("".join(s["text"] for s in latin))
        if arabic:
            text = clean(text + " " + " ".join(clean(s["text"]) for s in arabic))
        glue = "" if re.search(r"\S[-/]$", name) else " "
        name = (name + glue + text) if name else text
    return name, len(rows)


def parse_pages(job):
    pdf, first, last, out = job
    doc = pymupdf.open(pdf)
    events, errors = [], []
    for pno in range(first, last):
        page = doc[pno]
        spans = [(ROLES.get((round(s["size"], 1), s["color"])), s) for s in spans_of(page)]
        if not any(role == "number" for role, _ in spans):
            continue
        # Card borders are the only large stroked shapes on a product page.
        cards = [
            {"rect": d["rect"], "number": [], "name": [], "price": [], "no_photo": [], "images": []}
            for d in page.get_drawings()
            if d["type"] == "s" and d["rect"].width > 90 and d["rect"].height > 90
        ]

        def card_at(box):
            x, y = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
            hits = [c for c in cards if c["rect"].contains(pymupdf.Point(x, y))]
            return hits[0] if len(hits) == 1 else None

        for role, s in spans:
            if role == "category":
                events.append((pno, s["bbox"][1], 0, "category", clean(s["text"])))
            elif role == "category_info" and HEADER_INFO.match(clean(s["text"])):
                info = [int(v) for v in HEADER_INFO.match(clean(s["text"])).groups()]
                events.append((pno, s["bbox"][1], 0, "info", info))
            elif role in ("number", "name", "price", "no_photo"):
                card = card_at(s["bbox"])
                if card is None:
                    errors.append(f"page {pno + 1}: texte hors carte {s['text']!r}")
                else:
                    card[role].append(s)
        for im in page.get_image_info(xrefs=True):
            card = card_at(im["bbox"])
            if card is None:
                errors.append(f"page {pno + 1}: image hors carte (xref {im['xref']})")
            else:
                card["images"].append(im)

        for c in cards:
            where = f"page {pno + 1}, carte ({c['rect'].x0:.0f},{c['rect'].y0:.0f})"
            if len(c["number"]) != 1 or len(c["price"]) != 1 or not c["name"]:
                errors.append(f"{where}: numéro, prix ou nom manquant/en double")
                continue
            price = PRICE.match(clean(c["price"][0]["text"]))
            if not price:
                errors.append(f"{where}: prix illisible {c['price'][0]['text']!r}")
                continue
            if len(c["images"]) + len(c["no_photo"]) != 1:
                errors.append(f"{where}: {len(c['images'])} image(s), {len(c['no_photo'])} mention(s) « Pas de photo »")
            pid = int(clean(c["number"][0]["text"]))
            name, lines = join_name(c["name"])
            item = {
                "id": pid, "name": name, "lines": lines, "page": pno + 1,
                "price": float(price[1].replace(" ", "") + "." + price[2]),
                "image": None, "rect": [round(v, 2) for v in c["rect"]],
            }
            if c["images"]:
                im = c["images"][0]
                data = doc.extract_image(im["xref"])["image"]
                picture = Image.open(io.BytesIO(data)).convert("RGB")
                item["image"] = hashlib.sha1(picture.tobytes()).hexdigest()
                item["bbox"] = [round(v, 2) for v in im["bbox"]]
                item["spread"] = round(float(np.asarray(picture.convert("L")).std()), 2)
                target = Path(out) / f"{pid}.webp"
                picture.save(target, "WEBP", quality=WEBP_QUALITY, method=6)
            events.append((pno, c["rect"].y0, c["rect"].x0, "product", item))
    return events, errors


def parse_index(doc):
    """Category table at the front: name | count | n° first – last."""
    index = []
    for page in doc:
        spans = list(spans_of(page))
        if any(ROLES.get((round(s["size"], 1), s["color"])) == "number" for s in spans):
            break
        rows = defaultdict(list)
        for s in spans:
            if round(s["size"], 1) == 8.5 and s["color"] == 0x1F2937:
                rows[round(s["origin"][1])].append(s)
        for _, row in sorted(rows.items()):
            row.sort(key=lambda s: s["bbox"][0])
            m = INDEX_RANGE.match(clean(row[-1]["text"]))
            if m and len(row) >= 3:
                index.append({
                    "name": clean("".join(s["text"] for s in row[:-2])),
                    "count": int(clean(row[-2]["text"]).replace(" ", "")),
                    "first": int(m[1]), "last": int(m[2]),
                })
    return index


def derive_brands(products):
    """The PDF has no brand field, but names start with the brand.

    Take the first word, and lengthen it while (almost) every product sharing
    the prefix continues with the same word. Groups under 2 products get none.
    """
    words = {p["id"]: p["name"].upper().split() for p in products}
    counts = Counter(tuple(w[:n]) for w in words.values() for n in range(1, 6))
    weak = {"LA", "LE", "LES", "L", "DR", "DR.", "THE", "A", "O", "BIO", "LABORATOIRE", "LABORATOIRES"}
    # Descriptive words that follow a brand but are never part of it.
    generic = set("""OFFRE COFFRET PACK DENTIFRICE COLORATION COLOR HUILE EAU MASK INFUSION PROTEIN MADAGASCAR
        CREME GEL LAIT SERUM SHAMPOING SHAMPOOING SAVON SPRAY BROSSE BIBERON MINI EPTA ET + THERMALE""".split())
    brands = {}
    for pid, w in words.items():
        n = 1
        while n < min(5, len(w) - 1) and w[n] not in generic:
            here, longer = counts[tuple(w[:n])], counts[tuple(w[: n + 1])]
            if longer >= 3 and (longer >= 0.85 * here or w[n - 1] in weak):
                n += 1
            else:
                break
        brand = " ".join(w[:n])
        ok = counts[tuple(w[:n])] >= 2 and re.search(r"[^\W\d_]{2}", brand) and w[n - 1] not in weak
        brands[pid] = brand if ok else None
    return brands


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()
    data_dir, img_dir = ROOT / "public/data", ROOT / "public/products"
    data_dir.mkdir(parents=True, exist_ok=True)
    img_dir.mkdir(parents=True, exist_ok=True)
    (ROOT / "reports").mkdir(exist_ok=True)
    for old in img_dir.glob("*.webp"):
        old.unlink()

    doc = pymupdf.open(args.pdf)
    index, pages = parse_index(doc), len(doc)
    jobs = [(args.pdf, i, min(i + 12, pages), str(img_dir)) for i in range(0, pages, 12)]
    events, errors = [], []
    with ProcessPoolExecutor(args.workers) as pool:
        for ev, er in pool.map(parse_pages, jobs):
            events += ev
            errors += er

    # Reading order: page, then vertical position, then column.
    events.sort(key=lambda e: (e[0], round(e[1]), e[2]))
    category, headers, raw = None, [], []
    for *_, kind, value in events:
        if kind == "category":
            category = value
            headers.append({"name": value})
        elif kind == "info":
            headers[-1]["info"] = value
        else:
            value["category"] = category
            raw.append(value)

    ids = [p["id"] for p in raw]
    expected = sum(c["count"] for c in index)
    missing = sorted(set(range(1, expected + 1)) - set(ids))
    duplicated = [i for i, n in Counter(ids).items() if n > 1]
    if missing:
        errors.append(f"numéros absents: {missing}")
    if duplicated:
        errors.append(f"numéros en double: {duplicated}")
    if ids != sorted(ids):
        errors.append("les numéros ne suivent pas l'ordre de lecture")
    by_cat = defaultdict(list)
    for p in raw:
        by_cat[p["category"]].append(p["id"])
    for c in index:
        if by_cat[c["name"]] != list(range(c["first"], c["last"] + 1)) or len(by_cat[c["name"]]) != c["count"]:
            errors.append(f"rubrique {c['name']!r}: contenu différent de l'index du PDF")
    if [(h["name"], h.get("info")) for h in headers] != [(c["name"], [c["count"], c["first"], c["last"]]) for c in index]:
        errors.append("les titres de rubriques diffèrent de l'index du PDF")

    # Identical pictures are stored once, under the lowest product number.
    owner, shared = {}, defaultdict(list)
    for p in raw:
        if p["image"]:
            shared[p["image"]].append(p["id"])
            if owner.setdefault(p["image"], p["id"]) != p["id"]:
                (img_dir / f"{p['id']}.webp").unlink()
    brands = derive_brands(raw)
    products = [{
        "id": p["id"], "name": p["name"], "price": p["price"], "category": p["category"],
        "brand": brands[p["id"]],
        "image": f"/products/{owner[p['image']]}.webp" if p["image"] else None,
        "hasImage": bool(p["image"]),
    } for p in raw]

    with open(data_dir / "products.json", "w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in products) + "\n]\n")
    categories = [{"id": i + 1, "name": c["name"], "count": c["count"], "firstId": c["first"], "lastId": c["last"]}
                  for i, c in enumerate(index)]
    (data_dir / "categories.json").write_text(json.dumps(categories, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    files = list(img_dir.glob("*.webp"))
    report = {
        "source": Path(args.pdf).name, "pages": pages,
        "productsExpected": expected, "productsExtracted": len(products),
        "categoriesExpected": len(index), "categoriesExtracted": len(headers),
        "productsWithImage": sum(p["hasImage"] for p in products),
        "productsWithoutImage": sum(not p["hasImage"] for p in products),
        "uniqueImageFiles": len(files), "imageBytes": sum(f.stat().st_size for f in files),
        "errors": errors,
        "manualCheck": {
            "nearlyBlankImages": [p["id"] for p in raw if p["image"] and p["spread"] < 6],
            "sharedImages": [v for v in shared.values() if len(v) > 1],
            "zeroPrice": [p["id"] for p in raw if p["price"] <= 0],
            "truncatedNames": [p["id"] for p in raw if p["name"].endswith(("...", "…"))],
        },
        "withoutImage": [p["id"] for p in products if not p["hasImage"]],
    }
    (ROOT / "reports/extraction-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    # Card geometry, only needed by verify_catalogue.py.
    cache = ROOT / "scripts/.cache"
    cache.mkdir(exist_ok=True)
    (cache / "layout.json").write_text(json.dumps([{k: p.get(k) for k in ("id", "page", "bbox", "rect", "lines")} for p in raw]))
    print(json.dumps({k: v for k, v in report.items() if k not in ("manualCheck", "withoutImage")}, ensure_ascii=False, indent=1))
    print({k: (len(v), v[:12]) for k, v in report["manualCheck"].items()})


if __name__ == "__main__":
    main()
