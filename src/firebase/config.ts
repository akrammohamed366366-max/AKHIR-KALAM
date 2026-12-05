import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { Auth, getAuth } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { firebaseConfig as fallbackConfig } from '../lib/firebaseConfig';

function pickConfigValue(envVal: string | undefined, fallbackVal: string): string {
  const trimmedEnv = envVal?.trim();
  if (trimmedEnv) return trimmedEnv;
  return fallbackVal?.trim() ?? '';
}

function isConfiguredValue(val: string): boolean {
  return Boolean(
    val &&
      !val.startsWith('PASTE_') &&
      !val.startsWith('YOUR_') &&
      !val.startsWith('[')
  );
}

const resolvedConfig = {
  apiKey: pickConfigValue(import.meta.env.VITE_FIREBASE_API_KEY, fallbackConfig.apiKey),
  authDomain: pickConfigValue(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    fallbackConfig.authDomain
  ),
  projectId: pickConfigValue(import.meta.env.VITE_FIREBASE_PROJECT_ID, fallbackConfig.projectId),
  storageBucket: pickConfigValue(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    fallbackConfig.storageBucket
  ),
  messagingSenderId: pickConfigValue(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    fallbackConfig.messagingSenderId
  ),
  appId: pickConfigValue(import.meta.env.VITE_FIREBASE_APP_ID, fallbackConfig.appId),
};

export const isFirebaseConfigured =
  isConfiguredValue(resolvedConfig.apiKey) && isConfiguredValue(resolvedConfig.projectId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function createFirestoreInstance(firebaseApp: FirebaseApp): Firestore {
  const rawDatabaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID?.trim();
  const databaseId =
    rawDatabaseId && isConfiguredValue(rawDatabaseId) ? rawDatabaseId : undefined;
  const transportAndSerialization = {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  };

  try {
    return databaseId
      ? initializeFirestore(
          firebaseApp,
          {
            ...transportAndSerialization,
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          },
          databaseId
        )
      : initializeFirestore(firebaseApp, {
          ...transportAndSerialization,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        });
  } catch {
    try {
      return databaseId
        ? initializeFirestore(
            firebaseApp,
            {
              ...transportAndSerialization,
              localCache: memoryLocalCache(),
            },
            databaseId
          )
        : initializeFirestore(firebaseApp, {
            ...transportAndSerialization,
            localCache: memoryLocalCache(),
          });
    } catch {
      return databaseId ? getFirestore(firebaseApp, databaseId) : getFirestore(firebaseApp);
    }
  }
}

async function testConnection(firestore: Firestore): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(firestore, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (!isFirebaseConfigured) {
  console.warn('إعدادات Firebase ناقصة');
} else {
  const existingApps = getApps();
  app = existingApps.length > 0 ? getApp() : initializeApp(resolvedConfig);

  const appCheckSiteKey = import.meta.env.VITE_APPCHECK_SITE_KEY?.trim();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isPreviewOrLocalHost =
    !hostname ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.run.app');
  const isValidAppCheckKey =
    Boolean(appCheckSiteKey) &&
    !appCheckSiteKey!.startsWith('PASTE_') &&
    !appCheckSiteKey!.startsWith('YOUR_') &&
    !appCheckSiteKey!.startsWith('[');

  if (isValidAppCheckKey && !isPreviewOrLocalHost) {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(appCheckSiteKey!),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.error('Failed to initialize Firebase App Check:', err);
    }
  }

  auth = getAuth(app);
  db = createFirestoreInstance(app);

  if (typeof window !== 'undefined' && db) {
    void testConnection(db);
  }
}

export { app, auth, db };
