import { jsPDF } from 'jspdf'
import type { Product } from '../types'
import * as format from './format'
import { createImageLoader, textToImage, type PdfImage } from './pdfImages'

// jsPDF measures no-break spaces wrongly, which would shift right-aligned text.
const plain = (s: string) => s.replaceAll('\u00a0', ' ')
const formatCount = (n: number) => plain(format.formatCount(n))
const formatPrice = (n: number) => plain(format.formatPrice(n))
const plural = (...a: Parameters<typeof format.plural>) => plain(format.plural(...a))

export const PDF_FILENAME = 'Paramazar_Produits_a_Supprimer.pdf'

const W = 210, H = 297, M = 14
const TOP = 24, BOTTOM = H - 18
const GAP = 6, COL = (W - 2 * M - GAP) / 2
const IMG = 21, TEXT_X = IMG + 4, TEXT_W = COL - TEXT_X
const LINE = 3.6
const BATCH = 24

const GREEN = '#0f4c3a', GOLD = '#b48a3c', INK = '#1f2937', GREY = '#6b7280', RULE = '#e5e7eb'

export interface PdfOptions {
  products: Product[]
  catalogueSize: number
  date?: Date
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
  /** Replaceable so the layout can be tested outside a browser. */
  loadImages?: (batch: Product[]) => Promise<Map<string, PdfImage>>
}

export interface PdfResult { doc: jsPDF; pages: number; failedImages: number }

// Characters of the built-in PDF fonts (Windows-1252).
const PRINTABLE = /^[\x20-\x7e\u00a0-\u00ff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]*$/
const printable = (s: string) => s.replace(/′/g, "'").replace(/Α/g, 'A')

export async function buildPdf(o: PdfOptions): Promise<PdfResult> {
  const products = [...o.products].sort((a, b) => a.id - b.id)
  const total = products.length
  if (!total) throw new Error('Aucun produit sélectionné')
  const loadImages = o.loadImages ?? createImageLoader(total, o.signal)
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: false })
  doc.setProperties({ title: 'Liste des produits à supprimer', author: 'Paramazar by Hasna' })
  const date = (o.date ?? new Date()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  const font = (size: number, color: string, style: 'normal' | 'bold' = 'normal', family = 'helvetica') => {
    doc.setFont(family, style).setFontSize(size).setTextColor(color)
  }
  const rule = (y: number, color: string, width: number, x0 = M, x1 = W - M) =>
    void doc.setDrawColor(color).setLineWidth(width).line(x0, y, x1, y)

  // First page header
  font(26, GREEN, 'normal', 'times')
  doc.text('Paramazar by Hasna', M, 24)
  font(9, GREY)
  doc.text('Parapharmacie à Marrakech', M, 30)
  rule(35, GOLD, 0.6)
  font(17, GREEN, 'bold')
  doc.text('Liste des produits à supprimer', M, 46)
  font(10, INK)
  doc.text(`Document généré le ${date}`, M, 53)
  font(10, INK, 'bold')
  doc.text(`${plural(total, 'produit sélectionné', 'produits sélectionnés')} sur ${formatCount(o.catalogueSize)}`, W - M, 53, { align: 'right' })

  let y = 64
  let failedImages = 0

  const newPage = () => {
    doc.addPage()
    y = TOP
  }
  const heading = (title: string, note: string) => {
    font(12, GREEN, 'bold')
    doc.text(title, M, y)
    const x = M + doc.getTextWidth(title) + 3
    font(8.5, GREY)
    doc.text(note, x, y)
    rule(y + 2.2, GOLD, 0.35)
    y += 6.5
  }

  const categories = new Map<string, Product[]>()
  for (const p of products) {
    const group = categories.get(p.category)
    if (group) group.push(p)
    else categories.set(p.category, [p])
  }

  // Name and category wrap completely; nothing is truncated.
  const measure = (p: Product) => {
    font(8, INK)
    const name: string[] = doc.splitTextToSize(printable(p.name), TEXT_W - 3)
    font(7, GREY)
    const category: string[] = doc.splitTextToSize(p.category, TEXT_W - 3)
    return { p, name, category, height: Math.max(IMG, 4 + name.length * LINE + category.length * 3.1 + 5.5) }
  }

  const draw = (cell: ReturnType<typeof measure>, x: number, images: Map<string, PdfImage>) => {
    const { p, name, category } = cell
    const image = p.image ? images.get(p.image) : undefined
    if (image) {
      const k = IMG / Math.max(image.width, image.height)
      const w = image.width * k, h = image.height * k
      doc.addImage(image.data, 'JPEG', x + (IMG - w) / 2, y + (IMG - h) / 2, w, h, p.image!, 'NONE')
    } else {
      if (p.image) failedImages++
      doc.setFillColor('#f3f4f6').roundedRect(x, y, IMG, IMG, 1.5, 1.5, 'F')
      font(6.5, GREY)
      doc.text(p.image ? 'Photo indisponible' : 'Pas de photo', x + IMG / 2, y + IMG / 2 + 0.8, { align: 'center' })
    }
    const tx = x + TEXT_X
    let ty = y + 3
    font(8.5, GREEN, 'bold')
    doc.text(`N° ${p.id}`, tx, ty)
    ty += 4
    if (name.every((l) => PRINTABLE.test(l))) {
      font(8, INK)
      for (const l of name) { doc.text(l, tx, ty); ty += LINE }
    } else {
      const png = textToImage(name, LINE, TEXT_W, 2.8)
      doc.addImage(png.png, 'PNG', tx, ty - 2.8, TEXT_W, name.length * LINE, `name-${p.id}`, 'FAST')
      ty += name.length * LINE
    }
    font(7, GREY)
    for (const l of category) { doc.text(l, tx, ty); ty += 3.1 }
    font(8.5, INK, 'bold')
    doc.text(formatPrice(p.price), tx, ty + 0.8)
  }

  // Pictures are loaded and embedded batch by batch, then released.
  let done = 0
  for (const [category, group] of categories) {
    let started = false
    for (let i = 0; i < group.length; i += BATCH) {
      o.signal?.throwIfAborted()
      const batch = group.slice(i, i + BATCH)
      const images = await loadImages(batch)
      for (let j = 0; j < batch.length; j += 2) {
        const row = batch.slice(j, j + 2).map(measure)
        const height = Math.max(...row.map((c) => c.height))
        const needed = height + (started ? 0 : 9)
        if (y + needed > BOTTOM) {
          newPage()
          if (started) heading(category, '(suite)')
        }
        if (!started) {
          heading(category, plural(group.length, 'produit'))
          started = true
        }
        row.forEach((c, n) => draw(c, M + n * (COL + GAP), images))
        y += height + 2
        rule(y, RULE, 0.15)
        y += 3
      }
      done += batch.length
      o.onProgress?.(done, total)
      await new Promise((r) => setTimeout(r)) // let the page repaint
    }
    y += 5
  }

  // Summary
  if (y + 62 > BOTTOM) newPage()
  else y += 3
  font(15, GREEN, 'bold')
  doc.text('Récapitulatif', M, y)
  rule(y + 3, GOLD, 0.6)
  y += 10
  for (const [label, value] of [
    ['Produits dans le catalogue', o.catalogueSize],
    ['Produits à supprimer', total],
    ['Produits à garder', o.catalogueSize - total],
    ['Rubriques concernées', categories.size],
  ] as const) {
    font(10, INK)
    doc.text(label, M, y)
    font(10, INK, 'bold')
    doc.text(formatCount(value), W - M, y, { align: 'right' })
    rule(y + 2.2, RULE, 0.15)
    y += 7
  }
  y += 5
  const summaryHead = (suffix = '') => {
    font(10, GREEN, 'bold')
    doc.text(`Produits à supprimer par rubrique${suffix}`, M, y)
    y += 6.5
  }
  summaryHead()
  const rows = [...categories]
  for (let i = 0; i < rows.length; i += 2) {
    if (y > BOTTOM) { newPage(); summaryHead(' (suite)') }
    rows.slice(i, i + 2).forEach(([name, group], n) => {
      const x = M + n * (COL + GAP)
      font(8.5, INK)
      const width = doc.getTextWidth(name)
      if (width > COL - 12) doc.setFontSize((8.5 * (COL - 12)) / width) // long names stay on one line
      doc.text(name, x, y)
      font(8.5, INK, 'bold')
      doc.text(formatCount(group.length), x + COL, y, { align: 'right' })
      rule(y + 1.6, RULE, 0.15, x, x + COL)
    })
    y += 5.6
  }

  // Running header and page numbers, once the page count is known
  const pages = doc.getNumberOfPages()
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n)
    if (n > 1) {
      font(11, GREEN, 'normal', 'times')
      doc.text('Paramazar by Hasna', M, 13)
      font(8, GREY)
      doc.text('Liste des produits à supprimer', W - M, 13, { align: 'right' })
      rule(16, RULE, 0.2)
    }
    font(8, GREY)
    doc.text(date, M, H - 9)
    doc.text(`Page ${n} / ${pages}`, W - M, H - 9, { align: 'right' })
  }
  return { doc, pages, failedImages }
}

export async function downloadPdf(o: PdfOptions) {
  const { doc, pages, failedImages } = await buildPdf(o)
  const url = URL.createObjectURL(doc.output('blob'))
  const a = document.createElement('a')
  a.href = url
  a.download = PDF_FILENAME
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return { pages, failedImages }
}
