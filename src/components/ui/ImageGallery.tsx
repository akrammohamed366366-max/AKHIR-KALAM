import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ImageWithFallback } from './ImageWithFallback';
import { resolveAssetUrl } from '../../lib/assetUrl';

export interface ImageGalleryProps {
  images: string[];
  alt: string;
}

const ZOOM_STEPS = [1, 1.75, 2.5] as const;

export const ImageGallery: React.FC<ImageGalleryProps> = ({ images, alt }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxImgError, setLightboxImgError] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const validImages = images.filter((u) => u.trim().length > 0);
  const hasRealImages = validImages.length > 0;
  const safeImages = hasRealImages ? validImages.slice(0, 8) : [''];
  const currentSrc = safeImages[activeIdx] ?? safeImages[0];
  const zoomLevel = ZOOM_STEPS[zoomIdx] ?? 1;

  useEffect(() => {
    setActiveIdx(0);
    setLightboxOpen(false);
  }, [images]);

  useEffect(() => {
    setZoomIdx(0);
    setPan({ x: 0, y: 0 });
    setLightboxImgError(false);
  }, [activeIdx, lightboxOpen]);

  const goNext = useCallback(() => {
    setActiveIdx((prev) => (prev + 1) % safeImages.length);
  }, [safeImages.length]);

  const goPrev = useCallback(() => {
    setActiveIdx((prev) => (prev - 1 + safeImages.length) % safeImages.length);
  }, [safeImages.length]);

  const zoomIn = useCallback(() => {
    setZoomIdx((prev) => Math.min(ZOOM_STEPS.length - 1, prev + 1));
  }, []);

  const zoomOut = useCallback(() => {
    setZoomIdx((prev) => {
      const next = Math.max(0, prev - 1);
      if (next === 0) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const resetZoom = useCallback(() => {
    setZoomIdx(0);
    setPan({ x: 0, y: 0 });
  }, []);

  const openLightbox = () => {
    if (!hasRealImages) return;
    setLightboxOpen(true);
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowLeft' && safeImages.length > 1) {
        goNext();
      } else if (e.key === 'ArrowRight' && safeImages.length > 1) {
        goPrev();
      } else if (e.key === '+' || e.key === '=') {
        zoomIn();
      } else if (e.key === '-') {
        zoomOut();
      } else if (e.key === '0') {
        resetZoom();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen, safeImages.length, goNext, goPrev, zoomIn, zoomOut, resetZoom]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || safeImages.length <= 1 || zoomLevel > 1) return;
    const diff = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(diff) < 35) return;
    if (diff > 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  const wasDraggedRef = useRef(false);

  const handleLightboxPointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    wasDraggedRef.current = false;
    if (zoomLevel <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
  };

  const handleLightboxPointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    const start = dragStartRef.current;
    if (!start || zoomLevel <= 1) return;
    const dx = e.clientX - start.clientX;
    const dy = e.clientY - start.clientY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      start.moved = true;
      wasDraggedRef.current = true;
    }
    setPan({
      x: start.originX + dx,
      y: start.originY + dy,
    });
  };

  const handleLightboxPointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    dragStartRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleLightboxImageClick = () => {
    if (wasDraggedRef.current) {
      wasDraggedRef.current = false;
      return;
    }
    if (zoomIdx === 0) {
      setZoomIdx(1);
    } else {
      resetZoom();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        onClick={openLightbox}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative w-full bg-surface-placeholder border border-border rounded-md overflow-hidden select-none flex items-center justify-center min-h-[280px] group ${
          hasRealImages ? 'cursor-zoom-in' : ''
        }`}
      >
        <ImageWithFallback
          src={currentSrc}
          alt={alt}
          className="w-full max-h-[560px] object-contain mx-auto block"
        />

        {hasRealImages && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openLightbox();
            }}
            aria-label="تكبير الصورة وعرض التفاصيل"
            className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface/90 border border-border text-label-sm text-text hover:bg-surface transition-colors duration-150 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4 text-primary" />
            <span>تكبير</span>
          </button>
        )}

        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="الصورة السابقة"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md bg-surface/90 border border-border flex items-center justify-center text-text hover:bg-surface transition-colors duration-150 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIdx(idx);
                  }}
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

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && hasRealImages && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`معرض صور ${alt}`}
          dir="rtl"
          className="fixed inset-0 z-50 bg-dark/95 text-on-dark flex flex-col select-none"
          onClick={() => setLightboxOpen(false)}
        >
          {/* Top Bar */}
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 border-b border-on-dark/15 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-title-md text-on-dark truncate">{alt}</span>
              {safeImages.length > 1 && (
                <span className="text-body-sm text-on-dark-muted shrink-0" dir="ltr">
                  {activeIdx + 1} / {safeImages.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={zoomOut}
                disabled={zoomIdx === 0}
                aria-label="تصغير الصورة"
                title="تصغير"
                className="w-9 h-9 rounded-md border border-on-dark/20 flex items-center justify-center text-on-dark hover:bg-on-dark/10 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="min-w-12 text-center text-body-sm font-bold" dir="ltr">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                type="button"
                onClick={zoomIn}
                disabled={zoomIdx === ZOOM_STEPS.length - 1}
                aria-label="تكبير الصورة"
                title="تكبير"
                className="w-9 h-9 rounded-md border border-on-dark/20 flex items-center justify-center text-on-dark hover:bg-on-dark/10 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {zoomIdx > 0 && (
                <button
                  type="button"
                  onClick={resetZoom}
                  aria-label="إعادة ضبط الحجم"
                  title="إعادة ضبط"
                  className="w-9 h-9 rounded-md border border-on-dark/20 flex items-center justify-center text-on-dark hover:bg-on-dark/10 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="إغلاق المعرض"
                title="إغلاق"
                className="w-9 h-9 rounded-md border border-on-dark/20 flex items-center justify-center text-on-dark hover:bg-on-dark/10 mr-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Image Stage */}
          <div
            className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden p-4 md:p-8"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {lightboxImgError ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="px-6 py-4 rounded-md bg-surface text-text text-body-md"
              >
                تعذر عرض هذه الصورة بالحجم الكامل.
              </div>
            ) : (
              <img
                src={resolveAssetUrl(currentSrc)}
                alt={`${alt} — عرض مكبر`}
                draggable={false}
                onError={() => setLightboxImgError(true)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleLightboxImageClick();
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handleLightboxPointerDown(e);
                }}
                onPointerMove={handleLightboxPointerMove}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  handleLightboxPointerUp(e);
                }}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomLevel})`,
                }}
                className={`max-w-full max-h-full object-contain rounded-sm transition-transform ${
                  isDragging ? 'duration-0 cursor-grabbing' : 'duration-200'
                } ${zoomLevel > 1 ? 'cursor-grab' : 'cursor-zoom-in'}`}
              />
            )}

            {safeImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  aria-label="الصورة السابقة"
                  className="absolute right-3 md:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-md bg-dark/80 border border-on-dark/25 flex items-center justify-center text-on-dark hover:bg-on-dark/15 transition-colors duration-150 cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  aria-label="الصورة التالية"
                  className="absolute left-3 md:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-md bg-dark/80 border border-on-dark/25 flex items-center justify-center text-on-dark hover:bg-on-dark/15 transition-colors duration-150 cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Helper / Thumbnails */}
          <div
            className="px-4 py-3 border-t border-on-dark/15 flex flex-col items-center gap-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {safeImages.length > 1 && (
              <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-0.5">
                {safeImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    aria-label={`عرض صورة ${idx + 1}`}
                    className={`w-14 h-14 rounded-sm overflow-hidden border-2 shrink-0 transition-colors duration-150 cursor-pointer ${
                      idx === activeIdx
                        ? 'border-primary'
                        : 'border-on-dark/20 opacity-65 hover:opacity-100'
                    }`}
                  >
                    <ImageWithFallback src={img} alt={`${alt} — صورة مصغرة ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}
            <p className="text-body-sm text-on-dark-muted text-center">
              {zoomLevel > 1
                ? 'اسحب الصورة لتحريكها ومشاهدة التفاصيل، أو اضغط لإعادة الضبط'
                : 'اضغط على الصورة أو زر التكبير لمشاهدة تفاصيل المشغولات اليدوية عن قرب'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
