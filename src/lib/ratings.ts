import { FirestoreProductDoc } from '../types';

export interface ProductRatingSummary {
  average: number;
  count: number;
}

export function normalizeStarRating(stars: number): number {
  const rounded = Math.round(stars);
  if (rounded < 1) return 1;
  if (rounded > 5) return 5;
  return rounded;
}

export function computeProductRatingSummary(
  ratings?: Record<string, number>,
  fallbackAverage?: number,
  fallbackCount?: number
): ProductRatingSummary {
  if (ratings && typeof ratings === 'object') {
    const validValues = Object.values(ratings).filter(
      (v) => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 5
    );
    if (validValues.length > 0) {
      const sum = validValues.reduce((acc, v) => acc + v, 0);
      return {
        average: Math.round((sum / validValues.length) * 10) / 10,
        count: validValues.length,
      };
    }
  }

  const count =
    typeof fallbackCount === 'number' && Number.isFinite(fallbackCount) && fallbackCount > 0
      ? Math.round(fallbackCount)
      : 0;
  const average =
    count > 0 && typeof fallbackAverage === 'number' && Number.isFinite(fallbackAverage)
      ? Math.round(Math.min(5, Math.max(1, fallbackAverage)) * 10) / 10
      : 0;

  return { average, count };
}

export function getProductRatingSummary(product: FirestoreProductDoc): ProductRatingSummary {
  return computeProductRatingSummary(
    product.ratings,
    product.ratingAverage,
    product.ratingCount
  );
}

export function formatRatingCountArabic(count: number): string {
  if (count <= 0) return 'لا توجد تقييمات بعد';
  if (count === 1) return 'تقييم واحد';
  if (count === 2) return 'تقييمان';
  if (count <= 10) return `${count} تقييمات`;
  return `${count} تقييم`;
}
