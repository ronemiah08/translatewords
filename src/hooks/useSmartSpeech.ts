import { useCallback, useEffect, useRef, useState } from 'react';
import { getSpeechCodeForLang } from '../data/languages';

export interface VoiceProfile {
  id: string;
  label: string;
  gender: 'girl' | 'boy';
  accent: string;
  lang: string;
  pitch: number;
  rate: number;
  geminiVoice: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  preferredNames: string[];
}

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'clara-uk',
    label: 'Clara · Girl (British IELTS)',
    gender: 'girl',
    accent: 'UK',
    lang: 'en-GB',
    pitch: 1.06,
    rate: 0.94,
    geminiVoice: 'Kore',
    preferredNames: ['Google UK English Female', 'Martha', 'Serena', 'Kate', 'Sonia', 'Libby', 'Hazel', 'Susan'],
  },
  {
    id: 'aria-us',
    label: 'Aria · Girl (American Natural)',
    gender: 'girl',
    accent: 'US',
    lang: 'en-US',
    pitch: 1.08,
    rate: 0.96,
    geminiVoice: 'Zephyr',
    preferredNames: ['Google US English', 'Samantha', 'Aria', 'Jenny', 'Zira', 'Ava', 'Allison', 'Victoria'],
  },
  {
    id: 'maya-warm',
    label: 'Maya · Girl (Soft Clear)',
    gender: 'girl',
    accent: 'AU/IN',
    lang: 'en-AU',
    pitch: 1.12,
    rate: 0.92,
    geminiVoice: 'Kore',
    preferredNames: ['Karen', 'Natasha', 'Tessa', 'Moira', 'Neerja', 'Heera', 'Catherine', 'Fiona'],
  },
  {
    id: 'liam-uk',
    label: 'Liam · Boy (British IELTS)',
    gender: 'boy',
    accent: 'UK',
    lang: 'en-GB',
    pitch: 0.9,
    rate: 0.95,
    geminiVoice: 'Charon',
    preferredNames: ['Google UK English Male', 'Daniel', 'Ryan', 'George', 'Oliver', 'Arthur'],
  },
  {
    id: 'noah-us',
    label: 'Noah · Boy (American Deep)',
    gender: 'boy',
    accent: 'US',
    lang: 'en-US',
    pitch: 0.86,
    rate: 0.96,
    geminiVoice: 'Fenrir',
    preferredNames: ['Guy', 'David', 'Alex', 'Mark', 'Christopher', 'Andrew', 'Eric', 'Tom'],
  },
];

export interface SpeakOptions {
  slow?: boolean;
  profileOverride?: VoiceProfile;
  forceBackend?: boolean;
}

const ttsAudioUrlCache = new Map<string, string>();

function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  bcp47: string,
  profile: VoiceProfile
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const targetLower = bcp47.toLowerCase();
  const basePrefix = targetLower.split('-')[0];

  const matchingLangVoices = voices.filter((v) => {
    const vl = (v.lang || '').toLowerCase();
    return vl === targetLower || vl.startsWith(`${basePrefix}-`) || vl === basePrefix;
  });

  if (matchingLangVoices.length === 0) {
    return null;
  }

  // For English, match the user's selected Girl/Boy Voice Profile
  if (basePrefix === 'en') {
    for (const pref of profile.preferredNames) {
      const hit = matchingLangVoices.find((v) => v.name.toLowerCase().includes(pref.toLowerCase()));
      if (hit) return hit;
    }
    const genderHints =
      profile.gender === 'girl'
        ? ['female', 'girl', 'woman', 'samantha', 'zira', 'aria', 'jenny', 'hazel', 'serena', 'karen', 'kate', 'sonia']
        : ['male', 'boy', 'man', 'daniel', 'david', 'guy', 'mark', 'alex', 'george', 'ryan', 'oliver'];
    const genderHit = matchingLangVoices.find((v) =>
      genderHints.some((h) => v.name.toLowerCase().includes(h))
    );
    if (genderHit) return genderHit;
  }

  // Exact locale match first (e.g. bn-BD over bn-IN if available)
  const exactLocale = matchingLangVoices.find((v) => v.lang.toLowerCase() === targetLower);
  if (exactLocale) return exactLocale;

  return matchingLangVoices[0];
}

export function useSmartSpeech(selectedVoiceId: string) {
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [loadingAudioKey, setLoadingAudioKey] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const speakingKeyRef = useRef<string | null>(null);

  useEffect(() => {
    speakingKeyRef.current = speakingKey;
  }, [speakingKey]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setAvailableVoices(list);
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  const stopSpeech = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {
        // Ignore audio stop errors
      }
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingKey(null);
    setLoadingAudioKey(null);
  }, []);

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  const playBackendTts = useCallback(
    async (
      cleaned: string,
      bcp47: string,
      key: string,
      profile: VoiceProfile,
      slow: boolean
    ) => {
      const cacheKey = `${bcp47}::${profile.geminiVoice}::${slow ? 'slow' : 'norm'}::${cleaned}`;
      const playDataUrl = (url: string) => {
        const audio = new Audio(url);
        audio.playbackRate = slow ? 0.85 : 1.0;
        audioElRef.current = audio;
        setLoadingAudioKey(null);
        setSpeakingKey(key);
        audio.onended = () => {
          if (audioElRef.current === audio) {
            audioElRef.current = null;
            setSpeakingKey(null);
          }
        };
        audio.onerror = () => {
          if (audioElRef.current === audio) {
            audioElRef.current = null;
            setSpeakingKey(null);
          }
        };
        audio.play().catch(() => {
          setSpeakingKey(null);
        });
      };

      const cachedUrl = ttsAudioUrlCache.get(cacheKey);
      if (cachedUrl) {
        playDataUrl(cachedUrl);
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setLoadingAudioKey(key);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleaned.slice(0, 1100),
            lang: bcp47,
            voice: profile.geminiVoice,
            slow,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`TTS failed (${res.status})`);
        }
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (controller.signal.aborted) return;
        if (!data.audioBase64) throw new Error('No audio returned');

        const mime = data.mimeType || 'audio/wav';
        const dataUrl = `data:${mime};base64,${data.audioBase64}`;
        ttsAudioUrlCache.set(cacheKey, dataUrl);
        playDataUrl(dataUrl);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadingAudioKey(null);
        setSpeakingKey(null);
      }
    },
    []
  );

  const speakText = useCallback(
    (
      text: string,
      langCode = 'en-US',
      key?: string,
      options?: SpeakOptions | VoiceProfile
    ) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      const resolvedKey = key || `${langCode}:${cleaned.slice(0, 28)}`;

      // Toggle cleanly off if clicking the currently playing button
      if (speakingKeyRef.current === resolvedKey) {
        stopSpeech();
        return;
      }

      stopSpeech();

      const opts: SpeakOptions =
        options && 'preferredNames' in options
          ? { profileOverride: options }
          : (options || {});

      const slow = Boolean(opts.slow);
      const profile =
        opts.profileOverride ||
        VOICE_PROFILES.find((v) => v.id === selectedVoiceId) ||
        VOICE_PROFILES[0];

      // Auto-detect Bengali script even if langCode was passed as 'auto' or 'en'
      const hasBengaliScript = /[\u0980-\u09FF]/.test(cleaned);
      const hasArabicScript = /[\u0600-\u06FF]/.test(cleaned);
      const hasJapaneseScript = /[\u3040-\u30FF]/.test(cleaned);
      const hasKoreanScript = /[\uAC00-\uD7AF]/.test(cleaned);
      const hasDevanagariScript = /[\u0900-\u097F]/.test(cleaned);

      let bcp47 = getSpeechCodeForLang(langCode);
      if (langCode === 'auto' || hasBengaliScript) {
        if (hasBengaliScript) bcp47 = 'bn-BD';
        else if (hasArabicScript) bcp47 = 'ar-SA';
        else if (hasJapaneseScript) bcp47 = 'ja-JP';
        else if (hasKoreanScript) bcp47 = 'ko-KR';
        else if (hasDevanagariScript) bcp47 = 'hi-IN';
      }

      const isEnglish = bcp47.toLowerCase().startsWith('en');
      if (isEnglish && (langCode === 'en' || langCode === 'auto')) {
        bcp47 = profile.lang;
      }

      const synthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
      const voices = synthSupported
        ? window.speechSynthesis.getVoices().length > 0
          ? window.speechSynthesis.getVoices()
          : availableVoices
        : [];

      const nativeVoice = pickBrowserVoice(voices, bcp47, profile);

      // CRITICAL: If browser lacks a genuine matching voice (e.g. Bengali bn-BD on Chrome/Windows)
      // or forceBackend is requested, seamlessly use Backend Gemini Neural TTS (/api/tts)!
      if (opts.forceBackend || !synthSupported || !nativeVoice) {
        void playBackendTts(cleaned, bcp47, resolvedKey, profile, slow);
        return;
      }

      // Speak via native browser voice with fallback to backend TTS on error
      speakTimerRef.current = window.setTimeout(() => {
        speakTimerRef.current = null;
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.lang = nativeVoice.lang || bcp47;
        utter.voice = nativeVoice;
        utter.rate = slow ? 0.65 : isEnglish ? profile.rate : 0.94;
        utter.pitch = isEnglish ? profile.pitch : 1.0;

        let started = false;
        const silentWatchdog = window.setTimeout(() => {
          if (!started && !window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
            void playBackendTts(cleaned, bcp47, resolvedKey, profile, slow);
          }
        }, 950);

        utter.onstart = () => {
          started = true;
          window.clearTimeout(silentWatchdog);
          setSpeakingKey(resolvedKey);
        };
        utter.onend = () => {
          window.clearTimeout(silentWatchdog);
          setSpeakingKey((prev) => (prev === resolvedKey ? null : prev));
        };
        utter.onerror = () => {
          window.clearTimeout(silentWatchdog);
          void playBackendTts(cleaned, bcp47, resolvedKey, profile, slow);
        };

        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utter);
      }, 30);
    },
    [availableVoices, playBackendTts, selectedVoiceId, stopSpeech]
  );

  return {
    speakingKey,
    loadingAudioKey,
    speakText,
    stopSpeech,
  };
}
