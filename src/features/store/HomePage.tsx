import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useStore } from '../../hooks/useStore';
import { getTimestampMillis } from '../../lib/format';
import { ProductCard } from '../../components/ProductCard';
import { EmptyState, Pill, Skeleton } from '../../components/ui';

export const HomePage: React.FC = () => {
  const { products, categories, catalogLoading, catalogError, catalogErrorCode } = useStore();
  const navigate = useNavigate();

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories]
  );

  const featuredProducts = useMemo(
    () => products.filter((p) => p.featured).slice(0, 8),
    [products]
  );

  const newArrivals = useMemo(
    () =>
      [...products]
        .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt))
        .slice(0, 8),
    [products]
  );

  if (catalogError) {
    return (
      <div className="flex flex-col gap-2">
        <EmptyState
          title="تعذر تحميل المتجر"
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

  return (
    <div className="flex flex-col gap-8">
      {/* Categories Bar */}
      <section aria-label="الفئات" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-headline-lg text-text">تصفح حسب الفئة</h1>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1 text-label-sm text-primary hover:underline"
          >
            <span>كل المنتجات</span>
            <ChevronLeft className="w-4 h-4" />
          </Link>
        </div>

        {catalogLoading ? (
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-9 w-24 shrink-0 rounded-md" />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <Pill active onClick={() => navigate('/shop')}>
              الكل
            </Pill>
            {sortedCategories.map((cat) => (
              <Pill key={cat.id} onClick={() => navigate(`/category/${cat.id}`)}>
                {cat.name}
              </Pill>
            ))}
          </div>
        )}
      </section>

      {/* Featured Products */}
      <section aria-label="منتجات مميزة" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-headline-md text-text">منتجات مميزة</h2>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1 text-label-sm text-primary hover:underline"
          >
            <span>عرض الكل</span>
            <ChevronLeft className="w-4 h-4" />
          </Link>
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, idx) => (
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
        ) : featuredProducts.length === 0 ? (
          <EmptyState
            title="لا توجد منتجات مميزة حاليًا"
            actionLabel="تصفح كل المنتجات"
            onAction={() => navigate('/shop')}
          />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* New Arrivals (latest 8 by updatedAt) */}
      <section aria-label="وصلنا جديد" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-headline-md text-text">وصلنا جديد</h2>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1 text-label-sm text-primary hover:underline"
          >
            <span>المزيد</span>
            <ChevronLeft className="w-4 h-4" />
          </Link>
        </div>

        {catalogLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, idx) => (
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
        ) : newArrivals.length === 0 ? (
          <EmptyState
            title="لا توجد منتجات متاحة حاليًا"
            description="سيتم إضافة منتجات جديدة قريبًا."
          />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
