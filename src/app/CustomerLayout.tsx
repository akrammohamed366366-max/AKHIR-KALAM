import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Grid, Home, LogOut, ReceiptText, ShoppingBag, User } from 'lucide-react';
import { STORE_COPYRIGHT_YEAR, STORE_NAME } from '../config';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { useStore } from '../hooks/useStore';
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
  const { cartCount, settings, searchQuery, setSearchQuery } = useStore();
  const { firebaseUser, userProfile, signOut } = useAuth();
  const { isAdmin, isStaff, firstAllowedAdminRoute } = usePermissions();

  const navigate = useNavigate();
  const location = useLocation();
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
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
      {/* Top Notice Bar */}
      <div className="bg-dark text-on-dark text-body-sm py-1.5 px-4 text-center">
        {settings.acceptingOrders
          ? 'الدفع كاش عند الاستلام — توصيل لجميع المحافظات'
          : settings.closedMessage}
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 bg-surface border-b border-border">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="text-headline-lg text-text whitespace-nowrap shrink-0">
            {displayName}
          </Link>

          {!minimalHeader && (
            <form
              onSubmit={handleSearchSubmit}
              className="hidden md:flex items-center justify-center flex-1 min-w-0 mx-4"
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

          <div className="flex items-center gap-2 shrink-0">
            {canAccessAdmin && (
              <Link
                to={firstAllowedAdminRoute || '/admin'}
                className="hidden sm:inline-flex items-center min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150"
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
                  className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150 cursor-pointer"
                >
                  <User className="w-4 h-4" />
                  <span className="max-w-28 truncate">{userLabel}</span>
                  <ChevronDown className="w-4 h-4 text-text-muted" />
                </button>

                {accountMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-44 bg-surface border border-border rounded-md py-1 z-40">
                    {canAccessAdmin && (
                      <Link
                        to={firstAllowedAdminRoute || '/admin'}
                        className="sm:hidden flex items-center gap-2 px-3 py-2 text-body-sm font-bold text-primary hover:bg-page"
                      >
                        <span>لوحة التحكم</span>
                      </Link>
                    )}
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
                className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-md border border-border text-body-sm font-bold text-text hover:bg-page transition-colors duration-150"
              >
                <User className="w-4 h-4" />
                <span>تسجيل الدخول</span>
              </Link>
            )}

            <Link
              to="/cart"
              aria-label="سلة التسوق"
              className="relative inline-flex items-center gap-1.5 min-h-11 px-3 rounded-md bg-primary text-on-primary text-body-sm font-bold hover:bg-primary-hover transition-colors duration-150"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">السلة</span>
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-sm bg-surface text-text text-label-sm">
                {cartCount}
              </span>
            </Link>
          </div>
        </div>

        {/* Mobile Search Bar */}
        {!minimalHeader && (
          <form onSubmit={handleSearchSubmit} className="md:hidden px-4 pb-3">
            <SearchBar
              value={localSearch}
              onChange={handleSearchChange}
              onSubmit={submitSearch}
              size="md"
            />
          </form>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-4 md:py-6">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-dark text-on-dark mt-8 pb-20 md:pb-8">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-8 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-on-dark/10">
          <div className="flex flex-col gap-1">
            <span className="text-title-md">{displayName}</span>
            <span className="text-body-sm text-on-dark-muted">
              الدفع كاش عند الاستلام في جميع المحافظات
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-6 text-body-sm">
            <Link to="/shop" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
              المتجر
            </Link>
            <Link to="/terms" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
              الشروط والأحكام
            </Link>
            <Link to="/privacy" className="text-on-dark-muted hover:text-on-dark transition-colors duration-150">
              سياسة الخصوصية
            </Link>
            <a
              href={`https://wa.me/2${settings.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="text-on-dark-muted hover:text-on-dark transition-colors duration-150"
            >
              تواصل واتساب
            </a>
          </nav>
        </div>
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-4 text-body-sm text-on-dark-muted">
          © {STORE_COPYRIGHT_YEAR} {displayName}
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="التنقل السريع"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-border grid grid-cols-4 h-16"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-body-sm transition-colors duration-150 ${
              isActive ? 'text-primary font-bold' : 'text-text-muted'
            }`
          }
        >
          <Home className="w-5 h-5" />
          <span>الرئيسية</span>
        </NavLink>
        <NavLink
          to="/shop"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-body-sm transition-colors duration-150 ${
              isActive ? 'text-primary font-bold' : 'text-text-muted'
            }`
          }
        >
          <Grid className="w-5 h-5" />
          <span>المتجر</span>
        </NavLink>
        <NavLink
          to="/cart"
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-1 text-body-sm transition-colors duration-150 ${
              isActive ? 'text-primary font-bold' : 'text-text-muted'
            }`
          }
        >
          <div className="relative">
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -left-2.5 min-w-4 h-4 px-1 rounded-sm bg-primary text-on-primary text-[10px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </div>
          <span>السلة</span>
        </NavLink>
        <NavLink
          to={firebaseUser ? '/account' : '/login'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-1 text-body-sm transition-colors duration-150 ${
              isActive ? 'text-primary font-bold' : 'text-text-muted'
            }`
          }
        >
          <User className="w-5 h-5" />
          <span>حسابي</span>
        </NavLink>
      </nav>

      <Toast />
    </div>
  );
};
