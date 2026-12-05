import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { useStore } from '../../hooks/useStore';
import { getTimestampMillis } from '../../lib/format';
import { prefetchRoute } from '../../lib/prefetch';
import { ProductCard } from '../../components/ProductCard';
import { Button, EmptyState, ImageWithFallback, Pill, Skeleton } from '../../components/ui';

const HERO_SHOWCASE_IMAGES = [
  {
    src: './src/assets/images/handmade_leather_bag_1795869016771.jpg',
    alt: 'حقيبة جلد طبيعي مصنوعة يدوياً',
  },
  {
    src: './src/assets/images/terracotta_ceramic_vase_1795869018551.jpg',
    alt: 'مزهرية فخار يدوية',
  },
  {
    src: './src/assets/images/macrame_wall_hanging_1795869016990.jpg',
    alt: 'معلقة مكرمية يدوية',
  },
  {
    src: './src/assets/images/embroidered_linen_shawl_1795869017866.jpg',
    alt: 'شال كتان مطرز يدوياً',
  },
];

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
    <div className="flex flex-col gap-8 md:gap-12">
      {/* HERO: Dedicated Desktop Asymmetric Split Showcase vs Compact Mobile Banner */}
      <section aria-label="الواجهة الرئيسية">
        {/* DESKTOP HERO */}
        <div className="hidden md:grid md:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="md:col-span-6 lg:col-span-5 bg-surface border border-border rounded-md p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-4">
              <div className="text-body-sm text-text-muted">
                مشغولات يدوية أصيلة · جودة عالية · دفع عند الاستلام
              </div>
              <h1 className="text-[clamp(1.85rem,2.8vw,2.5rem)] leading-[1.3] font-bold text-text [text-wrap:balance]">
                قطع يدوية مصنوعة بعناية تضيف دفء الحِرفة لكل تفصيلة
              </h1>
              <p className="text-body-md text-text-muted max-w-md">
                تشكيلة متجددة من المنتجات الجلدية والفخار والمكرمية والمنسوجات اليدوية تصلك حتى باب منزلك.
              </p>

              <div className="flex items-center gap-4 pt-2">
                <Button
                  onMouseEnter={() => prefetchRoute('/shop')}
                  onFocus={() => prefetchRoute('/shop')}
                  onClick={() => navigate('/shop')}
                >
                  تصفح كل المنتجات
                </Button>
                <a
                  href="#new-arrivals"
                  className="text-body-md font-bold text-primary hover:underline"
                >
                  وصلنا جديد
                </a>
              </div>
            </div>

            {sortedCategories.length > 0 && (
              <div className="pt-5 border-t border-border flex flex-col gap-2.5">
                <span className="text-label-sm text-text-muted">أقسام المتجر</span>
                <div className="flex flex-wrap gap-2">
                  {sortedCategories.slice(0, 6).map((cat) => (
                    <Pill
                      key={cat.id}
                      onMouseEnter={() => prefetchRoute(`/category/${cat.id}`)}
                      onClick={() => navigate(`/category/${cat.id}`)}
                    >
                      {cat.name}
                    </Pill>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="md:col-span-6 lg:col-span-7 grid grid-cols-2 gap-4">
            {HERO_SHOWCASE_IMAGES.map((item, idx) => (
              <Link
                key={item.src}
                to="/shop"
                onMouseEnter={() => prefetchRoute('/shop')}
                className="relative aspect-[4/3] rounded-md overflow-hidden border border-border bg-surface-placeholder group"
              >
                <ImageWithFallback
                  src={item.src}
                  alt={item.alt}
                  priority={idx < 2}
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
              </Link>
            ))}
          </div>
        </div>

        {/* MOBILE COMPACT HERO & SWIPEABLE CATEGORIES */}
        <div className="md:hidden flex flex-col gap-4">
          <div className="bg-surface border border-border rounded-md overflow-hidden">
            <Link
              to="/shop"
              onTouchStart={() => prefetchRoute('/shop')}
              className="block aspect-[16/9] w-full bg-surface-placeholder overflow-hidden"
            >
              <ImageWithFallback
                src={HERO_SHOWCASE_IMAGES[0].src}
                alt={HERO_SHOWCASE_IMAGES[0].alt}
                priority
                className="w-full h-full object-cover"
              />
            </Link>
            <div className="p-4 flex flex-col gap-3">
              <h1 className="text-headline-lg text-text leading-snug">
                مشغولات يدوية أصيلة بتفاصيل دافئة
              </h1>
              <p className="text-body-sm text-text-muted">
                توصيل لجميع المحافظات والدفع كاش عند الاستلام.
              </p>
              <Button fullWidth onClick={() => navigate('/shop')}>
                تصفح المتجر
              </Button>
            </div>
          </div>

          {/* Mobile Horizontal Category Rail */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 snap-x">
            {catalogLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-10 w-24 shrink-0 rounded-md" />
              ))
            ) : (
              <>
                <Pill active onClick={() => navigate('/shop')}>
                  الكل
                </Pill>
                {sortedCategories.map((cat) => (
                  <Pill key={cat.id} onClick={() => navigate(`/category/${cat.id}`)}>
                    {cat.name}
                  </Pill>
                ))}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Featured Products: Desktop 4-Col Grid vs Mobile Horizontal Snap Carousel */}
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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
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
          <>
            {/* Mobile Horizontal Snap Carousel */}
            <div className="md:hidden flex gap-3 overflow-x-auto pb-2 snap-x">
              {featuredProducts.map((product) => (
                <div key={product.id} className="w-[66vw] max-w-[260px] shrink-0 snap-start">
                  <ProductCard product={product} />
                </div>
              ))}
            </div>

            {/* Desktop 4-Column Grid */}
            <div className="hidden md:grid md:grid-cols-4 gap-6">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </>
        )}
      </section>

      {/* New Arrivals: Mobile 2-Column Compact Grid vs Desktop 4-Column Editorial Grid */}
      <section id="new-arrivals" aria-label="وصلنا جديد" className="flex flex-col gap-4">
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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Store Value Strip (3 Columns on Desktop, Compact Stacked Rows on Mobile) */}
      <section
        aria-label="مميزات المتجر"
        className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-border"
      >
        <div className="bg-surface border border-border rounded-md p-4 flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-primary shrink-0" />
          <div>
            <div className="text-label-md text-text">صناعة يدوية أصيلة</div>
            <div className="text-body-sm text-text-muted">كل قطعة تُصنع باهتمام وجودة عالية</div>
          </div>
        </div>
        <div className="bg-surface border border-border rounded-md p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-olive shrink-0" />
          <div>
            <div className="text-label-md text-text">الدفع كاش عند الاستلام</div>
            <div className="text-body-sm text-text-muted">عاين طلبك وادفع بسهولة عند الاستلام</div>
          </div>
        </div>
        <div className="bg-surface border border-border rounded-md p-4 flex items-center gap-3">
          <Truck className="w-5 h-5 text-gold shrink-0" />
          <div>
            <div className="text-label-md text-text">توصيل لجميع المحافظات</div>
            <div className="text-body-sm text-text-muted">متابعة حالة طلبك خطوة بخطوة</div>
          </div>
        </div>
      </section>
    </div>
  );
};
