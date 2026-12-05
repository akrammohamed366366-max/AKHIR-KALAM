import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BellRing,
  ChevronDown,
  Grid,
  Heart,
  Home,
  LogOut,
  MapPin,
  ReceiptText,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { STORE_COPYRIGHT_YEAR, STORE_NAME } from '../config';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { useStore } from '../hooks/useStore';
import { formatPrice } from '../lib/format';
import { prefetchRoute } from '../lib/prefetch';
import { AssistantDrawer } from '../components/AssistantDrawer';
import { SearchBar } from '../components/SearchBar';
import { Toast } from '../components/ui';

export interface CustomerLayoutProps {
  children: React.ReactNode;
  minimalHeader?: boolean;
}

export const CustomerLayout: React.FC<CustomerLayoutProps> = ({
  children,
  minimalHeader = false,
}) => {
  const {
    cartCount,
    favoritesCount,
    priceDrops,
    dismissPriceDrop,
    settings,
    searchQuery,
    setSearchQuery,
  } = useStore();
  const { firebaseUser, userProfile, signOut } = useAuth();
  const { isAdmin, isStaff, firstAllowedAdminRoute } = usePermissions();

  const navigate = useNavigate();
  const location = useLocation();
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(() => Boolean(searchQuery));
  const menuRef = useRef<HTMLDivElement>(null);

  const displayName = settings.storeName || STORE_NAME;
  const canAccessAdmin = isAdmin || isStaff;
  const userLabel =
    userProfile?.name || firebaseUser?.displayName || 'حسابي';

  useEffect(() => {
    setAccountMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    setLocalSearch(searchQuery);
    if (searchQuery) {
      setMobileSearchOpen(true);
    }
  }, [searchQuery]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountMenuOpen]);

  const handleSearchChange = (value: string) => {
    setLocalSearch(value);
    setSearchQuery(value);
  };

  const submitSearch = () => {
    setSearchQuery(localSearch.trim());
    if (location.pathname !== '/shop') {
      navigate('/shop');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitSearch();
  };

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await signOut();
    navigate('/');
  };

  return (
    <div dir="rtl" className="min-h-screen flex flex-col bg-page text-text">
      {/* Slim Non-Sticky Top Notice Bar */}
      <div className="bg-dark text-on-dark text-body-sm py-1.5 px-4 text-center">
        {settings.acceptingOrders
          ? 'الدفع كاش عند الاستلام — توصيل لجميع المحافظات'
          : settings.closedMessage}
      </div>

      {/* Responsive Sticky Header: Dedicated Desktop vs Mobile Structure */}
      <header className="sticky top-0 z-30 bg-surface border-b border-border">
        {/* DESKTOP HEADER (md+) */}
        <div className="hidden md:flex max-w-[1360px] mx-auto px-6 lg:px-8 h-16 items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark + Primary Links */}
          <div className="flex items-center gap-6 lg:gap-8 shrink-0">
            <Link
              to="/"
              className="text-headline-lg text-text whitespace-nowrap shrink-0"
            >
              {displayName}
            </Link>

            {!minimalHeader && (
              <nav aria-label="التنقل الرئيسي" className="flex items-center gap-5 text-body-md">
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) =>
                    `whitespace-nowrap shrink-0 transition-colors duration-150 ${
                      isActive ? 'text-primary font-bold' : 'text-text-muted hover:text-text'
                    }`
                  }
                >
                  الرئيسية
                </NavLink>
                <NavLink
                  to="/shop"
                  onMouseEnter={() => prefetchRoute('/shop')}
                  onFocus={() => prefetchRoute('/shop')}
                  className={({ isActive }) =>
                    `whitespace-nowrap shrink-0 transition-colors duration-150 ${
                      isActive ? 'text-primary font-bold' : 'text-text-muted hover:text-text'
                    }`
                  }
                >
                  المتجر
                </NavLink>
                <NavLink
                  to="/locations"
                  onMouseEnter={() => prefetchRoute('/locations')}
                  onFocus={() => prefetchRoute('/locations')}
                  className={({ isActive }) =>
                    `whitespace-nowrap shrink-0 transition-colors duration-150 ${
                      isActive ? 'text-primary font-bold' : 'text-text-muted hover:text-text'
                    }`
                  }
                >
                  نقاط العرض
                </NavLink>
                {firebaseUser && (
                  <NavLink
                    to="/orders"
                    onMouseEnter={() => prefetchRoute('/orders')}
                    onFocus={() => prefetchRoute('/orders')}
                    className={({ isActive }) =>
                      `hidden lg:inline-block whitespace-nowrap shrink-0 transition-colors duration-150 ${
                        isActive ? 'text-primary font-bold' : 'text-text-muted hover:text-text'
                      }`
                    }
                  >
                    طلباتي
                  </NavLink>
                )}
              </nav>
            )}
          </div>

          {/* Zone 2: Expandable Interactive Search */}
          {!minimalHeader && (
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center justify-center flex-1 min-w-0 mx-2"
            >
              <SearchBar
                value={localSearch}
                onChange={handleSearchChange}
                onSubmit={submitSearch}
                expandOnFocus
                size="lg"
              />
            </form>
          )}

          {/* Zone 3: Desktop Utility Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            {canAccessAdmin && (
              <Link
                to={firstAllowedAdminRoute || '/admin'}
                className="inline-flex items-center min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                لوحة التحكم
              </Link>
            )}

            {firebaseUser ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <User className="w-4 h-4" />
                  <span className="max-w-28 truncate">{userLabel}</span>
                  <ChevronDown className="w-4 h-4 text-text-muted" />
                </button>

                {accountMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-44 bg-surface border border-border rounded-md py-1 z-40">
                    <Link
                      to="/account"
                      className="flex items-center gap-2 px-3 py-2 text-body-sm text-text hover:bg-page"
                    >
                      <User className="w-4 h-4 text-text-muted" />
                      <span>بياناتي</span>
                    </Link>
                    <Link
                      to="/orders"
                      className="flex items-center gap-2 px-3 py-2 text-body-sm text-text hover:bg-page"
                    >
                      <ReceiptText className="w-4 h-4 text-text-muted" />
                      <span>طلباتي</span>
                    </Link>
                    <Link
                      to="/favorites"
                      className="flex items-center gap-2 px-3 py-2 text-body-sm text-text hover:bg-page"
                    >
                      <Heart className="w-4 h-4 text-text-muted" />
                      <span>المفضلة</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 text-body-sm text-status-cancelled-text hover:bg-page text-right cursor-pointer border-t border-border mt-1 pt-2"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                <span>تسجيل الدخول</span>
              </Link>
            )}

            <Link
              to="/favorites"
              onMouseEnter={() => prefetchRoute('/favorites')}
              onFocus={() => prefetchRoute('/favorites')}
              aria-label="قائمة المفضلة"
              className="relative inline-flex items-center gap-1.5 min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <Heart
                className={`w-4 h-4 ${
                  favoritesCount > 0 ? 'text-primary fill-primary' : 'text-text-muted'
                }`}
              />
              <span className="hidden xl:inline">المفضلة</span>
              {favoritesCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-sm bg-page border border-border text-text text-label-sm tabular-nums">
                  {favoritesCount}
                </span>
              )}
            </Link>

            <Link
              to="/cart"
              onMouseEnter={() => prefetchRoute('/cart')}
              onFocus={() => prefetchRoute('/cart')}
              aria-label="سلة التسوق"
              className="relative inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-md bg-primary text-on-primary text-body-sm font-bold hover:bg-primary-hover transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>السلة</span>
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-sm bg-surface text-text text-label-sm tabular-nums">
                {cartCount}
              </span>
            </Link>
          </div>
        </div>

        {/* MOBILE TOP APP BAR (< md) — Slim 56px touch-first bar */}
        <div className="md:hidden">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            <Link
              to="/"
              className="text-headline-md text-text truncate"
            >
              {displayName}
            </Link>

            <div className="flex items-center gap-1.5 shrink-0">
              {canAccessAdmin && (
                <Link
                  to={firstAllowedAdminRoute || '/admin'}
                  className="inline-flex items-center min-h-11 px-2.5 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page whitespace-nowrap"
                >
                  الإدارة
                </Link>
              )}

              {!minimalHeader && (
                <>
                  <Link
                    to="/locations"
                    aria-label="نقاط العرض والاستلام"
                    className="w-11 h-11 rounded-md border border-border bg-page text-text flex items-center justify-center transition-colors duration-150"
                  >
                    <MapPin className="w-5 h-5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileSearchOpen((prev) => !prev)}
                    aria-expanded={mobileSearchOpen}
                    aria-label="فتح البحث"
                    className={`w-11 h-11 rounded-md border flex items-center justify-center transition-colors duration-150 cursor-pointer ${
                      mobileSearchOpen
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-page text-text border-border'
                    }`}
                  >
                    {mobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
                  </button>
                </>
              )}

              {minimalHeader && (
                <Link
                  to="/cart"
                  aria-label="سلة التسوق"
                  className="inline-flex items-center gap-1 min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text"
                >
                  <ShoppingBag className="w-4 h-4 text-primary" />
                  <span className="tabular-nums">{cartCount}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Expandable Mobile Search Drawer Row */}
          {!minimalHeader && mobileSearchOpen && (
            <form onSubmit={handleSearchSubmit} className="px-4 pb-3 border-t border-border/60 pt-2 bg-surface">
              <SearchBar
                value={localSearch}
                onChange={handleSearchChange}
                onSubmit={submitSearch}
                size="md"
              />
            </form>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 md:px-6 lg:px-8 py-4 md:py-8">
        {priceDrops.length > 0 && (
          <div className="flex flex-col gap-2 mb-5" role="region" aria-label="تنبيهات انخفاض الأسعار">
            {priceDrops.map((drop) => (
              <div
                key={drop.productId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-surface border border-gold text-text"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BellRing className="w-4 h-4 text-gold shrink-0" />
                  <p className="text-body-sm">
                    <span className="font-bold">انخفض السعر!</span> أصبح سعر{' '}
                    <span className="font-bold">«{drop.productName}»</span>{' '}
                    <span className="font-bold text-primary tabular-nums">
                      {formatPrice(drop.currentPrice)}
                    </span>{' '}
                    <span className="text-text-muted tabular-nums">
                      بدلاً من {formatPrice(drop.previousPrice)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/product/${drop.productId}`}
                    onClick={() => dismissPriceDrop(drop.productId, drop.currentPrice)}
                    className="px-3 py-1.5 rounded-sm bg-primary text-on-primary text-label-sm hover:bg-primary-hover transition-colors duration-150"
                  >
                    عرض المنتج
                  </Link>
                  <button
                    type="button"
                    onClick={() => dismissPriceDrop(drop.productId, drop.currentPrice)}
                    aria-label="إغلاق تنبيه السعر"
                    className="p-1.5 rounded-sm text-text-muted hover:text-text hover:bg-page cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {children}
      </main>

      {/* Footer: Richer 3-Column Layout on Desktop, Compact on Mobile */}
      <footer className={`bg-dark text-on-dark mt-10 ${minimalHeader ? 'pb-8' : 'pb-24 md:pb-8'}`}>
        <div className="max-w-[1360px] mx-auto px-4 md:px-6 lg:px-8 py-8 md:py-10 grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-on-dark/10">
          <div className="flex flex-col gap-2">
            <span className="text-title-md text-on-dark">{displayName}</span>
            <p className="text-body-sm text-on-dark-muted max-w-xs">
              مشغولات ومنتجات يدوية مختارة بعناية — الدفع كاش عند الاستلام في جميع المحافظات.
            </p>
          </div>

          <nav aria-label="روابط المتجر" className="flex flex-col gap-2 text-body-sm">
            <span className="text-label-sm text-on-dark mb-1">تصفح المتجر</span>
            <div className="flex flex-wrap md:flex-col gap-x-5 gap-y-2">
              <Link to="/shop" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
                كل المنتجات
              </Link>
              <Link to="/favorites" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
                المفضلة
              </Link>
              <Link to="/locations" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
                نقاط العرض والاستلام
              </Link>
              <Link to="/cart" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
                سلة التسوق
              </Link>
            </div>
          </nav>

          <nav aria-label="الدعم والسياسات" className="flex flex-col gap-2 text-body-sm">
            <span className="text-label-sm text-on-dark mb-1">الدعم والسياسات</span>
            <div className="flex flex-wrap md:flex-col gap-x-5 gap-y-2">
              <Link to="/terms" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
                الشروط والأحكام
              </Link>
              <Link to="/privacy" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
                سياسة الخصوصية
              </Link>
              {settings.whatsapp && (
                <a
                  href={`https://wa.me/2${settings.whatsapp}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-on-dark-muted hover:text-on-dark transition-colors duration-150"
                >
                  تواصل واتساب
                </a>
              )}
            </div>
          </nav>
        </div>

        <div className="max-w-[1360px] mx-auto px-4 md:px-6 lg:px-8 py-4 text-body-sm text-on-dark-muted">
          © {STORE_COPYRIGHT_YEAR} {displayName}
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (5 Touch Targets >= 44px, Hidden on Desktop & Minimal Checkout/Login) */}
      {!minimalHeader && (
        <nav
          aria-label="التنقل السريع"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-border grid grid-cols-5 h-16"
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
                isActive ? 'text-primary font-bold' : 'text-text-muted'
              }`
            }
          >
            <Home className="w-5 h-5" />
            <span>الرئيسية</span>
          </NavLink>
          <NavLink
            to="/shop"
            onTouchStart={() => prefetchRoute('/shop')}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
                isActive ? 'text-primary font-bold' : 'text-text-muted'
              }`
            }
          >
            <Grid className="w-5 h-5" />
            <span>المتجر</span>
          </NavLink>
          <NavLink
            to="/favorites"
            onTouchStart={() => prefetchRoute('/favorites')}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
                isActive ? 'text-primary font-bold' : 'text-text-muted'
              }`
            }
          >
            <div className="relative">
              <Heart className="w-5 h-5" />
              {favoritesCount > 0 && (
                <span className="absolute -top-1.5 -left-2.5 min-w-4 h-4 px-1 rounded-sm bg-dark text-on-dark text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {favoritesCount}
                </span>
              )}
            </div>
            <span>المفضلة</span>
          </NavLink>
          <NavLink
            to="/cart"
            onTouchStart={() => prefetchRoute('/cart')}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
                isActive ? 'text-primary font-bold' : 'text-text-muted'
              }`
            }
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -left-2.5 min-w-4 h-4 px-1 rounded-sm bg-primary text-on-primary text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </div>
            <span>السلة</span>
          </NavLink>
          <NavLink
            to={firebaseUser ? '/account' : '/login'}
            onTouchStart={() => prefetchRoute(firebaseUser ? '/account' : '/login')}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
                isActive ? 'text-primary font-bold' : 'text-text-muted'
              }`
            }
          >
            <User className="w-5 h-5" />
            <span>حسابي</span>
          </NavLink>
        </nav>
      )}

      {!minimalHeader && <AssistantDrawer />}
      <Toast />
    </div>
  );
};
