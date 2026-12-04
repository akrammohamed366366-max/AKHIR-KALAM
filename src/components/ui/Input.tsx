import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helper,
  id,
  className = '',
  ...props
}) => {
  const inputId = id ?? (label ? `input-${label}` : undefined);

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={inputId} className="text-label-sm text-text">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full h-11 px-3 bg-surface text-text text-body-md border rounded-md transition-colors duration-150 placeholder:text-text-muted/70 focus:outline-none focus:border-primary ${
          error ? 'border-status-cancelled-text' : 'border-border'
        } ${className}`}
        {...props}
      />
      {error ? (
        <span className="text-body-sm text-status-cancelled-text">{error}</span>
      ) : helper ? (
        <span className="text-body-sm text-text-muted">{helper}</span>
      ) : null}
    </div>
  );
};
