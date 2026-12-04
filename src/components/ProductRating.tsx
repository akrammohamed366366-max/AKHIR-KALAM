import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Star } from 'lucide-react';
import { formatRatingCountArabic } from '../lib/ratings';
import { Card } from './ui';

export interface ProductRatingBadgeProps {
  average: number;
  count: number;
  compact?: boolean;
}

export const ProductRatingBadge: React.FC<ProductRatingBadgeProps> = ({
  average,
  count,
  compact = false,
}) => {
  if (compact && count <= 0) {
    return null;
  }

  const roundedStars = Math.round(average);

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-1 text-body-sm text-text-muted"
        aria-label={`التقييم ${average} من 5`}
      >
        <Star className="w-3.5 h-3.5 text-gold fill-gold shrink-0" />
        <span className="font-bold text-text">{average.toFixed(1)}</span>
        <span>({count})</span>
      </div>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2 text-body-sm">
      <div className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = count > 0 && star <= roundedStars;
          return (
            <Star
              key={star}
              className={`w-4 h-4 ${
                filled ? 'text-gold fill-gold' : 'text-border'
              }`}
            />
          );
        })}
      </div>
      {count > 0 ? (
        <span className="text-text font-bold">
          {average.toFixed(1)}{' '}
          <span className="font-normal text-text-muted">
            ({formatRatingCountArabic(count)})
          </span>
        </span>
      ) : (
        <span className="text-text-muted">لا توجد تقييمات بعد</span>
      )}
    </div>
  );
};

export interface ProductRatingBoxProps {
  productId: string;
  average: number;
  count: number;
  userRating?: number;
  isSignedIn: boolean;
  submitting: boolean;
  onRate: (stars: number) => void;
}

export const ProductRatingBox: React.FC<ProductRatingBoxProps> = ({
  productId,
  average,
  count,
  userRating,
  isSignedIn,
  submitting,
  onRate,
}) => {
  const [hoverStar, setHoverStar] = useState<number | null>(null);
  const displayStars = hoverStar ?? userRating ?? 0;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-md text-text">تقييم العملاء</h2>
        <div className="inline-flex items-center gap-1.5 text-body-sm">
          {count > 0 ? (
            <>
              <Star className="w-4 h-4 text-gold fill-gold" />
              <span className="font-bold text-text">{average.toFixed(1)} من 5</span>
              <span className="text-text-muted">({formatRatingCountArabic(count)})</span>
            </>
          ) : (
            <span className="text-text-muted">كن أول من يقيّم هذا المنتج</span>
          )}
        </div>
      </div>

      <div className="border-t border-border pt-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center gap-1"
            role="group"
            aria-label="اختر تقييم المنتج من 1 إلى 5 نجوم"
            onMouseLeave={() => setHoverStar(null)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= displayStars;
              return (
                <button
                  key={star}
                  type="button"
                  disabled={submitting}
                  onMouseEnter={() => setHoverStar(star)}
                  onFocus={() => setHoverStar(star)}
                  onBlur={() => setHoverStar(null)}
                  onClick={() => onRate(star)}
                  aria-label={`تقييم ${star} من 5`}
                  aria-pressed={userRating === star}
                  className="p-1.5 rounded-sm hover:bg-page transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 transition-colors duration-150 ${
                      active
                        ? 'text-gold fill-gold'
                        : 'text-text-muted/50 hover:text-gold'
                    }`}
                  />
                </button>
              );
            })}

            {submitting && (
              <Loader2 className="w-4 h-4 text-primary animate-spin mr-1" />
            )}
          </div>

          {!isSignedIn && (
            <Link
              to={`/login?redirect=${encodeURIComponent(`/product/${productId}`)}`}
              className="text-body-sm font-bold text-primary hover:underline"
            >
              تسجيل الدخول للتقييم
            </Link>
          )}
        </div>

        <p className="text-body-sm text-text-muted">
          {!isSignedIn
            ? 'سجّل دخولك أولاً لتتمكن من إضافة تقييمك لهذا المنتج.'
            : userRating
            ? `تقييمك الحالي: ${userRating} من 5 — يمكنك الضغط على النجوم لتعديله في أي وقت.`
            : 'اضغط على النجوم لتقييم المنتج من 1 إلى 5.'}
        </p>
      </div>
    </Card>
  );
};
