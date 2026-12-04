import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  disabled,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-bold rounded-md transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-primary text-on-primary hover:bg-primary-hover border border-transparent',
    secondary: 'bg-surface text-text border border-border hover:bg-page',
    ghost: 'bg-transparent text-text-muted hover:text-text hover:bg-surface-placeholder border border-transparent',
    danger: 'bg-status-cancelled-bg text-status-cancelled-text border border-status-cancelled-text/20 hover:bg-status-cancelled-text hover:text-on-primary',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-11 px-3 text-body-sm',
    md: 'min-h-11 px-4 text-label-md',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
