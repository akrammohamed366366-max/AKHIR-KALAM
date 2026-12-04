import React, { useRef } from 'react';
import { formatPrice } from '../lib/format';

export interface PriceRangeSliderProps {
  min: number;
  max: number;
  step?: number;
  value: [number, number];
  onChange: (next: [number, number]) => void;
}

export const PriceRangeSlider: React.FC<PriceRangeSliderProps> = ({
  min,
  max,
  step = 10,
  value,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const safeMax = Math.max(min + step, max);
  const clampedMin = Math.min(Math.max(value[0], min), safeMax - step);
  const clampedMax = Math.max(Math.min(value[1], safeMax), clampedMin + step);

  const span = safeMax - min;
  const startPct = Math.max(0, Math.min(100, ((clampedMin - min) / span) * 100));
  const endPct = Math.max(startPct, Math.min(100, ((clampedMax - min) / span) * 100));

  const snapToStep = (raw: number) => {
    const stepped = Math.round((raw - min) / step) * step + min;
    return Math.min(safeMax, Math.max(min, stepped));
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const clickedValue = snapToStep(min + ratio * span);
    const distToMin = Math.abs(clickedValue - clampedMin);
    const distToMax = Math.abs(clickedValue - clampedMax);
    if (distToMin <= distToMax) {
      onChange([Math.min(clickedValue, clampedMax - step), clampedMax]);
    } else {
      onChange([clampedMin, Math.max(clickedValue, clampedMin + step)]);
    }
  };

  const minThumbOnTop = clampedMin > safeMax - step * 3;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span className="text-text-muted">
          من{' '}
          <strong className="text-text font-bold tabular-nums">
            {formatPrice(clampedMin)}
          </strong>
        </span>
        <span className="text-text-muted">
          إلى{' '}
          <strong className="text-text font-bold tabular-nums">
            {formatPrice(clampedMax)}
          </strong>
        </span>
      </div>

      <div
        ref={trackRef}
        dir="ltr"
        onPointerDown={handleTrackPointerDown}
        className="relative h-10 flex items-center select-none touch-none cursor-pointer"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 10"
          preserveAspectRatio="none"
          className="w-full h-2 rounded-full overflow-hidden pointer-events-none"
        >
          <rect x={0} y={0} width={1000} height={10} className="fill-border" />
          <rect
            x={startPct * 10}
            y={0}
            width={Math.max(0, endPct - startPct) * 10}
            height={10}
            className="fill-primary"
          />
        </svg>

        <input
          type="range"
          min={min}
          max={safeMax}
          step={step}
          value={clampedMin}
          aria-label="الحد الأدنى للسعر"
          onChange={(e) => {
            const nextMin = Math.min(Number(e.target.value), clampedMax - step);
            onChange([nextMin, clampedMax]);
          }}
          className={`appearance-none bg-transparent pointer-events-none absolute inset-0 w-full h-full m-0 focus:outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-surface [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:cursor-grab ${
            minThumbOnTop ? 'z-30' : 'z-10'
          }`}
        />

        <input
          type="range"
          min={min}
          max={safeMax}
          step={step}
          value={clampedMax}
          aria-label="الحد الأقصى للسعر"
          onChange={(e) => {
            const nextMax = Math.max(Number(e.target.value), clampedMin + step);
            onChange([clampedMin, nextMax]);
          }}
          className="appearance-none bg-transparent pointer-events-none absolute inset-0 w-full h-full m-0 z-20 focus:outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-surface [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:cursor-grab"
        />
      </div>
    </div>
  );
};
