import type { Product } from '../types'

export interface PdfImage { data: Uint8Array; width: number; height: number }

/** Large selections use slightly smaller pictures (still about 180 dpi in print). */
const sizeFor = (count: number) => (count > 2000 ? { side: 150, quality: 0.72 } : { side: 220, quality: 0.85 })

async function fetchBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal })
      if (!res.ok) throw new Error(String(res.status))
      return await res.blob()
    } catch (e) {
      if (signal?.aborted || attempt === 2) throw e
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt))
    }
  }
}

/** jsPDF cannot embed WebP, so each picture is redrawn as JPEG. */
async function toJpeg(blob: Blob, side: number, quality: number): Promise<PdfImage> {
  const url = URL.createObjectURL(blob)
  const canvas = document.createElement('canvas')
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob>((ok, fail) =>
      canvas.toBlob((b) => (b ? ok(b) : fail(new Error('jpeg'))), 'image/jpeg', quality))
    return { data: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height }
  } finally {
    URL.revokeObjectURL(url)
    canvas.width = canvas.height = 0 // releases the bitmap at once on iOS
  }
}

/** Loads one batch of pictures; a failed one is simply absent from the result. */
export function createImageLoader(total: number, signal?: AbortSignal) {
  const { side, quality } = sizeFor(total)
  return async (batch: Product[]) => {
    const out = new Map<string, PdfImage>()
    await Promise.all([...new Set(batch.flatMap((p) => p.image ?? []))].map(async (url) => {
      try {
        out.set(url, await toJpeg(await fetchBlob(url, signal), side, quality))
      } catch (e) {
        if (signal?.aborted) throw e
      }
    }))
    return out
  }
}

/** Draws text the built-in PDF fonts lack (Arabic) with the browser's own fonts. */
export function textToImage(lines: string[], lineHeightMm: number, widthMm: number, sizeMm: number): PdfImage & { png: string } {
  const k = 12
  const canvas = document.createElement('canvas')
  canvas.width = widthMm * k
  canvas.height = lines.length * lineHeightMm * k
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#1f2937'
  ctx.font = `${sizeMm * k}px Helvetica, Arial, sans-serif`
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => ctx.fillText(l, 0, (i + 0.5) * lineHeightMm * k))
  return { data: new Uint8Array(), png: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}
