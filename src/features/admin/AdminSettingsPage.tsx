import React, { useEffect, useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { STORE_NAME } from '../../config';
import { db } from '../../firebase/config';
import { initializeOrdersCounter, saveStoreSettings } from '../../firebase/db';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import { DEFAULT_LOW_STOCK_THRESHOLD, normalizeLowStockThreshold } from '../../lib/lowStock';
import { FirestoreSettingsDoc, ShippingZone, StoreSettings } from '../../types';
import { Button, Card, Input } from '../../components/ui';

function buildShippingZonesMap(zones: ShippingZone[]): FirestoreSettingsDoc['shippingZones'] {
  const zonesMap: FirestoreSettingsDoc['shippingZones'] = {};
  zones.forEach((z, idx) => {
    const cleanName = z.name.trim();
    if (!cleanName) return;
    zonesMap[z.id] = {
      name: cleanName,
      fee: Math.max(0, Math.round(Number(z.fee) || 0)),
      active: Boolean(z.active),
      sortOrder: idx + 1,
    };
  });
  return zonesMap;
}

export const AdminSettingsPage: React.FC = () => {
  const { settings, settingsExists, showToast } = useStore();
  const { isAdmin } = usePermissions();

  const [draft, setDraft] = useState<StoreSettings>(settings);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneFee, setNewZoneFee] = useState('50');
  const [saving, setSaving] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveErrorCode, setSaveErrorCode] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleZoneChange = (id: string, patch: Partial<ShippingZone>) => {
    setDraft((prev) => ({
      ...prev,
      shippingZones: prev.shippingZones.map((z) => (z.id === id ? { ...z, ...patch } : z)),
    }));
  };

  const handleAddZone = () => {
    if (!newZoneName.trim()) return;
    setDraft((prev) => ({
      ...prev,
      shippingZones: [
        ...prev.shippingZones,
        {
          id: `zone_${Date.now()}`,
          name: newZoneName.trim(),
          fee: Math.max(0, Math.round(Number(newZoneFee) || 0)),
          active: true,
        },
      ],
    }));
    setNewZoneName('');
    setNewZoneFee('50');
  };

  const handleDeleteZone = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      shippingZones: prev.shippingZones.filter((z) => z.id !== id),
    }));
  };

  const handleInitializeBasicSettings = async () => {
    if (!db) {
      setSaveError('إعدادات Firebase ناقصة');
      setSaveErrorCode('firebase/not-configured');
      return;
    }

    setInitializing(true);
    setSaveError(null);
    setSaveErrorCode(null);

    try {
      await saveStoreSettings({
        storeName: STORE_NAME,
        phone: '',
        whatsapp: '',
        address: 'لا يوجد فرع',
        isOrderingOpen: true,
        closedMessage: '',
        minOrder: 0,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        paymentMethods: { cod: true },
        shippingZones: {},
      });
      await initializeOrdersCounter();
      showToast('تم تجهيز الإعدادات الأساسية وعداد الطلبات بنجاح');
    } catch (err) {
      console.error('Failed to initialize basic store settings:', err);
      const mapped = mapFirestoreError(err, 'تعذر تجهيز الإعدادات الأساسية أو عداد الطلبات.');
      setSaveError(mapped.message);
      setSaveErrorCode(mapped.code);
    } finally {
      setInitializing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) {
      setSaveError('إعدادات Firebase ناقصة');
      setSaveErrorCode('firebase/not-configured');
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSaveErrorCode(null);

    try {
      const payload: FirestoreSettingsDoc = {
        storeName: draft.storeName.trim() || STORE_NAME,
        phone: draft.phone.trim(),
        whatsapp: draft.whatsapp.trim(),
        address: 'لا يوجد فرع',
        isOrderingOpen: Boolean(draft.acceptingOrders),
        closedMessage: draft.closedMessage.trim(),
        minOrder: Math.max(0, Math.round(Number(draft.minOrder) || 0)),
        lowStockThreshold: normalizeLowStockThreshold(draft.lowStockThreshold),
        paymentMethods: { cod: true },
        shippingZones: buildShippingZonesMap(draft.shippingZones),
      };

      await saveStoreSettings(payload);
      showToast('تم حفظ الإعدادات');
    } catch (err) {
      console.error('Failed to save store settings:', err);
      const mapped = mapFirestoreError(err, 'تعذر حفظ الإعدادات في قاعدة البيانات.');
      setSaveError(mapped.message);
      setSaveErrorCode(mapped.code);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl flex flex-col gap-6 pb-20">
      {isAdmin && settingsExists === false && (
        <Card className="border-primary bg-page flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-title-md text-text">تجهيز المتجر لأول مرة</h2>
            <p className="text-body-sm text-text-muted">
              مستند إعدادات المتجر غير موجود بعد. اضغط لتجهيز الإعدادات الافتراضية وبدء عداد الطلبات من 1000.
            </p>
          </div>
          <Button
            type="button"
            disabled={initializing}
            onClick={() => void handleInitializeBasicSettings()}
          >
            <Sparkles className="w-4 h-4" />
            <span>{initializing ? 'جاري التجهيز...' : 'تجهيز الإعدادات الأساسية'}</span>
          </Button>
        </Card>
      )}

      {saveError && (
        <div className="p-3 rounded-md border border-status-cancelled-text bg-status-cancelled-bg text-status-cancelled-text text-body-sm flex flex-col gap-1">
          <span>{saveError}</span>
          {saveErrorCode && (
            <span className="text-xs opacity-80" dir="ltr">
              {saveErrorCode}
            </span>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {/* Store Info */}
        <Card className="flex flex-col gap-4">
          <h2 className="text-title-md text-text border-b border-border pb-2">بيانات المتجر</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="اسم المتجر"
              required
              value={draft.storeName}
              onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
            />
            <Input
              label="رقم الهاتف"
              type="tel"
              dir="ltr"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            />
            <Input
              label="رقم الواتساب"
              type="tel"
              dir="ltr"
              value={draft.whatsapp}
              onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })}
            />
          </div>
        </Card>

        {/* Shipping Zones */}
        <Card className="flex flex-col gap-4">
          <h2 className="text-title-md text-text border-b border-border pb-2">مناطق الشحن</h2>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[500px]">
              <thead>
                <tr className="border-b border-border text-label-sm text-text-muted">
                  <th className="py-2 px-2">المنطقة</th>
                  <th className="py-2 px-2">رسوم الشحن (ج.م)</th>
                  <th className="py-2 px-2">مفعّلة</th>
                  <th className="py-2 px-2">حذف</th>
                </tr>
              </thead>
              <tbody>
                {draft.shippingZones.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 px-2 text-center text-body-sm text-text-muted">
                      لا توجد مناطق شحن مضافة حاليًا. أضف منطقة من الأسفل.
                    </td>
                  </tr>
                ) : (
                  draft.shippingZones.map((zone) => (
                    <tr key={zone.id} className="border-b border-border last:border-none">
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={zone.name}
                          onChange={(e) => handleZoneChange(zone.id, { name: e.target.value })}
                          className="w-full h-9 px-2 bg-page border border-border rounded-md text-body-md"
                        />
                      </td>
                      <td className="py-2 px-2 w-36">
                        <input
                          type="number"
                          min={0}
                          value={zone.fee}
                          onChange={(e) =>
                            handleZoneChange(zone.id, {
                              fee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full h-9 px-2 bg-page border border-border rounded-md text-body-md"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="checkbox"
                          checked={zone.active}
                          onChange={(e) => handleZoneChange(zone.id, { active: e.target.checked })}
                          className="w-4 h-4 accent-olive cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteZone(zone.id)}
                          aria-label={`حذف ${zone.name}`}
                          className="p-1.5 text-text-muted hover:text-status-cancelled-text cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-border">
            <div className="flex-1 min-w-44">
              <Input
                label="اسم منطقة جديدة"
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                placeholder="مثل: القاهرة والجيزة"
              />
            </div>
            <div className="w-36">
              <Input
                label="الرسوم (ج.م)"
                type="number"
                min={0}
                value={newZoneFee}
                onChange={(e) => setNewZoneFee(e.target.value)}
              />
            </div>
            <Button type="button" variant="secondary" onClick={handleAddZone}>
              <Plus className="w-4 h-4" />
              <span>إضافة منطقة</span>
            </Button>
          </div>
        </Card>

        {/* Order Limits & Availability */}
        <Card className="flex flex-col gap-4">
          <h2 className="text-title-md text-text border-b border-border pb-2">استقبال الطلبات والمخزون</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <Input
              label="الحد الأدنى للطلب (ج.م)"
              type="number"
              min={0}
              value={draft.minOrder}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  minOrder: Math.max(0, Math.round(Number(e.target.value) || 0)),
                })
              }
            />
            <Input
              label="حد التنبيه للمخزون"
              type="number"
              min={0}
              value={draft.lowStockThreshold}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  lowStockThreshold: Math.max(0, Math.round(Number(e.target.value) || 0)),
                })
              }
            />
            <label className="flex items-center justify-between p-3 mt-6 rounded-md border border-border bg-page cursor-pointer">
              <span className="text-label-md text-text">استقبال الطلبات مفتوح</span>
              <input
                type="checkbox"
                checked={draft.acceptingOrders}
                onChange={(e) => setDraft({ ...draft, acceptingOrders: e.target.checked })}
                className="w-4 h-4 accent-olive"
              />
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="closed-message" className="text-label-sm text-text">
              رسالة الإغلاق عند إيقاف الطلبات
            </label>
            <textarea
              id="closed-message"
              rows={2}
              value={draft.closedMessage}
              onChange={(e) => setDraft({ ...draft, closedMessage: e.target.value })}
              placeholder="الطلبات متوقفة حاليًا، نعود قريبًا."
              className="w-full p-3 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
            />
          </div>
        </Card>

        {/* Sticky Save Bar */}
        <div className="sticky bottom-4 bg-surface border border-border rounded-md p-3 flex items-center justify-between gap-3">
          <span className="text-body-sm text-text-muted">احفظ التغييرات لتطبيقها على المتجر.</span>
          <Button type="submit" disabled={saving}>
            {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
          </Button>
        </div>
      </form>
    </div>
  );
};
