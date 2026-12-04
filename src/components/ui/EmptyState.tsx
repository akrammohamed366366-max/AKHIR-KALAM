import React from 'react';
import { Package } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}) => {
  return (
    <div className="bg-surface border border-border rounded-md p-8 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-md bg-page border border-border flex items-center justify-center text-text-muted">
        {icon ?? <Package className="w-6 h-6" />}
      </div>
      <h3 className="text-title-md text-text">{title}</h3>
      {description && <p className="text-body-md text-text-muted max-w-md">{description}</p>}
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
