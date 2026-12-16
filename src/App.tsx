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
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type {
  QuickTranslationResult,
  RichDictionaryResult,
  RichTranslationResult,
  TranslationDetailsResult,
  WritingAssistResult,
} from './types/language';
import { getInstantWordSuggestions } from './data/wordSuggestions';
import { TranslationInsights } from './components/TranslationInsights';
import { IeltsStoryStudio } from './components/IeltsStoryStudio';
import { AdminModal, BrandEmblem, type BrandConfig } from './components/AdminModal';
import { Card3D } from './components/Card3D';
import { WritingFeedbackBar } from './components/WritingFeedbackBar';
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

const LANGUAGES = [
  { code: 'en', name: 'English', speechCode: 'en-US' },
  { code: 'bn', name: 'Bengali (বাংলা)', speechCode: 'bn-BD' },
  { code: 'hi', name: 'Hindi (हिन्दी)', speechCode: 'hi-IN' },
  { code: 'es', name: 'Spanish (Español)', speechCode: 'es-ES' },
  { code: 'fr', name: 'French (Français)', speechCode: 'fr-FR' },
  { code: 'de', name: 'German (Deutsch)', speechCode: 'de-DE' },
  { code: 'ar', name: 'Arabic (العربية)', speechCode: 'ar-SA' },
  { code: 'ja', name: 'Japanese (日本語)', speechCode: 'ja-JP' },
  { code: 'zh', name: 'Chinese (中文)', speechCode: 'zh-CN' },
];

const BRAND_STORAGE_KEY = 'aurora3d_brand_config_v1';
const VOICE_STORAGE_KEY = 'aurora3d_voice_profile_v1';

interface VoiceProfile {
  id: string;
  name: string;
  gender: 'female' | 'male';
  label: string;
  accentHint?: string;
  pitch: number;
  rate: number;
  preferredNames: string[];
  previewSample: string;
}

const VOICE_PROFILES: VoiceProfile[] = [
  // 3 Female / Girl Voices (Default: Aria)
  {
    id: 'aria',
    name: 'Aria',
    gender: 'female',
    label: 'Aria · Girl (Warm US)',
    accentHint: 'en-US',
    pitch: 1.14,
    rate: 0.96,
    preferredNames: ['aria', 'jenny', 'samantha', 'zira', 'ava', 'allison', 'google us english', 'female'],
    previewSample: 'Hi, I am Aria. Ready to translate clearly for you.',
  },
  {
    id: 'clara',
    name: 'Clara',
    gender: 'female',
    label: 'Clara · Girl (British IELTS)',
    accentHint: 'en-GB',
    pitch: 1.05,
    rate: 0.92,
    preferredNames: ['google uk english female', 'sonia', 'libby', 'serena', 'kate', 'martha', 'hazel', 'susan', 'female'],
    previewSample: 'Hello, I am Clara. Let us practise crisp British pronunciation.',
  },
  {
    id: 'maya',
    name: 'Maya',
    gender: 'female',
    label: 'Maya · Girl (Soft & Melodic)',
    accentHint: 'en-AU',
    pitch: 1.24,
    rate: 0.94,
    preferredNames: ['karen', 'moira', 'victoria', 'tessa', 'fiona', 'nabanita', 'tanisha', 'veena', 'heera', 'female'],
    previewSample: 'Hi there, I am Maya with a gentle and smooth reading voice.',
  },
  // 2 Male / Boy Voices
  {
    id: 'liam',
    name: 'Liam',
    gender: 'male',
    label: 'Liam · Boy (Deep & Calm)',
    accentHint: 'en-US',
    pitch: 0.78,
    rate: 0.94,
    preferredNames: ['david', 'guy', 'alex', 'mark', 'matthew', 'fred', 'pradeep', 'bashkar', 'ravi', 'male'],
    previewSample: 'Hello, I am Liam. I will read your translations in a calm voice.',
  },
  {
    id: 'noah',
    name: 'Noah',
    gender: 'male',
    label: 'Noah · Boy (British Crisp)',
    accentHint: 'en-GB',
    pitch: 0.86,
    rate: 0.96,
    preferredNames: ['google uk english male', 'daniel', 'ryan', 'george', 'arthur', 'oliver', 'james', 'male'],
    previewSample: 'Hey, I am Noah. Let us explore words with a sharp British tone.',
  },
];

const FEMALE_VOICE_HINTS = /female|woman|girl|samantha|zira|aria|jenny|sonia|libby|karen|moira|victoria|tessa|kate|serena|hazel|susan|fiona|ava|allison|nabanita|tanisha|heera|veena/i;
const MALE_VOICE_HINTS = /\bmale\b|man|boy|david|daniel|alex|guy|ryan|mark|matthew|george|arthur|oliver|fred|james|pradeep|bashkar|ravi/i;

function pickVoiceForProfile(
  voices: SpeechSynthesisVoice[],
  targetBcp47: string,
  profile: VoiceProfile
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const baseLang = targetBcp47.split('-')[0].toLowerCase();

  // For English, honor the voice profile's regional accent (US/UK/AU) unless UK Audio was explicitly requested
  const desiredBcp47 =
    baseLang === 'en' && targetBcp47.toLowerCase() === 'en-us' && profile.accentHint
      ? profile.accentHint
      : targetBcp47;

  const langPool = voices.filter((v) => v.lang.toLowerCase().startsWith(baseLang));
  const pool = langPool.length > 0 ? langPool : voices;

  // 1. Exact preferred voice name match inside language pool
  for (const hint of profile.preferredNames) {
    const found = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (found) return found;
  }

  // 2. Gender heuristic match inside desired region first, then full language pool
  const genderRegex = profile.gender === 'female' ? FEMALE_VOICE_HINTS : MALE_VOICE_HINTS;
  const oppositeRegex = profile.gender === 'female' ? MALE_VOICE_HINTS : FEMALE_VOICE_HINTS;

  const regionGenderMatch = pool.find(
    (v) => v.lang.toLowerCase() === desiredBcp47.toLowerCase() && genderRegex.test(v.name)
  );
  if (regionGenderMatch) return regionGenderMatch;

  const anyGenderMatch = pool.find((v) => genderRegex.test(v.name));
  if (anyGenderMatch) return anyGenderMatch;

  // 3. Avoid opposite gender if possible
  const nonOppositeRegion = pool.find(
    (v) => v.lang.toLowerCase() === desiredBcp47.toLowerCase() && !oppositeRegex.test(v.name)
  );
  if (nonOppositeRegion) return nonOppositeRegion;

  const exactRegion = pool.find((v) => v.lang.toLowerCase() === desiredBcp47.toLowerCase());
  if (exactRegion) return exactRegion;

  return pool[0] || null;
}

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
    'translate' | 'dictionary' | 'vocabulary' | 'grammar' | 'wordfamily' | 'learning' | 'history'
  >('translate');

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

  // Selected TTS Voice Profile (3 Girl/Female + 2 Boy/Male — Initially Female 'aria')
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(VOICE_STORAGE_KEY);
      if (saved && VOICE_PROFILES.some((v) => v.id === saved)) return saved;
    } catch {
      // Ignore storage errors
    }
    return 'aria';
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

  // Translation State (Two-Stage Progressive)
  const [sourceText, setSourceText] = useState('');
  const [sourceLang, setSourceLang] = useState('en');
  const [targetLang, setTargetLang] = useState('bn');
  const [quickLoading, setQuickLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [translationResult, setTranslationResult] = useState<RichTranslationResult | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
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
  const speakTimerRef = useRef<number | null>(null);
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

    if (sourceLang === 'en' && sourceText.trim().length > 0) {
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
  // PROGRESSIVE TWO-STAGE TRANSLATION (Stage 1 ~1s + Banglish Dual Auto-Convert)
  // ============================================================================
  const executeTranslation = useCallback(
    async (textToTranslate: string, src: string, tgt: string, force = false, silent = false) => {
      const cleaned = textToTranslate.trim();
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

      const key = `v2::${src}::${tgt}::${cleaned.toLowerCase()}`;
      const detailsKey = `${src}::${tgt}::${cleaned.toLowerCase()}`;
      const detailsCacheKey = `v4::${detailsKey}`;
      if (!force && lastTranslatedKeyRef.current === key) return;

      translateAbortRef.current?.abort();
      const controller = new AbortController();
      translateAbortRef.current = controller;

      if (!silent) {
        setTranslationError(null);
        setDetailsError(null);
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
          englishText: cachedQuick.exactEnglish || (src === 'en' && !cachedQuick.isBanglish ? cleaned : ''),
          bengaliText: cachedQuick.exactBengali || (tgt === 'bn' ? cachedQuick.translatedText : ''),
          sourceLang: src,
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
            { text: cleaned, sourceLang: src, targetLang: tgt },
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
            englishText: quickData.exactEnglish || (src === 'en' && !quickData.isBanglish ? cleaned : ''),
            bengaliText: quickData.exactBengali || (tgt === 'bn' ? quickData.translatedText : ''),
            sourceLang: src,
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
    [recordSavedPhrase]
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

    const key = `v2::${sourceLang}::${targetLang}::${cleanedLower}`;
    if (quickCacheRef.current.has(key)) {
      executeTranslation(cleaned, sourceLang, targetLang, false);
      return;
    }

    const timer = window.setTimeout(() => {
      executeTranslation(cleaned, sourceLang, targetLang, false);
    }, 520);

    return () => window.clearTimeout(timer);
  }, [sourceText, sourceLang, targetLang, executeTranslation]);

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

  const handleSwapLanguages = () => {
    const nextSource = targetLang;
    const nextTarget = sourceLang;
    const nextText = translationResult?.translatedText || sourceText;
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    if (nextText) setSourceText(nextText);
  };

  // Voice Input with Live Animated Waveform & Real-Time Interim Transcript
  const stopVoiceInput = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  const handleVoiceInput = () => {
    setVoiceFeedback(null);
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceFeedback('Voice input requires Chrome, Edge, or Safari with Speech Recognition enabled.');
      return;
    }

    if (isListening) {
      stopVoiceInput();
      return;
    }

    // Stop any active TTS before listening so mic doesn't hear speaker output
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingKey(null);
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

      const langObj = LANGUAGES.find((l) => l.code === sourceLang);
      recognition.lang = langObj?.speechCode || 'en-US';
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
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceFeedback('Microphone permission was blocked. Please allow mic access in your browser bar.');
        } else if (code === 'no-speech') {
          setVoiceFeedback('No speech detected. Click the mic and speak clearly.');
        } else if (code !== 'aborted') {
          setVoiceFeedback(`Voice capture issue (${code || 'unavailable'}). Please try again.`);
        }
        setIsListening(false);
        recognitionRef.current = null;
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
      setVoiceFeedback('Could not start microphone right now. Please check browser mic permission.');
    }
  };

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

  // Preload browser speech voices on mount so Listen works reliably on first click
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    const handleVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoices);
      if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
      window.speechSynthesis.cancel();
    };
  }, []);

  // Reliable Text-to-Speech helper with 5 selectable voices (3 Girl + 2 Boy, Female default)
  const speakText = useCallback(
    (text: string, langCode = 'en-US', controlKey?: string, overrideProfile?: VoiceProfile) => {
      const cleaned = text?.trim();
      if (!cleaned || typeof window === 'undefined' || !('speechSynthesis' in window)) return;

      const synth = window.speechSynthesis;
      const profile = overrideProfile || activeVoiceProfile;
      const activeKey = controlKey || `${langCode}:${cleaned.slice(0, 24)}`;

      // Clicking the currently playing button toggles audio off cleanly
      if (speakingKey === activeKey && synth.speaking) {
        synth.cancel();
        setSpeakingKey(null);
        return;
      }

      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }

      synth.cancel();
      synth.resume();

      const matched = LANGUAGES.find((l) => l.code === langCode);
      const targetBcp47 = matched ? matched.speechCode : langCode;
      const baseLang = targetBcp47.split('-')[0].toLowerCase();

      setSpeakingKey(activeKey);

      // 45ms delay prevents Chrome's bug where cancel() + speak() in the same tick swallows the new utterance
      speakTimerRef.current = window.setTimeout(() => {
        speakTimerRef.current = null;
        const voices = synth.getVoices();
        const chosenVoice = pickVoiceForProfile(voices, targetBcp47, profile);

        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang =
          chosenVoice?.lang ||
          (baseLang === 'en' && targetBcp47.toLowerCase() === 'en-us' && profile.accentHint
            ? profile.accentHint
            : targetBcp47);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }
        utterance.rate = profile.rate;
        utterance.pitch = profile.pitch;
        utterance.volume = 1;

        utterance.onstart = () => setSpeakingKey(activeKey);
        utterance.onend = () => setSpeakingKey((cur) => (cur === activeKey ? null : cur));
        utterance.onerror = () => setSpeakingKey((cur) => (cur === activeKey ? null : cur));

        synth.resume();
        synth.speak(utterance);
      }, 45);
    },
    [speakingKey, activeVoiceProfile]
  );

  const navItems: Array<{ id: typeof activeTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'translate', label: 'Translate', icon: Languages },
    { id: 'dictionary', label: 'Dictionary', icon: BookOpen },
    { id: 'vocabulary', label: 'Vocabulary', icon: Award },
    { id: 'grammar', label: 'Grammar', icon: Brain },
    { id: 'wordfamily', label: 'Word Family', icon: Layers },
    { id: 'learning', label: 'Learning', icon: Compass },
    { id: 'history', label: 'History', icon: HistoryIcon },
  ];

  const surfaceCard =
    theme === 'dark' ? 'card-3d-dark' : 'card-3d-light';
  const subSurface =
    theme === 'dark' ? 'bg-[#0D1527]/95 border-[#293652]' : 'bg-[#F7F9FE] border-[#E4E9F3]';
  const mutedText = theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]';
  const quietText = theme === 'dark' ? 'text-[#77849F]' : 'text-[#69748C]';

  const copyToClipboard = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
  };

  return (
    <div
      className={`min-h-screen transition-colors duration-300 font-sans ${
        theme === 'dark' ? 'bg-[#080D1B] text-[#F4F6FF]' : 'bg-[#F5F7FC] text-[#18213A]'
      }`}
    >
      {/* ================= REFINED PREMIUM NAVBAR ================= */}
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-xl transition-colors ${
          theme === 'dark' ? 'bg-[#080D1B]/90 border-[#293652]' : 'bg-white/92 border-[#E4E9F3]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Custom Brand Emblem & Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('translate')}
            className="flex items-center gap-3 shrink-0 group"
          >
            <BrandEmblem brand={brand} size={36} />
            <span className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-[#3478FF] via-[#8855FF] to-[#43D5ED] bg-clip-text text-transparent whitespace-nowrap">
              {brand.name || 'Aurora3D'}
            </span>
          </button>

          {/* Zone 2: Clean Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 text-sm font-semibold">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? theme === 'dark'
                        ? 'text-[#43D5ED] bg-[#18243D] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'text-[#4169F5] bg-[#EDF2FC]'
                      : theme === 'dark'
                        ? 'text-[#A8B3CC] hover:text-white hover:bg-[#18243D]/40'
                        : 'text-[#69748C] hover:text-[#18213A] hover:bg-[#EDF2FC]/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Cloud Sync Auth + Theme Toggle + Admin */}
          <div className="flex items-center gap-2 shrink-0">
            {authReady && (
              user ? (
                <div className="flex items-center gap-1.5">
                  <div
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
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
                    <span className="hidden sm:inline max-w-[90px] truncate">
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
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                    theme === 'dark'
                      ? 'bg-[#18243D] border-[#293652] text-[#43D5ED] hover:border-[#43D5ED]'
                      : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#4169F5] hover:border-[#4169F5]'
                  }`}
                  title="Sign in with Google to sync your saved phrases & flashcards across devices"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cloud Sync</span>
                  <span className="sm:hidden">Sync</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className={`p-2.5 rounded-xl border transition-colors ${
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
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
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

        {/* Scrollbar-free Mobile Swipeable Navigation */}
        <div
          className={`lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar px-4 py-2 border-t touch-pan-x ${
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authMessage && (
          <div className="mb-4 px-4 py-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 text-amber-400 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{authMessage}</span>
            <button type="button" onClick={() => setAuthMessage(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ================= 1. TRANSLATE WORKSPACE ================= */}
        {activeTab === 'translate' && (
          <div className="space-y-6">
            {/* Primary 3D Dual Translator Card */}
            <div className={`rounded-3xl border transition-all ${surfaceCard}`}>
              {/* Top Language & Voice Bar */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b ${
                  theme === 'dark' ? 'border-[#293652]' : 'border-[#E4E9F3]'
                }`}
              >
                <div className="flex items-center gap-2 sm:gap-3">
                  <select
                    aria-label="Source language"
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold border outline-none ${
                      theme === 'dark'
                        ? 'bg-[#18243D] border-[#293652] text-[#F4F6FF]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A]'
                    }`}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleSwapLanguages}
                    className={`p-2 rounded-xl border transition-colors ${
                      theme === 'dark'
                        ? 'bg-[#18243D] border-[#293652] text-[#43D5ED] hover:bg-[#202D49]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#4169F5] hover:bg-[#E2E8F8]'
                    }`}
                    title="Swap languages"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                  </button>

                  <select
                    aria-label="Target language"
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold border outline-none ${
                      theme === 'dark'
                        ? 'bg-[#18243D] border-[#293652] text-[#F4F6FF]'
                        : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A]'
                    }`}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Voice Switcher (3 Girl/Female + 2 Boy/Male — Initially Female Aria) */}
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
                          const sampleText = sourceText.trim() || nextProfile.previewSample;
                          speakText(sampleText, sourceText.trim() ? sourceLang : 'en-US', 'voice-preview', nextProfile);
                        }
                      }}
                      className={`pl-8 pr-3 py-2 rounded-xl text-xs sm:text-sm font-semibold border outline-none transition-colors ${
                        theme === 'dark'
                          ? 'bg-[#18243D] border-[#293652] text-[#F4F6FF] hover:border-[#3478FF]'
                          : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#18213A] hover:border-[#4169F5]'
                      }`}
                    >
                      <optgroup label="Girl / Female Voices (3)">
                        {VOICE_PROFILES.filter((v) => v.gender === 'female').map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Boy / Male Voices (2)">
                        {VOICE_PROFILES.filter((v) => v.gender === 'male').map((v) => (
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
                      const sampleText = sourceText.trim() || activeVoiceProfile.previewSample;
                      speakText(sampleText, sourceText.trim() ? sourceLang : 'en-US', 'voice-preview');
                    }}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                      speakingKey === 'voice-preview'
                        ? 'bg-[#3478FF]/20 border-[#3478FF] text-[#3478FF] dark:text-[#43D5ED]'
                        : theme === 'dark'
                          ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]'
                          : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#18213A] hover:border-[#4169F5]'
                    }`}
                    title={`Test ${activeVoiceProfile.name}'s voice`}
                  >
                    {speakingKey === 'voice-preview' ? (
                      <span className="inline-flex items-center gap-0.5 h-3.5" aria-hidden="true">
                        {[0, 1, 2, 3].map((b) => (
                          <span
                            key={b}
                            className="w-0.5 h-3 rounded-full bg-[#3478FF] dark:bg-[#43D5ED] animate-voice-bar"
                            style={{ animationDelay: `${b * 0.12}s` }}
                          />
                        ))}
                      </span>
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">Test</span>
                  </button>
                </div>
              </div>

              {/* Dual Panels */}
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#293652]/30">
                {/* Source Input Panel + Smart DB Phrase Memory + Grammarly Red Checker */}
                <div className="p-5 flex flex-col justify-between min-h-[255px] relative">
                  <div className="relative flex-1">
                    <textarea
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
                      placeholder="Type English, বাংলা, or Banglish (e.g. ami ekjon student, I am a student)..."
                      className={`w-full h-32 pr-8 bg-transparent resize-none outline-none text-lg sm:text-xl font-medium leading-relaxed ${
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
                        className={`absolute left-0 right-0 top-[8.2rem] z-30 rounded-2xl border shadow-2xl overflow-hidden ${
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
                    {isListening && (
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
                              <Mic className="w-4 h-4" />
                            </div>
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-rose-500 dark:text-rose-400 tracking-wide">
                                Listening... Speak now
                              </span>
                              <div className="flex items-center gap-0.5 h-4" aria-hidden="true">
                                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((bar) => (
                                  <span
                                    key={bar}
                                    className="w-0.5 rounded-full bg-gradient-to-t from-[#3478FF] via-[#8855FF] to-[#43D5ED] animate-voice-bar"
                                    style={{
                                      height: `${bar % 2 === 0 ? 14 : 10}px`,
                                      animationDelay: `${bar * 0.08}s`,
                                    }}
                                  />
                                ))}
                              </div>
                            </div>
                            <p className={`text-xs truncate mt-0.5 ${mutedText}`}>
                              {liveTranscript ? `“${liveTranscript}”` : 'Capturing your voice in real time...'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={stopVoiceInput}
                          className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-600 transition-colors shrink-0"
                        >
                          Stop
                        </button>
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

                  {/* Input Bottom Toolbar */}
                  <div className="flex items-center justify-between gap-3 pt-3 mt-3 border-t border-[#293652]/20">
                    <div className="flex items-center gap-2">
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
                        title={isListening ? 'Stop voice input' : 'Voice input'}
                      >
                        {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        {isListening && <span className="hidden sm:inline">Listening</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => speakText(sourceText, sourceLang, 'source-input')}
                        disabled={!sourceText.trim()}
                        className={`px-2.5 py-2 rounded-xl border transition-all disabled:opacity-40 flex items-center gap-1.5 text-xs font-semibold ${
                          speakingKey === 'source-input'
                            ? 'bg-[#3478FF]/20 border-[#3478FF] text-[#3478FF] dark:text-[#43D5ED]'
                            : theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white hover:border-[#3478FF]'
                              : 'bg-[#EDF2FC] border-[#E4E9F3] text-[#69748C] hover:text-[#18213A] hover:border-[#4169F5]'
                        }`}
                        title="Listen to input"
                      >
                        {speakingKey === 'source-input' ? (
                          <span className="inline-flex items-center gap-0.5 h-4" aria-hidden="true">
                            {[0, 1, 2, 3].map((b) => (
                              <span
                                key={b}
                                className="w-0.5 h-3.5 rounded-full bg-[#3478FF] dark:bg-[#43D5ED] animate-voice-bar"
                                style={{ animationDelay: `${b * 0.12}s` }}
                              />
                            ))}
                          </span>
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                        <span className="hidden sm:inline">
                          {speakingKey === 'source-input' ? 'Playing...' : 'Listen'}
                        </span>
                      </button>

                      <span className={`text-xs tabular-nums ${quietText}`}>
                        {sourceText.length} / 5000
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowTranslateSuggestions(false);
                        executeTranslation(sourceText, sourceLang, targetLang, true);
                      }}
                      disabled={quickLoading || !sourceText.trim()}
                      className="px-5 py-2.5 bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-md hover:opacity-95 disabled:opacity-50 transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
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

                {/* Target Output Panel + Banglish Dual Conversion (Exact বাংলা + Exact English) */}
                <div
                  className={`p-5 flex flex-col justify-between min-h-[255px] rounded-b-3xl lg:rounded-bl-none lg:rounded-r-3xl ${
                    theme === 'dark' ? 'bg-[#0C1324]/75' : 'bg-[#F8FAFF]'
                  }`}
                >
                  <div className="flex-1 space-y-3">
                    {quickLoading ? (
                      <div className="h-36 flex flex-col justify-center gap-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-[#3478FF] dark:text-[#43D5ED]">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>
                            {looksLikeBanglish(sourceText)
                              ? 'Banglish detected · Converting to exact বাংলা & English...'
                              : 'Translating...'}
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
                      <div className="space-y-4 animate-fade-soft">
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

                            <div className="grid grid-cols-1 gap-3">
                              {/* Exact Bengali Box */}
                              <Card3D
                                intensity={4}
                                className={`p-3.5 rounded-2xl border ${
                                  theme === 'dark'
                                    ? 'bg-[#10182B] border-emerald-500/35'
                                    : 'bg-white border-emerald-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                                    Exact বাংলা
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        speakText(
                                          translationResult.exactBengali ||
                                            writingAssist?.banglishToBengali ||
                                            translationResult.translatedText,
                                          'bn-BD',
                                          'banglish-bn'
                                        )
                                      }
                                      className={`p-1.5 rounded-lg border ${subSurface} hover:text-emerald-400`}
                                      title="Listen to Bengali"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyToClipboard(
                                          translationResult.exactBengali ||
                                            writingAssist?.banglishToBengali ||
                                            translationResult.translatedText,
                                          'banglish-bn'
                                        )
                                      }
                                      className={`p-1.5 rounded-lg border ${subSurface} hover:text-emerald-400`}
                                      title="Copy Bengali"
                                    >
                                      {copiedKey === 'banglish-bn' ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                                <p className="text-xl sm:text-2xl font-extrabold font-[var(--font-bn)] leading-snug">
                                  {translationResult.exactBengali ||
                                    writingAssist?.banglishToBengali ||
                                    translationResult.translatedText}
                                </p>
                              </Card3D>

                              {/* Exact English Box */}
                              <Card3D
                                intensity={4}
                                className={`p-3.5 rounded-2xl border ${
                                  theme === 'dark'
                                    ? 'bg-[#10182B] border-[#3478FF]/40'
                                    : 'bg-white border-blue-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                                    Exact English
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        speakText(
                                          translationResult.exactEnglish ||
                                            writingAssist?.banglishToEnglish ||
                                            '',
                                          'en-US',
                                          'banglish-en'
                                        )
                                      }
                                      className={`p-1.5 rounded-lg border ${subSurface} hover:text-[#3478FF]`}
                                      title="Listen to English"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyToClipboard(
                                          translationResult.exactEnglish ||
                                            writingAssist?.banglishToEnglish ||
                                            '',
                                          'banglish-en'
                                        )
                                      }
                                      className={`p-1.5 rounded-lg border ${subSurface} hover:text-[#3478FF]`}
                                      title="Copy English"
                                    >
                                      {copiedKey === 'banglish-en' ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const en =
                                          translationResult.exactEnglish ||
                                          writingAssist?.banglishToEnglish ||
                                          '';
                                        if (en) handleSelectWordForTranslation(en);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-[11px] font-bold hover:bg-[#3478FF]/25"
                                    >
                                      Explore
                                    </button>
                                  </div>
                                </div>
                                <p className="text-lg sm:text-xl font-extrabold leading-snug">
                                  {translationResult.exactEnglish || writingAssist?.banglishToEnglish}
                                </p>
                              </Card3D>
                            </div>
                          </div>
                        ) : (
                          /* Standard Elevated Translation Output */
                          <div>
                            <p className="text-2xl sm:text-3xl font-extrabold leading-snug font-[var(--font-bn)]">
                              {translationResult.translatedText}
                            </p>
                            {(translationResult.phonetic || translationResult.phoneticUk) && (
                              <div className={`flex flex-wrap items-center gap-2.5 mt-1.5 text-xs font-mono ${mutedText}`}>
                                {translationResult.phonetic && <span>US {translationResult.phonetic}</span>}
                                {translationResult.phoneticUk && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>UK {translationResult.phoneticUk}</span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Instant POS & Verb Form Detection */}
                        <div
                          className={`pt-3 border-t text-xs space-y-1 ${
                            theme === 'dark' ? 'border-[#293652]/60' : 'border-[#E4E9F3]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#3478FF] dark:text-[#43D5ED]">
                              {translationResult.detectedInfo.primaryPos}
                            </span>
                            <span aria-hidden="true" className="opacity-45">
                              ·
                            </span>
                            <span className="font-bold font-[var(--font-bn)]">
                              {translationResult.detectedInfo.primaryPosTarget}
                            </span>
                            {translationResult.detectedInfo.verbFormDetected && (
                              <>
                                <span aria-hidden="true" className="opacity-45">
                                  ·
                                </span>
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
                    ) : (
                      <div className="h-36 flex flex-col justify-center gap-2">
                        <p className={`text-sm sm:text-base font-medium leading-relaxed ${quietText}`}>
                          Type in English, বাংলা, or Banglish — get instant translation, spell & grammar fixes, Verb Forms (V1–V5), and animated visuals.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Output Controls */}
                  <div className="flex items-center justify-between gap-3 pt-3 mt-3 border-t border-[#293652]/20">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!translationResult}
                        onClick={() =>
                          translationResult && speakText(translationResult.translatedText, targetLang, 'target-output')
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                          theme === 'dark'
                            ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white'
                            : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-[#18213A]'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Listen</span>
                      </button>
                      {sourceLang === 'en' && translationResult && !translationResult.isBanglish && (
                        <button
                          type="button"
                          onClick={() => speakText(translationResult.inputText, 'en-GB', 'target-uk')}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                            theme === 'dark'
                              ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white'
                              : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-[#18213A]'
                          }`}
                        >
                          UK Audio
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!translationResult}
                      onClick={() =>
                        translationResult && copyToClipboard(translationResult.translatedText, 'main-output')
                      }
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                        theme === 'dark'
                          ? 'bg-[#18243D] border-[#293652] text-[#A8B3CC] hover:text-white'
                          : 'bg-white border-[#E4E9F3] text-[#69748C] hover:text-[#18213A]'
                      }`}
                    >
                      {copiedKey === 'main-output' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'main-output' ? 'Copied' : 'Copy'}</span>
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
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-[#3478FF] dark:text-[#43D5ED]">
                        {dictResult.word}
                      </h2>
                      <span className="text-xl font-bold font-[var(--font-bn)]">{dictResult.banglaMeaning}</span>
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
                      onClick={() => speakText(dictResult.word, 'en-US')}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:border-[#3478FF] ${subSurface}`}
                    >
                      <Volume2 className="w-4 h-4 text-[#3478FF]" />
                      <span>US</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(dictResult.word, 'en-GB')}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 hover:border-[#43D5ED] ${subSurface}`}
                    >
                      <Volume2 className="w-4 h-4 text-[#43D5ED]" />
                      <span>UK</span>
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

                {/* Verb Forms (V1–V5) */}
                {dictResult.verbForms && dictResult.verbForms.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                      Verb Forms (V1–V5)
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {dictResult.verbForms.map((vf, i) => (
                        <Card3D key={i} intensity={6} className={`p-3.5 rounded-2xl border ${subSurface}`}>
                          <div className="font-mono text-[11px] font-bold text-[#3478FF] dark:text-[#43D5ED]">
                            {vf.code}
                          </div>
                          <div className="text-base font-bold mt-0.5">{vf.form}</div>
                          <div className={`text-xs font-[var(--font-bn)] mt-0.5 ${mutedText}`}>{vf.bnMeaning}</div>
                        </Card3D>
                      ))}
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
                      {dictResult.phrasalVerbs.map((pv, i) => (
                        <Card3D key={i} intensity={5} className={`p-4 rounded-2xl border space-y-2 ${subSurface}`}>
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectWordForTranslation(pv.phrase)}
                              className="text-left text-base font-extrabold text-[#3478FF] dark:text-[#43D5ED] hover:underline"
                            >
                              {pv.phrase}
                            </button>
                            <button
                              type="button"
                              onClick={() => speakText(pv.phrase, 'en', `dict-pv-${i}`)}
                              className="p-1.5 rounded-lg text-[#3478FF] dark:text-[#43D5ED] hover:bg-[#3478FF]/10 shrink-0"
                              title="Listen"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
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
                                  onClick={() => speakText(pv.exampleEn, 'en', `dict-pv-ex-${i}`)}
                                  className={`p-1 rounded-md shrink-0 ${quietText} hover:text-[#3478FF]`}
                                  title="Listen example"
                                >
                                  <Volume2 className="w-3 h-3" />
                                </button>
                              </div>
                              {pv.exampleBn && (
                                <p className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{pv.exampleBn}</p>
                              )}
                            </div>
                          )}
                        </Card3D>
                      ))}
                    </div>
                  </div>
                )}

                {/* Collocations & Grammar Pattern */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {dictResult.collocations && dictResult.collocations.length > 0 && (
                    <div className="lg:col-span-7 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                        Common Collocations
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {dictResult.collocations.map((col, i) => (
                          <Card3D key={i} intensity={4} className={`p-3.5 rounded-xl border ${subSurface}`}>
                            <div className="text-sm font-bold">{col.phrase}</div>
                            <div className={`text-xs font-[var(--font-bn)] mt-0.5 ${mutedText}`}>{col.bnMeaning}</div>
                          </Card3D>
                        ))}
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

                {/* Word Family + Synonyms + Antonyms */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-[#293652]/25">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF]">Word Family</h3>
                    <div className="space-y-2">
                      {dictResult.wordFamily?.map((wf, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setDictQuery(wf.word)}
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all hover:-translate-y-0.5 hover:border-[#3478FF] ${subSurface}`}
                        >
                          <div>
                            <div className="text-sm font-bold">{wf.word}</div>
                            <div className={`text-xs font-[var(--font-bn)] ${mutedText}`}>
                              {wf.pos} · {wf.bnMeaning}
                            </div>
                          </div>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#3478FF]" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">Synonyms</h3>
                    <div className="space-y-2">
                      {dictResult.synonyms?.map((syn, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setDictQuery(syn.word)}
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all hover:-translate-y-0.5 hover:border-emerald-400 ${subSurface}`}
                        >
                          <div>
                            <div className="text-sm font-bold">{syn.word}</div>
                            <div className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{syn.bnMeaning}</div>
                          </div>
                          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">Antonyms</h3>
                    <div className="space-y-2">
                      {dictResult.antonyms?.map((ant, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setDictQuery(ant.word)}
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all hover:-translate-y-0.5 hover:border-rose-400 ${subSurface}`}
                        >
                          <div>
                            <div className="text-sm font-bold">{ant.word}</div>
                            <div className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{ant.bnMeaning}</div>
                          </div>
                          <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
                        </button>
                      ))}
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
                  Click any card to flip in 3D · {savedVocab.length} saved in your deck.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVocabFormOpen((v) => !v)}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-bold flex items-center gap-1.5 shadow-md hover:opacity-95"
              >
                <Plus className="w-4 h-4" />
                <span>{vocabFormOpen ? 'Close' : 'Add Flashcard'}</span>
              </button>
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
                                  speakText(card.word, 'en-US');
                                }}
                                className={`p-2 rounded-xl border ${subSurface} hover:text-[#3478FF]`}
                                title="Listen"
                              >
                                <Volume2 className="w-4 h-4" />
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
                            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight">{card.word}</h2>
                            <p className={`text-xs font-medium ${quietText}`}>
                              Click to flip · Card {safeIdx + 1} of {filteredFlashcards.length}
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
                            <h2 className="text-3xl font-extrabold font-[var(--font-bn)]">{card.meaning}</h2>
                            {card.example && (
                              <p className={`text-sm italic leading-relaxed ${mutedText}`}>“{card.example}”</p>
                            )}
                            <div className="flex items-center justify-center gap-3 pt-2">
                              {card.example && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    speakText(card.example, 'en-US');
                                  }}
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${subSurface}`}
                                >
                                  <Volume2 className="w-3.5 h-3.5 text-[#3478FF]" />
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
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#293652]/25">
                  <div>
                    <span className={`text-xs font-semibold ${quietText}`}>Root Word</span>
                    <div className="flex items-baseline gap-3 mt-0.5">
                      <h2 className="text-3xl font-extrabold text-[#3478FF] dark:text-[#43D5ED] uppercase">
                        {familyData.root}
                      </h2>
                      {familyData.rootMeaningBn && (
                        <span className="text-lg font-bold font-[var(--font-bn)]">{familyData.rootMeaningBn}</span>
                      )}
                    </div>
                  </div>
                  <span className={`text-xs font-mono ${quietText}`}>
                    {familyData.relations?.length || 0} forms
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {familyData.relations?.map((rel, i) => (
                    <Card3D
                      key={i}
                      intensity={6}
                      onClick={() => handleSelectWordForTranslation(rel.word)}
                      className={`cursor-pointer text-left p-5 rounded-2xl border transition-colors hover:border-[#3478FF] ${subSurface}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-lg font-bold text-[#3478FF] dark:text-[#43D5ED]">{rel.word}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakText(rel.word, 'en-US');
                            }}
                            className={`p-1.5 rounded-lg ${quietText} hover:text-[#3478FF]`}
                            title={`Listen to ${rel.word}`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <ArrowUpRight className="w-4 h-4 text-[#3478FF]" />
                        </div>
                      </div>
                      <div className={`text-xs font-semibold mt-0.5 ${quietText}`}>{rel.relation}</div>
                      <p className={`text-sm mt-2 font-[var(--font-bn)] ${mutedText}`}>{rel.meaning}</p>
                    </Card3D>
                  ))}
                </div>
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
                {filteredHistory.map((item) => (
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
                        onClick={() => handleDeletePhrase(item)}
                        className={`p-2 rounded-xl border transition-colors ${subSurface} hover:text-rose-400 hover:border-rose-500/40`}
                        title="Remove from memory"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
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
        <p>© 2026 {brand.name || 'Aurora3D'} Translator & Language Learning Platform.</p>
      </footer>
    </div>
  );
}
