import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CustomerLayout } from './CustomerLayout';
import { AdminLayout } from './AdminLayout';
import { HomePage } from '../features/store/HomePage';
import { ShopPage } from '../features/store/ShopPage';
import { ProductPage } from '../features/store/ProductPage';
import { CartPage } from '../features/store/CartPage';
import { CheckoutPage } from '../features/store/CheckoutPage';
import { OrderTrackPage } from '../features/store/OrderTrackPage';
import { TermsPage } from '../features/store/TermsPage';
import { PrivacyPage } from '../features/store/PrivacyPage';
import { NotFoundPage } from '../features/store/NotFoundPage';
import { LoginPage } from '../features/auth/LoginPage';
import { AccountPage } from '../features/account/AccountPage';
import { OrdersPage } from '../features/account/OrdersPage';
import { AdminOverviewPage } from '../features/admin/AdminOverviewPage';
import { AdminOrdersPage } from '../features/admin/AdminOrdersPage';
import { AdminNewOrderPage } from '../features/admin/AdminNewOrderPage';
import { AdminCatalogPage } from '../features/admin/AdminCatalogPage';
import { AdminStaffPage } from '../features/admin/AdminStaffPage';
import { AdminSettingsPage } from '../features/admin/AdminSettingsPage';
import { AdminActivityPage } from '../features/admin/AdminActivityPage';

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
              <ShopPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/category/:id"
          element={
            <CustomerLayout>
              <ShopPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/product/:id"
          element={
            <CustomerLayout>
              <ProductPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/cart"
          element={
            <CustomerLayout>
              <CartPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/checkout"
          element={
            <CustomerLayout minimalHeader>
              <CheckoutPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/order/:id"
          element={
            <CustomerLayout>
              <OrderTrackPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/login"
          element={
            <CustomerLayout minimalHeader>
              <LoginPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/account"
          element={
            <CustomerLayout>
              <AccountPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/orders"
          element={
            <CustomerLayout>
              <OrdersPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/terms"
          element={
            <CustomerLayout>
              <TermsPage />
            </CustomerLayout>
          }
        />
        <Route
          path="/privacy"
          element={
            <CustomerLayout>
              <PrivacyPage />
            </CustomerLayout>
          }
        />

        {/* Admin Dashboard Routes */}
        <Route
          path="/admin"
          element={
            <AdminLayout title="نظرة عامة" requiredPermission="reports_view">
              <AdminOverviewPage />
            </AdminLayout>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <AdminLayout title="الطلبات" requiredPermission="orders_view">
              <AdminOrdersPage />
            </AdminLayout>
          }
        />
        <Route
          path="/admin/new-order"
          element={
            <AdminLayout title="طلب يدوي" requiredPermission="orders_manage">
              <AdminNewOrderPage />
            </AdminLayout>
          }
        />
        <Route
          path="/admin/catalog"
          element={
            <AdminLayout title="المنتجات والفئات" requiredPermission="catalog_manage">
              <AdminCatalogPage />
            </AdminLayout>
          }
        />
        <Route
          path="/admin/staff"
          element={
            <AdminLayout title="الموظفين" adminOnly>
              <AdminStaffPage />
            </AdminLayout>
          }
        />
        <Route
          path="/admin/activity"
          element={
            <AdminLayout title="سجل العمليات" requiredPermission="reports_view">
              <AdminActivityPage />
            </AdminLayout>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <AdminLayout title="الإعدادات" requiredPermission="settings_manage">
              <AdminSettingsPage />
            </AdminLayout>
          }
        />

        {/* 404 Fallback */}
        <Route
          path="*"
          element={
            <CustomerLayout>
              <NotFoundPage />
            </CustomerLayout>
          }
        />
      </Routes>
    </BrowserRouter>
  );
};
