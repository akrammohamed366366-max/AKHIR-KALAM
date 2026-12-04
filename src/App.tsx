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

export default function App() {
  if (!isFirebaseConfigured) {
    return <MissingFirebaseScreen />;
  }

  return (
    <ErrorBoundary>
      <AuthProvider>
        <PermissionsProvider>
          <StoreProvider>
            <AppRouter />
          </StoreProvider>
        </PermissionsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
