import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

export interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel = 'صورة المنتج',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || !src.trim() || hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full min-h-40 bg-surface-placeholder flex flex-col items-center justify-center gap-2 text-text-muted p-4 select-none"
      >
        <Package className="w-7 h-7 stroke-[1.5]" />
        <span className="text-body-sm text-center">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};
