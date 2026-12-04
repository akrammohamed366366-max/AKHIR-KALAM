import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';

export interface ImageGalleryProps {
  images: string[];
  alt: string;
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({ images, alt }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const validImages = images.filter((u) => u.trim().length > 0);
  const safeImages = validImages.length > 0 ? validImages.slice(0, 8) : [''];
  const currentSrc = safeImages[activeIdx] ?? safeImages[0];

  useEffect(() => {
    setActiveIdx(0);
  }, [images]);

  const goNext = () => {
    setActiveIdx((prev) => (prev + 1) % safeImages.length);
  };

  const goPrev = () => {
    setActiveIdx((prev) => (prev - 1 + safeImages.length) % safeImages.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || safeImages.length <= 1) return;
    const diff = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(diff) < 35) return;
    if (diff > 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative w-full bg-surface-placeholder border border-border rounded-md overflow-hidden select-none flex items-center justify-center min-h-[280px]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <ImageWithFallback
          src={currentSrc}
          alt={alt}
          className="w-full max-h-[560px] object-contain mx-auto block"
        />
        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="الصورة السابقة"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md bg-surface/90 border border-border flex items-center justify-center text-text hover:bg-surface transition-colors duration-150 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="الصورة التالية"
              className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md bg-surface/90 border border-border flex items-center justify-center text-text hover:bg-surface transition-colors duration-150 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-1.5">
              {safeImages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`صورة ${idx + 1}`}
                  className={`h-2 rounded-sm transition-colors duration-150 cursor-pointer ${
                    idx === activeIdx ? 'w-5 bg-primary' : 'w-2 bg-surface/80'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {safeImages.length > 1 && (
        <div className="grid grid-cols-4 gap-2">
          {safeImages.map((img, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`عرض صورة ${idx + 1}`}
              className={`aspect-square rounded-md overflow-hidden border transition-colors duration-150 cursor-pointer ${
                idx === activeIdx ? 'border-primary' : 'border-border hover:border-text-muted'
              }`}
            >
              <ImageWithFallback src={img} alt={`${alt} — صورة ${idx + 1}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
