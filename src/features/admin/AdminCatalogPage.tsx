import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { seedHandmadeCatalog } from '../../data/handmadeCatalogSeed';
import { resolveAssetUrl } from '../../lib/assetUrl';
import { db } from '../../firebase/config';
import {
  createProductId,
  deleteProductDoc,
  saveCategoryDoc,
  saveProductDoc,
  subscribeAllCategories,
  subscribeAllProducts,
} from '../../firebase/db';
import { useStore } from '../../hooks/useStore';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import { formatAdminPriceRange } from '../../lib/format';
import { getLowStockVariants } from '../../lib/lowStock';
import {
  FirestoreCategoryDoc,
  FirestoreProductDoc,
  FirestoreProductVariant,
} from '../../types';
import {
  Button,
  Card,
  EmptyState,
  ImageWithFallback,
  Input,
  Modal,
  Select,
  Skeleton,
} from '../../components/ui';

type CatalogTab = 'products' | 'categories';
type ImagePreviewStatus = 'idle' | 'loaded' | 'error';

interface ImageSlot {
  key: string;
  url: string;
  status: ImagePreviewStatus;
}

const UNSUPPORTED_IMAGE_HOSTS = [
  'drive.google.com',
  'photos.google.com',
  'instagram.com',
  'pinterest.com',
];

function createVariantId(): string {
  return `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function createImageSlot(url = ''): ImageSlot {
  return {
    key: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url,
    status: 'idle',
  };
}

function isValidProductImagePath(trimmed: string): boolean {
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('./src/assets/') ||
    trimmed.startsWith('src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('./assets/') ||
    trimmed.startsWith('assets/')
  );
}

function inspectImageUrl(rawUrl: string): {
  trimmed: string;
  isHttps: boolean;
  blockedHostWarning: string | null;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { trimmed: '', isHttps: true, blockedHostWarning: null };
  }
  const isHttps = isValidProductImagePath(trimmed);
  let blockedHostWarning: string | null = null;
  if (trimmed.startsWith('https://')) {
    try {
      const host = new URL(trimmed).hostname.toLowerCase();
      const matched = UNSUPPORTED_IMAGE_HOSTS.find(
        (domain) => host === domain || host.endsWith(`.${domain}`)
      );
      if (matched) {
        blockedHostWarning =
          'تنبيه: روابط هذا الموقع قد لا تعمل مباشرة داخل المتجر. يُنصح باستخدام رابط صورة مباشر.';
      }
    } catch {
      // Invalid URL format handled by image load / https check
    }
  }
  return { trimmed, isHttps, blockedHostWarning };
}

export const AdminCatalogPage: React.FC = () => {
  const { settings, showToast } = useStore();

  const [products, setProducts] = useState<FirestoreProductDoc[]>([]);
  const [categories, setCategories] = useState<FirestoreCategoryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorCode, setLoadErrorCode] = useState<string | null>(null);

  const [tab, setTab] = useState<CatalogTab>('products');
  const [query, setQuery] = useState('');
  const [lowStockOnlyFilter, setLowStockOnlyFilter] = useState(false);
  const lowStockSectionRef = useRef<HTMLDivElement>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Slide-over drawer state for add/edit product
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [prodName, setProdName] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [imageSlots, setImageSlots] = useState<ImageSlot[]>([createImageSlot('')]);
  const [prodVariants, setProdVariants] = useState<FirestoreProductVariant[]>([]);
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodActive, setProdActive] = useState(true);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerErrorCode, setDrawerErrorCode] = useState<string | null>(null);

  // Delete product confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<FirestoreProductDoc | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteErrorCode, setDeleteErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!db) {
      setLoading(false);
      setLoadError('إعدادات Firebase ناقصة');
      setLoadErrorCode('firebase/not-configured');
      return;
    }

    let prodDone = false;
    let catDone = false;
    const markDone = () => {
      if (prodDone && catDone) setLoading(false);
    };

    const unsubProds = subscribeAllProducts(
      (list) => {
        setProducts(list);
        setLoadError(null);
        setLoadErrorCode(null);
        prodDone = true;
        markDone();
      },
      (err) => {
        console.error('Failed to subscribe admin products:', err);
        const mapped = mapFirestoreError(err, 'تعذر تحميل المنتجات من قاعدة البيانات');
        setLoadError(mapped.message);
        setLoadErrorCode(mapped.code);
        prodDone = true;
        markDone();
      },
      300
    );

    const unsubCats = subscribeAllCategories(
      (list) => {
        setCategories(list);
        catDone = true;
        markDone();
      },
      (err) => {
        console.error('Failed to subscribe admin categories:', err);
        const mapped = mapFirestoreError(err, 'تعذر تحميل الفئات من قاعدة البيانات');
        setLoadError((prev) => prev ?? mapped.message);
        setLoadErrorCode((prev) => prev ?? mapped.code);
        catDone = true;
        markDone();
      },
      100
    );

    return () => {
      unsubProds();
      unsubCats();
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, saving]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories]
  );

  const lowStockThreshold = settings.lowStockThreshold ?? 3;

  const lowStockVariants = useMemo(
    () => getLowStockVariants(products, lowStockThreshold),
    [products, lowStockThreshold]
  );

  const lowStockProductIds = useMemo(
    () => new Set(lowStockVariants.map((entry) => entry.product.id)),
    [lowStockVariants]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (lowStockOnlyFilter && !lowStockProductIds.has(p.id)) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, query, lowStockOnlyFilter, lowStockProductIds]);

  const openAddProduct = () => {
    setEditingId(undefined);
    setProdName('');
    setProdDescription('');
    setProdCategoryId(sortedCategories[0]?.id ?? '');
    setImageSlots([createImageSlot('')]);
    setProdVariants([
      { id: createVariantId(), size: '', color: '', price: 250, stock: 10, sku: '' },
    ]);
    setProdFeatured(false);
    setProdActive(true);
    setDrawerError(null);
    setDrawerErrorCode(null);
    setDrawerOpen(true);
  };

  const openEditProduct = (p: FirestoreProductDoc) => {
    setEditingId(p.id);
    setProdName(p.name);
    setProdDescription(p.description ?? '');
    setProdCategoryId(p.categoryId || sortedCategories[0]?.id || '');
    const initialSlots =
      p.images.length > 0
        ? p.images.slice(0, 8).map((u) => createImageSlot(u ?? ''))
        : [createImageSlot('')];
    setImageSlots(initialSlots);
    setProdVariants(
      p.variants.length > 0
        ? p.variants.map((v) => ({
            id: v.id || createVariantId(),
            size: v.size ?? '',
            color: v.color ?? '',
            price: Number(v.price ?? 0),
            stock: Number(v.stock ?? 0),
            sku: v.sku ?? '',
          }))
        : [{ id: createVariantId(), size: '', color: '', price: 0, stock: 0, sku: '' }]
    );
    setProdFeatured(p.featured);
    setProdActive(p.active);
    setDrawerError(null);
    setDrawerErrorCode(null);
    setDrawerOpen(true);
  };

  const handleImageUrlChange = (idx: number, nextUrl: string) => {
    setImageSlots((prev) =>
      prev.map((slot, i) =>
        i === idx ? { ...slot, url: nextUrl, status: 'idle' } : slot
      )
    );
  };

  const handleImageLoadStatus = (idx: number, status: ImagePreviewStatus) => {
    setImageSlots((prev) =>
      prev.map((slot, i) => (i === idx ? { ...slot, status } : slot))
    );
  };

  const handleAddImageSlot = () => {
    if (imageSlots.length >= 8) return;
    setImageSlots((prev) => [...prev, createImageSlot('')]);
  };

  const handleRemoveImageSlot = (idx: number) => {
    if (imageSlots.length <= 1) {
      setImageSlots([createImageSlot('')]);
      return;
    }
    setImageSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleVariantChange = (
    idx: number,
    field: keyof FirestoreProductVariant,
    value: string
  ) => {
    setProdVariants((prev) =>
      prev.map((v, i) => {
        if (i !== idx) return v;
        if (field === 'price' || field === 'stock') {
          return { ...v, [field]: Math.max(0, Number(value) || 0) };
        }
        return { ...v, [field]: value };
      })
    );
  };

  const handleAddVariant = () => {
    if (prodVariants.length >= 40) return;
    setProdVariants((prev) => [
      ...prev,
      {
        id: createVariantId(),
        size: '',
        color: '',
        price: prev[0]?.price ?? 0,
        stock: 0,
        sku: '',
      },
    ]);
  };

  const handleRemoveVariant = (idx: number) => {
    if (prodVariants.length <= 1) return;
    setProdVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError(null);
    setDrawerErrorCode(null);

    const safeName = prodName.trim().slice(0, 120);
    if (!safeName) {
      setDrawerError('اسم المنتج مطلوب.');
      return;
    }
    if (!prodCategoryId) {
      setDrawerError('اختر فئة للمنتج.');
      return;
    }
    if (prodVariants.length === 0) {
      setDrawerError('أضف متغيرًا واحدًا على الأقل.');
      return;
    }

    const sanitizedImages = imageSlots.slice(0, 8).map((slot) => slot.url.trim());
    const invalidHttps = sanitizedImages.find(
      (url) => url.length > 0 && !isValidProductImagePath(url)
    );
    if (invalidHttps) {
      setDrawerError('كل روابط الصور غير الفارغة يجب أن تبدأ بـ https:// أو تكون مسار صورة محلي.');
      return;
    }

    const cleanedVariants: FirestoreProductVariant[] = prodVariants.map((v) => ({
      id: v.id || createVariantId(),
      size: (v.size ?? '').trim(),
      color: (v.color ?? '').trim(),
      price: Math.max(0, Math.round(v.price)),
      stock: Math.max(0, Math.round(v.stock)),
      sku: (v.sku ?? '').trim(),
    }));

    const targetId = editingId ?? createProductId();
    setSaving(true);
    try {
      await saveProductDoc(targetId, {
        name: safeName,
        categoryId: prodCategoryId,
        description: prodDescription.trim(),
        images: sanitizedImages,
        variants: cleanedVariants,
        active: prodActive,
        featured: prodFeatured,
      });
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث المنتج' : 'تمت إضافة المنتج');
    } catch (err) {
      console.error('Failed to save product:', err);
      const mapped = mapFirestoreError(err, 'تعذر حفظ المنتج في قاعدة البيانات.');
      setDrawerError(mapped.message);
      setDrawerErrorCode(mapped.code);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    setDeleteErrorCode(null);
    try {
      await deleteProductDoc(deleteTarget.id);
      setDeleteTarget(null);
      showToast('تم حذف المنتج');
    } catch (err) {
      console.error('Failed to delete product:', err);
      const mapped = mapFirestoreError(
        err,
        'تعذر حذف المنتج. تحقق من صلاحيات الحذف في Firestore.'
      );
      setDeleteError(mapped.message);
      setDeleteErrorCode(mapped.code);
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleActive = async (p: FirestoreProductDoc) => {
    try {
      await saveProductDoc(p.id, {
        name: p.name,
        categoryId: p.categoryId,
        description: p.description ?? '',
        images: p.images,
        variants: p.variants,
        active: !p.active,
        featured: p.featured,
      });
    } catch (err) {
      console.error('Failed to toggle product active:', err);
      showToast(mapFirestoreError(err, 'تعذر تحديث حالة الظهور').message);
    }
  };

  const handleToggleFeatured = async (p: FirestoreProductDoc) => {
    try {
      await saveProductDoc(p.id, {
        name: p.name,
        categoryId: p.categoryId,
        description: p.description ?? '',
        images: p.images,
        variants: p.variants,
        active: p.active,
        featured: !p.featured,
      });
    } catch (err) {
      console.error('Failed to toggle product featured:', err);
      showToast(mapFirestoreError(err, 'تعذر تحديث التمييز').message);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = newCategoryName.trim().slice(0, 80);
    if (!safeName) return;
    const maxOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder ?? 0), 0);
    const id = `cat_${Date.now()}`;
    try {
      await saveCategoryDoc(id, {
        name: safeName,
        sortOrder: maxOrder + 1,
        active: true,
      });
      setNewCategoryName('');
      showToast('تمت إضافة الفئة');
    } catch (err) {
      console.error('Failed to add category:', err);
      showToast(mapFirestoreError(err, 'تعذر إضافة الفئة').message);
    }
  };

  const handleToggleCategoryActive = async (cat: FirestoreCategoryDoc) => {
    try {
      await saveCategoryDoc(cat.id, {
        name: cat.name,
        sortOrder: cat.sortOrder,
        active: !cat.active,
      });
    } catch (err) {
      console.error('Failed to toggle category:', err);
      showToast(mapFirestoreError(err, 'تعذر تحديث الفئة').message);
    }
  };

  const handleMoveCategory = async (catId: string, dir: 'up' | 'down') => {
    const idx = sortedCategories.findIndex((c) => c.id === catId);
    if (idx < 0) return;
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;

    const current = sortedCategories[idx];
    const swap = sortedCategories[targetIdx];
    try {
      await Promise.all([
        saveCategoryDoc(current.id, {
          name: current.name,
          sortOrder: swap.sortOrder,
          active: current.active,
        }),
        saveCategoryDoc(swap.id, {
          name: swap.name,
          sortOrder: current.sortOrder,
          active: swap.active,
        }),
      ]);
    } catch (err) {
      console.error('Failed to reorder categories:', err);
      showToast(mapFirestoreError(err, 'تعذر تغيير ترتيب الفئات').message);
    }
  };

  const handleSeedHandmadeCatalog = async () => {
    setSeeding(true);
    try {
      const res = await seedHandmadeCatalog();
      try {
        window.localStorage.setItem('bazaar_handmade_seeded_v1', '1');
      } catch {
        // ignore storage errors
      }
      showToast(`تمت إضافة ${res.productsCount} منتجات يدوية و${res.categoriesCount} فئات للمتجر`);
    } catch (err) {
      console.error('Failed to seed handmade catalog:', err);
      showToast(mapFirestoreError(err, 'تعذر إضافة المنتجات اليدوية في قاعدة البيانات').message);
    } finally {
      setSeeding(false);
    }
  };

  if (loadError && products.length === 0 && categories.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <EmptyState title="خطأ في التحميل" description={loadError} />
        {loadErrorCode && (
          <p className="text-center text-body-sm text-text-muted" dir="ltr">
            {loadErrorCode}
          </p>
        )}
      </div>
    );
  }

  const handleBannerClick = () => {
    setTab('products');
    setLowStockOnlyFilter((prev) => !prev);
    window.setTimeout(() => {
      lowStockSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Low Stock Top Alert Banner */}
      {!loading && lowStockVariants.length > 0 && (
        <button
          type="button"
          onClick={handleBannerClick}
          className="w-full text-right bg-status-confirmed-bg text-text border border-status-confirmed-text/30 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:opacity-95 transition-opacity duration-150 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-status-confirmed-text shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="text-label-md font-bold text-text">
                {lowStockVariants.length} متغير على وشك النفاذ
              </span>
              <span className="text-body-sm text-text-muted">
                الحد الحالي للتنبيه: {lowStockThreshold} — اضغط لتصفية المنتجات والانتقال للقائمة
              </span>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-sm bg-surface border border-border text-label-sm text-text">
            {lowStockOnlyFilter ? 'عرض كل المنتجات' : 'تصفية المنتجات المنخفضة'}
          </span>
        </button>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex border border-border rounded-md p-1 bg-surface">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`h-9 px-4 rounded-sm text-label-sm transition-colors duration-150 cursor-pointer ${
              tab === 'products' ? 'bg-dark text-on-dark' : 'text-text-muted hover:text-text'
            }`}
          >
            المنتجات ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`h-9 px-4 rounded-sm text-label-sm transition-colors duration-150 cursor-pointer ${
              tab === 'categories' ? 'bg-dark text-on-dark' : 'text-text-muted hover:text-text'
            }`}
          >
            الفئات ({categories.length})
          </button>
        </div>

        {tab === 'products' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={seeding}
              onClick={() => void handleSeedHandmadeCatalog()}
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'جاري الإضافة...' : 'إضافة منتجات يدوية جاهزة'}</span>
            </Button>
            <Button onClick={openAddProduct}>
              <Plus className="w-4 h-4" />
              <span>إضافة منتج</span>
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <Card className="flex flex-col gap-3">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      ) : tab === 'products' ? (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-60 max-w-sm">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="بحث باسم المنتج..."
                aria-label="بحث باسم المنتج"
                className="w-full h-11 pr-10 pl-3 bg-page border border-border rounded-md text-body-md focus:outline-none focus:border-primary"
              />
              <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {lowStockOnlyFilter && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setLowStockOnlyFilter(false)}
              >
                إلغاء تصفية المخزون المنخفض ({filteredProducts.length})
              </Button>
            )}
          </div>

          {/* Flagged Low-Stock Variants Section */}
          {lowStockVariants.length > 0 && (
            <div
              ref={lowStockSectionRef}
              className="rounded-md border border-border border-l-4 border-l-gold bg-status-confirmed-bg/40 p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-status-confirmed-text shrink-0" />
                  <h2 className="text-title-md text-text">تحتاج تجديد</h2>
                  <span className="px-2 py-0.5 rounded-sm bg-status-confirmed-bg text-status-confirmed-text text-label-sm">
                    {lowStockVariants.length}
                  </span>
                </div>
                <span className="text-body-sm text-text-muted">
                  المتغيرات التي وصل مخزونها إلى {lowStockThreshold} أو أقل
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {lowStockVariants.map((entry) => {
                  const thumb = entry.product.images.find((u) => u.trim().length > 0) ?? '';
                  return (
                    <div
                      key={`${entry.product.id}_${entry.variant.id}`}
                      className="bg-surface border border-border border-l-4 border-l-gold rounded-md px-3 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-10 rounded-sm overflow-hidden border border-border bg-surface-placeholder shrink-0">
                          <ImageWithFallback src={thumb} alt={entry.product.name} />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-body-md font-bold text-text truncate">
                            {entry.product.name}
                          </span>
                          <span className="text-body-sm text-text-muted truncate">
                            {entry.variantLabel}
                            {entry.variant.sku ? ` (${entry.variant.sku})` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-1 rounded-sm text-label-sm ${
                            entry.stock === 0
                              ? 'bg-status-cancelled-bg text-status-cancelled-text'
                              : 'bg-status-confirmed-bg text-status-confirmed-text'
                          }`}
                        >
                          المخزون: {entry.stock}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditProduct(entry.product)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <EmptyState
              title={lowStockOnlyFilter ? 'لا توجد منتجات بمخزون منخفض' : 'لا توجد منتجات'}
              description={
                lowStockOnlyFilter
                  ? 'كل المنتجات تطابق حد المخزون الآمن أو لا تطابق كلمة البحث الحالية.'
                  : 'أضف أول منتج يدوي أو استخدم المنتجات الجاهزة لعرضها فورًا في المتجر.'
              }
              actionLabel={lowStockOnlyFilter ? 'عرض كل المنتجات' : 'إضافة منتجات يدوية جاهزة'}
              onAction={
                lowStockOnlyFilter
                  ? () => setLowStockOnlyFilter(false)
                  : () => void handleSeedHandmadeCatalog()
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b border-border text-label-sm text-text-muted">
                    <th className="py-2.5 px-2">المنتج</th>
                    <th className="py-2.5 px-2">الفئة</th>
                    <th className="py-2.5 px-2">السعر</th>
                    <th className="py-2.5 px-2">المخزون</th>
                    <th className="py-2.5 px-2">ظاهر</th>
                    <th className="py-2.5 px-2">مميز</th>
                    <th className="py-2.5 px-2">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const catName = categories.find((c) => c.id === p.categoryId)?.name ?? '—';
                    const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
                    const prices = p.variants.map((v) => v.price);
                    const primaryImg = p.images.find((u) => u.trim().length > 0) ?? '';
                    const isFlagged = lowStockProductIds.has(p.id);
                    return (
                      <tr
                        key={p.id}
                        className={`border-b border-border last:border-none text-body-md ${
                          isFlagged ? 'border-l-4 border-l-gold bg-status-confirmed-bg/20' : ''
                        }`}
                      >
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-12 rounded-sm overflow-hidden border border-border bg-surface-placeholder shrink-0">
                              <ImageWithFallback src={primaryImg} alt={p.name} />
                            </div>
                            <span className="font-bold text-text">{p.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-text-muted">{catName}</td>
                        <td className="py-2.5 px-2">{formatAdminPriceRange(prices)}</td>
                        <td className="py-2.5 px-2">{totalStock}</td>
                        <td className="py-2.5 px-2">
                          <input
                            type="checkbox"
                            checked={p.active}
                            onChange={() => void handleToggleActive(p)}
                            aria-label={`إظهار ${p.name}`}
                            className="w-4 h-4 accent-olive cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="checkbox"
                            checked={p.featured}
                            onChange={() => void handleToggleFeatured(p)}
                            aria-label={`تمييز ${p.name}`}
                            className="w-4 h-4 accent-gold cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-1.5">
                            <Button variant="secondary" size="sm" onClick={() => openEditProduct(p)}>
                              <Pencil className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteErrorCode(null);
                                setDeleteTarget(p);
                              }}
                              aria-label={`حذف ${p.name}`}
                              className="text-status-cancelled-text border-status-cancelled-text/30 hover:bg-status-cancelled-bg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="flex flex-col gap-4">
          <form onSubmit={handleAddCategory} className="flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-72">
              <Input
                label="إضافة فئة جديدة"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="اسم الفئة"
              />
            </div>
            <Button type="submit">
              <Plus className="w-4 h-4" />
              <span>إضافة</span>
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[480px]">
              <thead>
                <tr className="border-b border-border text-label-sm text-text-muted">
                  <th className="py-2.5 px-2">الترتيب</th>
                  <th className="py-2.5 px-2">اسم الفئة</th>
                  <th className="py-2.5 px-2">نشطة</th>
                  <th className="py-2.5 px-2">تحريك</th>
                </tr>
              </thead>
              <tbody>
                {sortedCategories.map((cat, idx) => (
                  <tr key={cat.id} className="border-b border-border last:border-none text-body-md">
                    <td className="py-2.5 px-2 text-text-muted">{cat.sortOrder}</td>
                    <td className="py-2.5 px-2 font-bold text-text">{cat.name}</td>
                    <td className="py-2.5 px-2">
                      <input
                        type="checkbox"
                        checked={cat.active}
                        onChange={() => void handleToggleCategoryActive(cat)}
                        aria-label={`تفعيل ${cat.name}`}
                        className="w-4 h-4 accent-olive cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={idx === 0}
                          onClick={() => void handleMoveCategory(cat.id, 'up')}
                          aria-label="تحريك لأعلى"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={idx === sortedCategories.length - 1}
                          onClick={() => void handleMoveCategory(cat.id, 'down')}
                          aria-label="تحريك لأسفل"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Product Edit/Add Slide-over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-dark/40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-drawer-title"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-full max-w-2xl bg-surface h-full border-r border-border flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
              <h2 id="product-drawer-title" className="text-title-md text-text">
                {editingId ? 'تعديل المنتج' : 'إضافة منتج جديد'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-page cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex-1 flex flex-col min-h-0">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="اسم المنتج"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="مثال: عباية كتان مطرزة"
                  />
                  <Select
                    label="الفئة"
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                    options={
                      sortedCategories.length > 0
                        ? sortedCategories.map((c) => ({ value: c.id, label: c.name }))
                        : [{ value: '', label: 'لا توجد فئات' }]
                    }
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prod-desc" className="text-label-sm text-text">
                    الوصف والتفاصيل (اختياري)
                  </label>
                  <textarea
                    id="prod-desc"
                    rows={3}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="اكتب وصف الخامة والمقاسات أو تفاصيل العناية..."
                    className="w-full p-2.5 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
                  />
                </div>

                {/* Image URLs Section */}
                <div className="flex flex-col gap-3 pt-3 border-t border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-label-sm text-text">
                      روابط الصور (بحد أقصى 8 روابط مباشرة)
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={imageSlots.length >= 8}
                      onClick={handleAddImageSlot}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة رابط صورة</span>
                    </Button>
                  </div>

                  <div className="flex flex-col gap-3">
                    {imageSlots.map((slot, idx) => {
                      const info = inspectImageUrl(slot.url);
                      return (
                        <div
                          key={slot.key}
                          className="p-3 rounded-md border border-border bg-page flex flex-col gap-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={slot.url}
                              onChange={(e) => handleImageUrlChange(idx, e.target.value)}
                              placeholder="https://example.com/image.jpg"
                              aria-label={`رابط الصورة ${idx + 1}`}
                              className="flex-1 h-9 px-3 bg-surface text-text text-body-sm border border-border rounded-md focus:outline-none focus:border-primary"
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleRemoveImageSlot(idx)}
                              aria-label={`حذف رابط الصورة ${idx + 1}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>

                          {info.trimmed && !info.isHttps && (
                            <div className="flex items-center gap-1.5 text-body-sm text-status-cancelled-text">
                              <XCircle className="w-4 h-4 shrink-0" />
                              <span>الرابط لازم يبدأ بـ https://</span>
                            </div>
                          )}

                          {info.blockedHostWarning && (
                            <div className="flex items-start gap-1.5 text-body-sm text-status-new-text bg-status-new-bg px-2.5 py-1.5 rounded-sm">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{info.blockedHostWarning}</span>
                            </div>
                          )}

                          {info.trimmed && info.isHttps && (
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-14 rounded-sm overflow-hidden border border-border bg-surface-placeholder shrink-0 flex items-center justify-center">
                                <img
                                  src={resolveAssetUrl(info.trimmed)}
                                  alt={`معاينة صورة ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  loading="lazy"
                                  onLoad={() => handleImageLoadStatus(idx, 'loaded')}
                                  onError={() => handleImageLoadStatus(idx, 'error')}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="text-body-sm">
                                {slot.status === 'loaded' && (
                                  <span className="inline-flex items-center gap-1 text-olive font-bold">
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>الصورة اشتغلت</span>
                                  </span>
                                )}
                                {slot.status === 'error' && (
                                  <span className="inline-flex items-center gap-1 text-status-cancelled-text font-bold">
                                    <XCircle className="w-4 h-4" />
                                    <span>الرابط ده مش رابط صورة</span>
                                  </span>
                                )}
                                {slot.status === 'idle' && (
                                  <span className="text-text-muted">جاري فحص الصورة...</span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Variants Repeatable Section */}
                <div className="flex flex-col gap-3 pt-3 border-t border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-label-sm text-text">المتغيرات والأسعار والمخزون</span>
                    <Button type="button" variant="secondary" size="sm" onClick={handleAddVariant}>
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة متغير</span>
                    </Button>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {prodVariants.map((variant, idx) => (
                      <div
                        key={variant.id}
                        className="p-3 rounded-md border border-border bg-page grid grid-cols-2 sm:grid-cols-6 gap-2 items-end"
                      >
                        <Input
                          label="المقاس"
                          value={variant.size ?? ''}
                          onChange={(e) => handleVariantChange(idx, 'size', e.target.value)}
                          placeholder="اختياري"
                        />
                        <Input
                          label="اللون"
                          value={variant.color ?? ''}
                          onChange={(e) => handleVariantChange(idx, 'color', e.target.value)}
                          placeholder="اختياري"
                        />
                        <Input
                          label="السعر"
                          type="number"
                          min={0}
                          required
                          value={variant.price}
                          onChange={(e) => handleVariantChange(idx, 'price', e.target.value)}
                        />
                        <Input
                          label="المخزون"
                          type="number"
                          min={0}
                          required
                          value={variant.stock}
                          onChange={(e) => handleVariantChange(idx, 'stock', e.target.value)}
                        />
                        <Input
                          label="رمز الصنف"
                          dir="ltr"
                          value={variant.sku ?? ''}
                          onChange={(e) => handleVariantChange(idx, 'sku', e.target.value)}
                          placeholder="اختياري"
                        />
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={prodVariants.length <= 1}
                            onClick={() => handleRemoveVariant(idx)}
                            aria-label="حذف المتغير"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-border">
                  <label className="flex items-center gap-2 text-body-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodActive}
                      onChange={(e) => setProdActive(e.target.checked)}
                      className="accent-olive w-4 h-4"
                    />
                    <span>ظاهر في المتجر</span>
                  </label>
                  <label className="flex items-center gap-2 text-body-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodFeatured}
                      onChange={(e) => setProdFeatured(e.target.checked)}
                      className="accent-gold w-4 h-4"
                    />
                    <span>منتج مميز</span>
                  </label>
                </div>
              </div>

              <div className="px-5 py-4 border-t border-border bg-surface flex items-center justify-end gap-2 shrink-0">
                <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
                  إلغاء
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'جاري الحفظ...' : 'حفظ المنتج'}
                </Button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Delete Product Confirmation Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="تأكيد حذف المنتج"
      >
        <div className="flex flex-col gap-4">
          <p className="text-body-md text-text">
            هل أنت متأكد من حذف المنتج{' '}
            <span className="font-bold">"{deleteTarget?.name}"</span> نهائيًا؟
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
              onClick={() => setDeleteTarget(null)}
            >
              تراجع
            </Button>
            <Button
              onClick={() => void handleConfirmDeleteProduct()}
              disabled={deleting}
              className="bg-status-cancelled-text text-on-dark hover:opacity-90"
            >
              {deleting ? 'جاري الحذف...' : 'حذف نهائيًا'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
