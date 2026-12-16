import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Volume2,
  ArrowUpRight,
  RefreshCw,
  Sparkles,
  BookOpen,
  Languages,
  Layers,
} from 'lucide-react';
import type { SelectionInspectResult } from '../types/language';

const POPUP_LANGUAGES = [
  { code: 'bn', name: 'বাংলা (Bengali)' },
  { code: 'hi', name: 'हिन्दी (Hindi)' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'ar', name: 'العربية' },
  { code: 'ja', name: '日本語' },
  { code: 'zh', name: '中文' },
  { code: 'en', name: 'English' },
];

const POS_ACCENT: Record<string, string> = {
  verb: 'text-emerald-500 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  noun: 'text-blue-500 dark:text-blue-400 border-blue-500/30 bg-blue-500/10',
  adjective: 'text-purple-500 dark:text-purple-400 border-purple-500/30 bg-purple-500/10',
  adverb: 'text-amber-500 dark:text-amber-400 border-amber-500/30 bg-amber-500/10',
  preposition: 'text-cyan-500 dark:text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  pronoun: 'text-rose-500 dark:text-rose-400 border-rose-500/30 bg-rose-500/10',
};

function getPosStyle(pos: string): string {
  const lower = (pos || '').toLowerCase();
  for (const key of Object.keys(POS_ACCENT)) {
    if (lower.includes(key)) return POS_ACCENT[key];
  }
  return 'text-[#3478FF] dark:text-[#43D5ED] border-[#3478FF]/30 bg-[#3478FF]/10';
}

interface SelectionInspectorLayerProps {
  children: React.ReactNode;
  defaultTargetLang: string;
  theme: 'dark' | 'light';
  onSpeak: (text: string, lang?: string) => void;
  onExploreWord: (word: string) => void;
  className?: string;
}

const inspectCache = new Map<string, SelectionInspectResult>();

export function SelectionInspectorLayer({
  children,
  defaultTargetLang,
  theme,
  onSpeak,
  onExploreWord,
  className = '',
}: SelectionInspectorLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [selectedText, setSelectedText] = useState('');
  const [contextSentence, setContextSentence] = useState('');
  const [popupTargetLang, setPopupTargetLang] = useState(defaultTargetLang || 'bn');
  const [anchorPos, setAnchorPos] = useState<{ top: number; left: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SelectionInspectResult | null>(null);

  // Sync default target language when parent changes
  useEffect(() => {
    setPopupTargetLang(defaultTargetLang || 'bn');
  }, [defaultTargetLang]);

  const closePopup = useCallback(() => {
    abortRef.current?.abort();
    setSelectedText('');
    setAnchorPos(null);
    setData(null);
    setError(null);
    setLoading(false);
  }, []);

  const fetchInspection = useCallback(async (text: string, context: string, lang: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const key = `${lang}::${cleaned.toLowerCase()}::${context.slice(0, 100).toLowerCase()}`;
    const cached = inspectCache.get(key);
    if (cached) {
      setData(cached);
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
      const res = await fetch('/api/selection-inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedText: cleaned,
          contextSentence: context,
          targetLang: lang,
        }),
        signal: controller.signal,
      });
      const raw = await res.text();
      const parsed = raw ? (JSON.parse(raw) as SelectionInspectResult & { error?: string }) : null;
      if (!res.ok || !parsed) {
        throw new Error(parsed?.error || `Inspection failed (${res.status}).`);
      }
      if (controller.signal.aborted) return;
      inspectCache.set(key, parsed);
      setData(parsed);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Could not inspect selection.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  // Re-fetch when user changes target language inside the open popup
  const handlePopupLangChange = (nextLang: string) => {
    setPopupTargetLang(nextLang);
    if (selectedText) {
      fetchInspection(selectedText, contextSentence, nextLang);
    }
  };

  // Trigger ONLY when user actively marks/highlights text inside this container
  const captureSelection = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return;
    }

    const rawText = sel.toString().replace(/\s+/g, ' ').trim();
    // Ignore tiny punctuation-only drags or massive selections
    if (!rawText || rawText.length < 2 || rawText.length > 520) {
      return;
    }

    const range = sel.getRangeAt(0);
    const commonNode = range.commonAncestorContainer;
    if (!container.contains(commonNode)) {
      return;
    }

    // Never trigger from inside the popup itself
    if (popupRef.current && popupRef.current.contains(commonNode)) {
      return;
    }

    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      return;
    }

    const contextNodeText =
      (commonNode.nodeType === Node.TEXT_NODE
        ? commonNode.parentElement?.textContent
        : (commonNode as HTMLElement).textContent) || '';

    // Smart viewport-safe coordinates (fixed positioning)
    const popupWidth = Math.min(460, window.innerWidth - 24);
    const idealLeft = rect.left + rect.width / 2 - popupWidth / 2;
    const clampedLeft = Math.max(12, Math.min(idealLeft, window.innerWidth - popupWidth - 12));

    const spaceBelow = window.innerHeight - rect.bottom;
    const topPos =
      spaceBelow > 310
        ? Math.min(rect.bottom + 12, window.innerHeight - 320)
        : Math.max(76, rect.top - 320);

    setSelectedText(rawText);
    setContextSentence(contextNodeText.trim().slice(0, 500));
    setAnchorPos({ top: topPos, left: clampedLeft });
    setData(null);
    fetchInspection(rawText, contextNodeText.trim().slice(0, 500), popupTargetLang);
  }, [fetchInspection, popupTargetLang]);

  const handleMouseUp = () => {
    window.setTimeout(captureSelection, 20);
  };

  const handleTouchEnd = () => {
    window.setTimeout(captureSelection, 160);
  };

  // Close on Escape or outside click
  useEffect(() => {
    if (!anchorPos) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopup();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && popupRef.current.contains(e.target as Node)) return;
      // Give selection a brief moment so dragging a new highlight inside the story doesn't instantly kill the new popup
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && containerRef.current?.contains(e.target as Node)) return;
      closePopup();
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [anchorPos, closePopup]);

  const isDark = theme === 'dark';

  return (
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onTouchEnd={handleTouchEnd}
      className={`relative ${className}`}
    >
      {children}

      {/* 3D FLOATING GLASSMORPHIC MARK-TO-INSPECT POPUP (ONLY SHOWN WHEN TEXT IS MARKED) */}
      {anchorPos && selectedText && (
        <div
          ref={popupRef}
          role="dialog"
          aria-label="Marked text 3D inspector"
          style={{
            top: `${anchorPos.top}px`,
            left: `${anchorPos.left}px`,
            width: 'min(460px, calc(100vw - 24px))',
            perspective: '1000px',
          }}
          className="fixed z-[90] animate-fade-soft"
        >
          <div
            className={`rounded-3xl border shadow-2xl overflow-hidden backdrop-blur-2xl transition-all ${
              isDark
                ? 'bg-[#0C1428]/95 border-[#3478FF]/45 text-[#F4F6FF] shadow-[0_24px_70px_-12px_rgba(52,120,255,0.45)]'
                : 'bg-white/96 border-[#4169F5]/35 text-[#18213A] shadow-[0_24px_70px_-12px_rgba(65,105,245,0.28)]'
            }`}
            style={{
              transform: 'rotateX(1.5deg) translateZ(0)',
            }}
          >
            {/* 3D Top Luminescent Rim */}
            <div className="h-1 w-full bg-gradient-to-r from-[#3478FF] via-[#8855FF] to-[#43D5ED]" />

            {/* Popup Header: Marked Badge + Language Selector + Close */}
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isDark ? 'border-[#293652]/80 bg-[#101A33]/90' : 'border-[#E4E9F3] bg-[#F5F8FF]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#3478FF] to-[#8855FF] text-white flex items-center justify-center shrink-0 shadow-md">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                    {data?.mode === 'sentence' || selectedText.split(/\s+/).length > 1
                      ? '3D Sentence Inspector'
                      : '3D Word Inspector'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="relative flex items-center">
                  <Languages className="w-3.5 h-3.5 absolute left-2 pointer-events-none text-[#3478FF] dark:text-[#43D5ED]" />
                  <select
                    aria-label="Popup translation language"
                    value={popupTargetLang}
                    onChange={(e) => handlePopupLangChange(e.target.value)}
                    className={`pl-7 pr-2 py-1 rounded-lg text-[11px] font-semibold border outline-none ${
                      isDark
                        ? 'bg-[#18243D] border-[#293652] text-[#F4F6FF]'
                        : 'bg-white border-[#D6E0F5] text-[#18213A]'
                    }`}
                  >
                    {POPUP_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => onSpeak(selectedText, 'en-US')}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    isDark
                      ? 'bg-[#18243D] border-[#293652] text-[#43D5ED] hover:bg-[#202D49]'
                      : 'bg-white border-[#E4E9F3] text-[#4169F5] hover:bg-[#EDF2FC]'
                  }`}
                  title="Listen"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={closePopup}
                  className={`p-1.5 rounded-lg transition-colors ${
                    isDark ? 'text-[#77849F] hover:text-white' : 'text-[#69748C] hover:text-[#18213A]'
                  }`}
                  title="Close popup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Popup Body (Scrollable if full sentence breakdown is rich) */}
            <div className="p-4 max-h-[60vh] overflow-y-auto no-scrollbar space-y-3.5">
              {/* Highlighted Original Text */}
              <div
                className={`px-3.5 py-2.5 rounded-2xl border text-sm font-semibold leading-snug ${
                  isDark ? 'bg-[#141F3A] border-[#293652]' : 'bg-[#F8FAFF] border-[#E4E9F3]'
                }`}
              >
                “{selectedText}”
              </div>

              {loading ? (
                <div className="py-6 flex flex-col items-center justify-center gap-2.5">
                  <RefreshCw className="w-5 h-5 animate-spin text-[#3478FF] dark:text-[#43D5ED]" />
                  <p className={`text-xs font-medium ${isDark ? 'text-[#A8B3CC]' : 'text-[#69748C]'}`}>
                    Analyzing meaning, POS & verb form...
                  </p>
                </div>
              ) : error ? (
                <p className="text-xs text-rose-400 py-2">{error}</p>
              ) : data ? (
                <div className="space-y-3.5">
                  {/* Primary Translation & Phonetic */}
                  <div className="space-y-1">
                    <div className="text-lg font-extrabold font-[var(--font-bn)] leading-snug text-[#3478FF] dark:text-[#43D5ED]">
                      {data.translation}
                    </div>
                    {data.phonetic && (
                      <div className={`text-xs font-mono ${isDark ? 'text-[#A8B3CC]' : 'text-[#69748C]'}`}>
                        {data.phonetic}
                      </div>
                    )}
                  </div>

                  {/* POS + Verb Form 3D Info Strip */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div
                      className={`p-2.5 rounded-xl border ${
                        isDark ? 'bg-[#111B33] border-[#293652]' : 'bg-[#F7F9FE] border-[#E4E9F3]'
                      }`}
                    >
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-[#77849F]' : 'text-[#69748C]'}`}>
                        Part of Speech
                      </div>
                      <div className="text-xs font-bold mt-0.5">{data.partOfSpeech}</div>
                      {data.partOfSpeechTarget && (
                        <div className="text-[11px] font-semibold font-[var(--font-bn)] text-[#8855FF] dark:text-[#C4B5FD]">
                          {data.partOfSpeechTarget}
                        </div>
                      )}
                    </div>

                    <div
                      className={`p-2.5 rounded-xl border ${
                        isDark ? 'bg-[#111B33] border-[#293652]' : 'bg-[#F7F9FE] border-[#E4E9F3]'
                      }`}
                    >
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-[#77849F]' : 'text-[#69748C]'}`}>
                        Verb Form / Tense
                      </div>
                      <div className="text-xs font-bold mt-0.5 text-emerald-500 dark:text-emerald-400">
                        {data.verbForm || '—'}
                      </div>
                      {data.baseVerb && (
                        <button
                          type="button"
                          onClick={() => {
                            const bv = data.baseVerb;
                            closePopup();
                            onExploreWord(bv);
                          }}
                          className="text-[11px] font-semibold text-[#3478FF] dark:text-[#43D5ED] hover:underline mt-0.5 inline-flex items-center gap-0.5"
                        >
                          <span>Root: {data.baseVerb}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick V1-V5 Strip for single words that are verbs or derived from a verb */}
                  {data.quickVerbForms && data.quickVerbForms.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-500 dark:text-emerald-400">
                        Verb Forms (V1 – V5)
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {data.quickVerbForms.slice(0, 5).map((vf, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              closePopup();
                              onExploreWord(vf.form);
                            }}
                            className={`p-1.5 rounded-xl border text-center transition-all hover:border-[#3478FF] ${
                              isDark ? 'bg-[#131E38] border-[#293652]' : 'bg-[#F5F8FF] border-[#E4E9F3]'
                            }`}
                          >
                            <div className="text-[10px] font-mono font-bold text-[#3478FF] dark:text-[#43D5ED]">
                              {vf.code}
                            </div>
                            <div className="text-[11px] font-bold truncate">{vf.form}</div>
                            <div className={`text-[10px] font-[var(--font-bn)] truncate ${isDark ? 'text-[#A8B3CC]' : 'text-[#69748C]'}`}>
                              {vf.targetMeaning}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Word-by-Word 3D Breakdown (When a Sentence or Phrase is Marked!) */}
                  {data.mode === 'sentence' && data.tokens && data.tokens.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8855FF] dark:text-[#C4B5FD]">
                          <Layers className="w-3.5 h-3.5" />
                          <span>Word-by-Word Breakdown (Click any word)</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {data.tokens.map((tok, idx) => (
                          <button
                            key={`${tok.word}-${idx}`}
                            type="button"
                            onClick={() => {
                              const cleanWord = tok.word.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '');
                              if (!cleanWord) return;
                              closePopup();
                              onExploreWord(cleanWord);
                            }}
                            className={`p-2.5 rounded-xl border text-left transition-all hover:-translate-y-0.5 hover:border-[#3478FF] group ${
                              isDark ? 'bg-[#121D36] border-[#293652]' : 'bg-[#F8FAFF] border-[#E4E9F3]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold group-hover:text-[#3478FF] dark:group-hover:text-[#43D5ED] truncate">
                                {tok.word}
                              </span>
                              <ArrowUpRight className="w-3 h-3 shrink-0 opacity-50 group-hover:opacity-100 text-[#3478FF] dark:text-[#43D5ED]" />
                            </div>
                            <div className="text-xs font-bold font-[var(--font-bn)] mt-0.5 truncate">
                              {tok.meaningTarget}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              <span
                                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none ${getPosStyle(
                                  tok.pos
                                )}`}
                              >
                                {tok.pos}
                              </span>
                              {tok.verbForm && tok.verbForm !== '—' && tok.verbForm !== '-' && (
                                <span className="text-[10px] font-mono font-semibold text-emerald-500 dark:text-emerald-400">
                                  {tok.verbForm}
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Grammar & IELTS Note */}
                  {(data.grammarNote || data.ieltsUsageNote) && (
                    <div
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        isDark ? 'bg-[#0F172C] border-[#293652]/80' : 'bg-[#F7F9FE] border-[#E4E9F3]'
                      }`}
                    >
                      {data.grammarNote && (
                        <p className="leading-relaxed font-[var(--font-bn)]">{data.grammarNote}</p>
                      )}
                      {data.ieltsUsageNote && (
                        <p className="text-[11px] font-medium text-[#3478FF] dark:text-[#43D5ED]">
                          IELTS Tip: {data.ieltsUsageNote}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Action Footer: Click to Open Complete Details */}
                  <div className="pt-1 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetWord =
                          data.mode === 'word'
                            ? selectedText.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '')
                            : selectedText;
                        closePopup();
                        onExploreWord(targetWord);
                      }}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md hover:opacity-95 transition-opacity"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {data.mode === 'word'
                          ? `See Full V1–V5, POS & 12 Stories for "${selectedText}"`
                          : 'Translate & Analyze Full Sentence'}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
