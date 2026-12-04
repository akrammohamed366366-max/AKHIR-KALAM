import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { RotateCcw, SlidersHorizontal, Star, X } from 'lucide-react';
import { useStore } from '../../hooks/useStore';
import { formatPrice, getTimestampMillis } from '../../lib/format';
import { getProductRatingSummary } from '../../lib/ratings';
import { PriceRangeSlider } from '../../components/PriceRangeSlider';
import { ProductCard } from '../../components/ProductCard';
import { SearchBar } from '../../components/SearchBar';
import { Button, Card, EmptyState, Pill, Select, Skeleton } from '../../components/ui';

type SortMode = 'newest' | 'price-asc' | 'price-desc' | 'rating-desc';

const INITIAL_VISIBLE = 12;
const RATING_OPTIONS: Array<{ min: number; label: string }> = [
  { min: 0, label: 'الكل' },
  { min: 4, label: '4+' },
  { min: 3, label: '3+' },
  { min: 2, label: '2+' },
  { min: 1, label: '1+' },
];

export const ShopPage: React.FC = () => {
  const { id: categoryIdParam } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const {
    products,
    categories,
    catalogLoading,
    catalogError,
    catalogErrorCode,
    searchQuery,
    setSearchQuery,
  } = useStore();

  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [priceRange, setPriceRange] = useState<[number, number] | null>(null);
  const [minRating, setMinRating] = useState<number>(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  const priceBounds = useMemo(() => {
    const allPrices = products.flatMap((p) =>
      p.variants.map((v) => v.price).filter((n) => Number.isFinite(n) && n >= 0)
    );
    if (allPrices.length === 0) {
      return { min: 0, max: 1000, step: 25 };
    }
    const rawMin = Math.min(...allPrices);
    const rawMax = Math.max(...allPrices);
    const min = Math.max(0, Math.floor(rawMin / 10) * 10);
    const max = Math.max(min + 50, Math.ceil(rawMax / 10) * 10);
    const span = max - min;
    const step = span <= 500 ? 10 : span <= 2500 ? 25 : 50;
    return { min, max, step };
  }, [products]);

  const effectivePriceRange: [number, number] = useMemo(() => {
    if (!priceRange) return [priceBounds.min, priceBounds.max];
    const nextMin = Math.max(priceBounds.min, Math.min(priceRange[0], priceBounds.max - priceBounds.step));
    const nextMax = Math.min(priceBounds.max, Math.max(priceRange[1], nextMin + priceBounds.step));
    return [nextMin, nextMax];
  }, [priceRange, priceBounds]);

  const handlePriceSliderChange = ([nextMin, nextMax]: [number, number]) => {
    if (nextMin <= priceBounds.min && nextMax >= priceBounds.max) {
      setPriceRange(null);
    } else {
      setPriceRange([nextMin, nextMax]);
    }
  };

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE);
  }, [categoryIdParam, searchQuery, priceRange, minRating, sortMode]);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFiltersOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileFiltersOpen]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of products) {
      counts[p.categoryId] = (counts[p.categoryId] ?? 0) + 1;
    }
    return counts;
  }, [products]);

  const currentCategory = sortedCategories.find((c) => c.id === categoryIdParam);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const getLowestPrice = (variants: { price: number }[]) =>
      variants.length > 0 ? Math.min(...variants.map((v) => v.price)) : 0;

    const list = products.filter((p) => {
      if (categoryIdParam && p.categoryId !== categoryIdParam) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.description ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (priceRange !== null) {
        const lowestPrice = getLowestPrice(p.variants);
        if (lowestPrice < effectivePriceRange[0] || lowestPrice > effectivePriceRange[1]) {
          return false;
        }
      }
      if (minRating > 0) {
        const summary = getProductRatingSummary(p);
        if (summary.count === 0 || summary.average < minRating) {
          return false;
        }
      }
      return true;
    });

    if (sortMode === 'price-asc') {
      return [...list].sort((a, b) => getLowestPrice(a.variants) - getLowestPrice(b.variants));
    }
    if (sortMode === 'price-desc') {
      return [...list].sort((a, b) => getLowestPrice(b.variants) - getLowestPrice(a.variants));
    }
    if (sortMode === 'rating-desc') {
      return [...list].sort((a, b) => {
        const ra = getProductRatingSummary(a);
        const rb = getProductRatingSummary(b);
        return rb.average - ra.average || rb.count - ra.count;
      });
    }
    return [...list].sort(
      (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
    );
  }, [
    products,
    categoryIdParam,
    searchQuery,
    priceRange,
    effectivePriceRange,
    minRating,
    sortMode,
  ]);

  const displayedProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = displayedProducts.length < filteredProducts.length;
  const activeFilterCount =
    (categoryIdParam ? 1 : 0) +
    (priceRange !== null ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const clearFilters = () => {
    setPriceRange(null);
    setMinRating(0);
    setSearchQuery('');
    setSortMode('newest');
    if (categoryIdParam) navigate('/shop');
  };

  if (catalogError) {
    return (
      <div className="flex flex-col gap-2">
        <EmptyState
          title="تعذر تحميل المنتجات"
          description={catalogError}
          actionLabel="إعادة المحاولة"
          onAction={() => window.location.reload()}
        />
        {catalogErrorCode && (
          <div className="text-center text-[11px] text-text-muted" dir="ltr">
            {catalogErrorCode}
          </div>
        )}
      </div>
    );
  }

  const renderRatingButtons = () => (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="تصفية حسب التقييم">
      {RATING_OPTIONS.map((opt) => {
        const active = minRating === opt.min;
        return (
          <button
            key={opt.min}
            type="button"
            aria-pressed={active}
            onClick={() => setMinRating(active && opt.min !== 0 ? 0 : opt.min)}
            className={`inline-flex items-center gap-1 min-h-10 md:min-h-9 px-2.5 rounded-md border text-label-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 tabular-nums ${
              active
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-page text-text border-border hover:border-text-muted'
            }`}
          >
            {opt.min > 0 && (
              <Star
                className={`w-3.5 h-3.5 ${
                  active ? 'text-on-primary fill-on-primary' : 'text-gold fill-gold'
                }`}
              />
            )}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  const MobileDrawerContent = (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="shop-mobile-drawer-search" className="text-label-sm text-text">
          البحث بالاسم
        </label>
        <SearchBar
          id="shop-mobile-drawer-search"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="ابحث عن مشغولات يدوية..."
          ariaLabel="البحث بالاسم"
          size="md"
        />
      </div>

      <div className="flex flex-col gap-2 pt-3 border-t border-border">
        <span className="text-label-sm text-text">الفئات</span>
        <div className="flex flex-wrap gap-2">
          <Pill active={!categoryIdParam} onClick={() => navigate('/shop')}>
            الكل ({products.length})
          </Pill>
          {sortedCategories.map((cat) => (
            <Pill
              key={cat.id}
              active={categoryIdParam === cat.id}
              onClick={() => navigate(`/category/${cat.id}`)}
            >
              {cat.name} ({categoryCounts[cat.id] ?? 0})
            </Pill>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-3 border-t border-border">
        <span className="text-label-sm text-text">نطاق السعر (ج.م)</span>
        <PriceRangeSlider
          min={priceBounds.min}
          max={priceBounds.max}
          step={priceBounds.step}
          value={effectivePriceRange}
          onChange={handlePriceSliderChange}
        />
      </div>

      <div className="flex flex-col gap-2 pt-3 border-t border-border">
        <span className="text-label-sm text-text">التقييم</span>
        {renderRatingButtons()}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-5 pb-8 md:pb-0">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-headline-lg text-text">
            {currentCategory ? currentCategory.name : 'كتالوج المشغولات اليدوية'}
          </h1>
          <p className="text-body-sm text-text-muted tabular-nums">
            {catalogLoading ? 'جاري التحميل...' : `عرض ${filteredProducts.length} من ${products.length} منتج`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="md:hidden"
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="tabular-nums">
              تصفية متقدمة{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
          </Button>

          <div className="w-40 md:w-48">
            <Select
              aria-label="ترتيب المنتجات"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              options={[
                { value: 'newest', label: 'الأحدث' },
                { value: 'rating-desc', label: 'الأعلى تقييمًا' },
                { value: 'price-asc', label: 'الأقل سعرًا' },
                { value: 'price-desc', label: 'الأعلى سعرًا' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* DESKTOP ADVANCED FILTER BAR (>= md) */}
      <section aria-label="شريط الفلترة المتقدم" className="hidden md:block">
        <Card className="flex flex-col gap-4">
          {/* Row 1: Categories Bar + Reset */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 min-w-0">
              <span className="text-label-sm text-text-muted shrink-0 ml-1">الفئات:</span>
              <Pill active={!categoryIdParam} onClick={() => navigate('/shop')}>
                الكل ({products.length})
              </Pill>
              {sortedCategories.map((cat) => (
                <Pill
                  key={cat.id}
                  active={categoryIdParam === cat.id}
                  onClick={() => navigate(`/category/${cat.id}`)}
                >
                  {cat.name} ({categoryCounts[cat.id] ?? 0})
                </Pill>
              ))}
            </div>

            {(activeFilterCount > 0 || sortMode !== 'newest') && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 text-body-sm font-bold text-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>مسح الفلاتر ({activeFilterCount})</span>
              </button>
            )}
          </div>

          {/* Row 2: Search + Dual Price Range Slider + Star Rating Filter */}
          <div className="grid grid-cols-12 gap-5 items-end pt-3 border-t border-border">
            <div className="col-span-12 lg:col-span-3 flex flex-col gap-1.5">
              <label htmlFor="shop-desktop-search" className="text-label-sm text-text">
                البحث في الكتالوج
              </label>
              <SearchBar
                id="shop-desktop-search"
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="ابحث بالاسم أو الوصف..."
                ariaLabel="البحث في الكتالوج"
                size="sm"
              />
            </div>

            <div className="col-span-12 md:col-span-6 lg:col-span-5 flex flex-col gap-1">
              <span className="text-label-sm text-text">نطاق السعر (سلايدر)</span>
              <PriceRangeSlider
                min={priceBounds.min}
                max={priceBounds.max}
                step={priceBounds.step}
                value={effectivePriceRange}
                onChange={handlePriceSliderChange}
              />
            </div>

            <div className="col-span-12 md:col-span-6 lg:col-span-4 flex flex-col gap-1.5">
              <span className="text-label-sm text-text">التقييم</span>
              {renderRatingButtons()}
            </div>
          </div>
        </Card>
      </section>

      {/* MOBILE-ONLY QUICK BAR (< md): Search + Categories + Active Price/Rating Chips */}
      <div className="md:hidden flex flex-col gap-3">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="ابحث عن مشغولات يدوية..."
          ariaLabel="ابحث داخل المتجر"
          size="md"
        />
        <div className="flex items-center gap-2 overflow-x-auto pb-1 snap-x">
          <Pill active={!categoryIdParam} onClick={() => navigate('/shop')}>
            الكل
          </Pill>
          {sortedCategories.map((cat) => (
            <Pill
              key={cat.id}
              active={categoryIdParam === cat.id}
              onClick={() => navigate(`/category/${cat.id}`)}
            >
              {cat.name}
            </Pill>
          ))}
        </div>

        {(priceRange !== null || minRating > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {priceRange !== null && (
              <button
                type="button"
                onClick={() => setPriceRange(null)}
                className="inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-md bg-surface border border-border text-body-sm text-text tabular-nums cursor-pointer"
              >
                <span>
                  السعر: {formatPrice(effectivePriceRange[0])} - {formatPrice(effectivePriceRange[1])}
                </span>
                <X className="w-3.5 h-3.5 text-text-muted" />
              </button>
            )}
            {minRating > 0 && (
              <button
                type="button"
                onClick={() => setMinRating(0)}
                className="inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-md bg-surface border border-border text-body-sm text-text tabular-nums cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 text-gold fill-gold" />
                <span>{minRating}+ نجوم</span>
                <X className="w-3.5 h-3.5 text-text-muted" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Product Grid */}
      <div className="w-full min-w-0 flex flex-col gap-6">
        {catalogLoading ? (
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
        ) : displayedProducts.length === 0 ? (
          <EmptyState
            title="لا توجد منتجات مطابقة"
            description="جرّب توسيع نطاق السعر أو تغيير التقييم والفئات لعرض منتجات أخرى."
            actionLabel="مسح الفلاتر"
            onAction={clearFilters}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
              {displayedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {hasMore && (
              <div className="flex justify-center">
                <Button
                  variant="secondary"
                  onClick={() => setVisibleCount((prev) => prev + 8)}
                >
                  عرض المزيد
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* MOBILE BOTTOM SHEET FILTER DRAWER */}
      {mobileFiltersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تصفية المنتجات"
          className="md:hidden fixed inset-0 z-50 bg-dark/50 flex items-end"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="w-full max-h-[85vh] bg-surface rounded-t-xl border-t border-border flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-border rounded-full mx-auto mt-3 mb-1 shrink-0" />
            <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
              <span className="text-title-md text-text">تصفية متقدمة</span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="إغلاق التصفية"
                className="w-11 h-11 rounded-md flex items-center justify-center text-text-muted hover:text-text cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1">{MobileDrawerContent}</div>

            <div className="p-4 border-t border-border flex items-center gap-3 shrink-0 bg-surface">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  clearFilters();
                  setMobileFiltersOpen(false);
                }}
              >
                مسح الكل
              </Button>
              <Button
                className="flex-1"
                onClick={() => setMobileFiltersOpen(false)}
              >
                عرض ({filteredProducts.length})
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
