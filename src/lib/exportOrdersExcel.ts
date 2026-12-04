import * as XLSX from 'xlsx';
import { formatFirestoreDate, formatFirestoreTime, toWesternDigits } from './format';
import { FirestoreOrderDoc, OrderStatus } from '../types';

const STATUS_ARABIC_LABEL: Record<OrderStatus, string> = {
  new: 'جديد',
  confirmed: 'تم التأكيد',
  packed: 'تم التجهيز',
  shipped: 'تم الشحن',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

export const ORDER_EXPORT_HEADERS = [
  'رقم الطلب',
  'التاريخ',
  'اسم العميل',
  'الهاتف',
  'المنطقة',
  'العنوان',
  'الأصناف',
  'المجموع الفرعي',
  'رسوم الشحن',
  'الإجمالي',
  'طريقة الدفع',
  'حالة الدفع',
  'الحالة',
] as const;

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOrdersExportFileName(now = new Date()): string {
  return `طلبات-آخر-كلام-${formatLocalDateISO(now)}.xlsx`;
}

function formatFullAddress(order: FirestoreOrderDoc): string {
  const addr = order.shipping?.address;
  if (!addr) return '';
  return [
    addr.street,
    addr.building ? `عمارة ${addr.building}` : '',
    addr.floor ? `الدور ${addr.floor}` : '',
    addr.apartment ? `شقة ${addr.apartment}` : '',
    addr.landmark ? `(${addr.landmark})` : '',
  ]
    .filter(Boolean)
    .join('، ');
}

function formatJoinedItems(order: FirestoreOrderDoc): string {
  return (order.items ?? [])
    .map((item) => {
      const label = item.variantLabel ? ` (${item.variantLabel})` : '';
      return `${item.name}${label} × ${item.qty}`;
    })
    .join(' | ');
}

export function buildOrderExportRow(
  order: FirestoreOrderDoc
): Record<(typeof ORDER_EXPORT_HEADERS)[number], string | number> {
  const dateText = toWesternDigits(
    `${formatFirestoreDate(order.createdAt)} ${formatFirestoreTime(order.createdAt)}`.trim()
  );

  return {
    'رقم الطلب': Number(order.orderNumber ?? 0),
    'التاريخ': dateText,
    'اسم العميل': order.customer?.name ?? '',
    'الهاتف': String(order.customer?.phone ?? ''),
    'المنطقة': order.shipping?.zoneName ?? '',
    'العنوان': formatFullAddress(order),
    'الأصناف': formatJoinedItems(order),
    'المجموع الفرعي': Math.round(Number(order.subtotal ?? 0)),
    'رسوم الشحن': Math.round(Number(order.shippingFee ?? 0)),
    'الإجمالي': Math.round(Number(order.total ?? 0)),
    'طريقة الدفع': 'كاش عند الاستلام',
    'حالة الدفع': order.paymentStatus === 'paid' ? 'تم التحصيل' : 'غير مدفوع',
    'الحالة': STATUS_ARABIC_LABEL[order.status] ?? order.status,
  };
}

export function buildOrdersWorkbook(orders: FirestoreOrderDoc[]): XLSX.WorkBook {
  const rows = orders.map(buildOrderExportRow);
  const ws = XLSX.utils.json_to_sheet(rows, {
    header: [...ORDER_EXPORT_HEADERS],
  });

  ws['!views'] = [{ rightToLeft: true }];
  ws['!cols'] = [
    { wch: 12 }, // رقم الطلب
    { wch: 22 }, // التاريخ
    { wch: 20 }, // اسم العميل
    { wch: 15 }, // الهاتف
    { wch: 18 }, // المنطقة
    { wch: 36 }, // العنوان
    { wch: 42 }, // الأصناف
    { wch: 16 }, // المجموع الفرعي
    { wch: 14 }, // رسوم الشحن
    { wch: 14 }, // الإجمالي
    { wch: 18 }, // طريقة الدفع
    { wch: 14 }, // حالة الدفع
    { wch: 14 }, // الحالة
  ];

  const wb = XLSX.utils.book_new();
  if (!wb.Workbook) wb.Workbook = {};
  wb.Workbook.Views = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, ws, 'الطلبات');
  return wb;
}

export function exportOrdersToExcel(orders: FirestoreOrderDoc[], now = new Date()): string {
  const wb = buildOrdersWorkbook(orders);
  const filename = getOrdersExportFileName(now);
  XLSX.writeFile(wb, filename);
  return filename;
}
