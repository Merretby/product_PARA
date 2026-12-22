const NBSP = '\u00a0'

/** 12779 -> "12 779". Plain no-break spaces, so the PDF fonts can draw them too. */
export const formatCount = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, NBSP)

export function formatPrice(price: number) {
  const [whole, cents] = price.toFixed(2).split('.')
  return `${formatCount(Number(whole))},${cents}${NBSP}MAD`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${formatCount(n)}${NBSP}${n > 1 ? many : one}`

/** Share of the catalogue, without rounding a real selection down to 0 %. */
export function formatShare(part: number, total: number) {
  const pct = total ? (part / total) * 100 : 0
  if (pct > 0 && pct < 0.1) return `moins de 0,1${NBSP}%`
  return `${pct.toFixed(pct > 0 && pct < 10 ? 1 : 0).replace('.', ',')}${NBSP}%`
}
