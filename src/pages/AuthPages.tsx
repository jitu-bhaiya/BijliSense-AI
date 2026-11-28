import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Smartphone,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import { LanguageToggle } from '../components/LanguageToggle.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { authApi } from '../services/api.ts';
import type { OtpRequestResponse } from '../types/index.ts';
import { COMMON_PROVIDERS_BY_STATE, INDIAN_STATES } from '../utils/indianStates.ts';
import { translateState } from '../utils/i18nHelpers.ts';

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className="min-h-dvh bg-[#F4F7FA] dark:bg-[#060C18] text-[#0A192F] dark:text-slate-100 grid grid-cols-1 lg:grid-cols-12 transition-colors">
      {/* Left Institutional Visual Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[#071426] text-white flex-col justify-between p-10 xl:p-12 border-r border-slate-800">
        <img
          src="/src/assets/images/bento_solar_terrace_evening_1795812094486.jpg"
          alt="Sunlit Indian rooftop solar terrace"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#071426] via-[#071426]/80 to-[#071426]/65"
        />

        <div className="relative z-10">
          <Link to="/" className="inline-block">
            <BrandMark light />
          </Link>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-teal-300 tracking-wide">
              {t('All-India Electricity Consumer Portal', 'अखिल भारतीय बिजली उपभोक्ता पोर्टल')}
            </p>
            <h2
              className="font-display text-3xl font-bold leading-tight tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {t(
                'Clarity on every unit, every tariff slab, and every government subsidy.',
                'हर यूनिट, हर टैरिफ स्लैब और हर सरकारी सब्सिडी की पूरी स्पष्टता।'
              )}
            </h2>
          </div>

          <ul className="space-y-3 pt-4 border-t border-white/15 text-sm text-slate-200">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-300 mt-0.5 shrink-0" />
              <span>{t('Verify electricity bills against state DISCOM tariff slabs', 'राज्य बिजली टैरिफ स्लैब के अनुसार अपना बिजली बिल जांचें')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-300 mt-0.5 shrink-0" />
              <span>{t('Check PM Surya Ghar subsidies and draft formal complaints', 'पीएम सूर्य घर सब्सिडी जांचें और औपचारिक शिकायत तैयार करें')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-300 mt-0.5 shrink-0" />
              <span>{t('Full Hindi and English support across all consumer tools', 'सभी उपभोक्ता सेवाओं में शुद्ध हिन्दी और अंग्रेज़ी सहायता')}</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-white/10">
          <span>{t('© 2026 BijliSense AI · English & Hindi', '© 2026 बिजलीसेन्स एआई · हिन्दी व अंग्रेज़ी')}</span>
          <a href="tel:1912" className="font-mono text-teal-300 hover:underline tabular-nums">
            {t('Helpline 1912', 'हेल्पलाइन 1912')}
          </a>
        </div>
      </aside>

      {/* Right Auth Form Workspace */}
      <div className="lg:col-span-7 flex flex-col justify-between py-8 px-4 sm:px-8 lg:px-12">
        <div className="max-w-md w-full mx-auto flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-[#0A192F] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('Back to Home', 'होम पर वापस')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageToggle variant="compact" />
            <ThemeToggle variant="compact" />
          </div>
        </div>

        <div className="max-w-md w-full mx-auto my-8 space-y-6">
          <div className="lg:hidden">
            <BrandMark />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-[#0A192F] dark:text-white tracking-tight">
                {title}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>

        <div className="max-w-md w-full mx-auto text-center text-xs text-slate-400 dark:text-slate-500">
          {t(
            'Protected authentication · Mobile OTP, Email OTP, Password & Google Cloud Sync',
            'सुरक्षित लॉगिन · मोबाइल ओटीपी, ईमेल ओटीपी, पासवर्ड व गूगल क्लाउड सिंक'
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3.5 py-2.5 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-600';

type AuthMode = 'phone_otp' | 'email_otp' | 'email_password';

function AuthModeTabs({
  mode,
  onChange,
}: {
  mode: AuthMode;
  onChange: (next: AuthMode) => void;
}) {
  const { t } = useLanguage();
  const tabs: Array<{ id: AuthMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'phone_otp', label: t('Mobile OTP', 'मोबाइल ओटीपी'), icon: Smartphone },
    { id: 'email_otp', label: t('Email OTP', 'ईमेल ओटीपी'), icon: Mail },
    { id: 'email_password', label: t('Password', 'पासवर्ड'), icon: KeyRound },
  ];

  return (
    <div className="grid grid-cols-3 gap-1 sm:gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-md py-2 px-1.5 sm:px-2 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
              active
                ? 'bg-white dark:bg-slate-800 text-[#0B1F3A] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0 hidden xs:inline sm:inline" />
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function OtpPreviewBanner({
  challenge,
  onFill,
}: {
  challenge: OtpRequestResponse;
  onFill: (otp: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 p-3 text-xs text-teal-900 dark:text-teal-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{challenge.message}</span>
      </div>
      {challenge.previewOtp && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-teal-200/70 dark:border-teal-800/70">
          <span>
            {t('Preview OTP:', 'प्रीव्यू ओटीपी:')}{' '}
            <strong className="font-mono tracking-widest text-sm text-[#0B1F3A] dark:text-white">
              {challenge.previewOtp}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onFill(challenge.previewOtp!)}
            className="rounded-md bg-teal-700 hover:bg-teal-800 text-white px-2.5 py-1 text-[11px] font-semibold transition-colors"
          >
            {t('Fill OTP', 'ओटीपी भरें')}
          </button>
        </div>
      )}
    </div>
  );
}

export function LoginPage() {
  const { login, loginWithGoogle, loginWithOtp, loginDemo } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('phone_otp');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [identifierInput, setIdentifierInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpChallenge, setOtpChallenge] = useState<OtpRequestResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [newUserFullName, setNewUserFullName] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  const [sendingOtp, setSendingOtp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const handleModeSwitch = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setOtpChallenge(null);
    setOtpCode('');
    setNewUserFullName('');
  };

  const handleRequestOtp = async () => {
    setError(null);
    const channel = mode === 'phone_otp' ? 'phone' : 'email';
    const identifier = mode === 'phone_otp' ? phone : email;
    if (!identifier.trim()) {
      setError(
        channel === 'phone'
          ? t('Please enter your 10-digit mobile number.', 'कृपया अपना 10 अंकों का मोबाइल नंबर दर्ज करें।')
          : t('Please enter your email address.', 'कृपया अपना ईमेल पता दर्ज करें।')
      );
      return;
    }

    setSendingOtp(true);
    try {
      const res = await authApi.requestOtp({ channel, identifier, purpose: 'login' });
      setOtpChallenge(res);
      setOtpCode('');
      setResendSeconds(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to send OTP.', 'ओटीपी भेजने में असमर्थ।'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'email_password') {
      if (!identifierInput.trim()) {
        setError(t('Please enter your Email, Mobile Number, or Admin ID.', 'कृपया अपना ईमेल, मोबाइल नंबर या एडमिन आईडी दर्ज करें।'));
        return;
      }
      setLoading(true);
      try {
        const loggedInUser = await login(identifierInput.trim(), password);
        navigate(loggedInUser.role === 'admin' ? '/admin' : '/app/dashboard', { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Unable to sign in.', 'साइन इन करने में असमर्थ।'));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!otpChallenge) {
      await handleRequestOtp();
      return;
    }

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError(t('Please enter the 6-digit OTP.', 'कृपया 6 अंकों का ओटीपी दर्ज करें।'));
      return;
    }

    setLoading(true);
    try {
      const loggedInUser = await loginWithOtp(otpChallenge.challengeId, otpCode.trim(), {
        fullName: newUserFullName.trim() || undefined,
        preferredLanguage: language,
      });
      navigate(loggedInUser.role === 'admin' ? '/admin' : '/app/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('OTP verification failed.', 'ओटीपी सत्यापन विफल रहा।'));
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      await loginDemo();
      navigate('/app/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to open demo account.', 'डेमो खाता खोलने में असमर्थ।'));
    } finally {
      setDemoLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const loggedInUser = await loginWithGoogle(language);
      navigate(loggedInUser.role === 'admin' ? '/admin' : '/app/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Google sign-in failed. Please try again.', 'गूगल साइन-इन विफल रहा। कृपया पुनः प्रयास करें।')
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthShell
      title={t('Sign in to BijliSense AI', 'बिजलीसेन्स एआई में साइन इन करें')}
      subtitle={t(
        'Unified sign in for households and administrators via Mobile OTP, Email OTP, or ID & Password.',
        'परिवारों और एडमिन के लिए एक ही साइन-इन — मोबाइल ओटीपी, ईमेल ओटीपी या आईडी व पासवर्ड से लॉगिन करें।'
      )}
    >
      <AuthModeTabs mode={mode} onChange={handleModeSwitch} />

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'phone_otp' && (
          <div>
            <label htmlFor="login-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('Mobile Number', 'मोबाइल नंबर')}
            </label>
            <div className="flex items-stretch gap-2">
              <span className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 text-sm font-mono text-slate-700 dark:text-slate-300">
                +91
              </span>
              <input
                id="login-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (otpChallenge) setOtpChallenge(null);
                }}
                placeholder="98765 43210"
                className={`${inputCls} font-mono`}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {t(
                'Works for both existing and new users — new numbers are registered automatically after OTP verification.',
                'पुराने और नए दोनों उपयोगकर्ताओं के लिए काम करता है — नए नंबर पर ओटीपी सत्यापन के बाद खाता अपने आप बन जाएगा।'
              )}
            </p>
          </div>
        )}

        {mode === 'email_otp' && (
          <div>
            <label htmlFor="login-email-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('Email Address', 'ईमेल पता')}
            </label>
            <input
              id="login-email-otp"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (otpChallenge) setOtpChallenge(null);
              }}
              placeholder="you@example.com"
              className={inputCls}
            />
          </div>
        )}

        {mode === 'email_password' && (
          <div>
            <label htmlFor="login-identifier" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('Email, Mobile Number, or Admin ID', 'ईमेल, मोबाइल नंबर या एडमिन आईडी')}
            </label>
            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              required
              value={identifierInput}
              onChange={(e) => setIdentifierInput(e.target.value)}
              placeholder={t('you@example.com or Admin', 'ईमेल पता या एडमिन आईडी')}
              className={inputCls}
            />
          </div>
        )}

        {mode !== 'email_password' && otpChallenge && (
          <div className="space-y-3">
            <OtpPreviewBanner challenge={otpChallenge} onFill={setOtpCode} />
            {otpChallenge.isNewUser && (
              <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t(
                    'New account detected! Verify OTP to create your household account automatically.',
                    'नया खाता मिला! ओटीपी सत्यापित करते ही आपका घरेलू खाता अपने आप बन जाएगा।'
                  )}
                </p>
                <input
                  id="login-otp-name"
                  type="text"
                  value={newUserFullName}
                  onChange={(e) => setNewUserFullName(e.target.value)}
                  placeholder={t('Your Name (Optional)', 'आपका नाम (वैकल्पिक)')}
                  className={inputCls}
                />
              </div>
            )}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t('Enter 6-Digit OTP', '6 अंकों का ओटीपी दर्ज करें')}
                </label>
                <button
                  type="button"
                  disabled={resendSeconds > 0 || sendingOtp}
                  onClick={handleRequestOtp}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-50"
                >
                  {resendSeconds > 0
                    ? t(`Resend in ${resendSeconds}s`, `${resendSeconds} सेकंड में पुनः भेजें`)
                    : t('Resend OTP', 'ओटीपी पुनः भेजें')}
                </button>
              </div>
              <input
                id="login-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t('6-digit code', '6 अंकों का कोड')}
                className={`${inputCls} font-mono tracking-widest text-center text-base`}
              />
            </div>
          </div>
        )}

        {mode === 'email_password' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t('Password', 'पासवर्ड')}
              </label>
              <Link to="/auth/forgot-password" className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline">
                {t('Forgot password?', 'पासवर्ड भूल गए?')}
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Enter your password', 'अपना पासवर्ड दर्ज करें')}
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={showPassword ? t('Hide password', 'पासवर्ड छिपाएं') : t('Show password', 'पासवर्ड दिखाएं')}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        {mode === 'email_password' ? (
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            {loading ? t('Signing in...', 'साइन इन हो रहा है...') : t('Sign In', 'साइन इन करें')}
          </button>
        ) : !otpChallenge ? (
          <button
            type="submit"
            disabled={sendingOtp}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            {sendingOtp ? t('Sending OTP...', 'ओटीपी भेजा जा रहा है...') : t('Send OTP', 'ओटीपी भेजें')}
          </button>
        ) : (
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            {loading
              ? t('Verifying OTP...', 'ओटीपी सत्यापित हो रहा है...')
              : otpChallenge.isNewUser
                ? t('Verify OTP & Create Account', 'ओटीपी सत्यापित करें और खाता बनाएं')
                : t('Verify & Sign In', 'सत्यापित करें और साइन इन करें')}
          </button>
        )}
      </form>

      <div className="relative flex py-1 items-center">
        <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        <span className="shrink mx-3 text-xs text-slate-400 dark:text-slate-500">
          {t('or explore immediately', 'या तुरंत डेमो देखें')}
        </span>
        <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading}
          className="w-full py-2.5 px-4 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors disabled:opacity-60 flex items-center justify-center gap-2.5"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          <span>
            {googleLoading
              ? t('Connecting Google Account...', 'गूगल खाता जुड़ रहा है...')
              : t('Continue with Google (Cloud Sync)', 'गूगल के साथ जारी रखें (क्लाउड सिंक)')}
          </span>
        </button>

        <button
          type="button"
          onClick={handleDemo}
          disabled={demoLoading}
          className="w-full py-2.5 px-4 text-sm font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors disabled:opacity-60"
        >
          {demoLoading
            ? t('Loading Demo Household...', 'डेमो खाता खुल रहा है...')
            : t('Open Demo Household Account', 'डेमो घरेलू खाता खोलें')}
        </button>
      </div>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        {t('New to BijliSense AI?', 'बिजलीसेन्स एआई पर नए हैं?')}{' '}
        <Link to="/auth/register" className="font-semibold text-teal-700 dark:text-teal-400 hover:underline">
          {t('Create a free account', 'मुफ़्त खाता बनाएं')}
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register, registerWithOtp } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('phone_otp');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [city, setCity] = useState('');
  const [provider, setProvider] = useState('');
  const [familyMembers, setFamilyMembers] = useState(4);
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi'>(language);

  const [otpChallenge, setOtpChallenge] = useState<OtpRequestResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestedProviders = COMMON_PROVIDERS_BY_STATE[state] || [];

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const handleModeSwitch = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setOtpChallenge(null);
    setOtpCode('');
  };

  const handleRequestOtp = async () => {
    setError(null);
    const channel = mode === 'phone_otp' ? 'phone' : 'email';
    const identifier = mode === 'phone_otp' ? phone : email;
    if (!identifier.trim()) {
      setError(
        channel === 'phone'
          ? t('Please enter your 10-digit mobile number.', 'कृपया अपना 10 अंकों का मोबाइल नंबर दर्ज करें।')
          : t('Please enter your email address.', 'कृपया अपना ईमेल पता दर्ज करें।')
      );
      return;
    }

    setSendingOtp(true);
    try {
      const res = await authApi.requestOtp({ channel, identifier, purpose: 'register' });
      setOtpChallenge(res);
      setOtpCode('');
      setResendSeconds(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to send verification OTP.', 'सत्यापन ओटीपी भेजने में असमर्थ।'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'email_password') {
      if (password.length < 8) {
        setError(t('Password must be at least 8 characters long.', 'पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।'));
        return;
      }
      setLoading(true);
      try {
        await register({
          fullName,
          email,
          password,
          phone: phone.trim() || undefined,
          state,
          city,
          electricityProvider: provider,
          familyMembers,
          preferredLanguage,
        });
        navigate('/app/dashboard');
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Registration failed.', 'पंजीकरण विफल रहा।'));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!otpChallenge) {
      await handleRequestOtp();
      return;
    }

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError(t('Please enter the 6-digit OTP to complete signup.', 'साइनअप पूरा करने के लिए 6 अंकों का ओटीपी दर्ज करें।'));
      return;
    }

    setLoading(true);
    try {
      await registerWithOtp({
        challengeId: otpChallenge.challengeId,
        otp: otpCode.trim(),
        fullName,
        state,
        city,
        electricityProvider: provider,
        familyMembers,
        preferredLanguage,
      });
      navigate('/app/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Signup verification failed.', 'साइनअप सत्यापन विफल रहा।'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t('Create your household account', 'अपना घरेलू खाता बनाएं')}
      subtitle={t(
        'Sign up with only your Mobile Number + OTP or use your Email ID.',
        'केवल अपने मोबाइल नंबर + ओटीपी या ईमेल आईडी से साइन अप करें।'
      )}
    >
      <AuthModeTabs mode={mode} onChange={handleModeSwitch} />

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('Full Name', 'पूरा नाम')}
          </label>
          <input
            id="reg-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={t('e.g., Rohan Verma', 'उदा., रोहन वर्मा')}
            className={inputCls}
          />
        </div>

        {mode === 'phone_otp' && (
          <div>
            <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Mobile Number', 'मोबाइल नंबर')}
            </label>
            <div className="flex items-stretch gap-2">
              <span className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 text-sm font-mono text-slate-700 dark:text-slate-300">
                +91
              </span>
              <input
                id="reg-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (otpChallenge) setOtpChallenge(null);
                }}
                placeholder="98765 43210"
                className={`${inputCls} font-mono`}
              />
              <button
                type="button"
                disabled={sendingOtp || (Boolean(otpChallenge) && resendSeconds > 0)}
                onClick={handleRequestOtp}
                className="shrink-0 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {sendingOtp
                  ? t('Sending...', 'भेजा जा रहा है...')
                  : otpChallenge && resendSeconds > 0
                    ? `${resendSeconds}${t('s', ' सेकंड')}`
                    : otpChallenge
                      ? t('Resend', 'पुनः भेजें')
                      : t('Send OTP', 'ओटीपी भेजें')}
              </button>
            </div>
          </div>
        )}

        {mode === 'email_otp' && (
          <div>
            <label htmlFor="reg-email-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Email Address', 'ईमेल पता')}
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="reg-email-otp"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (otpChallenge) setOtpChallenge(null);
                }}
                placeholder="rohan@example.com"
                className={inputCls}
              />
              <button
                type="button"
                disabled={sendingOtp || (Boolean(otpChallenge) && resendSeconds > 0)}
                onClick={handleRequestOtp}
                className="shrink-0 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {sendingOtp
                  ? t('Sending...', 'भेजा जा रहा है...')
                  : otpChallenge && resendSeconds > 0
                    ? `${resendSeconds}${t('s', ' सेकंड')}`
                    : otpChallenge
                      ? t('Resend', 'पुनः भेजें')
                      : t('Send OTP', 'ओटीपी भेजें')}
              </button>
            </div>
          </div>
        )}

        {mode !== 'email_password' && otpChallenge && (
          <div className="space-y-3">
            <OtpPreviewBanner challenge={otpChallenge} onFill={setOtpCode} />
            <div>
              <label htmlFor="reg-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Verification OTP', 'सत्यापन ओटीपी')}
              </label>
              <input
                id="reg-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t('Enter 6-digit OTP', '6 अंकों का ओटीपी दर्ज करें')}
                className={`${inputCls} font-mono tracking-widest text-center text-base`}
              />
            </div>
          </div>
        )}

        {mode === 'email_password' && (
          <>
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Email Address', 'ईमेल पता')}
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rohan@example.com"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="reg-phone-opt" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Mobile Number (Optional)', 'मोबाइल नंबर (वैकल्पिक)')}
              </label>
              <input
                id="reg-phone-opt"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('Password (min 8 characters)', 'पासवर्ड (न्यूनतम 8 अक्षर)')}
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Create a strong password', 'मज़बूत पासवर्ड बनाएं')}
                className={inputCls}
              />
            </div>
          </>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-state" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('State', 'राज्य')}
            </label>
            <select
              id="reg-state"
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                setProvider('');
              }}
              className={inputCls}
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {translateState(s, language)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="reg-city" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('City', 'शहर')}
            </label>
            <input
              id="reg-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={t('e.g., Pune', 'उदा., पुणे')}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-provider" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Electricity Provider (Optional)', 'बिजली कंपनी (वैकल्पिक)')}
            </label>
            <input
              id="reg-provider"
              type="text"
              list="reg-provider-list"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder={suggestedProviders[0] || t('e.g., MSEDCL', 'उदा., महावितरण')}
              className={inputCls}
            />
            <datalist id="reg-provider-list">
              {suggestedProviders.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="reg-family" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Family Members', 'परिवार के सदस्य')}
            </label>
            <input
              id="reg-family"
              type="number"
              min={1}
              max={20}
              value={familyMembers}
              onChange={(e) => setFamilyMembers(Number(e.target.value) || 1)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('Preferred AI Language', 'पसंदीदा एआई भाषा')}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPreferredLanguage('en')}
              className={`py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                preferredLanguage === 'en'
                  ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-600 text-teal-800 dark:text-teal-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t('English', 'अंग्रेज़ी')}
            </button>
            <button
              type="button"
              onClick={() => setPreferredLanguage('hi')}
              className={`py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                preferredLanguage === 'hi'
                  ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-600 text-teal-800 dark:text-teal-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t('Hindi', 'हिन्दी')}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || sendingOtp}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
        >
          {mode === 'email_password'
            ? loading
              ? t('Creating Account...', 'खाता बनाया जा रहा है...')
              : t('Create Account', 'खाता बनाएं')
            : !otpChallenge
              ? sendingOtp
                ? t('Sending OTP...', 'ओटीपी भेजा जा रहा है...')
                : t('Send Verification OTP', 'सत्यापन ओटीपी भेजें')
              : loading
                ? t('Creating Account...', 'खाता बनाया जा रहा है...')
                : t('Verify OTP & Create Account', 'ओटीपी सत्यापित करें और खाता बनाएं')}
        </button>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        {t('Already have an account?', 'क्या पहले से खाता है?')}{' '}
        <Link to="/auth/login" className="font-semibold text-teal-700 dark:text-teal-400 hover:underline">
          {t('Sign in', 'साइन इन करें')}
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; previewResetToken?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(email);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Request failed.', 'अनुरोध विफल रहा।'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t('Reset your password', 'अपना पासवर्ड रीसेट करें')}
      subtitle={t(
        'Enter your registered email address to request a password reset token.',
        'पासवर्ड रीसेट टोकन प्राप्त करने के लिए अपना पंजीकृत ईमेल पता दर्ज करें।'
      )}
    >
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 p-3.5 text-sm text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="space-y-2">
              <p>{result.message}</p>
              {result.previewResetToken && (
                <div className="pt-1">
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 mb-1.5">
                    {t('Prototype Reset Link Ready:', 'प्रोटोटाइप रीसेट लिंक तैयार है:')}
                  </p>
                  <Link
                    to={`/auth/reset-password?token=${encodeURIComponent(result.previewResetToken)}`}
                    className="inline-block px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                  >
                    {t('Proceed to Reset Password', 'पासवर्ड रीसेट पर आगे बढ़ें')}
                  </Link>
                </div>
              )}
            </div>
          </div>
          <Link to="/auth/login" className="block text-center text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline">
            {t('Return to Sign In', 'साइन इन पर वापस जाएं')}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('Registered Email', 'पंजीकृत ईमेल')}
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            {loading ? t('Generating Reset Link...', 'रीसेट लिंक बनाया जा रहा है...') : t('Send Reset Link', 'रीसेट लिंक भेजें')}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authApi.resetPassword({ token, newPassword });
      setDone(true);
      setTimeout(() => navigate('/auth/login'), 1600);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Unable to reset password.', 'पासवर्ड रीसेट करने में असमर्थ।'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t('Choose a new password', 'नया पासवर्ड चुनें')}
      subtitle={t(
        'Enter your reset token and choose a new password (minimum 8 characters).',
        'अपना रीसेट टोकन दर्ज करें और नया पासवर्ड चुनें (कम से कम 8 अक्षर)।'
      )}
    >
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {done ? (
        <div className="flex items-start gap-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 p-3.5 text-sm text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{t('Password updated! Redirecting you to sign in...', 'पासवर्ड अपडेट हो गया! साइन इन पेज पर ले जाया जा रहा है...')}</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-token" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Reset Token', 'रीसेट टोकन')}
            </label>
            <input
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="reset-pw" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('New Password', 'नया पासवर्ड')}
            </label>
            <input
              id="reset-pw"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t('Minimum 8 characters', 'न्यूनतम 8 अक्षर')}
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            {loading ? t('Updating Password...', 'पासवर्ड अपडेट हो रहा है...') : t('Update Password', 'पासवर्ड अपडेट करें')}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
