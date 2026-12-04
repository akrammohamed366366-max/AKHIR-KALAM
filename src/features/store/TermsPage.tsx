import React from 'react';
import { STORE_NAME } from '../../config';
import { useStore } from '../../hooks/useStore';
import { Card } from '../../components/ui';

export const TermsPage: React.FC = () => {
  const { settings } = useStore();
  const displayName = settings.storeName || STORE_NAME;

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <h1 className="text-headline-lg text-text">الشروط والأحكام</h1>
      <Card className="flex flex-col gap-4 text-body-md text-text">
        <p>
          مرحبًا بك في {displayName}. استخدامك للمتجر وإتمام الطلبات يعني موافقتك على الشروط التالية:
        </p>
        <div className="flex flex-col gap-2">
          <h2 className="text-title-md">الطلبات والدفع</h2>
          <p className="text-text-muted">
            جميع الطلبات تُدفع كاش عند الاستلام فقط، وتخضع لتوافر الكميات في المخزون وقت التجهيز.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-title-md">الشحن والاستبدال</h2>
          <p className="text-text-muted">
            تُحدد رسوم التوصيل حسب المحافظة عند إتمام الطلب. يمكن إلغاء الطلب قبل خروجه للشحن من خلال صفحة تتبع الطلب.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-title-md">ميزات خرائط جوجل</h2>
          <p className="text-text-muted">
            يعتمد المتجر في تحديد عناوين التوصيل وخريطة الفروع ومقترحات الأماكن على خدمات خرائط جوجل (Google Maps Platform)، ويخضع استخدام هذه الميزات إلى{' '}
            <a
              href="https://maps.google.com/help/terms_maps/"
              target="_blank"
              rel="noreferrer"
              className="text-primary underline"
            >
              شروط خدمة خرائط جوجل الإضافية للمستخدم النهائي
            </a>
            .
          </p>
        </div>
      </Card>
    </div>
  );
};
