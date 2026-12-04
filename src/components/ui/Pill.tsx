import React from 'react';

export interface PillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export const Pill: React.FC<PillProps> = ({
  active = false,
  className = '',
  type = 'button',
  children,
  ...props
}) => {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center whitespace-nowrap min-h-11 px-3.5 py-2 text-body-sm font-bold rounded-md border transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40 ${
        active
          ? 'bg-dark text-on-dark border-dark'
          : 'bg-surface text-text border-border hover:border-text-muted'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
