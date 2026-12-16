import type {
  QuickTranslationResult,
  RichDictionaryResult,
  TranslationDetailsResult,
} from '../types/language';

const STORAGE_PREFIX = 'aurora3d_fastcache_v3_';
const MAX_STORED_PER_BUCKET = 120;

interface CacheBucket<T> {
  entries: Array<[string, T]>;
}

/**
 * Persistent O(1) memory + localStorage LRU cache so repeated lookups across
 * Translate, Dictionary, Grammar, Word Family, Stories, and Inspector resolve in < 3ms!
 */
export class PersistentFastCache<T> {
  private map = new Map<string, T>();
  private storageKey: string;
  private saveTimer: number | null = null;

  constructor(bucketName: string, initialSeeds?: Array<[string, T]>) {
    this.storageKey = `${STORAGE_PREFIX}${bucketName}`;
    if (initialSeeds) {
      for (const [k, v] of initialSeeds) {
        this.map.set(k, v);
      }
    }
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheBucket<T>;
        if (parsed && Array.isArray(parsed.entries)) {
          for (const [k, v] of parsed.entries) {
            if (typeof k === 'string' && v !== undefined) {
              this.map.set(k, v);
            }
          }
        }
      }
    } catch {
      // Ignore storage read issues
    }
  }

  get(key: string): T | undefined {
    const val = this.map.get(key);
    if (val !== undefined) {
      // Refresh LRU order
      this.map.delete(key);
      this.map.set(key, val);
    }
    return val;
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  set(key: string, value: T): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= MAX_STORED_PER_BUCKET) {
      const oldest = this.map.keys().next().value;
      if (oldest) this.map.delete(oldest);
    }
    this.map.set(key, value);
    this.schedulePersist();
  }

  private schedulePersist(): void {
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      try {
        const entries = Array.from(this.map.entries()).slice(-MAX_STORED_PER_BUCKET);
        localStorage.setItem(this.storageKey, JSON.stringify({ entries }));
      } catch {
        // Ignore storage quota errors
      }
    }, 450);
  }
}

// ============================================================================
// INSTANT 0ms PRE-SEEDED CORE BILINGUAL PACK (ZERO LATENCY ON COMMON WORDS)
// ============================================================================
export const INSTANT_QUICK_SEEDS: Array<[string, QuickTranslationResult]> = [
  [
    'en::bn::nice',
    {
      inputText: 'nice',
      sourceLang: 'en',
      targetLang: 'bn',
      translatedText: 'সুন্দর / চমৎকার',
      phonetic: '/naɪs/',
      phoneticUk: '/naɪs/',
      detectedInfo: {
        inputType: 'word',
        primaryPos: 'Adjective',
        primaryPosTarget: 'বিশেষণ',
        allPos: ['Adjective'],
        verbFormDetected: 'Not a verb (Adjective)',
        verbType: 'Gradable Adjective (nice · nicer · nicest)',
        grammarSummary: 'Describes something pleasant, agreeable, kind, or subtly precise.',
        grammarSummaryTarget: 'মনোরম, দয়ালু, আকর্ষণীয় বা রুচিশীল কিছু বোঝাতে এই বিশেষণটি ব্যবহৃত হয়।',
      },
      suggestionsByPos: [
        {
          partOfSpeech: 'Adjective',
          partOfSpeechTarget: 'বিশেষণ',
          items: [
            { term: 'সুন্দর', backTranslations: ['nice', 'beautiful', 'lovely'], frequency: 'common', register: 'standard' },
            { term: 'চমৎকার', backTranslations: ['nice', 'wonderful', 'pleasant'], frequency: 'common', register: 'standard' },
            { term: 'মনোরম', backTranslations: ['pleasant', 'agreeable'], frequency: 'moderate', register: 'formal' },
            { term: 'দয়ালু', backTranslations: ['kind', 'friendly'], frequency: 'common', register: 'conversational' },
          ],
        },
      ],
    },
  ],
  [
    'en::bn::work',
    {
      inputText: 'work',
      sourceLang: 'en',
      targetLang: 'bn',
      translatedText: 'কাজ করা / কাজ',
      phonetic: '/wɜːrk/',
      phoneticUk: '/wɜːk/',
      detectedInfo: {
        inputType: 'word',
        primaryPos: 'Verb',
        primaryPosTarget: 'ক্রিয়াপদ',
        allPos: ['Verb', 'Noun'],
        verbFormDetected: 'V1 (Base Form)',
        verbType: 'Regular · Transitive / Intransitive',
        grammarSummary: 'Used as a verb for performing effort/tasks or functioning, and as a noun for a job or creation.',
        grammarSummaryTarget: 'কোনো কাজ সম্পাদন করা, চাকরি করা বা যন্ত্র চালু থাকা বোঝাতে ক্রিয়া ও বিশেষ্য উভয়ভাবেই ব্যবহৃত হয়।',
      },
      suggestionsByPos: [
        {
          partOfSpeech: 'Verb',
          partOfSpeechTarget: 'ক্রিয়াপদ',
          items: [
            { term: 'কাজ করা', backTranslations: ['work', 'labor', 'operate'], frequency: 'common', register: 'standard' },
            { term: 'চাকরি করা', backTranslations: ['be employed', 'work'], frequency: 'common', register: 'standard' },
            { term: 'কার্যকর হওয়া', backTranslations: ['succeed', 'function'], frequency: 'moderate', register: 'conversational' },
          ],
        },
        {
          partOfSpeech: 'Noun',
          partOfSpeechTarget: 'বিশেষ্য',
          items: [
            { term: 'কাজ / কর্ম', backTranslations: ['task', 'job', 'work'], frequency: 'common', register: 'standard' },
            { term: 'সৃষ্টিকর্ম', backTranslations: ['artwork', 'masterpiece'], frequency: 'moderate', register: 'formal' },
          ],
        },
      ],
    },
  ],
  [
    'en::bn::individual',
    {
      inputText: 'individual',
      sourceLang: 'en',
      targetLang: 'bn',
      translatedText: 'ব্যক্তি / স্বতন্ত্র',
      phonetic: '/ˌɪn.dɪˈvɪdʒ.u.əl/',
      phoneticUk: '/ˌɪn.dɪˈvɪdʒ.u.əl/',
      detectedInfo: {
        inputType: 'word',
        primaryPos: 'Noun',
        primaryPosTarget: 'বিশেষ্য',
        allPos: ['Noun', 'Adjective'],
        verbFormDetected: 'Not a verb (Derived verb: individualize)',
        verbType: 'Countable Noun / Adjective',
        grammarSummary: 'Refers to a single human being distinct from a group, or something designed for one person.',
        grammarSummaryTarget: 'একজন নির্দিষ্ট ব্যক্তি বা আলাদা ও স্বতন্ত্র কোনো কিছু বোঝাতে বিশেষ্য এবং বিশেষণ উভয়ভাবেই ব্যবহৃত হয়।',
      },
      suggestionsByPos: [
        {
          partOfSpeech: 'Noun',
          partOfSpeechTarget: 'বিশেষ্য',
          items: [
            { term: 'ব্যক্তি', backTranslations: ['individual', 'person'], frequency: 'common', register: 'formal' },
            { term: 'একক মানুষ', backTranslations: ['single person'], frequency: 'moderate', register: 'standard' },
          ],
        },
        {
          partOfSpeech: 'Adjective',
          partOfSpeechTarget: 'বিশেষণ',
          items: [
            { term: 'স্বতন্ত্র', backTranslations: ['distinct', 'separate', 'individual'], frequency: 'common', register: 'academic' },
            { term: 'ব্যক্তিগত', backTranslations: ['personal', 'private'], frequency: 'common', register: 'standard' },
          ],
        },
      ],
    },
  ],
];

export const INSTANT_DICT_SEEDS: Array<[string, RichDictionaryResult]> = [
  [
    'nice',
    {
      word: 'nice',
      phonetic: '/naɪs/',
      phoneticUk: '/naɪs/',
      partOfSpeech: 'adjective',
      partOfSpeechBn: 'বিশেষণ',
      banglaMeaning: 'চমৎকার, সুন্দর, মনোরম, ভালো, দয়ালু বা সূক্ষ্ম',
      definitions: [
        {
          sense: 'Pleasant, enjoyable, or attractive in quality or appearance.',
          bnSense: 'মনোরম, আনন্দদায়ক বা দেখতে আকর্ষণীয়।',
          usageCase: 'Describing weather, a place, a meal, or a positive everyday experience.',
        },
        {
          sense: 'Kind, polite, friendly, and considerate toward others.',
          bnSense: 'দয়ালু, ভদ্র, অমায়িক ও সহানুভূতিশীল।',
          usageCase: 'Complimenting someone’s warm personality or helpful gesture.',
        },
        {
          sense: 'Subtle, precise, or requiring careful judgment (formal/IELTS academic).',
          bnSense: 'সূক্ষ্ম, নিখুঁত বা গভীর মনোযোগের দাবি রাখে এমন।',
          usageCase: 'Academic writing when noting a fine distinction between two arguments.',
        },
      ],
      verbForms: [],
      collocations: [
        { phrase: 'have a nice day', bnMeaning: 'আপনার দিনটি শুভ হোক' },
        { phrase: 'nice to meet you', bnMeaning: 'আপনার সাথে পরিচিত হয়ে ভালো লাগল' },
        { phrase: 'a nice walk in the park', bnMeaning: 'পার্কে একটি মনোরম হাঁটা' },
        { phrase: 'a nice distinction', bnMeaning: 'একটি সূক্ষ্ম পার্থক্য (IELTS)' },
      ],
      wordFamily: [
        { word: 'nicely', pos: 'adverb', bnMeaning: 'সুন্দরভাবে, চমৎকারভাবে' },
        { word: 'niceness', pos: 'noun', bnMeaning: 'সৌন্দর্য, ভদ্রতা, অমায়িকতা' },
        { word: 'nicety', pos: 'noun', bnMeaning: 'সূক্ষ্মতা, শিষ্টাচারের সূক্ষ্ম দিক' },
        { word: 'nicer', pos: 'adjective', bnMeaning: 'আরও সুন্দর / আরও ভালো' },
        { word: 'nicest', pos: 'adjective', bnMeaning: 'সবচেয়ে সুন্দর / সেরা' },
      ],
      synonyms: [
        { word: 'pleasant', bnMeaning: 'মনোরম' },
        { word: 'delightful', bnMeaning: 'আনন্দদায়ক' },
        { word: 'courteous', bnMeaning: 'ভদ্র ও বিনয়ী' },
        { word: 'agreeable', bnMeaning: 'প্রীতিকর' },
      ],
      antonyms: [
        { word: 'unpleasant', bnMeaning: 'অপ্রীতিকর' },
        { word: 'harsh', bnMeaning: 'কঠোর বা রূঢ়' },
        { word: 'disagreeable', bnMeaning: 'বিরক্তিকর' },
      ],
      examples: [
        {
          context: 'Everyday',
          en: 'It is a nice day for a walk in the park.',
          bn: 'পার্কে হাঁটার জন্য আজকের দিনটি চমৎকার।',
        },
        {
          context: 'Formal',
          en: 'It was remarkably nice of your team to guide the visiting students.',
          bn: 'অতিথি শিক্ষার্থীদের পথ দেখানো আপনাদের দলের অত্যন্ত ভদ্রতার পরিচয়।',
        },
        {
          context: 'Academic',
          en: 'The essay draws a nice distinction between economic growth and human well-being.',
          bn: 'রচনাটি অর্থনৈতিক প্রবৃদ্ধি এবং মানবিক কল্যাণের মধ্যে একটি সূক্ষ্ম পার্থক্য তুলে ধরেছে।',
        },
      ],
      grammarPattern: 'nice + noun (a nice place) · be + nice + to + infinitive / person (It is nice to meet you)',
    },
  ],
];

export const quickPersistentCache = new PersistentFastCache<QuickTranslationResult>('quick', INSTANT_QUICK_SEEDS);
export const detailsPersistentCache = new PersistentFastCache<TranslationDetailsResult>('details');
export const dictPersistentCache = new PersistentFastCache<RichDictionaryResult>('dict', INSTANT_DICT_SEEDS);
export const grammarPersistentCache = new PersistentFastCache<unknown>('grammar');
export const familyPersistentCache = new PersistentFastCache<unknown>('family');
