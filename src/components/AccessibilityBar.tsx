import { Link } from 'react-router-dom';
import { Eye, Globe, Sparkles, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

export function AccessibilityBar() {
  const { lang, setLang, bigText, setBigText, voiceMode, setVoiceMode, demoMode, stopSpeaking } =
    useApp();

  const toggleVoice = () => {
    if (voiceMode) {
      stopSpeaking();
    }
    setVoiceMode(!voiceMode);
  };

  return (
    <div className="bg-[#DCEBE3]/70 border-b border-[#C6D9CE] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* 1.2 Language Toggle */}
          <div
            role="group"
            aria-label={t(lang, 'Language switcher', 'भाषा छान्नुहोस्')}
            className="inline-flex items-center p-1 bg-white border border-[#C6D9CE] rounded-xl"
          >
            <button
              type="button"
              onClick={() => setLang('ne')}
              aria-pressed={lang === 'ne'}
              className={`min-h-[38px] px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                lang === 'ne'
                  ? 'bg-[#123B32] text-white'
                  : 'text-[#26332E] hover:bg-[#F6F7F2]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>नेपाली</span>
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`min-h-[38px] px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? 'bg-[#123B32] text-white'
                  : 'text-[#26332E] hover:bg-[#F6F7F2]'
              }`}
            >
              English
            </button>
          </div>

          {/* 1.3 Big-text / Low-literacy mode */}
          <button
            type="button"
            aria-pressed={bigText}
            onClick={() => setBigText(!bigText)}
            className={`min-h-[42px] px-3.5 py-2 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
              bigText
                ? 'bg-[#123B32] text-white border-[#123B32]'
                : 'bg-white text-[#123B32] border-[#C6D9CE] hover:bg-[#F6F7F2]'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>{t(lang, 'Big Text Mode', 'ठूलो अक्षर र सरल मोड')}</span>
          </button>

          {/* 1.5 Voice Mode Toggle */}
          <button
            type="button"
            aria-pressed={voiceMode}
            onClick={toggleVoice}
            className={`min-h-[42px] px-3.5 py-2 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
              voiceMode
                ? 'haq-gradient-primary text-white border-[#123B32]'
                : 'bg-white text-[#123B32] border-[#C6D9CE] hover:bg-[#F6F7F2]'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>
              {voiceMode
                ? t(lang, 'Voice On', 'आवाज चालु छ')
                : t(lang, 'Voice Helper', 'सुनेर बुझ्नुहोस्')}
            </span>
          </button>
        </div>

        {/* 9.2 Demo Mode Banner Action */}
        {demoMode && (
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-[#26332E]">
            <span className="hidden md:inline font-medium text-[#26332E]">
              {t(lang, 'Sample Demo:', 'नमुना उदाहरण:')}
            </span>
            <Link
              to="/results/kamala"
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl haq-gradient-gold border border-[#D4A040] text-[#123B32] font-semibold hover:brightness-95 transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-[#123B32]" />
              <span>
                {t(lang, 'Try Kamala (68, Chitwan)', 'कमलाको नमुना हेर्नुहोस् (६८, चितवन)')}
              </span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
