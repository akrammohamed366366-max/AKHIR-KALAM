import React from 'react';

export interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = 'h-6 w-full' }) => {
  return (
    <div
      aria-hidden="true"
      className={`bg-surface-placeholder rounded-md animate-pulse ${className}`}
    />
  );
};
