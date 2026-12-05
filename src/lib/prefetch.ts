import { resolveAssetUrl } from './assetUrl';

type ModuleLoader = () => Promise<unknown>;

export const routeLoaders = {
  shop: () => import('../features/store/ShopPage'),
  product: () => import('../features/store/ProductPage'),
  cart: () => import('../features/store/CartPage'),
  favorites: () => import('../features/store/FavoritesPage'),
  checkout: () => import('../features/store/CheckoutPage'),
  orderTrack: () => import('../features/store/OrderTrackPage'),
  terms: () => import('../features/store/TermsPage'),
  privacy: () => import('../features/store/PrivacyPage'),
  locations: () => import('../features/store/StoreLocatorPage'),
  notFound: () => import('../features/store/NotFoundPage'),
  login: () => import('../features/auth/LoginPage'),
  account: () => import('../features/account/AccountPage'),
  orders: () => import('../features/account/OrdersPage'),
  adminOverview: () => import('../features/admin/AdminOverviewPage'),
  adminOrders: () => import('../features/admin/AdminOrdersPage'),
  adminNewOrder: () => import('../features/admin/AdminNewOrderPage'),
  adminCatalog: () => import('../features/admin/AdminCatalogPage'),
  adminStaff: () => import('../features/admin/AdminStaffPage'),
  adminSettings: () => import('../features/admin/AdminSettingsPage'),
  adminActivity: () => import('../features/admin/AdminActivityPage'),
} as const;

type LoaderKey = keyof typeof routeLoaders;

const prefetchedKeys = new Set<string>();
const prefetchedImages = new Set<string>();

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

function shouldSkipPrefetch(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  const conn = nav.connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return true;
  return false;
}

function resolveLoaderKeysForPath(rawPath: string): LoaderKey[] {
  const path = rawPath.split('?')[0].split('#')[0] || '/';
  if (path === '/shop' || path.startsWith('/category/')) return ['shop'];
  if (path.startsWith('/product/')) return ['product'];
  if (path === '/cart') return ['cart'];
  if (path === '/favorites') return ['favorites'];
  if (path === '/checkout') return ['checkout'];
  if (path.startsWith('/order/')) return ['orderTrack'];
  if (path === '/locations') return ['locations'];
  if (path === '/terms') return ['terms'];
  if (path === '/privacy') return ['privacy'];
  if (path === '/login') return ['login'];
  if (path === '/account') return ['account'];
  if (path === '/orders') return ['orders'];
  if (path === '/admin') return ['adminOverview'];
  if (path === '/admin/orders') return ['adminOrders'];
  if (path === '/admin/new-order') return ['adminNewOrder'];
  if (path === '/admin/catalog') return ['adminCatalog'];
  if (path === '/admin/staff') return ['adminStaff'];
  if (path === '/admin/settings') return ['adminSettings'];
  if (path === '/admin/activity') return ['adminActivity'];
  return [];
}

function runLoader(key: LoaderKey): void {
  if (prefetchedKeys.has(key) || shouldSkipPrefetch()) return;
  prefetchedKeys.add(key);
  const loader: ModuleLoader = routeLoaders[key];
  loader().catch(() => {
    // Allow retry if transient chunk load fails
    prefetchedKeys.delete(key);
  });
}

export function prefetchRoute(path: string): void {
  if (!path) return;
  const keys = resolveLoaderKeysForPath(path);
  keys.forEach(runLoader);
}

export function prefetchImage(src?: string): void {
  const resolved = resolveAssetUrl(src);
  if (!resolved || prefetchedImages.has(resolved) || shouldSkipPrefetch()) return;
  prefetchedImages.add(resolved);
  const img = new Image();
  img.decoding = 'async';
  img.src = resolved;
}

export function usePrefetchHandlers(path: string) {
  return {
    onMouseEnter: () => prefetchRoute(path),
    onFocus: () => prefetchRoute(path),
    onTouchStart: () => prefetchRoute(path),
  };
}

let idleScheduled = false;

export function prefetchCriticalStorefrontRoutes(): () => void {
  if (idleScheduled || shouldSkipPrefetch()) {
    return () => {};
  }
  idleScheduled = true;

  const runCritical = () => {
    runLoader('shop');
    runLoader('product');
    runLoader('cart');
  };

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(runCritical, { timeout: 2500 });
    return () => w.cancelIdleCallback?.(id);
  }

  const timerId = window.setTimeout(runCritical, 1200);
  return () => window.clearTimeout(timerId);
}
