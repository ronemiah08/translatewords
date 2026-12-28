import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Languages,
  BookOpen,
  Brain,
  Sparkles,
  History as HistoryIcon,
  Volume2,
  Copy,
  Check,
  ArrowRightLeft,
  Search,
  RefreshCw,
  Award,
  Layers,
  Compass,
  Sun,
  Moon,
  AlertCircle,
  X,
  Mic,
  MicOff,
  SlidersHorizontal,
  ArrowUpRight,
  Cloud,
  LogOut,
  BookmarkPlus,
  Trash2,
  Plus,
  Clock,
  CheckCircle2,
  Database,
  Globe2,
  Zap,
  Contrast,
  Camera,
  Upload,
  FlipHorizontal2,
  ShieldAlert,
  ShieldCheck,
  Gauge,
  MessagesSquare,
  Download,
  Orbit,
  LayoutGrid,
  ChevronDown,
  Loader2,
  AudioLines,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type {
  ContextSceneId,
  ConversationTurn,
  QuickTranslationResult,
  RichDictionaryResult,
  RichTranslationResult,
  ToneVariantKey,
  TranslationDetailsResult,
  VisionTranslateResult,
  WritingAssistResult,
} from './types/language';
import { getInstantWordSuggestions } from './data/wordSuggestions';
import {
  getLanguageByCode,
  getSpeechCodeForLang,
  isRtlLanguage,
} from './data/languages';
import { TranslationInsights } from './components/TranslationInsights';
import { IeltsStoryStudio } from './components/IeltsStoryStudio';
import { AdminModal, BrandEmblem, type BrandConfig } from './components/AdminModal';
import { Card3D } from './components/Card3D';
import { WritingFeedbackBar } from './components/WritingFeedbackBar';
import { NeuralPrism3D } from './components/NeuralPrism3D';
import { WordGalaxy3D } from './components/WordGalaxy3D';
import { LanguagePickerModal, recordRecentLanguage } from './components/LanguagePickerModal';
import { FaceToFaceMode } from './components/FaceToFaceMode';
import { PronunciationCoach } from './components/PronunciationCoach';
import { EqualizerBars } from './components/EqualizerBars';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useSmartSpeech, VOICE_PROFILES } from './hooks/useSmartSpeech';
import { downloadStudySheetCsv, downloadStudySheetMarkdown } from './utils/studyExport';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  fetchUserPhrases,
  saveUserPhraseToDb,
  deleteUserPhraseFromDb,
  fetchSavedVocabFromDb,
  saveVocabCardToDb,
  deleteVocabCardFromDb,
  makeSafeDocId,
  type SavedPhraseRecord,
} from './firebase';
import {
  loadLocalPhrases,
  persistLocalPhrases,
  loadLocalSavedVocab,
  persistLocalSavedVocab,
  matchSavedPhrases,
  looksLikeBanglish,
  type LocalVocabCard,
} from './utils/phraseMemory';
import {
  quickPersistentCache,
  detailsPersistentCache,
  dictPersistentCache,
  grammarPersistentCache,
  familyPersistentCache,
  type PersistentFastCache,
} from './utils/fastCache';

interface GrammarResult {
  original: string;
  corrected: string;
  banglaTranslation: string;
  tense: string;
  structure: string;
  analysis: Array<{ token: string; pos: string; role: string; bnMeaning?: string }>;
  explanation: string;
}

interface WordFamilyTabResult {
  root: string;
  rootMeaningBn?: string;
  relations: Array<{ word: string; relation: string; meaning: string }>;
}

const CONTEXT_SCENES: ContextSceneId[] = [
  'Everyday',
  'IELTS Academic',
  'Corporate Email',
  'Hospital / Emergency',
  'Airport / Travel',
  'Legal / Formal',
  'Street Slang',
];

const TONE_OPTIONS: Array<{ key: ToneVariantKey; label: string }> = [
  { key: 'standard', label: 'Standard' },
  { key: 'casual', label: 'Casual' },
  { key: 'corporate', label: 'Corporate' },
  { key: 'ieltsBand8', label: 'IELTS 8.5' },
];

const BRAND_STORAGE_KEY = 'aurora3d_brand_config_v1';
const VOICE_STORAGE_KEY = 'aurora3d_voice_profile_v1';
const PREFS_STORAGE_KEY = 'aurora3d_ui_prefs_v1';

const LEGACY_VOICE_MAP: Record<string, string> = {
  aria: 'aria-us',
  clara: 'clara-uk',
  maya: 'maya-warm',
  liam: 'liam-uk',
  noah: 'noah-us',
};

const VOICE_PREVIEW_SAMPLES: Record<string, string> = {
  'clara-uk': 'Hello, I am Clara. Let us practise crisp British pronunciation.',
  'aria-us': 'Hi, I am Aria. Ready to translate clearly for you.',
  'maya-warm': 'Hi there, I am Maya with a smooth and clear voice.',
  'liam-uk': 'Hello, I am Liam. I will read your translations clearly.',
  'noah-us': 'Hey, I am Noah. Let us explore words together.',
};

const POS_COLOR_MAP: Record<string, string> = {
  noun: 'text-blue-400 border-blue-500/30 bg-blue-500/10',
  verb: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  adjective: 'text-purple-400 border-purple-500/30 bg-purple-500/10',
  adverb: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
  preposition: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  pronoun: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
};

function getPosBadgeClass(pos: string): string {
  const lower = pos.toLowerCase();
  for (const key of Object.keys(POS_COLOR_MAP)) {
    if (lower.includes(key)) return POS_COLOR_MAP[key];
  }
  return 'text-[#43D5ED] border-[#293652] bg-[#18243D]/70';
}

async function apiPost<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const payload = JSON.stringify(body);
  const retryDelays = [550, 1300];
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal,
      });
      const text = await res.text();
      let data: unknown = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          // Transient 502/503/504 HTML gateway pages -> retry silently
          if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retryDelays.length) {
            await new Promise((r) => setTimeout(r, retryDelays[attempt]));
            continue;
          }
          if (!res.ok) throw new Error(`Server temporarily busy (${res.status}). Please try again.`);
          throw new Error('Server returned an unexpected response.');
        }
      }
      if (!res.ok) {
        if ((res.status === 502 || res.status === 503 || res.status === 504 || res.status === 429) && attempt < retryDelays.length) {
          await new Promise((r) => setTimeout(r, retryDelays[attempt]));
          continue;
        }
        const errMsg =
          data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
            ? (data as { error: string }).error
            : `Request failed with status ${res.status}.`;
        throw new Error(errMsg);
      }
      if (!data || typeof data !== 'object') {
        throw new Error('Server returned an empty response.');
      }
      return data as T;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      lastError = err instanceof Error ? err : new Error('Network request failed.');
      if (attempt < retryDelays.length && /Failed to fetch|network|502|503|504/i.test(lastError.message)) {
        await new Promise((r) => setTimeout(r, retryDelays[attempt]));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError || new Error('Request failed.');
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeTab, setActiveTab] = useState<
    'translate' | 'conversation' | 'dictionary' | 'vocabulary' | 'grammar' | 'wordfamily' | 'learning' | 'history'
  >(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('tab');
      const allowed = new Set([
        'translate',
        'conversation',
        'dictionary',
        'vocabulary',
        'grammar',
        'wordfamily',
        'learning',
        'history',
      ]);
      if (param && allowed.has(param)) {
        return param as
          | 'translate'
          | 'conversation'
          | 'dictionary'
          | 'vocabulary'
          | 'grammar'
          | 'wordfamily'
          | 'learning'
          | 'history';
      }
    } catch {
      // ignore URL errors
    }
    return 'translate';
  });

  // Accessibility & Performance Controls (Zero-Lag, High-Contrast, Font Scaler)
  const [zeroLagMode, setZeroLagMode] = useState<boolean>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}') as { zeroLagMode?: boolean };
      return Boolean(saved.zeroLagMode);
    } catch {
      return false;
    }
  });
  const [highContrastMode, setHighContrastMode] = useState<boolean>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}') as { highContrastMode?: boolean };
      return Boolean(saved.highContrastMode);
    } catch {
      return false;
    }
  });
  const [fontScale, setFontScale] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}') as { fontScale?: number };
      return typeof saved.fontScale === 'number' && saved.fontScale >= 0.85 && saved.fontScale <= 1.25
        ? saved.fontScale
        : 1;
    } catch {
      return 1;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('zero-lag-mode', zeroLagMode);
    root.classList.toggle('high-contrast-mode', highContrastMode);
    root.style.setProperty('--ui-font-scale', String(fontScale));
    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ zeroLagMode, highContrastMode, fontScale })
      );
    } catch {
      // Ignore storage errors
    }
  }, [zeroLagMode, highContrastMode, fontScale]);

  // Admin Brand & Custom Logo State (persisted in localStorage)
  const [adminOpen, setAdminOpen] = useState(false);
  const [brand, setBrand] = useState<BrandConfig>(() => {
    try {
      const saved = localStorage.getItem(BRAND_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as BrandConfig;
    } catch {
      // Ignore storage errors
    }
    return { name: 'Aurora3D', customLogoDataUrl: null, emblemVariant: 'prism' };
  });

  useEffect(() => {
    try {
      localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand));
    } catch {
      // Ignore quota errors
    }
  }, [brand]);

  // Selected TTS Voice Profile (3 Girl/Female + 2 Boy/Male — Initially Female 'clara-uk')
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(VOICE_STORAGE_KEY);
      if (saved) {
        const mapped = LEGACY_VOICE_MAP[saved] || saved;
        if (VOICE_PROFILES.some((v) => v.id === mapped)) return mapped;
      }
    } catch {
      // Ignore storage errors
    }
    return 'clara-uk';
  });

  useEffect(() => {
    try {
      localStorage.setItem(VOICE_STORAGE_KEY, selectedVoiceId);
    } catch {
      // Ignore storage errors
    }
  }, [selectedVoiceId]);

  const activeVoiceProfile = useMemo(
    () => VOICE_PROFILES.find((v) => v.id === selectedVoiceId) || VOICE_PROFILES[0],
    [selectedVoiceId]
  );

  // Universal Speech Engine (Browser native voice + Automatic Backend Gemini TTS for Bengali/All Languages + 0.65x Slow)
  const { speakingKey, loadingAudioKey, speakText, stopSpeech } = useSmartSpeech(selectedVoiceId);

  // Persistent instant caches (< 3ms repeat & seeded lookups across reloads)
  const quickCacheRef = useRef<PersistentFastCache<QuickTranslationResult>>(quickPersistentCache);
  const detailsCacheRef = useRef<PersistentFastCache<TranslationDetailsResult>>(detailsPersistentCache);
  const dictCacheRef = useRef<PersistentFastCache<RichDictionaryResult>>(dictPersistentCache);
  const grammarCacheRef = useRef<PersistentFastCache<GrammarResult>>(
    grammarPersistentCache as PersistentFastCache<GrammarResult>
  );
  const familyCacheRef = useRef<PersistentFastCache<WordFamilyTabResult>>(
    familyPersistentCache as PersistentFastCache<WordFamilyTabResult>
  );

  // ============================================================================
  // FIREBASE AUTH + DATABASE-BACKED SMART PHRASE MEMORY & VOCABULARY
  // ============================================================================
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [savedPhrases, setSavedPhrases] = useState<SavedPhraseRecord[]>(() => loadLocalPhrases());
  const [savedVocab, setSavedVocab] = useState<LocalVocabCard[]>(() => loadLocalSavedVocab());
  const [historySearch, setHistorySearch] = useState('');

  // Custom Flashcard Quick-Add Form State
  const [vocabFormOpen, setVocabFormOpen] = useState(false);
  const [newVocabWord, setNewVocabWord] = useState('');
  const [newVocabPos, setNewVocabPos] = useState('Noun');
  const [newVocabMeaning, setNewVocabMeaning] = useState('');
  const [newVocabExample, setNewVocabExample] = useState('');

  // Grammarly-style Live Spell & Grammar/POS Checker State
  const [writingAssist, setWritingAssist] = useState<WritingAssistResult | null>(null);
  const [writingAssistLoading, setWritingAssistLoading] = useState(false);
  const writingAssistCacheRef = useRef<Map<string, WritingAssistResult>>(new Map());
  const writingAssistAbortRef = useRef<AbortController | null>(null);

  const [grammarAssist, setGrammarAssist] = useState<WritingAssistResult | null>(null);
  const [grammarAssistLoading, setGrammarAssistLoading] = useState(false);
  const grammarAssistAbortRef = useRef<AbortController | null>(null);

  // Sync Firebase Auth & hydrate Cloud Firestore Memory when signed in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) return;

      setCloudSyncing(true);
      try {
        const [cloudPhrases, cloudVocab] = await Promise.all([
          fetchUserPhrases(nextUser.uid),
          fetchSavedVocabFromDb(nextUser.uid),
        ]);

        setSavedPhrases((local) => {
          const map = new Map<string, SavedPhraseRecord>();
          for (const item of [...cloudPhrases, ...local]) {
            const key = (item.normalizedText || item.text).trim().toLowerCase();
            if (!key) continue;
            const prev = map.get(key);
            if (!prev || item.updatedAtMs > prev.updatedAtMs) {
              map.set(key, {
                ...item,
                usageCount: Math.max(item.usageCount || 1, prev?.usageCount || 1),
              });
            }
          }
          const merged = Array.from(map.values())
            .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
            .slice(0, 150);
          persistLocalPhrases(merged);
          return merged;
        });

        setSavedVocab((local) => {
          const map = new Map<string, LocalVocabCard>();
          for (const c of cloudVocab) {
            map.set(c.word.toLowerCase(), {
              id: c.id,
              word: c.word,
              pos: c.pos,
              meaning: c.meaning,
              example: c.example,
              isUserSaved: true,
            });
          }
          for (const c of local) {
            if (!map.has(c.word.toLowerCase())) {
              map.set(c.word.toLowerCase(), { ...c, isUserSaved: true });
            }
          }
          const merged = Array.from(map.values()).slice(0, 100);
          persistLocalSavedVocab(merged);
          return merged;
        });
      } catch {
        // Non-blocking fallback to local memory if offline
      } finally {
        setCloudSyncing(false);
      }
    });
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthMessage(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!/popup-closed|cancelled/i.test(msg)) {
        setAuthMessage('Could not sign in right now. Please allow popups and try again.');
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
    } catch {
      // Ignore signout errors
    }
  };

  // Record every meaningful phrase/word the user types into Local + Cloud Firestore Memory
  const recordSavedPhrase = useCallback(
    (entry: {
      text: string;
      translatedText: string;
      englishText?: string;
      bengaliText?: string;
      sourceLang: string;
      targetLang: string;
      entryType: SavedPhraseRecord['entryType'];
      isBanglish?: boolean;
    }) => {
      const cleaned = entry.text.trim();
      if (cleaned.length < 2) return;
      const normalized = cleaned.toLowerCase();

      let existingMatch: SavedPhraseRecord | undefined;
      setSavedPhrases((prev) => {
        existingMatch = prev.find((p) => (p.normalizedText || p.text).toLowerCase() === normalized);
        const docId =
          existingMatch?.id ||
          (user ? makeSafeDocId(`p_${user.uid.slice(0, 10)}`, normalized) : makeSafeDocId('local', normalized));
        const nextRecord: SavedPhraseRecord = {
          id: docId,
          text: cleaned.slice(0, 500),
          normalizedText: normalized.slice(0, 500),
          translatedText: (entry.translatedText || '').slice(0, 1000),
          englishText: (entry.englishText || '').slice(0, 1000),
          bengaliText: (entry.bengaliText || '').slice(0, 1000),
          sourceLang: entry.sourceLang,
          targetLang: entry.targetLang,
          entryType: entry.entryType,
          isBanglish: Boolean(entry.isBanglish),
          usageCount: (existingMatch?.usageCount || 0) + 1,
          updatedAtMs: Date.now(),
        };
        const updated = [nextRecord, ...prev.filter((p) => (p.normalizedText || p.text).toLowerCase() !== normalized)].slice(
          0,
          150
        );
        persistLocalPhrases(updated);
        return updated;
      });

      if (user && user.emailVerified) {
        saveUserPhraseToDb(
          user.uid,
          {
            text: cleaned,
            normalizedText: normalized,
            translatedText: entry.translatedText || '',
            englishText: entry.englishText || '',
            bengaliText: entry.bengaliText || '',
            sourceLang: entry.sourceLang,
            targetLang: entry.targetLang,
            entryType: entry.entryType,
            isBanglish: Boolean(entry.isBanglish),
            usageCount: existingMatch?.usageCount || 0,
          },
          existingMatch
        ).catch(() => {
          // Local memory already preserved
        });
      }
    },
    [user]
  );

  const handleDeletePhrase = useCallback(
    (item: SavedPhraseRecord) => {
      setSavedPhrases((prev) => {
        const next = prev.filter((p) => p.id !== item.id && p.normalizedText !== item.normalizedText);
        persistLocalPhrases(next);
        return next;
      });
      if (user && user.emailVerified && item.id.startsWith('p_')) {
        deleteUserPhraseFromDb(item.id).catch(() => {
          // Ignore if already removed
        });
      }
    },
    [user]
  );

  const isWordSavedInVocab = useCallback(
    (word: string) => {
      const target = word.trim().toLowerCase();
      if (!target) return false;
      return savedVocab.some((c) => c.word.trim().toLowerCase() === target);
    },
    [savedVocab]
  );

  const handleSaveVocabCard = useCallback(
    (card: { word: string; pos: string; meaning: string; example: string }) => {
      const cleanedWord = card.word.trim();
      if (!cleanedWord || isWordSavedInVocab(cleanedWord)) return;

      const docId = user
        ? makeSafeDocId(`v_${user.uid.slice(0, 10)}`, cleanedWord)
        : makeSafeDocId('lv', cleanedWord);

      const newCard: LocalVocabCard = {
        id: docId,
        word: cleanedWord,
        pos: card.pos || 'Word',
        meaning: card.meaning || '',
        example: card.example || '',
        isUserSaved: true,
      };

      setSavedVocab((prev) => {
        const next = [newCard, ...prev.filter((c) => c.word.toLowerCase() !== cleanedWord.toLowerCase())].slice(0, 100);
        persistLocalSavedVocab(next);
        return next;
      });

      if (user && user.emailVerified) {
        saveVocabCardToDb(user.uid, card).catch(() => {
          // Local card already saved
        });
      }
    },
    [user, isWordSavedInVocab]
  );

  const handleDeleteVocabCard = useCallback(
    (card: LocalVocabCard) => {
      setSavedVocab((prev) => {
        const next = prev.filter((c) => c.id !== card.id && c.word.toLowerCase() !== card.word.toLowerCase());
        persistLocalSavedVocab(next);
        return next;
      });
      if (user && user.emailVerified && card.id.startsWith('v_')) {
        deleteVocabCardFromDb(card.id).catch(() => {
          // Ignore if already deleted
        });
      }
    },
    [user]
  );

  // Surgical replacement helper for Grammarly-style click-to-fix suggestions
  const applySurgicalFix = useCallback(
    (current: string, original: string, replacement: string, indexOffset?: number): string => {
      if (
        typeof indexOffset === 'number' &&
        indexOffset >= 0 &&
        current.slice(indexOffset, indexOffset + original.length).toLowerCase() === original.toLowerCase()
      ) {
        return current.slice(0, indexOffset) + replacement + current.slice(indexOffset + original.length);
      }
      const idx = current.toLowerCase().indexOf(original.toLowerCase());
      if (idx === -1) return current;
      return current.slice(0, idx) + replacement + current.slice(idx + original.length);
    },
    []
  );

  // Translation State (Two-Stage Progressive + 2050 Spatial Features)
  const [sourceText, setSourceText] = useState('');
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('bn');
  const [contextScene, setContextScene] = useState<ContextSceneId>('Everyday');
  const [activeTone, setActiveTone] = useState<ToneVariantKey>('standard');
  const [xrayFlipped, setXrayFlipped] = useState(false);
  const [micLangMode, setMicLangMode] = useState<'auto' | 'en-US' | 'bn-BD'>('auto');
  const [langPickerMode, setLangPickerMode] = useState<null | 'source' | 'target' | 'f2fA' | 'f2fB'>(null);
  const [f2fLangA, setF2fLangA] = useState('bn');
  const [f2fLangB, setF2fLangB] = useState('en');
  const [coachOpen, setCoachOpen] = useState(false);
  const [familyViewMode, setFamilyViewMode] = useState<'galaxy' | 'grid'>('galaxy');

  // Multimodal Drop-to-Prism Vision OCR & Audio Clip Fallback State
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionSummaryBn, setVisionSummaryBn] = useState<string | null>(null);
  const [isDragOverPrism, setIsDragOverPrism] = useState(false);
  const [sttUploading, setSttUploading] = useState(false);
  const visionFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const [quickLoading, setQuickLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [translationResult, setTranslationResult] = useState<RichTranslationResult | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [showTranslateSuggestions, setShowTranslateSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);

  const translateAbortRef = useRef<AbortController | null>(null);
  const detailsDelayTimerRef = useRef<number | null>(null);
  const lastTranslatedKeyRef = useRef<string>('');
  const skipWritingCheckTextRef = useRef<string | null>(null);
  const skipAutoTranslateTextRef = useRef<string | null>(null);
  const skipGrammarAssistTextRef = useRef<string | null>(null);
  const skipGrammarAnalyzeTextRef = useRef<string | null>(null);
  const storiesSectionRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const [wordTrail, setWordTrail] = useState<string[]>([]);

  // Dictionary State (Auto-search)
  const [dictQuery, setDictQuery] = useState('nice');
  const [dictLoading, setDictLoading] = useState(false);
  const [dictResult, setDictResult] = useState<RichDictionaryResult | null>(null);
  const [dictError, setDictError] = useState<string | null>(null);
  const [showDictSuggestions, setShowDictSuggestions] = useState(false);
  const dictAbortRef = useRef<AbortController | null>(null);

  // Grammar State (Auto-analyze)
  const [grammarInput, setGrammarInput] = useState('I am a student learning English every day.');
  const [grammarLoading, setGrammarLoading] = useState(false);
  const [grammarResult, setGrammarResult] = useState<GrammarResult | null>(null);
  const [grammarError, setGrammarError] = useState<string | null>(null);
  const grammarAbortRef = useRef<AbortController | null>(null);

  // Word Family Tab State (Auto-generate)
  const [familyRoot, setFamilyRoot] = useState('work');
  const [familyData, setFamilyData] = useState<WordFamilyTabResult | null>(null);
  const [familyLoading, setFamilyLoading] = useState(false);
  const [familyError, setFamilyError] = useState<string | null>(null);
  const [showFamilySuggestions, setShowFamilySuggestions] = useState(false);
  const familyAbortRef = useRef<AbortController | null>(null);

  // Vocabulary Flashcards State (User's Saved DB Cards + Curated Starter Deck)
  const [vocabFilter, setVocabFilter] = useState('');
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const starterFlashcards = useMemo<LocalVocabCard[]>(
    () => [
      { id: 'st-nice', word: 'Nice', pos: 'Adjective', meaning: 'চমৎকার / মনোরম / দয়ালু', example: 'It is a nice day for a walk in the park.' },
      { id: 'st-walk', word: 'Walk', pos: 'Verb', meaning: 'হাঁটা / পদচারণা করা', example: 'I walk to the park every morning.' },
      { id: 'st-resilient', word: 'Resilient', pos: 'Adjective', meaning: 'স্থিতিস্থাপক, ঘুরে দাঁড়াতে সক্ষম', example: 'She is a resilient leader.' },
      { id: 'st-pragmatic', word: 'Pragmatic', pos: 'Adjective', meaning: 'বাস্তববাদী, প্রায়োগিক', example: 'We need a pragmatic solution.' },
      { id: 'st-meticulous', word: 'Meticulous', pos: 'Adjective', meaning: 'অতি সতর্ক, নিখুঁত', example: 'He is meticulous in his research.' },
      { id: 'st-eloquent', word: 'Eloquent', pos: 'Adjective', meaning: 'বাগ্মী, সাবলীল বক্তা', example: 'Her speech was deeply eloquent.' },
      { id: 'st-beautify', word: 'Beautify', pos: 'Verb', meaning: 'সুন্দর করা, সাজানো', example: 'Volunteers planted trees to beautify the park.' },
      { id: 'st-workable', word: 'Workable', pos: 'Adjective', meaning: 'কার্যকর, বাস্তবায়নযোগ্য', example: 'They agreed on a workable plan.' },
    ],
    []
  );
  const allFlashcards = useMemo(() => {
    const savedWords = new Set(savedVocab.map((c) => c.word.toLowerCase()));
    return [...savedVocab, ...starterFlashcards.filter((c) => !savedWords.has(c.word.toLowerCase()))];
  }, [savedVocab, starterFlashcards]);

  const filteredFlashcards = useMemo(() => {
    const q = vocabFilter.trim().toLowerCase();
    if (!q) return allFlashcards;
    return allFlashcards.filter(
      (c) => c.word.toLowerCase().includes(q) || c.meaning.includes(q) || c.pos.toLowerCase().includes(q)
    );
  }, [vocabFilter, allFlashcards]);

  useEffect(() => {
    setFlashcardIndex(0);
    setIsFlipped(false);
  }, [vocabFilter, savedVocab.length]);

  // Quiz State (6 curated questions with instant feedback)
  const [quizStarted, setQuizStarted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [quizQuestionIdx, setQuizQuestionIdx] = useState(0);
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [quizChecked, setQuizChecked] = useState(false);
  const quizQuestions = [
    {
      topic: 'Verb Forms (V1–V5)',
      q: 'What is the past participle (V3) of "write"?',
      options: ['Wrote', 'Written', 'Writing', 'Writes'],
      correct: 1,
      explain: 'Write (V1) → Wrote (V2) → Written (V3). Example: "She has written a letter."',
    },
    {
      topic: 'Banglish → English',
      q: 'Which is the exact English for "ami ekjon student"?',
      options: ['I are a student.', 'I am a student.', 'Me is student.', 'I have student.'],
      correct: 1,
      explain: '"Ami" = I, "ekjon" = a, and "I" always takes "am" in present simple.',
    },
    {
      topic: 'Grammar Fix',
      q: 'Choose the grammatically correct sentence:',
      options: ['She go to school daily.', 'She going to school daily.', 'She goes to school daily.', 'She gone to school daily.'],
      correct: 2,
      explain: 'Third-person singular ("She") takes the V5 (-s/-es) form: "goes".',
    },
    {
      topic: 'Parts of Speech',
      q: 'What part of speech is "beautifully" in "She sings beautifully"?',
      options: ['Noun', 'Adjective', 'Verb', 'Adverb'],
      correct: 3,
      explain: '"Beautifully" describes how she sings (modifies the verb), so it is an Adverb.',
    },
    {
      topic: 'Prepositions',
      q: 'What part of speech is "in" in "a walk in the park"?',
      options: ['Noun', 'Verb', 'Preposition', 'Adjective'],
      correct: 2,
      explain: '"In" shows location/relationship before the noun phrase "the park".',
    },
    {
      topic: 'Synonyms',
      q: 'Select the closest synonym of "Resilient":',
      options: ['Fragile', 'Adaptable & Strong', 'Harsh', 'Temporary'],
      correct: 1,
      explain: '"Resilient" means able to recover quickly and stay strong after challenges.',
    },
  ];

  // Unified Instant Autocomplete (Saved DB Phrase Memory FIRST + Instant Dictionary Matches)
  const unifiedTranslateSuggestions = useMemo(() => {
    const items: Array<{
      kind: 'saved' | 'dict';
      text: string;
      hint: string;
      meta: string;
      isBanglish?: boolean;
    }> = [];

    const matchedSaved = matchSavedPhrases(sourceText, savedPhrases, 4);
    const seen = new Set<string>();
    for (const p of matchedSaved) {
      const k = p.text.trim().toLowerCase();
      seen.add(k);
      items.push({
        kind: 'saved',
        text: p.text,
        hint: p.isBanglish && p.bengaliText ? `${p.bengaliText} · ${p.englishText || ''}` : p.translatedText,
        meta: p.isBanglish ? 'Banglish Memory' : p.usageCount > 1 ? `Saved · ${p.usageCount}×` : 'Saved Memory',
        isBanglish: p.isBanglish,
      });
    }

    if ((sourceLang === 'en' || sourceLang === 'auto') && sourceText.trim().length > 0) {
      const dictMatches = getInstantWordSuggestions(sourceText, 5);
      for (const d of dictMatches) {
        if (seen.has(d.word.toLowerCase())) continue;
        seen.add(d.word.toLowerCase());
        items.push({
          kind: 'dict',
          text: d.word,
          hint: d.bnHint,
          meta: d.matchType === 'related' ? 'Related' : d.pos,
        });
      }
    }

    return items.slice(0, 8);
  }, [sourceText, sourceLang, savedPhrases]);

  const dictSuggestions = useMemo(() => getInstantWordSuggestions(dictQuery, 6), [dictQuery]);
  const familySuggestions = useMemo(() => getInstantWordSuggestions(familyRoot, 6), [familyRoot]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return savedPhrases;
    return savedPhrases.filter(
      (item) =>
        item.text.toLowerCase().includes(q) ||
        item.translatedText.toLowerCase().includes(q) ||
        (item.englishText || '').toLowerCase().includes(q) ||
        (item.bengaliText || '').toLowerCase().includes(q)
    );
  }, [savedPhrases, historySearch]);

  // Sync dark mode class on html
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // ============================================================================
  // LIVE GRAMMARLY-STYLE SPELL + GRAMMAR/POS + BANGLISH ASSIST (TRANSLATE INPUT)
  // ============================================================================
  useEffect(() => {
    const cleaned = sourceText.trim();
    if (cleaned.length < 3 || /^[\u0980-\u09FF\s.,!?'"-]+$/.test(cleaned)) {
      skipWritingCheckTextRef.current = null;
      writingAssistAbortRef.current?.abort();
      setWritingAssist(null);
      setWritingAssistLoading(false);
      return;
    }

    const cacheKey = cleaned.toLowerCase();
    if (skipWritingCheckTextRef.current === cacheKey) {
      writingAssistAbortRef.current?.abort();
      setWritingAssistLoading(false);
      return;
    }
    skipWritingCheckTextRef.current = null;

    const cached = writingAssistCacheRef.current.get(cacheKey);
    if (cached) {
      setWritingAssist(cached);
      setWritingAssistLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      writingAssistAbortRef.current?.abort();
      const controller = new AbortController();
      writingAssistAbortRef.current = controller;
      setWritingAssistLoading(true);

      apiPost<WritingAssistResult>('/api/writing-assist', { text: cleaned }, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          writingAssistCacheRef.current.set(cacheKey, data);
          setWritingAssist(data);
        })
        .catch(() => {
          // Silently ignore transient writing-assist errors so translation stays uninterrupted
        })
        .finally(() => {
          if (!controller.signal.aborted) setWritingAssistLoading(false);
        });
    }, 620);

    return () => window.clearTimeout(timer);
  }, [sourceText]);

  // Live Grammarly-style red-word checker inside Grammar tab too
  useEffect(() => {
    if (activeTab !== 'grammar') return;
    const cleaned = grammarInput.trim();
    if (cleaned.length < 3) {
      skipGrammarAssistTextRef.current = null;
      grammarAssistAbortRef.current?.abort();
      setGrammarAssist(null);
      setGrammarAssistLoading(false);
      return;
    }

    const cacheKey = cleaned.toLowerCase();
    if (skipGrammarAssistTextRef.current === cacheKey) {
      grammarAssistAbortRef.current?.abort();
      setGrammarAssistLoading(false);
      return;
    }
    skipGrammarAssistTextRef.current = null;

    const cached = writingAssistCacheRef.current.get(cacheKey);
    if (cached) {
      setGrammarAssist(cached);
      setGrammarAssistLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      grammarAssistAbortRef.current?.abort();
      const controller = new AbortController();
      grammarAssistAbortRef.current = controller;
      setGrammarAssistLoading(true);

      apiPost<WritingAssistResult>('/api/writing-assist', { text: cleaned }, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          writingAssistCacheRef.current.set(cacheKey, data);
          setGrammarAssist(data);
        })
        .catch(() => {
          // Non-blocking
        })
        .finally(() => {
          if (!controller.signal.aborted) setGrammarAssistLoading(false);
        });
    }, 580);

    return () => window.clearTimeout(timer);
  }, [grammarInput, activeTab]);

  // ============================================================================
  // PROGRESSIVE TWO-STAGE TRANSLATION (2050 Auto-Detect + Context Scene + Banglish)
  // ============================================================================
  const executeTranslation = useCallback(
    async (
      textToTranslate: string,
      src: string,
      tgt: string,
      force = false,
      silent = false,
      sceneOverride?: ContextSceneId
    ) => {
      const cleaned = textToTranslate.trim();
      const activeScene = sceneOverride ?? contextScene;
      if (!cleaned) {
        translateAbortRef.current?.abort();
        setTranslationResult(null);
        setTranslationError(null);
        setDetailsError(null);
        setQuickLoading(false);
        setDetailsLoading(false);
        lastTranslatedKeyRef.current = '';
        return;
      }

      const key = `v3::${src}::${tgt}::${activeScene.toLowerCase()}::${cleaned.toLowerCase()}`;
      const detailsKey = `${src}::${tgt}::${cleaned.toLowerCase()}`;
      const detailsCacheKey = `v4::${detailsKey}`;
      if (!force && lastTranslatedKeyRef.current === key) return;

      translateAbortRef.current?.abort();
      const controller = new AbortController();
      translateAbortRef.current = controller;

      if (!silent) {
        setTranslationError(null);
        setDetailsError(null);
        setActiveTone('standard');
        setXrayFlipped(false);
      }

      // Instant client cache hit?
      const cachedQuick = quickCacheRef.current.get(key);
      const cachedDetails = detailsCacheRef.current.get(detailsCacheKey);
      if (cachedQuick && cachedDetails) {
        lastTranslatedKeyRef.current = key;
        setTranslationResult({ ...cachedQuick, details: cachedDetails });
        setQuickLoading(false);
        setDetailsLoading(false);
        recordSavedPhrase({
          text: cleaned,
          translatedText: cachedQuick.translatedText,
          englishText: cachedQuick.exactEnglish || ((src === 'en' || cachedQuick.detectedSourceLang === 'en') && !cachedQuick.isBanglish ? cleaned : ''),
          bengaliText: cachedQuick.exactBengali || (tgt === 'bn' ? cachedQuick.translatedText : ''),
          sourceLang: cachedQuick.detectedSourceLang || src,
          targetLang: tgt,
          entryType: cachedQuick.isBanglish ? 'Banglish' : 'Translation',
          isBanglish: cachedQuick.isBanglish,
        });
        return;
      }

      if (!silent) {
        setQuickLoading(!cachedQuick);
        setDetailsLoading(!cachedDetails);

        if (cachedQuick) {
          setTranslationResult({ ...cachedQuick, details: cachedDetails ?? null });
        } else {
          setTranslationResult((prev) => (prev ? { ...prev, details: null } : null));
        }
      }

      if (detailsDelayTimerRef.current !== null) {
        window.clearTimeout(detailsDelayTimerRef.current);
        detailsDelayTimerRef.current = null;
      }

      const quickPromise = cachedQuick
        ? Promise.resolve(cachedQuick)
        : apiPost<QuickTranslationResult>(
            '/api/translate/quick',
            { text: cleaned, sourceLang: src, targetLang: tgt, contextScene: activeScene },
            controller.signal
          );

      const detailsPromise = cachedDetails
        ? Promise.resolve(cachedDetails)
        : new Promise<TranslationDetailsResult>((resolve, reject) => {
            detailsDelayTimerRef.current = window.setTimeout(() => {
              detailsDelayTimerRef.current = null;
              if (controller.signal.aborted) {
                reject(new DOMException('Aborted', 'AbortError'));
                return;
              }
              apiPost<TranslationDetailsResult>(
                '/api/translate/details',
                { text: cleaned, sourceLang: src, targetLang: tgt },
                controller.signal
              )
                .then(resolve)
                .catch(reject);
            }, 260);
          });

      quickPromise
        .then((quickData) => {
          if (controller.signal.aborted) return;
          quickCacheRef.current.set(key, quickData);
          lastTranslatedKeyRef.current = key;
          const readyDetails = detailsCacheRef.current.get(detailsCacheKey) ?? null;
          setTranslationResult((prev) => ({
            ...quickData,
            details: readyDetails ?? (silent ? prev?.details ?? null : null),
          }));
          setQuickLoading(false);
          setWordTrail((prev) => {
            const withoutDup = prev.filter((w) => w.toLowerCase() !== cleaned.toLowerCase());
            return [cleaned, ...withoutDup].slice(0, 8);
          });
          recordSavedPhrase({
            text: cleaned,
            translatedText: quickData.translatedText,
            englishText: quickData.exactEnglish || ((src === 'en' || quickData.detectedSourceLang === 'en') && !quickData.isBanglish ? cleaned : ''),
            bengaliText: quickData.exactBengali || (tgt === 'bn' ? quickData.translatedText : ''),
            sourceLang: quickData.detectedSourceLang || src,
            targetLang: tgt,
            entryType: quickData.isBanglish ? 'Banglish' : 'Translation',
            isBanglish: quickData.isBanglish,
          });
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (!silent) {
            setTranslationError(err instanceof Error ? err.message : 'Translation failed.');
          }
          setQuickLoading(false);
        });

      detailsPromise
        .then((detailsData) => {
          if (controller.signal.aborted) return;
          const stampedDetails: TranslationDetailsResult = { ...detailsData, requestKey: detailsKey };
          detailsCacheRef.current.set(detailsCacheKey, stampedDetails);
          setTranslationResult((prev) => {
            if (!prev) return prev;
            const prevKey = `${prev.sourceLang}::${prev.targetLang}::${prev.inputText.trim().toLowerCase()}`;
            if (prevKey !== detailsKey) return prev;
            return { ...prev, details: stampedDetails };
          });
          setDetailsLoading(false);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (!silent) {
            setDetailsError(err instanceof Error ? err.message : 'Could not load full word details.');
          }
          setDetailsLoading(false);
        });
    },
    [recordSavedPhrase, contextScene]
  );

  // Auto-translate while typing (0ms instant if cached, 520ms smart debounce)
  useEffect(() => {
    const cleaned = sourceText.trim();
    if (!cleaned) {
      skipAutoTranslateTextRef.current = null;
      translateAbortRef.current?.abort();
      if (detailsDelayTimerRef.current !== null) {
        window.clearTimeout(detailsDelayTimerRef.current);
        detailsDelayTimerRef.current = null;
      }
      setTranslationResult(null);
      setTranslationError(null);
      setQuickLoading(false);
      setDetailsLoading(false);
      lastTranslatedKeyRef.current = '';
      return;
    }

    const cleanedLower = cleaned.toLowerCase();
    if (skipAutoTranslateTextRef.current === cleanedLower) {
      return;
    }
    skipAutoTranslateTextRef.current = null;

    const key = `v3::${sourceLang}::${targetLang}::${contextScene.toLowerCase()}::${cleanedLower}`;
    if (quickCacheRef.current.has(key)) {
      executeTranslation(cleaned, sourceLang, targetLang, false, false, contextScene);
      return;
    }

    const timer = window.setTimeout(() => {
      executeTranslation(cleaned, sourceLang, targetLang, false, false, contextScene);
    }, 520);

    return () => window.clearTimeout(timer);
  }, [sourceText, sourceLang, targetLang, contextScene, executeTranslation]);

  const handleSelectWordForTranslation = (word: string) => {
    const cleaned = word.trim();
    if (!cleaned) return;
    setShowTranslateSuggestions(false);
    setActiveSuggestionIdx(-1);
    setActiveTab('translate');
    setSourceText(cleaned);
    executeTranslation(cleaned, sourceLang, targetLang, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwapLanguages = useCallback(() => {
    const resolvedCurrentSource =
      sourceLang === 'auto' ? translationResult?.detectedSourceLang || 'en' : sourceLang;
    const nextSource = targetLang;
    const nextTarget = resolvedCurrentSource === targetLang ? 'en' : resolvedCurrentSource;
    const nextText = translationResult?.translatedText || sourceText;
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    recordRecentLanguage(nextSource);
    recordRecentLanguage(nextTarget);
    if (nextText) setSourceText(nextText);
  }, [sourceLang, targetLang, translationResult, sourceText]);

  const resolvedMicLang = useMemo(() => {
    if (micLangMode === 'bn-BD') return 'bn-BD';
    if (micLangMode === 'en-US') return 'en-US';
    if (sourceLang === 'bn') return 'bn-BD';
    if (sourceLang === 'auto') {
      return translationResult?.detectedSourceLang
        ? getSpeechCodeForLang(translationResult.detectedSourceLang)
        : 'en-US';
    }
    return getSpeechCodeForLang(sourceLang);
  }, [micLangMode, sourceLang, translationResult?.detectedSourceLang]);

  const cycleMicLangMode = () => {
    setMicLangMode((prev) => (prev === 'auto' ? 'bn-BD' : prev === 'bn-BD' ? 'en-US' : 'auto'));
  };

  // Voice Input with Live Animated Waveform + Explicit Bengali (bn-BD) + Backend Gemini STT Fallback
  const stopVoiceInput = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore recorder errors
    }
    recognitionRef.current = null;
    mediaRecorderRef.current = null;
    setIsListening(false);
  }, []);

  const transcribeAudioBlobToSource = useCallback(
    async (blob: Blob) => {
      setSttUploading(true);
      setVoiceFeedback(null);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read audio file.'));
          reader.readAsDataURL(blob);
        });
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const res = await apiPost<{ transcript: string }>('/api/stt', {
          audioBase64: base64,
          mimeType: blob.type || 'audio/webm',
          langHint: resolvedMicLang,
        });
        if (res.transcript?.trim()) {
          const cleaned = res.transcript.trim();
          setSourceText(cleaned);
          setLiveTranscript(cleaned);
          executeTranslation(cleaned, sourceLang, targetLang, true);
        } else {
          setVoiceFeedback('Could not detect speech in audio clip. Try speaking a bit louder.');
        }
      } catch (err) {
        setVoiceFeedback(err instanceof Error ? err.message : 'Audio transcription failed.');
      } finally {
        setSttUploading(false);
      }
    },
    [resolvedMicLang, executeTranslation, sourceLang, targetLang]
  );

  const startMediaRecorderFallback = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceFeedback('Direct mic unavailable here — use the Upload Audio button beside the mic for instant AI speech transcription.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      setIsListening(true);
      setLiveTranscript('Recording voice clip (click Stop to transcribe)...');
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsListening(false);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 200) {
          void transcribeAudioBlobToSource(blob);
        }
      };
      recorder.start();
    } catch {
      setIsListening(false);
      setVoiceFeedback('Browser mic blocked inside iframe — click the Audio Upload icon beside Mic to transcribe any voice clip!');
    }
  }, [transcribeAudioBlobToSource]);

  const handleVoiceInput = useCallback(() => {
    setVoiceFeedback(null);
    if (isListening) {
      stopVoiceInput();
      return;
    }

    stopSpeech();

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      void startMediaRecorderFallback();
      return;
    }

    try {
      const recognition = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        maxAlternatives: number;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onresult: ((e: {
          results: ArrayLike<{ isFinal?: boolean; 0?: { transcript: string } }>;
        }) => void) | null;
        start: () => void;
        stop: () => void;
        abort?: () => void;
      };

      recognition.lang = resolvedMicLang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognitionRef.current = recognition;
      setLiveTranscript('');
      setIsListening(true);

      let latestTranscript = '';

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceFeedback(null);
      };

      recognition.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const chunk = event.results[i]?.[0]?.transcript || '';
          combined += chunk;
          if (event.results[i]?.isFinal) hasFinal = true;
        }
        const cleaned = combined.trim();
        if (cleaned) {
          latestTranscript = cleaned;
          setLiveTranscript(cleaned);
          setSourceText(cleaned);
          if (hasFinal) {
            executeTranslation(cleaned, sourceLang, targetLang, true);
          }
        }
      };

      recognition.onerror = (event) => {
        const code = event?.error || '';
        setIsListening(false);
        recognitionRef.current = null;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          void startMediaRecorderFallback();
        } else if (code === 'no-speech') {
          setVoiceFeedback(`No speech detected (${resolvedMicLang}). Tap mic and speak clearly.`);
        } else if (code !== 'aborted') {
          void startMediaRecorderFallback();
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        if (latestTranscript) {
          executeTranslation(latestTranscript, sourceLang, targetLang, true);
        }
      };

      recognition.start();
    } catch {
      setIsListening(false);
      void startMediaRecorderFallback();
    }
  }, [isListening, stopVoiceInput, stopSpeech, resolvedMicLang, executeTranslation, sourceLang, targetLang, startMediaRecorderFallback]);

  // Drop-to-Prism Multimodal Image & Document OCR Translation (/api/translate/vision)
  const handleVisionImageFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file || !file.type.startsWith('image/')) return;
      setVisionLoading(true);
      setVisionSummaryBn(null);
      setTranslationError(null);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read image.'));
          reader.readAsDataURL(file);
        });
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const data = await apiPost<VisionTranslateResult>('/api/translate/vision', {
          imageBase64: base64,
          mimeType: file.type,
          targetLang,
        });
        if (data.extractedText?.trim()) {
          setSourceText(data.extractedText.trim());
          setVisionSummaryBn(
            data.contextSummaryBn ||
              `Detected ${data.detectedLangName || 'text'} from image → translated automatically.`
          );
          executeTranslation(data.extractedText.trim(), sourceLang, targetLang, true);
        } else {
          setTranslationError('No readable text detected in that image. Try a clearer photo.');
        }
      } catch (err) {
        setTranslationError(err instanceof Error ? err.message : 'Image translation failed.');
      } finally {
        setVisionLoading(false);
      }
    },
    [targetLang, sourceLang, executeTranslation]
  );

  // ============================================================================
  // AUTO-LOOKUP DICTIONARY (ZERO CLICK NEEDED)
  // ============================================================================
  const runDictionaryLookup = useCallback(async (word: string) => {
    const q = word.trim();
    if (!q) {
      setDictResult(null);
      setDictError(null);
      return;
    }
    const cacheKey = `v2::${q.toLowerCase()}`;
    const cached = dictCacheRef.current.get(cacheKey);
    if (cached) {
      setDictResult(cached);
      setDictLoading(false);
      setDictError(null);
      return;
    }

    dictAbortRef.current?.abort();
    const controller = new AbortController();
    dictAbortRef.current = controller;

    setDictLoading(true);
    setDictError(null);
    try {
      const data = await apiPost<RichDictionaryResult>('/api/dictionary', { word: q }, controller.signal);
      if (controller.signal.aborted) return;
      dictCacheRef.current.set(cacheKey, data);
      setDictResult(data);
      recordSavedPhrase({
        text: q,
        translatedText: data.banglaMeaning || '',
        englishText: q,
        bengaliText: data.banglaMeaning || '',
        sourceLang: 'en',
        targetLang: 'bn',
        entryType: 'Dictionary',
        isBanglish: false,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setDictError(err instanceof Error ? err.message : 'Dictionary lookup failed.');
    } finally {
      if (!controller.signal.aborted) setDictLoading(false);
    }
  }, [recordSavedPhrase]);

  useEffect(() => {
    if (activeTab !== 'dictionary') return;
    const q = dictQuery.trim();
    if (!q) {
      setDictResult(null);
      return;
    }
    if (dictCacheRef.current.has(`v2::${q.toLowerCase()}`)) {
      runDictionaryLookup(q);
      return;
    }
    const timer = window.setTimeout(() => {
      runDictionaryLookup(q);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [dictQuery, activeTab, runDictionaryLookup]);

  // ============================================================================
  // AUTO-ANALYZE GRAMMAR (ZERO CLICK NEEDED)
  // ============================================================================
  const runGrammarAnalyze = useCallback(async (sentence: string, silent = false) => {
    const q = sentence.trim();
    if (!q) {
      setGrammarResult(null);
      setGrammarError(null);
      return;
    }
    const cacheKey = q.toLowerCase();
    const cached = grammarCacheRef.current.get(cacheKey);
    if (cached) {
      setGrammarResult(cached);
      setGrammarLoading(false);
      setGrammarError(null);
      return;
    }

    grammarAbortRef.current?.abort();
    const controller = new AbortController();
    grammarAbortRef.current = controller;

    if (!silent) {
      setGrammarLoading(true);
      setGrammarError(null);
    }
    try {
      const data = await apiPost<GrammarResult>('/api/grammar', { sentence: q }, controller.signal);
      if (controller.signal.aborted) return;
      grammarCacheRef.current.set(cacheKey, data);
      setGrammarResult(data);
      recordSavedPhrase({
        text: q,
        translatedText: data.banglaTranslation || data.corrected || '',
        englishText: data.corrected || q,
        bengaliText: data.banglaTranslation || '',
        sourceLang: 'en',
        targetLang: 'bn',
        entryType: 'Grammar',
        isBanglish: false,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!silent) {
        setGrammarError(err instanceof Error ? err.message : 'Grammar analysis failed.');
      }
    } finally {
      if (!controller.signal.aborted) setGrammarLoading(false);
    }
  }, [recordSavedPhrase]);

  useEffect(() => {
    if (activeTab !== 'grammar') return;
    const q = grammarInput.trim();
    if (!q) {
      skipGrammarAnalyzeTextRef.current = null;
      setGrammarResult(null);
      return;
    }
    const cleanedLower = q.toLowerCase();
    if (skipGrammarAnalyzeTextRef.current === cleanedLower) {
      return;
    }
    skipGrammarAnalyzeTextRef.current = null;

    if (grammarCacheRef.current.has(cleanedLower)) {
      runGrammarAnalyze(q);
      return;
    }
    const timer = window.setTimeout(() => {
      runGrammarAnalyze(q);
    }, 620);
    return () => window.clearTimeout(timer);
  }, [grammarInput, activeTab, runGrammarAnalyze]);

  // ============================================================================
  // AUTO-GENERATE WORD FAMILY (ZERO CLICK NEEDED)
  // ============================================================================
  const runWordFamily = useCallback(async (root: string) => {
    const q = root.trim();
    if (!q) {
      setFamilyData(null);
      setFamilyError(null);
      return;
    }
    const cacheKey = q.toLowerCase();
    const cached = familyCacheRef.current.get(cacheKey);
    if (cached) {
      setFamilyData(cached);
      setFamilyLoading(false);
      setFamilyError(null);
      return;
    }

    familyAbortRef.current?.abort();
    const controller = new AbortController();
    familyAbortRef.current = controller;

    setFamilyLoading(true);
    setFamilyError(null);
    try {
      const data = await apiPost<WordFamilyTabResult>('/api/word-family', { rootWord: q }, controller.signal);
      if (controller.signal.aborted) return;
      familyCacheRef.current.set(cacheKey, data);
      setFamilyData(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setFamilyError(err instanceof Error ? err.message : 'Word family expansion failed.');
    } finally {
      if (!controller.signal.aborted) setFamilyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'wordfamily') return;
    const q = familyRoot.trim();
    if (!q) {
      setFamilyData(null);
      return;
    }
    if (familyCacheRef.current.has(q.toLowerCase())) {
      runWordFamily(q);
      return;
    }
    const timer = window.setTimeout(() => {
      runWordFamily(q);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [familyRoot, activeTab, runWordFamily]);

  const effectiveSourceLang =
    sourceLang === 'auto' ? translationResult?.detectedSourceLang || 'en' : sourceLang;
  const sourceLangMeta = getLanguageByCode(sourceLang);
  const targetLangMeta = getLanguageByCode(targetLang);

  const activeTranslatedText = useMemo(() => {
    if (!translationResult) return '';
    if (activeTone === 'standard') return translationResult.translatedText;
    const variant = translationResult.toneVariants?.[activeTone];
    return variant && variant.trim().length > 0 ? variant : translationResult.translatedText;
  }, [translationResult, activeTone]);

  const copyToClipboard = useCallback((text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
  }, []);

  // Power-User Global Keyboard Shortcuts (Ctrl/Cmd+Enter, Ctrl/Cmd+Shift+C, Ctrl/Cmd+Shift+S, Ctrl/Cmd+M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key === 'Enter' && activeTab === 'translate' && sourceText.trim()) {
        e.preventDefault();
        executeTranslation(sourceText, sourceLang, targetLang, true);
      } else if (e.shiftKey && e.key.toLowerCase() === 'c' && activeTranslatedText) {
        e.preventDefault();
        copyToClipboard(activeTranslatedText, 'main-output');
      } else if (e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSwapLanguages();
      } else if (!e.shiftKey && e.key.toLowerCase() === 'm' && activeTab === 'translate') {
        e.preventDefault();
        handleVoiceInput();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    sourceText,
    sourceLang,
    targetLang,
    activeTranslatedText,
    executeTranslation,
    copyToClipboard,
    handleSwapLanguages,
    handleVoiceInput,
  ]);

  const navItems: Array<{ id: typeof activeTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'translate', label: 'Translate', icon: Languages },
    { id: 'conversation', label: 'Face-to-Face', icon: MessagesSquare },
    { id: 'dictionary', label: 'Dictionary', icon: BookOpen },
    { id: 'vocabulary', label: 'Vocabulary', icon: Award },
    { id: 'grammar', label: 'Grammar', icon: Brain },
    { id: 'wordfamily', label: 'Word Family', icon: Layers },
    { id: 'learning', label: 'Learning', icon: Compass },
    { id: 'history', label: 'History', icon: HistoryIcon },
  ];

  const surfaceCard =
    theme === 'dark' ? 'liquid-glass-dark' : 'liquid-glass-light';
  const subSurface =
    theme === 'dark' ? 'bg-[#0D1527]/85 border-[#293652]' : 'bg-[#F7F9FE]/90 border-[#E4E9F3]';
  const mutedText = theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]';
  const quietText = theme === 'dark' ? 'text-[#77849F]' : 'text-[#69748C]';

  return (
    <div
      className={`min-h-screen transition-colors duration-300 font-sans aurora-ambient-bg ${
        theme === 'dark' ? 'bg-[#080D1B] text-[#F4F6FF]' : 'bg-[#F5F7FC] text-[#18213A]'
      }`}
    >
      {/* ================= REFINED PREMIUM 2050 NAVBAR ================= */}
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-2xl transition-colors ${
          theme === 'dark' ? 'bg-[#080D1B]/82 border-[#293652]/80' : 'bg-white/85 border-[#E4E9F3]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Custom Brand Emblem & Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('translate')}
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <BrandEmblem brand={brand} size={34} />
            <span className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-[#3478FF] via-[#8855FF] to-[#43D5ED] bg-clip-text text-transparent whitespace-nowrap">
              {brand.name || 'Aurora3D'}
            </span>
          </button>

          {/* Zone 2: Clean Desktop Navigation Links */}
          <nav className="hidden xl:flex items-center gap-1 text-xs font-semibold">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? theme === 'dark'
                        ? 'text-[#43D5ED] bg-[#18243D] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'text-[#4169F5] bg-[#EDF2FC]'
                      : theme === 'dark'
                        ? 'text-[#A8B3CC] hover:text-white hover:bg-[#18243D]/40'
                        : 'text-[#69748C] hover:text-[#18213A] hover:bg-[#EDF2FC]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Performance/Accessibility Controls + Cloud Sync + Theme + Admin */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Compact Accessibility & Performance Strip */}
            <div
              className={`hidden md:flex items-center gap-0.5 p-1 rounded-xl border ${
                theme === 'dark' ? 'bg-[#10192E]/85 border-[#293652]' : 'bg-[#EDF2FC]/90 border-[#E4E9F3]'
              }`}
            >
              <button
                type="button"
                onClick={() => setZeroLagMode((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                  zeroLagMode
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : theme === 'dark'
                      ? 'text-[#A8B3CC] hover:text-white'
                      : 'text-[#69748C] hover:text-[#18213A]'
                }`}
                title="Zero-Lag Mode: disables blur & heavy 3D for instant performance on any device"
              >
                <Zap className="w-3 h-3" />
                <span className="hidden 2xl:inline">Zero-Lag</span>
              </button>
              <button
                type="button"
                onClick={() => setHighContrastMode((v) => !v)}
                className={`p-1.5 rounded-lg transition-all ${
                  highContrastMode
                    ? 'bg-amber-500/20 text-amber-400'
                    : theme === 'dark'
                      ? 'text-[#A8B3CC] hover:text-white'
                      : 'text-[#69748C] hover:text-[#18213A]'
                }`}
                title="Toggle High-Contrast Accessibility Mode"
                aria-label="Toggle High-Contrast Mode"
              >
                <Contrast className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center border-l border-[#293652]/30 pl-1 ml-0.5">
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.08).toFixed(2))))}
                  className={`px-1.5 py-0.5 text-[11px] font-bold rounded ${
                    theme === 'dark' ? 'text-[#A8B3CC] hover:text-white' : 'text-[#69748C] hover:text-[#18213A]'
                  }`}
                  title="Decrease font size"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.min(1.25, Number((s + 0.08).toFixed(2))))}
                  className={`px-1.5 py-0.5 text-[11px] font-bold rounded ${
                    theme === 'dark' ? 'text-[#A8B3CC] hover:text-white' : 'text-[#69748C] hover:text-[#18213A]'
                  }`}
                  title="Increase font size"
                >
                  A+
                </button>
              </div>
            </div>

            {/* Progressive Web App In-App Install Button (auto-hides in standalone mode) */}
            <PWAInstallButton theme={theme} />

            {authReady && (
              user ? (
                <div className="flex items-center gap-1.5">
                  <div
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                      theme === 'dark'
                        ? 'bg-[#18243D] border-[#293652] text-[#F4F6FF]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A]'
                    }`}
                    title="Cloud Phrase Memory & Flashcards Synced"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'User'}
                        className="w-5 h-5 rounded-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#3478FF] to-[#8855FF] text-white text-[10px] font-bold flex items-center justify-center">
                        {(user.displayName || user.email || 'U')[0].toUpperCase()}
                      </span>
                    )}
                    <span className="hidden sm:inline max-w-[78px] truncate">
                      {user.displayName?.split(' ')[0] || 'Synced'}
                    </span>
                    {cloudSyncing ? (
                      <RefreshCw className="w-3 h-3 animate-spin text-[#43D5ED]" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className={`p-2 rounded-xl border transition-colors ${
                      theme === 'dark'
                        ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-rose-400 hover:border-rose-500/40'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-rose-500'
                    }`}
                    title="Sign Out"
                    aria-label="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                    theme === 'dark'
                      ? 'bg-[#18243D] border-[#293652] text-[#43D5ED] hover:border-[#43D5ED]'
                      : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#4169F5] hover:border-[#4169F5]'
                  }`}
                  title="Sign in with Google to sync your saved phrases & flashcards across devices"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sync</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className={`p-2 rounded-xl border transition-colors ${
                theme === 'dark'
                  ? 'bg-[#18243D] border-[#293652] text-[#43D5ED] hover:bg-[#202D49]'
                  : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#4169F5] hover:bg-[#E2E8F8]'
              }`}
              title="Toggle Light / Dark Theme"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className={`p-2 sm:px-2.5 sm:py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                theme === 'dark'
                  ? 'bg-[#18243D] border-[#293652] text-[#F4F6FF] hover:border-[#3478FF]'
                  : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A] hover:border-[#4169F5]'
              }`}
              title="Brand & Logo Settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#3478FF] dark:text-[#43D5ED]" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          </div>
        </div>

        {/* Scrollbar-free Tablet/Mobile Swipeable Navigation */}
        <div
          className={`xl:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar px-4 py-2 border-t touch-pan-x ${
            theme === 'dark' ? 'border-[#293652]/70 bg-[#0B1222]' : 'border-[#E4E9F3] bg-[#F8FAFF]'
          }`}
        >
          {navItems.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#3478FF] text-white'
                    : theme === 'dark'
                      ? 'text-[#A8B3CC] hover:text-white'
                      : 'text-[#69748C] hover:text-[#18213A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Admin Logo Customization Modal */}
      <AdminModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        brand={brand}
        onChangeBrand={setBrand}
        theme={theme}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {authMessage && (
          <div className="mb-4 px-4 py-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 text-amber-400 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{authMessage}</span>
            <button type="button" onClick={() => setAuthMessage(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ================= 1. TRANSLATE WORKSPACE (2050 SPATIAL LIQUID GLASS) ================= */}
        {activeTab === 'translate' && (
          <div className="space-y-5">
            {/* Context-Scene Quick Chips Bar */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider shrink-0 ${quietText}`}>
                Scene:
              </span>
              {CONTEXT_SCENES.map((scene) => {
                const active = contextScene === scene;
                return (
                  <button
                    key={scene}
                    type="button"
                    onClick={() => setContextScene(scene)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#3478FF] to-[#8855FF] border-transparent text-white shadow-md'
                        : theme === 'dark'
                          ? 'bg-[#10192E]/75 border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]/60'
                          : 'bg-white/80 border-[#E4E9F3] text-[#4E5A75] hover:text-[#18213A] hover:border-[#4169F5]/60'
                    }`}
                  >
                    {scene}
                  </button>
                );
              })}
            </div>

            {/* Primary 2050 Spatial 3D Liquid Glass Dual Translator Card */}
            <div className={`rounded-3xl border transition-all ${surfaceCard}`}>
              {/* Top 110+ Language Bar + Central 3D Neural Prism + 5-Voice Switcher */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b ${
                  theme === 'dark' ? 'border-[#293652]/80' : 'border-[#E4E9F3]'
                }`}
              >
                {/* 110+ Searchable Language Selector Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLangPickerMode('source')}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-2 transition-all hover:border-[#3478FF] ${
                      theme === 'dark'
                        ? 'bg-[#18243D]/90 border-[#293652] text-[#F4F6FF]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A]'
                    }`}
                    title="Choose from 110+ world languages or Auto-Detect"
                  >
                    <span>{sourceLangMeta.countryFlag}</span>
                    <span className="max-w-[140px] sm:max-w-[175px] truncate">{sourceLangMeta.name}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-65 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSwapLanguages}
                    className={`p-2 rounded-xl border transition-colors ${
                      theme === 'dark'
                        ? 'bg-[#18243D]/90 border-[#293652] text-[#43D5ED] hover:bg-[#202D49]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#4169F5] hover:bg-[#E2E8F8]'
                    }`}
                    title="Swap languages (Ctrl/Cmd+Shift+S)"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setLangPickerMode('target')}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-2 transition-all hover:border-[#3478FF] ${
                      theme === 'dark'
                        ? 'bg-[#18243D]/90 border-[#293652] text-[#F4F6FF]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A]'
                    }`}
                    title="Choose target language from 110+ world languages"
                  >
                    <span>{targetLangMeta.countryFlag}</span>
                    <span className="max-w-[145px] sm:max-w-[185px] truncate">
                      {targetLangMeta.name}
                      {targetLangMeta.nativeName && targetLangMeta.nativeName !== targetLangMeta.name
                        ? ` (${targetLangMeta.nativeName})`
                        : ''}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-65 shrink-0" />
                  </button>
                </div>

                {/* Central 60fps 3D Neural Prism Core */}
                <div className="hidden md:flex items-center justify-center">
                  <NeuralPrism3D
                    state={isListening ? 'listening' : quickLoading || visionLoading ? 'translating' : 'idle'}
                    emotionHex={translationResult?.emotionHex || '#38BDF8'}
                    theme={theme}
                    zeroLagMode={zeroLagMode}
                    label={
                      isListening
                        ? 'Listening'
                        : visionLoading
                          ? 'Scanning'
                          : quickLoading
                            ? 'Neural Sync'
                            : 'Prism Ready'
                    }
                    onClick={() => {
                      if (sourceText.trim()) executeTranslation(sourceText, sourceLang, targetLang, true);
                    }}
                  />
                </div>

                {/* Voice Switcher (3 Girl/Female + 2 Boy/Male — Initially Female Clara) */}
                <div className="flex items-center gap-2">
                  <div className="relative flex items-center">
                    <Volume2 className="w-3.5 h-3.5 absolute left-3 pointer-events-none text-[#3478FF] dark:text-[#43D5ED]" />
                    <select
                      aria-label="Select translation voice"
                      value={selectedVoiceId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedVoiceId(nextId);
                        const nextProfile = VOICE_PROFILES.find((v) => v.id === nextId);
                        if (nextProfile) {
                          const sampleText =
                            sourceText.trim() || VOICE_PREVIEW_SAMPLES[nextProfile.id] || 'Hello from Aurora3D.';
                          speakText(
                            sampleText,
                            sourceText.trim() ? effectiveSourceLang : nextProfile.lang,
                            'voice-preview',
                            { profileOverride: nextProfile }
                          );
                        }
                      }}
                      className={`pl-8 pr-3 py-2 rounded-xl text-xs font-semibold border outline-none transition-colors ${
                        theme === 'dark'
                          ? 'bg-[#18243D]/90 border-[#293652] text-[#F4F6FF] hover:border-[#3478FF]'
                          : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A] hover:border-[#4169F5]'
                      }`}
                    >
                      <optgroup label="Girl / Female Voices (3)">
                        {VOICE_PROFILES.filter((v) => v.gender === 'girl').map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Boy / Male Voices (2)">
                        {VOICE_PROFILES.filter((v) => v.gender === 'boy').map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const sampleText =
                        sourceText.trim() ||
                        VOICE_PREVIEW_SAMPLES[activeVoiceProfile.id] ||
                        'Hello from Aurora3D.';
                      speakText(
                        sampleText,
                        sourceText.trim() ? effectiveSourceLang : activeVoiceProfile.lang,
                        'voice-preview'
                      );
                    }}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                      speakingKey === 'voice-preview'
                        ? 'bg-[#3478FF]/20 border-[#3478FF] text-[#3478FF] dark:text-[#43D5ED]'
                        : theme === 'dark'
                          ? 'bg-[#18243D]/90 border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]'
                          : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#18213A] hover:border-[#4169F5]'
                    }`}
                    title={`Test ${activeVoiceProfile.label}`}
                  >
                    {loadingAudioKey === 'voice-preview' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : speakingKey === 'voice-preview' ? (
                      <EqualizerBars />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">Test</span>
                  </button>
                </div>
              </div>

              {/* Dual Panels */}
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#293652]/30">
                {/* Source Input Panel + Auto-Detect + Drop-to-Prism Image OCR + Smart DB Memory + Grammarly Red Checker */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOverPrism(true);
                  }}
                  onDragLeave={() => setIsDragOverPrism(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOverPrism(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleVisionImageFile(file);
                  }}
                  className={`p-5 flex flex-col justify-between min-h-[285px] relative transition-all ${
                    isDragOverPrism
                      ? 'ring-2 ring-inset ring-[#43D5ED] bg-[#3478FF]/10'
                      : ''
                  }`}
                >
                  {/* Hidden file pickers for Image OCR and Audio Clip STT */}
                  <input
                    ref={visionFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleVisionImageFile(f);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={audioFileInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void transcribeAudioBlobToSource(f);
                      e.target.value = '';
                    }}
                  />

                  {/* Drop-to-Prism Drag Overlay */}
                  {isDragOverPrism && (
                    <div className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-[#43D5ED] bg-[#080D1B]/85 backdrop-blur-md flex flex-col items-center justify-center gap-2 text-center pointer-events-none">
                      <Camera className="w-8 h-8 text-[#43D5ED]" />
                      <p className="text-sm font-bold text-white">Drop Image to Prism OCR</p>
                      <p className="text-xs text-[#A8B3CC]">Menus, signs, notes, or documents — extracted &amp; translated instantly</p>
                    </div>
                  )}

                  {/* Source Header Strip: Live Glowing Auto-Detect Badge + Vision OCR Summary */}
                  {(translationResult?.detectedSourceLangName || translationResult?.isBanglish || visionLoading || visionSummaryBn) && (
                    <div className="flex flex-wrap items-center gap-2 mb-2.5">
                      {(translationResult?.isBanglish || translationResult?.detectedSourceLangName) && (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                            translationResult?.isBanglish
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                              : 'bg-[#3478FF]/15 border-[#3478FF]/40 text-[#3478FF] dark:text-[#43D5ED]'
                          }`}
                        >
                          <Globe2 className="w-3 h-3" />
                          <span>
                            Detected:{' '}
                            {translationResult?.isBanglish
                              ? 'Banglish (Romanized বাংলা)'
                              : translationResult?.detectedSourceLangName}
                          </span>
                        </span>
                      )}
                      {visionLoading && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-500/15 border border-purple-500/40 text-purple-300">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Extracting text from image...</span>
                        </span>
                      )}
                      {visionSummaryBn && !visionLoading && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold font-[var(--font-bn)] bg-cyan-500/10 border border-cyan-500/35 text-cyan-400">
                          <Camera className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[260px]">{visionSummaryBn}</span>
                          <button type="button" onClick={() => setVisionSummaryBn(null)} className="opacity-70 hover:opacity-100">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      )}
                    </div>
                  )}

                  <div className="relative flex-1">
                    <textarea
                      dir={isRtlLanguage(effectiveSourceLang) ? 'rtl' : 'ltr'}
                      value={sourceText}
                      onFocus={() => setShowTranslateSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowTranslateSuggestions(false), 170)}
                      onChange={(e) => {
                        setSourceText(e.target.value);
                        setShowTranslateSuggestions(true);
                        setActiveSuggestionIdx(-1);
                      }}
                      onKeyDown={(e) => {
                        if (showTranslateSuggestions && unifiedTranslateSuggestions.length > 0) {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setActiveSuggestionIdx((idx) => (idx + 1) % unifiedTranslateSuggestions.length);
                            return;
                          }
                          if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setActiveSuggestionIdx((idx) =>
                              idx <= 0 ? unifiedTranslateSuggestions.length - 1 : idx - 1
                            );
                            return;
                          }
                          if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                            e.preventDefault();
                            handleSelectWordForTranslation(unifiedTranslateSuggestions[activeSuggestionIdx].text);
                            return;
                          }
                          if (e.key === 'Escape') {
                            setShowTranslateSuggestions(false);
                            return;
                          }
                        }
                        if (e.key === 'Enter' && !e.shiftKey && sourceText.trim().split(/\s+/).length <= 8) {
                          e.preventDefault();
                          setShowTranslateSuggestions(false);
                          executeTranslation(sourceText, sourceLang, targetLang, true);
                        }
                      }}
                      placeholder="Type in any of 110+ languages, বাংলা, or Banglish — or drag & drop an image here..."
                      className={`w-full h-24 pr-8 bg-transparent resize-none outline-none text-lg sm:text-xl font-medium leading-relaxed ${
                        theme === 'dark'
                          ? 'text-[#F4F6FF] placeholder-[#77849F]'
                          : 'text-[#18213A] placeholder-[#69748C]'
                      }`}
                    />
                    {sourceText && (
                      <button
                        type="button"
                        onClick={() => {
                          setSourceText('');
                          setTranslationResult(null);
                          setTranslationError(null);
                          setWritingAssist(null);
                          setVisionSummaryBn(null);
                          setShowTranslateSuggestions(false);
                        }}
                        className={`absolute top-1 right-0 p-1.5 rounded-lg transition-colors ${
                          theme === 'dark' ? 'text-[#77849F] hover:text-white' : 'text-[#69748C] hover:text-[#18213A]'
                        }`}
                        title="Clear text"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    {/* SMART DATABASE MEMORY + INSTANT AUTOCOMPLETE DROPDOWN */}
                    {showTranslateSuggestions && unifiedTranslateSuggestions.length > 0 && (
                      <div
                        className={`absolute left-0 right-0 top-[6.5rem] z-30 rounded-2xl border shadow-2xl overflow-hidden ${
                          theme === 'dark' ? 'bg-[#0C1324] border-[#293652]' : 'bg-white border-[#E4E9F3]'
                        }`}
                      >
                        <div className="divide-y divide-[#293652]/20 max-h-72 overflow-y-auto no-scrollbar">
                          {unifiedTranslateSuggestions.map((item, idx) => (
                            <button
                              key={`${item.kind}-${item.text}-${idx}`}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectWordForTranslation(item.text);
                              }}
                              className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                                idx === activeSuggestionIdx
                                  ? theme === 'dark'
                                    ? 'bg-[#18243D]'
                                    : 'bg-[#EDF2FC]'
                                  : theme === 'dark'
                                    ? 'hover:bg-[#18243D]/60'
                                    : 'hover:bg-[#F5F8FF]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {item.kind === 'saved' ? (
                                  <Database className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                                ) : (
                                  <Search className="w-3.5 h-3.5 shrink-0 text-[#3478FF] opacity-70" />
                                )}
                                <div className="flex items-baseline gap-2.5 min-w-0">
                                  <span
                                    className={`text-sm font-bold truncate ${
                                      item.kind === 'saved'
                                        ? 'text-emerald-400'
                                        : 'text-[#3478FF] dark:text-[#43D5ED]'
                                    }`}
                                  >
                                    {item.text}
                                  </span>
                                  {item.hint && (
                                    <span className={`text-xs font-medium font-[var(--font-bn)] truncate ${mutedText}`}>
                                      {item.hint}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-semibold shrink-0 ${
                                  item.kind === 'saved' ? 'text-emerald-400/90' : quietText
                                }`}
                              >
                                {item.meta}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 4-Pill Tone / Vibe Switcher inside Source Panel (0ms Instant Client Morph) */}
                    {!translationResult?.isBanglish && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2.5 pb-1">
                        <span className={`text-[11px] font-bold uppercase tracking-wider mr-1 ${quietText}`}>
                          Tone:
                        </span>
                        {TONE_OPTIONS.map((t) => {
                          const isSelected = activeTone === t.key;
                          return (
                            <button
                              key={t.key}
                              type="button"
                              onClick={() => setActiveTone(t.key)}
                              className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all ${
                                isSelected
                                  ? 'bg-[#3478FF] border-[#3478FF] text-white shadow-sm'
                                  : theme === 'dark'
                                    ? 'bg-[#18243D]/70 border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]/60'
                                    : 'bg-[#F0F4FC] border-[#E4E9F3] text-[#4E5A75] hover:text-[#18213A] hover:border-[#3478FF]/50'
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* GRAMMARLY-STYLE RED SPELLING & GRAMMAR/POS FEEDBACK BAR */}
                    <WritingFeedbackBar
                      text={sourceText}
                      assist={writingAssist}
                      loading={writingAssistLoading}
                      theme={theme}
                      onApplyFix={(original, replacement, offset) => {
                        const fixed = applySurgicalFix(sourceText, original, replacement, offset);
                        const fixedLower = fixed.trim().toLowerCase();
                        const remainingIssues = (writingAssist?.issues || []).filter(
                          (iss) => iss.original.toLowerCase() !== original.toLowerCase()
                        );
                        const nextAssist: WritingAssistResult = writingAssist
                          ? {
                              ...writingAssist,
                              inputText: fixed,
                              issues: remainingIssues,
                              isPerfect: remainingIssues.length === 0,
                              correctedSentence: remainingIssues.length === 0 ? fixed : writingAssist.correctedSentence,
                            }
                          : {
                              inputText: fixed,
                              isBanglish: false,
                              banglishToBengali: '',
                              banglishToEnglish: '',
                              isPerfect: true,
                              correctedSentence: fixed,
                              issues: [],
                            };

                        writingAssistAbortRef.current?.abort();
                        writingAssistCacheRef.current.set(fixedLower, nextAssist);
                        skipWritingCheckTextRef.current = fixedLower;
                        skipAutoTranslateTextRef.current = fixedLower;

                        setWritingAssistLoading(false);
                        setWritingAssist(nextAssist);
                        setSourceText(fixed);

                        if (remainingIssues.length === 0) {
                          executeTranslation(fixed, sourceLang, targetLang, true, true);
                        } else {
                          translateAbortRef.current?.abort();
                          setQuickLoading(false);
                          setDetailsLoading(false);
                        }
                      }}
                      onApplyAll={(corrected) => {
                        const fixedLower = corrected.trim().toLowerCase();
                        const nextAssist: WritingAssistResult = {
                          inputText: corrected,
                          isBanglish: false,
                          banglishToBengali: '',
                          banglishToEnglish: '',
                          isPerfect: true,
                          correctedSentence: corrected,
                          issues: [],
                        };

                        writingAssistAbortRef.current?.abort();
                        writingAssistCacheRef.current.set(fixedLower, nextAssist);
                        skipWritingCheckTextRef.current = fixedLower;
                        skipAutoTranslateTextRef.current = fixedLower;

                        setWritingAssistLoading(false);
                        setWritingAssist(nextAssist);
                        setSourceText(corrected);
                        executeTranslation(corrected, sourceLang, targetLang, true, true);
                      }}
                    />

                    {/* LIVE ANIMATED VOICE INPUT VISUALIZER */}
                    {(isListening || sttUploading) && (
                      <div
                        className={`mt-3 p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 animate-fade-soft ${
                          theme === 'dark'
                            ? 'bg-gradient-to-r from-[#1A1333] via-[#131F3F] to-[#0E243B] border-[#3478FF]/60 shadow-[0_0_28px_-6px_rgba(52,120,255,0.55)]'
                            : 'bg-gradient-to-r from-[#EEF4FF] via-[#F3EEFF] to-[#ECFEFF] border-[#4169F5]/45 shadow-lg'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                            <span className="absolute inset-0 rounded-full bg-rose-500/35 animate-mic-ripple" />
                            <span
                              className="absolute inset-0 rounded-full bg-[#3478FF]/30 animate-mic-ripple"
                              style={{ animationDelay: '0.45s' }}
                            />
                            <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-rose-500 to-[#8855FF] text-white flex items-center justify-center shadow-md">
                              {sttUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                            </div>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-rose-500 dark:text-rose-400 tracking-wide">
                                {sttUploading
                                  ? 'Transcribing speech via Neural STT...'
                                  : `Listening (${resolvedMicLang})... Speak now`}
                              </span>
                              <EqualizerBars className="text-[#43D5ED]" />
                            </div>
                            <p className={`text-xs truncate mt-0.5 ${mutedText}`}>
                              {liveTranscript ? `“${liveTranscript}”` : 'Capturing your voice in real time...'}
                            </p>
                          </div>
                        </div>

                        {isListening && (
                          <button
                            type="button"
                            onClick={stopVoiceInput}
                            className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-600 transition-colors shrink-0"
                          >
                            Stop
                          </button>
                        )}
                      </div>
                    )}

                    {voiceFeedback && !isListening && (
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-amber-400">
                        <span>{voiceFeedback}</span>
                        <button
                          type="button"
                          onClick={() => setVoiceFeedback(null)}
                          className="opacity-70 hover:opacity-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Input Bottom Toolbar: Mic + Mic Language Pill + Audio Upload + Image OCR + Listen + Copy Source + Translate */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-[#293652]/20">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleVoiceInput}
                        className={`relative px-2.5 py-2 rounded-xl border transition-all flex items-center gap-1.5 text-xs font-semibold ${
                          isListening
                            ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-[0_0_16px_-2px_rgba(244,63,94,0.55)]'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]'
                              : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#18213A] hover:border-[#4169F5]'
                        }`}
                        title={isListening ? 'Stop voice input' : 'Voice input (Ctrl/Cmd+M)'}
                      >
                        {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        {isListening && <span className="hidden sm:inline">Stop</span>}
                      </button>

                      {/* 1-Click Mic Language Pill (Mic: বাংলা / Mic: EN / Mic: Auto) */}
                      <button
                        type="button"
                        onClick={cycleMicLangMode}
                        className={`px-2 py-2 rounded-xl border text-[11px] font-bold transition-all whitespace-nowrap ${
                          micLangMode === 'bn-BD'
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-400'
                            : micLangMode === 'en-US'
                              ? 'bg-[#3478FF]/15 border-[#3478FF]/45 text-[#3478FF] dark:text-[#43D5ED]'
                              : theme === 'dark'
                                ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white'
                                : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#4E5A75] hover:text-[#18213A]'
                        }`}
                        title="Click to switch microphone speech language (Auto → বাংলা → English)"
                      >
                        {micLangMode === 'bn-BD'
                          ? 'Mic: বাংলা'
                          : micLangMode === 'en-US'
                            ? 'Mic: EN'
                            : `Mic: ${sourceLang === 'bn' ? 'বাংলা' : 'Auto'}`}
                      </button>

                      {/* Audio Clip Upload Fallback -> Backend Gemini STT (/api/stt) */}
                      <button
                        type="button"
                        onClick={() => audioFileInputRef.current?.click()}
                        disabled={sttUploading}
                        className={`p-2 rounded-xl border transition-all disabled:opacity-40 ${
                          theme === 'dark'
                            ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-[#43D5ED] hover:border-[#3478FF]'
                            : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#4169F5]'
                        }`}
                        title="Upload audio clip for instant Neural Speech-to-Text"
                      >
                        {sttUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      </button>

                      {/* Drop-to-Prism Image / Camera OCR Trigger */}
                      <button
                        type="button"
                        onClick={() => visionFileInputRef.current?.click()}
                        disabled={visionLoading}
                        className={`px-2.5 py-2 rounded-xl border transition-all disabled:opacity-40 flex items-center gap-1 text-xs font-semibold ${
                          theme === 'dark'
                            ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-[#43D5ED] hover:border-[#3478FF]'
                            : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#4169F5]'
                        }`}
                        title="Upload Image / Camera photo to extract and translate text"
                      >
                        {visionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                        <span className="hidden xl:inline">Image</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => speakText(sourceText, effectiveSourceLang, 'source-input')}
                        disabled={!sourceText.trim()}
                        className={`px-2.5 py-2 rounded-xl border transition-all disabled:opacity-40 flex items-center gap-1.5 text-xs font-semibold ${
                          speakingKey === 'source-input'
                            ? 'bg-[#3478FF]/20 border-[#3478FF] text-[#3478FF] dark:text-[#43D5ED]'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]'
                              : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#18213A] hover:border-[#4169F5]'
                        }`}
                        title="Listen to source text"
                      >
                        {loadingAudioKey === 'source-input' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : speakingKey === 'source-input' ? (
                          <EqualizerBars />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                        <span className="hidden sm:inline">
                          {speakingKey === 'source-input' ? 'Playing' : 'Listen'}
                        </span>
                      </button>

                      {/* Dedicated Source Panel Copy Button */}
                      <button
                        type="button"
                        disabled={!sourceText.trim()}
                        onClick={() => copyToClipboard(sourceText, 'source-copy')}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-40 ${
                          copiedKey === 'source-copy'
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]'
                              : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#18213A]'
                        }`}
                        title={`Copy ${sourceLang === 'auto' ? 'Source' : sourceLangMeta.name}`}
                      >
                        {copiedKey === 'source-copy' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {copiedKey === 'source-copy'
                            ? 'Copied'
                            : `Copy ${sourceLang === 'auto' ? 'Source' : sourceLangMeta.name}`}
                        </span>
                      </button>

                      <span className={`text-[11px] tabular-nums hidden sm:inline ${quietText}`}>
                        {sourceText.length}/5000
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowTranslateSuggestions(false);
                        executeTranslation(sourceText, sourceLang, targetLang, true);
                      }}
                      disabled={quickLoading || !sourceText.trim()}
                      className="px-4 py-2 bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-md hover:opacity-95 disabled:opacity-50 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      title="Translate (Ctrl/Cmd+Enter)"
                    >
                      {quickLoading ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>Translate</span>
                    </button>
                  </div>
                </div>

                {/* Target Output Panel + 3D Back-Translation X-Ray Flip + Tone Switcher + Cultural Radar + Syllable Stress */}
                <div
                  className={`p-5 flex flex-col justify-between min-h-[285px] rounded-b-3xl lg:rounded-bl-none lg:rounded-r-3xl ${
                    theme === 'dark' ? 'bg-[#0C1324]/70' : 'bg-[#F8FAFF]/85'
                  }`}
                >
                  <div className="flex-1 space-y-3">
                    {quickLoading ? (
                      <div className="h-40 flex flex-col justify-center gap-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-[#3478FF] dark:text-[#43D5ED]">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>
                            {looksLikeBanglish(sourceText)
                              ? 'Banglish detected · Converting to exact বাংলা & English...'
                              : `Neural Prism translating (${contextScene})...`}
                          </span>
                        </div>
                        <div className="space-y-2 max-w-sm opacity-40">
                          <div className="h-7 rounded-lg bg-blue-500/25 w-2/3 animate-pulse" />
                          <div className="h-4 rounded-lg bg-blue-500/15 w-1/2 animate-pulse" />
                        </div>
                      </div>
                    ) : translationError ? (
                      <div className="flex items-start gap-2.5 text-sm text-rose-400 pt-2">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{translationError}</span>
                      </div>
                    ) : translationResult ? (
                      <div className="flip-scene w-full">
                        <div
                          className={`transition-transform duration-500 [transform-style:preserve-3d] relative ${
                            xrayFlipped ? '[transform:rotateY(180deg)]' : ''
                          }`}
                        >
                          {/* FRONT FACE: TRANSLATION + TONE SWITCHER + SYLLABLES + CULTURAL RADAR */}
                          <div className={`space-y-3.5 [backface-visibility:hidden] ${xrayFlipped ? 'hidden' : 'block'}`}>
                            {/* BANGLISH AUTO-DETECTED DUAL CONVERSION CARD (EXACT বাংলা + EXACT ENGLISH) */}
                            {(translationResult.isBanglish || writingAssist?.isBanglish) &&
                            (translationResult.exactBengali ||
                              translationResult.exactEnglish ||
                              writingAssist?.banglishToBengali ||
                              writingAssist?.banglishToEnglish) ? (
                              <div className="space-y-3">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Banglish Auto-Converted</span>
                                </div>

                                <div className="grid grid-cols-1 gap-2.5">
                                  {/* Exact Bengali Box */}
                                  {(() => {
                                    const exactBn =
                                      translationResult.exactBengali ||
                                      writingAssist?.banglishToBengali ||
                                      translationResult.translatedText;
                                    return (
                                      <Card3D
                                        intensity={4}
                                        className={`p-3.5 rounded-2xl border ${
                                          theme === 'dark'
                                            ? 'bg-[#10182B]/90 border-emerald-500/35'
                                            : 'bg-white border-emerald-200'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-1">
                                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                                            Exact বাংলা
                                          </span>
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => speakText(exactBn, 'bn-BD', 'banglish-bn')}
                                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${subSurface} hover:text-emerald-400`}
                                              title="Listen to Bengali"
                                            >
                                              {loadingAudioKey === 'banglish-bn' ? (
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                              ) : speakingKey === 'banglish-bn' ? (
                                                <EqualizerBars />
                                              ) : (
                                                <Volume2 className="w-3 h-3" />
                                              )}
                                              <span>Listen</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => speakText(exactBn, 'bn-BD', 'banglish-bn-slow', { slow: true })}
                                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${subSurface} hover:text-emerald-400`}
                                              title="0.65x Slow-Motion Bengali"
                                            >
                                              0.65×
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => copyToClipboard(exactBn, 'banglish-bn')}
                                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${subSurface} hover:text-emerald-400`}
                                              title="Copy Bengali"
                                            >
                                              {copiedKey === 'banglish-bn' ? (
                                                <Check className="w-3 h-3 text-emerald-400" />
                                              ) : (
                                                <Copy className="w-3 h-3" />
                                              )}
                                              <span>{copiedKey === 'banglish-bn' ? 'Copied' : 'Copy'}</span>
                                            </button>
                                          </div>
                                        </div>
                                        <p className="text-xl sm:text-2xl font-extrabold font-[var(--font-bn)] leading-snug">
                                          {exactBn}
                                        </p>
                                      </Card3D>
                                    );
                                  })()}

                                  {/* Exact English Box */}
                                  {(() => {
                                    const exactEn =
                                      translationResult.exactEnglish ||
                                      writingAssist?.banglishToEnglish ||
                                      '';
                                    return (
                                      <Card3D
                                        intensity={4}
                                        className={`p-3.5 rounded-2xl border ${
                                          theme === 'dark'
                                            ? 'bg-[#10182B]/90 border-[#3478FF]/40'
                                            : 'bg-white border-blue-200'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-1">
                                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                                            Exact English
                                          </span>
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => speakText(exactEn, 'en-US', 'banglish-en')}
                                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${subSurface} hover:text-[#3478FF]`}
                                              title="Listen to English"
                                            >
                                              {loadingAudioKey === 'banglish-en' ? (
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                              ) : speakingKey === 'banglish-en' ? (
                                                <EqualizerBars />
                                              ) : (
                                                <Volume2 className="w-3 h-3" />
                                              )}
                                              <span>Listen</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => speakText(exactEn, 'en-US', 'banglish-en-slow', { slow: true })}
                                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${subSurface} hover:text-[#3478FF]`}
                                              title="0.65x Slow-Motion English"
                                            >
                                              0.65×
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => copyToClipboard(exactEn, 'banglish-en')}
                                              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${subSurface} hover:text-[#3478FF]`}
                                              title="Copy English"
                                            >
                                              {copiedKey === 'banglish-en' ? (
                                                <Check className="w-3 h-3 text-emerald-400" />
                                              ) : (
                                                <Copy className="w-3 h-3" />
                                              )}
                                              <span>{copiedKey === 'banglish-en' ? 'Copied' : 'Copy'}</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (exactEn) handleSelectWordForTranslation(exactEn);
                                              }}
                                              className="px-2 py-1 rounded-lg bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-[11px] font-bold hover:bg-[#3478FF]/25"
                                            >
                                              Explore
                                            </button>
                                          </div>
                                        </div>
                                        <p className="text-lg sm:text-xl font-extrabold leading-snug">
                                          {exactEn}
                                        </p>
                                      </Card3D>
                                    );
                                  })()}
                                </div>
                              </div>
                            ) : (
                              /* Standard Elevated 2050 Translation Output */
                              <div className="space-y-2.5">
                                <p
                                  dir={isRtlLanguage(targetLang) ? 'rtl' : 'ltr'}
                                  className="text-2xl sm:text-3xl font-extrabold leading-snug font-[var(--font-bn)]"
                                >
                                  {activeTranslatedText}
                                </p>

                                {(translationResult.phonetic || translationResult.phoneticUk) && (
                                  <div className={`flex flex-wrap items-center gap-2.5 text-xs font-mono ${mutedText}`}>
                                    {translationResult.phonetic && <span>US {translationResult.phonetic}</span>}
                                    {translationResult.phoneticUk && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>UK {translationResult.phoneticUk}</span>
                                      </>
                                    )}
                                  </div>
                                )}

                                {/* Interactive Syllable & Pronunciation Stress Map */}
                                {translationResult.syllableBreakdown && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${quietText}`}>
                                      Stress:
                                    </span>
                                    {translationResult.syllableBreakdown.split(/[·•-]/).map((seg, idx) => {
                                      const part = seg.trim();
                                      if (!part) return null;
                                      const isStressed = part === part.toUpperCase() && /[A-Z]/.test(part);
                                      return (
                                        <button
                                          key={`${part}-${idx}`}
                                          type="button"
                                          onClick={() =>
                                            speakText(
                                              translationResult.inputText,
                                              effectiveSourceLang,
                                              `syllable-slow`,
                                              { slow: true }
                                            )
                                          }
                                          className={`px-2 py-0.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                                            isStressed
                                              ? 'bg-gradient-to-r from-[#3478FF]/25 to-[#8855FF]/25 border-[#43D5ED]/60 text-[#3478FF] dark:text-[#43D5ED] shadow-sm scale-105'
                                              : theme === 'dark'
                                                ? 'bg-[#18243D]/70 border-[#293652] text-[#A8B3CC]'
                                                : 'bg-white border-[#E4E9F3] text-[#4E5A75]'
                                          }`}
                                          title="Click to hear 0.65× slow pronunciation"
                                        >
                                          {part}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Cultural Risk Radar */}
                            {translationResult.culturalRisk && (
                              <div
                                className={`px-3 py-2 rounded-xl border text-xs flex items-start gap-2 ${
                                  translationResult.culturalRisk.level === 'risky'
                                    ? 'bg-rose-500/12 border-rose-500/45 text-rose-400'
                                    : translationResult.culturalRisk.level === 'caution'
                                      ? 'bg-amber-500/12 border-amber-500/45 text-amber-400'
                                      : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-400'
                                }`}
                              >
                                {translationResult.culturalRisk.level === 'safe' ? (
                                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                                ) : (
                                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <span className="font-extrabold uppercase tracking-wider text-[10px]">
                                    Cultural Radar · {translationResult.culturalRisk.level}
                                  </span>
                                  {translationResult.culturalRisk.warningBn && (
                                    <p className="font-[var(--font-bn)] text-xs opacity-95 mt-0.5">
                                      {translationResult.culturalRisk.warningBn}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Instant POS & Verb Form Detection */}
                            <div
                              className={`pt-2.5 border-t text-xs space-y-1 ${
                                theme === 'dark' ? 'border-[#293652]/60' : 'border-[#E4E9F3]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[#3478FF] dark:text-[#43D5ED]">
                                  {translationResult.detectedInfo.primaryPos}
                                </span>
                                <span aria-hidden="true" className="opacity-45">·</span>
                                <span className="font-bold font-[var(--font-bn)]">
                                  {translationResult.detectedInfo.primaryPosTarget}
                                </span>
                                {translationResult.detectedInfo.verbFormDetected && (
                                  <>
                                    <span aria-hidden="true" className="opacity-45">·</span>
                                    <span className={theme === 'dark' ? 'text-[#C4B5FD]' : 'text-[#7C3AED]'}>
                                      {translationResult.detectedInfo.verbFormDetected}
                                    </span>
                                  </>
                                )}
                              </div>
                              {translationResult.detectedInfo.allPos &&
                                translationResult.detectedInfo.allPos.length > 1 && (
                                  <div className={quietText}>
                                    Also: {translationResult.detectedInfo.allPos.join(' · ')}
                                  </div>
                                )}
                            </div>
                          </div>

                          {/* BACK FACE (180° 3D BACK-TRANSLATION X-RAY) */}
                          <div
                            className={`[transform:rotateY(180deg)] [backface-visibility:hidden] p-4 rounded-2xl border space-y-3 ${
                              xrayFlipped ? 'block' : 'hidden'
                            } ${
                              theme === 'dark'
                                ? 'bg-gradient-to-br from-[#131F3A] via-[#0F172A] to-[#1A1438] border-[#43D5ED]/45'
                                : 'bg-gradient-to-br from-[#EEF4FF] via-white to-[#F5F0FF] border-[#4169F5]/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED] flex items-center gap-1.5">
                                <FlipHorizontal2 className="w-3.5 h-3.5" />
                                <span>3D Back-Translation X-Ray</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setXrayFlipped(false)}
                                className="px-2.5 py-1 rounded-lg bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-[11px] font-bold hover:bg-[#3478FF]/25"
                              >
                                Flip Back
                              </button>
                            </div>
                            <div className="space-y-1">
                              <span className={`text-[11px] font-semibold ${quietText}`}>
                                Literal Reverse Meaning
                              </span>
                              <p className="text-base sm:text-lg font-bold leading-relaxed">
                                {translationResult.backTranslationXray ||
                                  `Literally reads back as: "${translationResult.inputText}"`}
                              </p>
                            </div>
                            {translationResult.nativeReactionBn && (
                              <div className={`p-3 rounded-xl border ${subSurface}`}>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                  How Native Speakers Hear It (বাংলা ব্যাখ্যা)
                                </span>
                                <p className="text-xs sm:text-sm font-[var(--font-bn)] mt-1 leading-relaxed">
                                  {translationResult.nativeReactionBn}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="h-40 flex flex-col justify-center gap-2">
                        <p className={`text-sm sm:text-base font-medium leading-relaxed ${quietText}`}>
                          Auto-Detect across 110+ languages, বাংলা, &amp; Banglish — with Tone Morphing, Cultural Risk Radar, 3D X-Ray Back-Translation, Verb Forms (V1–V5), and Neural Audio.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Output Controls: Listen + 0.65× Slow + 3D X-Ray + Practice Coach + Copy Target */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-[#293652]/20">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!translationResult}
                        onClick={() =>
                          translationResult && speakText(activeTranslatedText, targetLang, 'target-output')
                        }
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-40 ${
                          speakingKey === 'target-output'
                            ? 'bg-[#3478FF]/20 border-[#3478FF] text-[#3478FF] dark:text-[#43D5ED]'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white'
                              : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-[#18213A]'
                        }`}
                        title={`Listen in ${targetLangMeta.name}`}
                      >
                        {loadingAudioKey === 'target-output' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : speakingKey === 'target-output' ? (
                          <EqualizerBars />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>Listen</span>
                      </button>

                      {/* 0.65x Slow-Motion Pronunciation Button */}
                      <button
                        type="button"
                        disabled={!translationResult}
                        onClick={() =>
                          translationResult &&
                          speakText(activeTranslatedText, targetLang, 'target-slow', { slow: true })
                        }
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-all disabled:opacity-40 ${
                          speakingKey === 'target-slow'
                            ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-amber-300'
                              : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-amber-600'
                        }`}
                        title="0.65× Slow-Motion Clear Pronunciation"
                      >
                        {loadingAudioKey === 'target-slow' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : speakingKey === 'target-slow' ? (
                          <EqualizerBars />
                        ) : (
                          <Gauge className="w-3.5 h-3.5" />
                        )}
                        <span>Slow</span>
                      </button>

                      {/* 3D Back-Translation X-Ray 180° Flip Button */}
                      <button
                        type="button"
                        disabled={!translationResult}
                        onClick={() => setXrayFlipped((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-all disabled:opacity-40 ${
                          xrayFlipped
                            ? 'bg-[#43D5ED]/20 border-[#43D5ED] text-[#3478FF] dark:text-[#43D5ED]'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-[#43D5ED]'
                              : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-[#4169F5]'
                        }`}
                        title="Flip 180° to inspect literal Back-Translation X-Ray"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">X-Ray</span>
                      </button>

                      {/* Pronunciation Shadowing Coach Trigger */}
                      <button
                        type="button"
                        disabled={!translationResult}
                        onClick={() => setCoachOpen(true)}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-all disabled:opacity-40 ${
                          theme === 'dark'
                            ? 'bg-[#18243D] border-[#293652] text-emerald-400 hover:border-emerald-400'
                            : 'bg-white border-[#E4E9F3] text-emerald-600 hover:border-emerald-500'
                        }`}
                        title="Open Pronunciation Shadowing Coach (0–100% Fluency Score)"
                      >
                        <AudioLines className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Practice</span>
                      </button>
                    </div>

                    {/* Dedicated Target Panel Copy Button */}
                    <button
                      type="button"
                      disabled={!translationResult}
                      onClick={() =>
                        translationResult && copyToClipboard(activeTranslatedText, 'main-output')
                      }
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-40 ${
                        copiedKey === 'main-output'
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                          : theme === 'dark'
                            ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white'
                            : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-[#18213A]'
                      }`}
                      title={`Copy ${targetLangMeta.name} (Ctrl/Cmd+Shift+C)`}
                    >
                      {copiedKey === 'main-output' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedKey === 'main-output' ? 'Copied' : `Copy ${targetLangMeta.name}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* FLEXIBLE WORD EXPLORATION TRAIL */}
            {wordTrail.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-xs">
                <span className={`font-semibold shrink-0 ${quietText}`}>Recent:</span>
                {wordTrail.map((w) => {
                  const isCurrent = translationResult?.inputText.toLowerCase() === w.toLowerCase();
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => handleSelectWordForTranslation(w)}
                      className={`px-3 py-1 rounded-xl border font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isCurrent
                          ? 'bg-[#3478FF] border-[#3478FF] text-white'
                          : `${subSurface} hover:border-[#3478FF]`
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 3D TABBED WORD INSIGHTS (MEANING, VERBS V1-V5, POS, VISUALS & VIDEO, SYNONYMS, FAMILY, EXAMPLES) */}
            {translationResult && (
              <TranslationInsights
                result={translationResult}
                detailsLoading={detailsLoading}
                detailsError={detailsError}
                theme={theme}
                onSpeak={speakText}
                speakingKey={speakingKey}
                onSelectWord={handleSelectWordForTranslation}
                onJumpToStories={() =>
                  storiesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                onSaveVocab={handleSaveVocabCard}
                isWordSaved={isWordSavedInVocab(translationResult.inputText)}
              />
            )}

            {/* 3D IELTS STORYBOOK & SCENARIO LAB */}
            {translationResult && (
              <div
                ref={storiesSectionRef}
                className={`rounded-3xl border p-5 sm:p-8 scroll-mt-20 ${surfaceCard}`}
              >
                <IeltsStoryStudio
                  word={translationResult.inputText}
                  targetLang={targetLang}
                  theme={theme}
                  onSpeak={speakText}
                  onSelectWord={handleSelectWordForTranslation}
                />
              </div>
            )}
          </div>
        )}

        {/* ================= 1B. LIVE FACE-TO-FACE CONVERSATION INTERPRETER ================= */}
        {activeTab === 'conversation' && (
          <div className="max-w-5xl mx-auto animate-fade-soft">
            <FaceToFaceMode
              theme={theme}
              langA={f2fLangA}
              langB={f2fLangB}
              onOpenPickerA={() => setLangPickerMode('f2fA')}
              onOpenPickerB={() => setLangPickerMode('f2fB')}
              onSwapSpeakers={() => {
                setF2fLangA(f2fLangB);
                setF2fLangB(f2fLangA);
              }}
              onSpeak={speakText}
              speakingKey={speakingKey}
              onSaveTranscript={(turns: ConversationTurn[]) => {
                turns.forEach((turn) => {
                  recordSavedPhrase({
                    text: turn.originalText,
                    translatedText: turn.translatedText,
                    sourceLang: turn.sourceLang,
                    targetLang: turn.targetLang,
                    entryType: 'Translation',
                    isBanglish: false,
                  });
                });
              }}
            />
          </div>
        )}

        {/* ================= 2. DICTIONARY PAGE (3D CARDS + SAVE TO VOCAB) ================= */}
        {activeTab === 'dictionary' && (
          <div className="space-y-6 max-w-5xl mx-auto animate-fade-soft">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Bilingual Dictionary</h1>
              <p className={`text-sm ${mutedText}`}>
                Live definitions, verb forms (V1–V5), collocations, and Bangla meanings.
              </p>
            </div>

            <div className="relative">
              <div
                className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border ${surfaceCard} focus-within:border-[#3478FF]`}
              >
                <Search className="w-5 h-5 text-[#3478FF]" />
                <input
                  type="text"
                  value={dictQuery}
                  onFocus={() => setShowDictSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowDictSuggestions(false), 160)}
                  onChange={(e) => {
                    setDictQuery(e.target.value);
                    setShowDictSuggestions(true);
                  }}
                  placeholder="Type any word (e.g. nice, walk, beauty, resilient)..."
                  className="w-full bg-transparent outline-none text-base font-medium"
                />
                {dictLoading && <RefreshCw className="w-4 h-4 animate-spin text-[#3478FF] shrink-0" />}
                {dictQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setDictQuery('');
                      setDictResult(null);
                    }}
                    className={`p-1 rounded-lg ${quietText} hover:text-white`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {showDictSuggestions && dictSuggestions.length > 0 && (
                <div
                  className={`absolute left-0 right-0 mt-1.5 z-30 rounded-2xl border shadow-2xl overflow-hidden ${
                    theme === 'dark' ? 'bg-[#0C1324] border-[#293652]' : 'bg-white border-[#E4E9F3]'
                  }`}
                >
                  <div className="divide-y divide-[#293652]/20">
                    {dictSuggestions.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setDictQuery(s.word);
                          setShowDictSuggestions(false);
                          runDictionaryLookup(s.word);
                        }}
                        className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 ${
                          theme === 'dark' ? 'hover:bg-[#18243D]' : 'hover:bg-[#EDF2FC]'
                        }`}
                      >
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-sm font-bold text-[#3478FF] dark:text-[#43D5ED]">{s.word}</span>
                          <span className="text-xs font-[var(--font-bn)]">{s.bnHint}</span>
                        </div>
                        <span className={`text-[11px] ${quietText}`}>{s.pos}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {dictError && (
              <div className="flex items-center gap-2.5 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{dictError}</span>
              </div>
            )}

            {dictResult ? (
              <div className={`p-6 sm:p-8 rounded-3xl border space-y-8 ${surfaceCard}`}>
                {/* Word Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#293652]/25">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <button
                        type="button"
                        onClick={() => speakText(dictResult.word, 'en-US', 'dict-head')}
                        className="text-left text-3xl sm:text-4xl font-extrabold text-[#3478FF] dark:text-[#43D5ED] hover:opacity-85 flex items-center gap-2.5"
                        title="Click to pronounce"
                      >
                        <span>{dictResult.word}</span>
                        {speakingKey === 'dict-head' && <EqualizerBars />}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakText(dictResult.banglaMeaning, 'bn-BD', 'dict-head-bn')}
                        className="text-xl font-bold font-[var(--font-bn)] hover:text-emerald-400 flex items-center gap-1.5"
                        title="Click to hear Bengali meaning"
                      >
                        <span>{dictResult.banglaMeaning}</span>
                        {speakingKey === 'dict-head-bn' && <EqualizerBars className="text-emerald-400" />}
                      </button>
                    </div>
                    <div className={`flex flex-wrap items-center gap-2.5 text-xs font-mono ${mutedText}`}>
                      <span>US {dictResult.phonetic}</span>
                      {dictResult.phoneticUk && (
                        <>
                          <span>·</span>
                          <span>UK {dictResult.phoneticUk}</span>
                        </>
                      )}
                      <span>·</span>
                      <span className="font-sans font-semibold text-[#8855FF] dark:text-[#C4B5FD]">
                        {dictResult.partOfSpeech} ({dictResult.partOfSpeechBn})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakText(dictResult.word, 'en-US', 'dict-us')}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:border-[#3478FF] ${
                        speakingKey === 'dict-us' ? 'border-[#3478FF] bg-[#3478FF]/15 text-[#3478FF]' : subSurface
                      }`}
                    >
                      {speakingKey === 'dict-us' ? <EqualizerBars /> : <Volume2 className="w-4 h-4 text-[#3478FF]" />}
                      <span>US</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(dictResult.word, 'en-GB', 'dict-uk')}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:border-[#43D5ED] ${
                        speakingKey === 'dict-uk' ? 'border-[#43D5ED] bg-[#43D5ED]/15 text-[#43D5ED]' : subSurface
                      }`}
                    >
                      {speakingKey === 'dict-uk' ? <EqualizerBars /> : <Volume2 className="w-4 h-4 text-[#43D5ED]" />}
                      <span>UK</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(dictResult.word, 'en-US', 'dict-slow', { slow: true })}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 hover:border-amber-400 ${
                        speakingKey === 'dict-slow' ? 'border-amber-400 bg-amber-500/15 text-amber-400' : subSurface
                      }`}
                      title="0.65× Slow pronunciation"
                    >
                      <Gauge className="w-3.5 h-3.5 text-amber-400" />
                      <span>Slow</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveVocabCard({
                          word: dictResult.word,
                          pos: dictResult.partOfSpeech || 'Word',
                          meaning: dictResult.banglaMeaning || '',
                          example: dictResult.examples?.[0]?.en || '',
                        })
                      }
                      disabled={isWordSavedInVocab(dictResult.word)}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all ${
                        isWordSavedInVocab(dictResult.word)
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : 'bg-[#3478FF]/15 border-[#3478FF]/40 text-[#3478FF] dark:text-[#43D5ED] hover:bg-[#3478FF]/25'
                      }`}
                    >
                      {isWordSavedInVocab(dictResult.word) ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      )}
                      <span>{isWordSavedInVocab(dictResult.word) ? 'Saved' : 'Save Card'}</span>
                    </button>
                  </div>
                </div>

                {/* Definitions & Real-Life Use Cases */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                    Easy Meanings & Real-Life Use
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {dictResult.definitions?.map((def, i) => (
                      <Card3D key={i} intensity={5} className={`p-5 rounded-2xl border space-y-2 ${subSurface}`}>
                        <div className="text-xs font-bold text-[#8855FF] dark:text-[#C4B5FD]">
                          0{i + 1}. {def.usageCase}
                        </div>
                        <p className="text-sm font-medium leading-relaxed">{def.sense}</p>
                        <p className={`text-sm font-[var(--font-bn)] font-semibold ${mutedText}`}>{def.bnSense}</p>
                      </Card3D>
                    ))}
                  </div>
                </div>

                {/* Verb Forms (V1–V5) — Click any form to pronounce */}
                {dictResult.verbForms && dictResult.verbForms.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                      Verb Forms (V1–V5 · Click to Listen)
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {dictResult.verbForms.map((vf, i) => {
                        const key = `dict-vf-${i}`;
                        const active = speakingKey === key;
                        return (
                          <Card3D
                            key={i}
                            intensity={6}
                            onClick={() => speakText(vf.form, 'en-US', key)}
                            className={`cursor-pointer p-3.5 rounded-2xl border transition-all ${
                              active ? 'border-[#43D5ED] ring-1 ring-[#43D5ED]/45 bg-[#3478FF]/10' : `${subSurface} hover:border-[#3478FF]`
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[11px] font-bold text-[#3478FF] dark:text-[#43D5ED]">
                                {vf.code}
                              </span>
                              {active ? <EqualizerBars className="text-[#43D5ED]" /> : <Volume2 className="w-3 h-3 opacity-50" />}
                            </div>
                            <div className="text-base font-bold mt-0.5">{vf.form}</div>
                            <div className={`text-xs font-[var(--font-bn)] mt-0.5 ${mutedText}`}>{vf.bnMeaning}</div>
                          </Card3D>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Phrasal Verbs & Verb Phrases */}
                {dictResult.phrasalVerbs && dictResult.phrasalVerbs.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#8855FF] dark:text-[#C4B5FD]">
                      Phrasal Verbs &amp; Verb Phrases
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {dictResult.phrasalVerbs.map((pv, i) => {
                        const pvKey = `dict-pv-${i}`;
                        const active = speakingKey === pvKey;
                        return (
                          <Card3D
                            key={i}
                            intensity={5}
                            onClick={() => speakText(pv.phrase, 'en-US', pvKey)}
                            className={`cursor-pointer p-4 rounded-2xl border space-y-2 transition-all ${
                              active ? 'border-[#43D5ED] ring-1 ring-[#43D5ED]/45 bg-[#3478FF]/10' : `${subSurface} hover:border-[#8855FF]/60`
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(pv.phrase, 'en-US', pvKey);
                                }}
                                className="text-left text-base font-extrabold text-[#3478FF] dark:text-[#43D5ED] hover:underline flex items-center gap-1.5"
                              >
                                <span>{pv.phrase}</span>
                                {active && <EqualizerBars />}
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    speakText(pv.phrase, 'en-US', pvKey);
                                  }}
                                  className="p-1.5 rounded-lg text-[#3478FF] dark:text-[#43D5ED] hover:bg-[#3478FF]/10"
                                  title="Listen"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectWordForTranslation(pv.phrase);
                                  }}
                                  className="p-1.5 rounded-lg text-[#8855FF] hover:bg-[#8855FF]/10"
                                  title="Translate phrase"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            {pv.bnMeaning && (
                              <p className="text-sm font-bold font-[var(--font-bn)] text-emerald-500 dark:text-emerald-400">
                                {pv.bnMeaning}
                              </p>
                            )}
                            {pv.meaningEn && <p className={`text-xs leading-relaxed ${mutedText}`}>{pv.meaningEn}</p>}
                            {pv.exampleEn && (
                              <div className="pt-2 border-t border-[#293652]/20 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs font-medium leading-relaxed">{pv.exampleEn}</p>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      speakText(pv.exampleEn, 'en-US', `dict-pv-ex-${i}`);
                                    }}
                                    className={`p-1 rounded-md shrink-0 ${quietText} hover:text-[#3478FF]`}
                                    title="Listen example"
                                  >
                                    {speakingKey === `dict-pv-ex-${i}` ? <EqualizerBars /> : <Volume2 className="w-3 h-3" />}
                                  </button>
                                </div>
                                {pv.exampleBn && (
                                  <p className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{pv.exampleBn}</p>
                                )}
                              </div>
                            )}
                          </Card3D>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Collocations & Grammar Pattern */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {dictResult.collocations && dictResult.collocations.length > 0 && (
                    <div className="lg:col-span-7 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                        Common Collocations (Click to Listen)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {dictResult.collocations.map((col, i) => {
                          const key = `dict-col-${i}`;
                          const active = speakingKey === key;
                          return (
                            <Card3D
                              key={i}
                              intensity={4}
                              onClick={() => speakText(col.phrase, 'en-US', key)}
                              className={`cursor-pointer p-3.5 rounded-xl border transition-all ${
                                active ? 'border-[#43D5ED] ring-1 ring-[#43D5ED]/45 bg-[#3478FF]/10' : `${subSurface} hover:border-[#3478FF]`
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold">{col.phrase}</span>
                                {active ? <EqualizerBars className="text-[#43D5ED]" /> : <Volume2 className="w-3.5 h-3.5 opacity-55 shrink-0" />}
                              </div>
                              <div className={`text-xs font-[var(--font-bn)] mt-0.5 ${mutedText}`}>{col.bnMeaning}</div>
                            </Card3D>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {dictResult.grammarPattern && (
                    <div className="lg:col-span-5 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#8855FF]">Grammar Pattern</h3>
                      <Card3D intensity={4} className={`p-4 rounded-2xl border text-sm leading-relaxed ${subSurface}`}>
                        {dictResult.grammarPattern}
                      </Card3D>
                    </div>
                  )}
                </div>

                {/* Word Family + Synonyms + Antonyms (Click-to-Speak + Separate Lookup Button) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-[#293652]/25">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF]">Word Family</h3>
                    <div className="space-y-2">
                      {dictResult.wordFamily?.map((wf, i) => {
                        const key = `dict-wfam-${i}`;
                        const active = speakingKey === key;
                        return (
                          <div
                            key={i}
                            onClick={() => speakText(wf.word, 'en-US', key)}
                            className={`cursor-pointer w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all hover:-translate-y-0.5 ${
                              active ? 'border-[#43D5ED] bg-[#3478FF]/10' : `${subSurface} hover:border-[#3478FF]`
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold flex items-center gap-1.5">
                                <span>{wf.word}</span>
                                {active && <EqualizerBars className="text-[#43D5ED]" />}
                              </div>
                              <div className={`text-xs font-[var(--font-bn)] truncate ${mutedText}`}>
                                {wf.pos} · {wf.bnMeaning}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(wf.word, 'en-US', key);
                                }}
                                className="p-1.5 rounded-lg text-[#3478FF] hover:bg-[#3478FF]/15"
                                title="Pronounce"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDictQuery(wf.word);
                                }}
                                className="p-1.5 rounded-lg text-[#3478FF] hover:bg-[#3478FF]/15"
                                title="Look up in Dictionary"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">Synonyms</h3>
                    <div className="space-y-2">
                      {dictResult.synonyms?.map((syn, i) => {
                        const key = `dict-syn-${i}`;
                        const active = speakingKey === key;
                        return (
                          <div
                            key={i}
                            onClick={() => speakText(syn.word, 'en-US', key)}
                            className={`cursor-pointer w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all hover:-translate-y-0.5 ${
                              active ? 'border-emerald-400 bg-emerald-500/10' : `${subSurface} hover:border-emerald-400`
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold flex items-center gap-1.5">
                                <span>{syn.word}</span>
                                {active && <EqualizerBars className="text-emerald-400" />}
                              </div>
                              <div className={`text-xs font-[var(--font-bn)] truncate ${mutedText}`}>{syn.bnMeaning}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(syn.word, 'en-US', key);
                                }}
                                className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15"
                                title="Pronounce"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDictQuery(syn.word);
                                }}
                                className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15"
                                title="Look up in Dictionary"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">Antonyms</h3>
                    <div className="space-y-2">
                      {dictResult.antonyms?.map((ant, i) => {
                        const key = `dict-ant-${i}`;
                        const active = speakingKey === key;
                        return (
                          <div
                            key={i}
                            onClick={() => speakText(ant.word, 'en-US', key)}
                            className={`cursor-pointer w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all hover:-translate-y-0.5 ${
                              active ? 'border-rose-400 bg-rose-500/10' : `${subSurface} hover:border-rose-400`
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold flex items-center gap-1.5">
                                <span>{ant.word}</span>
                                {active && <EqualizerBars className="text-rose-400" />}
                              </div>
                              <div className={`text-xs font-[var(--font-bn)] truncate ${mutedText}`}>{ant.bnMeaning}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(ant.word, 'en-US', key);
                                }}
                                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                                title="Pronounce"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDictQuery(ant.word);
                                }}
                                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                                title="Look up in Dictionary"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Example Sentences */}
                {dictResult.examples && dictResult.examples.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-[#293652]/25">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                      Real-Life Examples
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {dictResult.examples.map((ex, i) => (
                        <Card3D key={i} intensity={5} className={`p-4 rounded-2xl border space-y-1.5 ${subSurface}`}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#3478FF] dark:text-[#43D5ED]">{ex.context}</span>
                            <button
                              type="button"
                              onClick={() => speakText(ex.en, 'en-US')}
                              className={`p-1 rounded-lg ${quietText} hover:text-[#3478FF]`}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-sm font-medium">{ex.en}</p>
                          <p className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{ex.bn}</p>
                        </Card3D>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className={`p-12 text-center rounded-3xl border ${surfaceCard}`}>
                {dictLoading ? (
                  <div className="flex flex-col items-center gap-3">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#3478FF]" />
                    <p className={`text-sm ${mutedText}`}>Loading "{dictQuery}"...</p>
                  </div>
                ) : (
                  <>
                    <BookOpen className="w-10 h-10 mx-auto text-[#3478FF] opacity-50 mb-3" />
                    <p className={`text-sm ${mutedText}`}>Type any word above to view its full entry.</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= 3. VOCABULARY & TRUE 3D FLIP FLASHCARDS ================= */}
        {activeTab === 'vocabulary' && (
          <div className="space-y-6 max-w-4xl mx-auto animate-fade-soft">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">3D Vocabulary Flashcards</h1>
                <p className={`text-sm ${mutedText}`}>
                  Click card background to flip in 3D · Click word or speaker to pronounce · {savedVocab.length} saved.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadStudySheetMarkdown(
                      'Vocabulary-Flashcards',
                      allFlashcards.map((c) => ({
                        term: c.word,
                        translation: c.meaning,
                        meta: c.pos,
                        example: c.example,
                      }))
                    )
                  }
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${subSurface} hover:border-[#3478FF]`}
                  title="Download Study Sheet (.md)"
                >
                  <Download className="w-3.5 h-3.5 text-[#3478FF]" />
                  <span>.md</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadStudySheetCsv(
                      'Vocabulary-Flashcards',
                      allFlashcards.map((c) => ({
                        term: c.word,
                        translation: c.meaning,
                        meta: c.pos,
                        example: c.example,
                      }))
                    )
                  }
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${subSurface} hover:border-emerald-400`}
                  title="Download Excel/CSV Study Sheet (.csv)"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>.csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVocabFormOpen((v) => !v)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-bold flex items-center gap-1.5 shadow-md hover:opacity-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>{vocabFormOpen ? 'Close' : 'Add Flashcard'}</span>
                </button>
              </div>
            </div>

            {vocabFormOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newVocabWord.trim() || !newVocabMeaning.trim()) return;
                  handleSaveVocabCard({
                    word: newVocabWord.trim(),
                    pos: newVocabPos,
                    meaning: newVocabMeaning.trim(),
                    example: newVocabExample.trim(),
                  });
                  setNewVocabWord('');
                  setNewVocabMeaning('');
                  setNewVocabExample('');
                  setVocabFormOpen(false);
                  setFlashcardIndex(0);
                  setIsFlipped(false);
                }}
                className={`p-5 rounded-3xl border grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-soft ${surfaceCard}`}
              >
                <input
                  type="text"
                  required
                  value={newVocabWord}
                  onChange={(e) => setNewVocabWord(e.target.value)}
                  placeholder="English word (e.g. Diligent)"
                  className={`px-3.5 py-2.5 rounded-xl border text-sm outline-none ${subSurface}`}
                />
                <select
                  value={newVocabPos}
                  onChange={(e) => setNewVocabPos(e.target.value)}
                  className={`px-3.5 py-2.5 rounded-xl border text-sm outline-none ${subSurface}`}
                >
                  <option value="Noun">Noun</option>
                  <option value="Verb">Verb</option>
                  <option value="Adjective">Adjective</option>
                  <option value="Adverb">Adverb</option>
                  <option value="Phrase">Phrase</option>
                </select>
                <input
                  type="text"
                  required
                  value={newVocabMeaning}
                  onChange={(e) => setNewVocabMeaning(e.target.value)}
                  placeholder="Bangla meaning (e.g. পরিশ্রমী)"
                  className={`px-3.5 py-2.5 rounded-xl border text-sm font-[var(--font-bn)] outline-none ${subSurface}`}
                />
                <input
                  type="text"
                  value={newVocabExample}
                  onChange={(e) => setNewVocabExample(e.target.value)}
                  placeholder="Real-life example sentence"
                  className={`px-3.5 py-2.5 rounded-xl border text-sm outline-none ${subSurface}`}
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                  >
                    Save to My Deck
                  </button>
                </div>
              </form>
            )}

            <div className={`flex items-center gap-3 px-4 py-3 rounded-2xl border ${surfaceCard}`}>
              <Search className="w-4 h-4 text-[#3478FF]" />
              <input
                type="text"
                value={vocabFilter}
                onChange={(e) => setVocabFilter(e.target.value)}
                placeholder="Filter flashcards (e.g. walk, verb, resilient)..."
                className="w-full bg-transparent outline-none text-sm"
              />
              {vocabFilter && (
                <button type="button" onClick={() => setVocabFilter('')} className={quietText}>
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {filteredFlashcards.length > 0 ? (
              (() => {
                const safeIdx = Math.min(flashcardIndex, filteredFlashcards.length - 1);
                const card = filteredFlashcards[safeIdx];
                return (
                  <div className="flex flex-col items-center space-y-6">
                    {/* True CSS 3D Flip Scene */}
                    <div
                      onClick={() => setIsFlipped(!isFlipped)}
                      className="flip-scene w-full max-w-xl h-80 cursor-pointer select-none"
                    >
                      <div className={`flip-card-inner ${isFlipped ? 'is-flipped' : ''}`}>
                        {/* Front Face */}
                        <div
                          className={`flip-card-face rounded-3xl border p-8 flex flex-col items-center justify-center text-center ${
                            theme === 'dark'
                              ? 'card-3d-dark bg-gradient-to-br from-[#131F3A] via-[#10182B] to-[#1A1638]'
                              : 'card-3d-light bg-gradient-to-br from-white via-[#F6F9FF] to-[#EDF2FC]'
                          }`}
                        >
                          <div className="absolute top-4 left-5 right-5 flex items-center justify-between text-xs">
                            <span className="font-bold text-[#3478FF] dark:text-[#43D5ED]">
                              {card.pos}
                              {card.isUserSaved ? ' · Saved' : ''}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(card.word, 'en-US', `fc-word-${card.id}`);
                                }}
                                className={`p-2 rounded-xl border ${
                                  speakingKey === `fc-word-${card.id}`
                                    ? 'border-[#43D5ED] bg-[#3478FF]/15 text-[#43D5ED]'
                                    : `${subSurface} hover:text-[#3478FF]`
                                }`}
                                title="Listen"
                              >
                                {speakingKey === `fc-word-${card.id}` ? <EqualizerBars /> : <Volume2 className="w-4 h-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(card.word, 'en-US', `fc-slow-${card.id}`, { slow: true });
                                }}
                                className={`px-2 py-2 rounded-xl border text-[11px] font-bold ${
                                  speakingKey === `fc-slow-${card.id}`
                                    ? 'border-amber-400 bg-amber-500/15 text-amber-400'
                                    : `${subSurface} hover:text-amber-400`
                                }`}
                                title="0.65× Slow pronunciation"
                              >
                                0.65×
                              </button>
                              {card.isUserSaved && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteVocabCard(card);
                                  }}
                                  className={`p-2 rounded-xl border ${subSurface} hover:text-rose-400`}
                                  title="Delete saved card"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakText(card.word, 'en-US', `fc-word-${card.id}`);
                              }}
                              className="text-4xl sm:text-5xl font-extrabold tracking-tight hover:text-[#43D5ED] transition-colors inline-flex items-center gap-3"
                              title="Click word to pronounce"
                            >
                              <span>{card.word}</span>
                              {speakingKey === `fc-word-${card.id}` && <EqualizerBars className="text-[#43D5ED]" />}
                            </button>
                            <p className={`text-xs font-medium ${quietText}`}>
                              Click card to flip · Card {safeIdx + 1} of {filteredFlashcards.length}
                            </p>
                          </div>
                        </div>

                        {/* Back Face */}
                        <div
                          className={`flip-card-face flip-card-back rounded-3xl border p-8 flex flex-col items-center justify-center text-center ${
                            theme === 'dark'
                              ? 'card-3d-dark bg-gradient-to-br from-[#0F2430] via-[#10182B] to-[#18243D]'
                              : 'card-3d-light bg-gradient-to-br from-[#ECFDF5] via-white to-[#EDF2FC]'
                          }`}
                        >
                          <div className="space-y-4 max-w-md">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                              Bangla Meaning
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakText(card.meaning, 'bn-BD', `fc-bn-${card.id}`);
                              }}
                              className="text-3xl font-extrabold font-[var(--font-bn)] hover:text-emerald-400 transition-colors inline-flex items-center gap-2"
                              title="Click to hear Bengali pronunciation"
                            >
                              <span>{card.meaning}</span>
                              {speakingKey === `fc-bn-${card.id}` && <EqualizerBars className="text-emerald-400" />}
                            </button>
                            {card.example && (
                              <p className={`text-sm italic leading-relaxed ${mutedText}`}>“{card.example}”</p>
                            )}
                            <div className="flex items-center justify-center gap-3 pt-2">
                              {card.example && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    speakText(card.example, 'en-US', `fc-ex-${card.id}`);
                                  }}
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${subSurface}`}
                                >
                                  {speakingKey === `fc-ex-${card.id}` ? (
                                    <EqualizerBars className="text-[#3478FF]" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5 text-[#3478FF]" />
                                  )}
                                  <span>Listen Example</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectWordForTranslation(card.word);
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold hover:bg-[#3478FF]/25"
                              >
                                Full Profile →
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setIsFlipped(false);
                          setFlashcardIndex((prev) => (prev > 0 ? prev - 1 : filteredFlashcards.length - 1));
                        }}
                        className={`px-6 py-3 rounded-2xl border font-semibold transition-colors ${surfaceCard}`}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsFlipped((f) => !f)}
                        className={`px-5 py-3 rounded-2xl border text-xs font-bold ${subSurface}`}
                      >
                        Flip 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsFlipped(false);
                          setFlashcardIndex((prev) => (prev < filteredFlashcards.length - 1 ? prev + 1 : 0));
                        }}
                        className="px-6 py-3 bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white font-semibold rounded-2xl shadow-lg hover:opacity-95"
                      >
                        Next Card
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className={`p-10 text-center rounded-3xl border space-y-3 ${surfaceCard}`}>
                <p className={`text-sm ${mutedText}`}>No flashcard matches "{vocabFilter}".</p>
                <button
                  type="button"
                  onClick={() => handleSelectWordForTranslation(vocabFilter)}
                  className="px-5 py-2.5 rounded-xl bg-[#3478FF] text-white text-xs font-semibold"
                >
                  Translate "{vocabFilter}" Instead
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= 4. GRAMMAR ANALYZER + GRAMMARLY RED FIXER ================= */}
        {activeTab === 'grammar' && (
          <div className="space-y-6 max-w-4xl mx-auto animate-fade-soft">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Grammar & POS Analyzer</h1>
              <p className={`text-sm ${mutedText}`}>
                Misspelled or grammatically wrong words turn red — click any red word to fix instantly.
              </p>
            </div>

            <div className={`p-4 rounded-3xl border space-y-2 ${surfaceCard}`}>
              <div className="flex items-center gap-3">
                <Brain className="w-5 h-5 text-[#3478FF] shrink-0" />
                <input
                  type="text"
                  value={grammarInput}
                  onChange={(e) => setGrammarInput(e.target.value)}
                  placeholder="Type a sentence (e.g. I is a studeent, She go to school)..."
                  className="w-full bg-transparent outline-none text-base font-medium"
                />
                {grammarLoading && <RefreshCw className="w-4 h-4 animate-spin text-[#3478FF] shrink-0" />}
                {grammarInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setGrammarInput('');
                      setGrammarResult(null);
                      setGrammarAssist(null);
                    }}
                    className={`p-1 rounded-lg ${quietText} hover:text-white`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <WritingFeedbackBar
                text={grammarInput}
                assist={grammarAssist}
                loading={grammarAssistLoading}
                theme={theme}
                onApplyFix={(original, replacement, offset) => {
                  const fixed = applySurgicalFix(grammarInput, original, replacement, offset);
                  const fixedLower = fixed.trim().toLowerCase();
                  const remainingIssues = (grammarAssist?.issues || []).filter(
                    (iss) => iss.original.toLowerCase() !== original.toLowerCase()
                  );
                  const nextAssist: WritingAssistResult = grammarAssist
                    ? {
                        ...grammarAssist,
                        inputText: fixed,
                        issues: remainingIssues,
                        isPerfect: remainingIssues.length === 0,
                        correctedSentence: remainingIssues.length === 0 ? fixed : grammarAssist.correctedSentence,
                      }
                    : {
                        inputText: fixed,
                        isBanglish: false,
                        banglishToBengali: '',
                        banglishToEnglish: '',
                        isPerfect: true,
                        correctedSentence: fixed,
                        issues: [],
                      };

                  grammarAssistAbortRef.current?.abort();
                  writingAssistCacheRef.current.set(fixedLower, nextAssist);
                  skipGrammarAssistTextRef.current = fixedLower;
                  skipGrammarAnalyzeTextRef.current = fixedLower;

                  setGrammarAssistLoading(false);
                  setGrammarAssist(nextAssist);
                  setGrammarInput(fixed);

                  if (remainingIssues.length === 0) {
                    runGrammarAnalyze(fixed, true);
                  } else {
                    grammarAbortRef.current?.abort();
                    setGrammarLoading(false);
                  }
                }}
                onApplyAll={(corrected) => {
                  const fixedLower = corrected.trim().toLowerCase();
                  const nextAssist: WritingAssistResult = {
                    inputText: corrected,
                    isBanglish: false,
                    banglishToBengali: '',
                    banglishToEnglish: '',
                    isPerfect: true,
                    correctedSentence: corrected,
                    issues: [],
                  };

                  grammarAssistAbortRef.current?.abort();
                  writingAssistCacheRef.current.set(fixedLower, nextAssist);
                  skipGrammarAssistTextRef.current = fixedLower;
                  skipGrammarAnalyzeTextRef.current = fixedLower;

                  setGrammarAssistLoading(false);
                  setGrammarAssist(nextAssist);
                  setGrammarInput(corrected);
                  runGrammarAnalyze(corrected, true);
                }}
              />
            </div>

            {grammarError && (
              <div className="flex items-center gap-2.5 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{grammarError}</span>
              </div>
            )}

            {grammarResult && (
              <div className={`p-6 sm:p-8 rounded-3xl border space-y-6 ${surfaceCard}`}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card3D intensity={5} className={`p-4 rounded-2xl border ${subSurface}`}>
                    <span className={`text-xs font-semibold ${quietText}`}>Tense</span>
                    <p className="text-base font-bold text-[#3478FF] dark:text-[#43D5ED] mt-1">{grammarResult.tense}</p>
                  </Card3D>
                  <Card3D intensity={5} className={`p-4 rounded-2xl border ${subSurface}`}>
                    <span className={`text-xs font-semibold ${quietText}`}>Structure</span>
                    <p className="text-base font-bold text-[#8855FF] dark:text-[#C4B5FD] mt-1">
                      {grammarResult.structure}
                    </p>
                  </Card3D>
                  <Card3D intensity={5} className={`p-4 rounded-2xl border ${subSurface}`}>
                    <span className={`text-xs font-semibold ${quietText}`}>Bangla Meaning</span>
                    <p className="text-base font-bold font-[var(--font-bn)] mt-1">{grammarResult.banglaTranslation}</p>
                  </Card3D>
                </div>

                {grammarResult.corrected && (
                  <div className="p-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-emerald-400">Polished Sentence</span>
                      <p className="text-base font-semibold mt-1">{grammarResult.corrected}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakText(grammarResult.corrected, 'en-US')}
                      className={`p-2 rounded-xl border ${subSurface} hover:text-emerald-400`}
                      title="Listen"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  <span className={`text-xs font-bold uppercase tracking-wider ${quietText}`}>
                    Parts of Speech Breakdown
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {grammarResult.analysis?.map((a, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleSelectWordForTranslation(a.token)}
                        className={`px-3.5 py-2.5 rounded-xl border text-left transition-all hover:-translate-y-0.5 shadow-sm ${getPosBadgeClass(
                          a.pos
                        )}`}
                      >
                        <div className="text-sm font-bold">{a.token}</div>
                        {a.bnMeaning && (
                          <div className="text-xs font-[var(--font-bn)] opacity-90">{a.bnMeaning}</div>
                        )}
                        <div className="text-[11px] opacity-75 mt-0.5">
                          {a.pos} · {a.role}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`p-4 rounded-2xl border ${subSurface}`}>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                    Explanation
                  </span>
                  <p className="text-sm mt-1.5 leading-relaxed font-[var(--font-bn)]">{grammarResult.explanation}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= 5. WORD FAMILY (3D CARDS + AUDIO) ================= */}
        {activeTab === 'wordfamily' && (
          <div className="space-y-6 max-w-5xl mx-auto animate-fade-soft">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Word Family Explorer</h1>
              <p className={`text-sm ${mutedText}`}>
                Explore all related Noun, Verb, Adjective, and Adverb forms from one root word.
              </p>
            </div>

            <div className="relative">
              <div
                className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border ${surfaceCard} focus-within:border-[#3478FF]`}
              >
                <Layers className="w-5 h-5 text-[#8855FF]" />
                <input
                  type="text"
                  value={familyRoot}
                  onFocus={() => setShowFamilySuggestions(true)}
                  onBlur={() => setTimeout(() => setShowFamilySuggestions(false), 160)}
                  onChange={(e) => {
                    setFamilyRoot(e.target.value);
                    setShowFamilySuggestions(true);
                  }}
                  placeholder="Type a root word (e.g. work, beauty, create, nice)..."
                  className="w-full bg-transparent outline-none text-base font-medium"
                />
                {familyLoading && <RefreshCw className="w-4 h-4 animate-spin text-[#8855FF] shrink-0" />}
              </div>

              {showFamilySuggestions && familySuggestions.length > 0 && (
                <div
                  className={`absolute left-0 right-0 mt-1.5 z-30 rounded-2xl border shadow-2xl overflow-hidden ${
                    theme === 'dark' ? 'bg-[#0C1324] border-[#293652]' : 'bg-white border-[#E4E9F3]'
                  }`}
                >
                  <div className="divide-y divide-[#293652]/20">
                    {familySuggestions.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setFamilyRoot(s.word);
                          setShowFamilySuggestions(false);
                          runWordFamily(s.word);
                        }}
                        className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 ${
                          theme === 'dark' ? 'hover:bg-[#18243D]' : 'hover:bg-[#EDF2FC]'
                        }`}
                      >
                        <span className="text-sm font-bold text-[#3478FF] dark:text-[#43D5ED]">{s.word}</span>
                        <span className="text-xs font-[var(--font-bn)]">{s.bnHint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {familyError && (
              <div className="flex items-center gap-2.5 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{familyError}</span>
              </div>
            )}

            {familyData && (
              <div className={`p-6 sm:p-8 rounded-3xl border space-y-6 ${surfaceCard}`}>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#293652]/25">
                  <div>
                    <span className={`text-xs font-semibold ${quietText}`}>Root Word</span>
                    <div className="flex flex-wrap items-center gap-3 mt-0.5">
                      <button
                        type="button"
                        onClick={() => speakText(familyData.root, 'en-US', 'wf-root')}
                        className="group inline-flex items-center gap-2 text-left"
                        title={`Pronounce ${familyData.root}`}
                      >
                        <h2 className="text-3xl font-extrabold text-[#3478FF] dark:text-[#43D5ED] uppercase group-hover:underline">
                          {familyData.root}
                        </h2>
                        <span className="p-1.5 rounded-lg bg-[#3478FF]/12 text-[#3478FF] dark:text-[#43D5ED]">
                          {speakingKey === 'wf-root' ? <EqualizerBars /> : <Volume2 className="w-4 h-4" />}
                        </span>
                      </button>
                      {familyData.rootMeaningBn && (
                        <span className="text-lg font-bold font-[var(--font-bn)]">{familyData.rootMeaningBn}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className={`text-xs font-mono ${quietText}`}>
                      {familyData.relations?.length || 0} forms
                    </span>
                    <div
                      className={`inline-flex items-center p-1 rounded-xl border ${
                        theme === 'dark'
                          ? 'bg-[#080E1E]/80 border-[#293652]'
                          : 'bg-[#F0F4FC] border-[#D5DFEE]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setFamilyViewMode('galaxy')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                          familyViewMode === 'galaxy'
                            ? 'bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white shadow-sm'
                            : `${mutedText} hover:text-[#3478FF]`
                        }`}
                      >
                        <Orbit className="w-3.5 h-3.5" />
                        <span>3D Galaxy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFamilyViewMode('grid')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                          familyViewMode === 'grid'
                            ? 'bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white shadow-sm'
                            : `${mutedText} hover:text-[#3478FF]`
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Grid View</span>
                      </button>
                    </div>
                  </div>
                </div>

                {familyViewMode === 'galaxy' ? (
                  <WordGalaxy3D
                    rootWord={familyData.root}
                    rootMeaningBn={familyData.rootMeaningBn}
                    relations={(familyData.relations || []).map((rel) => ({
                      word: rel.word,
                      pos: rel.relation,
                      meaningBn: rel.meaning,
                    }))}
                    theme={theme}
                    zeroLagMode={zeroLagMode}
                    onSpeak={speakText}
                    onTranslateWord={handleSelectWordForTranslation}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {familyData.relations?.map((rel, i) => {
                      const cardKey = `wf-card-${i}`;
                      const isSpeakingCard = speakingKey === cardKey;
                      return (
                        <Card3D
                          key={i}
                          intensity={6}
                          onClick={() => speakText(rel.word, 'en-US', cardKey)}
                          className={`cursor-pointer text-left p-5 rounded-2xl border transition-all hover:border-[#3478FF] ${
                            isSpeakingCard
                              ? 'border-[#3478FF] ring-2 ring-[#3478FF]/25 bg-[#3478FF]/10'
                              : subSurface
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-lg font-bold text-[#3478FF] dark:text-[#43D5ED]">
                              {rel.word}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`p-1.5 rounded-lg ${
                                  isSpeakingCard ? 'text-[#3478FF] dark:text-[#43D5ED]' : quietText
                                }`}
                                title={`Click card to listen to ${rel.word}`}
                              >
                                {isSpeakingCard ? <EqualizerBars /> : <Volume2 className="w-3.5 h-3.5" />}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectWordForTranslation(rel.word);
                                }}
                                className={`p-1.5 rounded-lg border transition-colors ${subSurface} text-[#3478FF] hover:bg-[#3478FF] hover:text-white`}
                                title={`Open full translation for ${rel.word}`}
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className={`text-xs font-semibold mt-0.5 ${quietText}`}>{rel.relation}</div>
                          <p className={`text-sm mt-2 font-[var(--font-bn)] ${mutedText}`}>{rel.meaning}</p>
                        </Card3D>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= 6. LEARNING CENTER & 6-QUESTION QUIZ ================= */}
        {activeTab === 'learning' && (
          <div className="space-y-6 max-w-4xl mx-auto animate-fade-soft">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Learning Practice</h1>
              <p className={`text-sm ${mutedText}`}>
                Sharpen Verb Forms (V1–V5), Parts of Speech, Banglish → English, and Grammar.
              </p>
            </div>

            {!quizStarted ? (
              <Card3D intensity={4} className={`p-10 sm:p-12 text-center rounded-3xl border space-y-6 ${surfaceCard}`}>
                <Award className="w-14 h-14 mx-auto text-[#3478FF]" />
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold">Daily Language Mastery</h2>
                  <p className={`text-sm max-w-md mx-auto ${mutedText}`}>
                    6 interactive questions with instant explanations covering Verbs, Grammar, Banglish, and Vocabulary.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuizStarted(true);
                    setQuizQuestionIdx(0);
                    setQuizScore(0);
                    setSelectedQuizOption(null);
                    setQuizChecked(false);
                  }}
                  className="px-8 py-3.5 bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white font-semibold rounded-2xl shadow-lg hover:opacity-95"
                >
                  Start Practice
                </button>
              </Card3D>
            ) : quizQuestionIdx < quizQuestions.length ? (
              (() => {
                const currentQ = quizQuestions[quizQuestionIdx];
                const progressPct = ((quizQuestionIdx + (quizChecked ? 1 : 0)) / quizQuestions.length) * 100;
                return (
                  <div className={`p-6 sm:p-8 rounded-3xl border space-y-6 ${surfaceCard}`}>
                    <div className="space-y-2">
                      <div className={`flex items-center justify-between text-xs font-semibold tabular-nums ${quietText}`}>
                        <span className="text-[#3478FF] dark:text-[#43D5ED]">{currentQ.topic}</span>
                        <span>
                          {quizQuestionIdx + 1} / {quizQuestions.length} · Score {quizScore}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#293652]/30 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#3478FF] via-[#8855FF] to-[#43D5ED] transition-all duration-500"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    <h2 className="text-xl sm:text-2xl font-bold">{currentQ.q}</h2>

                    <div className="space-y-3">
                      {currentQ.options.map((opt, i) => {
                        const isSelected = selectedQuizOption === i;
                        const isCorrect = i === currentQ.correct;
                        let styleClass = subSurface;
                        if (quizChecked) {
                          if (isCorrect) styleClass = 'border-emerald-500 bg-emerald-500/15 text-emerald-400';
                          else if (isSelected) styleClass = 'border-rose-500 bg-rose-500/15 text-rose-400';
                        } else if (isSelected) {
                          styleClass = 'border-[#3478FF] bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED]';
                        }
                        return (
                          <button
                            key={i}
                            type="button"
                            disabled={quizChecked}
                            onClick={() => setSelectedQuizOption(i)}
                            className={`w-full p-4 rounded-2xl border text-left font-semibold transition-all flex items-center justify-between ${styleClass}`}
                          >
                            <span>{opt}</span>
                            {quizChecked && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                          </button>
                        );
                      })}
                    </div>

                    {quizChecked && (
                      <div
                        className={`p-4 rounded-2xl border text-sm animate-fade-soft ${
                          selectedQuizOption === currentQ.correct
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        <p className="font-semibold">{currentQ.explain}</p>
                      </div>
                    )}

                    <div className="flex justify-end">
                      {!quizChecked ? (
                        <button
                          type="button"
                          disabled={selectedQuizOption === null}
                          onClick={() => {
                            if (selectedQuizOption === currentQ.correct) {
                              setQuizScore((prev) => prev + 10);
                            }
                            setQuizChecked(true);
                          }}
                          className="px-6 py-3 bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white font-semibold rounded-2xl shadow-lg disabled:opacity-50"
                        >
                          Check Answer
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setQuizChecked(false);
                            setSelectedQuizOption(null);
                            if (quizQuestionIdx < quizQuestions.length - 1) {
                              setQuizQuestionIdx((prev) => prev + 1);
                            } else {
                              setQuizQuestionIdx(quizQuestions.length);
                              confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
                            }
                          }}
                          className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-[#3478FF] text-white font-semibold rounded-2xl shadow-lg"
                        >
                          {quizQuestionIdx < quizQuestions.length - 1 ? 'Next Question →' : 'See Final Score'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <Card3D intensity={4} className={`p-12 text-center rounded-3xl border space-y-6 ${surfaceCard}`}>
                <Sparkles className="w-14 h-14 mx-auto text-emerald-400" />
                <h2 className="text-3xl font-extrabold">Practice Complete</h2>
                <p className="text-lg font-medium tabular-nums">
                  Final Score:{' '}
                  <span className="text-[#3478FF] dark:text-[#43D5ED] font-extrabold">
                    {quizScore} / {quizQuestions.length * 10}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuizStarted(false);
                    setQuizQuestionIdx(0);
                    setQuizScore(0);
                    setSelectedQuizOption(null);
                    setQuizChecked(false);
                  }}
                  className="px-8 py-3.5 bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white font-semibold rounded-2xl shadow-lg"
                >
                  Practice Again
                </button>
              </Card3D>
            )}
          </div>
        )}

        {/* ================= 7. SMART DATABASE HISTORY & PHRASE MEMORY ================= */}
        {activeTab === 'history' && (
          <div className="space-y-6 max-w-4xl mx-auto animate-fade-soft">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Saved Phrase Memory & History</h1>
                <p className={`text-sm ${mutedText}`}>
                  Everything you type is saved here and auto-suggested when you type similar phrases.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {filteredHistory.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadStudySheetMarkdown(
                          'Phrase History',
                          filteredHistory.map((item) => ({
                            term: item.text,
                            translation:
                              item.isBanglish && item.bengaliText
                                ? `${item.bengaliText}${item.englishText ? ` (${item.englishText})` : ''}`
                                : item.translatedText,
                            meta: item.entryType,
                            example: `${item.sourceLang.toUpperCase()} → ${item.targetLang.toUpperCase()}`,
                          }))
                        )
                      }
                      className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors hover:border-[#3478FF] ${subSurface}`}
                      title="Download Markdown Study Sheet"
                    >
                      <Download className="w-3.5 h-3.5 text-[#3478FF]" />
                      <span>Export .md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadStudySheetCsv(
                          'Phrase History',
                          filteredHistory.map((item) => ({
                            term: item.text,
                            translation:
                              item.isBanglish && item.bengaliText
                                ? `${item.bengaliText}${item.englishText ? ` (${item.englishText})` : ''}`
                                : item.translatedText,
                            meta: item.entryType,
                            example: `${item.sourceLang.toUpperCase()} → ${item.targetLang.toUpperCase()}`,
                          }))
                        )
                      }
                      className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors hover:border-emerald-400 ${subSurface}`}
                      title="Download CSV Study Sheet (UTF-8)"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Export .csv</span>
                    </button>
                  </>
                )}
                {!user && authReady && (
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Sync with Cloud DB</span>
                  </button>
                )}
              </div>
            </div>

            <div className={`flex items-center gap-3 px-4 py-3 rounded-2xl border ${surfaceCard}`}>
              <Search className="w-4 h-4 text-[#3478FF]" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search your saved phrases, Banglish, or translations..."
                className="w-full bg-transparent outline-none text-sm"
              />
              {historySearch && (
                <button type="button" onClick={() => setHistorySearch('')} className={quietText}>
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {filteredHistory.length > 0 ? (
              <div className={`rounded-3xl border overflow-hidden ${surfaceCard}`}>
                {filteredHistory.map((item) => {
                  const histSpeakKey = `hist-${item.id}`;
                  const histActive = speakingKey === histSpeakKey;
                  const speakTargetText =
                    item.isBanglish && item.bengaliText ? item.bengaliText : item.translatedText || item.text;
                  const speakTargetLang =
                    item.isBanglish && item.bengaliText ? 'bn' : item.targetLang || 'en';
                  return (
                    <div
                      key={item.id}
                      className={`p-4 sm:p-5 flex items-center justify-between gap-4 border-b last:border-0 transition-colors ${
                        theme === 'dark'
                          ? 'border-[#293652]/50 hover:bg-[#18243D]/40'
                          : 'border-[#E4E9F3] hover:bg-[#EDF2FC]/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectWordForTranslation(item.text)}
                        className="flex-1 text-left space-y-1 min-w-0"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className={item.isBanglish ? 'text-emerald-400' : 'text-[#3478FF] dark:text-[#43D5ED]'}>
                            {item.entryType}
                          </span>
                          {item.usageCount > 1 && (
                            <span className={quietText}>· Used {item.usageCount}×</span>
                          )}
                        </div>
                        <p className="text-sm sm:text-base font-bold truncate">{item.text}</p>
                        <p className={`text-xs font-[var(--font-bn)] truncate ${mutedText}`}>
                          {item.isBanglish && item.bengaliText
                            ? `${item.bengaliText}${item.englishText ? ` · ${item.englishText}` : ''}`
                            : item.translatedText}
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[11px] hidden sm:inline-flex items-center gap-1 ${quietText}`}>
                          <Clock className="w-3 h-3" />
                          {new Date(item.updatedAtMs).toLocaleDateString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakText(speakTargetText, speakTargetLang, histSpeakKey)}
                          className={`p-2 rounded-xl border transition-colors ${
                            histActive
                              ? 'border-[#3478FF] bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED]'
                              : `${subSurface} hover:text-[#3478FF] hover:border-[#3478FF]/40`
                          }`}
                          title="Listen to translation"
                        >
                          {histActive ? <EqualizerBars /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePhrase(item)}
                          className={`p-2 rounded-xl border transition-colors ${subSurface} hover:text-rose-400 hover:border-rose-500/40`}
                          title="Remove from memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className={`p-12 text-center rounded-3xl border space-y-2 ${surfaceCard}`}>
                <Database className="w-10 h-10 mx-auto text-[#3478FF] opacity-50" />
                <p className="text-sm font-semibold">
                  {historySearch ? `No saved phrases match "${historySearch}"` : 'Your phrase memory is ready'}
                </p>
                <p className={`text-xs ${mutedText}`}>
                  Type phrases like “I am Rony”, “I am a student”, or “ami ekjon student” in Translate — they save automatically for instant future auto-suggest.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <footer
        className={`mt-16 py-6 text-center text-xs border-t ${
          theme === 'dark'
            ? 'bg-[#080D1B] border-[#293652] text-[#77849F]'
            : 'bg-[#F5F7FC] border-[#E4E9F3] text-[#69748C]'
        }`}
      >
        <p>© 2026 {brand.name || 'Aurora3D'} Spatial 3D Translator & Language Mastery OS.</p>
      </footer>

      <LanguagePickerModal
        isOpen={langPickerMode !== null}
        onClose={() => setLangPickerMode(null)}
        allowAuto={langPickerMode === 'source'}
        title={
          langPickerMode === 'source'
            ? 'Select Source Language (110+ World Languages)'
            : langPickerMode === 'target'
            ? 'Select Target Language (110+ World Languages)'
            : langPickerMode === 'f2fA'
            ? 'Select Speaker A Language'
            : 'Select Speaker B Language'
        }
        selectedCode={
          langPickerMode === 'source'
            ? sourceLang
            : langPickerMode === 'target'
            ? targetLang
            : langPickerMode === 'f2fA'
            ? f2fLangA
            : f2fLangB
        }
        onSelect={(code) => {
          recordRecentLanguage(code);
          if (langPickerMode === 'source') {
            setSourceLang(code);
          } else if (langPickerMode === 'target') {
            setTargetLang(code);
          } else if (langPickerMode === 'f2fA') {
            setF2fLangA(code);
          } else if (langPickerMode === 'f2fB') {
            setF2fLangB(code);
          }
          setLangPickerMode(null);
        }}
        theme={theme}
      />

      <PronunciationCoach
        isOpen={coachOpen}
        onClose={() => setCoachOpen(false)}
        targetText={activeTranslatedText || translationResult?.inputText || ''}
        syllableBreakdown={translationResult?.syllableBreakdown}
        langCode={getSpeechCodeForLang(targetLang)}
        theme={theme}
        onSpeak={speakText}
      />

      <OfflineIndicator />
    </div>
  );
}
