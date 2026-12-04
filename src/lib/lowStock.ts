import { FirestoreProductDoc, FirestoreProductVariant } from '../types';

export const DEFAULT_LOW_STOCK_THRESHOLD = 3;

export interface LowStockVariantEntry {
  product: FirestoreProductDoc;
  variant: FirestoreProductVariant;
  variantLabel: string;
  stock: number;
}

export function normalizeLowStockThreshold(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.round(value));
  }
  return DEFAULT_LOW_STOCK_THRESHOLD;
}

export function getLowStockVariants(
  products: FirestoreProductDoc[],
  threshold: number
): LowStockVariantEntry[] {
  const safeThreshold = normalizeLowStockThreshold(threshold);
  const flagged: LowStockVariantEntry[] = [];

  for (const product of products) {
    if (!product.active) continue;
    for (const variant of product.variants ?? []) {
      const stock = Number(variant.stock ?? 0);
      if (stock <= safeThreshold) {
        const parts = [variant.size?.trim(), variant.color?.trim()].filter(Boolean);
        flagged.push({
          product,
          variant,
          variantLabel: parts.length > 0 ? parts.join(' — ') : 'الافتراضي',
          stock,
        });
      }
    }
  }

  return flagged.sort((a, b) => a.stock - b.stock);
}
