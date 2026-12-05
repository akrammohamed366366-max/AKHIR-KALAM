import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { ErrorBoundary } from './components/ui';
import { isFirebaseConfigured } from './firebase/config';
import { AuthProvider } from './hooks/useAuth';
import { PermissionsProvider } from './hooks/usePermissions';
import { StoreProvider } from './hooks/useStore';
import { AppRouter } from './app/Router';
import { STORE_NAME } from './config';

function MissingFirebaseScreen() {
  return (
    <div
      dir="rtl"
      className="min-h-screen bg-page text-text flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md bg-surface border border-border rounded-md p-6 flex flex-col gap-3 text-center">
        <div className="text-label-sm text-text-muted">{STORE_NAME}</div>
        <h1 className="text-headline-lg text-text">إعدادات Firebase ناقصة</h1>
        <p className="text-body-md text-text-muted">
          أضف بيانات مشروع Firebase في ملف الإعدادات أو متغيرات البيئة لتشغيل المتجر.
        </p>
      </div>
    </div>
  );
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ?? '';
const MAPS_QUOTA_DOCS_URL =
  'https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors';

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  if (!isFirebaseConfigured) {
    return <MissingFirebaseScreen />;
  }

  const appTree = (
    <>
      {mapsQuotaExceeded && !quotaBannerDismissed && (
        <div
          dir="rtl"
          role="alert"
          className="sticky top-0 z-50 bg-status-confirmed-bg border-b border-gold/40 px-4 py-2.5 text-body-sm text-status-confirmed-text flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">تم تجاوز حصة خرائط جوجل التجريبية مؤقتًا.</span>
            <a
              href={MAPS_QUOTA_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="underline font-bold hover:opacity-80"
            >
              تفاصيل الحصة وكيفية الترقية
            </a>
          </div>
          <button
            type="button"
            onClick={() => setQuotaBannerDismissed(true)}
            className="px-2.5 py-1 rounded-sm border border-status-confirmed-text/30 text-label-sm hover:bg-surface/40 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}
      <AuthProvider>
        <PermissionsProvider>
          <StoreProvider>
            <AppRouter />
          </StoreProvider>
        </PermissionsProvider>
      </AuthProvider>
    </>
  );

  return (
    <ErrorBoundary>
      {MAPS_API_KEY ? (
        <APIProvider
          apiKey={MAPS_API_KEY}
          language="ar"
          region="EG"
          libraries={['places', 'marker']}
        >
          {appTree}
        </APIProvider>
      ) : (
        appTree
      )}
    </ErrorBoundary>
  );
}
