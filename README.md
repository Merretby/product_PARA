# Paramazar by Hasna – Sélection des produits

Static website where the client marks the products to remove from the shop, then downloads a PDF of them.
No backend, account or database: the selection lives in the browser's LocalStorage.

## Run

```bash
npm install
npm run dev
```

`npm run build` writes the static site to `dist/`.

## Rebuild the catalogue from the PDF

The source PDF is not stored in the repository.

```bash
python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python scripts/extract_catalogue.py path/to/Paramazar-selection-produits-photos.pdf
.venv/bin/python scripts/verify_catalogue.py path/to/Paramazar-selection-produits-photos.pdf
```

- `extract_catalogue.py` writes `public/data/*.json` and `public/products/*.webp`. Text and images are matched by
  the card that contains them on the page, then checked against the PDF's own index.
- `verify_catalogue.py` renders the PDF and compares every card with the extracted data. It exits with an error on any
  mismatch and writes `reports/extraction-report.md`.
- `brand` is derived from the first words of each name, because the PDF has no brand field.
- Products with an identical photo share one file.

## Test

```bash
npm test
npm run build && npx vite preview --port 4173
node tests/browser.mjs desktop   # or mobile, large (1,500 products), all (12,779)
```

The browser tests need Google Chrome.

## Deploy

`vercel.json` is ready: import the repository in Vercel, or run `npx vercel --prod --archive=tgz` (the archive avoids upload limits with 12,000+ files). `noindex` keeps the site out of
search engines, but anyone with the link can open it.
