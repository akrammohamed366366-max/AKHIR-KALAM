import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Skeleton } from '../components/ui';
import { CustomerLayout } from './CustomerLayout';
import { AdminLayout } from './AdminLayout';
import { HomePage } from '../features/store/HomePage';

// Lazy-loaded Storefront Pages
const ShopPage = lazy(() =>
  import('../features/store/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const ProductPage = lazy(() =>
  import('../features/store/ProductPage').then((m) => ({ default: m.ProductPage }))
);
const CartPage = lazy(() =>
  import('../features/store/CartPage').then((m) => ({ default: m.CartPage }))
);
const FavoritesPage = lazy(() =>
  import('../features/store/FavoritesPage').then((m) => ({ default: m.FavoritesPage }))
);
const CheckoutPage = lazy(() =>
  import('../features/store/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderTrackPage = lazy(() =>
  import('../features/store/OrderTrackPage').then((m) => ({ default: m.OrderTrackPage }))
);
const TermsPage = lazy(() =>
  import('../features/store/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('../features/store/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const StoreLocatorPage = lazy(() =>
  import('../features/store/StoreLocatorPage').then((m) => ({ default: m.StoreLocatorPage }))
);
const NotFoundPage = lazy(() =>
  import('../features/store/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

// Lazy-loaded Auth & Account Pages
const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const AccountPage = lazy(() =>
  import('../features/account/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const OrdersPage = lazy(() =>
  import('../features/account/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);

// Lazy-loaded Admin Pages
const AdminOverviewPage = lazy(() =>
  import('../features/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminOrdersPage = lazy(() =>
  import('../features/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminNewOrderPage = lazy(() =>
  import('../features/admin/AdminNewOrderPage').then((m) => ({ default: m.AdminNewOrderPage }))
);
const AdminCatalogPage = lazy(() =>
  import('../features/admin/AdminCatalogPage').then((m) => ({ default: m.AdminCatalogPage }))
);
const AdminStaffPage = lazy(() =>
  import('../features/admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage }))
);
const AdminSettingsPage = lazy(() =>
  import('../features/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminActivityPage = lazy(() =>
  import('../features/admin/AdminActivityPage').then((m) => ({ default: m.AdminActivityPage }))
);

type FallbackVariant = 'catalog' | 'product' | 'orders' | 'default';

const PageFallback: React.FC<{ variant?: FallbackVariant }> = ({ variant = 'default' }) => {
  if (variant === 'catalog') {
    return (
      <div className="flex flex-col gap-5" aria-busy="true" aria-label="جاري تحميل الكتالوج">
        <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-40" />
        </div>
        <Skeleton className="hidden md:block h-36 w-full" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-surface border border-border rounded-md overflow-hidden flex flex-col"
            >
              <Skeleton className="aspect-[4/5] w-full rounded-none" />
              <div className="p-3 flex flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-9 w-full mt-1" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'product') {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="جاري تحميل تفاصيل المنتج">
        <Skeleton className="h-5 w-52" />
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-start">
          <div className="md:col-span-6 lg:col-span-7">
            <Skeleton className="aspect-[4/5] w-full" />
          </div>
          <div className="md:col-span-6 lg:col-span-5 flex flex-col gap-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-7 w-1/4" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'orders') {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="جاري تحميل الطلبات">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-10 w-32" />
        </div>
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="جاري تحميل الصفحة">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
};

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* Customer Storefront Routes */}
        <Route
          path="/"
          element={
            <CustomerLayout>
              <HomePage />
            </CustomerLayout>
          }
        />
        <Route
          path="/shop"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback variant="catalog" />}>
                <ShopPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/category/:id"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback variant="catalog" />}>
                <ShopPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/product/:id"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback variant="product" />}>
                <ProductPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/cart"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback />}>
                <CartPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/favorites"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback variant="catalog" />}>
                <FavoritesPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/checkout"
          element={
            <CustomerLayout minimalHeader>
              <Suspense fallback={<PageFallback />}>
                <CheckoutPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/order/:id"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback variant="orders" />}>
                <OrderTrackPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/login"
          element={
            <CustomerLayout minimalHeader>
              <Suspense fallback={<PageFallback />}>
                <LoginPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/account"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback />}>
                <AccountPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/orders"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback variant="orders" />}>
                <OrdersPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/terms"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback />}>
                <TermsPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/privacy"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback />}>
                <PrivacyPage />
              </Suspense>
            </CustomerLayout>
          }
        />
        <Route
          path="/locations"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback />}>
                <StoreLocatorPage />
              </Suspense>
            </CustomerLayout>
          }
        />

        {/* Admin Dashboard Routes */}
        <Route
          path="/admin"
          element={
            <AdminLayout title="نظرة عامة" requiredPermission="reports_view">
              <Suspense fallback={<PageFallback />}>
                <AdminOverviewPage />
              </Suspense>
            </AdminLayout>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <AdminLayout title="الطلبات" requiredPermission="orders_view">
              <Suspense fallback={<PageFallback variant="orders" />}>
                <AdminOrdersPage />
              </Suspense>
            </AdminLayout>
          }
        />
        <Route
          path="/admin/new-order"
          element={
            <AdminLayout title="طلب يدوي" requiredPermission="orders_manage">
              <Suspense fallback={<PageFallback />}>
                <AdminNewOrderPage />
              </Suspense>
            </AdminLayout>
          }
        />
        <Route
          path="/admin/catalog"
          element={
            <AdminLayout title="المنتجات والفئات" requiredPermission="catalog_manage">
              <Suspense fallback={<PageFallback variant="catalog" />}>
                <AdminCatalogPage />
              </Suspense>
            </AdminLayout>
          }
        />
        <Route
          path="/admin/staff"
          element={
            <AdminLayout title="الموظفين" adminOnly>
              <Suspense fallback={<PageFallback />}>
                <AdminStaffPage />
              </Suspense>
            </AdminLayout>
          }
        />
        <Route
          path="/admin/activity"
          element={
            <AdminLayout title="سجل العمليات" requiredPermission="reports_view">
              <Suspense fallback={<PageFallback />}>
                <AdminActivityPage />
              </Suspense>
            </AdminLayout>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <AdminLayout title="الإعدادات" requiredPermission="settings_manage">
              <Suspense fallback={<PageFallback />}>
                <AdminSettingsPage />
              </Suspense>
            </AdminLayout>
          }
        />

        {/* 404 Fallback */}
        <Route
          path="*"
          element={
            <CustomerLayout>
              <Suspense fallback={<PageFallback />}>
                <NotFoundPage />
              </Suspense>
            </CustomerLayout>
          }
        />
      </Routes>
    </BrowserRouter>
  );
};
