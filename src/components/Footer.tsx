import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

export function Footer() {
  const { lang, user, apiFetch } = useApp();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (message.trim().length < 3) {
      setError(
        t(
          lang,
          'Please write a short message before sending.',
          'कृपया पठाउनुअघि छोटो सन्देश लेख्नुहोस्।'
        )
      );
      return;
    }
    try {
      const res = await apiFetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || t(lang, 'Could not send feedback.', 'सुझाव पठाउन सकिएन।'));
        return;
      }
      setSubmitted(true);
      setMessage('');
    } catch {
      setError(
        t(
          lang,
          'Unable to send right now. Please try again later.',
          'अहिले पठाउन सकिएन। कृपया पछि फेरि प्रयास गर्नुहोस्।'
        )
      );
    }
  };

  return (
    <footer className="bg-white border-t border-[#D9E2DC] mt-16 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-4 space-y-2.5">
            <p className="text-xl font-bold text-[#123B32]">
              {t(lang, 'Haq · हक', 'हक · Haq')}
            </p>
            <p className="text-sm text-[#68766F] leading-relaxed max-w-sm">
              {t(
                lang,
                'Helping Nepali citizens check government welfare eligibility in plain language and prepare ready-to-submit forms.',
                'नेपाली नागरिकहरूलाई सरकारी सामाजिक सुरक्षा भत्ता र सहुलियतको योग्यता सरल भाषामा जाँच गर्न र फारम तयार पार्न सघाउने सेवा।'
              )}
            </p>
          </div>

          {/* 8.2 Data Privacy Note */}
          <div className="md:col-span-5 bg-[#F6F7F2] border border-[#D9E2DC] rounded-2xl p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#123B32] mb-1.5">
              <ShieldCheck className="w-4 h-4 text-[#21866A] shrink-0" />
              <span>{t(lang, 'Your Data Privacy', 'तपाईंको विवरण सुरक्षित छ')}</span>
            </div>
            <p className="text-sm text-[#26332E] leading-relaxed">
              {t(
                lang,
                'Your information stays private in our local database and on your device. We never sell or share your personal details.',
                'तपाईंको जानकारी सुरक्षित रहन्छ। हामी तपाईंको व्यक्तिगत विवरण कसैलाई बेच्दैनौं वा बाँड्दैनौं।'
              )}
            </p>
          </div>

          <div className="md:col-span-3 flex flex-col md:items-end gap-4">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-[#123B32]">
              <Link to="/quiz" className="hover:text-[#21866A] transition-colors whitespace-nowrap">
                {t(lang, 'Eligibility Quiz', 'योग्यता जाँच')}
              </Link>
              <Link to="/schemes" className="hover:text-[#21866A] transition-colors whitespace-nowrap">
                {t(lang, 'Scheme Library', 'योजना पुस्तकालय')}
              </Link>
              <Link
                to={user ? '/dashboard' : '/login'}
                className="hover:text-[#21866A] transition-colors whitespace-nowrap"
              >
                {user ? t(lang, 'My Account', 'मेरो खाता') : t(lang, 'Log In', 'लगइन')}
              </Link>
              <Link
                to="/admin"
                className="hover:text-[#21866A] transition-colors whitespace-nowrap"
              >
                {t(lang, 'Officer / Admin Portal', 'अधिकारी / एडमिन पोर्टल')}
              </Link>
            </div>

            {/* 8.4 Feedback button */}
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setError('');
                setFeedbackOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#123B32] bg-[#DCEBE3]/70 border border-[#C6D9CE] rounded-xl hover:bg-[#DCEBE3] transition-colors inline-flex items-center justify-center gap-2 self-start md:self-end"
            >
              <MessageSquare className="w-4 h-4 text-[#21866A]" />
              <span>{t(lang, 'Send Feedback', 'सुझाव पठाउनुहोस्')}</span>
            </button>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#E6ECE7] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#68766F]">
          <span>
            {t(
              lang,
              'Haq Civic Eligibility Guide · Nepal Welfare Portal Assistant',
              'हक नागरिक सहायता सेवा · नेपाल सामाजिक सुरक्षा मार्गदर्शन'
            )}
          </span>
          <span>
            {t(
              lang,
              'Official approval is granted by your local Ward / Municipality Office.',
              'अन्तिम स्वीकृति तपाईंको स्थानीय वडा वा नगरपालिका कार्यालयबाट प्रदान गरिन्छ।'
            )}
          </span>
        </div>
      </div>

      {/* Feedback Modal */}
      {feedbackOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'Send Feedback', 'सुझाव पठाउनुहोस्')}
          className="fixed inset-0 z-50 bg-[#123B32]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="haq-card haq-enter rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-bold text-[#123B32]">
                {t(lang, 'Share Feedback or Report an Issue', 'सुझाव वा समस्या पठाउनुहोस्')}
              </h2>
              <button
                type="button"
                aria-label={t(lang, 'Close dialog', 'बन्द गर्नुहोस्')}
                onClick={() => setFeedbackOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#26332E] hover:bg-[#F6F7F2] transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {submitted ? (
              <div className="py-2 text-center space-y-4">
                <p className="text-[#123B32] bg-[#DCEBE3] border border-[#B5D3C2] rounded-xl p-4 font-medium">
                  {t(
                    lang,
                    'Thank you! Your feedback has been saved.',
                    'धन्यवाद! तपाईंको सुझाव सुरक्षित गरियो।'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(false)}
                  className="w-full min-h-[48px] haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity"
                >
                  {t(lang, 'Done', 'बन्द गर्नुहोस्')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="feedback-msg"
                    className="block text-sm font-semibold text-[#26332E] mb-1.5"
                  >
                    {t(
                      lang,
                      'How can we make Haq easier for you or your family?',
                      'हक सेवालाई अझै सजिलो बनाउन के गर्न सकिन्छ?'
                    )}
                  </label>
                  <textarea
                    id="feedback-msg"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t(
                      lang,
                      'Write your suggestion or question here...',
                      'यहाँ आफ्नो सुझाव लेख्नुहोस्...'
                    )}
                    className="w-full rounded-xl border border-[#D9E2DC] bg-white px-3.5 py-2.5 text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                  />
                </div>
                {error && (
                  <p role="alert" className="text-sm text-[#9E3C2E] bg-[#FDF2F0] border border-[#C75B4B]/40 rounded-xl p-3 font-medium">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full min-h-[48px] haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity"
                >
                  {t(lang, 'Submit Feedback', 'पठाउनुहोस्')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </footer>
  );
}
