#!/usr/bin/env python3
"""Independent check of the extraction (run after extract_catalogue.py).

Renders every PDF page, crops what a reader actually sees on each card and
compares it with the image file the catalogue assigns to that product number, and
with every other image on the page (the assigned one has to be the best match).
Also re-reads each card's text by position. Results go into the report.
"""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SCALE = 1.5


def squash(text):
    return re.sub(r"\s+", "", text)


def matches_at_full_size(page, item, thumbs):
    """Second look for near-identical pictures: native resolution, tolerant to a 2 px shift."""
    x0, y0, x1, y1 = item["bbox"]
    size = 220
    m = pymupdf.Matrix(size / (x1 - x0), size / (y1 - y0))
    pix = page.get_pixmap(matrix=m, clip=pymupdf.Rect(x0, y0, x1, y1), alpha=False)
    seen = Image.frombytes("RGB", (pix.width, pix.height), pix.samples).resize((size, size))
    seen = np.asarray(seen, float)[50:-4, 4:-4]

    def distance(im):
        a = np.asarray(im.resize((size, size)), float)
        return min(
            float(np.abs(seen - a[50 + dy:size - 4 + dy, 4 + dx:size - 4 + dx]).mean())
            for dy in range(-2, 3) for dx in range(-2, 3)
        )

    d = {name: distance(im) for name, im in thumbs.items()}
    own = d.pop(item["image"])
    # A rival that is no more than 0.5/255 closer is the same photo re-encoded.
    return own < 12 and own <= min(d.values(), default=999) + 0.5


def check(job):
    pdf, items = job
    doc, bad, scores = pymupdf.open(pdf), [], []
    pages = {}
    for it in items:
        pages.setdefault(it["page"], []).append(it)
    for number, group in pages.items():
        page = doc[number - 1]
        pix = page.get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), alpha=False)
        shot = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).astype(float)
        words = page.get_text("words")
        thumbs = {}
        for it in group:
            if it["hasImage"]:
                with Image.open(ROOT / "public" / it["image"].lstrip("/")) as im:
                    thumbs[it["image"]] = im.convert("RGB")
        for it in group:
            x0, y0, x1, y1 = it["rect"]
            inside = squash("".join(w[4] for w in words if x0 < (w[0] + w[2]) / 2 < x1 and y0 < (w[1] + w[3]) / 2 < y1))
            price = f"{it['price']:.2f}".replace(".", ",") + "Dhs"
            if str(it["id"]) not in inside or price not in inside:
                bad.append((it["id"], "numéro ou prix différent"))
            if it["id"] != 1313 and squash(it["name"]) not in inside:  # 1313 has Arabic glyph forms
                bad.append((it["id"], "nom différent"))
            if ("Pasdephoto" in inside) == it["hasImage"]:
                bad.append((it["id"], "présence de photo incohérente"))
            if not it["hasImage"]:
                continue
            bx = [round(v * SCALE) for v in it["bbox"]]
            seen = shot[bx[1]:bx[3], bx[0]:bx[2]]
            h, w = seen.shape[:2]
            keep = np.ones((h, w), bool)
            keep[: int(h * 0.2), : int(w * 0.3)] = False  # number badge overlaps this corner
            diffs = {
                name: float(np.abs(seen - np.asarray(im.resize((w, h), Image.BOX), float))[keep].mean())
                for name, im in thumbs.items()
            }
            # The assigned file must match, and match better than any other picture on the page.
            own = diffs.pop(it["image"])
            sure = own <= 12 and own < min(diffs.values(), default=999)
            scores.append((own, sure or matches_at_full_size(page, it, thumbs), it["id"]))
    return bad, scores


def write_markdown(r, products):
    v, m = r["verification"], r["manualCheck"]
    name = lambda i: f"n° {i} {products[i]['name']}"
    lines = [
        "# Rapport d'extraction", "", f"Source : `{r['source']}` ({r['pages']} pages)", "",
        "| Contrôle | Résultat |", "|---|---|",
        f"| Produits extraits / attendus | {r['productsExtracted']} / {r['productsExpected']} |",
        f"| Rubriques extraites / attendues | {r['categoriesExtracted']} / {r['categoriesExpected']} |",
        f"| Produits avec image | {r['productsWithImage']} |",
        f"| Produits « Pas de photo » | {r['productsWithoutImage']} |",
        f"| Fichiers image uniques | {r['uniqueImageFiles']} ({r['imageBytes'] / 1e6:.1f} Mo) |",
        f"| Erreurs d'extraction | {len(r['errors'])} |",
        f"| Fiches relues (numéro, nom, prix) | {v['cardsChecked']}, {len(v['textMismatches'])} écart(s) |",
        f"| Images comparées au rendu du PDF | {v['imagesCompared']}, {len(v['imageMismatches'])} écart(s) |",
        "", "## À vérifier à la main", "",
        "Ces points viennent du PDF lui-même ; l'extraction y est fidèle.", "",
        f"### Même photo pour plusieurs produits ({len(m['sharedImages'])} groupes)", "",
        *["- " + " / ".join(name(i) for i in g) for g in m["sharedImages"]],
        "", f"### Photos presque blanches ({len(m['nearlyBlankImages'])})", "",
        *["- " + name(i) for i in m["nearlyBlankImages"]],
        "", f"### Noms déjà coupés dans le PDF ({len(m['truncatedNames'])})", "",
        *["- " + name(i) for i in m["truncatedNames"]],
        "", f"## Produits sans photo ({len(r['withoutImage'])})", "",
        *["- " + name(i) for i in r["withoutImage"]], "",
        *(["## Erreurs", ""] + ["- " + e for e in r["errors"]] if r["errors"] else []),
    ]
    (ROOT / "reports/extraction-report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    layout = {p["id"]: p for p in json.loads((ROOT / "scripts/.cache/layout.json").read_text())}
    products = json.loads((ROOT / "public/data/products.json").read_text(encoding="utf-8"))
    items = [{**layout[p["id"]], **p} for p in products]
    jobs = [(sys.argv[1], items[i:i + 300]) for i in range(0, len(items), 300)]
    bad, scores = [], []
    with ProcessPoolExecutor(8) as pool:
        for b, s in pool.map(check, jobs):
            bad += b
            scores += s
    scores.sort(reverse=True)
    mismatched = [i for d, best, i in scores if not best]
    path = ROOT / "reports/extraction-report.json"
    report = json.loads(path.read_text(encoding="utf-8"))
    report["verification"] = {
        "cardsChecked": len(items), "imagesCompared": len(scores),
        "textMismatches": bad, "imageMismatches": mismatched,
        "worstPixelDifference": round(scores[0][0], 2),
    }
    path.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    write_markdown(report, {p["id"]: p for p in products})
    print(json.dumps(report["verification"], ensure_ascii=False, indent=1))
    print("worst:", [(round(d, 1), i) for d, _, i in scores[:12]], "median:", round(scores[len(scores) // 2][0], 2))
    sys.exit(bool(bad or mismatched))


if __name__ == "__main__":
    main()
