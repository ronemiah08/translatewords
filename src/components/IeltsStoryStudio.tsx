import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  BookOpen,
  Sparkles,
  Eye,
  EyeOff,
  LayoutGrid,
  ArrowUpRight,
  Highlighter,
  GraduationCap,
} from 'lucide-react';
import type {
  SceneAnimationPreset,
  StoryEntry,
  StoryGenreId,
  StoryLibraryResponse,
  StoryWordLength,
  VisualUsageScene,
} from '../types/language';
import { AnimatedSceneCanvas } from './AnimatedSceneCanvas';
import { SelectionInspectorLayer } from './SelectionInspectorPopup';
import { PersistentFastCache } from '../utils/fastCache';

interface IeltsStoryStudioProps {
  word: string;
  targetLang: string;
  theme: 'dark' | 'light';
  onSpeak: (text: string, lang?: string) => void;
  onSelectWord: (word: string) => void;
}

const WORD_LENGTH_OPTIONS: Array<{ value: StoryWordLength; label: string; tag: string }> = [
  { value: 20, label: '20 Words', tag: 'Quick Flash' },
  { value: 50, label: '50 Words', tag: 'Short Read' },
  { value: 100, label: '100 Words', tag: 'IELTS Paragraph' },
  { value: 500, label: '500 Words', tag: 'Full Story / Essay' },
];

const GENRE_CATALOG: Array<{
  id: StoryGenreId;
  label: string;
  emoji: string;
  bandTag: string;
  preset: SceneAnimationPreset;
  tone: VisualUsageScene['accentTone'];
}> = [
  { id: 'daily-life', label: 'Daily Life Story', emoji: '🌿', bandTag: 'Everyday IELTS', preset: 'park-walk', tone: 'emerald' },
  { id: 'fantasy', label: 'Fantasy Adventure', emoji: '🧙', bandTag: 'Illustrated Tale', preset: 'fantasy-castle', tone: 'purple' },
  { id: 'drama', label: 'Emotional Drama', emoji: '🎭', bandTag: 'Expressive Narrative', preset: 'drama-stage', tone: 'rose' },
  { id: 'ielts-speaking', label: 'IELTS Speaking Dialogue', emoji: '💬', bandTag: 'IELTS Speaking 8.0+', preset: 'conversation', tone: 'blue' },
  { id: 'ielts-academic', label: 'IELTS Academic Passage', emoji: '🎓', bandTag: 'IELTS Reading 8.0+', preset: 'study-desk', tone: 'cyan' },
  { id: 'ielts-writing', label: 'IELTS Writing Task 2', emoji: '✍️', bandTag: 'IELTS Writing 8.5', preset: 'office-typing', tone: 'blue' },
  { id: 'travel-diary', label: 'Travel & Culture Diary', emoji: '🌍', bandTag: 'Descriptive Essay', preset: 'travel-voyage', tone: 'amber' },
  { id: 'workplace', label: 'Workplace & Career', emoji: '💼', bandTag: 'Professional English', preset: 'office-typing', tone: 'cyan' },
  { id: 'mystery', label: 'Mystery & Suspense', emoji: '🔍', bandTag: 'Creative Storytelling', preset: 'drama-stage', tone: 'purple' },
  { id: 'science-tech', label: 'Science & Tech Summary', emoji: '💡', bandTag: 'Academic Summary', preset: 'spatial-cube', tone: 'cyan' },
  { id: 'moral-fable', label: 'Picture Book Fable', emoji: '📖', bandTag: 'Illustrated Storybook', preset: 'nature-bloom', tone: 'emerald' },
  { id: 'grammar-action', label: 'Grammar in Action', emoji: '⚡', bandTag: 'POS & Tense Mastery', preset: 'time-cycle', tone: 'amber' },
];

// Persistent client-side cache so revisiting any word/length/genre is instant (< 3ms)
const storyStoreCache = new PersistentFastCache<StoryEntry>('stories');
const libraryLoadedCache = new Set<string>();

function highlightTargetWord(text: string, target: string): React.ReactNode {
  const cleaned = target.trim();
  if (!cleaned || cleaned.length < 2) return text;
  const root = cleaned.length > 4 ? cleaned.slice(0, Math.max(4, cleaned.length - 2)) : cleaned;
  const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(\\b\\w*${escaped}\\w*\\b)`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span
        key={idx}
        className="font-extrabold text-[#3478FF] dark:text-[#43D5ED] underline decoration-[#3478FF]/45 decoration-2 underline-offset-4"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function IeltsStoryStudio({
  word,
  targetLang,
  theme,
  onSpeak,
  onSelectWord,
}: IeltsStoryStudioProps) {
  const [wordLength, setWordLength] = useState<StoryWordLength>(20);
  const [selectedGenreId, setSelectedGenreId] = useState<StoryGenreId>('daily-life');
  const [storiesByKey, setStoriesByKey] = useState<Record<string, StoryEntry>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPlayingScene, setIsPlayingScene] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [showAllGrid, setShowAllGrid] = useState(false);
  const [activatedForWord, setActivatedForWord] = useState(false);

  const studioContainerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const genreRailRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, moved: false });

  const normalizedWord = word.trim();
  const makeEntryKey = useCallback(
    (w: string, lang: string, len: StoryWordLength, genre: StoryGenreId) =>
      `${w.toLowerCase()}::${lang}::${len}::${genre}`,
    []
  );

  const activeEntryKey = makeEntryKey(normalizedWord, targetLang, wordLength, selectedGenreId);
  const activeStory = storiesByKey[activeEntryKey] || storyStoreCache.get(activeEntryKey) || null;
  const activeGenreIndex = Math.max(
    0,
    GENRE_CATALOG.findIndex((g) => g.id === selectedGenreId)
  );
  const activeGenreMeta = GENRE_CATALOG[activeGenreIndex] || GENRE_CATALOG[0];

  const loadStories = useCallback(
    async (w: string, lang: string, len: StoryWordLength, genre: StoryGenreId, forceLibrary = false) => {
      const cleanW = w.trim();
      if (!cleanW) return;

      const singleKey = makeEntryKey(cleanW, lang, len, genre);
      const libKey = `${cleanW.toLowerCase()}::${lang}::${len}`;

      // Instant cache hit?
      if (!forceLibrary && storyStoreCache.has(singleKey)) {
        const hydrated: Record<string, StoryEntry> = {};
        GENRE_CATALOG.forEach((g) => {
          const k = makeEntryKey(cleanW, lang, len, g.id);
          const found = storyStoreCache.get(k);
          if (found) hydrated[k] = found;
        });
        setStoriesByKey((prev) => ({ ...prev, ...hydrated }));
        setLoading(false);
        setError(null);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        // For 20-word mode (or when explicitly requesting library for 50-word mode), generate ALL 12 stories in 1 fast call!
        const useLibraryMode = len === 20 || (len === 50 && forceLibrary && !libraryLoadedCache.has(libKey));
        const bodyStr = JSON.stringify({
          word: cleanW,
          targetLang: lang,
          wordCount: len,
          mode: useLibraryMode ? 'library' : 'single',
          genreId: genre,
        });

        let res: Response | null = null;
        let raw = '';
        for (let attempt = 0; attempt < 2; attempt++) {
          res = await fetch('/api/stories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyStr,
            signal: controller.signal,
          });
          raw = await res.text();
          if (res.status >= 502 && res.status <= 504 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 650));
            continue;
          }
          break;
        }

        const parsed = raw ? (JSON.parse(raw) as StoryLibraryResponse & { error?: string }) : null;
        if (!res || !res.ok || !parsed || !Array.isArray(parsed.stories)) {
          throw new Error(parsed?.error || `Story generation failed (${res?.status ?? 500}).`);
        }
        if (controller.signal.aborted) return;

        const updates: Record<string, StoryEntry> = {};
        parsed.stories.forEach((item) => {
          const k = makeEntryKey(cleanW, lang, len, item.genreId);
          storyStoreCache.set(k, item);
          updates[k] = item;
        });
        if (useLibraryMode) {
          libraryLoadedCache.add(libKey);
        }
        setStoriesByKey((prev) => ({ ...prev, ...updates }));
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Could not load stories.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [makeEntryKey]
  );

  // Lazy-activate when the Storybook section scrolls into view (prevents burning API quota while typing at top)
  useEffect(() => {
    const el = studioContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setActivatedForWord(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setActivatedForWord(true);
        }
      },
      { rootMargin: '120px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Load immediately if cached (0ms), or once scrolled into view / user clicks any story control
  useEffect(() => {
    if (!normalizedWord) return;
    const key = makeEntryKey(normalizedWord, targetLang, wordLength, selectedGenreId);
    if (storyStoreCache.has(key) || activatedForWord) {
      loadStories(normalizedWord, targetLang, wordLength, selectedGenreId);
    }
  }, [normalizedWord, targetLang, wordLength, selectedGenreId, activatedForWord, loadStories, makeEntryKey]);

  const handleGenreDragDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = genreRailRef.current;
    if (!el) return;
    dragRef.current = { isDown: true, startX: e.pageX - el.offsetLeft, scrollLeft: el.scrollLeft, moved: false };
  };
  const handleGenreDragMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = genreRailRef.current;
    if (!el || !dragRef.current.isDown) return;
    const walk = e.pageX - el.offsetLeft - dragRef.current.startX;
    if (Math.abs(walk) > 4) {
      dragRef.current.moved = true;
      e.preventDefault();
      el.scrollLeft = dragRef.current.scrollLeft - walk * 1.2;
    }
  };
  const handleGenreDragUp = () => {
    dragRef.current.isDown = false;
  };

  const goPrevStory = () => {
    const nextIdx = (activeGenreIndex - 1 + GENRE_CATALOG.length) % GENRE_CATALOG.length;
    setSelectedGenreId(GENRE_CATALOG[nextIdx].id);
  };
  const goNextStory = () => {
    const nextIdx = (activeGenreIndex + 1) % GENRE_CATALOG.length;
    setSelectedGenreId(GENRE_CATALOG[nextIdx].id);
  };

  const isDark = theme === 'dark';
  const subSurface = isDark ? 'bg-[#0D1527] border-[#293652]' : 'bg-[#F7F9FE] border-[#E4E9F3]';
  const mutedText = isDark ? 'text-[#A8B3CC]' : 'text-[#69748C]';
  const quietText = isDark ? 'text-[#77849F]' : 'text-[#69748C]';

  // Count how many of the 12 stories are ready in cache for the current word & length
  const loadedCount = GENRE_CATALOG.reduce((acc, g) => {
    const k = makeEntryKey(normalizedWord, targetLang, wordLength, g.id);
    return acc + (storiesByKey[k] || storyStoreCache.has(k) ? 1 : 0);
  }, 0);

  return (
    <div ref={studioContainerRef} className="space-y-6 animate-fade-soft">
      {/* HEADER + FLEXIBLE WORD LENGTH SELECTOR (20 / 50 / 100 / 500 WORDS) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#3478FF] dark:text-[#43D5ED]" />
            <h3 className="text-lg sm:text-xl font-extrabold tracking-tight">
              3D IELTS Storybook & Scenario Lab — “{normalizedWord}”
            </h3>
          </div>
          <p className={`text-xs sm:text-sm ${mutedText}`}>
            12 illustrated genres (Daily Life, Fantasy, Drama, IELTS Speaking, Reading & Writing) · Select any word or sentence below to open the 3D Inspector!
          </p>
        </div>

        {/* Word Count Selector (20 / 50 / 100 / 500 words) */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center p-1 rounded-2xl border ${
              isDark ? 'bg-[#0A1120] border-[#293652]' : 'bg-[#EDF2FC] border-[#E4E9F3]'
            }`}
          >
            {WORD_LENGTH_OPTIONS.map((opt) => {
              const active = wordLength === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setWordLength(opt.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white shadow-md'
                      : isDark
                        ? 'text-[#A8B3CC] hover:text-white'
                        : 'text-[#69748C] hover:text-[#18213A]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAllGrid((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              showAllGrid
                ? 'bg-[#3478FF] border-[#3478FF] text-white'
                : `${subSurface} hover:border-[#3478FF]`
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>All 12 ({loadedCount}/12)</span>
          </button>
        </div>
      </div>

      {/* SCROLLBAR-FREE SWIPEABLE / DRAGGABLE 12-GENRE STORY SHELF */}
      <div
        ref={genreRailRef}
        onMouseDown={handleGenreDragDown}
        onMouseMove={handleGenreDragMove}
        onMouseUp={handleGenreDragUp}
        onMouseLeave={handleGenreDragUp}
        className="flex items-center gap-2 overflow-x-auto no-scrollbar select-none cursor-grab active:cursor-grabbing touch-pan-x pb-1"
      >
        {GENRE_CATALOG.map((g, idx) => {
          const isSelected = g.id === selectedGenreId;
          const k = makeEntryKey(normalizedWord, targetLang, wordLength, g.id);
          const isReady = Boolean(storiesByKey[k] || storyStoreCache.has(k));
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                if (dragRef.current.moved) return;
                setSelectedGenreId(g.id);
                setShowAllGrid(false);
              }}
              className={`px-3.5 py-2.5 rounded-2xl border text-left transition-all shrink-0 flex items-center gap-2.5 ${
                isSelected
                  ? 'bg-gradient-to-r from-[#3478FF]/18 to-[#8855FF]/18 border-[#3478FF] shadow-md'
                  : `${subSurface} hover:border-[#3478FF]/60`
              }`}
            >
              <span className="text-lg leading-none" role="img" aria-label={g.label}>
                {g.emoji}
              </span>
              <div>
                <div className="text-xs font-bold whitespace-nowrap flex items-center gap-1.5">
                  <span>
                    {idx + 1}. {g.label}
                  </span>
                  {isReady && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                </div>
                <div className={`text-[10px] ${quietText}`}>{g.bandTag}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* OPTIONAL ALL-12 STORIES OVERVIEW GRID */}
      {showAllGrid && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-soft">
          {GENRE_CATALOG.map((g, idx) => {
            const k = makeEntryKey(normalizedWord, targetLang, wordLength, g.id);
            const item = storiesByKey[k] || storyStoreCache.get(k);
            const isSelected = g.id === selectedGenreId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setSelectedGenreId(g.id);
                  setShowAllGrid(false);
                }}
                className={`text-left p-4 rounded-2xl border transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'border-[#3478FF] bg-[#3478FF]/10'
                    : `${subSurface} hover:border-[#3478FF]`
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#3478FF] dark:text-[#43D5ED]">
                      {g.emoji} #{idx + 1} · {g.label}
                    </span>
                    <span className={`text-[10px] font-semibold ${quietText}`}>{g.bandTag}</span>
                  </div>
                  <div className="text-sm font-extrabold">
                    {item ? item.title : `Generate ${wordLength}-word ${g.label}`}
                  </div>
                  <p className={`text-xs line-clamp-3 leading-relaxed ${mutedText}`}>
                    {item
                      ? item.storySource
                      : `Click to open an illustrated ${wordLength}-word ${g.label.toLowerCase()} featuring "${normalizedWord}".`}
                  </p>
                </div>
                <div className="text-[11px] font-bold text-[#3478FF] dark:text-[#43D5ED] flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  <span>{item ? 'Open in 3D Storybook' : `Generate (${wordLength} words)`}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 3D ILLUSTRATED OPEN-BOOK READER SPREAD */}
      <div
        className={`rounded-3xl border overflow-hidden shadow-2xl transition-all ${
          isDark
            ? 'bg-gradient-to-br from-[#0E162B] via-[#111C36] to-[#0B1224] border-[#2D3E63]'
            : 'bg-gradient-to-br from-white via-[#FAFBFD] to-[#EEF3FF] border-[#D9E2F5]'
        }`}
      >
        {/* Top Book Bar: Story Counter + Mark-to-Inspect Tip + Page Flip */}
        <div
          className={`px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'border-[#293652] bg-[#0B1222]/85' : 'border-[#E4E9F3] bg-[#F3F6FE]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-xl">{activeStory?.emoji || activeGenreMeta.emoji}</span>
            <div>
              <div className="text-xs font-bold text-[#3478FF] dark:text-[#43D5ED]">
                Story {activeGenreIndex + 1} of 12 · {activeGenreMeta.label} · {wordLength} Words
              </div>
              <div className={`text-[11px] ${quietText}`}>{activeGenreMeta.bandTag}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`hidden md:flex items-center gap-1.5 px-3 py-1 rounded-xl border text-[11px] font-semibold ${
                isDark
                  ? 'bg-[#18243D] border-[#3478FF]/35 text-[#43D5ED]'
                  : 'bg-white border-[#4169F5]/30 text-[#4169F5]'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>Mark any word or sentence for 3D Popup</span>
            </div>

            <button
              type="button"
              onClick={goPrevStory}
              className={`p-2 rounded-xl border transition-colors ${subSurface} hover:border-[#3478FF]`}
              title="Previous story"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNextStory}
              className={`p-2 rounded-xl border transition-colors ${subSurface} hover:border-[#3478FF]`}
              title="Next story"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Two-Page Open Book Spread */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#293652]/30">
          {/* LEFT PAGE: 3D ANIMATED STORYBOOK VIDEO + AUDIO NARRATION + IELTS VOCAB */}
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              {/* 3D Tilted Illustrated Canvas Frame */}
              <div style={{ perspective: '1000px' }}>
                <div
                  className="relative aspect-[16/10] rounded-2xl overflow-hidden border border-[#3478FF]/35 shadow-xl transition-transform duration-500 hover:scale-[1.01]"
                  style={{ transform: 'rotateY(2deg)' }}
                >
                  <AnimatedSceneCanvas
                    preset={activeStory?.animationPreset || activeGenreMeta.preset}
                    accentTone={activeStory?.accentTone || activeGenreMeta.tone}
                    theme={theme}
                    isPlaying={isPlayingScene}
                    highlightWord={normalizedWord}
                  />

                  {/* Subtle Floating Video Controls Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsPlayingScene((p) => !p)}
                        className="px-3 py-1.5 rounded-xl bg-white/15 backdrop-blur-md text-white text-xs font-bold flex items-center gap-1.5 hover:bg-white/25 transition-colors"
                      >
                        {isPlayingScene ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlayingScene ? 'Pause 3D' : 'Play 3D'}</span>
                      </button>

                      {activeStory && (
                        <button
                          type="button"
                          onClick={() => onSpeak(activeStory.storySource, 'en-US')}
                          className="px-3 py-1.5 rounded-xl bg-[#3478FF]/90 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#2968E8] transition-colors"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Read Aloud</span>
                        </button>
                      )}
                    </div>
                    <span className="text-[11px] font-bold text-white/90">
                      {activeStory?.emoji || activeGenreMeta.emoji} {activeGenreMeta.bandTag}
                    </span>
                  </div>
                </div>
              </div>

              {/* IELTS Band 8+ Usage Tip */}
              {activeStory?.ieltsTip && (
                <div className={`p-4 rounded-2xl border space-y-1 ${subSurface}`}>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8855FF] dark:text-[#C4B5FD]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>IELTS Band 8+ Coach Tip</span>
                  </div>
                  <p className="text-xs leading-relaxed">{activeStory.ieltsTip}</p>
                </div>
              )}

              {/* Clickable Key IELTS Vocabulary from this Story */}
              {activeStory?.keyVocab && activeStory.keyVocab.length > 0 && (
                <div className="space-y-2">
                  <div className={`text-[11px] font-bold uppercase tracking-wider ${quietText}`}>
                    Key Story Vocabulary (Click to Explore)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeStory.keyVocab.map((kv, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onSelectWord(kv.word)}
                        className={`p-2.5 rounded-xl border text-left transition-all hover:border-[#3478FF] group ${subSurface}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-[#3478FF] dark:text-[#43D5ED]">
                            {kv.word}
                          </span>
                          <ArrowUpRight className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                        </div>
                        <div className="text-xs font-semibold font-[var(--font-bn)] mt-0.5">
                          {kv.meaningTarget}
                        </div>
                        <div className={`text-[10px] ${quietText}`}>{kv.pos}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PAGE: ILLUSTRATED STORYBOOK READING PAGE WITH 3D MARK-TO-INSPECT */}
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            {loading && !activeStory ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-center">
                <RefreshCw className="w-6 h-6 animate-spin text-[#3478FF] dark:text-[#43D5ED]" />
                <div className="space-y-1">
                  <p className="text-sm font-bold">
                    {wordLength === 20
                      ? `Crafting all 12 illustrated ${wordLength}-word IELTS stories for "${normalizedWord}"...`
                      : `Writing your ${wordLength}-word ${activeGenreMeta.label} for "${normalizedWord}"...`}
                  </p>
                  <p className={`text-xs ${quietText}`}>
                    Preparing animated scenes, Bengali translation & Band 8+ vocabulary
                  </p>
                </div>
              </div>
            ) : error && !activeStory ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm text-rose-400">{error}</p>
                <button
                  type="button"
                  onClick={() => loadStories(normalizedWord, targetLang, wordLength, selectedGenreId)}
                  className="px-4 py-2 rounded-xl bg-[#3478FF] text-white text-xs font-bold"
                >
                  Try Again
                </button>
              </div>
            ) : activeStory ? (
              <>
                <div className="space-y-5">
                  {/* Story Title & Controls */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#293652]/20">
                    <div>
                      <div className="text-xs font-bold text-[#8855FF] dark:text-[#C4B5FD]">
                        {activeStory.emoji} {activeStory.genreLabel} · ~{wordLength} Words
                      </div>
                      <h4 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1">
                        {activeStory.title}
                      </h4>
                      <p className={`text-sm font-semibold font-[var(--font-bn)] mt-0.5 ${mutedText}`}>
                        {activeStory.titleTarget}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowTranslation((v) => !v)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${subSurface} hover:border-[#3478FF]`}
                      >
                        {showTranslation ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showTranslation ? 'Hide Meaning' : 'Show Meaning'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSpeak(activeStory.storySource, 'en-US')}
                        className={`p-2 rounded-xl border transition-colors ${subSurface} hover:border-[#3478FF]`}
                        title="Listen to story"
                      >
                        <Volume2 className="w-4 h-4 text-[#3478FF] dark:text-[#43D5ED]" />
                      </button>
                    </div>
                  </div>

                  {/* Mobile tip for marking text */}
                  <div className={`md:hidden flex items-center gap-1.5 text-[11px] font-semibold text-[#3478FF] dark:text-[#43D5ED]`}>
                    <Highlighter className="w-3.5 h-3.5 shrink-0" />
                    <span>Mark/select any word or sentence to see 3D meaning, POS & verb form!</span>
                  </div>

                  {/* MARKABLE STORYBOOK PASSAGE WRAPPED IN 3D SELECTION INSPECTOR */}
                  <SelectionInspectorLayer
                    defaultTargetLang={targetLang}
                    theme={theme}
                    onSpeak={onSpeak}
                    onExploreWord={onSelectWord}
                  >
                    <div
                      className={`p-5 sm:p-6 rounded-2xl border leading-8 text-base sm:text-[17px] font-medium whitespace-pre-line select-text selection:bg-[#3478FF]/30 selection:text-inherit ${
                        isDark
                          ? 'bg-[#0A1122]/90 border-[#293652] text-[#F4F6FF]'
                          : 'bg-white border-[#E4E9F3] text-[#18213A] shadow-inner'
                      }`}
                    >
                      {highlightTargetWord(activeStory.storySource, normalizedWord)}
                    </div>
                  </SelectionInspectorLayer>

                  {/* BILINGUAL TRANSLATION PANEL */}
                  {showTranslation && activeStory.storyTarget && (
                    <div
                      className={`p-5 rounded-2xl border space-y-1.5 ${
                        isDark ? 'bg-[#0D162B] border-[#293652]/70' : 'bg-[#F5F8FF] border-[#E4E9F3]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold uppercase tracking-wider ${quietText}`}>
                          Story Meaning Translation
                        </span>
                        <button
                          type="button"
                          onClick={() => onSpeak(activeStory.storyTarget, targetLang)}
                          className={`p-1 rounded-lg ${quietText} hover:text-[#3478FF]`}
                          title="Listen translation"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-sm sm:text-base leading-relaxed font-[var(--font-bn)] whitespace-pre-line">
                        {activeStory.storyTarget}
                      </p>
                    </div>
                  )}
                </div>

                {/* Bottom Storybook Page Footer */}
                <div className="pt-4 border-t border-[#293652]/20 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={goPrevStory}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${subSurface} hover:border-[#3478FF]`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev Story</span>
                  </button>

                  <div className={`text-xs font-semibold ${quietText}`}>
                    Page {activeGenreIndex + 1} / 12 · {activeGenreMeta.label}
                  </div>

                  <button
                    type="button"
                    onClick={goNextStory}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 transition-opacity"
                  >
                    <span>Next Story</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
