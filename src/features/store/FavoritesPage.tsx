import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Trash2 } from 'lucide-react';
import { useStore } from '../../hooks/useStore';
import { FirestoreProductDoc } from '../../types';
import { ProductCard } from '../../components/ProductCard';
import { Button, EmptyState, Skeleton } from '../../components/ui';

export const FavoritesPage: React.FC = () => {
  const navigate = useNavigate();
  const { products, favoriteIds, catalogLoading, clearFavorites } = useStore();

  const favoriteProducts = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const resolved: FirestoreProductDoc[] = [];
    for (const id of favoriteIds) {
      const prod = byId.get(id);
      if (prod && prod.active) {
        resolved.push(prod);
      }
    }
    return resolved;
  }, [products, favoriteIds]);

  if (catalogLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-md bg-surface border border-border flex items-center justify-center">
            <Heart className="w-5 h-5 text-primary fill-primary" />
          </div>
          <div>
            <h1 className="text-headline-lg text-text">قائمة المفضلة</h1>
            <p className="text-body-sm text-text-muted">
              عدد المنتجات المحفوظة: {favoriteProducts.length}
            </p>
          </div>
        </div>

        {favoriteProducts.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={clearFavorites}
            aria-label="مسح قائمة المفضلة"
          >
            <Trash2 className="w-4 h-4" />
            <span>مسح القائمة</span>
          </Button>
        )}
      </div>

      {favoriteProducts.length === 0 ? (
        <EmptyState
          title="قائمة المفضلة فارغة"
          description="احفظ المنتجات التي تعجبك بالضغط على علامة القلب للرجوع إليها بسهولة في أي وقت."
          actionLabel="تصفح المنتجات"
          onAction={() => navigate('/shop')}
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {favoriteProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
};
