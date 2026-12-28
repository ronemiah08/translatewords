export interface TranslationSuggestionItem {
  term: string;
  backTranslations: string[];
  frequency: 'common' | 'moderate' | 'rare';
  register?: string;
}

export interface TranslationSuggestionGroup {
  partOfSpeech: string;
  partOfSpeechTarget: string;
  items: TranslationSuggestionItem[];
}

export interface VerbFormEntry {
  formLabel: string;
  formCode: 'V1' | 'V2' | 'V3' | 'V4' | 'V5';
  word: string;
  phonetic: string;
  targetMeaning: string;
  usageNote: string;
  exampleSource: string;
  exampleTarget: string;
  isMatchedInput?: boolean;
}

export interface RelatedVerbSuggestion {
  verb: string;
  pattern: string;
  targetMeaning: string;
  v1?: string;
  v2?: string;
  v3?: string;
  v4?: string;
  v5?: string;
}

export interface PhrasalVerbEntry {
  phrase: string;
  meaningEn: string;
  meaningTarget: string;
  exampleSource: string;
  exampleTarget: string;
}

export interface PartOfSpeechFormEntry {
  partOfSpeech: string;
  partOfSpeechTarget: string;
  word: string;
  available: boolean;
  targetMeaning: string;
  definition: string;
  exampleSource: string;
  exampleTarget: string;
}

export interface PrepositionOrGrammarUsage {
  context: string;
  contextTarget: string;
  pattern: string;
  meaningTarget: string;
  exampleSource: string;
  exampleTarget: string;
}

export type SceneAnimationPreset =
  | 'park-walk'
  | 'office-typing'
  | 'spatial-cube'
  | 'conversation'
  | 'nature-bloom'
  | 'motion-run'
  | 'time-cycle'
  | 'study-desk'
  | 'fantasy-castle'
  | 'drama-stage'
  | 'travel-voyage';

export interface VisualUsageScene {
  id: string;
  title: string;
  titleTarget: string;
  partOfSpeech: string;
  meaningTarget: string;
  captionSource: string;
  captionTarget: string;
  animationPreset: SceneAnimationPreset;
  accentTone: 'blue' | 'purple' | 'cyan' | 'emerald' | 'amber' | 'rose';
  visualKeywords: string[];
  highlightWord: string;
}

export interface SynonymAntonymEntry {
  word: string;
  targetMeaning: string;
  nuance: string;
}

export interface WordFamilyEntry {
  word: string;
  partOfSpeech: string;
  relation: string;
  targetMeaning: string;
  exampleSource: string;
  exampleTarget: string;
}

export interface BreakdownToken {
  word: string;
  meaning: string;
  pos: string;
  posTarget: string;
}

export interface DetailedExample {
  context: string;
  en: string;
  target: string;
}

export type ContextSceneId =
  | 'Everyday'
  | 'IELTS Academic'
  | 'Corporate Email'
  | 'Hospital / Emergency'
  | 'Airport / Travel'
  | 'Legal / Formal'
  | 'Street Slang';

export type ToneVariantKey = 'standard' | 'casual' | 'corporate' | 'ieltsBand8';

export interface QuickTranslationResult {
  inputText: string;
  sourceLang: string;
  targetLang: string;
  detectedSourceLang?: string;
  detectedSourceLangName?: string;
  contextScene?: string;
  translatedText: string;
  phonetic: string;
  phoneticUk: string;
  syllableBreakdown?: string;
  emotionHex?: string;
  toneVariants?: {
    casual: string;
    corporate: string;
    ieltsBand8: string;
  };
  culturalRisk?: {
    level: 'safe' | 'caution' | 'risky';
    warningBn: string;
  };
  backTranslationXray?: string;
  nativeReactionBn?: string;
  isBanglish?: boolean;
  exactBengali?: string;
  exactEnglish?: string;
  quickExamples?: Array<{
    context: string;
    en: string;
    target: string;
  }>;
  detectedInfo: {
    inputType: 'word' | 'phrase' | 'sentence';
    primaryPos: string;
    primaryPosTarget: string;
    allPos: string[];
    verbFormDetected: string;
    verbType: string;
    grammarSummary: string;
    grammarSummaryTarget: string;
  };
  suggestionsByPos: TranslationSuggestionGroup[];
}

export interface VisionTranslateResult {
  extractedText: string;
  detectedLangCode: string;
  detectedLangName: string;
  translatedText: string;
  contextSummaryBn: string;
}

export interface ConversationTurn {
  id: string;
  speaker: 'A' | 'B';
  sourceLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  timestamp: number;
}

export interface WritingIssue {
  original: string;
  suggestions: string[];
  category: 'spelling' | 'grammar' | 'pos' | 'structure';
  partOfSpeechHint: string;
  explanationEn: string;
  explanationBn: string;
}

export interface WritingAssistResult {
  inputText: string;
  isBanglish: boolean;
  banglishToBengali: string;
  banglishToEnglish: string;
  isPerfect: boolean;
  correctedSentence: string;
  issues: WritingIssue[];
}

export interface TranslationDetailsResult {
  requestKey?: string;
  verbFormsSection: {
    hasVerbForms: boolean;
    baseVerb: string;
    verbCategory: string;
    note: string;
    isDerivedFromWordFamily?: boolean;
    forms: VerbFormEntry[];
    phrasalVerbs?: PhrasalVerbEntry[];
    relatedVerbs?: RelatedVerbSuggestion[];
  };
  partsOfSpeechForms: PartOfSpeechFormEntry[];
  specialUsagePatterns: PrepositionOrGrammarUsage[];
  visualUsageScenes: VisualUsageScene[];
  synonyms: SynonymAntonymEntry[];
  antonyms: SynonymAntonymEntry[];
  wordFamily: {
    root: string;
    rootTargetMeaning: string;
    members: WordFamilyEntry[];
  };
  breakdown: BreakdownToken[];
  examples: DetailedExample[];
}

export interface RichTranslationResult extends QuickTranslationResult {
  details?: TranslationDetailsResult | null;
}

export interface RichDictionaryResult {
  word: string;
  phonetic: string;
  phoneticUk: string;
  partOfSpeech: string;
  partOfSpeechBn: string;
  banglaMeaning: string;
  definitions: Array<{
    sense: string;
    bnSense: string;
    usageCase: string;
  }>;
  verbForms?: Array<{
    code: string;
    form: string;
    bnMeaning: string;
  }>;
  phrasalVerbs?: Array<{
    phrase: string;
    meaningEn: string;
    bnMeaning: string;
    exampleEn: string;
    exampleBn: string;
  }>;
  collocations: Array<{
    phrase: string;
    bnMeaning: string;
  }>;
  wordFamily: Array<{
    word: string;
    pos: string;
    bnMeaning: string;
  }>;
  synonyms: Array<{
    word: string;
    bnMeaning: string;
  }>;
  antonyms: Array<{
    word: string;
    bnMeaning: string;
  }>;
  examples: Array<{
    context: string;
    en: string;
    bn: string;
  }>;
  grammarPattern: string;
}

export type StoryWordLength = 20 | 50 | 100 | 500;

export type StoryGenreId =
  | 'daily-life'
  | 'fantasy'
  | 'drama'
  | 'ielts-speaking'
  | 'ielts-academic'
  | 'ielts-writing'
  | 'travel-diary'
  | 'workplace'
  | 'mystery'
  | 'science-tech'
  | 'moral-fable'
  | 'grammar-action';

export interface StoryEntry {
  genreId: StoryGenreId;
  genreLabel: string;
  emoji: string;
  bandTag: string;
  title: string;
  titleTarget: string;
  wordCountTarget: StoryWordLength;
  animationPreset: SceneAnimationPreset;
  accentTone: VisualUsageScene['accentTone'];
  storySource: string;
  storyTarget: string;
  ieltsTip: string;
  keyVocab: Array<{
    word: string;
    pos: string;
    meaningTarget: string;
  }>;
}

export interface StoryLibraryResponse {
  word: string;
  targetLang: string;
  wordCount: StoryWordLength;
  stories: StoryEntry[];
}

export interface SelectionTokenBreakdown {
  word: string;
  pos: string;
  posTarget: string;
  verbForm: string;
  baseVerb: string;
  meaningTarget: string;
}

export interface SelectionInspectResult {
  mode: 'word' | 'sentence';
  selectedText: string;
  targetLang: string;
  translation: string;
  phonetic: string;
  partOfSpeech: string;
  partOfSpeechTarget: string;
  verbForm: string;
  baseVerb: string;
  grammarNote: string;
  ieltsUsageNote: string;
  quickVerbForms: Array<{
    code: string;
    form: string;
    targetMeaning: string;
  }>;
  tokens: SelectionTokenBreakdown[];
}
