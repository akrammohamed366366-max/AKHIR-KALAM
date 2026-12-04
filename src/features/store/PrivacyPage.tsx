import React from 'react';
import { STORE_NAME } from '../../config';
import { useStore } from '../../hooks/useStore';
import { Card } from '../../components/ui';

export const PrivacyPage: React.FC = () => {
  const { settings } = useStore();
  const displayName = settings.storeName || STORE_NAME;

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <h1 className="text-headline-lg text-text">سياسة الخصوصية</h1>
      <Card className="flex flex-col gap-4 text-body-md text-text">
        <p>
          يلتزم {displayName} بحماية بيانات العملاء واستخدامها لتجهيز وتوصيل الطلبات فقط.
        </p>
        <div className="flex flex-col gap-2">
          <h2 className="text-title-md">البيانات التي نجمعها</h2>
          <p className="text-text-muted">
            نستخدم الاسم ورقم الموبايل والعنوان للتواصل بخصوص حالة الطلب وتنسيق التسليم مع شركة الشحن.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-title-md">حفظ العناوين</h2>
          <p className="text-text-muted">
            يمكنك تعديل أو حذف بياناتك وعناوينك المحفوظة في أي وقت من صفحة حسابك.
          </p>
        </div>
      </Card>
    </div>
  );
};
