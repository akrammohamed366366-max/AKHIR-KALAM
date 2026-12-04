import React from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { useStore } from '../../hooks/useStore';

export const Toast: React.FC = () => {
  const { toast, hideToast } = useStore();
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 inset-x-4 md:inset-x-auto md:left-6 z-50 md:min-w-72 md:max-w-sm bg-dark text-on-dark border border-border/20 rounded-md px-4 py-3 flex items-center justify-between gap-3 transition-opacity duration-150"
    >
      <span className="text-body-md">{toast.message}</span>
      <div className="flex items-center gap-2 shrink-0">
        {toast.actionLabel && toast.actionPath && (
          <Link
            to={toast.actionPath}
            onClick={hideToast}
            className="text-label-sm text-gold hover:underline whitespace-nowrap"
          >
            {toast.actionLabel}
          </Link>
        )}
        <button
          type="button"
          onClick={hideToast}
          aria-label="إغلاق الإشعار"
          className="p-1 text-on-dark-muted hover:text-on-dark cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
