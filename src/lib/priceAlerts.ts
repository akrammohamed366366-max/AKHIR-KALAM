import { FirestoreProductDoc } from '../types';

export const PRICE_ALERTS_STORAGE_KEY = 'bazaar_price_alerts_v1';

export interface PriceAlertEntry {
  productId: string;
  productName: string;
  variantId?: string;
  watchedPrice: number;
  dismissedPrice?: number;
  createdAt: string;
}

export interface PriceDropNotification {
  productId: string;
  productName: string;
  previousPrice: number;
  currentPrice: number;
}

export function parsePriceAlertsList(raw: string | null): PriceAlertEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: PriceAlertEntry[] = [];
    for (const item of parsed) {
      if (
        typeof item === 'object' &&
        item !== null &&
        typeof item.productId === 'string' &&
        item.productId.trim() &&
        typeof item.watchedPrice === 'number' &&
        Number.isFinite(item.watchedPrice) &&
        item.watchedPrice > 0
      ) {
        const productId = item.productId.trim();
        if (seen.has(productId)) continue;
        seen.add(productId);
        out.push({
          productId,
          productName: typeof item.productName === 'string' ? item.productName : '',
          variantId: typeof item.variantId === 'string' && item.variantId ? item.variantId : undefined,
          watchedPrice: Math.round(item.watchedPrice),
          dismissedPrice:
            typeof item.dismissedPrice === 'number' && Number.isFinite(item.dismissedPrice)
              ? Math.round(item.dismissedPrice)
              : undefined,
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function loadPriceAlertsFromStorage(): PriceAlertEntry[] {
  try {
    return parsePriceAlertsList(window.localStorage.getItem(PRICE_ALERTS_STORAGE_KEY));
  } catch (err) {
    console.error('Failed to read price alerts from localStorage:', err);
    return [];
  }
}

export function savePriceAlertsToStorage(alerts: PriceAlertEntry[]): void {
  try {
    window.localStorage.setItem(PRICE_ALERTS_STORAGE_KEY, JSON.stringify(alerts));
  } catch (err) {
    console.error('Failed to save price alerts to localStorage:', err);
  }
}

export function getComparableProductPrice(
  product: Pick<FirestoreProductDoc, 'variants'>,
  variantId?: string
): number {
  const variants = product.variants ?? [];
  if (variants.length === 0) return 0;

  if (variantId) {
    const matched = variants.find((v) => v.id === variantId);
    if (matched && typeof matched.price === 'number' && matched.price > 0) {
      return Math.round(matched.price);
    }
  }

  const validPrices = variants
    .map((v) => Number(v.price))
    .filter((p) => Number.isFinite(p) && p > 0);

  if (validPrices.length === 0) return 0;
  return Math.round(Math.min(...validPrices));
}

export function togglePriceAlertEntry(
  current: PriceAlertEntry[],
  params: {
    productId: string;
    productName: string;
    variantId?: string;
    watchedPrice: number;
  }
): { next: PriceAlertEntry[]; enabled: boolean } {
  const id = params.productId.trim();
  if (!id || !Number.isFinite(params.watchedPrice) || params.watchedPrice <= 0) {
    return { next: current, enabled: false };
  }

  const exists = current.some((a) => a.productId === id);
  if (exists) {
    return {
      next: current.filter((a) => a.productId !== id),
      enabled: false,
    };
  }

  const entry: PriceAlertEntry = {
    productId: id,
    productName: params.productName,
    variantId: params.variantId,
    watchedPrice: Math.round(params.watchedPrice),
    createdAt: new Date().toISOString(),
  };
  return {
    next: [entry, ...current],
    enabled: true,
  };
}

export function findTriggeredPriceDrops(
  alerts: PriceAlertEntry[],
  products: FirestoreProductDoc[]
): PriceDropNotification[] {
  if (alerts.length === 0 || products.length === 0) return [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const drops: PriceDropNotification[] = [];

  for (const alert of alerts) {
    const prod = byId.get(alert.productId);
    if (!prod || !prod.active) continue;
    const currentPrice = getComparableProductPrice(prod, alert.variantId);
    if (
      currentPrice > 0 &&
      currentPrice < alert.watchedPrice &&
      alert.dismissedPrice !== currentPrice
    ) {
      drops.push({
        productId: prod.id,
        productName: prod.name || alert.productName,
        previousPrice: alert.watchedPrice,
        currentPrice,
      });
    }
  }

  return drops;
}
