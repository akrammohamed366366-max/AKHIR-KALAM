import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { STORE_NAME } from '../config';
import { seedHandmadeCatalog } from '../data/handmadeCatalogSeed';
import { db } from '../firebase/config';
import {
  getProductsByIds,
  saveStoreSettings,
  subscribeActiveCategories,
  subscribeActiveProducts,
  subscribeStoreSettings,
} from '../firebase/db';
import { usePermissions } from './usePermissions';
import {
  loadFavoritesFromStorage,
  saveFavoritesToStorage,
  toggleFavoriteId,
} from '../lib/favorites';
import { formatPrice } from '../lib/format';
import { DEFAULT_LOW_STOCK_THRESHOLD, normalizeLowStockThreshold } from '../lib/lowStock';
import {
  findTriggeredPriceDrops,
  loadPriceAlertsFromStorage,
  PriceAlertEntry,
  PriceDropNotification,
  savePriceAlertsToStorage,
  togglePriceAlertEntry,
} from '../lib/priceAlerts';
import {
  FirestoreCategoryDoc,
  FirestoreOrderDoc,
  FirestoreProductDoc,
  FirestoreSettingsDoc,
  StoreSettings,
} from '../types';

const CART_STORAGE_KEY = 'bazaar_cart_v1';

export interface StoredCartLine {
  productId: string;
  variantId: string;
  qty: number;
}

export interface ResolvedCartItem {
  productId: string;
  variantId: string;
  qty: number;
  name: string;
  image: string;
  size?: string;
  color?: string;
  unitPrice: number;
  maxStock: number;
  available: boolean;
  unavailableReason?: string;
}

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  actionPath?: string;
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: STORE_NAME,
  phone: '',
  whatsapp: '',
  minOrder: 0,
  lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
  acceptingOrders: true,
  closedMessage: 'المتجر مغلق حاليًا لاستقبال الطلبات. نعود قريبًا.',
  shippingZones: [],
};

function loadCartFromStorage(): StoredCartLine[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is StoredCartLine =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.productId === 'string' &&
          typeof item.variantId === 'string' &&
          typeof item.qty === 'number' &&
          item.qty > 0
      )
      .map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        qty: Math.floor(item.qty),
      }));
  } catch (err) {
    console.error('Failed to read cart from localStorage:', err);
    return [];
  }
}

function saveCartToStorage(lines: StoredCartLine[]): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  } catch (err) {
    console.error('Failed to save cart to localStorage:', err);
  }
}

function mapFirestoreSettings(docData: FirestoreSettingsDoc | null): StoreSettings {
  if (!docData) return DEFAULT_SETTINGS;
  const zonesObj = docData.shippingZones ?? {};
  const shippingZones = Object.entries(zonesObj)
    .map(([id, z]) => ({
      id,
      name: z.name,
      fee: z.fee,
      active: z.active,
      sortOrder: z.sortOrder ?? 0,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ id, name, fee, active }) => ({ id, name, fee, active }));

  const rawName = docData.storeName?.trim();
  const normalizedName = !rawName || rawName === 'بازار سوايا' ? STORE_NAME : rawName;

  return {
    storeName: normalizedName,
    phone: docData.phone || '',
    whatsapp: docData.whatsapp || '',
    minOrder: Number(docData.minOrder ?? 0),
    lowStockThreshold: normalizeLowStockThreshold(docData.lowStockThreshold),
    acceptingOrders: docData.isOrderingOpen !== false,
    closedMessage:
      docData.closedMessage || 'المتجر مغلق حاليًا لاستقبال الطلبات. نعود قريبًا.',
    shippingZones,
  };
}

interface StoreContextValue {
  products: FirestoreProductDoc[];
  categories: FirestoreCategoryDoc[];
  catalogLoading: boolean;
  catalogError: string | null;
  catalogErrorCode: string | null;
  cart: ResolvedCartItem[];
  cartLines: StoredCartLine[];
  cartCount: number;
  cartSubtotal: number;
  hasUnavailableCartItems: boolean;
  refreshingCart: boolean;
  settings: StoreSettings;
  settingsExists: boolean | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  toast: ToastState | null;
  showToast: (message: string, actionLabel?: string, actionPath?: string) => void;
  hideToast: () => void;

  // Cart actions
  addToCart: (productId: string, variantId: string, quantity?: number) => void;
  updateCartQty: (productId: string, variantId: string, delta: number) => void;
  removeFromCart: (productId: string, variantId: string) => void;
  clearCart: () => void;
  refreshCartFromServer: () => Promise<Record<string, FirestoreProductDoc | null>>;
  reorderOrder: (order: FirestoreOrderDoc) => void;

  // Favorites (wishlist persisted in localStorage)
  favoriteIds: string[];
  favoritesCount: number;
  isFavorite: (productId: string) => boolean;
  toggleFavorite: (productId: string) => void;
  clearFavorites: () => void;

  // Price drop alerts (persisted in localStorage)
  priceAlerts: PriceAlertEntry[];
  priceDrops: PriceDropNotification[];
  getPriceAlert: (productId: string) => PriceAlertEntry | undefined;
  togglePriceAlert: (params: {
    productId: string;
    productName: string;
    variantId?: string;
    watchedPrice: number;
  }) => void;
  dismissPriceDrop: (productId: string, currentPrice: number) => void;

  // Settings
  updateSettings: (next: StoreSettings) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function extractFirebaseCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code: unknown }).code);
  }
  return 'firestore/unknown';
}

function mapCatalogError(err: unknown, fallbackMessage: string): { message: string; code: string } {
  const code = extractFirebaseCode(err);
  if (code === 'resource-exhausted' || code === 'firestore/resource-exhausted') {
    return {
      message: 'المتجر عليه ضغط دلوقتي. جرّب بعد شوية.',
      code,
    };
  }
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return {
      message:
        'تعذر قراءة بيانات المتجر لعدم كفاية الصلاحيات في Firestore. تأكد من نشر قواعد firestore.rules في لوحة تحكم Firebase للمشروع الصحيح.',
      code,
    };
  }
  return { message: fallbackMessage, code };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { can } = usePermissions();
  const canManageCatalog = can('catalog_manage');

  const [products, setProducts] = useState<FirestoreProductDoc[]>([]);
  const [categories, setCategories] = useState<FirestoreCategoryDoc[]>([]);
  const [productsLoaded, setProductsLoaded] = useState<boolean>(false);
  const [categoriesLoaded, setCategoriesLoaded] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogErrorCode, setCatalogErrorCode] = useState<string | null>(null);

  const [freshProductsMap, setFreshProductsMap] = useState<
    Record<string, FirestoreProductDoc | null>
  >({});
  const [refreshingCart, setRefreshingCart] = useState(false);

  const [cartLines, setCartLines] = useState<StoredCartLine[]>(() => loadCartFromStorage());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoritesFromStorage());
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertEntry[]>(() =>
    loadPriceAlertsFromStorage()
  );
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [settingsExists, setSettingsExists] = useState<boolean | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const autoSeedAttemptedRef = useRef(false);
  const notifiedPriceDropsRef = useRef<Set<string>>(new Set());

  // Single shared Firestore subscription for active products, categories, and store settings
  useEffect(() => {
    if (!db) {
      setProductsLoaded(true);
      setCategoriesLoaded(true);
      setSettingsExists(false);
      return;
    }

    const unsubProducts = subscribeActiveProducts(
      (list) => {
        setProducts(list);
        setCatalogError(null);
        setCatalogErrorCode(null);
        setProductsLoaded(true);
      },
      (err) => {
        console.error('Failed to subscribe to active products:', err);
        const mapped = mapCatalogError(err, 'تعذر تحميل المنتجات حاليًا. حاول تحديث الصفحة.');
        setCatalogError(mapped.message);
        setCatalogErrorCode(mapped.code);
        setProductsLoaded(true);
      },
      300
    );

    const unsubCategories = subscribeActiveCategories(
      (list) => {
        setCategories(list);
        setCategoriesLoaded(true);
      },
      (err) => {
        console.error('Failed to subscribe to active categories:', err);
        const mapped = mapCatalogError(err, 'تعذر تحميل الفئات حاليًا. حاول تحديث الصفحة.');
        setCatalogError((prev) => prev ?? mapped.message);
        setCatalogErrorCode((prev) => prev ?? mapped.code);
        setCategoriesLoaded(true);
      },
      100
    );

    const unsubSettings = subscribeStoreSettings(
      (docData) => {
        setSettingsExists(docData !== null);
        setSettings(mapFirestoreSettings(docData));
      },
      (err) => {
        console.error('Failed to subscribe to store settings:', err);
      }
    );

    return () => {
      unsubProducts();
      unsubCategories();
      unsubSettings();
    };
  }, []);

  useEffect(() => {
    saveCartToStorage(cartLines);
  }, [cartLines]);

  useEffect(() => {
    saveFavoritesToStorage(favoriteIds);
  }, [favoriteIds]);

  useEffect(() => {
    savePriceAlertsToStorage(priceAlerts);
  }, [priceAlerts]);

  const catalogLoading = !productsLoaded || !categoriesLoaded;

  const showToast = useCallback(
    (message: string, actionLabel?: string, actionPath?: string) => {
      const id = Date.now();
      setToast({ id, message, actionLabel, actionPath });
      window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 3500);
    },
    []
  );

  useEffect(() => {
    if (
      !db ||
      !canManageCatalog ||
      catalogLoading ||
      catalogError ||
      products.length > 0 ||
      categories.length > 0 ||
      autoSeedAttemptedRef.current
    ) {
      return;
    }

    try {
      if (window.localStorage.getItem('bazaar_handmade_seeded_v1') === '1') {
        return;
      }
    } catch {
      // ignore storage access issues
    }

    autoSeedAttemptedRef.current = true;
    seedHandmadeCatalog()
      .then((res) => {
        try {
          window.localStorage.setItem('bazaar_handmade_seeded_v1', '1');
        } catch {
          // ignore storage access issues
        }
        showToast(`تمت إضافة ${res.productsCount} منتجات يدوية للمتجر`);
      })
      .catch((err) => {
        console.error('Auto-seed handmade catalog failed:', err);
      });
  }, [
    canManageCatalog,
    catalogLoading,
    catalogError,
    products.length,
    categories.length,
    showToast,
  ]);

  const hideToast = useCallback(() => setToast(null), []);

  const refreshCartFromServer = useCallback(async () => {
    if (!db || cartLines.length === 0) return {};
    setRefreshingCart(true);
    try {
      const ids = cartLines.map((l) => l.productId);
      const map = await getProductsByIds(ids);
      setFreshProductsMap(map);
      return map;
    } catch (err) {
      console.error('Failed to refresh cart items from Firestore:', err);
      return {};
    } finally {
      setRefreshingCart(false);
    }
  }, [cartLines]);

  const resolvedCart = useMemo<ResolvedCartItem[]>(() => {
    return cartLines.map((line) => {
      const hasFresh = Object.prototype.hasOwnProperty.call(freshProductsMap, line.productId);
      const product = hasFresh
        ? freshProductsMap[line.productId]
        : products.find((p) => p.id === line.productId);

      if (!product || !product.active) {
        return {
          productId: line.productId,
          variantId: line.variantId,
          qty: line.qty,
          name: product?.name ?? 'منتج غير متاح',
          image: product?.images?.[0] ?? '',
          unitPrice: 0,
          maxStock: 0,
          available: false,
          unavailableReason: 'هذا المنتج لم يعد متاحًا',
        };
      }

      const variant = product.variants.find((v) => v.id === line.variantId);
      if (!variant) {
        return {
          productId: line.productId,
          variantId: line.variantId,
          qty: line.qty,
          name: product.name,
          image: product.images[0] ?? '',
          unitPrice: 0,
          maxStock: 0,
          available: false,
          unavailableReason: 'هذا الاختيار لم يعد متاحًا',
        };
      }

      if (variant.stock <= 0) {
        return {
          productId: line.productId,
          variantId: line.variantId,
          qty: line.qty,
          name: product.name,
          image: product.images[0] ?? '',
          size: variant.size,
          color: variant.color,
          unitPrice: variant.price,
          maxStock: 0,
          available: false,
          unavailableReason: 'الكمية دي خلصت',
        };
      }

      if (line.qty > variant.stock) {
        return {
          productId: line.productId,
          variantId: line.variantId,
          qty: line.qty,
          name: product.name,
          image: product.images[0] ?? '',
          size: variant.size,
          color: variant.color,
          unitPrice: variant.price,
          maxStock: variant.stock,
          available: false,
          unavailableReason: `المتاح حاليًا ${variant.stock} فقط`,
        };
      }

      return {
        productId: line.productId,
        variantId: line.variantId,
        qty: line.qty,
        name: product.name,
        image: product.images[0] ?? '',
        size: variant.size,
        color: variant.color,
        unitPrice: variant.price,
        maxStock: variant.stock,
        available: true,
      };
    });
  }, [cartLines, products, freshProductsMap]);

  const cartCount = useMemo(
    () => cartLines.reduce((sum, item) => sum + item.qty, 0),
    [cartLines]
  );

  const cartSubtotal = useMemo(
    () =>
      resolvedCart.reduce(
        (sum, item) => (item.unitPrice > 0 ? sum + item.unitPrice * item.qty : sum),
        0
      ),
    [resolvedCart]
  );

  const hasUnavailableCartItems = useMemo(
    () => resolvedCart.some((item) => !item.available),
    [resolvedCart]
  );

  const addToCart = useCallback(
    (productId: string, variantId: string, quantity = 1) => {
      const product = products.find((p) => p.id === productId && p.active);
      const variant = product?.variants.find((v) => v.id === variantId);
      if (!product || !variant || variant.stock <= 0) {
        showToast('الكمية دي خلصت');
        return;
      }

      setCartLines((prev) => {
        const existing = prev.find(
          (i) => i.productId === productId && i.variantId === variantId
        );
        if (existing) {
          const nextQty = Math.min(variant.stock, existing.qty + quantity);
          return prev.map((i) =>
            i.productId === productId && i.variantId === variantId
              ? { ...i, qty: nextQty }
              : i
          );
        }
        return [
          ...prev,
          {
            productId,
            variantId,
            qty: Math.min(variant.stock, Math.max(1, quantity)),
          },
        ];
      });
      showToast('اتضاف للسلة', 'عرض السلة', '/cart');
    },
    [products, showToast]
  );

  const updateCartQty = useCallback(
    (productId: string, variantId: string, delta: number) => {
      const product = products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      const maxStock = variant?.stock ?? 99;

      setCartLines((prev) =>
        prev
          .map((item) => {
            if (item.productId !== productId || item.variantId !== variantId) return item;
            const nextQty = delta > 0 ? Math.min(maxStock, item.qty + delta) : item.qty + delta;
            return { ...item, qty: nextQty };
          })
          .filter((item) => item.qty > 0)
      );
    },
    [products]
  );

  const removeFromCart = useCallback((productId: string, variantId: string) => {
    setCartLines((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variantId === variantId))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCartLines([]);
  }, []);

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const favoritesCount = useMemo(() => {
    if (products.length === 0) return favoriteIds.length;
    const activeIds = new Set(products.filter((p) => p.active).map((p) => p.id));
    return favoriteIds.filter((id) => activeIds.has(id)).length;
  }, [favoriteIds, products]);

  const isFavorite = useCallback(
    (productId: string) => favoriteIdSet.has(productId),
    [favoriteIdSet]
  );

  const toggleFavorite = useCallback(
    (productId: string) => {
      const { next, added } = toggleFavoriteId(favoriteIds, productId);
      setFavoriteIds(next);
      if (added) {
        showToast('تمت الإضافة للمفضلة', 'عرض المفضلة', '/favorites');
      } else {
        showToast('تمت الإزالة من المفضلة');
      }
    },
    [favoriteIds, showToast]
  );

  const clearFavorites = useCallback(() => {
    setFavoriteIds([]);
    showToast('تم مسح قائمة المفضلة');
  }, [showToast]);

  const priceDrops = useMemo(
    () => findTriggeredPriceDrops(priceAlerts, products),
    [priceAlerts, products]
  );

  useEffect(() => {
    if (priceDrops.length === 0) return;
    const firstUnnotified = priceDrops.find((drop) => {
      const key = `${drop.productId}:${drop.currentPrice}`;
      return !notifiedPriceDropsRef.current.has(key);
    });
    if (!firstUnnotified) return;

    priceDrops.forEach((drop) => {
      notifiedPriceDropsRef.current.add(`${drop.productId}:${drop.currentPrice}`);
    });

    showToast(
      `انخفاض السعر! «${firstUnnotified.productName}» أصبح ${formatPrice(firstUnnotified.currentPrice)}`,
      'عرض المنتج',
      `/product/${firstUnnotified.productId}`
    );
  }, [priceDrops, showToast]);

  const getPriceAlert = useCallback(
    (productId: string) => priceAlerts.find((a) => a.productId === productId),
    [priceAlerts]
  );

  const togglePriceAlert = useCallback(
    (params: {
      productId: string;
      productName: string;
      variantId?: string;
      watchedPrice: number;
    }) => {
      const { next, enabled } = togglePriceAlertEntry(priceAlerts, params);
      setPriceAlerts(next);
      if (enabled) {
        showToast('تم تفعيل تنبيه انخفاض السعر لهذا المنتج');
      } else {
        showToast('تم إلغاء تنبيه انخفاض السعر');
      }
    },
    [priceAlerts, showToast]
  );

  const dismissPriceDrop = useCallback((productId: string, currentPrice: number) => {
    setPriceAlerts((prev) =>
      prev.map((entry) =>
        entry.productId === productId
          ? { ...entry, dismissedPrice: Math.round(currentPrice) }
          : entry
      )
    );
  }, []);

  const reorderOrder = useCallback(
    (order: FirestoreOrderDoc) => {
      let addedCount = 0;
      let skippedCount = 0;

      setCartLines((prev) => {
        const next = [...prev];
        for (const line of order.items) {
          const prod = products.find((p) => p.id === line.productId && p.active);
          if (!prod) {
            skippedCount += 1;
            continue;
          }
          const variant =
            prod.variants.find((v) => v.id === line.variantId) ?? prod.variants[0];
          if (!variant || variant.stock <= 0) {
            skippedCount += 1;
            continue;
          }

          const existing = next.find(
            (c) => c.productId === prod.id && c.variantId === variant.id
          );
          if (existing) {
            existing.qty = Math.min(20, variant.stock, existing.qty + line.qty);
          } else {
            next.push({
              productId: prod.id,
              variantId: variant.id,
              qty: Math.min(20, variant.stock, Math.max(1, line.qty)),
            });
          }
          addedCount += 1;
        }
        return next;
      });

      if (addedCount === 0) {
        showToast('المنتجات في هذا الطلب غير متوفرة حاليًا');
      } else if (skippedCount > 0) {
        showToast('تمت إضافة المنتجات المتوفرة للسلة فقط');
      } else {
        showToast('تمت إضافة منتجات الطلب للسلة');
      }
    },
    [products, showToast]
  );

  const updateSettings = async (next: StoreSettings) => {
    setSettings(next);
    if (db) {
      try {
        const zonesMap: FirestoreSettingsDoc['shippingZones'] = {};
        next.shippingZones.forEach((z, idx) => {
          zonesMap[z.id] = {
            name: z.name,
            fee: z.fee,
            active: z.active,
            sortOrder: idx + 1,
          };
        });
        await saveStoreSettings({
          storeName: next.storeName,
          phone: next.phone,
          whatsapp: next.whatsapp,
          address: 'لا يوجد فرع',
          isOrderingOpen: next.acceptingOrders,
          closedMessage: next.closedMessage,
          minOrder: next.minOrder,
          lowStockThreshold: normalizeLowStockThreshold(next.lowStockThreshold),
          paymentMethods: { cod: true },
          shippingZones: zonesMap,
        });
        showToast('تم حفظ التغييرات');
      } catch (err) {
        console.error('Failed to save store settings:', err);
        showToast(mapCatalogError(err, 'تعذر حفظ الإعدادات في قاعدة البيانات').message);
      }
    }
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        catalogLoading,
        catalogError,
        catalogErrorCode,
        cart: resolvedCart,
        cartLines,
        cartCount,
        cartSubtotal,
        hasUnavailableCartItems,
        refreshingCart,
        settings,
        settingsExists,
        searchQuery,
        setSearchQuery,
        toast,
        showToast,
        hideToast,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        refreshCartFromServer,
        reorderOrder,
        favoriteIds,
        favoritesCount,
        isFavorite,
        toggleFavorite,
        clearFavorites,
        priceAlerts,
        priceDrops,
        getPriceAlert,
        togglePriceAlert,
        dismissPriceDrop,
        updateSettings,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
