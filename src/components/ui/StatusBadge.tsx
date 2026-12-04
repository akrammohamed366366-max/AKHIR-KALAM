import React from 'react';
import { OrderStatus } from '../../types';

const STATUS_META: Record<OrderStatus, { label: string; className: string }> = {
  new: {
    label: 'جديد',
    className: 'bg-status-new-bg text-status-new-text',
  },
  confirmed: {
    label: 'تم التأكيد',
    className: 'bg-status-confirmed-bg text-status-confirmed-text',
  },
  packed: {
    label: 'تم التجهيز',
    className: 'bg-status-packed-bg text-status-packed-text',
  },
  shipped: {
    label: 'تم الشحن',
    className: 'bg-status-shipped-bg text-status-shipped-text',
  },
  delivered: {
    label: 'تم التسليم',
    className: 'bg-status-delivered-bg text-status-delivered-text',
  },
  cancelled: {
    label: 'ملغي',
    className: 'bg-status-cancelled-bg text-status-cancelled-text',
  },
};

export interface StatusBadgeProps {
  status: OrderStatus;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-sm text-label-sm whitespace-nowrap ${meta.className} ${className}`}
    >
      {meta.label}
    </span>
  );
};

export function getStatusLabel(status: OrderStatus): string {
  return STATUS_META[status].label;
}
