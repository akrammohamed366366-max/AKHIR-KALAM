import React from 'react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  error?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  options,
  error,
  id,
  className = '',
  ...props
}) => {
  const selectId = id ?? (label ? `select-${label}` : undefined);

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={selectId} className="text-label-sm text-text">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full h-11 px-3 bg-surface text-text text-body-md border rounded-md transition-colors duration-150 focus:outline-none focus:border-primary cursor-pointer ${
          error ? 'border-status-cancelled-text' : 'border-border'
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <span className="text-body-sm text-status-cancelled-text">{error}</span>}
    </div>
  );
};
