import React from 'react';
import { Link } from 'react-router-dom';
import { FirestoreProductDoc } from '../types';
import { formatPriceRange } from '../lib/format';
import { getProductRatingSummary } from '../lib/ratings';
import { useStore } from '../hooks/useStore';
import { ProductRatingBadge } from './ProductRating';
import { Button, ImageWithFallback } from './ui';

export interface ProductCardProps {
  product: FirestoreProductDoc;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { addToCart } = useStore();
  const prices = product.variants.map((v) => v.price);
  const priceText = formatPriceRange(prices);
  const isSingleVariant = product.variants.length === 1;
  const singleVariant = isSingleVariant ? product.variants[0] : null;
  const isOutOfStock = product.variants.every((v) => v.stock <= 0);
  const ratingSummary = getProductRatingSummary(product);

  return (
    <article className="bg-surface border border-border rounded-md overflow-hidden flex flex-col">
      <Link
        to={`/product/${product.id}`}
        className="relative block aspect-[4/5] w-full bg-surface-placeholder overflow-hidden"
      >
        <ImageWithFallback src={product.images[0]} alt={product.name} />
        {product.featured && (
          <span className="absolute top-2 right-2 bg-gold text-on-gold text-label-sm px-2 py-0.5 rounded-sm">
            مميز
          </span>
        )}
      </Link>

      <div className="p-3 flex-1 flex flex-col justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            to={`/product/${product.id}`}
            className="text-body-md font-bold text-text hover:text-primary transition-colors duration-150 line-clamp-1"
          >
            {product.name}
          </Link>
          <div className="flex items-center justify-between gap-2">
            <div className="text-label-md text-primary">{priceText}</div>
            <ProductRatingBadge
              average={ratingSummary.average}
              count={ratingSummary.count}
              compact
            />
          </div>
        </div>

        {isSingleVariant && singleVariant ? (
          <Button
            size="sm"
            fullWidth
            disabled={singleVariant.stock <= 0}
            onClick={() => addToCart(product.id, singleVariant.id, 1)}
          >
            {singleVariant.stock <= 0 ? 'الكمية دي خلصت' : 'أضف للسلة'}
          </Button>
        ) : (
          <Link
            to={`/product/${product.id}`}
            className="inline-flex items-center justify-center w-full min-h-11 px-3 text-body-sm font-bold rounded-md border border-border bg-surface text-text hover:bg-page transition-colors duration-150"
          >
            {isOutOfStock ? 'الكمية دي خلصت' : 'عرض المنتج'}
          </Link>
        )}
      </div>
    </article>
  );
};
