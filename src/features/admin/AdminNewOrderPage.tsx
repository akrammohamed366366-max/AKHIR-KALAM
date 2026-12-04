import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Search, Trash2 } from 'lucide-react';
import { mapOrderError, OrderErrorInfo, placeManualOrder } from '../../firebase/orders';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { formatPrice, validateEgyptianPhone } from '../../lib/format';
import { Button, Card, Input, Select } from '../../components/ui';

interface DraftLine {
  productId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  unitPrice: number;
  maxStock: number;
  qty: number;
}

export const AdminNewOrderPage: React.FC = () => {
  const { products, settings, showToast } = useStore();
  const { firebaseUser } = useAuth();
  const { staffDoc } = usePermissions();
  const navigate = useNavigate();

  const activeZones = settings.shippingZones.filter((z) => z.active);
  const actorLabel = staffDoc?.name || firebaseUser?.displayName || 'الإدارة';

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingZoneId, setShippingZoneId] = useState(activeZones[0]?.id ?? '');
  const [street, setStreet] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [apartment, setApartment] = useState('');
  const [landmark, setLandmark] = useState('');
  const [notes, setNotes] = useState('');

  const [productQuery, setProductQuery] = useState('');
  const [items, setItems] = useState<DraftLine[]>([]);
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<string, string>>(
    {}
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<OrderErrorInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!shippingZoneId && activeZones[0]?.id) {
      setShippingZoneId(activeZones[0].id);
    }
  }, [activeZones, shippingZoneId]);

  const matchingProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
    );
  }, [products, productQuery]);

  const selectedZone = activeZones.find((z) => z.id === shippingZoneId) ?? activeZones[0];
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const shippingFee = selectedZone?.fee ?? 0;
  const total = subtotal + shippingFee;

  const handleAddProduct = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod || prod.variants.length === 0) return;
    const variantId = selectedVariantByProduct[productId] ?? prod.variants[0].id;
    const variant = prod.variants.find((v) => v.id === variantId) ?? prod.variants[0];
    if (variant.stock <= 0) {
      showToast('الكمية دي خلصت');
      return;
    }

    const variantLabel = [variant.size, variant.color].filter(Boolean).join(' — ') || 'قياسي';

    setItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === prod.id && i.variantId === variant.id
      );
      if (idx >= 0) {
        return prev.map((i, k) =>
          k === idx
            ? { ...i, qty: Math.min(20, i.maxStock, i.qty + 1) }
            : i
        );
      }
      if (prev.length >= 20) {
        showToast('الحد الأقصى للطلب الواحد هو 20 منتجًا');
        return prev;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          variantId: variant.id,
          name: prod.name,
          variantLabel,
          unitPrice: variant.price,
          maxStock: variant.stock,
          qty: 1,
        },
      ];
    });
  };

  const handleQtyChange = (idx: number, delta: number) => {
    setItems((prev) =>
      prev
        .map((line, i) => {
          if (i !== idx) return line;
          const next = line.qty + delta;
          if (next <= 0) return { ...line, qty: 0 };
          return { ...line, qty: Math.min(20, line.maxStock, next) };
        })
        .filter((line) => line.qty > 0)
    );
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const errs: Record<string, string> = {};
    if (!customerName.trim()) errs.customerName = 'اسم العميل مطلوب';
    if (!validateEgyptianPhone(customerPhone)) {
      errs.customerPhone = 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01';
    }
    if (!shippingZoneId) errs.shippingZoneId = 'اختر منطقة الشحن';
    if (!street.trim()) errs.street = 'اسم الشارع مطلوب';
    if (items.length === 0) errs.items = 'أضف منتجًا واحدًا على الأقل';

    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await placeManualOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingZoneId,
        address: {
          street: street.trim(),
          building: building.trim(),
          floor: floor.trim(),
          apartment: apartment.trim(),
          landmark: landmark.trim() || undefined,
        },
        notes: notes.trim() || undefined,
        actorLabel,
        cartLines: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          qty: i.qty,
        })),
      });
      showToast(`تم تسجيل الطلب #${res.orderNumber}`);
      navigate('/admin/orders');
    } catch (err) {
      setSubmitError(mapOrderError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      {/* Product Picker Column */}
      <div className="lg:col-span-2 flex flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <h2 className="text-title-md text-text">اختيار المنتجات</h2>
          <div className="relative">
            <input
              type="search"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              placeholder="ابحث عن منتج لإضافته..."
              aria-label="ابحث عن منتج لإضافته"
              className="w-full h-11 pr-10 pl-3 bg-page border border-border rounded-md text-body-md focus:outline-none focus:border-primary"
            />
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex flex-col gap-2 max-h-96 overflow-y-auto">
            {matchingProducts.map((prod) => {
              const chosenVariantId = selectedVariantByProduct[prod.id] ?? prod.variants[0]?.id;
              const chosenVariant =
                prod.variants.find((v) => v.id === chosenVariantId) ?? prod.variants[0];
              const isOut = !chosenVariant || chosenVariant.stock <= 0;

              return (
                <div
                  key={prod.id}
                  className="p-3 rounded-md border border-border bg-page flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-col">
                    <span className="text-label-md text-text">{prod.name}</span>
                    <span className="text-body-sm text-primary">
                      {chosenVariant ? formatPrice(chosenVariant.price) : '0 ج.م'}
                      {chosenVariant ? ` — المتاح: ${chosenVariant.stock}` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {prod.variants.length > 1 && (
                      <select
                        aria-label={`اختيار متغير ${prod.name}`}
                        value={chosenVariantId}
                        onChange={(e) =>
                          setSelectedVariantByProduct((prev) => ({
                            ...prev,
                            [prod.id]: e.target.value,
                          }))
                        }
                        className="h-9 px-2 bg-surface border border-border rounded-md text-body-sm"
                      >
                        {prod.variants.map((v) => {
                          const label = [v.size, v.color].filter(Boolean).join(' — ') || 'قياسي';
                          return (
                            <option key={v.id} value={v.id}>
                              {label} ({formatPrice(v.price)})
                            </option>
                          );
                        })}
                      </select>
                    )}

                    <Button
                      size="sm"
                      disabled={isOut}
                      onClick={() => handleAddProduct(prod.id)}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isOut ? 'خلصت' : 'إضافة'}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Customer & Order Summary Column */}
      <Card className="flex flex-col gap-4">
        <h2 className="text-title-md text-text border-b border-border pb-2">بيانات الطلب اليدوي</h2>

        <Input
          label="اسم العميل"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          error={errors.customerName}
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
        <Select
          label="منطقة الشحن"
          value={shippingZoneId}
          onChange={(e) => setShippingZoneId(e.target.value)}
          error={errors.shippingZoneId}
          options={
            activeZones.length > 0
              ? activeZones.map((z) => ({
                  value: z.id,
                  label: `${z.name} (${formatPrice(z.fee)})`,
                }))
              : [{ value: '', label: 'لا توجد مناطق شحن فعّالة' }]
          }
        />
        <Input
          label="الشارع والمنطقة"
          value={street}
          onChange={(e) => setStreet(e.target.value)}
          error={errors.street}
          placeholder="اسم الشارع"
        />
        <div className="grid grid-cols-3 gap-2">
          <Input
            label="العمارة"
            value={building}
            onChange={(e) => setBuilding(e.target.value)}
            placeholder="عمارة"
          />
          <Input
            label="الدور"
            value={floor}
            onChange={(e) => setFloor(e.target.value)}
            placeholder="الدور"
          />
          <Input
            label="الشقة"
            value={apartment}
            onChange={(e) => setApartment(e.target.value)}
            placeholder="شقة"
          />
        </div>
        <Input
          label="علامة مميزة (اختياري)"
          value={landmark}
          onChange={(e) => setLandmark(e.target.value)}
        />
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="manual-notes" className="text-label-sm text-text">
              ملاحظات (اختياري)
            </label>
            <span className="text-body-sm text-text-muted">{notes.length} / 300</span>
          </div>
          <textarea
            id="manual-notes"
            rows={2}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full p-2.5 bg-surface text-text text-body-sm border border-border rounded-md focus:outline-none focus:border-primary"
          />
        </div>

        <div className="border-t border-border pt-3 flex flex-col gap-2">
          <div className="text-label-sm text-text">العناصر المختارة ({items.length})</div>
          {errors.items && (
            <span className="text-body-sm text-status-cancelled-text">{errors.items}</span>
          )}
          {items.map((item, idx) => (
            <div
              key={`${item.productId}::${item.variantId}`}
              className="flex items-center justify-between gap-2 text-body-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{item.name}</div>
                <div className="text-text-muted">{item.variantLabel}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleQtyChange(idx, -1)}
                  aria-label="تقليل الكمية"
                  className="w-7 h-7 rounded-sm border border-border flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-5 text-center font-bold">{item.qty}</span>
                <button
                  type="button"
                  disabled={item.qty >= Math.min(20, item.maxStock)}
                  onClick={() => handleQtyChange(idx, 1)}
                  aria-label="زيادة الكمية"
                  className="w-7 h-7 rounded-sm border border-border flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <span className="font-bold mr-1">{formatPrice(item.unitPrice * item.qty)}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveItem(idx)}
                  aria-label="حذف"
                  className="text-text-muted hover:text-status-cancelled-text cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border pt-3 flex flex-col gap-1 text-body-md">
          <div className="flex justify-between">
            <span className="text-text-muted">المجموع الفرعي</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-text-muted">الشحن</span>
            <span>{formatPrice(shippingFee)}</span>
          </div>
          <div className="flex justify-between text-title-md border-t border-border pt-2">
            <span>الإجمالي (كاش عند الاستلام)</span>
            <span className="text-primary">{formatPrice(total)}</span>
          </div>
        </div>

        {submitError && (
          <div className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm">
            <div>{submitError.message}</div>
            <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
              {submitError.code}
            </div>
          </div>
        )}

        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? 'جاري الحفظ...' : 'حفظ الطلب'}
        </Button>
      </Card>
    </form>
  );
};
