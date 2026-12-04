import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useStore } from '../../hooks/useStore';
import { getTimestampMillis } from '../../lib/format';
import { ProductCard } from '../../components/ProductCard';
import { SearchBar } from '../../components/SearchBar';
import { Button, Card, EmptyState, Input, Select, Skeleton } from '../../components/ui';

type SortMode = 'newest' | 'price-asc' | 'price-desc';

const INITIAL_VISIBLE = 9;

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
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE);
  }, [categoryIdParam, searchQuery, minPrice, maxPrice, sortMode]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories]
  );

  const currentCategory = sortedCategories.find((c) => c.id === categoryIdParam);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const min = minPrice.trim() !== '' ? Number(minPrice) : null;
    const max = maxPrice.trim() !== '' ? Number(maxPrice) : null;

    const getLowestPrice = (variants: { price: number }[]) =>
      variants.length > 0 ? Math.min(...variants.map((v) => v.price)) : 0;

    const list = products.filter((p) => {
      if (categoryIdParam && p.categoryId !== categoryIdParam) return false;
      if (q && !p.name.toLowerCase().includes(q)) {
        return false;
      }
      const lowestPrice = getLowestPrice(p.variants);
      if (min !== null && !Number.isNaN(min) && lowestPrice < min) return false;
      if (max !== null && !Number.isNaN(max) && lowestPrice > max) return false;
      return true;
    });

    if (sortMode === 'price-asc') {
      return [...list].sort((a, b) => getLowestPrice(a.variants) - getLowestPrice(b.variants));
    }
    if (sortMode === 'price-desc') {
      return [...list].sort((a, b) => getLowestPrice(b.variants) - getLowestPrice(a.variants));
    }
    return [...list].sort(
      (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
    );
  }, [products, categoryIdParam, searchQuery, minPrice, maxPrice, sortMode]);

  const displayedProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = displayedProducts.length < filteredProducts.length;

  const clearFilters = () => {
    setMinPrice('');
    setMaxPrice('');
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

  const FiltersPanel = (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <span className="text-title-md text-text">تصفية النتائج</span>
        <button
          type="button"
          onClick={clearFilters}
          className="text-body-sm font-bold text-primary hover:underline cursor-pointer"
        >
          مسح الفلاتر
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="shop-search-input" className="text-label-sm text-text">
          البحث بالاسم
        </label>
        <SearchBar
          id="shop-search-input"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="اسم المنتج..."
          ariaLabel="البحث بالاسم"
          size="sm"
        />
      </div>

      <div className="flex flex-col gap-2 pt-2 border-t border-border">
        <span className="text-label-sm text-text">الفئات</span>
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-2 text-body-md cursor-pointer">
            <input
              type="radio"
              name="category-filter"
              checked={!categoryIdParam}
              onChange={() => navigate('/shop')}
              className="accent-primary"
            />
            <span>كل الفئات</span>
          </label>
          {sortedCategories.map((cat) => (
            <label key={cat.id} className="flex items-center gap-2 text-body-md cursor-pointer">
              <input
                type="radio"
                name="category-filter"
                checked={categoryIdParam === cat.id}
                onChange={() => navigate(`/category/${cat.id}`)}
                className="accent-primary"
              />
              <span>{cat.name}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-2 border-t border-border">
        <span className="text-label-sm text-text">السعر (ج.م)</span>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            placeholder="من"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            aria-label="الحد الأدنى للسعر"
          />
          <Input
            type="number"
            min={0}
            placeholder="إلى"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            aria-label="الحد الأقصى للسعر"
          />
        </div>
      </div>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-headline-lg text-text">
            {currentCategory ? currentCategory.name : 'كل المنتجات'}
          </h1>
          <p className="text-body-sm text-text-muted">
            {catalogLoading ? 'جاري التحميل...' : `عدد المنتجات: ${filteredProducts.length}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="md:hidden"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>تصفية</span>
          </Button>

          <div className="w-40">
            <Select
              aria-label="ترتيب المنتجات"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              options={[
                { value: 'newest', label: 'الأحدث' },
                { value: 'price-asc', label: 'الأقل سعرًا' },
                { value: 'price-desc', label: 'الأعلى سعرًا' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Mobile Filters */}
      {mobileFiltersOpen && <div className="md:hidden">{FiltersPanel}</div>}

      {/* Main Content */}
      <div className="flex flex-col md:flex-row gap-6 items-start">
        <aside className="hidden md:block w-60 shrink-0">{FiltersPanel}</aside>

        <div className="flex-1 w-full flex flex-col gap-6">
          {catalogLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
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
              description="جرّب تغيير الفلاتر أو مسح البحث لعرض جميع المنتجات المتاحة."
              actionLabel="مسح الفلاتر"
              onAction={clearFilters}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {displayedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {hasMore && (
                <div className="flex justify-center">
                  <Button
                    variant="secondary"
                    onClick={() => setVisibleCount((prev) => prev + 6)}
                  >
                    عرض المزيد
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
