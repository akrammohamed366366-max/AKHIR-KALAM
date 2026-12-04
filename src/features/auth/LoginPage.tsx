import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { STORE_NAME } from '../../config';
import { AuthErrorInfo, isAdminEmailAddress, mapAuthError, useAuth } from '../../hooks/useAuth';
import { resolvePostLoginRoute } from '../../hooks/usePermissions';
import { useStore } from '../../hooks/useStore';
import { validateEgyptianPhone } from '../../lib/format';
import { Button, Card, Input, Modal } from '../../components/ui';

type AuthTab = 'login' | 'register';

export const LoginPage: React.FC = () => {
  const { settings, showToast } = useStore();
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    reloadUser,
    sendResetPassword,
    verificationPending,
    emailVerified,
    firebaseUser,
  } = useAuth();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');

  const [tab, setTab] = useState<AuthTab>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState<AuthErrorInfo | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regTerms, setRegTerms] = useState(false);
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});

  const displayName = settings.storeName || STORE_NAME;

  const navigateAfterAuth = async (user: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
  }) => {
    const dest = await resolvePostLoginRoute({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      redirectTo: redirectParam,
    });
    navigate(dest, { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const user = await signInWithGoogle();
      await navigateAfterAuth(user);
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!loginEmail.trim() || !loginPassword) {
      setAuthError({
        message: 'أدخل البريد الإلكتروني وكلمة المرور.',
        code: 'auth/missing-fields',
      });
      return;
    }

    setSubmitting(true);
    try {
      const user = await signInWithEmail(loginEmail, loginPassword);
      if (user.emailVerified) {
        await navigateAfterAuth(user);
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const isAdminAccount = isAdminEmailAddress(regEmail);
    const errs: Record<string, string> = {};
    if (!regName.trim() || regName.trim().length > 80) {
      errs.name = 'أدخل الاسم بالكامل (بحد أقصى 80 حرفًا).';
    }
    if (!regEmail.includes('@')) errs.email = 'أدخل بريدًا إلكترونيًا صحيحًا.';
    if (!isAdminAccount && !validateEgyptianPhone(regPhone)) {
      errs.phone = 'أدخل رقم موبايل مصري صحيح مكون من 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015.';
    }
    if (regPassword.length < 8) {
      errs.password = 'كلمة المرور 8 أحرف على الأقل.';
    }
    if (!isAdminAccount && !regTerms) {
      errs.terms = 'يجب الموافقة على الشروط والأحكام.';
    }
    setRegErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await registerWithEmail({
        name: regName,
        email: regEmail,
        password: regPassword,
        phone: regPhone,
      });
      showToast('تم إرسال رابط التفعيل إلى بريدك');
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    try {
      await sendResetPassword(forgotEmail);
      setForgotOpen(false);
      setForgotEmail('');
      showToast('تم إرسال رابط استعادة كلمة المرور');
    } catch (err) {
      setForgotError(mapAuthError(err));
    }
  };

  if (verificationPending && firebaseUser && !emailVerified && !firebaseUser.emailVerified) {
    const isAdminAccount = isAdminEmailAddress(firebaseUser.email);
    return (
      <div className="max-w-[420px] mx-auto py-8 flex flex-col gap-4">
        <Card className="flex flex-col gap-4 text-center">
          <h1 className="text-headline-lg text-text">
            {isAdminAccount ? 'تفعيل حساب الإدارة' : 'فعّل بريدك'}
          </h1>
          <p className="text-body-md text-text-muted">
            {isAdminAccount
              ? 'هذا بريد الإدارة. أرسلنا رابط التفعيل إلى '
              : 'أرسلنا رابط تفعيل إلى بريدك الإلكتروني '}
            <span dir="ltr" className="font-bold text-text">
              {firebaseUser.email}
            </span>
            {isAdminAccount
              ? ' . افتح الرسالة واضغط رابط التفعيل ثم اضغط الزر بالأسفل للدخول إلى لوحة التحكم.'
              : '. افتح الرسالة وأكّد حسابك ثم اضغط للمتابعة.'}
          </p>
          <div className="flex flex-col gap-2">
            <Button
              fullWidth
              disabled={submitting}
              onClick={async () => {
                setAuthError(null);
                setSubmitting(true);
                try {
                  const verifiedNow = await reloadUser();
                  if (verifiedNow) {
                    await navigateAfterAuth({
                      uid: firebaseUser.uid,
                      email: firebaseUser.email,
                      emailVerified: true,
                    });
                  } else {
                    setAuthError({
                      message: 'لم يتم تأكيد البريد بعد. افتح رابط التفعيل في رسائلك أولًا.',
                      code: 'auth/email-not-verified',
                    });
                  }
                } catch (err) {
                  setAuthError(mapAuthError(err));
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {submitting ? 'جاري التحقق...' : 'تحقق من التفعيل والمتابعة'}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              disabled={submitting}
              onClick={async () => {
                setAuthError(null);
                try {
                  await resendVerificationEmail();
                  showToast('تمت إعادة إرسال رابط التفعيل');
                } catch (err) {
                  setAuthError(mapAuthError(err));
                }
              }}
            >
              إعادة إرسال رابط التفعيل
            </Button>
          </div>
          {authError && (
            <div className="text-body-sm text-status-cancelled-text">
              <div>{authError.message}</div>
              <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
                {authError.code}
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-[420px] mx-auto py-4 flex flex-col gap-4">
      <div className="text-center flex flex-col gap-1">
        <h1 className="text-headline-lg text-text">{displayName}</h1>
        <p className="text-body-sm text-text-muted">تسجيل الدخول أو إنشاء حساب جديد</p>
      </div>

      {redirectParam === '/checkout' && (
        <Card className="bg-status-confirmed-bg border-status-confirmed-text/20 text-center text-body-md text-status-confirmed-text">
          سجّل دخولك عشان تكمّل الطلب، سلتك محفوظة
        </Card>
      )}

      <Card className="flex flex-col gap-5">
        {/* Tabs */}
        <div className="grid grid-cols-2 border border-border rounded-md p-1 bg-page">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setAuthError(null);
            }}
            className={`h-9 rounded-sm text-label-sm transition-colors duration-150 cursor-pointer ${
              tab === 'login' ? 'bg-surface text-text border border-border' : 'text-text-muted'
            }`}
          >
            دخول
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setAuthError(null);
            }}
            className={`h-9 rounded-sm text-label-sm transition-colors duration-150 cursor-pointer ${
              tab === 'register' ? 'bg-surface text-text border border-border' : 'text-text-muted'
            }`}
          >
            حساب جديد
          </button>
        </div>

        {/* Google Auth Button */}
        <Button
          variant="secondary"
          fullWidth
          disabled={submitting}
          onClick={handleGoogleSignIn}
        >
          المتابعة بحساب جوجل
        </Button>

        <div className="flex items-center gap-3 text-body-sm text-text-muted">
          <span className="flex-1 h-px bg-border" />
          <span>أو</span>
          <span className="flex-1 h-px bg-border" />
        </div>

        {authError && (
          <div className="p-3 rounded-md bg-status-cancelled-bg text-status-cancelled-text text-body-sm">
            <div>{authError.message}</div>
            <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
              {authError.code}
            </div>
          </div>
        )}

        {tab === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="flex flex-col gap-4">
            <Input
              label="البريد الإلكتروني"
              type="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="أدخل البريد الإلكتروني"
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-label-sm text-text">
                  كلمة المرور
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotError(null);
                    setForgotOpen(true);
                  }}
                  className="text-body-sm text-primary hover:underline cursor-pointer"
                >
                  نسيت كلمة المرور؟
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور"
                  className="w-full h-11 pr-3 pl-10 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="إظهار أو إخفاء كلمة المرور"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'جارٍ الدخول...' : 'دخول'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4">
            <Input
              label="الاسم بالكامل"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              error={regErrors.name}
              placeholder="أدخل الاسم"
            />
            <Input
              label="البريد الإلكتروني"
              type="email"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              error={regErrors.email}
              placeholder="أدخل البريد الإلكتروني"
            />
            <Input
              label="رقم الموبايل"
              type="tel"
              dir="ltr"
              value={regPhone}
              onChange={(e) => setRegPhone(e.target.value)}
              error={regErrors.phone}
              placeholder="01012345678"
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-password" className="text-label-sm text-text">
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="8 أحرف على الأقل"
                  className="w-full h-11 pr-3 pl-10 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="إظهار أو إخفاء كلمة المرور"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {regErrors.password && (
                <span className="text-body-sm text-status-cancelled-text">{regErrors.password}</span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="flex items-start gap-2 text-body-sm text-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={regTerms}
                  onChange={(e) => setRegTerms(e.target.checked)}
                  className="mt-1 accent-primary"
                />
                <span>
                  أوافق على{' '}
                  <Link to="/terms" className="text-primary underline">
                    الشروط والأحكام
                  </Link>{' '}
                  و
                  <Link to="/privacy" className="text-primary underline">
                    سياسة الخصوصية
                  </Link>
                </span>
              </label>
              {regErrors.terms && (
                <span className="text-body-sm text-status-cancelled-text">{regErrors.terms}</span>
              )}
            </div>

            <Button type="submit" fullWidth disabled={submitting}>
              {submitting ? 'جارٍ إنشاء الحساب...' : 'إنشاء حساب'}
            </Button>
          </form>
        )}
      </Card>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="استعادة كلمة المرور"
      >
        <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4">
          <Input
            label="البريد الإلكتروني"
            type="email"
            required
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            placeholder="أدخل بريدك الإلكتروني"
          />
          {forgotError && (
            <div className="text-body-sm text-status-cancelled-text">
              <div>{forgotError.message}</div>
              <div className="text-[11px] text-text-muted mt-0.5" dir="ltr">
                {forgotError.code}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForgotOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">إرسال</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
