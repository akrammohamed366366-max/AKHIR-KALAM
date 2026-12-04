import React from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/ui';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="py-12">
      <EmptyState
        title="الصفحة غير موجودة"
        description="الرابط الذي طلبته غير متاح حاليًا."
        actionLabel="العودة للرئيسية"
        onAction={() => navigate('/')}
      />
    </div>
  );
};
