import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { STORE_NAME } from '../../config';
import { getProductById, submitProductRating } from '../../firebase/db';
import { useAuth } from '../../hooks/useAuth';
import { useStore } from '../../hooks/useStore';
import { mapFirestoreError } from '../../lib/firebaseErrors';
import { colorNameToSwatchToken, formatPrice, formatPriceRange } from '../../lib/format';
import { getProductRatingSummary } from '../../lib/ratings';
import { FirestoreProductDoc } from '../../types';
import { ProductCard } from '../../components/ProductCard';
import { ProductRatingBadge, ProductRatingBox } from '../../components/ProductRating';
import {
  Button,
  Card,
  ColorSwatch,
  EmptyState,
  ImageGallery,
  SizePicker,
  Skeleton,
} from '../../components/ui';

export const ProductPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();
  const { products, categories, settings, catalogLoading, catalogError, addToCart, showToast } = useStore();

  const productFromStore = products.find((p) => p.id === id);
  const [fallbackProduct, setFallbackProduct] = useState<FirestoreProductDoc | null>(null);
  const [fetchingSingle, setFetchingSingle] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);

  useEffect(() => {
    setFallbackProduct(null);
    setSingleError(null);
    if (!id || productFromStore || catalogLoading) return;

    let cancelled = false;
    setFetchingSingle(true);
    getProductById(id)
      .then((doc) => {
        if (!cancelled) {
          setFallbackProduct(doc && doc.active ? doc : null);
        }
      })
      .catch((err) => {
        console.error(`Failed to load product ${id}:`, err);
        if (!cancelled) {
          setSingleError(mapFirestoreError(err, 'تعذر تحميل بيانات المنتج. حاول مرة أخرى.').message);
        }
      })
      .finally(() => {
        if (!cancelled) setFetchingSingle(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, productFromStore, catalogLoading]);

  const product = productFromStore ?? fallbackProduct;

  const sizes = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of product.variants) {
      const s = v.size?.trim() ?? '';
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
    return out;
  }, [product]);

  const colors = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    const out: { name: string; token: ReturnType<typeof colorNameToSwatchToken> }[] = [];
    for (const v of product.variants) {
      const c = v.color?.trim() ?? '';
      if (c && !seen.has(c)) {
        seen.add(c);
        out.push({ name: c, token: colorNameToSwatchToken(c) });
      }
    }
    return out;
  }, [product]);

  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!product) return;
    const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
    setSelectedSize(firstInStock?.size?.trim() ?? sizes[0] ?? '');
    setSelectedColor(firstInStock?.color?.trim() ?? colors[0]?.name ?? '');
    setQuantity(1);
  }, [product?.id]);

  const selectedVariant = useMemo(() => {
    if (!product || product.variants.length === 0) return undefined;
    return product.variants.find((v) => {
      const vSize = v.size?.trim() ?? '';
      const vColor = v.color?.trim() ?? '';
      const sizeMatch = sizes.length === 0 || vSize === selectedSize;
      const colorMatch = colors.length === 0 || vColor === selectedColor;
      return sizeMatch && colorMatch;
    });
  }, [product, sizes.length, colors.length, selectedSize, selectedColor]);

  const unavailableSizes = useMemo(() => {
    if (!product || sizes.length === 0) return [];
    return sizes.filter((size) => {
      const variant = product.variants.find((v) => {
        const vSize = v.size?.trim() ?? '';
        const vColor = v.color?.trim() ?? '';
        return vSize === size && (colors.length === 0 || vColor === selectedColor);
      });
      return !variant || variant.stock <= 0;
    });
  }, [product, sizes, colors.length, selectedColor]);

  // Dynamic Arabic SEO metadata & Schema.org Product JSON-LD (no ratings)
  useEffect(() => {
    const storeName = settings.storeName || STORE_NAME;
    const defaultTitle = storeName;
    const defaultDescription = `متجر ${storeName} للملابس والمشغولات اليدوية والإكسسوارات`;

    const setMetaContent = (selector: string, content: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = content;
    };

    if (!product) {
      document.title = defaultTitle;
      setMetaContent('meta[name="description"]', defaultDescription);
      setMetaContent('meta[property="og:title"]', defaultTitle);
      setMetaContent('meta[property="og:description"]', defaultDescription);
      document.getElementById('product-jsonld')?.remove();
      return;
    }

    const prices = product.variants.map((v) => v.price).filter((p) => p >= 0);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const anyInStock = product.variants.some((v) => v.stock > 0);
    const validImages = product.images
      .map((img) => img.trim())
      .filter((img) => img.startsWith('https://') || img.startsWith('/src/assets/') || img.startsWith('/assets/'))
      .map((img) => (img.startsWith('/') ? `${window.location.origin}${img}` : img));

    const pageTitle = `${product.name} — ${storeName}`;
    const pageDescription =
      product.description?.trim() ||
      `${product.name} بسعر ${formatPrice(minPrice)} متوفر للطلب من ${storeName} والدفع عند الاستلام.`;

    document.title = pageTitle;
    setMetaContent('meta[name="description"]', pageDescription);
    setMetaContent('meta[property="og:title"]', pageTitle);
    setMetaContent('meta[property="og:description"]', pageDescription);

    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      offers: {
        '@type': 'Offer',
        price: String(Math.round(minPrice)),
        priceCurrency: 'EGP',
        availability: anyInStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      },
    };
    if (validImages.length > 0) {
      jsonLd.image = validImages;
    }

    let script = document.getElementById('product-jsonld') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'product-jsonld';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);

    return () => {
      document.title = defaultTitle;
      setMetaContent('meta[name="description"]', defaultDescription);
      setMetaContent('meta[property="og:title"]', defaultTitle);
      setMetaContent('meta[property="og:description"]', defaultDescription);
      document.getElementById('product-jsonld')?.remove();
    };
  }, [product, settings.storeName]);

  if (catalogLoading || fetchingSingle) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-start">
        <Skeleton className="aspect-[4/5] w-full" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    );
  }

  if (catalogError || singleError) {
    return (
      <EmptyState
        title="حدث خطأ أثناء التحميل"
        description={singleError ?? catalogError ?? 'حاول تحديث الصفحة.'}
        actionLabel="العودة للمتجر"
        onAction={() => navigate('/shop')}
      />
    );
  }

  if (!product) {
    return (
      <EmptyState
        title="المنتج غير موجود"
        description="ربما تم إزالة هذا المنتج أو تغيير رابطه."
        actionLabel="العودة للمتجر"
        onAction={() => navigate('/shop')}
      />
    );
  }

  const category = categories.find((c) => c.id === product.categoryId);
  const stock = selectedVariant?.stock ?? 0;
  const priceText = selectedVariant
    ? formatPrice(selectedVariant.price)
    : formatPriceRange(product.variants.map((v) => v.price));

  const similarProducts = products
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 4);
  const fallbackSimilar =
    similarProducts.length > 0
      ? similarProducts
      : products.filter((p) => p.id !== product.id).slice(0, 4);

  const handleSizeSelect = (size: string) => {
    setSelectedSize(size);
    setQuantity(1);
  };

  const handleColorSelect = (colorName: string) => {
    setSelectedColor(colorName);
    setQuantity(1);
  };

  const isOut = !selectedVariant || stock <= 0;
  const ratingSummary = getProductRatingSummary(product);
  const userRating = firebaseUser ? product.ratings?.[firebaseUser.uid] : undefined;

  const handleRateProduct = async (stars: number) => {
    if (!firebaseUser) {
      showToast(
        'سجّل دخولك أولاً لتقييم المنتج',
        'تسجيل الدخول',
        `/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`
      );
      return;
    }
    if (ratingBusy) return;
    setRatingBusy(true);
    try {
      const updated = await submitProductRating({
        productId: product.id,
        uid: firebaseUser.uid,
        stars,
      });
      setFallbackProduct((prev) =>
        prev && prev.id === product.id
          ? {
              ...prev,
              ratings: updated.ratings,
              ratingAverage: updated.ratingAverage,
              ratingCount: updated.ratingCount,
            }
          : prev
      );
      showToast('تم حفظ تقييمك بنجاح');
    } catch (err) {
      console.error('Failed to submit product rating:', err);
      showToast(mapFirestoreError(err, 'تعذر حفظ التقييم حالياً. حاول مرة أخرى.').message);
    } finally {
      setRatingBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Breadcrumb */}
      <nav aria-label="مسار التنقل" className="text-body-sm text-text-muted flex items-center gap-2">
        <Link to="/" className="hover:text-text">
          الرئيسية
        </Link>
        <span>/</span>
        {category && (
          <>
            <Link to={`/category/${category.id}`} className="hover:text-text">
              {category.name}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-text">{product.name}</span>
      </nav>

      {/* Main Product Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-start">
        <ImageGallery images={product.images} alt={product.name} />

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="text-headline-lg text-text">{product.name}</h1>
            <ProductRatingBadge average={ratingSummary.average} count={ratingSummary.count} />
            <div className="text-headline-md text-primary">{priceText}</div>
            {product.description && (
              <p className="text-body-md text-text-muted">{product.description}</p>
            )}
          </div>

          {sizes.length > 0 && (
            <SizePicker
              sizes={sizes}
              selectedSize={selectedSize}
              onSelect={handleSizeSelect}
              unavailableSizes={unavailableSizes}
            />
          )}

          {colors.length > 0 && (
            <ColorSwatch
              colors={colors}
              selectedColor={selectedColor}
              onSelect={handleColorSelect}
            />
          )}

          {/* Stock Alert */}
          <div className="text-label-sm">
            {!isOut ? (
              <span className="text-olive">الكمية المتاحة: {stock}</span>
            ) : (
              <span className="text-status-cancelled-text">الكمية دي خلصت</span>
            )}
          </div>

          {/* Quantity & Add to Cart */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-border rounded-md bg-surface h-11">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={isOut || quantity <= 1}
                aria-label="تقليل الكمية"
                className="w-10 h-full flex items-center justify-center text-text hover:bg-page disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center text-label-md">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, stock), q + 1))}
                disabled={isOut || quantity >= stock}
                aria-label="زيادة الكمية"
                className="w-10 h-full flex items-center justify-center text-text hover:bg-page disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <Button
              className="flex-1 min-w-44"
              disabled={isOut}
              onClick={() => {
                if (selectedVariant && selectedVariant.stock > 0) {
                  addToCart(product.id, selectedVariant.id, quantity);
                }
              }}
            >
              {isOut ? 'الكمية دي خلصت' : 'أضف للسلة'}
            </Button>
          </div>

          {product.description && (
            <Card>
              <h2 className="text-title-md text-text mb-2">تفاصيل المنتج</h2>
              <p className="text-body-md text-text-muted">{product.description}</p>
            </Card>
          )}

          <ProductRatingBox
            productId={product.id}
            average={ratingSummary.average}
            count={ratingSummary.count}
            userRating={userRating}
            isSignedIn={Boolean(firebaseUser)}
            submitting={ratingBusy}
            onRate={(stars) => void handleRateProduct(stars)}
          />
        </div>
      </div>

      {/* Similar Products */}
      {fallbackSimilar.length > 0 && (
        <section aria-label="منتجات مشابهة" className="flex flex-col gap-4 pt-4 border-t border-border">
          <h2 className="text-headline-md text-text">منتجات مشابهة</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {fallbackSimilar.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
