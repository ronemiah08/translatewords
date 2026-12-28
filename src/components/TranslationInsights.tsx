import React, { useState, useRef } from 'react';
import {
  Volume2,
  ArrowUpRight,
  Layers,
  BookOpen,
  GitBranch,
  Sparkles,
  Compass,
  Film,
  RefreshCw,
  GraduationCap,
  BookmarkPlus,
  Check,
} from 'lucide-react';
import type { RichTranslationResult } from '../types/language';
import { VisualUsageStudio } from './VisualUsageStudio';
import { SelectionInspectorLayer } from './SelectionInspectorPopup';
import { Card3D } from './Card3D';
import { EqualizerBars } from './EqualizerBars';

interface TranslationInsightsProps {
  result: RichTranslationResult;
  detailsLoading: boolean;
  detailsError: string | null;
  theme: 'dark' | 'light';
  onSpeak: (text: string, lang?: string, key?: string) => void;
  speakingKey?: string | null;
  onSelectWord: (word: string) => void;
  onJumpToStories?: () => void;
  onSaveVocab?: (card: { word: string; pos: string; meaning: string; example: string }) => void;
  isWordSaved?: boolean;
}

type InsightTab =
  | 'overview'
  | 'verbs'
  | 'pos'
  | 'visuals'
  | 'synonyms'
  | 'family'
  | 'examples';

const TABS: Array<{ id: InsightTab; label: string }> = [
  { id: 'overview', label: 'Meaning & Examples' },
  { id: 'verbs', label: 'Verb Forms & Phrasal Verbs' },
  { id: 'pos', label: 'Parts of Speech' },
  { id: 'visuals', label: 'Visuals & Video' },
  { id: 'synonyms', label: 'Synonyms & Antonyms' },
  { id: 'family', label: 'Word Family' },
  { id: 'examples', label: 'Real-Life Sentences' },
];

const VERB_FORM_ACCENTS: Record<string, string> = {
  V1: 'text-[#3478FF] dark:text-[#60A5FA]',
  V2: 'text-[#8855FF] dark:text-[#C084FC]',
  V3: 'text-[#06B6D4] dark:text-[#43D5ED]',
  V4: 'text-emerald-500 dark:text-emerald-400',
  V5: 'text-amber-500 dark:text-amber-400',
};

const POS_ACCENTS: Record<string, string> = {
  noun: 'text-[#3478FF] dark:text-[#60A5FA]',
  verb: 'text-emerald-500 dark:text-emerald-400',
  adjective: 'text-[#8855FF] dark:text-[#C084FC]',
  adverb: 'text-amber-500 dark:text-amber-400',
  preposition: 'text-[#06B6D4] dark:text-[#43D5ED]',
};

function getPosAccent(pos: string): string {
  const lower = pos.toLowerCase();
  for (const key of Object.keys(POS_ACCENTS)) {
    if (lower.includes(key)) return POS_ACCENTS[key];
  }
  return 'text-[#3478FF] dark:text-[#43D5ED]';
}

function FrequencyBars({ level }: { level: 'common' | 'moderate' | 'rare' }) {
  const filled = level === 'common' ? 3 : level === 'moderate' ? 2 : 1;
  return (
    <span className="inline-flex items-end gap-0.5 h-3 shrink-0" title={`Usage: ${level}`}>
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          className={`w-1 rounded-sm ${
            bar <= filled ? 'bg-[#3478FF] dark:bg-[#43D5ED]' : 'bg-slate-400/25'
          }`}
          style={{ height: `${bar * 3 + 2}px` }}
        />
      ))}
    </span>
  );
}

function DetailsLoadingBlock({ theme, label }: { theme: 'dark' | 'light'; label: string }) {
  return (
    <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
      <RefreshCw className="w-5 h-5 animate-spin text-[#3478FF] dark:text-[#43D5ED]" />
      <p className={`text-sm font-medium ${theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]'}`}>
        {label}
      </p>
    </div>
  );
}

export function TranslationInsights({
  result,
  detailsLoading,
  detailsError,
  theme,
  onSpeak,
  speakingKey = null,
  onSelectWord,
  onJumpToStories,
  onSaveVocab,
  isWordSaved = false,
}: TranslationInsightsProps) {
  const [activeTab, setActiveTab] = useState<InsightTab>('overview');
  const railRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ isDown: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const surfaceCard =
    theme === 'dark' ? 'card-3d-dark border-[#293652]' : 'card-3d-light border-[#E4E9F3]';
  const subSurface =
    theme === 'dark' ? 'bg-[#0D1527]/95 border-[#293652]' : 'bg-[#F7F9FE] border-[#E4E9F3]';
  const mutedText = theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]';
  const quietText = theme === 'dark' ? 'text-[#77849F]' : 'text-[#69748C]';

  const expectedKey = `${result.sourceLang}::${result.targetLang}::${result.inputText.trim().toLowerCase()}`;
  const isDetailsMatched =
    Boolean(result.details) &&
    (!result.details?.requestKey || result.details.requestKey === expectedKey);
  const details = isDetailsMatched ? result.details ?? null : null;
  const isLoadingDeep = detailsLoading || !details;

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const rail = railRef.current;
    if (!rail) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - rail.offsetLeft,
      scrollLeft: rail.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rail = railRef.current;
    if (!rail || !dragStateRef.current.isDown) return;
    const x = e.pageX - rail.offsetLeft;
    const walk = x - dragStateRef.current.startX;
    if (Math.abs(walk) > 4) {
      dragStateRef.current.moved = true;
      e.preventDefault();
      rail.scrollLeft = dragStateRef.current.scrollLeft - walk * 1.25;
    }
  };

  const handleMouseUpOrLeave = () => {
    dragStateRef.current.isDown = false;
  };

  // Combine quickExamples (instant from Stage 1) with details.examples for easy real-life preview
  const easyExamples =
    (details?.examples && details.examples.length > 0 ? details.examples.slice(0, 2) : result.quickExamples) || [];

  return (
    <div className={`rounded-3xl border overflow-hidden ${surfaceCard}`}>
      {/* SLEEK SCROLLBAR-FREE SWIPEABLE / DRAGGABLE TAB BAR */}
      <div
        className={`border-b px-4 sm:px-6 pt-3 ${
          theme === 'dark' ? 'border-[#293652] bg-[#0B1222]/85' : 'border-[#E4E9F3] bg-[#F8FAFF]'
        }`}
      >
        <div
          ref={railRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar select-none cursor-grab active:cursor-grabbing touch-pan-x"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (dragStateRef.current.moved) return;
                  setActiveTab(tab.id);
                }}
                className={`relative px-3.5 py-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#3478FF] dark:text-[#43D5ED]'
                    : theme === 'dark'
                      ? 'text-[#A8B3CC] hover:text-white'
                      : 'text-[#69748C] hover:text-[#18213A]'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-[#3478FF] to-[#43D5ED]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* CLEAN, SPACIOUS 3D CONTENT AREA */}
      <div className="p-5 sm:p-8">
        {/* ================= TAB 1: MEANING & EASY REAL-LIFE EXAMPLES ================= */}
        {activeTab === 'overview' && (
          <div className="space-y-8 animate-fade-soft">
            {/* Clean Word Summary + Grammar Snapshot */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-3">
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{result.inputText}</h2>
                    <span className="text-lg font-bold text-[#3478FF] dark:text-[#43D5ED] font-[var(--font-bn)]">
                      {result.detectedInfo.primaryPosTarget}
                    </span>
                  </div>

                  {onSaveVocab && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveVocab({
                          word: result.exactEnglish && result.isBanglish ? result.exactEnglish : result.inputText,
                          pos: result.detectedInfo.primaryPos || 'Word',
                          meaning: result.translatedText,
                          example: easyExamples[0]?.en || result.detectedInfo.grammarSummary || '',
                        })
                      }
                      className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                        isWordSaved
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500 dark:text-emerald-400'
                          : `${subSurface} hover:border-[#3478FF]`
                      }`}
                    >
                      {isWordSaved ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                      <span>{isWordSaved ? 'Saved to Vocab' : 'Save Word'}</span>
                    </button>
                  )}
                </div>

                <p className={`text-sm leading-relaxed max-w-2xl ${mutedText}`}>
                  {result.detectedInfo.grammarSummary}
                </p>
                <p className="text-sm leading-relaxed font-[var(--font-bn)]">
                  {result.detectedInfo.grammarSummaryTarget}
                </p>
              </div>

              {/* 3D Key-Value Grammar Card */}
              <Card3D intensity={4} className={`lg:col-span-4 p-5 rounded-2xl border space-y-2.5 text-xs ${subSurface}`}>
                <div className="flex justify-between gap-4">
                  <span className={quietText}>Part of Speech</span>
                  <span className="font-bold">{result.detectedInfo.primaryPos}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className={quietText}>All Roles</span>
                  <span className="font-semibold text-right">
                    {result.detectedInfo.allPos?.join(' · ') || result.detectedInfo.primaryPos}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className={quietText}>Verb Form</span>
                  <span className="font-bold text-[#3478FF] dark:text-[#43D5ED] text-right">
                    {result.detectedInfo.verbFormDetected}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className={quietText}>Type</span>
                  <span className="font-medium text-right">{result.detectedInfo.verbType}</span>
                </div>
              </Card3D>
            </div>

            {/* Easy Real-Life Examples Right on Overview */}
            {easyExamples.length > 0 && (
              <div className="space-y-3 pt-6 border-t border-[#293652]/25">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#3478FF] dark:text-[#43D5ED]">
                    <Sparkles className="w-4 h-4" />
                    <span>Easy Real-Life Examples</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('examples')}
                    className={`text-xs font-semibold hover:underline ${mutedText}`}
                  >
                    See more →
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {easyExamples.map((ex, idx) => (
                    <Card3D key={idx} intensity={4} className={`p-5 rounded-2xl border space-y-2 ${subSurface}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#8855FF] dark:text-[#C4B5FD]">{ex.context}</span>
                        <button
                          type="button"
                          onClick={() => onSpeak(ex.en, 'en-US')}
                          className={`p-1.5 rounded-lg ${quietText} hover:text-[#3478FF] transition-colors`}
                          title="Listen"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-sm sm:text-base font-semibold leading-snug">{ex.en}</p>
                      <p className={`text-xs sm:text-sm font-[var(--font-bn)] ${mutedText}`}>{ex.target}</p>
                    </Card3D>
                  ))}
                </div>
              </div>
            )}

            {/* Categorized Meanings by Part of Speech */}
            {result.suggestionsByPos && result.suggestionsByPos.length > 0 && (
              <div className="space-y-4 pt-6 border-t border-[#293652]/25">
                <div className="flex items-center gap-2 text-xs font-bold text-[#3478FF] dark:text-[#43D5ED]">
                  <BookOpen className="w-4 h-4" />
                  <span>Meanings by Part of Speech</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {result.suggestionsByPos.map((group, gIdx) => (
                    <Card3D key={gIdx} intensity={4} className={`p-5 rounded-2xl border space-y-3 ${subSurface}`}>
                      <div className="flex items-baseline justify-between border-b border-[#293652]/20 pb-2">
                        <span className={`text-sm font-bold ${getPosAccent(group.partOfSpeech)}`}>
                          {group.partOfSpeech}
                        </span>
                        <span className={`text-xs font-[var(--font-bn)] ${mutedText}`}>
                          {group.partOfSpeechTarget}
                        </span>
                      </div>

                      <div className="divide-y divide-[#293652]/15">
                        {group.items?.map((item, iIdx) => (
                          <div key={iIdx} className="py-2.5 flex items-start justify-between gap-4">
                            <div className="space-y-0.5">
                              <div className="text-base font-bold font-[var(--font-bn)]">{item.term}</div>
                              <div className={`text-xs ${mutedText}`}>
                                {item.backTranslations?.join(', ')}
                                {item.register ? ` · ${item.register}` : ''}
                              </div>
                            </div>
                            <FrequencyBars level={item.frequency || 'moderate'} />
                          </div>
                        ))}
                      </div>
                    </Card3D>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Navigation Row */}
            <div className="pt-6 border-t border-[#293652]/25 flex flex-wrap items-center justify-between gap-3">
              <div className={`text-xs ${mutedText}`}>
                {detailsLoading
                  ? `Loading full Verb Forms, POS & Visuals...`
                  : detailsError || ''}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('verbs')}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${subSurface} hover:border-[#3478FF]`}
                >
                  Verb Forms (V1–V5)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('pos')}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${subSurface} hover:border-[#3478FF]`}
                >
                  Parts of Speech
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('visuals')}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${subSurface} hover:border-[#3478FF]`}
                >
                  <Film className="w-3.5 h-3.5 text-[#3478FF] dark:text-[#43D5ED]" />
                  <span>Visuals & Video</span>
                </button>
                {onJumpToStories && (
                  <button
                    type="button"
                    onClick={onJumpToStories}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 transition-opacity shadow-sm"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>12 IELTS Stories</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: VERB FORMS (V1-V5) ================= */}
        {activeTab === 'verbs' && (
          <div className="space-y-6 animate-fade-soft">
            {isLoadingDeep && !detailsError ? (
              <DetailsLoadingBlock theme={theme} label={`Loading Verb Forms (V1–V5) for "${result.inputText}"...`} />
            ) : details ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-lg sm:text-xl font-extrabold tracking-tight">
                        {details.verbFormsSection?.hasVerbForms && details.verbFormsSection.forms?.length > 0
                          ? `Verb Forms — "${details.verbFormsSection.baseVerb}" (V1–V5)`
                          : `Verb Forms — "${result.inputText}"`}
                      </h3>
                      {details.verbFormsSection?.isDerivedFromWordFamily &&
                        details.verbFormsSection.baseVerb && (
                          <button
                            type="button"
                            onClick={() => onSelectWord(details.verbFormsSection.baseVerb)}
                            className="px-2.5 py-1 rounded-lg bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#3478FF]/25 transition-colors"
                          >
                            <span>Root: {details.verbFormsSection.baseVerb}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                    </div>
                    <p className={`text-xs mt-1 ${mutedText}`}>
                      {details.verbFormsSection?.verbCategory} · {details.verbFormsSection?.note}
                    </p>
                  </div>
                </div>

                {details.verbFormsSection?.forms && details.verbFormsSection.forms.length > 0 && (
                  <>
                    {/* 5-CARD 3D V1-V5 STRIP */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                      {details.verbFormsSection.forms.slice(0, 5).map((vf, idx) => {
                        const cardSpeakKey = `vf-card-${vf.formCode}-${idx}`;
                        const isSpeaking = speakingKey === cardSpeakKey;
                        return (
                          <Card3D
                            key={`card-${vf.formCode}-${idx}`}
                            intensity={6}
                            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${
                              isSpeaking
                                ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/40 bg-[#3478FF]/18 shadow-lg'
                                : vf.isMatchedInput
                                  ? 'border-[#3478FF] bg-[#3478FF]/12 shadow-lg'
                                  : `${subSurface} hover:border-[#3478FF]/60`
                            }`}
                          >
                            <div
                              onClick={() => onSpeak(vf.word, 'en-US', cardSpeakKey)}
                              className="flex flex-col justify-between gap-2.5 h-full"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`font-mono text-xs font-extrabold ${
                                    VERB_FORM_ACCENTS[vf.formCode] || 'text-[#3478FF]'
                                  }`}
                                >
                                  {vf.formCode}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSpeak(vf.word, 'en-US', cardSpeakKey);
                                    }}
                                    className={`p-1 rounded-lg ${isSpeaking ? 'text-[#38BDF8]' : `${quietText} hover:text-[#3478FF]`}`}
                                    title={`Pronounce ${vf.word}`}
                                  >
                                    {isSpeaking ? <EqualizerBars /> : <Volume2 className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectWord(vf.word);
                                    }}
                                    className={`p-1 rounded-lg ${quietText} hover:text-[#3478FF]`}
                                    title={`Translate "${vf.word}"`}
                                  >
                                    <ArrowUpRight className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              <div>
                                <div className="text-lg font-extrabold text-left hover:text-[#3478FF] dark:hover:text-[#43D5ED] transition-colors leading-tight">
                                  {vf.word}
                                </div>
                                <div className="text-xs font-bold font-[var(--font-bn)] mt-1 text-emerald-500 dark:text-emerald-400">
                                  {vf.targetMeaning}
                                </div>
                              </div>
                              <div className={`text-[11px] font-medium ${quietText}`}>{vf.formLabel}</div>
                            </div>
                          </Card3D>
                        );
                      })}
                    </div>

                    {/* Clean Sentence Examples for Each Form */}
                    <SelectionInspectorLayer
                      defaultTargetLang={result.targetLang}
                      theme={theme}
                      onSpeak={onSpeak}
                      onExploreWord={onSelectWord}
                    >
                      <div className="overflow-x-auto no-scrollbar">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr
                              className={`text-xs border-b ${
                                theme === 'dark' ? 'border-[#293652] text-[#77849F]' : 'border-[#E4E9F3] text-[#69748C]'
                              }`}
                            >
                              <th className="py-3 pr-4 font-semibold">Form</th>
                              <th className="py-3 px-4 font-semibold">Word</th>
                              <th className="py-3 px-4 font-semibold">Meaning</th>
                              <th className="py-3 pl-4 font-semibold">Example Sentence</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${theme === 'dark' ? 'divide-[#293652]/40' : 'divide-[#E4E9F3]'}`}>
                            {details.verbFormsSection.forms.map((vf, idx) => (
                              <tr
                                key={`${details.verbFormsSection.baseVerb}-${vf.formCode}-${idx}`}
                                className={`align-top ${
                                  vf.isMatchedInput
                                    ? theme === 'dark'
                                      ? 'bg-[#3478FF]/10'
                                      : 'bg-[#EDF2FC]'
                                    : ''
                                }`}
                              >
                                <td className="py-4 pr-4 whitespace-nowrap">
                                  <div
                                    className={`font-mono text-xs font-extrabold ${
                                      VERB_FORM_ACCENTS[vf.formCode] || 'text-[#3478FF]'
                                    }`}
                                  >
                                    {vf.formCode}
                                  </div>
                                  <div className={`text-xs mt-0.5 ${quietText}`}>{vf.formLabel}</div>
                                </td>
                                <td className="py-4 px-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onSelectWord(vf.word)}
                                      className="text-base font-bold hover:text-[#3478FF] dark:hover:text-[#43D5ED] transition-colors"
                                    >
                                      {vf.word}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onSpeak(vf.word, 'en-US')}
                                      className={`p-1 rounded-lg ${quietText} hover:text-[#3478FF]`}
                                      title={`Pronounce ${vf.word}`}
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  {vf.phonetic && (
                                    <div className={`text-xs font-mono mt-0.5 ${quietText}`}>{vf.phonetic}</div>
                                  )}
                                </td>
                                <td className="py-4 px-4 min-w-[170px]">
                                  <div className="text-base font-bold font-[var(--font-bn)]">{vf.targetMeaning}</div>
                                  <div className={`text-xs mt-0.5 ${quietText}`}>{vf.usageNote}</div>
                                </td>
                                <td className="py-4 pl-4 min-w-[260px]">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium leading-snug select-text">{vf.exampleSource}</p>
                                      <p className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{vf.exampleTarget}</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onSpeak(vf.exampleSource, 'en-US')}
                                      className={`p-1.5 rounded-lg shrink-0 ${quietText} hover:text-[#3478FF]`}
                                      title="Listen"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </SelectionInspectorLayer>
                  </>
                )}

                {/* PHRASAL VERBS & VERB PHRASES SECTION (3D CARDS) */}
                {details.verbFormsSection?.phrasalVerbs && details.verbFormsSection.phrasalVerbs.length > 0 && (
                  <div className="pt-6 border-t border-[#293652]/25 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <GitBranch className="w-4 h-4 text-[#8855FF] dark:text-[#C4B5FD]" />
                        <h4 className="text-sm font-extrabold text-[#8855FF] dark:text-[#C4B5FD]">
                          Phrasal Verbs & Verb Phrases — "{details.verbFormsSection.baseVerb}"
                        </h4>
                      </div>
                      <span className={`text-xs font-mono ${quietText}`}>
                        {details.verbFormsSection.phrasalVerbs.length} verb phrases
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {details.verbFormsSection.phrasalVerbs.map((pv, idx) => {
                        const pvSpeakKey = `pv-card-${idx}`;
                        const pvExSpeakKey = `pv-ex-${idx}`;
                        const isSpeaking = speakingKey === pvSpeakKey || speakingKey === pvExSpeakKey;
                        return (
                          <Card3D
                            key={`${pv.phrase}-${idx}`}
                            intensity={5}
                            className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${
                              isSpeaking
                                ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/35 bg-[#3478FF]/12'
                                : `${subSurface} hover:border-[#8855FF]`
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onSpeak(pv.phrase, 'en-US', pvSpeakKey)}
                                  className="text-base font-extrabold text-[#3478FF] dark:text-[#43D5ED] hover:underline text-left flex items-center gap-1.5"
                                  title={`Click to pronounce "${pv.phrase}"`}
                                >
                                  <span>{pv.phrase}</span>
                                  {speakingKey === pvSpeakKey ? (
                                    <EqualizerBars className="text-[#38BDF8]" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectWord(pv.phrase);
                                  }}
                                  className={`p-1.5 rounded-lg shrink-0 ${quietText} hover:text-[#3478FF]`}
                                  title={`Open full profile for "${pv.phrase}"`}
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="text-sm font-bold font-[var(--font-bn)] text-emerald-500 dark:text-emerald-400">
                                {pv.meaningTarget}
                              </div>
                              <p className={`text-xs leading-relaxed ${mutedText}`}>{pv.meaningEn}</p>
                            </div>

                            <div
                              className={`pt-2.5 border-t space-y-1 ${
                                theme === 'dark' ? 'border-[#293652]/60' : 'border-[#E4E9F3]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-medium leading-snug">{pv.exampleSource}</p>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSpeak(pv.exampleSource, 'en-US', pvExSpeakKey);
                                  }}
                                  className={`p-1 rounded-md shrink-0 ${
                                    speakingKey === pvExSpeakKey ? 'text-[#38BDF8]' : `${quietText} hover:text-[#3478FF]`
                                  }`}
                                  title="Listen to example"
                                >
                                  {speakingKey === pvExSpeakKey ? <EqualizerBars /> : <Volume2 className="w-3 h-3" />}
                                </button>
                              </div>
                              <p className={`text-xs font-[var(--font-bn)] ${quietText}`}>{pv.exampleTarget}</p>
                            </div>
                          </Card3D>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Related Action Verbs with ALL V1–V5 forms */}
                {details.verbFormsSection?.relatedVerbs && details.verbFormsSection.relatedVerbs.length > 0 && (
                  <div className="pt-5 border-t border-[#293652]/25 space-y-3">
                    <div className="text-xs font-bold text-emerald-500 dark:text-emerald-400">
                      Related Action Verbs (V1–V5)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {details.verbFormsSection.relatedVerbs.map((rv, idx) => {
                        const formsList = [
                          { code: 'V1', val: rv.v1 || rv.verb },
                          { code: 'V2', val: rv.v2 },
                          { code: 'V3', val: rv.v3 },
                          { code: 'V4', val: rv.v4 },
                          { code: 'V5', val: rv.v5 },
                        ].filter((f) => Boolean(f.val));

                        return (
                          <Card3D key={idx} intensity={5}>
                            <button
                              type="button"
                              onClick={() => onSelectWord(rv.verb)}
                              className={`w-full h-full p-4 rounded-2xl border text-left transition-colors hover:border-[#3478FF] group flex flex-col justify-between gap-3 ${subSurface}`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-base font-extrabold text-[#3478FF] dark:text-[#43D5ED]">
                                    {rv.verb}
                                  </span>
                                  <ArrowUpRight className="w-4 h-4 opacity-50 group-hover:opacity-100 text-[#3478FF] dark:text-[#43D5ED]" />
                                </div>
                                <div className="text-xs font-mono mt-0.5">{rv.pattern}</div>
                                <div className="text-xs font-bold font-[var(--font-bn)] mt-1 text-emerald-500 dark:text-emerald-400">
                                  {rv.targetMeaning}
                                </div>
                              </div>

                              {formsList.length > 1 && (
                                <div
                                  className={`pt-2.5 border-t text-[11px] flex flex-wrap gap-x-2.5 gap-y-1 ${
                                    theme === 'dark' ? 'border-[#293652]/60' : 'border-[#E4E9F3]'
                                  }`}
                                >
                                  {formsList.map((f) => (
                                    <span key={f.code} className="inline-flex items-baseline gap-1">
                                      <span className="font-mono font-bold text-[#3478FF] dark:text-[#43D5ED]">
                                        {f.code}:
                                      </span>
                                      <span className="font-semibold">{f.val}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </button>
                          </Card3D>
                        );
                      })}
                    </div>
                  </div>
                )}

                {details.specialUsagePatterns && details.specialUsagePatterns.length > 0 && (
                  <div className="pt-6 border-t border-[#293652]/25 space-y-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#8855FF] dark:text-[#A78BFA]">
                      <Compass className="w-4 h-4" />
                      <span>Usage Patterns</span>
                    </div>
                    <SelectionInspectorLayer
                      defaultTargetLang={result.targetLang}
                      theme={theme}
                      onSpeak={onSpeak}
                      onExploreWord={onSelectWord}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {details.specialUsagePatterns.map((pat, idx) => (
                          <Card3D key={idx} intensity={4} className={`p-5 rounded-2xl border space-y-2 ${subSurface}`}>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-xs font-bold text-[#3478FF] dark:text-[#43D5ED]">
                                {pat.context} · {pat.contextTarget}
                              </span>
                              <span className="font-mono text-xs font-semibold">{pat.pattern}</span>
                            </div>
                            <p className="text-sm font-bold font-[var(--font-bn)]">{pat.meaningTarget}</p>
                            <div className="pt-1 space-y-0.5">
                              <p className="text-sm select-text">{pat.exampleSource}</p>
                              <p className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{pat.exampleTarget}</p>
                            </div>
                          </Card3D>
                        ))}
                      </div>
                    </SelectionInspectorLayer>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-rose-400">{detailsError || 'Details unavailable.'}</p>
            )}
          </div>
        )}

        {/* ================= TAB 3: PARTS OF SPEECH FORMS ================= */}
        {activeTab === 'pos' && (
          <div className="space-y-5 animate-fade-soft">
            {isLoadingDeep && !detailsError ? (
              <DetailsLoadingBlock theme={theme} label={`Loading Parts of Speech for "${result.inputText}"...`} />
            ) : details ? (
              <>
                <h3 className="text-lg sm:text-xl font-extrabold tracking-tight">
                  Parts of Speech — Noun, Verb, Adjective, Adverb
                </h3>

                <SelectionInspectorLayer
                  defaultTargetLang={result.targetLang}
                  theme={theme}
                  onSpeak={onSpeak}
                  onExploreWord={onSelectWord}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {details.partsOfSpeechForms?.map((item, idx) => (
                      <Card3D
                        key={idx}
                        intensity={5}
                        className={`p-5 rounded-2xl border flex flex-col justify-between space-y-3 ${
                          item.available ? subSurface : `${subSurface} opacity-60`
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className={`font-bold ${getPosAccent(item.partOfSpeech)}`}>
                              {item.partOfSpeech} · <span className="font-[var(--font-bn)]">{item.partOfSpeechTarget}</span>
                            </span>
                            {item.available && item.word && item.word !== '—' && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onSpeak(item.word, 'en-US')}
                                  className={`p-1 rounded-lg ${quietText} hover:text-[#3478FF]`}
                                  title={`Pronounce ${item.word}`}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSelectWord(item.word)}
                                  className={`p-1 rounded-lg ${quietText} hover:text-[#3478FF]`}
                                  title={`Open "${item.word}"`}
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-baseline gap-2.5">
                            {item.available && item.word && item.word !== '—' ? (
                              <button
                                type="button"
                                onClick={() => onSelectWord(item.word)}
                                className="text-xl font-extrabold hover:text-[#3478FF] dark:hover:text-[#43D5ED] transition-colors"
                              >
                                {item.word}
                              </button>
                            ) : (
                              <span className={`text-base font-semibold ${quietText}`}>Not used directly</span>
                            )}
                            <span className="text-base font-bold text-[#8855FF] dark:text-[#C4B5FD] font-[var(--font-bn)]">
                              {item.targetMeaning}
                            </span>
                          </div>

                          {item.definition && <p className={`text-xs ${mutedText}`}>{item.definition}</p>}
                        </div>

                        {item.available && item.exampleSource && (
                          <div
                            className={`pt-3 border-t space-y-1 ${
                              theme === 'dark' ? 'border-[#293652]/60' : 'border-[#E4E9F3]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium leading-snug select-text">{item.exampleSource}</p>
                              <button
                                type="button"
                                onClick={() => onSpeak(item.exampleSource, 'en-US')}
                                className={`p-1 rounded-lg shrink-0 ${quietText} hover:text-[#3478FF]`}
                                title="Listen"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className={`text-xs font-[var(--font-bn)] ${mutedText}`}>{item.exampleTarget}</p>
                          </div>
                        )}
                      </Card3D>
                    ))}
                  </div>
                </SelectionInspectorLayer>
              </>
            ) : (
              <p className="text-sm text-rose-400">{detailsError || 'Details unavailable.'}</p>
            )}
          </div>
        )}

        {/* ================= TAB 4: VISUALS & ANIMATED VIDEO ================= */}
        {activeTab === 'visuals' && (
          <div>
            {isLoadingDeep && !detailsError ? (
              <DetailsLoadingBlock theme={theme} label={`Creating animated visuals for "${result.inputText}"...`} />
            ) : details ? (
              <VisualUsageStudio
                scenes={details.visualUsageScenes}
                theme={theme}
                onSpeak={onSpeak}
                sourceLang={result.sourceLang}
              />
            ) : (
              <p className="text-sm text-rose-400">{detailsError || 'Visual scenes unavailable.'}</p>
            )}
          </div>
        )}

        {/* ================= TAB 5: SYNONYMS & ANTONYMS ================= */}
        {activeTab === 'synonyms' && (
          <div className="space-y-6 animate-fade-soft">
            {isLoadingDeep && !detailsError ? (
              <DetailsLoadingBlock theme={theme} label={`Loading Synonyms & Antonyms for "${result.inputText}"...`} />
            ) : details ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card3D intensity={3} className={`p-5 rounded-2xl border space-y-3 ${subSurface}`}>
                  <div className="text-xs font-bold text-emerald-500 dark:text-emerald-400">
                    Synonyms (সমার্থক শব্দ)
                  </div>
                  <div className="divide-y divide-[#293652]/20">
                    {details.synonyms?.map((syn, idx) => {
                      const synKey = `syn-${idx}-${syn.word}`;
                      const isSpeaking = speakingKey === synKey;
                      return (
                        <div
                          key={idx}
                          onClick={() => onSpeak(syn.word, 'en-US', synKey)}
                          className={`w-full py-3 px-2 -mx-2 rounded-xl text-left flex items-start justify-between gap-4 transition-all cursor-pointer group ${
                            isSpeaking ? 'bg-[#3478FF]/15 ring-1 ring-[#38BDF8]/50' : 'hover:bg-[#3478FF]/5'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold group-hover:text-[#3478FF] dark:group-hover:text-[#43D5ED]">
                                {syn.word}
                              </span>
                              {isSpeaking ? (
                                <EqualizerBars className="text-[#38BDF8]" />
                              ) : (
                                <Volume2 className={`w-3.5 h-3.5 ${quietText} group-hover:text-[#3478FF]`} />
                              )}
                              <span className="text-sm font-bold font-[var(--font-bn)] text-emerald-600 dark:text-emerald-400">
                                {syn.targetMeaning}
                              </span>
                            </div>
                            <p className={`text-xs mt-1 ${mutedText}`}>{syn.nuance}</p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectWord(syn.word);
                            }}
                            className={`p-1.5 rounded-lg shrink-0 ${quietText} hover:text-[#3478FF]`}
                            title={`Translate "${syn.word}"`}
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </Card3D>

                <Card3D intensity={3} className={`p-5 rounded-2xl border space-y-3 ${subSurface}`}>
                  <div className="text-xs font-bold text-rose-500 dark:text-rose-400">
                    Antonyms (বিপরীত শব্দ)
                  </div>
                  <div className="divide-y divide-[#293652]/20">
                    {details.antonyms?.map((ant, idx) => {
                      const antKey = `ant-${idx}-${ant.word}`;
                      const isSpeaking = speakingKey === antKey;
                      return (
                        <div
                          key={idx}
                          onClick={() => onSpeak(ant.word, 'en-US', antKey)}
                          className={`w-full py-3 px-2 -mx-2 rounded-xl text-left flex items-start justify-between gap-4 transition-all cursor-pointer group ${
                            isSpeaking ? 'bg-[#3478FF]/15 ring-1 ring-[#38BDF8]/50' : 'hover:bg-[#3478FF]/5'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold group-hover:text-[#3478FF] dark:group-hover:text-[#43D5ED]">
                                {ant.word}
                              </span>
                              {isSpeaking ? (
                                <EqualizerBars className="text-[#38BDF8]" />
                              ) : (
                                <Volume2 className={`w-3.5 h-3.5 ${quietText} group-hover:text-[#3478FF]`} />
                              )}
                              <span className="text-sm font-bold font-[var(--font-bn)] text-rose-600 dark:text-rose-400">
                                {ant.targetMeaning}
                              </span>
                            </div>
                            <p className={`text-xs mt-1 ${mutedText}`}>{ant.nuance}</p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectWord(ant.word);
                            }}
                            className={`p-1.5 rounded-lg shrink-0 ${quietText} hover:text-[#3478FF]`}
                            title={`Translate "${ant.word}"`}
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </Card3D>
              </div>
            ) : (
              <p className="text-sm text-rose-400">{detailsError || 'Synonyms unavailable.'}</p>
            )}
          </div>
        )}

        {/* ================= TAB 6: WORD FAMILY ================= */}
        {activeTab === 'family' && (
          <div className="space-y-5 animate-fade-soft">
            {isLoadingDeep && !detailsError ? (
              <DetailsLoadingBlock theme={theme} label={`Mapping Word Family for "${result.inputText}"...`} />
            ) : details?.wordFamily ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-[#8855FF]" />
                      <h3 className="text-lg font-extrabold tracking-tight">
                        Root: {details.wordFamily.root}
                      </h3>
                    </div>
                    <p className={`text-xs mt-1 font-[var(--font-bn)] ${mutedText}`}>
                      {details.wordFamily.rootTargetMeaning}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {details.wordFamily.members?.map((member, idx) => {
                    const wfKey = `wf-ins-${idx}-${member.word}`;
                    const isSpeaking = speakingKey === wfKey;
                    return (
                      <Card3D key={idx} intensity={5}>
                        <div
                          onClick={() => onSpeak(member.word, 'en-US', wfKey)}
                          className={`w-full h-full text-left p-5 rounded-2xl border transition-all flex flex-col justify-between space-y-3 cursor-pointer ${
                            isSpeaking
                              ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/35 bg-[#3478FF]/15'
                              : `${subSurface} hover:border-[#3478FF]`
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={quietText}>
                                {member.partOfSpeech} · {member.relation}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSpeak(member.word, 'en-US', wfKey);
                                  }}
                                  className={`p-1 rounded-lg ${isSpeaking ? 'text-[#38BDF8]' : `${quietText} hover:text-[#3478FF]`}`}
                                  title={`Pronounce ${member.word}`}
                                >
                                  {isSpeaking ? <EqualizerBars /> : <Volume2 className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectWord(member.word);
                                  }}
                                  className="p-1 rounded-lg text-[#3478FF] dark:text-[#43D5ED] hover:bg-[#3478FF]/10"
                                  title={`Open "${member.word}"`}
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="text-lg font-extrabold mt-1 text-[#3478FF] dark:text-[#43D5ED]">
                              {member.word}
                            </div>
                            <div className="text-sm font-bold font-[var(--font-bn)] mt-0.5">
                              {member.targetMeaning}
                            </div>
                          </div>
                          {member.exampleSource && (
                            <div
                              className={`pt-2.5 border-t text-xs space-y-0.5 ${
                                theme === 'dark' ? 'border-[#293652]/60' : 'border-[#E4E9F3]'
                              }`}
                            >
                              <p>{member.exampleSource}</p>
                              <p className={`font-[var(--font-bn)] ${mutedText}`}>{member.exampleTarget}</p>
                            </div>
                          )}
                        </div>
                      </Card3D>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-sm text-rose-400">{detailsError || 'Word family unavailable.'}</p>
            )}
          </div>
        )}

        {/* ================= TAB 7: REAL-LIFE SENTENCES & BREAKDOWN ================= */}
        {activeTab === 'examples' && (
          <div className="space-y-6 animate-fade-soft">
            {isLoadingDeep && !detailsError ? (
              <DetailsLoadingBlock theme={theme} label={`Loading real-life sentences for "${result.inputText}"...`} />
            ) : details ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#3478FF]" />
                    <h3 className="text-lg font-extrabold tracking-tight">Real-Life Usage Sentences</h3>
                  </div>
                  <span className={`text-xs ${mutedText}`}>Highlight any word to inspect</span>
                </div>

                <SelectionInspectorLayer
                  defaultTargetLang={result.targetLang}
                  theme={theme}
                  onSpeak={onSpeak}
                  onExploreWord={onSelectWord}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {details.examples?.map((ex, idx) => (
                      <Card3D key={idx} intensity={4} className={`p-5 rounded-2xl border space-y-2 ${subSurface}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#3478FF] dark:text-[#43D5ED]">{ex.context}</span>
                          <button
                            type="button"
                            onClick={() => onSpeak(ex.en, 'en-US')}
                            className={`p-1.5 rounded-lg ${quietText} hover:text-[#3478FF]`}
                            title="Listen"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-sm sm:text-base font-medium leading-relaxed select-text">{ex.en}</p>
                        <p className={`text-sm font-[var(--font-bn)] ${mutedText}`}>{ex.target}</p>
                      </Card3D>
                    ))}
                  </div>
                </SelectionInspectorLayer>

                {details.breakdown && details.breakdown.length > 0 && (
                  <div className="pt-5 border-t border-[#293652]/25 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#77849F]">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Word Breakdown</span>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {details.breakdown.map((b, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => onSelectWord(b.word)}
                          className={`px-4 py-2.5 rounded-2xl border text-left transition-all hover:-translate-y-0.5 hover:border-[#3478FF] ${subSurface}`}
                        >
                          <div className="text-sm font-bold">{b.word}</div>
                          <div className="text-xs font-semibold font-[var(--font-bn)] text-[#3478FF] dark:text-[#43D5ED]">
                            {b.meaning}
                          </div>
                          <div className={`text-[11px] ${quietText}`}>
                            {b.pos} · {b.posTarget}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-rose-400">{detailsError || 'Examples unavailable.'}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
