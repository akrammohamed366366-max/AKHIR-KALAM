import React from 'react';
import { ProductColorOption, SwatchToken } from '../../types';

const SWATCH_CLASS: Record<SwatchToken, string> = {
  terracotta: 'bg-swatch-terracotta',
  olive: 'bg-swatch-olive',
  brown: 'bg-swatch-brown',
  beige: 'bg-swatch-beige',
  navy: 'bg-swatch-navy',
  cream: 'bg-swatch-cream',
};

export interface ColorSwatchProps {
  colors: ProductColorOption[];
  selectedColor: string;
  onSelect: (colorName: string) => void;
}

export const ColorSwatch: React.FC<ColorSwatchProps> = ({
  colors,
  selectedColor,
  onSelect,
}) => {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-label-md text-text">
        اللون: <span className="text-text-muted font-normal">{selectedColor}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {colors.map((c) => {
          const isSelected = c.name === selectedColor;
          return (
            <button
              key={c.name}
              type="button"
              onClick={() => onSelect(c.name)}
              aria-label={c.name}
              aria-pressed={isSelected}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                isSelected ? 'border-dark bg-surface' : 'border-border bg-surface hover:border-text-muted'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-md border border-border shrink-0 ${SWATCH_CLASS[c.token]}`}
              />
              <span className="text-body-sm text-text">{c.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
