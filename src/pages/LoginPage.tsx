import React, { useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, LogIn, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

export function LoginPage() {
  const { lang, user, authLoading, setSession, apiFetch } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;
  const justLoggedInRef = useRef(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Password reset state
  const [showResetPanel, setShowResetPanel] = useState(false);
  const [resetId, setResetId] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetMsg, setResetMsg] = useState('');
  const [resetErr, setResetErr] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  if (!authLoading && user && !justLoggedInRef.current) {
    const dest =
      safeRedirect ||
      (user.role === 'admin' || user.role === 'verification_officer' ? '/admin' : '/dashboard');
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!identifier.trim() || !password) {
      setError(
        t(
          lang,
          'Please enter your mobile number or email and your password.',
          'कृपया आफ्नो मोबाइल नम्बर वा इमेल र पासवर्ड लेख्नुहोस्।'
        )
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t(lang, 'Login failed.', 'लगइन हुन सकेन।'));
        return;
      }
      justLoggedInRef.current = true;
      setSession(data.user, data.token);
      const dest =
        safeRedirect ||
        (data.user?.role === 'admin' || data.user?.role === 'verification_officer'
          ? '/admin'
          : '/dashboard');
      navigate(dest);
    } catch {
      setError(
        t(
          lang,
          'Could not reach the server. Please try again.',
          'सर्भरसँग सम्पर्क हुन सकेन। कृपया फेरि प्रयास गर्नुहोस्।'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErr('');
    setResetMsg('');
    if (!resetId.trim()) {
      setResetErr(
        t(lang, 'Please enter your registered mobile number or email.', 'कृपया दर्ता गरिएको मोबाइल नम्बर वा इमेल लेख्नुहोस्।')
      );
      return;
    }
    setResetBusy(true);
    try {
      const res = await apiFetch('/api/auth/request-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resetId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetErr(data.error || t(lang, 'Could not request reset.', 'अनुरोध पठाउन सकिएन।'));
        return;
      }
      setResetMsg(
        t(
          lang,
          'Reset request recorded. Obtain your 6-character one-time code from your Ward / Haq Admin desk (external SMS/email delivery is not active), then enter it below.',
          'पासवर्ड रिसेट अनुरोध दर्ता भयो। वडा / हक एडमिन डेस्कबाट प्राप्त ६-अक्षरको एकपटक प्रयोग हुने कोड तल राखी नयाँ पासवर्ड सेट गर्नुहोस्।'
        )
      );
      setResetStep('confirm');
    } catch {
      setResetErr(t(lang, 'Network error.', 'नेटवर्क समस्या भयो।'));
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErr('');
    setResetMsg('');
    if (!resetId.trim() || resetCode.trim().length < 6 || newPassword.length < 6) {
      setResetErr(
        t(
          lang,
          'Enter your phone/email, 6-character reset code, and a new password (6+ characters).',
          'मोबाइल/इमेल, ६-अक्षरको कोड र कम्तीमा ६ अक्षरको नयाँ पासवर्ड लेख्नुहोस्।'
        )
      );
      return;
    }
    setResetBusy(true);
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: resetId,
          code: resetCode,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetErr(data.error || t(lang, 'Invalid or expired reset code.', 'कोड मिलेन वा म्याद सकियो।'));
        return;
      }
      setResetMsg(
        t(
          lang,
          'Password updated successfully. You can now log in with your new password.',
          'पासवर्ड सफलतापूर्वक परिवर्तन भयो। अब नयाँ पासवर्डले लगइन गर्नुहोस्।'
        )
      );
      setIdentifier(resetId);
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setShowResetPanel(false);
    } catch {
      setResetErr(t(lang, 'Network error.', 'नेटवर्क समस्या भयो।'));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <main className="max-w-md mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
      <div className="haq-card haq-enter rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Log In to Your Haq Account', 'आफ्नो हक खातामा लगइन गर्नुहोस्')}
          </h1>
          <p className="text-sm text-[#68766F] leading-relaxed">
            {t(
              lang,
              'Access your saved family profiles, pre-filled forms, and application tracker.',
              'सुरक्षित पारिवारिक विवरण, भरिएका फारम र आवेदनको अवस्था हेर्नुहोस्।'
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-identifier"
              className="block text-sm font-semibold text-[#26332E] mb-1.5"
            >
              {t(lang, 'Mobile Number or Email', 'मोबाइल नम्बर वा इमेल')}
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-[#68766F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t(lang, 'e.g. 9841000000 or name@example.com', 'जस्तै: 9841000000 वा इमेल')}
                className="w-full min-h-[52px] pl-11 pr-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-[#26332E]"
              >
                {t(lang, 'Password', 'पासवर्ड')}
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowResetPanel((v) => !v);
                  setResetId(identifier);
                  setResetErr('');
                }}
                className="text-xs font-semibold text-[#21866A] hover:underline"
              >
                {t(lang, 'Forgot Password?', 'पासवर्ड बिर्सनुभयो?')}
              </button>
            </div>
            <div className="relative">
              <Lock className="w-5 h-5 text-[#68766F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t(lang, 'Enter your password', 'आफ्नो पासवर्ड लेख्नुहोस्')}
                className="w-full min-h-[52px] pl-11 pr-12 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? t(lang, 'Hide password', 'पासवर्ड लुकाउनुहोस्')
                    : t(lang, 'Show password', 'पासवर्ड देखाउनुहोस्')
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] rounded-lg text-[#68766F] hover:text-[#123B32] hover:bg-[#F6F7F2] flex items-center justify-center transition-colors"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#C75B4B]/50 text-sm text-[#9E3C2E] font-medium"
            >
              {error}
            </div>
          )}

          {resetMsg && !showResetPanel && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-[#DCEBE3] border border-[#21866A] text-sm text-[#123B32] font-medium"
            >
              {resetMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[54px] haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2"
          >
            <LogIn className="w-5 h-5 shrink-0" />
            <span>
              {loading
                ? t(lang, 'Logging in...', 'लगइन हुँदैछ...')
                : t(lang, 'Log In', 'लगइन गर्नुहोस्')}
            </span>
          </button>
        </form>

        {showResetPanel && (
          <div className="p-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#123B32] inline-flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#21866A]" />
                <span>{t(lang, 'Reset Password', 'पासवर्ड रिसेट गर्नुहोस्')}</span>
              </h2>
              <button
                type="button"
                onClick={() => setResetStep(resetStep === 'request' ? 'confirm' : 'request')}
                className="text-xs font-semibold text-[#21866A] hover:underline"
              >
                {resetStep === 'request'
                  ? t(lang, 'I already have a code', 'मसँग कोड छ')
                  : t(lang, 'Request new code', 'नयाँ अनुरोध गर्नुहोस्')}
              </button>
            </div>

            {resetErr && (
              <p role="alert" className="text-xs text-[#9E3C2E] font-medium">
                {resetErr}
              </p>
            )}
            {resetMsg && (
              <p role="status" className="text-xs text-[#123B32] bg-[#DCEBE3] p-2.5 rounded-lg font-medium">
                {resetMsg}
              </p>
            )}

            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-2.5">
                <input
                  type="text"
                  value={resetId}
                  onChange={(e) => setResetId(e.target.value)}
                  placeholder={t(lang, 'Registered mobile number or email', 'दर्ता गरिएको मोबाइल वा इमेल')}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full min-h-[42px] haq-gradient-primary text-white text-sm font-semibold rounded-xl disabled:opacity-60"
                >
                  {resetBusy
                    ? t(lang, 'Sending...', 'पठाइँदैछ...')
                    : t(lang, 'Request Reset Code', 'रिसेट कोड अनुरोध गर्नुहोस्')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-2.5">
                <input
                  type="text"
                  value={resetId}
                  onChange={(e) => setResetId(e.target.value)}
                  placeholder={t(lang, 'Registered mobile or email', 'दर्ता गरिएको मोबाइल वा इमेल')}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm"
                />
                <input
                  type="text"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                  placeholder={t(lang, '6-character reset code', '६-अक्षरको रिसेट कोड')}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm uppercase tracking-widest font-bold"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t(lang, 'New password (min. 6 chars)', 'नयाँ पासवर्ड (कम्तीमा ६ अक्षर)')}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="w-full min-h-[42px] haq-gradient-primary text-white text-sm font-semibold rounded-xl disabled:opacity-60"
                >
                  {resetBusy
                    ? t(lang, 'Updating...', 'परिवर्तन हुँदैछ...')
                    : t(lang, 'Update Password', 'पासवर्ड परिवर्तन गर्नुहोस्')}
                </button>
              </form>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-[#E6ECE7] text-center text-sm text-[#68766F]">
          {t(lang, 'New to Haq?', 'नयाँ प्रयोगकर्ता हुनुहुन्छ?')}{' '}
          <Link to="/signup" className="font-semibold text-[#123B32] hover:text-[#21866A] underline underline-offset-4">
            {t(lang, 'Create an account', 'नयाँ खाता खोल्नुहोस्')}
          </Link>
        </div>
      </div>
    </main>
  );
}
