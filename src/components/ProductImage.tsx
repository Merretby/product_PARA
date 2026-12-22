import { useState } from 'react'
import type { Product } from '../types'

export function ProductImage({ product, className = '' }: { product: Product; className?: string }) {
  const [broken, setBroken] = useState(false)
  if (!product.image || broken) {
    return (
      <div className={`flex items-center justify-center rounded-lg bg-gray-100 p-1 text-center text-xs text-muted ${className}`}>
        {broken ? 'Photo indisponible' : 'Pas de photo'}
      </div>
    )
  }
  return (
    <img
      src={product.image} alt="" width={220} height={220} loading="lazy" decoding="async"
      onError={() => setBroken(true)} className={`object-contain ${className}`}
    />
  )
}
