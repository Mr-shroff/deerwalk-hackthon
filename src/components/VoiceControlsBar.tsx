import { Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

export function VoiceControlsBar() {
  const {
    lang,
    voiceMode,
    speechState,
    speechSpeed,
    setSpeechSpeed,
    lastSpokenText,
    voiceAvailability,
    speak,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
    repeatSpeaking,
  } = useApp();

  if (!voiceMode && speechState === 'idle') {
    return null;
  }

  const handleDefaultRead = () => {
    if (lastSpokenText) {
      repeatSpeaking();
      return;
    }
    const mainText = document.getElementById('main-content')?.innerText?.slice(0, 600) || '';
    if (mainText) {
      speak(mainText, lang);
    }
  };

  return (
    <div
      role="region"
      aria-label={t(lang, 'Voice Playback Controls', 'आवाज नियन्त्रण')}
      className="bg-[#123B32] text-white border-b border-[#21866A]/40 no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#E8B65C] mr-1">
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'Voice Helper', 'आवाज सहायता')}</span>
          </span>

          {speechState === 'speaking' ? (
            <button
              type="button"
              onClick={pauseSpeaking}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Pause className="w-4 h-4" />
              <span>{t(lang, 'Pause', 'रोक्नुहोस्')}</span>
            </button>
          ) : speechState === 'paused' ? (
            <button
              type="button"
              onClick={resumeSpeaking}
              className="min-h-[36px] px-3 py-1 rounded-lg haq-gradient-gold text-[#123B32] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{t(lang, 'Resume', 'फेरि सुन्नुहोस्')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDefaultRead}
              className="min-h-[36px] px-3 py-1 rounded-lg haq-gradient-gold text-[#123B32] font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{t(lang, 'Play Page', 'पृष्ठ सुन्नुहोस्')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={stopSpeaking}
            disabled={speechState === 'idle'}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Square className="w-3.5 h-3.5" />
            <span>{t(lang, 'Stop', 'बन्द')}</span>
          </button>

          <button
            type="button"
            onClick={repeatSpeaking}
            disabled={!lastSpokenText}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'Repeat', 'दोहोर्‍याउनुहोस्')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t(lang, 'Speech speed', 'आवाज गति')}
            className="inline-flex items-center bg-white/10 rounded-lg p-0.5"
          >
            <button
              type="button"
              onClick={() => setSpeechSpeed('slow')}
              aria-pressed={speechSpeed === 'slow'}
              className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors ${
                speechSpeed === 'slow' ? 'bg-[#E8B65C] text-[#123B32]' : 'text-white hover:bg-white/10'
              }`}
            >
              {t(lang, 'Slower (0.75x)', 'बिस्तारै')}
            </button>
            <button
              type="button"
              onClick={() => setSpeechSpeed('normal')}
              aria-pressed={speechSpeed === 'normal'}
              className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors ${
                speechSpeed === 'normal' ? 'bg-[#E8B65C] text-[#123B32]' : 'text-white hover:bg-white/10'
              }`}
            >
              {t(lang, 'Normal (1.0x)', 'सामान्य')}
            </button>
          </div>

          {lang === 'ne' && voiceAvailability === 'none' && (
            <span className="text-xs text-[#F5D58D]">
              {t(
                lang,
                'Nepali browser voice unavailable on this device.',
                'यो उपकरणमा नेपाली आवाज उपलब्ध छैन — पाठ स्पष्ट राखिएको छ।'
              )}
            </span>
          )}
          {lang === 'ne' && voiceAvailability === 'hindi-fallback' && (
            <span className="text-xs text-[#DCEBE3]">
              {t(
                lang,
                'Using Devanagari fallback voice.',
                'देवनागरी सहायक आवाज प्रयोग गरिएको छ।'
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
