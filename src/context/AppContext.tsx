import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { formatTextForSpeech, splitSpeechChunks } from '../shared/speechFormatter';
import type { AuthUser, DistrictOffice, Language, WelfareScheme } from '../shared/types';

export type SpeechState = 'idle' | 'speaking' | 'paused';
export type SpeechSpeed = 'slow' | 'normal';
export type VoiceAvailability = 'native' | 'hindi-fallback' | 'none';

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  bigText: boolean;
  setBigText: (val: boolean) => void;
  voiceMode: boolean;
  setVoiceMode: (val: boolean) => void;
  user: AuthUser | null;
  authLoading: boolean;
  setSession: (user: AuthUser | null, token: string | null) => void;
  logout: () => Promise<void>;
  schemes: WelfareScheme[];
  setSchemes: React.Dispatch<React.SetStateAction<WelfareScheme[]>>;
  offices: DistrictOffice[];
  dataLoading: boolean;
  demoMode: boolean;
  mockMode: boolean;
  adminClaimed: boolean;
  adminPasscodeRequired: boolean;
  refreshConfig: () => Promise<void>;
  unreadNotifications: number;
  setUnreadNotifications: (count: number) => void;
  refreshNotificationsCount: () => Promise<void>;
  speak: (text: string, overrideLang?: Language) => void;
  pauseSpeaking: () => void;
  resumeSpeaking: () => void;
  stopSpeaking: () => void;
  repeatSpeaking: () => void;
  speechState: SpeechState;
  speechSpeed: SpeechSpeed;
  setSpeechSpeed: (speed: SpeechSpeed) => void;
  lastSpokenText: string;
  voiceAvailability: VoiceAvailability;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  uploadFormDataWithProgress: (
    url: string,
    formData: FormData,
    onProgress?: (percent: number) => void
  ) => Promise<{ ok: boolean; status: number; data: Record<string, unknown> }>;
}

const AppContext = createContext<AppContextValue | null>(null);

const SCHEMES_CACHE_KEY = 'haq_offline_schemes_v2';
const OFFICES_CACHE_KEY = 'haq_offline_offices_v1';
const PREF_LANG_KEY = 'haq_pref_lang';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(PREF_LANG_KEY);
      if (saved === 'ne' || saved === 'en') return saved;
    }
    return 'ne';
  });

  const [bigText, setBigText] = useState<boolean>(false);
  const [voiceMode, setVoiceMode] = useState<boolean>(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [schemes, setSchemes] = useState<WelfareScheme[]>([]);
  const [offices, setOffices] = useState<DistrictOffice[]>([]);
  const [dataLoading, setDataLoading] = useState<boolean>(true);
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [mockMode, setMockMode] = useState<boolean>(true);
  const [adminClaimed, setAdminClaimed] = useState<boolean>(false);
  const [adminPasscodeRequired, setAdminPasscodeRequired] = useState<boolean>(false);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);

  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [speechSpeed, setSpeechSpeed] = useState<SpeechSpeed>('normal');
  const [lastSpokenText, setLastSpokenText] = useState<string>('');
  const [lastSpokenLang, setLastSpokenLang] = useState<Language>('ne');
  const [voiceAvailability, setVoiceAvailability] = useState<VoiceAvailability>('native');
  const speechQueueIdRef = useRef<number>(0);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREF_LANG_KEY, nextLang);
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    if (bigText) {
      root.classList.add('big-text-mode');
    } else {
      root.classList.remove('big-text-mode');
    }
  }, [bigText, lang]);

  const apiFetch = useCallback(
    (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('X-Requested-With', 'HaqApp');
      if (authToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      return fetch(url, { ...init, headers, credentials: 'include' });
    },
    [authToken]
  );

  const uploadFormDataWithProgress = useCallback(
    (
      url: string,
      formData: FormData,
      onProgress?: (percent: number) => void
    ): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> => {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);
        xhr.withCredentials = true;
        xhr.setRequestHeader('X-Requested-With', 'HaqApp');
        if (authToken) {
          xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
        }
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && onProgress) {
            onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          onProgress?.(100);
          try {
            const parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
            resolve({
              ok: xhr.status >= 200 && xhr.status < 300,
              status: xhr.status,
              data: parsed,
            });
          } catch {
            resolve({ ok: false, status: xhr.status, data: { error: 'Unexpected server response.' } });
          }
        };
        xhr.onerror = () => reject(new Error('NETWORK_ERROR'));
        xhr.send(formData);
      });
    },
    [authToken]
  );

  const refreshConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const cfg = await res.json();
        setDemoMode(Boolean(cfg.demoMode));
        setMockMode(Boolean(cfg.mockMode));
        setAdminClaimed(Boolean(cfg.adminClaimed));
        setAdminPasscodeRequired(Boolean(cfg.adminPasscodeRequired));
      }
    } catch {
      // ignore offline
    }
  }, []);

  const refreshNotificationsCount = useCallback(async () => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await apiFetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setUnreadNotifications(Number(data.unreadCount || 0));
      }
    } catch {
      // ignore
    }
  }, [user, apiFetch]);

  const setSession = useCallback((nextUser: AuthUser | null, token: string | null) => {
    setUser(nextUser);
    setAuthToken(token);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setUser(null);
    setAuthToken(null);
    setUnreadNotifications(0);
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [cfgRes, schemesRes, officesRes, meRes] = await Promise.all([
          fetch('/api/config'),
          fetch('/api/schemes'),
          fetch('/api/offices'),
          fetch('/api/auth/me', { credentials: 'include' }),
        ]);

        if (!active) return;

        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setDemoMode(Boolean(cfg.demoMode));
          setMockMode(Boolean(cfg.mockMode));
          setAdminClaimed(Boolean(cfg.adminClaimed));
          setAdminPasscodeRequired(Boolean(cfg.adminPasscodeRequired));
        }

        if (schemesRes.ok) {
          const sJson = await schemesRes.json();
          setSchemes(sJson.schemes || []);
          window.localStorage.setItem(SCHEMES_CACHE_KEY, JSON.stringify(sJson.schemes || []));
        }

        if (officesRes.ok) {
          const oJson = await officesRes.json();
          setOffices(oJson.offices || []);
          window.localStorage.setItem(OFFICES_CACHE_KEY, JSON.stringify(oJson.offices || []));
        }

        if (meRes.ok) {
          const meJson = await meRes.json();
          setUser(meJson.user || null);
        }
      } catch {
        try {
          const cachedSchemes = window.localStorage.getItem(SCHEMES_CACHE_KEY);
          const cachedOffices = window.localStorage.getItem(OFFICES_CACHE_KEY);
          if (cachedSchemes && active) setSchemes(JSON.parse(cachedSchemes));
          if (cachedOffices && active) setOffices(JSON.parse(cachedOffices));
        } catch {
          // ignore cache parse errors
        }
      } finally {
        if (active) {
          setDataLoading(false);
          setAuthLoading(false);
        }
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      refreshNotificationsCount();
    } else {
      setUnreadNotifications(0);
    }
  }, [user, refreshNotificationsCount]);

  // Detect browser voice support whenever lang or voices list changes
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceAvailability('none');
      return;
    }
    const evaluateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (lang === 'ne') {
        const hasNe = voices.some((v) => v.lang.toLowerCase().startsWith('ne'));
        const hasHi = voices.some((v) => v.lang.toLowerCase().startsWith('hi'));
        setVoiceAvailability(hasNe ? 'native' : hasHi ? 'hindi-fallback' : 'none');
      } else {
        const hasEn = voices.some((v) => v.lang.toLowerCase().startsWith('en'));
        setVoiceAvailability(hasEn || voices.length > 0 ? 'native' : 'none');
      }
    };
    evaluateVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', evaluateVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', evaluateVoices);
    };
  }, [lang]);

  const stopSpeaking = useCallback(() => {
    speechQueueIdRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState('idle');
  }, []);

  const pauseSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
      setSpeechState('paused');
    }
  }, []);

  const resumeSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
      setSpeechState('speaking');
    }
  }, []);

  const speak = useCallback(
    (rawText: string, overrideLang?: Language) => {
      const targetLang = overrideLang ?? lang;
      setLastSpokenText(rawText);
      setLastSpokenLang(targetLang);

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setVoiceAvailability('none');
        return;
      }

      const normalized = formatTextForSpeech(rawText, targetLang);
      const chunks = splitSpeechChunks(normalized);
      if (chunks.length === 0) return;

      const queueId = speechQueueIdRef.current + 1;
      speechQueueIdRef.current = queueId;
      window.speechSynthesis.cancel();

      const voices = window.speechSynthesis.getVoices();
      const neVoice =
        voices.find((v) => v.lang.toLowerCase() === 'ne-np') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('ne')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
      const enVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-us') ||
        voices.find((v) => v.lang.toLowerCase() === 'en-gb') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (targetLang === 'ne') {
        const hasNativeNe = voices.some((v) => v.lang.toLowerCase().startsWith('ne'));
        const hasHi = voices.some((v) => v.lang.toLowerCase().startsWith('hi'));
        setVoiceAvailability(hasNativeNe ? 'native' : hasHi ? 'hindi-fallback' : 'none');
      } else {
        setVoiceAvailability(enVoice || voices.length > 0 ? 'native' : 'none');
      }

      const rate = speechSpeed === 'slow' ? 0.75 : bigText ? 0.88 : 1.0;
      setSpeechState('speaking');

      const speakNext = (index: number) => {
        if (speechQueueIdRef.current !== queueId) return;
        if (index >= chunks.length) {
          setSpeechState('idle');
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        if (targetLang === 'ne') {
          if (neVoice) utterance.voice = neVoice;
          utterance.lang = neVoice?.lang || 'ne-NP';
        } else {
          if (enVoice) utterance.voice = enVoice;
          utterance.lang = enVoice?.lang || 'en-US';
        }
        utterance.rate = rate;
        utterance.onend = () => speakNext(index + 1);
        utterance.onerror = () => {
          if (speechQueueIdRef.current === queueId) {
            setSpeechState('idle');
          }
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNext(0);
    },
    [lang, bigText, speechSpeed]
  );

  const repeatSpeaking = useCallback(() => {
    if (lastSpokenText) {
      speak(lastSpokenText, lastSpokenLang);
    }
  }, [lastSpokenText, lastSpokenLang, speak]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        bigText,
        setBigText,
        voiceMode,
        setVoiceMode,
        user,
        authLoading,
        setSession,
        logout,
        schemes,
        setSchemes,
        offices,
        dataLoading,
        demoMode,
        mockMode,
        adminClaimed,
        adminPasscodeRequired,
        refreshConfig,
        unreadNotifications,
        setUnreadNotifications,
        refreshNotificationsCount,
        speak,
        pauseSpeaking,
        resumeSpeaking,
        stopSpeaking,
        repeatSpeaking,
        speechState,
        speechSpeed,
        setSpeechSpeed,
        lastSpokenText,
        voiceAvailability,
        apiFetch,
        uploadFormDataWithProgress,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
