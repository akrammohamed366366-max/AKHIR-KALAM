import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../../hooks/useStore';
import { formatPrice } from '../../lib/format';
import { Button, Card, EmptyState, ImageWithFallback, Skeleton } from '../../components/ui';

export const CartPage: React.FC = () => {
  const {
    cart,
    cartSubtotal,
    catalogLoading,
    hasUnavailableCartItems,
    settings,
    updateCartQty,
    removeFromCart,
  } = useStore();
  const navigate = useNavigate();

  if (catalogLoading && cart.length > 0) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="w-6 h-6" />}
        title="السلة فاضية"
        description="تصفح المنتجات وأضف ما يناسبك إلى سلة التسوق."
        actionLabel="تصفح المتجر"
        onAction={() => navigate('/shop')}
      />
    );
  }

  const belowMinOrder = cartSubtotal < settings.minOrder;
  const cannotCheckout =
    hasUnavailableCartItems || belowMinOrder || !settings.acceptingOrders;

  return (
    <div className="flex flex-col gap-6 pb-24 md:pb-0">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-headline-lg text-text">سلة التسوق</h1>
        <span className="text-body-sm text-text-muted tabular-nums">
          {cart.reduce((sum, i) => sum + i.qty, 0)} قطعة
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Items */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {cart.map((item) => {
            const optionLabel = [
              item.size ? `المقاس: ${item.size}` : '',
              item.color ? `اللون: ${item.color}` : '',
            ]
              .filter(Boolean)
              .join(' — ');

            return (
              <Card
                key={`${item.productId}::${item.variantId}`}
                className={`flex items-start sm:items-center gap-3 sm:gap-4 ${
                  !item.available ? 'border-status-cancelled-text' : ''
                }`}
              >
                <Link
                  to={`/product/${item.productId}`}
                  className="w-20 h-24 rounded-md overflow-hidden border border-border bg-surface-placeholder shrink-0"
                >
                  <ImageWithFallback src={item.image} alt={item.name} />
                </Link>

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <Link
                    to={`/product/${item.productId}`}
                    className="text-title-md text-text hover:text-primary truncate"
                  >
                    {item.name}
                  </Link>
                  {optionLabel && (
                    <div className="text-body-sm text-text-muted">{optionLabel}</div>
                  )}
                  <div className="text-label-md text-primary tabular-nums">
                    {item.unitPrice > 0 ? formatPrice(item.unitPrice) : '—'}
                  </div>

                  {!item.available && (
                    <div className="inline-flex items-center gap-1.5 text-body-sm font-bold text-status-cancelled-text mt-1">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{item.unavailableReason ?? 'غير متاح حاليًا'}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="inline-flex items-center border border-border rounded-md bg-page h-11 md:h-9">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.variantId, -1)}
                        aria-label="تقليل الكمية"
                        className="w-10 md:w-8 h-full flex items-center justify-center text-text hover:bg-surface cursor-pointer"
                      >
                        <Minus className="w-4 h-4 md:w-3.5 md:h-3.5" />
                      </button>
                      <span className="w-9 md:w-8 text-center text-label-sm tabular-nums">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.variantId, 1)}
                        disabled={!item.available || item.qty >= item.maxStock}
                        aria-label="زيادة الكمية"
                        className="w-10 md:w-8 h-full flex items-center justify-center text-text hover:bg-surface disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4 md:w-3.5 md:h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3">
                      <span className="text-label-md text-text tabular-nums">
                        {item.unitPrice > 0 ? formatPrice(item.unitPrice * item.qty) : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.variantId)}
                        aria-label="حذف من السلة"
                        className="w-11 h-11 md:w-9 md:h-9 rounded-md flex items-center justify-center text-text-muted hover:text-status-cancelled-text hover:bg-page cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Summary (Sticky on Desktop) */}
        <Card className="lg:col-span-4 lg:sticky lg:top-20 flex flex-col gap-4">
          <h2 className="text-title-md text-text border-b border-border pb-2">ملخص السلة</h2>

          <div className="flex items-center justify-between text-body-md">
            <span className="text-text-muted">المجموع الفرعي</span>
            <span className="font-bold text-text tabular-nums">{formatPrice(cartSubtotal)}</span>
          </div>

          <div className="text-body-sm text-text-muted">
            تُحسب مصاريف الشحن عند اختيار المنطقة في صفحة إتمام الطلب.
          </div>

          {hasUnavailableCartItems && (
            <div className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm">
              يوجد منتج غير متاح أو نفدت كميته في السلة. احذفه للمتابعة.
            </div>
          )}

          {belowMinOrder && (
            <div className="p-3 rounded-md bg-status-confirmed-bg text-status-confirmed-text text-body-sm">
              الحد الأدنى للطلب هو {formatPrice(settings.minOrder)}.
            </div>
          )}

          <Button
            fullWidth
            disabled={cannotCheckout}
            onClick={() => navigate('/checkout')}
          >
            إتمام الطلب
          </Button>
        </Card>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar */}
      <div className="md:hidden fixed bottom-16 inset-x-0 z-30 bg-surface border-t border-border px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0">
          <span className="text-[11px] text-text-muted">المجموع الفرعي</span>
          <span className="text-title-md text-primary font-bold tabular-nums">
            {formatPrice(cartSubtotal)}
          </span>
        </div>
        <Button
          className="min-w-36"
          disabled={cannotCheckout}
          onClick={() => navigate('/checkout')}
        >
          إتمام الطلب
        </Button>
      </div>
    </div>
  );
};
