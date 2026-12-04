import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
  User,
} from 'firebase/auth';
import { ADMIN_EMAIL } from '../config';
import { auth, db } from '../firebase/config';
import { ensureUserOnLogin, subscribeUserProfile } from '../firebase/db';
import { FirestoreUserDoc } from '../types';

export interface AuthErrorInfo {
  message: string;
  code: string;
}

export function isAdminEmailAddress(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL);
}

export function mapAuthError(err: unknown): AuthErrorInfo {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : 'auth/unknown';

  const messages: Record<string, string> = {
    'auth/invalid-credential': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    'auth/wrong-password': 'كلمة المرور غير صحيحة.',
    'auth/user-not-found': 'لا يوجد حساب مسجل بهذا البريد الإلكتروني.',
    'auth/email-already-in-use': 'هذا البريد الإلكتروني مستخدم بالفعل.',
    'auth/weak-password': 'كلمة المرور ضعيفة، يجب أن تكون 8 أحرف على الأقل.',
    'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة.',
    'auth/user-disabled': 'تم تعطيل هذا الحساب.',
    'auth/too-many-requests': 'تم إرسال الطلب قبل قليل. تفقد بريدك (والرسائل غير المرغوب فيها) أو انتظر دقيقة ثم حاول مجددًا.',
    'auth/popup-closed-by-user': 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.',
    'auth/popup-blocked': 'المتصفح منع فتح نافذة تسجيل الدخول.',
    'auth/cancelled-popup-request': 'تم إلغاء طلب تسجيل الدخول.',
    'auth/network-request-failed': 'تعذر الاتصال بالإنترنت، تأكد من الشبكة وحاول مجددًا.',
    'auth/requires-recent-login': 'يرجى إعادة تسجيل الدخول لتنفيذ هذا الإجراء.',
    'auth/firebase-app-check-token-is-invalid': 'تعذر التحقق من أمان الجلسة (App Check). تأكد من إعدادات App Check في Firebase Console.',
    'appCheck/recaptcha-error': 'تعذر التحقق من reCAPTCHA على هذا الدومين.',
    'auth/quota-exceeded': 'المتجر عليه ضغط دلوقتي. جرّب بعد شوية.',
    'resource-exhausted': 'المتجر عليه ضغط دلوقتي. جرّب بعد شوية.',
  };

  return {
    message: messages[code] ?? 'تعذر إتمام العملية، حاول مرة أخرى.',
    code,
  };
}

interface AuthContextValue {
  firebaseUser: User | null;
  emailVerified: boolean;
  userProfile: FirestoreUserDoc | null;
  loading: boolean;
  verificationPending: boolean;
  setVerificationPending: (v: boolean) => void;
  signInWithGoogle: () => Promise<User>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  registerWithEmail: (payload: {
    name: string;
    email: string;
    password: string;
    phone: string;
  }) => Promise<User>;
  resendVerificationEmail: () => Promise<void>;
  reloadUser: () => Promise<boolean>;
  sendResetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [userProfile, setUserProfile] = useState<FirestoreUserDoc | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(auth));
  const [verificationPending, setVerificationPending] = useState(false);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onIdTokenChanged(auth, (user) => {
      setFirebaseUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (user && db && !isAdminEmailAddress(user.email)) {
        unsubProfile = subscribeUserProfile(
          user.uid,
          (profile) => {
            setUserProfile(profile);
            setLoading(false);
          },
          () => {
            setLoading(false);
          }
        );
      } else {
        setUserProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const signInWithGoogle = async (): Promise<User> => {
    if (!auth) throw new Error('إعدادات Firebase ناقصة');
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    if (!isAdminEmailAddress(cred.user.email)) {
      await ensureUserOnLogin({
        uid: cred.user.uid,
        email: cred.user.email ?? '',
        name: cred.user.displayName ?? 'عميل',
        phone: '',
      });
    }
    setEmailVerified(true);
    setVerificationPending(false);
    return cred.user;
  };

  const signInWithEmail = async (email: string, password: string): Promise<User> => {
    if (!auth) throw new Error('إعدادات Firebase ناقصة');
    const normalizedEmail = email.trim();
    const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    if (!isAdminEmailAddress(cred.user.email ?? normalizedEmail)) {
      await ensureUserOnLogin({
        uid: cred.user.uid,
        email: cred.user.email ?? normalizedEmail,
        name: cred.user.displayName ?? 'عميل',
        phone: '',
      });
    }
    setEmailVerified(Boolean(cred.user.emailVerified));
    if (!cred.user.emailVerified) {
      setVerificationPending(true);
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // قد يكون تم إرسال رسالة التفعيل بالفعل قبل قليل
      }
    } else {
      setVerificationPending(false);
    }
    return cred.user;
  };

  const registerWithEmail = async (payload: {
    name: string;
    email: string;
    password: string;
    phone: string;
  }): Promise<User> => {
    if (!auth) throw new Error('إعدادات Firebase ناقصة');
    const normalizedEmail = payload.email.trim();
    const isAdminAccount = isAdminEmailAddress(normalizedEmail);
    const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, payload.password);
    await firebaseUpdateProfile(cred.user, {
      displayName: payload.name.trim() || (isAdminAccount ? 'الإدارة' : 'عميل'),
    });
    if (!isAdminAccount) {
      await ensureUserOnLogin({
        uid: cred.user.uid,
        email: normalizedEmail,
        name: payload.name.trim(),
        phone: payload.phone.trim(),
      });
    }
    await sendEmailVerification(cred.user);
    setEmailVerified(false);
    setVerificationPending(true);
    return cred.user;
  };

  const resendVerificationEmail = async (): Promise<void> => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const reloadUser = async (): Promise<boolean> => {
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    const isNowVerified = Boolean(refreshed.emailVerified);
    setFirebaseUser(refreshed);
    setEmailVerified(isNowVerified);
    setVerificationPending(!isNowVerified);
    return isNowVerified;
  };

  const sendResetPassword = async (email: string): Promise<void> => {
    if (!auth) throw new Error('إعدادات Firebase ناقصة');
    await sendPasswordResetEmail(auth, email.trim());
  };

  const signOut = async (): Promise<void> => {
    if (!auth) return;
    setVerificationPending(false);
    setEmailVerified(false);
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        emailVerified,
        userProfile,
        loading,
        verificationPending,
        setVerificationPending,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        reloadUser,
        sendResetPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
