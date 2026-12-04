import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { updateUserAddresses, updateUserProfile } from '../../firebase/db';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import { SavedAddress } from '../../types';
import { validateEgyptianPhone } from '../../lib/format';
import { Button, Card, EmptyState, Input, Modal, Skeleton } from '../../components/ui';

export const AccountPage: React.FC = () => {
  const { firebaseUser, userProfile, loading, signOut } = useAuth();
  const { isAdmin, isHardAdmin, isStaff, firstAllowedAdminRoute } = usePermissions();
  const { showToast } = useStore();
  const navigate = useNavigate();
  const canAccessAdmin = isAdmin || isStaff;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [editingAddr, setEditingAddr] = useState<SavedAddress | null>(null);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrBuilding, setAddrBuilding] = useState('');
  const [addrFloor, setAddrFloor] = useState('');
  const [addrApt, setAddrApt] = useState('');
  const [addrArea, setAddrArea] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name ?? '');
      setPhone(userProfile.phone ?? '');
    } else if (firebaseUser) {
      setName(firebaseUser.displayName ?? '');
    }
  }, [userProfile, firebaseUser]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <EmptyState
        title="لم تسجل الدخول بعد"
        description="سجّل دخولك للوصول إلى بيانات حسابك وعناوينك وطلباتك."
        actionLabel="تسجيل الدخول"
        onAction={() => navigate('/login?redirect=/account')}
      />
    );
  }

  if (isHardAdmin && !userProfile) {
    return (
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-headline-lg text-text">حساب الإدارة</h1>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
          >
            تسجيل الخروج
          </Button>
        </div>

        <Card className="flex flex-col gap-4">
          <div className="text-title-md text-text">مدير المتجر</div>
          <div className="text-body-md text-text-muted">
            البريد الإلكتروني:{' '}
            <span dir="ltr" className="font-bold text-text">
              {firebaseUser.email}
            </span>
          </div>
          <p className="text-body-sm text-text-muted">
            هذا الحساب مخصص لإدارة المتجر والطلبات والمنتجات والموظفين بكامل الصلاحيات.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to={firstAllowedAdminRoute || '/admin'}
              className="inline-flex items-center min-h-11 px-4 rounded-md bg-primary text-on-primary text-label-sm hover:bg-primary-hover transition-colors duration-150"
            >
              الانتقال إلى لوحة التحكم
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const addresses = userProfile?.addresses ?? [];

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (phone.trim() !== '' && !validateEgyptianPhone(phone)) {
      setPhoneError('أدخل رقم موبايل مصري صحيح مكون من 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015');
      return;
    }
    setPhoneError('');
    setSavingProfile(true);
    try {
      await updateUserProfile(firebaseUser.uid, {
        name: name.trim(),
        phone: phone.trim(),
      });
      showToast('تم حفظ البيانات');
    } catch (err) {
      console.error('Failed to update user profile:', err);
      showToast(mapFirestoreError(err, 'تعذر حفظ البيانات، حاول مرة أخرى').message);
    } finally {
      setSavingProfile(false);
    }
  };

  const openNewAddress = () => {
    setEditingAddr(null);
    setAddrLabel('');
    setAddrStreet('');
    setAddrBuilding('');
    setAddrFloor('');
    setAddrApt('');
    setAddrArea('');
    setAddrLandmark('');
    setAddrModalOpen(true);
  };

  const openEditAddress = (addr: SavedAddress) => {
    setEditingAddr(addr);
    setAddrLabel(addr.label);
    setAddrStreet(addr.street);
    setAddrBuilding(addr.building);
    setAddrFloor(addr.floor);
    setAddrApt(addr.apt);
    setAddrArea(addr.area);
    setAddrLandmark(addr.landmark ?? '');
    setAddrModalOpen(true);
  };

  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrLabel.trim() || !addrStreet.trim()) return;
    setSavingAddr(true);
    try {
      const nextItem: SavedAddress = {
        id: editingAddr?.id ?? `addr-${Date.now()}`,
        label: addrLabel.trim(),
        street: addrStreet.trim(),
        building: addrBuilding.trim(),
        floor: addrFloor.trim(),
        apt: addrApt.trim(),
        area: addrArea.trim(),
        landmark: addrLandmark.trim() || undefined,
      };
      const nextList = editingAddr
        ? addresses.map((a) => (a.id === editingAddr.id ? nextItem : a))
        : [...addresses, nextItem];
      await updateUserAddresses(firebaseUser.uid, nextList);
      setAddrModalOpen(false);
      showToast('تم حفظ العنوان');
    } catch (err) {
      console.error('Failed to save user address:', err);
      showToast(mapFirestoreError(err, 'تعذر حفظ العنوان، حاول مرة أخرى').message);
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (addrId: string) => {
    try {
      const nextList = addresses.filter((a) => a.id !== addrId);
      await updateUserAddresses(firebaseUser.uid, nextList);
      showToast('تم حذف العنوان');
    } catch (err) {
      console.error('Failed to delete user address:', err);
      showToast(mapFirestoreError(err, 'تعذر حذف العنوان').message);
    }
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-headline-lg text-text">حسابي</h1>
        <div className="flex flex-wrap items-center gap-2">
          {canAccessAdmin && (
            <Link
              to={firstAllowedAdminRoute || '/admin'}
              className="inline-flex items-center min-h-11 px-3 rounded-md bg-primary text-on-primary text-label-sm hover:bg-primary-hover transition-colors duration-150"
            >
              لوحة التحكم
            </Link>
          )}
          <Link
            to="/orders"
            className="inline-flex items-center min-h-11 px-3 rounded-md border border-border bg-surface text-label-sm text-text hover:bg-page"
          >
            طلباتي
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await signOut();
              navigate('/');
            }}
          >
            تسجيل الخروج
          </Button>
        </div>
      </div>

      {/* Personal Info */}
      <Card>
        <form onSubmit={handleProfileSave} className="flex flex-col gap-4">
          <h2 className="text-title-md text-text border-b border-border pb-2">البيانات الشخصية</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="الاسم"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="رقم الموبايل"
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={phoneError}
              placeholder="01012345678"
            />
          </div>
          <div className="text-body-sm text-text-muted">
            البريد الإلكتروني:{' '}
            <span dir="ltr" className="text-text">
              {firebaseUser.email}
            </span>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? 'جارٍ الحفظ...' : 'حفظ البيانات'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Saved Addresses */}
      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <h2 className="text-title-md text-text">العناوين المحفوظة</h2>
          <Button variant="secondary" size="sm" onClick={openNewAddress}>
            <Plus className="w-4 h-4" />
            <span>إضافة عنوان</span>
          </Button>
        </div>

        {addresses.length === 0 ? (
          <p className="text-body-md text-text-muted">لا توجد عناوين محفوظة حاليًا.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="p-3 rounded-md border border-border bg-page flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-label-md text-text">
                    <MapPin className="w-4 h-4 text-primary shrink-0" />
                    <span>{addr.label}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditAddress(addr)}
                      aria-label="تعديل العنوان"
                      className="p-1 text-text-muted hover:text-text cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label="حذف العنوان"
                      className="p-1 text-text-muted hover:text-status-cancelled-text cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="text-body-sm text-text-muted">
                  {addr.street}
                  {addr.building ? `، عمارة ${addr.building}` : ''}
                  {addr.floor ? `، الدور ${addr.floor}` : ''}
                  {addr.apt ? `، شقة ${addr.apt}` : ''}
                  {addr.area ? ` — ${addr.area}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={addrModalOpen}
        onClose={() => setAddrModalOpen(false)}
        title={editingAddr ? 'تعديل العنوان' : 'إضافة عنوان جديد'}
      >
        <form onSubmit={handleAddressSubmit} className="flex flex-col gap-3">
          <Input
            label="اسم العنوان (مثل: المنزل)"
            required
            value={addrLabel}
            onChange={(e) => setAddrLabel(e.target.value)}
          />
          <Input
            label="المنطقة / المحافظة"
            required
            value={addrArea}
            onChange={(e) => setAddrArea(e.target.value)}
          />
          <Input
            label="الشارع"
            required
            value={addrStreet}
            onChange={(e) => setAddrStreet(e.target.value)}
          />
          <div className="grid grid-cols-3 gap-2">
            <Input
              label="العمارة"
              value={addrBuilding}
              onChange={(e) => setAddrBuilding(e.target.value)}
            />
            <Input
              label="الدور"
              value={addrFloor}
              onChange={(e) => setAddrFloor(e.target.value)}
            />
            <Input
              label="الشقة"
              value={addrApt}
              onChange={(e) => setAddrApt(e.target.value)}
            />
          </div>
          <Input
            label="علامة مميزة (اختياري)"
            value={addrLandmark}
            onChange={(e) => setAddrLandmark(e.target.value)}
          />
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="secondary" onClick={() => setAddrModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={savingAddr}>
              {savingAddr ? 'جارٍ الحفظ...' : 'حفظ العنوان'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
