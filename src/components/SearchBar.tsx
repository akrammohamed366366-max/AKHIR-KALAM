import React, { useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  expandOnFocus?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SearchBarProps['size']>, string> = {
  sm: 'h-9 text-body-sm',
  md: 'h-10 text-body-md',
  lg: 'h-11 text-body-md',
};

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  onSubmit,
  placeholder = 'ابحث عن منتج...',
  ariaLabel = 'ابحث عن منتج',
  id,
  expandOnFocus = false,
  size = 'lg',
  className = '',
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const isExpanded = isFocused || value.length > 0;

  const handleIconClick = () => {
    if (value.trim() && onSubmit) {
      onSubmit();
      return;
    }
    inputRef.current?.focus();
  };

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (value) {
        e.preventDefault();
        onChange('');
      } else {
        inputRef.current?.blur();
      }
    }
  };

  return (
    <div
      className={`w-full ${
        expandOnFocus
          ? `transition-[max-width] duration-300 ease-out ${
              isExpanded ? 'max-w-[480px]' : 'max-w-[220px]'
            }`
          : ''
      } ${className}`}
    >
      <div
        className={`relative flex items-center w-full rounded-md border transition-all duration-200 ${
          isFocused
            ? 'bg-surface border-primary ring-2 ring-primary/15'
            : 'bg-page border-border hover:border-text-muted/60'
        }`}
      >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleIconClick}
          aria-label="بحث"
          className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-sm transition-colors duration-150 cursor-pointer ${
            isExpanded ? 'text-primary' : 'text-text-muted hover:text-text'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={value}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={`w-full pr-10 pl-9 bg-transparent text-text placeholder:text-text-muted focus:outline-none focus-visible:outline-none ${SIZE_CLASSES[size]}`}
        />

        {value.length > 0 && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            aria-label="مسح البحث"
            title="مسح البحث"
            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-sm text-text-muted hover:text-text hover:bg-page transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
