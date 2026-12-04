import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { OrderErrorInfo, placeOrder, mapOrderError } from '../../firebase/orders';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { formatPrice, validateEgyptianPhone } from '../../lib/format';
import { DeliveryLocationPicker } from '../../components/maps/DeliveryLocationPicker';
import { Button, Card, EmptyState, Input, Select, Skeleton } from '../../components/ui';

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    cartLines,
    cartSubtotal,
    hasUnavailableCartItems,
    refreshingCart,
    refreshCartFromServer,
    settings,
    clearCart,
    showToast,
  } = useStore();
  const {
    firebaseUser,
    emailVerified,
    userProfile,
    loading: authLoading,
    resendVerificationEmail,
    reloadUser,
  } = useAuth();
  const { isHardAdmin } = usePermissions();
  const navigate = useNavigate();

  const activeZones = settings.shippingZones.filter((z) => z.active);
  const defaultZoneId = activeZones[0]?.id ?? '';

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingZoneId, setShippingZoneId] = useState(defaultZoneId);
  const [street, setStreet] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [apt, setApt] = useState('');
  const [landmark, setLandmark] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<OrderErrorInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);

  // Re-fetch live product prices & availability from Firestore on checkout entry
  useEffect(() => {
    if (firebaseUser) {
      void refreshCartFromServer();
    }
  }, [firebaseUser, refreshCartFromServer]);

  useEffect(() => {
    if (defaultZoneId && !shippingZoneId) {
      setShippingZoneId(defaultZoneId);
    }
  }, [defaultZoneId, shippingZoneId]);

  useEffect(() => {
    if (userProfile) {
      setCustomerName((prev) => prev || userProfile.name || '');
      setCustomerPhone((prev) => prev || userProfile.phone || '');
      const firstAddr = userProfile.addresses[0];
      if (firstAddr && !street) {
        setStreet(firstAddr.street);
        setBuilding(firstAddr.building);
        setFloor(firstAddr.floor);
        setApt(firstAddr.apt);
        setLandmark(firstAddr.landmark ?? '');
      }
    } else if (firebaseUser?.displayName && !customerName) {
      setCustomerName(firebaseUser.displayName);
    }
  }, [userProfile, firebaseUser]);

  if (authLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login?redirect=/checkout" replace />;
  }

  if (cart.length === 0) {
    return (
      <EmptyState
        title="السلة فاضية"
        description="أضف منتجات إلى السلة أولًا لإتمام الطلب."
        actionLabel="تصفح المتجر"
        onAction={() => navigate('/shop')}
      />
    );
  }

  if (isHardAdmin && !userProfile) {
    return (
      <EmptyState
        title="أنت مسجّل بحساب الإدارة"
        description="حساب الإدارة مخصص للوحة التحكم والطلبات اليدوية وليس لطلبات العملاء. لاختبار طلب عميل سجّل بحساب عميل، أو أنشئ طلبًا يدويًا من لوحة التحكم."
        actionLabel="إنشاء طلب يدوي"
        onAction={() => navigate('/admin/new-order')}
      />
    );
  }

  // Re-evaluated when emailVerified updates after user reloads email status
  const isGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
  const isEmailVerified = Boolean(emailVerified || firebaseUser.emailVerified || isGoogle);

  const selectedZone = activeZones.find((z) => z.id === shippingZoneId) ?? activeZones[0];
  const shippingFee = selectedZone?.fee ?? 0;
  const total = cartSubtotal + shippingFee;
  const belowMinOrder = cartSubtotal < settings.minOrder;
  const orderingClosed = !settings.acceptingOrders;
  const cannotSubmit =
    !isEmailVerified ||
    belowMinOrder ||
    orderingClosed ||
    hasUnavailableCartItems ||
    refreshingCart ||
    submitting ||
    activeZones.length === 0;

  const addresses = userProfile?.addresses ?? [];

  const handleApplyAddress = (addrId: string) => {
    const found = addresses.find((a) => a.id === addrId);
    if (!found) return;
    setStreet(found.street);
    setBuilding(found.building);
    setFloor(found.floor);
    setApt(found.apt);
    setLandmark(found.landmark ?? '');
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    try {
      await resendVerificationEmail();
      showToast('تم إرسال رابط التفعيل إلى بريدك الإلكتروني');
    } catch (err) {
      const info = mapOrderError(err);
      setSubmitError(info);
    } finally {
      setResendingEmail(false);
    }
  };

  const handleRefreshVerification = async () => {
    setCheckingVerification(true);
    try {
      const verifiedNow = await reloadUser();
      if (verifiedNow) {
        showToast('تم تأكيد تفعيل البريد الإلكتروني');
      } else {
        showToast('البريد الإلكتروني غير مفعّل بعد');
      }
    } catch (err) {
      console.error('Failed to reload user verification state:', err);
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: Record<string, string> = {};
    if (!customerName.trim()) nextErrors.customerName = 'الاسم مطلوب';
    if (!validateEgyptianPhone(customerPhone)) {
      nextErrors.customerPhone = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01';
    }
    if (!shippingZoneId) nextErrors.shippingZoneId = 'اختر منطقة التوصيل';
    if (!street.trim()) nextErrors.street = 'اسم الشارع مطلوب';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!isEmailVerified) {
      setSubmitError({
        message: 'يجب تفعيل البريد الإلكتروني أولًا قبل إتمام الطلب.',
        code: 'auth/email-unverified',
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrder({
        uid: firebaseUser.uid,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingZoneId,
        address: {
          street: street.trim(),
          building: building.trim(),
          floor: floor.trim(),
          apartment: apt.trim(),
          landmark: landmark.trim() || undefined,
        },
        notes: notes.trim() || undefined,
        cartLines,
      });

      clearCart();
      navigate(`/order/${result.id}`, { replace: true });
    } catch (err) {
      setSubmitError(mapOrderError(err));
      void refreshCartFromServer();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-24 md:pb-0">
      <h1 className="text-headline-lg text-text">إتمام الطلب</h1>

      {!isEmailVerified && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-status-confirmed-bg border-status-confirmed-text/20">
          <div className="flex flex-col gap-0.5 text-status-confirmed-text">
            <span className="text-label-md">البريد الإلكتروني غير مفعّل</span>
            <span className="text-body-sm">
              فعّل بريدك الإلكتروني من الرابط المرسل إليك لتتمكن من إرسال الطلب.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={resendingEmail}
              onClick={() => void handleResendVerification()}
            >
              {resendingEmail ? 'جاري الإرسال...' : 'إعادة إرسال التفعيل'}
            </Button>
            <Button
              size="sm"
              disabled={checkingVerification}
              onClick={() => void handleRefreshVerification()}
            >
              {checkingVerification ? 'جاري التحقق...' : 'تم التفعيل'}
            </Button>
          </div>
        </Card>
      )}

      {orderingClosed && (
        <Card className="bg-status-cancelled-bg text-status-cancelled-text flex flex-col gap-1">
          <span className="text-label-md">الطلبات متوقفة حاليًا</span>
          {settings.closedMessage && (
            <span className="text-body-sm">{settings.closedMessage}</span>
          )}
        </Card>
      )}

      {hasUnavailableCartItems && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-status-cancelled-bg text-status-cancelled-text">
          <div className="inline-flex items-center gap-2 text-body-md font-bold">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>بعض المنتجات في السلة لم تعد متوفرة. احذفها من السلة أولًا.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate('/cart')}>
            العودة للسلة
          </Button>
        </Card>
      )}

      <form
        id="checkout-form"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
          {addresses.length > 0 && (
            <Card>
              <Select
                label="اختيار من العناوين المحفوظة"
                value=""
                onChange={(e) => handleApplyAddress(e.target.value)}
                options={[
                  { value: '', label: 'اختر عنوانًا محفوظًا...' },
                  ...addresses.map((a) => ({
                    value: a.id,
                    label: `${a.label} — ${a.street}`,
                  })),
                ]}
              />
            </Card>
          )}

          <Card className="flex flex-col gap-4">
            <h2 className="text-title-md text-text border-b border-border pb-2">بيانات التوصيل</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="الاسم بالكامل"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                error={errors.customerName}
                placeholder="أدخل الاسم"
              />
              <Input
                label="رقم الموبايل"
                type="tel"
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                error={errors.customerPhone}
                placeholder="01012345678"
              />
            </div>

            <Select
              label="منطقة التوصيل"
              value={shippingZoneId}
              onChange={(e) => setShippingZoneId(e.target.value)}
              error={errors.shippingZoneId}
              options={
                activeZones.length > 0
                  ? activeZones.map((z) => ({
                      value: z.id,
                      label: `${z.name} (${formatPrice(z.fee)})`,
                    }))
                  : [{ value: '', label: 'لا توجد مناطق توصيل متاحة حاليًا' }]
              }
            />

            <DeliveryLocationPicker
              onPickLocation={(loc) => {
                setStreet(loc.street);
                if (loc.landmark) {
                  setLandmark(loc.landmark);
                }
                showToast('تم تحديد الموقع في بيانات التوصيل');
              }}
            />

            <Input
              label="الشارع والمنطقة"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              error={errors.street}
              placeholder="اسم الشارع"
            />

            <div className="grid grid-cols-3 gap-3">
              <Input
                label="العمارة"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="رقم العمارة"
              />
              <Input
                label="الدور"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="الدور"
              />
              <Input
                label="الشقة"
                value={apt}
                onChange={(e) => setApt(e.target.value)}
                placeholder="رقم الشقة"
              />
            </div>

            <Input
              label="علامة مميزة (اختياري)"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="بجوار مسجد أو مدرسة"
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="checkout-notes" className="text-label-sm text-text">
                  ملاحظات التوصيل (اختياري)
                </label>
                <span className="text-body-sm text-text-muted tabular-nums">{notes.length} / 300</span>
              </div>
              <textarea
                id="checkout-notes"
                rows={3}
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي تعليمات إضافية للمندوب"
                className="w-full p-3 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
              />
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-title-md text-text border-b border-border pb-2">طريقة الدفع</h2>
            <label className="flex items-center gap-3 p-3 rounded-md border border-primary bg-page cursor-pointer min-h-11">
              <input type="radio" name="payment" defaultChecked className="accent-primary" />
              <span className="text-label-md text-text">كاش عند الاستلام</span>
            </label>
          </Card>
        </div>

        {/* Order Summary (Sticky on Desktop) */}
        <Card className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 flex flex-col gap-4">
          <h2 className="text-title-md text-text border-b border-border pb-2">ملخص الطلب</h2>

          {refreshingCart ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-3/4" />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {cart.map((item) => {
                const opts = [item.size, item.color].filter(Boolean).join('، ');
                return (
                  <div
                    key={`${item.productId}::${item.variantId}`}
                    className="flex items-start justify-between gap-2 text-body-sm"
                  >
                    <span className={item.available ? 'text-text' : 'text-status-cancelled-text'}>
                      {item.name} × {item.qty} {opts ? `(${opts})` : ''}
                    </span>
                    <span className="font-bold text-text shrink-0 tabular-nums">
                      {item.unitPrice > 0 ? formatPrice(item.unitPrice * item.qty) : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-border pt-3 flex flex-col gap-2 text-body-md">
            <div className="flex justify-between">
              <span className="text-text-muted">المجموع الفرعي</span>
              <span className="tabular-nums">{formatPrice(cartSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">مصاريف الشحن</span>
              <span className="tabular-nums">{formatPrice(shippingFee)}</span>
            </div>
            <div className="flex justify-between text-title-md border-t border-border pt-2">
              <span>الإجمالي</span>
              <span className="text-primary tabular-nums">{formatPrice(total)}</span>
            </div>
          </div>

          {belowMinOrder && (
            <div className="p-3 rounded-md bg-status-confirmed-bg text-status-confirmed-text text-body-sm">
              الحد الأدنى للطلب هو {formatPrice(settings.minOrder)}.
            </div>
          )}

          {orderingClosed && (
            <div className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm">
              الطلبات متوقفة حاليًا.
            </div>
          )}

          {!isEmailVerified && (
            <div className="p-3 rounded-md bg-status-confirmed-bg text-status-confirmed-text text-body-sm">
              فعّل بريدك الإلكتروني لتتمكن من إرسال الطلب.
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm">
              <div>{submitError.message}</div>
              <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
                {submitError.code}
              </div>
            </div>
          )}

          <Button type="submit" fullWidth disabled={cannotSubmit}>
            {submitting ? 'جاري التأكيد...' : 'تأكيد الطلب'}
          </Button>
        </Card>
      </form>

      {/* Mobile Sticky Bottom Submit Bar (minimalHeader hides CustomerLayout bottom tab bar on /checkout) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-border px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0">
          <span className="text-[11px] text-text-muted">الإجمالي شامل الشحن</span>
          <span className="text-title-md text-primary font-bold tabular-nums">
            {formatPrice(total)}
          </span>
        </div>
        <Button
          type="submit"
          form="checkout-form"
          disabled={cannotSubmit}
          className="min-w-40"
        >
          {submitting ? 'جاري التأكيد...' : 'تأكيد الطلب'}
        </Button>
      </div>
    </div>
  );
};
