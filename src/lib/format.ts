import type { Timestamp } from 'firebase/firestore';
import { SwatchToken } from '../types';

export function toWesternDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function formatPrice(amount: number): string {
  return `${Math.round(amount)} ج.م`;
}

export function formatPriceRange(prices: number[]): string {
  if (prices.length === 0) return '0 ج.م';
  const min = Math.round(Math.min(...prices));
  const max = Math.round(Math.max(...prices));
  if (min === max) return formatPrice(min);
  return `من ${min} ج.م`;
}

export function formatAdminPriceRange(prices: number[]): string {
  if (prices.length === 0) return '0 ج.م';
  const min = Math.round(Math.min(...prices));
  const max = Math.round(Math.max(...prices));
  if (min === max) return formatPrice(min);
  return `${min} – ${max} ج.م`;
}

export function validateEgyptianPhone(phone: string): boolean {
  return /^01[0125][0-9]{8}$/.test(phone.trim());
}

export function getTimestampMillis(ts: Timestamp | string | null | undefined): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export function formatFirestoreDate(value: Timestamp | string | null | undefined): string {
  const ms = getTimestampMillis(value);
  if (!ms) return 'الآن';
  const formatted = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
  return toWesternDigits(formatted);
}

export function formatFirestoreTime(value: Timestamp | string | null | undefined): string {
  const ms = getTimestampMillis(value);
  if (!ms) return '';
  const formatted = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
  return toWesternDigits(formatted);
}

export function formatRelativeTimeArabic(value: Timestamp | string | null | undefined): string {
  const ms = getTimestampMillis(value);
  if (!ms) return 'الآن';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    if (diffMin === 1) return 'منذ دقيقة';
    if (diffMin === 2) return 'منذ دقيقتين';
    return diffMin <= 10 ? `منذ ${diffMin} دقائق` : `منذ ${diffMin} دقيقة`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    if (diffHours === 1) return 'منذ ساعة';
    if (diffHours === 2) return 'منذ ساعتين';
    return diffHours <= 10 ? `منذ ${diffHours} ساعات` : `منذ ${diffHours} ساعة`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'منذ يوم';
  if (diffDays === 2) return 'منذ يومين';
  return diffDays <= 10 ? `منذ ${diffDays} أيام` : `منذ ${diffDays} يوم`;
}

export function colorNameToSwatchToken(name: string): SwatchToken {
  const n = name.trim();
  if (n.includes('طوبي') || n.includes('أحمر') || n.includes('نبيتي')) return 'terracotta';
  if (n.includes('زيتون') || n.includes('أخضر')) return 'olive';
  if (n.includes('بني') || n.includes('أسود') || n.includes('داكن')) return 'brown';
  if (n.includes('كحل') || n.includes('أزرق')) return 'navy';
  if (n.includes('كريم') || n.includes('أبيض') || n.includes('أوف')) return 'cream';
  return 'beige';
}
