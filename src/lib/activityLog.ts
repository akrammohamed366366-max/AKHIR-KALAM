import type { Timestamp } from 'firebase/firestore';
import { ADMIN_EMAIL } from '../config';
import {
  formatFirestoreDate,
  formatFirestoreTime,
  formatPrice,
  formatRelativeTimeArabic,
  getTimestampMillis,
  toWesternDigits,
} from './format';
import {
  FirestoreCategoryDoc,
  FirestoreOrderDoc,
  FirestoreProductDoc,
  FirestoreStaffDoc,
  OrderStatus,
} from '../types';

export type ActivityEventType =
  | 'order_created'
  | 'order_status'
  | 'product_update'
  | 'staff_activity';

export type ActivityBadgeTone = 'primary' | 'olive' | 'gold' | 'danger' | 'neutral';

export interface ActivityLogEntry {
  id: string;
  type: ActivityEventType;
  title: string;
  details: string;
  actor: string;
  timestampMs: number;
  dateLabel: string;
  relativeLabel: string;
  badgeLabel: string;
  badgeTone: ActivityBadgeTone;
  linkTo: string;
}

const ORDER_STATUS_ARABIC: Record<OrderStatus, string> = {
  new: 'جديد',
  confirmed: 'تم التأكيد',
  packed: 'تم التجهيز',
  shipped: 'تم الشحن',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

function getBadgeToneForStatus(status: OrderStatus): ActivityBadgeTone {
  switch (status) {
    case 'new':
      return 'primary';
    case 'confirmed':
    case 'packed':
      return 'gold';
    case 'shipped':
    case 'delivered':
      return 'olive';
    case 'cancelled':
      return 'danger';
  }
}

function buildDateAndRelative(rawAt: Timestamp | string | null | undefined): {
  timestampMs: number;
  dateLabel: string;
  relativeLabel: string;
} {
  const timestampMs = getTimestampMillis(rawAt);
  if (!timestampMs) {
    return {
      timestampMs: 0,
      dateLabel: 'غير محدد',
      relativeLabel: '',
    };
  }
  const datePart = formatFirestoreDate(rawAt);
  const timePart = formatFirestoreTime(rawAt);
  return {
    timestampMs,
    dateLabel: toWesternDigits(timePart ? `${datePart} — ${timePart}` : datePart),
    relativeLabel: formatRelativeTimeArabic(rawAt),
  };
}

export interface BuildActivityLogParams {
  orders?: FirestoreOrderDoc[];
  products?: FirestoreProductDoc[];
  categories?: FirestoreCategoryDoc[];
  staffList?: FirestoreStaffDoc[];
  limitCount?: number;
}

export function buildActivityLog({
  orders = [],
  products = [],
  categories = [],
  staffList = [],
  limitCount = 120,
}: BuildActivityLogParams): ActivityLogEntry[] {
  const entries: ActivityLogEntry[] = [];
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  // 1. Order events derived from statusLog (each status transition has status, at, by)
  for (const order of orders) {
    const logItems = order.statusLog ?? [];

    if (logItems.length === 0) {
      const timeInfo = buildDateAndRelative(order.createdAt ?? order.updatedAt);
      if (timeInfo.timestampMs > 0) {
        entries.push({
          id: `order-${order.id}-fallback`,
          type: 'order_created',
          title:
            order.source === 'manual'
              ? `إنشاء طلب يدوي #${order.orderNumber}`
              : `طلب جديد من المتجر #${order.orderNumber}`,
          details: `العميل: ${order.customer?.name ?? '—'} • الإجمالي: ${formatPrice(order.total ?? 0)}`,
          actor: order.source === 'manual' ? 'الإدارة' : order.customer?.name || 'عميل',
          ...timeInfo,
          badgeLabel: 'طلب جديد',
          badgeTone: 'primary',
          linkTo: '/admin/orders',
        });
      }
      continue;
    }

    logItems.forEach((log, idx) => {
      const rawTimestamp =
        log.at ?? (idx === 0 ? order.createdAt : order.updatedAt ?? order.createdAt);
      const timeInfo = buildDateAndRelative(rawTimestamp);
      if (!timeInfo.timestampMs) return;

      const actorName =
        log.by?.trim() ||
        (log.status === 'new' && order.source === 'web'
          ? order.customer?.name || 'عميل'
          : 'الإدارة');

      if (log.status === 'new') {
        entries.push({
          id: `order-${order.id}-log-${idx}`,
          type: 'order_created',
          title:
            order.source === 'manual'
              ? `إنشاء طلب يدوي #${order.orderNumber}`
              : `طلب جديد من المتجر #${order.orderNumber}`,
          details: `العميل: ${order.customer?.name ?? '—'} • الإجمالي: ${formatPrice(order.total ?? 0)}`,
          actor: actorName,
          ...timeInfo,
          badgeLabel: order.source === 'manual' ? 'طلب يدوي' : 'طلب جديد',
          badgeTone: 'primary',
          linkTo: '/admin/orders',
        });
        return;
      }

      const statusLabel = ORDER_STATUS_ARABIC[log.status] ?? log.status;
      const details =
        log.status === 'cancelled' && order.cancelReason
          ? `العميل: ${order.customer?.name ?? '—'} • السبب: ${order.cancelReason}`
          : `العميل: ${order.customer?.name ?? '—'} • الإجمالي: ${formatPrice(order.total ?? 0)}`;

      entries.push({
        id: `order-${order.id}-log-${idx}`,
        type: 'order_status',
        title: `تغيير حالة الطلب #${order.orderNumber} إلى «${statusLabel}»`,
        details,
        actor: actorName,
        ...timeInfo,
        badgeLabel: statusLabel,
        badgeTone: getBadgeToneForStatus(log.status),
        linkTo: '/admin/orders',
      });
    });
  }

  // 2. Product events derived from existing product fields (name, active, variants, updatedAt)
  for (const product of products) {
    const timeInfo = buildDateAndRelative(product.updatedAt);
    if (!timeInfo.timestampMs) continue;

    const categoryName = categoryNameById.get(product.categoryId);
    const variantCount = product.variants?.length ?? 0;
    const maybeUpdatedBy = (product as FirestoreProductDoc & { updatedBy?: string }).updatedBy;

    entries.push({
      id: `product-${product.id}-${timeInfo.timestampMs}`,
      type: 'product_update',
      title: `حفظ أو تعديل منتج «${product.name}»`,
      details: [
        categoryName ? `الفئة: ${categoryName}` : '',
        `${variantCount} متغير`,
        product.active ? 'ظاهر بالمتجر' : 'مخفي',
      ]
        .filter(Boolean)
        .join(' • '),
      actor: maybeUpdatedBy?.trim() || 'إدارة المنتجات',
      ...timeInfo,
      badgeLabel: 'المنتجات',
      badgeTone: 'neutral',
      linkTo: '/admin/catalog',
    });
  }

  // 3. Staff events derived from createdBy, createdAt, updatedAt
  for (const staff of staffList) {
    const createdInfo = buildDateAndRelative(staff.createdAt);
    const actor = staff.createdBy?.trim() || ADMIN_EMAIL;

    if (createdInfo.timestampMs > 0) {
      entries.push({
        id: `staff-${staff.uid}-created`,
        type: 'staff_activity',
        title: `إضافة موظف «${staff.name}» (${staff.preset || (staff.role === 'admin' ? 'مدير' : 'موظف')})`,
        details: `${staff.email} • ${staff.active ? 'حساب مفعّل' : 'حساب موقوف'}`,
        actor,
        ...createdInfo,
        badgeLabel: 'الموظفين',
        badgeTone: 'olive',
        linkTo: '/admin/staff',
      });
    }

    const updatedInfo = buildDateAndRelative(staff.updatedAt);
    if (
      updatedInfo.timestampMs > 0 &&
      Math.abs(updatedInfo.timestampMs - createdInfo.timestampMs) > 5000
    ) {
      entries.push({
        id: `staff-${staff.uid}-updated-${updatedInfo.timestampMs}`,
        type: 'staff_activity',
        title: `تحديث بيانات أو صلاحيات «${staff.name}»`,
        details: `${staff.preset || (staff.role === 'admin' ? 'مدير' : 'موظف')} • ${
          staff.active ? 'حساب مفعّل' : 'حساب موقوف'
        }`,
        actor,
        ...updatedInfo,
        badgeLabel: 'صلاحيات',
        badgeTone: 'gold',
        linkTo: '/admin/staff',
      });
    }
  }

  return entries
    .sort((a, b) => b.timestampMs - a.timestampMs)
    .slice(0, limitCount);
}
