import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mapOrderError, OrderErrorInfo, subscribeCustomerOrders } from '../../firebase/orders';
import { useAuth } from '../../hooks/useAuth';
import { useStore } from '../../hooks/useStore';
import { formatFirestoreDate, formatPrice } from '../../lib/format';
import { FirestoreOrderDoc } from '../../types';
import { Button, Card, EmptyState, Skeleton, StatusBadge } from '../../components/ui';

export const OrdersPage: React.FC = () => {
  const { reorderOrder } = useStore();
  const { firebaseUser, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [orders, setOrders] = useState<FirestoreOrderDoc[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [error, setError] = useState<OrderErrorInfo | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!firebaseUser) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    setError(null);
    let unsub: (() => void) | undefined;

    try {
      unsub = subscribeCustomerOrders(
        firebaseUser.uid,
        (list) => {
          setOrders(list);
          setOrdersLoading(false);
        },
        (err) => {
          setError(mapOrderError(err));
          setOrdersLoading(false);
        },
        30
      );
    } catch (err) {
      setError(mapOrderError(err));
      setOrdersLoading(false);
    }

    return () => {
      unsub?.();
    };
  }, [firebaseUser, authLoading]);

  if (authLoading || ordersLoading) {
    return (
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <EmptyState
        title="سجّل دخولك لعرض طلباتك"
        actionLabel="تسجيل الدخول"
        onAction={() => navigate('/login?redirect=/orders')}
      />
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <EmptyState
          title="تعذر تحميل الطلبات"
          description={error.message}
          actionLabel="العودة لحسابي"
          onAction={() => navigate('/account')}
        />
        <div className="text-center text-[11px] text-text-muted" dir="ltr">
          {error.code}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-headline-lg text-text">طلباتي</h1>
        <Link to="/account" className="text-label-sm text-primary hover:underline">
          العودة لحسابي
        </Link>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          title="لا توجد طلبات سابقة"
          actionLabel="تصفح المتجر"
          onAction={() => navigate('/shop')}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <Card key={order.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <div className="flex items-center gap-3">
                  <span className="text-title-md text-text">طلب #{order.orderNumber}</span>
                  <span className="text-body-sm text-text-muted">
                    {formatFirestoreDate(order.createdAt)}
                  </span>
                </div>
                <StatusBadge status={order.status} />
              </div>

              <div className="flex flex-col gap-1 text-body-sm text-text-muted">
                {order.items.map((item, idx) => (
                  <span key={idx}>
                    {item.name} × {item.qty} ({item.variantLabel})
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <span className="text-label-md text-primary">
                  الإجمالي: {formatPrice(order.total)}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      reorderOrder(order);
                      navigate('/cart');
                    }}
                  >
                    اطلب تاني
                  </Button>
                  <Link
                    to={`/order/${order.id}`}
                    className="inline-flex items-center min-h-11 px-3 rounded-md bg-dark text-on-dark text-body-sm font-bold"
                  >
                    تتبع الطلب
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
