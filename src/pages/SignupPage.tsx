import React, { useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, Phone, User, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

export function SignupPage() {
  const { lang, setLang, user, authLoading, setSession, apiFetch } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;
  const justSignedUpRef = useRef(false);

  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preferredLang, setPreferredLang] = useState<'ne' | 'en'>(lang);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!authLoading && user && !justSignedUpRef.current) {
    return <Navigate to={safeRedirect || '/dashboard'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError(t(lang, 'Please enter your full name.', 'कृपया आफ्नो पूरा नाम लेख्नुहोस्।'));
      return;
    }
    if (identifier.trim().length < 4) {
      setError(
        t(
          lang,
          'Please enter a valid mobile number or email.',
          'कृपया सही मोबाइल नम्बर वा इमेल लेख्नुहोस्।'
        )
      );
      return;
    }
    if (password.length < 6) {
      setError(
        t(
          lang,
          'Password must be at least 6 characters.',
          'पासवर्ड कम्तीमा ६ अक्षरको हुनुपर्छ।'
        )
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, identifier, password, preferredLang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t(lang, 'Could not create account.', 'खाता खोल्न सकिएन।'));
        return;
      }
      justSignedUpRef.current = true;
      setLang(preferredLang);
      setSession(data.user, data.token);
      navigate(safeRedirect || '/quiz');
    } catch {
      setError(
        t(
          lang,
          'Connection error. Please try again.',
          'सर्भरसँग सम्पर्क हुन सकेन। कृपया फेरि प्रयास गर्नुहोस्।'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-md mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="haq-card haq-enter rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Create Your Free Haq Account', 'निःशुल्क हक खाता खोल्नुहोस्')}
          </h1>
          <p className="text-sm text-[#68766F] leading-relaxed">
            {t(
              lang,
              'Save your eligibility checks and pre-filled forms safely for your whole family.',
              'तपाईं र तपाईंको परिवारको योग्यता जाँच र भरिएका फारमहरू सुरक्षित राख्नुहोस्।'
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="signup-name"
              className="block text-sm font-semibold text-[#26332E] mb-1.5"
            >
              {t(lang, 'Full Name', 'पूरा नाम')}
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-[#68766F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t(lang, 'e.g. Sita Gurung', 'जस्तै: सीता गुरुङ')}
                className="w-full min-h-[52px] pl-11 pr-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-identifier"
              className="block text-sm font-semibold text-[#26332E] mb-1.5"
            >
              {t(lang, 'Mobile Number or Email', 'मोबाइल नम्बर वा इमेल')}
            </label>
            <div className="relative">
              <Phone className="w-5 h-5 text-[#68766F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-identifier"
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
            <label
              htmlFor="signup-password"
              className="block text-sm font-semibold text-[#26332E] mb-1.5"
            >
              {t(lang, 'Create Password (min. 6 characters)', 'पासवर्ड बनाउनुहोस् (कम्तीमा ६ अक्षर)')}
            </label>
            <div className="relative">
              <Lock className="w-5 h-5 text-[#68766F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t(lang, 'At least 6 characters', 'कम्तीमा ६ अक्षर')}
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

          <div>
            <span className="block text-sm font-semibold text-[#26332E] mb-1.5">
              {t(lang, 'Preferred Language', 'तपाईंको सहज भाषा')}
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPreferredLang('ne')}
                className={`min-h-[48px] px-3 rounded-xl border font-semibold transition-colors ${
                  preferredLang === 'ne'
                    ? 'bg-[#123B32] text-white border-[#123B32]'
                    : 'bg-white text-[#26332E] border-[#D9E2DC] hover:bg-[#F6F7F2]'
                }`}
              >
                नेपाली (Nepali)
              </button>
              <button
                type="button"
                onClick={() => setPreferredLang('en')}
                className={`min-h-[48px] px-3 rounded-xl border font-semibold transition-colors ${
                  preferredLang === 'en'
                    ? 'bg-[#123B32] text-white border-[#123B32]'
                    : 'bg-white text-[#26332E] border-[#D9E2DC] hover:bg-[#F6F7F2]'
                }`}
              >
                English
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

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[54px] haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2"
          >
            <UserPlus className="w-5 h-5 shrink-0" />
            <span>
              {loading
                ? t(lang, 'Creating account...', 'खाता बन्दैछ...')
                : t(lang, 'Create Account & Start Quiz', 'खाता खोलेर जाँच सुरु गर्नुहोस्')}
            </span>
          </button>
        </form>

        <div className="pt-4 border-t border-[#E6ECE7] text-center text-sm text-[#68766F]">
          {t(lang, 'Already have an account?', 'पहिले नै खाता छ?')}{' '}
          <Link to="/login" className="font-semibold text-[#123B32] hover:text-[#21866A] underline underline-offset-4">
            {t(lang, 'Log in here', 'यहाँ लगइन गर्नुहोस्')}
          </Link>
        </div>
      </div>
    </main>
  );
}
