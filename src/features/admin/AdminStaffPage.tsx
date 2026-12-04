import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL } from '../../config';
import { db } from '../../firebase/config';
import {
  deleteStaffMember,
  saveStaffMember,
  searchUsersByEmailPrefix,
  subscribeAllStaff,
} from '../../firebase/db';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import {
  FirestoreStaffDoc,
  FirestoreUserDoc,
  PermissionKey,
  PermissionsMap,
} from '../../types';
import { Button, Card, EmptyState, Input, Modal, Skeleton } from '../../components/ui';

type PresetKey = 'full_admin' | 'cashier' | 'catalog_manager' | 'custom';

interface PresetDefinition {
  label: string;
  role: 'admin' | 'staff';
  permissions: PermissionsMap;
}

const EMPTY_PERMISSIONS: PermissionsMap = {
  orders_view: false,
  orders_manage: false,
  catalog_manage: false,
  reports_view: false,
  settings_manage: false,
};

const PRESETS: Record<Exclude<PresetKey, 'custom'>, PresetDefinition> = {
  full_admin: {
    label: 'مدير',
    role: 'admin',
    permissions: {
      orders_view: true,
      orders_manage: true,
      catalog_manage: true,
      reports_view: true,
      settings_manage: true,
    },
  },
  cashier: {
    label: 'كاشير/طلبات',
    role: 'staff',
    permissions: {
      orders_view: true,
      orders_manage: true,
      catalog_manage: false,
      reports_view: false,
      settings_manage: false,
    },
  },
  catalog_manager: {
    label: 'إدارة منتجات',
    role: 'staff',
    permissions: {
      orders_view: false,
      orders_manage: false,
      catalog_manage: true,
      reports_view: false,
      settings_manage: false,
    },
  },
};

const PERMISSION_ITEMS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'orders_view', label: 'عرض الطلبات' },
  { key: 'orders_manage', label: 'إدارة الطلبات والطلب اليدوي' },
  { key: 'catalog_manage', label: 'إدارة المنتجات والفئات' },
  { key: 'reports_view', label: 'عرض التقارير والملخص' },
  { key: 'settings_manage', label: 'إدارة إعدادات المتجر' },
];

interface DrawerTarget {
  uid: string;
  name: string;
  email: string;
  isExistingStaff: boolean;
}

function getPresetLabel(preset: string, role: 'admin' | 'staff'): string {
  if (preset === 'full_admin' || role === 'admin') return 'مدير';
  if (preset === 'cashier') return 'كاشير/طلبات';
  if (preset === 'catalog_manager') return 'إدارة منتجات';
  return 'مخصص';
}

export const AdminStaffPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { isHardAdmin } = usePermissions();
  const { showToast } = useStore();

  // Existing staff list
  const [staff, setStaff] = useState<FirestoreStaffDoc[]>([]);
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffErrorCode, setStaffErrorCode] = useState<string | null>(null);
  const [tableFilter, setTableFilter] = useState('');

  // Email prefix search in users collection (isHardAdmin only)
  const [emailSearch, setEmailSearch] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [searchResults, setSearchResults] = useState<FirestoreUserDoc[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchErrorCode, setSearchErrorCode] = useState<string | null>(null);

  // Permissions drawer state
  const [drawerTarget, setDrawerTarget] = useState<DrawerTarget | null>(null);
  const [drawerName, setDrawerName] = useState('');
  const [drawerPreset, setDrawerPreset] = useState<PresetKey>('cashier');
  const [drawerPermissions, setDrawerPermissions] = useState<PermissionsMap>({
    ...PRESETS.cashier.permissions,
  });
  const [drawerActive, setDrawerActive] = useState(true);
  const [savingDrawer, setSavingDrawer] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerErrorCode, setDrawerErrorCode] = useState<string | null>(null);

  // Quick toggle & delete confirmation modal
  const [togglingUid, setTogglingUid] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<FirestoreStaffDoc | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteErrorCode, setDeleteErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!db) {
      setStaffLoading(false);
      setStaffError('إعدادات Firebase ناقصة');
      setStaffErrorCode('firebase/not-configured');
      return;
    }

    const unsub = subscribeAllStaff(
      (list) => {
        setStaff(list);
        setStaffError(null);
        setStaffErrorCode(null);
        setStaffLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe staff list:', err);
        const mapped = mapFirestoreError(err, 'تعذر تحميل قائمة الموظفين.');
        setStaffError(mapped.message);
        setStaffErrorCode(mapped.code);
        setStaffLoading(false);
      },
      50
    );

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!drawerTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingDrawer) setDrawerTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerTarget, savingDrawer]);

  // Debounced search in users collection by email prefix (>= 3 chars)
  useEffect(() => {
    if (!isHardAdmin || !db) return;

    const trimmed = emailSearch.trim().toLowerCase();
    if (trimmed.length < 3) {
      setSearchResults([]);
      setSearchingUsers(false);
      setSearchError(null);
      setSearchErrorCode(null);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);
    setSearchError(null);
    setSearchErrorCode(null);

    const timer = window.setTimeout(async () => {
      try {
        const users = await searchUsersByEmailPrefix(trimmed, 10);
        if (!cancelled) {
          setSearchResults(users);
        }
      } catch (err) {
        console.error('Failed to search users by email:', err);
        if (!cancelled) {
          setSearchResults([]);
          const mapped = mapFirestoreError(err, 'تعذر البحث في حسابات المستخدمين.');
          setSearchError(mapped.message);
          setSearchErrorCode(mapped.code);
        }
      } finally {
        if (!cancelled) {
          setSearchingUsers(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [emailSearch, isHardAdmin]);

  const staffByUid = useMemo(() => {
    const map: Record<string, FirestoreStaffDoc> = {};
    for (const m of staff) {
      map[m.uid] = m;
    }
    return map;
  }, [staff]);

  const filteredStaff = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) => s.email.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [staff, tableFilter]);

  const isSelfUser = (uid: string, email: string): boolean => {
    if (firebaseUser?.uid && uid === firebaseUser.uid) return true;
    return email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
  };

  const openDrawerForUser = (user: FirestoreUserDoc) => {
    if (!isHardAdmin || isSelfUser(user.uid, user.email)) return;
    const existing = staffByUid[user.uid];
    if (existing) {
      openDrawerForStaff(existing);
      return;
    }

    setDrawerTarget({
      uid: user.uid,
      name: user.name || 'موظف',
      email: user.email,
      isExistingStaff: false,
    });
    setDrawerName(user.name || '');
    setDrawerPreset('cashier');
    setDrawerPermissions({ ...PRESETS.cashier.permissions });
    setDrawerActive(true);
    setDrawerError(null);
    setDrawerErrorCode(null);
  };

  const openDrawerForStaff = (member: FirestoreStaffDoc) => {
    if (!isHardAdmin || isSelfUser(member.uid, member.email)) return;
    const presetKey: PresetKey =
      member.preset === 'full_admin' ||
      member.preset === 'cashier' ||
      member.preset === 'catalog_manager'
        ? member.preset
        : 'custom';

    setDrawerTarget({
      uid: member.uid,
      name: member.name,
      email: member.email,
      isExistingStaff: true,
    });
    setDrawerName(member.name);
    setDrawerPreset(presetKey);
    setDrawerPermissions({
      orders_view: Boolean(member.permissions?.orders_view),
      orders_manage: Boolean(member.permissions?.orders_manage),
      catalog_manage: Boolean(member.permissions?.catalog_manage),
      reports_view: Boolean(member.permissions?.reports_view),
      settings_manage: Boolean(member.permissions?.settings_manage),
    });
    setDrawerActive(Boolean(member.active));
    setDrawerError(null);
    setDrawerErrorCode(null);
  };

  const handleSelectPreset = (presetKey: Exclude<PresetKey, 'custom'>) => {
    setDrawerPreset(presetKey);
    setDrawerPermissions({ ...PRESETS[presetKey].permissions });
  };

  const handleTogglePermission = (key: PermissionKey) => {
    setDrawerPermissions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      setDrawerPreset('custom');
      return next;
    });
  };

  const handleSaveDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerTarget || !isHardAdmin) return;
    if (isSelfUser(drawerTarget.uid, drawerTarget.email)) {
      setDrawerError('لا يمكن تعديل صلاحيات الحساب الحالي.');
      return;
    }

    const safeName = drawerName.trim().slice(0, 80);
    if (!safeName) {
      setDrawerError('اسم الموظف مطلوب.');
      return;
    }

    const hasAnyPermission = Object.values(drawerPermissions).some(Boolean);
    if (drawerActive && !hasAnyPermission) {
      setDrawerError('اختر صلاحية واحدة على الأقل قبل تفعيل الحساب.');
      return;
    }

    const role: 'admin' | 'staff' = drawerPreset === 'full_admin' ? 'admin' : 'staff';
    const finalPermissions: PermissionsMap =
      role === 'admin' ? { ...PRESETS.full_admin.permissions } : { ...drawerPermissions };

    setSavingDrawer(true);
    setDrawerError(null);
    setDrawerErrorCode(null);

    try {
      await saveStaffMember({
        uid: drawerTarget.uid,
        name: safeName,
        email: drawerTarget.email.trim().toLowerCase(),
        role,
        preset: drawerPreset,
        permissions: finalPermissions,
        active: drawerActive,
        createdBy: firebaseUser?.uid ?? '',
      });
      showToast(drawerTarget.isExistingStaff ? 'تم تحديث صلاحيات الموظف' : 'تمت إضافة الموظف بنجاح');
      setDrawerTarget(null);
    } catch (err) {
      console.error('Failed to save staff member:', err);
      const mapped = mapFirestoreError(err, 'تعذر حفظ بيانات الموظف.');
      setDrawerError(mapped.message);
      setDrawerErrorCode(mapped.code);
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleToggleActive = async (member: FirestoreStaffDoc) => {
    if (!isHardAdmin || isSelfUser(member.uid, member.email)) return;
    setTogglingUid(member.uid);
    try {
      await saveStaffMember({
        uid: member.uid,
        name: member.name,
        email: member.email,
        role: member.role,
        preset: member.preset,
        permissions: member.permissions ?? EMPTY_PERMISSIONS,
        active: !member.active,
        createdBy: member.createdBy ?? firebaseUser?.uid ?? '',
      });
      showToast(!member.active ? 'تم تفعيل حساب الموظف' : 'تم تعطيل حساب الموظف');
    } catch (err) {
      console.error('Failed to toggle staff active:', err);
      showToast('تعذر تحديث حالة الحساب');
    } finally {
      setTogglingUid(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmRemove || !isHardAdmin) return;
    if (isSelfUser(confirmRemove.uid, confirmRemove.email)) return;

    setDeleting(true);
    setDeleteError(null);
    setDeleteErrorCode(null);
    try {
      await deleteStaffMember(confirmRemove.uid);
      setConfirmRemove(null);
      showToast('تمت إزالة الموظف');
    } catch (err) {
      console.error('Failed to delete staff member:', err);
      const mapped = mapFirestoreError(err, 'تعذر إزالة الموظف.');
      setDeleteError(mapped.message);
      setDeleteErrorCode(mapped.code);
    } finally {
      setDeleting(false);
    }
  };

  if (staffLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (staffError) {
    return (
      <div className="flex flex-col gap-3">
        <EmptyState title="خطأ في التحميل" description={staffError} />
        {staffErrorCode && (
          <p className="text-center text-body-sm text-text-muted" dir="ltr">
            {staffErrorCode}
          </p>
        )}
      </div>
    );
  }

  const trimmedEmailQuery = emailSearch.trim();

  return (
    <div className="flex flex-col gap-6">
      {!isHardAdmin && (
        <Card className="bg-status-confirmed-bg border-status-confirmed-text/20 text-status-confirmed-text text-body-md">
          وضع العرض فقط: إضافة أو تعديل أو حذف الموظفين متاح لحساب صاحب المتجر الرئيسي فقط.
        </Card>
      )}

      {/* Search Users by Email (Owner Only) */}
      {isHardAdmin && (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-title-md text-text">إضافة موظف بالبحث عن الحساب</h2>
            <p className="text-body-sm text-text-muted">
              ابحث بالبريد الإلكتروني لحساب مسجّل مسبقًا في المتجر لمنحه صلاحيات موظف.
            </p>
          </div>

          <div className="relative max-w-md">
            <input
              type="search"
              dir="ltr"
              value={emailSearch}
              onChange={(e) => setEmailSearch(e.target.value)}
              placeholder="ابحث بالبريد الإلكتروني"
              aria-label="ابحث بالبريد الإلكتروني"
              className="w-full h-11 pr-10 pl-3 bg-page border border-border rounded-md text-body-md text-right placeholder:text-right focus:outline-none focus:border-primary"
            />
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {trimmedEmailQuery.length > 0 && trimmedEmailQuery.length < 3 && (
            <p className="text-body-sm text-text-muted">اكتب 3 أحرف على الأقل لبدء البحث.</p>
          )}

          {searchingUsers && (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          )}

          {searchError && (
            <div className="p-3 rounded-md border border-status-cancelled-text bg-status-cancelled-bg text-status-cancelled-text text-body-sm flex flex-col gap-1">
              <span>{searchError}</span>
              {searchErrorCode && (
                <span className="text-xs opacity-80" dir="ltr">
                  {searchErrorCode}
                </span>
              )}
            </div>
          )}

          {!searchingUsers &&
            !searchError &&
            trimmedEmailQuery.length >= 3 &&
            searchResults.length === 0 && (
              <p className="text-body-sm text-text-muted">
                لا توجد حسابات مسجلة مطابقة لهذا البريد الإلكتروني.
              </p>
            )}

          {!searchingUsers && searchResults.length > 0 && (
            <div className="flex flex-col gap-2">
              {searchResults.map((user) => {
                const existingStaff = staffByUid[user.uid];
                const isSelf = isSelfUser(user.uid, user.email);
                return (
                  <div
                    key={user.uid}
                    className="p-3 rounded-md border border-border bg-page flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-label-md text-text">{user.name || 'مستخدم'}</span>
                        {existingStaff && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-label-sm bg-status-packed-bg text-status-packed-text">
                            موظف
                          </span>
                        )}
                        {isSelf && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-label-sm bg-surface-placeholder text-text-muted">
                            الحساب الحالي
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-body-sm text-text-muted">
                        <span dir="ltr">{user.email}</span>
                        {user.phone && <span dir="ltr">{user.phone}</span>}
                      </div>
                    </div>

                    {!isSelf && (
                      <Button
                        size="sm"
                        variant={existingStaff ? 'secondary' : 'primary'}
                        onClick={() => openDrawerForUser(user)}
                      >
                        {existingStaff ? (
                          <>
                            <Pencil className="w-3.5 h-3.5" />
                            <span>تعديل الصلاحيات</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>إضافة كموظف</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Existing Staff Table */}
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title-md text-text">الموظفون الحاليون ({filteredStaff.length})</h2>
          <div className="relative w-full sm:w-64">
            <input
              type="search"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              placeholder="بحث بالاسم أو البريد..."
              className="w-full h-9 pr-9 pl-3 bg-page border border-border rounded-md text-body-sm focus:outline-none focus:border-primary"
            />
            <Search className="w-4 h-4 text-text-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {filteredStaff.length === 0 ? (
          <EmptyState
            title="لا يوجد موظفون حاليًا"
            description="ابحث عن مستخدم مسجّل بالبريد الإلكتروني لإضافته كموظف."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-border text-label-sm text-text-muted">
                  <th className="py-2.5 px-2">الاسم</th>
                  <th className="py-2.5 px-2">البريد الإلكتروني</th>
                  <th className="py-2.5 px-2">القالب</th>
                  <th className="py-2.5 px-2">الصلاحيات</th>
                  <th className="py-2.5 px-2">الحالة</th>
                  {isHardAdmin && <th className="py-2.5 px-2">إجراءات</th>}
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((member) => {
                  const isSelf = isSelfUser(member.uid, member.email);
                  const activePermLabels = PERMISSION_ITEMS.filter(
                    (p) => member.role === 'admin' || member.permissions?.[p.key]
                  ).map((p) => p.label);

                  return (
                    <tr
                      key={member.uid}
                      className="border-b border-border last:border-none text-body-md align-top"
                    >
                      <td className="py-3 px-2 font-bold text-text">{member.name}</td>
                      <td className="py-3 px-2 text-text-muted" dir="ltr">
                        {member.email}
                      </td>
                      <td className="py-3 px-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-page border border-border text-label-sm text-text">
                          {getPresetLabel(member.preset, member.role)}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {activePermLabels.length > 0 ? (
                            activePermLabels.map((lbl) => (
                              <span
                                key={lbl}
                                className="inline-flex items-center px-2 py-0.5 rounded-sm bg-surface-placeholder text-text text-body-sm"
                              >
                                {lbl}
                              </span>
                            ))
                          ) : (
                            <span className="text-body-sm text-text-muted">بدون صلاحيات</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-sm text-label-sm ${
                            member.active
                              ? 'bg-status-delivered-bg text-status-delivered-text'
                              : 'bg-status-cancelled-bg text-status-cancelled-text'
                          }`}
                        >
                          {member.active ? 'نشط' : 'معطّل'}
                        </span>
                      </td>
                      {isHardAdmin && (
                        <td className="py-3 px-2">
                          {isSelf ? (
                            <span className="text-body-sm text-text-muted">الحساب الحالي</span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openDrawerForStaff(member)}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>تعديل</span>
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={togglingUid === member.uid}
                                onClick={() => void handleToggleActive(member)}
                              >
                                {member.active ? (
                                  <>
                                    <ShieldOff className="w-3.5 h-3.5" />
                                    <span>تعطيل</span>
                                  </>
                                ) : (
                                  <>
                                    <Shield className="w-3.5 h-3.5" />
                                    <span>تفعيل</span>
                                  </>
                                )}
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteErrorCode(null);
                                  setConfirmRemove(member);
                                }}
                                aria-label={`حذف ${member.name}`}
                                className="text-status-cancelled-text border-status-cancelled-text/30 hover:bg-status-cancelled-bg"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Permissions Slide-over Drawer */}
      {drawerTarget && isHardAdmin && (
        <div
          className="fixed inset-0 z-50 bg-dark/40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-drawer-title"
          onClick={() => !savingDrawer && setDrawerTarget(null)}
        >
          <aside
            className="w-full max-w-lg bg-surface h-full border-r border-border flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
              <h2 id="staff-drawer-title" className="text-title-md text-text">
                {drawerTarget.isExistingStaff ? 'تعديل صلاحيات الموظف' : 'إضافة موظف وتحديد الصلاحيات'}
              </h2>
              <button
                type="button"
                disabled={savingDrawer}
                onClick={() => setDrawerTarget(null)}
                aria-label="إغلاق"
                className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-page cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDrawer} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
                {drawerError && (
                  <div className="p-3 rounded-md border border-status-cancelled-text bg-status-cancelled-bg text-status-cancelled-text text-body-sm flex flex-col gap-1">
                    <span>{drawerError}</span>
                    {drawerErrorCode && (
                      <span className="text-xs opacity-80" dir="ltr">
                        {drawerErrorCode}
                      </span>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-md border border-border bg-page flex flex-col gap-1">
                  <span className="text-label-sm text-text-muted">البريد الإلكتروني للحساب</span>
                  <span className="text-body-md font-bold text-text" dir="ltr">
                    {drawerTarget.email}
                  </span>
                </div>

                <Input
                  label="اسم الموظف"
                  required
                  maxLength={80}
                  value={drawerName}
                  onChange={(e) => setDrawerName(e.target.value)}
                />

                {/* Presets */}
                <div className="flex flex-col gap-2 pt-2 border-t border-border">
                  <span className="text-label-sm text-text">القوالب الجاهزة</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(PRESETS) as Array<Exclude<PresetKey, 'custom'>>).map((key) => {
                      const selected = drawerPreset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSelectPreset(key)}
                          className={`h-10 px-2 rounded-md border text-label-sm transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1 ${
                            selected
                              ? 'bg-dark text-on-dark border-dark'
                              : 'bg-surface text-text border-border hover:bg-page'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span>{PRESETS[key].label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {drawerPreset === 'custom' && (
                    <span className="text-body-sm text-text-muted">
                      الوضع الحالي: صلاحيات مخصصة
                    </span>
                  )}
                </div>

                {/* Manual Permissions */}
                <div className="flex flex-col gap-2.5 pt-2 border-t border-border">
                  <span className="text-label-sm text-text">تحديد الصلاحيات يدويًا</span>
                  <div className="flex flex-col gap-2">
                    {PERMISSION_ITEMS.map((perm) => (
                      <label
                        key={perm.key}
                        className="flex items-center justify-between p-3 rounded-md border border-border bg-page cursor-pointer"
                      >
                        <span className="text-body-md text-text">{perm.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(drawerPermissions[perm.key])}
                          onChange={() => handleTogglePermission(perm.key)}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Active Toggle */}
                <div className="pt-2 border-t border-border">
                  <label className="flex items-center justify-between p-3 rounded-md border border-border bg-surface cursor-pointer">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-label-md text-text">تفعيل الحساب</span>
                      <span className="text-body-sm text-text-muted">
                        عند التعطيل يتوقف وصول الموظف للوحة التحكم فورًا.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={drawerActive}
                      onChange={(e) => setDrawerActive(e.target.checked)}
                      className="w-4 h-4 accent-olive cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div className="px-5 py-4 border-t border-border bg-surface flex items-center justify-end gap-2 shrink-0">
                <Button
                  variant="secondary"
                  disabled={savingDrawer}
                  onClick={() => setDrawerTarget(null)}
                >
                  إلغاء
                </Button>
                <Button type="submit" disabled={savingDrawer}>
                  {savingDrawer ? 'جاري الحفظ...' : 'حفظ الصلاحيات'}
                </Button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Confirm Delete Modal */}
      <Modal
        open={Boolean(confirmRemove)}
        onClose={() => !deleting && setConfirmRemove(null)}
        title="تأكيد إزالة الموظف"
      >
        {confirmRemove && (
          <div className="flex flex-col gap-4">
            <p className="text-body-md text-text">
              هل تريد إزالة <span className="font-bold">{confirmRemove.name}</span> من فريق العمل؟
              سيتوقف وصوله للوحة التحكم فورًا.
            </p>
            {deleteError && (
              <div className="p-3 rounded-md border border-status-cancelled-text bg-status-cancelled-bg text-status-cancelled-text text-body-sm flex flex-col gap-1">
                <span>{deleteError}</span>
                {deleteErrorCode && (
                  <span className="text-xs opacity-80" dir="ltr">
                    {deleteErrorCode}
                  </span>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={deleting}
                onClick={() => setConfirmRemove(null)}
              >
                إلغاء
              </Button>
              <Button
                variant="danger"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? 'جاري الإزالة...' : 'تأكيد الإزالة'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
