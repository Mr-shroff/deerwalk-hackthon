import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Menu, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';
import { toNepaliDigits } from '../shared/rulesEngine';

export function Header() {
  const { lang, user, unreadNotifications, logout } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const isStaff = user?.role === 'admin' || user?.role === 'verification_officer';

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#D9E2DC] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Clean wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="text-xl font-bold tracking-tight text-[#123B32] whitespace-nowrap shrink-0 hover:text-[#21866A] transition-colors"
        >
          {t(lang, 'Haq · हक', 'हक · Haq')}
        </Link>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label={t(lang, 'Primary navigation', 'मुख्य नेभिगेसन')}
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#26332E]"
        >
          <Link
            to="/"
            className={`whitespace-nowrap shrink-0 py-1 hover:text-[#21866A] transition-colors ${
              isActive('/')
                ? 'text-[#123B32] font-semibold underline underline-offset-8 decoration-[#21866A] decoration-2'
                : ''
            }`}
          >
            {t(lang, 'Home', 'गृहपृष्ठ')}
          </Link>
          <Link
            to="/quiz"
            className={`whitespace-nowrap shrink-0 py-1 hover:text-[#21866A] transition-colors ${
              isActive('/quiz')
                ? 'text-[#123B32] font-semibold underline underline-offset-8 decoration-[#21866A] decoration-2'
                : ''
            }`}
          >
            {t(lang, 'Check Eligibility', 'योग्यता जाँच')}
          </Link>
          <Link
            to="/schemes"
            className={`whitespace-nowrap shrink-0 py-1 hover:text-[#21866A] transition-colors ${
              isActive('/schemes')
                ? 'text-[#123B32] font-semibold underline underline-offset-8 decoration-[#21866A] decoration-2'
                : ''
            }`}
          >
            {t(lang, 'All Schemes', 'सबै योजना')}
          </Link>
          {user ? (
            <Link
              to="/dashboard"
              className={`whitespace-nowrap shrink-0 py-1 hover:text-[#21866A] transition-colors inline-flex items-center gap-1.5 ${
                isActive('/dashboard')
                  ? 'text-[#123B32] font-semibold underline underline-offset-8 decoration-[#21866A] decoration-2'
                  : ''
              }`}
            >
              <span>{t(lang, 'My Dashboard', 'मेरो ड्यासबोर्ड')}</span>
              {unreadNotifications > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-xs font-bold rounded-full bg-[#C75B4B] text-white tabular-nums">
                  <Bell className="w-3 h-3" />
                  {lang === 'ne' ? toNepaliDigits(unreadNotifications) : unreadNotifications}
                </span>
              )}
            </Link>
          ) : (
            <Link
              to="/login"
              className={`whitespace-nowrap shrink-0 py-1 hover:text-[#21866A] transition-colors ${
                isActive('/login')
                  ? 'text-[#123B32] font-semibold underline underline-offset-8 decoration-[#21866A] decoration-2'
                  : ''
              }`}
            >
              {t(lang, 'Log In', 'लगइन')}
            </Link>
          )}
          {isStaff && (
            <Link
              to="/admin"
              className={`whitespace-nowrap shrink-0 py-1 hover:text-[#21866A] transition-colors inline-flex items-center gap-1 ${
                isActive('/admin')
                  ? 'text-[#123B32] font-semibold underline underline-offset-8 decoration-[#21866A] decoration-2'
                  : ''
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#21866A]" />
              <span>{t(lang, 'Officer / Admin', 'अधिकारी पोर्टल')}</span>
            </Link>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[42px] px-4 py-2 text-sm font-semibold text-[#123B32] bg-[#DCEBE3] rounded-xl hover:bg-[#cde2d7] transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'Log Out', 'बाहिर निस्कनुहोस्')}
            </button>
          ) : (
            <Link
              to="/signup"
              className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white haq-gradient-primary rounded-xl hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 inline-flex items-center"
            >
              {t(lang, 'Sign Up', 'खाता खोल्नुहोस्')}
            </Link>
          )}
        </div>

        {/* Mobile & Tablet menu toggle */}
        <button
          type="button"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={t(lang, 'Toggle navigation menu', 'मेनु खोल्नुहोस्')}
          className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] hover:bg-[#F6F7F2] transition-colors"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <nav
          aria-label={t(lang, 'Mobile navigation', 'मोबाइल नेभिगेसन')}
          className="lg:hidden bg-white border-t border-[#D9E2DC] px-4 py-4 space-y-1.5 shadow-sm"
        >
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className={`block min-h-[48px] px-3.5 py-3 rounded-xl font-semibold transition-colors ${
              isActive('/') ? 'bg-[#DCEBE3] text-[#123B32]' : 'text-[#26332E] hover:bg-[#F6F7F2]'
            }`}
          >
            {t(lang, 'Home', 'गृहपृष्ठ')}
          </Link>
          <Link
            to="/quiz"
            onClick={() => setMobileOpen(false)}
            className={`block min-h-[48px] px-3.5 py-3 rounded-xl font-semibold transition-colors ${
              isActive('/quiz') ? 'bg-[#DCEBE3] text-[#123B32]' : 'text-[#26332E] hover:bg-[#F6F7F2]'
            }`}
          >
            {t(lang, 'Check Eligibility', 'योग्यता जाँच')}
          </Link>
          <Link
            to="/schemes"
            onClick={() => setMobileOpen(false)}
            className={`block min-h-[48px] px-3.5 py-3 rounded-xl font-semibold transition-colors ${
              isActive('/schemes') ? 'bg-[#DCEBE3] text-[#123B32]' : 'text-[#26332E] hover:bg-[#F6F7F2]'
            }`}
          >
            {t(lang, 'All Schemes', 'सबै योजनाहरू')}
          </Link>
          {user ? (
            <>
              <Link
                to="/dashboard"
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between min-h-[48px] px-3.5 py-3 rounded-xl font-semibold transition-colors ${
                  isActive('/dashboard')
                    ? 'bg-[#DCEBE3] text-[#123B32]'
                    : 'text-[#26332E] hover:bg-[#F6F7F2]'
                }`}
              >
                <span>{t(lang, 'My Dashboard', 'मेरो ड्यासबोर्ड')}</span>
                {unreadNotifications > 0 && (
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#C75B4B] text-white tabular-nums">
                    {lang === 'ne' ? toNepaliDigits(unreadNotifications) : unreadNotifications}
                  </span>
                )}
              </Link>
              {isStaff && (
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className={`block min-h-[48px] px-3.5 py-3 rounded-xl font-semibold transition-colors ${
                    isActive('/admin')
                      ? 'bg-[#DCEBE3] text-[#123B32]'
                      : 'text-[#26332E] hover:bg-[#F6F7F2]'
                  }`}
                >
                  {t(lang, 'Officer / Admin Portal', 'अधिकारी पोर्टल')}
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left min-h-[48px] px-3.5 py-3 rounded-xl font-semibold text-[#9E3C2E] hover:bg-[#FDF2F0] transition-colors"
              >
                {t(lang, 'Log Out', 'बाहिर निस्कनुहोस्')}
              </button>
            </>
          ) : (
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="min-h-[48px] flex items-center justify-center rounded-xl border border-[#D9E2DC] font-semibold text-[#123B32] hover:bg-[#F6F7F2] transition-colors"
              >
                {t(lang, 'Log In', 'लगइन')}
              </Link>
              <Link
                to="/signup"
                onClick={() => setMobileOpen(false)}
                className="min-h-[48px] flex items-center justify-center rounded-xl haq-gradient-primary font-semibold text-white hover:opacity-95 transition-opacity"
              >
                {t(lang, 'Sign Up', 'खाता खोल्नुहोस्')}
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
