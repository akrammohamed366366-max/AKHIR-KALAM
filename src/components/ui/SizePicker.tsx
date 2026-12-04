import React from 'react';

export interface SizePickerProps {
  sizes: string[];
  selectedSize: string;
  onSelect: (size: string) => void;
  unavailableSizes?: string[];
}

export const SizePicker: React.FC<SizePickerProps> = ({
  sizes,
  selectedSize,
  onSelect,
  unavailableSizes = [],
}) => {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-label-md text-text">
        المقاس: <span className="text-text-muted font-normal">{selectedSize}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {sizes.map((size) => {
          const isSelected = size === selectedSize;
          const isOut = unavailableSizes.includes(size);
          return (
            <button
              key={size}
              type="button"
              onClick={() => onSelect(size)}
              aria-pressed={isSelected}
              className={`min-w-16 h-10 px-3 rounded-md border text-label-sm transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                isSelected
                  ? 'bg-dark text-on-dark border-dark'
                  : isOut
                  ? 'bg-page text-text-muted border-border line-through'
                  : 'bg-surface text-text border-border hover:border-dark'
              }`}
            >
              {size}
            </button>
          );
        })}
      </div>
    </div>
  );
};
