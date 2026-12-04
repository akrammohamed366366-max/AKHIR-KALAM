import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, MessageCircle } from 'lucide-react';
import {
  cancelCustomerOrder,
  mapOrderError,
  OrderErrorInfo,
  subscribeOrderById,
} from '../../firebase/orders';
import { useAuth } from '../../hooks/useAuth';
import { useStore } from '../../hooks/useStore';
import { formatFirestoreDate, formatFirestoreTime, formatPrice } from '../../lib/format';
import { FirestoreOrderDoc, OrderStatus } from '../../types';
import { Button, Card, EmptyState, Modal, Skeleton, StatusBadge } from '../../components/ui';

const TIMELINE_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'new', label: 'تم استلام الطلب' },
  { key: 'confirmed', label: 'تم التأكيد' },
  { key: 'packed', label: 'تم التجهيز' },
  { key: 'shipped', label: 'تم الشحن' },
  { key: 'delivered', label: 'تم التسليم' },
];

export const OrderTrackPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();
  const { settings, showToast } = useStore();

  const [order, setOrder] = useState<FirestoreOrderDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<OrderErrorInfo | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<OrderErrorInfo | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    let unsub: (() => void) | undefined;

    try {
      unsub = subscribeOrderById(
        id,
        (docData) => {
          setOrder(docData);
          setLoading(false);
        },
        (err) => {
          setLoadError(mapOrderError(err));
          setLoading(false);
        }
      );
    } catch (err) {
      setLoadError(mapOrderError(err));
      setLoading(false);
    }

    return () => {
      unsub?.();
    };
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <EmptyState
          title="تعذر تحميل بيانات الطلب"
          description={loadError.message}
          actionLabel="طلباتي"
          onAction={() => navigate('/orders')}
        />
        <div className="text-center text-[11px] text-text-muted" dir="ltr">
          {loadError.code}
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <EmptyState
        title="الطلب غير موجود"
        description="تأكد من رقم الطلب أو عد إلى حسابك لمراجعة طلباتك."
        actionLabel="طلباتي"
        onAction={() => navigate('/orders')}
      />
    );
  }

  const currentStepIdx = TIMELINE_STEPS.findIndex((s) => s.key === order.status);
  const canCancel =
    order.status === 'new' &&
    Boolean(firebaseUser?.uid) &&
    order.ownerId === firebaseUser?.uid;

  const whatsappDigits = settings.whatsapp.replace(/[^0-9]/g, '');
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${
        whatsappDigits.startsWith('20') ? whatsappDigits : `2${whatsappDigits}`
      }?text=${encodeURIComponent(`استفسار عن الطلب #${order.orderNumber}`)}`
    : '';

  const fullAddress = [
    order.shipping.address.street,
    order.shipping.address.building ? `عمارة ${order.shipping.address.building}` : '',
    order.shipping.address.floor ? `الدور ${order.shipping.address.floor}` : '',
    order.shipping.address.apartment ? `شقة ${order.shipping.address.apartment}` : '',
    order.shipping.address.landmark ? `(${order.shipping.address.landmark})` : '',
    order.shipping.zoneName,
  ]
    .filter(Boolean)
    .join('، ');

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelReason.trim()) {
      setCancelError({ message: 'اكتب سبب الإلغاء', code: 'orders/missing-cancel-reason' });
      return;
    }

    setCancelling(true);
    setCancelError(null);
    try {
      await cancelCustomerOrder({
        order,
        reason: cancelReason,
        actorLabel: order.customer.name || 'العميل',
      });
      setCancelModalOpen(false);
      setCancelReason('');
      showToast('تم إلغاء الطلب');
    } catch (err) {
      setCancelError(mapOrderError(err));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-headline-lg text-text">تتبع الطلب #{order.orderNumber}</h1>
          <p className="text-body-sm text-text-muted">
            تاريخ الطلب: {formatFirestoreDate(order.createdAt)}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {/* Timeline or Cancelled */}
      <Card>
        {order.status === 'cancelled' ? (
          <div className="flex flex-col gap-2">
            <div className="text-title-md text-status-cancelled-text">تم إلغاء الطلب</div>
            {order.cancelReason && (
              <p className="text-body-md text-text-muted">السبب: {order.cancelReason}</p>
            )}
          </div>
        ) : (
          <ol className="flex flex-col gap-4">
            {TIMELINE_STEPS.map((step, idx) => {
              const reached = currentStepIdx >= idx;
              const logEntry = order.statusLog?.find((h) => h.status === step.key);
              const timeLabel = logEntry ? formatFirestoreTime(logEntry.at) : '';
              return (
                <li key={step.key} className="flex items-start gap-3">
                  <div
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      reached
                        ? 'bg-olive border-olive text-on-olive'
                        : 'bg-surface border-border text-text-muted'
                    }`}
                  >
                    {reached && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <div className="flex-1 flex items-center justify-between gap-2">
                    <span
                      className={`text-body-md ${
                        reached ? 'font-bold text-text' : 'text-text-muted'
                      }`}
                    >
                      {step.label}
                    </span>
                    {timeLabel && (
                      <span className="text-body-sm text-text-muted">{timeLabel}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {/* Order Details */}
      <Card className="flex flex-col gap-4">
        <h2 className="text-title-md text-text border-b border-border pb-2">ملخص الطلب</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-body-md">
          <div>
            <span className="text-text-muted">العميل: </span>
            <span className="font-bold">{order.customer.name}</span>
          </div>
          <div>
            <span className="text-text-muted">الموبايل: </span>
            <span dir="ltr" className="font-bold">
              {order.customer.phone}
            </span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-text-muted">العنوان: </span>
            <span>{fullAddress}</span>
          </div>
          {order.notes && (
            <div className="sm:col-span-2">
              <span className="text-text-muted">ملاحظات: </span>
              <span>{order.notes}</span>
            </div>
          )}
        </div>

        <div className="border-t border-border pt-3 flex flex-col gap-2">
          {order.items.map((item, idx) => (
            <div key={idx} className="flex justify-between text-body-md gap-2">
              <span>
                {item.name} × {item.qty} ({item.variantLabel})
              </span>
              <span className="font-bold shrink-0">{formatPrice(item.lineTotal)}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-border pt-3 flex flex-col gap-1 text-body-md">
          <div className="flex justify-between">
            <span className="text-text-muted">المجموع الفرعي</span>
            <span>{formatPrice(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-text-muted">الشحن ({order.shipping.zoneName})</span>
            <span>{formatPrice(order.shippingFee)}</span>
          </div>
          <div className="flex justify-between text-title-md pt-2 border-t border-border">
            <span>الإجمالي (كاش عند الاستلام)</span>
            <span className="text-primary">{formatPrice(order.total)}</span>
          </div>
        </div>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 h-11 px-4 rounded-md border border-border bg-surface text-text text-label-md hover:bg-page transition-colors duration-150"
          >
            <MessageCircle className="w-4 h-4 text-olive" />
            <span>تواصل معنا</span>
          </a>
        ) : (
          <div />
        )}

        {canCancel && (
          <Button
            variant="danger"
            onClick={() => {
              setCancelError(null);
              setCancelModalOpen(true);
            }}
          >
            إلغاء الطلب
          </Button>
        )}
      </div>

      {/* Cancel Modal */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title={`إلغاء الطلب #${order.orderNumber}`}
      >
        <form onSubmit={handleConfirmCancel} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cancel-reason" className="text-label-sm text-text">
              سبب الإلغاء
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="اكتب سبب إلغاء الطلب"
              className="w-full p-3 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
            />
            {cancelError && (
              <div className="text-body-sm text-status-cancelled-text">
                <div>{cancelError.message}</div>
                <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
                  {cancelError.code}
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelModalOpen(false)}>
              تراجع
            </Button>
            <Button type="submit" variant="danger" disabled={cancelling}>
              {cancelling ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
