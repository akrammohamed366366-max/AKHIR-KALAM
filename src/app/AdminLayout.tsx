import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  ReceiptText,
  Settings,
  ShieldAlert,
  Store,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { STORE_NAME } from '../config';
import { db } from '../firebase/config';
import { initializeOrdersCounter } from '../firebase/db';
import { subscribeNewOrders } from '../firebase/orders';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { useStore } from '../hooks/useStore';
import {
  loadSoundEnabled,
  saveSoundEnabled,
  unlockAdminAudio,
} from '../lib/soundAlert';
import { PermissionKey } from '../types';
import { Button, Skeleton, Toast } from '../components/ui';

interface AdminAlertsContextValue {
  newOrdersCount: number;
  soundEnabled: boolean;
  hasUserInteracted: boolean;
  toggleSound: () => void;
}

const AdminAlertsContext = createContext<AdminAlertsContextValue>({
  newOrdersCount: 0,
  soundEnabled: true,
  hasUserInteracted: false,
  toggleSound: () => {},
});

export function useAdminAlerts(): AdminAlertsContextValue {
  return useContext(AdminAlertsContext);
}

export interface AdminLayoutProps {
  title: string;
  requiredPermission?: PermissionKey;
  adminOnly?: boolean;
  children: React.ReactNode;
}

interface AdminNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end: boolean;
  permission?: PermissionKey;
  adminOnly?: boolean;
}

const ADMIN_NAV: AdminNavItem[] = [
  { to: '/admin', label: 'نظرة عامة', icon: LayoutDashboard, end: true, permission: 'reports_view' },
  { to: '/admin/orders', label: 'الطلبات', icon: ReceiptText, end: false, permission: 'orders_view' },
  { to: '/admin/new-order', label: 'طلب يدوي', icon: PlusCircle, end: false, permission: 'orders_manage' },
  { to: '/admin/catalog', label: 'المنتجات', icon: Package, end: false, permission: 'catalog_manage' },
  { to: '/admin/staff', label: 'الموظفين', icon: Users, end: false, adminOnly: true },
  { to: '/admin/activity', label: 'سجل العمليات', icon: History, end: false, permission: 'reports_view' },
  { to: '/admin/settings', label: 'الإعدادات', icon: Settings, end: false, permission: 'settings_manage' },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  title,
  requiredPermission,
  adminOnly = false,
  children,
}) => {
  const { settings } = useStore();
  const { firebaseUser, signOut } = useAuth();
  const { isStaff, isAdmin, isHardAdmin, can, loading } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const [newOrdersCount, setNewOrdersCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const interactedRef = useRef(false);

  useEffect(() => {
    if (interactedRef.current) return;
    const markInteracted = () => {
      if (!interactedRef.current) {
        interactedRef.current = true;
        setHasUserInteracted(true);
      }
      unlockAdminAudio();
    };

    window.addEventListener('pointerdown', markInteracted, { passive: true });
    window.addEventListener('keydown', markInteracted, { passive: true });
    window.addEventListener('touchstart', markInteracted, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
      window.removeEventListener('touchstart', markInteracted);
    };
  }, []);

  const toggleSound = useCallback(() => {
    if (!interactedRef.current) {
      interactedRef.current = true;
      setHasUserInteracted(true);
    }
    unlockAdminAudio();
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (isHardAdmin) {
      initializeOrdersCounter().catch((err) => {
        console.error('Failed to initialize orders counter:', err);
      });
    }
  }, [isHardAdmin]);

  const displayName = settings.storeName || STORE_NAME;

  const allowedNav = useMemo(
    () =>
      ADMIN_NAV.filter((item) => {
        if (item.adminOnly) return isAdmin;
        if (item.permission) return can(item.permission);
        return true;
      }),
    [isAdmin, can]
  );

  const mobileQuickNav = useMemo(() => allowedNav.slice(0, 4), [allowedNav]);

  const hasRouteAccess = useMemo(() => {
    if (!firebaseUser) return false;
    if (!isAdmin && !isStaff) return false;
    if (adminOnly) return isAdmin;
    if (requiredPermission) return can(requiredPermission);
    return true;
  }, [firebaseUser, isAdmin, isStaff, adminOnly, requiredPermission, can]);

  const canViewOrders = Boolean(firebaseUser && (isAdmin || isStaff) && can('orders_view'));

  useEffect(() => {
    if (!db || !canViewOrders) {
      setNewOrdersCount(0);
      return;
    }

    let unsub: (() => void) | undefined;
    try {
      unsub = subscribeNewOrders(
        (list) => {
          setNewOrdersCount(list.length);
        },
        (err) => {
          console.error('Failed to subscribe new orders badge count:', err);
        },
        200
      );
    } catch (err) {
      console.error('Failed to start new orders badge subscription:', err);
    }

    return () => {
      unsub?.();
    };
  }, [canViewOrders]);

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  if (loading) {
    return (
      <div dir="rtl" className="min-h-screen bg-page text-text p-6 flex flex-col gap-4 max-w-4xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!hasRouteAccess) {
    return (
      <div dir="rtl" className="min-h-screen bg-page text-text flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-surface border border-border rounded-md p-6 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-md bg-status-cancelled-bg text-status-cancelled-text flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-headline-md text-text">ملكش صلاحية الدخول هنا</h1>
          <p className="text-body-md text-text-muted">
            هذا القسم مخصص لإدارة المتجر والموظفين المصرح لهم فقط.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button onClick={() => navigate('/')}>العودة للرئيسية</Button>
            {!firebaseUser && (
              <Button
                variant="secondary"
                onClick={() =>
                  navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`)
                }
              >
                تسجيل الدخول
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const SoundToggleButton = (compact = false) => (
    <button
      type="button"
      onClick={toggleSound}
      aria-pressed={soundEnabled}
      aria-label={soundEnabled ? 'كتم صوت تنبيه الطلبات' : 'تفعيل صوت تنبيه الطلبات'}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-body-sm font-bold transition-colors duration-150 cursor-pointer ${
        compact
          ? 'border-on-dark/25 text-on-dark hover:bg-on-dark/10'
          : soundEnabled
          ? 'border-border bg-page text-text hover:bg-surface-placeholder/50'
          : 'border-border bg-surface text-text-muted hover:bg-page'
      }`}
    >
      {soundEnabled ? <Volume2 className="w-4 h-4 text-olive" /> : <VolumeX className="w-4 h-4" />}
      <span>{soundEnabled ? 'الصوت: مفعّل' : 'الصوت: مكتوم'}</span>
    </button>
  );

  return (
    <AdminAlertsContext.Provider
      value={{
        newOrdersCount,
        soundEnabled,
        hasUserInteracted,
        toggleSound,
      }}
    >
      <div dir="rtl" className="min-h-screen flex flex-col lg:flex-row bg-page text-text">
        {/* DESKTOP RIGHT SIDEBAR */}
        <aside className="hidden lg:flex w-[256px] shrink-0 bg-dark text-on-dark flex-col justify-between min-h-screen sticky top-0 h-screen">
          <div className="p-4 flex flex-col gap-6 overflow-y-auto">
            <div className="pb-4 border-b border-on-dark/15">
              <div className="text-title-md text-on-dark">{displayName}</div>
              <div className="text-body-sm text-on-dark-muted">لوحة الإدارة</div>
            </div>

            <nav aria-label="قائمة الإدارة" className="flex flex-col gap-1">
              {allowedNav.map((item) => {
                const Icon = item.icon;
                const showOrdersBadge = item.to === '/admin/orders' && newOrdersCount > 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-md text-body-md font-bold transition-colors duration-150 ${
                        isActive
                          ? 'bg-primary text-on-primary'
                          : 'text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {showOrdersBadge && (
                      <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-status-cancelled-text text-on-primary text-[11px] font-bold leading-none tabular-nums">
                        {newOrdersCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-on-dark/15 flex flex-col gap-1">
            <Link
              to="/"
              className="flex items-center gap-3 px-3 py-2.5 rounded-md text-body-md text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10 transition-colors duration-150"
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>عرض المتجر</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-3 px-3 py-2.5 rounded-md text-body-md text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10 transition-colors duration-150 cursor-pointer w-full text-right"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </aside>

        {/* MAIN COLUMN */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* MOBILE SLIM HEADER (< lg) */}
          <header className="lg:hidden bg-dark text-on-dark border-b border-border sticky top-0 z-30">
            <div className="px-4 h-14 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-expanded={menuOpen}
                  aria-label="فتح قائمة الإدارة"
                  className="w-11 h-11 rounded-md border border-on-dark/25 flex items-center justify-center text-on-dark hover:bg-on-dark/10 shrink-0 cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <span className="text-title-md truncate">{title}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canViewOrders && SoundToggleButton(true)}
              </div>
            </div>
          </header>

          {/* DESKTOP TITLE BAR (>= lg) */}
          <div className="hidden lg:block bg-surface border-b border-border sticky top-0 z-20">
            <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between">
              <h1 className="text-headline-lg text-text">{title}</h1>
              <div className="flex items-center gap-3">
                {canViewOrders && SoundToggleButton(false)}
                <Link
                  to="/"
                  className="text-body-sm font-bold text-primary hover:underline"
                >
                  عرض المتجر
                </Link>
              </div>
            </div>
          </div>

          {/* PAGE CONTENT */}
          <main className="flex-1 p-4 md:p-6 pb-24 lg:pb-8 min-w-0 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>

        {/* MOBILE SLIDE-IN NAVIGATION DRAWER (< lg) */}
        {menuOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-dark/50 flex justify-start"
            onClick={() => setMenuOpen(false)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-[280px] max-w-[85vw] bg-dark text-on-dark h-full flex flex-col justify-between p-4 overflow-y-auto"
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-center justify-between border-b border-on-dark/15 pb-3">
                  <div>
                    <div className="text-title-md text-on-dark">{displayName}</div>
                    <div className="text-body-sm text-on-dark-muted">لوحة الإدارة</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="إغلاق القائمة"
                    className="w-11 h-11 rounded-md flex items-center justify-center text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav aria-label="قائمة الإدارة الجانبية" className="flex flex-col gap-1">
                  {allowedNav.map((item) => {
                    const Icon = item.icon;
                    const showOrdersBadge = item.to === '/admin/orders' && newOrdersCount > 0;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 min-h-11 rounded-md text-body-md font-bold transition-colors duration-150 ${
                            isActive
                              ? 'bg-primary text-on-primary'
                              : 'text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="flex-1">{item.label}</span>
                        {showOrdersBadge && (
                          <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-status-cancelled-text text-on-primary text-[11px] font-bold leading-none tabular-nums">
                            {newOrdersCount}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </nav>
              </div>

              <div className="border-t border-on-dark/15 pt-3 flex flex-col gap-1">
                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-3 min-h-11 rounded-md text-body-md text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10"
                >
                  <Store className="w-4 h-4" />
                  <span>عرض المتجر</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-3 px-3 min-h-11 rounded-md text-body-md text-on-dark-muted hover:text-on-dark hover:bg-on-dark/10 text-right cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* MOBILE BOTTOM QUICK-NAV BAR (< lg) */}
        <nav
          aria-label="التنقل السريع للإدارة"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border h-16 flex items-stretch justify-around"
        >
          {mobileQuickNav.map((item) => {
            const Icon = item.icon;
            const showOrdersBadge = item.to === '/admin/orders' && newOrdersCount > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex-1 flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
                    isActive ? 'text-primary font-bold' : 'text-text-muted'
                  }`
                }
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {showOrdersBadge && (
                    <span className="absolute -top-1.5 -left-2.5 min-w-4 h-4 px-1 rounded-full bg-status-cancelled-text text-on-primary text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                      {newOrdersCount}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-full px-1">{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="المزيد من الأقسام"
            className="flex-1 flex flex-col items-center justify-center gap-0.5 text-[11px] text-text-muted cursor-pointer"
          >
            <Menu className="w-5 h-5" />
            <span>المزيد</span>
          </button>
        </nav>

        <Toast />
      </div>
    </AdminAlertsContext.Provider>
  );
};
