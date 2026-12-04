import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Loader2, Phone, Plus, X } from 'lucide-react';
import { useAdminAlerts } from '../../app/AdminLayout';
import {
  advanceAdminOrderStatus,
  cancelAdminOrder,
  getOrdersByCreatedAtRange,
  mapOrderError,
  OrderErrorInfo,
  subscribeAdminOrders,
  toggleAdminOrderPayment,
} from '../../firebase/orders';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { exportOrdersToExcel, formatLocalDateISO } from '../../lib/exportOrdersExcel';
import {
  formatFirestoreDate,
  formatFirestoreTime,
  formatPrice,
  formatRelativeTimeArabic,
} from '../../lib/format';
import { NEW_ORDER_ALERT_TITLE, playNewOrderBeep } from '../../lib/soundAlert';
import { FirestoreOrderDoc, OrderStatus } from '../../types';
import { Button, Card, EmptyState, Modal, Skeleton, StatusBadge } from '../../components/ui';

const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'جديد',
  confirmed: 'تم التأكيد',
  packed: 'تم التجهيز',
  shipped: 'تم الشحن',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

const KANBAN_COLUMNS: Array<{
  status: Exclude<OrderStatus, 'cancelled'>;
  title: string;
  nextStatus?: Exclude<OrderStatus, 'cancelled'>;
  nextLabel?: string;
}> = [
  { status: 'new', title: 'جديد', nextStatus: 'confirmed', nextLabel: 'تأكيد' },
  { status: 'confirmed', title: 'تم التأكيد', nextStatus: 'packed', nextLabel: 'تجهيز' },
  { status: 'packed', title: 'تم التجهيز', nextStatus: 'shipped', nextLabel: 'شحن' },
  { status: 'shipped', title: 'تم الشحن', nextStatus: 'delivered', nextLabel: 'تسليم' },
  { status: 'delivered', title: 'تم التسليم' },
];

function getNextStatusInfo(status: OrderStatus): {
  nextStatus?: Exclude<OrderStatus, 'cancelled'>;
  nextLabel?: string;
} {
  const found = KANBAN_COLUMNS.find((c) => c.status === status);
  return { nextStatus: found?.nextStatus, nextLabel: found?.nextLabel };
}

export const AdminOrdersPage: React.FC = () => {
  const { showToast } = useStore();
  const { firebaseUser } = useAuth();
  const { can, isHardAdmin, staffDoc } = usePermissions();
  const { soundEnabled, hasUserInteracted } = useAdminAlerts();

  const canManageOrders = can('orders_manage');
  const canExportOrders = can('orders_view') || isHardAdmin;
  const actorLabel = staffDoc?.name || firebaseUser?.displayName || 'الإدارة';

  const [orders, setOrders] = useState<FirestoreOrderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<OrderErrorInfo | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [mobileActiveStatus, setMobileActiveStatus] = useState<OrderStatus>('new');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<OrderErrorInfo | null>(null);

  // Cancel confirmation modal state
  const [cancelModalOrder, setCancelModalOrder] = useState<FirestoreOrderDoc | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelFormError, setCancelFormError] = useState<OrderErrorInfo | null>(null);

  // Cash collected confirmation modal state
  const [cashConfirmOrder, setCashConfirmOrder] = useState<FirestoreOrderDoc | null>(null);

  // Export to Excel dropdown state
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return formatLocalDateISO(d);
  });
  const [customEndDate, setCustomEndDate] = useState(() => formatLocalDateISO(new Date()));
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const initialOrdersLoadedRef = useRef(false);
  const seenNewOrderIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(soundEnabled);
  const hasInteractedRef = useRef(hasUserInteracted);
  const originalTitleRef = useRef(
    typeof document !== 'undefined' && document.title !== NEW_ORDER_ALERT_TITLE
      ? document.title
      : 'AKHIR KALAM'
  );

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    hasInteractedRef.current = hasUserInteracted;
  }, [hasUserInteracted]);

  useEffect(() => {
    const restoreTitleIfFocused = () => {
      const isFocused = !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
      if (isFocused && document.title === NEW_ORDER_ALERT_TITLE) {
        document.title = originalTitleRef.current;
      }
    };

    window.addEventListener('focus', restoreTitleIfFocused);
    document.addEventListener('visibilitychange', restoreTitleIfFocused);

    return () => {
      window.removeEventListener('focus', restoreTitleIfFocused);
      document.removeEventListener('visibilitychange', restoreTitleIfFocused);
      if (document.title === NEW_ORDER_ALERT_TITLE) {
        document.title = originalTitleRef.current;
      }
    };
  }, []);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    initialOrdersLoadedRef.current = false;
    seenNewOrderIdsRef.current = new Set();
    let unsub: (() => void) | undefined;

    try {
      unsub = subscribeAdminOrders(
        (list) => {
          const currentNewIds = list.filter((o) => o.status === 'new').map((o) => o.id);

          if (!initialOrdersLoadedRef.current) {
            seenNewOrderIdsRef.current = new Set(currentNewIds);
            initialOrdersLoadedRef.current = true;
          } else {
            const hasFreshNewOrder = currentNewIds.some(
              (id) => !seenNewOrderIdsRef.current.has(id)
            );
            seenNewOrderIdsRef.current = new Set(currentNewIds);

            if (hasFreshNewOrder) {
              if (soundEnabledRef.current && hasInteractedRef.current) {
                playNewOrderBeep();
              }
              const isTabUnfocused =
                document.hidden ||
                (typeof document.hasFocus === 'function' && !document.hasFocus());
              if (isTabUnfocused) {
                if (document.title !== NEW_ORDER_ALERT_TITLE) {
                  originalTitleRef.current = document.title || 'AKHIR KALAM';
                }
                document.title = NEW_ORDER_ALERT_TITLE;
              }
            }
          }

          setOrders(list);
          setLoading(false);
        },
        (err) => {
          setLoadError(mapOrderError(err));
          setLoading(false);
        },
        200
      );
    } catch (err) {
      setLoadError(mapOrderError(err));
      setLoading(false);
    }

    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    if (!selectedOrderId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedOrderId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedOrderId]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [exportMenuOpen]);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled');

  const handleAdvance = async (
    order: FirestoreOrderDoc,
    nextStatus: Exclude<OrderStatus, 'cancelled'>
  ) => {
    if (!canManageOrders || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await advanceAdminOrderStatus({
        order,
        nextStatus,
        actorLabel,
      });
      showToast(`تم تحديث حالة الطلب #${order.orderNumber}`);
    } catch (err) {
      const info = mapOrderError(err);
      setActionError(info);
      showToast(info.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmCashToggle = async () => {
    if (!cashConfirmOrder || !canManageOrders || actionBusy) return;
    const nextPayment = cashConfirmOrder.paymentStatus === 'paid' ? 'unpaid' : 'paid';
    setActionBusy(true);
    setActionError(null);
    try {
      await toggleAdminOrderPayment({
        order: cashConfirmOrder,
        nextPaymentStatus: nextPayment,
      });
      showToast(
        nextPayment === 'paid'
          ? `تم تسجيل تحصيل الكاش للطلب #${cashConfirmOrder.orderNumber}`
          : `تم إلغاء علامة التحصيل للطلب #${cashConfirmOrder.orderNumber}`
      );
      setCashConfirmOrder(null);
    } catch (err) {
      const info = mapOrderError(err);
      setActionError(info);
      showToast(info.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalOrder || !canManageOrders || actionBusy) return;
    if (!cancelReason.trim()) {
      setCancelFormError({ message: 'اكتب سبب الإلغاء', code: 'orders/missing-cancel-reason' });
      return;
    }
    setActionBusy(true);
    setCancelFormError(null);
    try {
      await cancelAdminOrder({
        order: cancelModalOrder,
        reason: cancelReason,
        actorLabel,
      });
      showToast(`تم إلغاء الطلب #${cancelModalOrder.orderNumber}`);
      setCancelModalOrder(null);
      setCancelReason('');
    } catch (err) {
      setCancelFormError(mapOrderError(err));
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-2">
        <EmptyState title="تعذر تحميل الطلبات" description={loadError.message} />
        <div className="text-center text-[11px] text-text-muted" dir="ltr">
          {loadError.code}
        </div>
      </div>
    );
  }

  const runExportForRange = async (startDate: Date, endDate: Date) => {
    if (exporting) return;
    setExporting(true);
    setExportMenuOpen(false);
    try {
      const list = await getOrdersByCreatedAtRange(startDate, endDate, 500);
      if (list.length === 0) {
        showToast('مفيش طلبات في الفترة دي');
        return;
      }
      exportOrdersToExcel(list);
      showToast(`تم تصدير ${list.length} طلب بنجاح`);
    } catch (err) {
      const info = mapOrderError(err);
      showToast(info.message);
    } finally {
      setExporting(false);
    }
  };

  const handleQuickRangeExport = (daysCount: number) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (daysCount > 1) {
      start.setDate(start.getDate() - (daysCount - 1));
    }
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    void runExportForRange(start, end);
  };

  const handleCustomRangeExport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStartDate || !customEndDate) {
      showToast('اختر تاريخ البداية والنهاية');
      return;
    }
    const start = new Date(`${customStartDate}T00:00:00`);
    const end = new Date(`${customEndDate}T23:59:59.999`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      showToast('تأكد من صحة نطاق التاريخ');
      return;
    }
    void runExportForRange(start, end);
  };

  return (
    <div className="flex flex-col gap-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-body-md text-text-muted">إجمالي الطلبات: {orders.length}</div>
        <div className="flex flex-wrap items-center gap-2">
          {canExportOrders && (
            <div className="relative" ref={exportMenuRef}>
              <Button
                type="button"
                variant="secondary"
                disabled={exporting}
                aria-expanded={exportMenuOpen}
                onClick={() => {
                  setExportMenuOpen((prev) => !prev);
                  setCustomRangeOpen(false);
                }}
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>تصدير Excel</span>
              </Button>

              {exportMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-64 bg-surface border border-border rounded-md p-2 z-40 flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => handleQuickRangeExport(1)}
                    className="w-full text-right px-3 py-2 rounded-sm text-body-md text-text hover:bg-page cursor-pointer"
                  >
                    اليوم
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickRangeExport(7)}
                    className="w-full text-right px-3 py-2 rounded-sm text-body-md text-text hover:bg-page cursor-pointer"
                  >
                    آخر 7 أيام
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickRangeExport(30)}
                    className="w-full text-right px-3 py-2 rounded-sm text-body-md text-text hover:bg-page cursor-pointer"
                  >
                    آخر 30 يوم
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomRangeOpen((prev) => !prev)}
                    className={`w-full text-right px-3 py-2 rounded-sm text-body-md font-bold hover:bg-page cursor-pointer border-t border-border mt-1 pt-2 ${
                      customRangeOpen ? 'text-primary' : 'text-text'
                    }`}
                  >
                    نطاق مخصص
                  </button>

                  {customRangeOpen && (
                    <form
                      onSubmit={handleCustomRangeExport}
                      className="p-2 mt-1 rounded-sm bg-page border border-border flex flex-col gap-2"
                    >
                      <label className="flex flex-col gap-1 text-body-sm text-text-muted">
                        <span>من</span>
                        <input
                          type="date"
                          required
                          dir="ltr"
                          value={customStartDate}
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          className="h-9 px-2 bg-surface border border-border rounded-sm text-body-sm text-text"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-body-sm text-text-muted">
                        <span>إلى</span>
                        <input
                          type="date"
                          required
                          dir="ltr"
                          value={customEndDate}
                          onChange={(e) => setCustomEndDate(e.target.value)}
                          className="h-9 px-2 bg-surface border border-border rounded-sm text-body-sm text-text"
                        />
                      </label>
                      <Button type="submit" size="sm" fullWidth disabled={exporting}>
                        تصدير النطاق
                      </Button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {canManageOrders && (
            <Link
              to="/admin/new-order"
              className="inline-flex items-center gap-2 min-h-11 px-4 rounded-md bg-primary text-on-primary text-label-sm hover:bg-primary-hover transition-colors duration-150"
            >
              <Plus className="w-4 h-4" />
              <span>طلب يدوي</span>
            </Link>
          )}
        </div>
      </div>

      {/* MOBILE TABBED ORDER STATUS VIEW (< md) */}
      <div className="md:hidden flex flex-col gap-3">
        <div
          role="tablist"
          aria-label="حالات الطلبات"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {[
            ...KANBAN_COLUMNS.map((c) => ({ status: c.status as OrderStatus, label: c.title })),
            { status: 'cancelled' as OrderStatus, label: 'ملغي' },
          ].map((tab) => {
            const count = orders.filter((o) => o.status === tab.status).length;
            const active = mobileActiveStatus === tab.status;
            return (
              <button
                key={tab.status}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileActiveStatus(tab.status)}
                className={`inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-md border text-label-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
                  active
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface text-text border-border hover:bg-page'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-sm text-[11px] tabular-nums ${
                    active ? 'bg-surface/20 text-on-primary' : 'bg-page text-text-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {(() => {
          const mobileOrders = orders.filter((o) => o.status === mobileActiveStatus);
          const { nextStatus, nextLabel } = getNextStatusInfo(mobileActiveStatus);
          if (mobileOrders.length === 0) {
            return (
              <Card className="py-10 text-center text-body-md text-text-muted">
                لا توجد طلبات في حالة «{STATUS_LABEL[mobileActiveStatus]}»
              </Card>
            );
          }

          return (
            <div className="flex flex-col gap-3">
              {mobileOrders.map((order) => {
                const itemCount = order.items.reduce((s, i) => s + i.qty, 0);
                return (
                  <Card
                    key={order.id}
                    onClick={() => {
                      setSelectedOrderId(order.id);
                      setActionError(null);
                    }}
                    className="flex flex-col gap-3 cursor-pointer active:border-primary"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-title-md text-text tabular-nums">
                          #{order.orderNumber}
                        </span>
                        <StatusBadge status={order.status} />
                      </div>
                      <span className="text-body-sm text-text-muted">
                        {formatRelativeTimeArabic(order.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-body-md font-bold text-text truncate">
                          {order.customer.name}
                        </div>
                        <div className="text-body-sm text-text-muted">
                          {order.shipping.zoneName} • {itemCount} صنف
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="text-title-md font-bold text-primary tabular-nums">
                          {formatPrice(order.total)}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          {order.paymentStatus === 'paid' ? (
                            <span className="text-olive font-bold">تم التحصيل</span>
                          ) : (
                            'كاش عند الاستلام'
                          )}
                        </div>
                      </div>
                    </div>

                    {order.cancelReason && (
                      <div className="text-body-sm text-status-cancelled-text bg-status-cancelled-bg px-3 py-1.5 rounded-sm">
                        السبب: {order.cancelReason}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1 border-t border-border">
                      <a
                        href={`tel:${order.customer.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`اتصال بـ ${order.customer.name}`}
                        className="w-11 h-11 rounded-md border border-border bg-page flex items-center justify-center text-primary shrink-0"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      {canManageOrders && nextStatus && nextLabel ? (
                        <Button
                          className="flex-1"
                          disabled={actionBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleAdvance(order, nextStatus);
                          }}
                        >
                          نقل إلى: {nextLabel}
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          className="flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrderId(order.id);
                            setActionError(null);
                          }}
                        >
                          عرض التفاصيل
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* DESKTOP 5-Column Kanban inside bounded horizontal scroll container (>= md) */}
      <div className="hidden md:block w-full overflow-x-auto pb-2">
        <div className="grid grid-cols-[repeat(5,minmax(280px,1fr))] gap-4">
          {KANBAN_COLUMNS.map((col) => {
            const colOrders = orders.filter((o) => o.status === col.status);
            return (
              <div
                key={col.status}
                className="bg-surface border border-border rounded-md p-3 flex flex-col gap-3 min-h-[420px] min-w-[280px]"
              >
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="text-label-md text-text">{col.title}</span>
                  <span className="px-2 py-0.5 rounded-sm bg-page border border-border text-label-sm text-text-muted tabular-nums">
                    {colOrders.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {colOrders.map((order) => {
                    const itemCount = order.items.reduce((s, i) => s + i.qty, 0);
                    return (
                      <div
                        key={order.id}
                        onClick={() => {
                          setSelectedOrderId(order.id);
                          setActionError(null);
                        }}
                        className="p-3 rounded-md border border-border bg-page hover:border-primary transition-colors duration-150 cursor-pointer flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-label-md text-text tabular-nums">#{order.orderNumber}</span>
                          <span className="text-body-sm text-text-muted">
                            {formatRelativeTimeArabic(order.createdAt)}
                          </span>
                        </div>
                        <div className="text-body-md font-bold text-text truncate">
                          {order.customer.name}
                        </div>
                        <div className="flex items-center justify-between text-body-sm">
                          <span className="text-text-muted tabular-nums">{itemCount} صنف</span>
                          <span className="font-bold text-primary tabular-nums">{formatPrice(order.total)}</span>
                        </div>
                        <div className="flex items-center justify-between text-body-sm text-text-muted">
                          <span>كاش عند الاستلام</span>
                          {order.paymentStatus === 'paid' && (
                            <span className="text-olive font-bold">مدفوع</span>
                          )}
                        </div>
                        {canManageOrders && col.nextStatus && col.nextLabel && (
                          <Button
                            size="sm"
                            variant="secondary"
                            fullWidth
                            disabled={actionBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleAdvance(order, col.nextStatus!);
                            }}
                          >
                            {col.nextLabel}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop Cancelled Orders Summary */}
      {cancelledOrders.length > 0 && (
        <Card className="hidden md:flex flex-col gap-3">
          <h2 className="text-title-md text-text">الطلبات الملغاة ({cancelledOrders.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[520px]">
              <thead>
                <tr className="border-b border-border text-label-sm text-text-muted">
                  <th className="py-2 px-2">رقم الطلب</th>
                  <th className="py-2 px-2">العميل</th>
                  <th className="py-2 px-2">السبب</th>
                  <th className="py-2 px-2">الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                {cancelledOrders.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => {
                      setSelectedOrderId(o.id);
                      setActionError(null);
                    }}
                    className="border-b border-border last:border-none text-body-md cursor-pointer hover:bg-page"
                  >
                    <td className="py-2 px-2 font-bold tabular-nums">#{o.orderNumber}</td>
                    <td className="py-2 px-2">{o.customer.name}</td>
                    <td className="py-2 px-2 text-text-muted">{o.cancelReason || '—'}</td>
                    <td className="py-2 px-2 tabular-nums">{formatPrice(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Order Details Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-dark/40 flex justify-end"
          dir="ltr"
          onClick={() => setSelectedOrderId(null)}
        >
          <aside
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-full sm:max-w-md bg-surface border-r border-border h-full overflow-y-auto p-4 sm:p-6 flex flex-col gap-5"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-headline-md text-text">طلب #{selectedOrder.orderNumber}</h2>
                <StatusBadge status={selectedOrder.status} />
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                aria-label="إغلاق التفاصيل"
                className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-page cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2 text-body-md">
              <div>
                <span className="text-text-muted">العميل: </span>
                <span className="font-bold">{selectedOrder.customer.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-text-muted">الهاتف: </span>
                <a
                  href={`tel:${selectedOrder.customer.phone}`}
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{selectedOrder.customer.phone}</span>
                </a>
              </div>
              <div>
                <span className="text-text-muted">العنوان: </span>
                <span>
                  {[
                    selectedOrder.shipping.address.street,
                    selectedOrder.shipping.address.building
                      ? `عمارة ${selectedOrder.shipping.address.building}`
                      : '',
                    selectedOrder.shipping.address.floor
                      ? `الدور ${selectedOrder.shipping.address.floor}`
                      : '',
                    selectedOrder.shipping.address.apartment
                      ? `شقة ${selectedOrder.shipping.address.apartment}`
                      : '',
                    selectedOrder.shipping.address.landmark
                      ? `(${selectedOrder.shipping.address.landmark})`
                      : '',
                    selectedOrder.shipping.zoneName,
                  ]
                    .filter(Boolean)
                    .join('، ')}
                </span>
              </div>
              {selectedOrder.notes && (
                <div>
                  <span className="text-text-muted">ملاحظات: </span>
                  <span>{selectedOrder.notes}</span>
                </div>
              )}
              {selectedOrder.cancelReason && (
                <div className="text-status-cancelled-text">
                  <span className="font-bold">سبب الإلغاء: </span>
                  <span>{selectedOrder.cancelReason}</span>
                </div>
              )}
            </div>

            {/* Items */}
            <div className="border-t border-border pt-3 flex flex-col gap-2">
              <h3 className="text-label-md text-text">الأصناف</h3>
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2 text-body-sm">
                  <span>
                    {item.name} × {item.qty} ({item.variantLabel})
                  </span>
                  <span className="font-bold shrink-0">{formatPrice(item.lineTotal)}</span>
                </div>
              ))}
              <div className="flex justify-between text-body-sm border-t border-border pt-2 mt-1">
                <span className="text-text-muted">الشحن ({selectedOrder.shipping.zoneName})</span>
                <span>{formatPrice(selectedOrder.shippingFee)}</span>
              </div>
              <div className="flex justify-between text-title-md">
                <span>الإجمالي</span>
                <span className="text-primary">{formatPrice(selectedOrder.total)}</span>
              </div>
            </div>

            {/* Cash Collected */}
            <div className="border-t border-border pt-3 flex items-center justify-between gap-3">
              <div className="text-label-md text-text">
                حالة التحصيل:{' '}
                <span
                  className={
                    selectedOrder.paymentStatus === 'paid' ? 'text-olive' : 'text-text-muted'
                  }
                >
                  {selectedOrder.paymentStatus === 'paid' ? 'تم تحصيل الكاش' : 'لم يُحصّل بعد'}
                </span>
              </div>
              {canManageOrders && (
                <Button
                  size="sm"
                  variant={selectedOrder.paymentStatus === 'paid' ? 'secondary' : 'primary'}
                  disabled={actionBusy}
                  onClick={() => setCashConfirmOrder(selectedOrder)}
                >
                  {selectedOrder.paymentStatus === 'paid' ? 'إلغاء التحصيل' : 'تم تحصيل الكاش'}
                </Button>
              )}
            </div>

            {/* Status Timeline */}
            <div className="border-t border-border pt-3 flex flex-col gap-2">
              <h3 className="text-label-md text-text">السجل الزمني</h3>
              {(selectedOrder.statusLog ?? []).map((entry, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 text-body-sm text-text-muted"
                >
                  <span>
                    {STATUS_LABEL[entry.status]} — {entry.by}
                  </span>
                  <span dir="ltr">
                    {formatFirestoreDate(entry.at)} {formatFirestoreTime(entry.at)}
                  </span>
                </div>
              ))}
            </div>

            {actionError && (
              <div className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm">
                <div>{actionError.message}</div>
                <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
                  {actionError.code}
                </div>
              </div>
            )}

            {/* Linear Status Transition & Cancel (only for orders_manage) */}
            {canManageOrders &&
              selectedOrder.status !== 'cancelled' &&
              selectedOrder.status !== 'delivered' && (
                <div className="border-t border-border pt-3 flex flex-col gap-2">
                  {(() => {
                    const { nextStatus, nextLabel } = getNextStatusInfo(selectedOrder.status);
                    return (
                      nextStatus &&
                      nextLabel && (
                        <Button
                          fullWidth
                          disabled={actionBusy}
                          onClick={() => void handleAdvance(selectedOrder, nextStatus)}
                        >
                          نقل إلى: {STATUS_LABEL[nextStatus]} ({nextLabel})
                        </Button>
                      )
                    );
                  })()}

                  <Button
                    variant="danger"
                    fullWidth
                    disabled={actionBusy}
                    onClick={() => {
                      setCancelReason('');
                      setCancelFormError(null);
                      setCancelModalOrder(selectedOrder);
                    }}
                  >
                    إلغاء الطلب
                  </Button>
                </div>
              )}
          </aside>
        </div>
      )}

      {/* Cancel Order Confirmation Modal */}
      <Modal
        open={Boolean(cancelModalOrder)}
        onClose={() => setCancelModalOrder(null)}
        title={cancelModalOrder ? `تأكيد إلغاء الطلب #${cancelModalOrder.orderNumber}` : 'إلغاء الطلب'}
      >
        <form onSubmit={handleCancelSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-cancel-reason" className="text-label-sm text-text">
              سبب الإلغاء (إلزامي)
            </label>
            <textarea
              id="admin-cancel-reason"
              rows={3}
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="اكتب سبب إلغاء الطلب"
              className="w-full p-3 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
            />
            {cancelFormError && (
              <div className="text-body-sm text-status-cancelled-text">
                <div>{cancelFormError.message}</div>
                <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
                  {cancelFormError.code}
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelModalOrder(null)}>
              تراجع
            </Button>
            <Button type="submit" variant="danger" disabled={actionBusy}>
              {actionBusy ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cash Collected Confirmation Modal */}
      <Modal
        open={Boolean(cashConfirmOrder)}
        onClose={() => setCashConfirmOrder(null)}
        title={
          cashConfirmOrder?.paymentStatus === 'paid'
            ? 'تأكيد إلغاء علامة التحصيل'
            : 'تأكيد تحصيل الكاش'
        }
      >
        {cashConfirmOrder && (
          <div className="flex flex-col gap-4">
            <p className="text-body-md text-text">
              {cashConfirmOrder.paymentStatus === 'paid'
                ? `هل تريد إلغاء علامة تحصيل الكاش للطلب #${cashConfirmOrder.orderNumber}؟`
                : `هل تم تحصيل مبلغ ${formatPrice(cashConfirmOrder.total)} للطلب #${cashConfirmOrder.orderNumber}؟`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCashConfirmOrder(null)}>
                إلغاء
              </Button>
              <Button disabled={actionBusy} onClick={() => void handleConfirmCashToggle()}>
                {actionBusy ? 'جاري التحديث...' : 'تأكيد'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
