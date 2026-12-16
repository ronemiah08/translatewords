import React, { useState, useMemo } from 'react';
import { AlertCircle, CheckCircle2, Sparkles, Wand2, RefreshCw } from 'lucide-react';
import type { WritingAssistResult, WritingIssue } from '../types/language';

interface WritingFeedbackBarProps {
  text: string;
  assist: WritingAssistResult | null;
  loading: boolean;
  theme: 'dark' | 'light';
  onApplyFix: (original: string, replacement: string, indexOffset?: number) => void;
  onApplyAll: (corrected: string) => void;
}

interface Segment {
  text: string;
  issue?: WritingIssue;
  startIndex: number;
}

function buildHighlightedSegments(source: string, issues: WritingIssue[]): Segment[] {
  if (!source || !issues || issues.length === 0) {
    return [{ text: source, startIndex: 0 }];
  }

  // Locate each issue's earliest non-overlapping position in source
  const matches: Array<{ start: number; end: number; issue: WritingIssue }> = [];
  const lowerSource = source.toLowerCase();

  for (const issue of issues) {
    const needle = issue.original?.trim();
    if (!needle) continue;
    let searchFrom = 0;
    let foundIdx = -1;
    while (searchFrom < source.length) {
      const idx = lowerSource.indexOf(needle.toLowerCase(), searchFrom);
      if (idx === -1) break;
      const end = idx + needle.length;
      const overlaps = matches.some((m) => !(end <= m.start || idx >= m.end));
      if (!overlaps) {
        foundIdx = idx;
        break;
      }
      searchFrom = idx + 1;
    }
    if (foundIdx !== -1) {
      matches.push({ start: foundIdx, end: foundIdx + needle.length, issue });
    }
  }

  if (matches.length === 0) {
    return [{ text: source, startIndex: 0 }];
  }

  matches.sort((a, b) => a.start - b.start);

  const segments: Segment[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ text: source.slice(cursor, m.start), startIndex: cursor });
    }
    segments.push({
      text: source.slice(m.start, m.end),
      issue: m.issue,
      startIndex: m.start,
    });
    cursor = m.end;
  }
  if (cursor < source.length) {
    segments.push({ text: source.slice(cursor), startIndex: cursor });
  }
  return segments;
}

function getCategoryLabel(cat: WritingIssue['category']): string {
  switch (cat) {
    case 'spelling':
      return 'Spelling';
    case 'pos':
      return 'Parts of Speech';
    case 'structure':
      return 'Sentence Structure';
    default:
      return 'Grammar';
  }
}

export function WritingFeedbackBar({
  text,
  assist,
  loading,
  theme,
  onApplyFix,
  onApplyAll,
}: WritingFeedbackBarProps) {
  const [selectedIssueKey, setSelectedIssueKey] = useState<string | null>(null);

  const issues = assist?.issues || [];
  const hasIssues = Boolean(assist && !assist.isBanglish && issues.length > 0);
  const segments = useMemo(() => buildHighlightedSegments(text, issues), [text, issues]);

  if (!text.trim()) return null;

  if (loading && !assist) {
    return (
      <div className="mt-2 flex items-center gap-2 text-[11px] font-medium text-[#77849F]">
        <RefreshCw className="w-3 h-3 animate-spin text-[#3478FF]" />
        <span>Checking spelling & grammar...</span>
      </div>
    );
  }

  // Banglish detected notice (handled prominently in the output dual-conversion card)
  if (assist?.isBanglish) {
    return (
      <div
        className={`mt-2.5 px-3.5 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 animate-fade-soft ${
          theme === 'dark'
            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          <span>Banglish detected · Auto-converted to exact বাংলা & English</span>
        </div>
        {assist.banglishToEnglish && (
          <button
            type="button"
            onClick={() => onApplyAll(assist.banglishToEnglish)}
            className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-bold hover:bg-emerald-600 transition-colors"
          >
            Use English
          </button>
        )}
      </div>
    );
  }

  // Clean grammar & spelling
  if (assist && assist.isPerfect && !hasIssues) {
    return (
      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-500 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Spelling & grammar look great</span>
      </div>
    );
  }

  if (!hasIssues) return null;

  const activeMatch =
    segments.find((s) => s.issue && `${s.startIndex}-${s.text}` === selectedIssueKey) ||
    segments.find((s) => Boolean(s.issue));

  return (
    <div
      className={`mt-3 rounded-2xl border p-3.5 space-y-3 animate-fade-soft ${
        theme === 'dark'
          ? 'bg-rose-950/25 border-rose-500/40'
          : 'bg-rose-50/85 border-rose-200'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-rose-500 dark:text-rose-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {issues.length} {issues.length === 1 ? 'issue' : 'issues'} found · Click red words to fix
          </span>
        </div>

        {assist?.correctedSentence && assist.correctedSentence.trim() !== text.trim() && (
          <button
            type="button"
            onClick={() => {
              onApplyAll(assist.correctedSentence);
              setSelectedIssueKey(null);
            }}
            className="px-3 py-1 rounded-xl bg-gradient-to-r from-rose-500 to-[#8855FF] text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
          >
            <Wand2 className="w-3 h-3" />
            <span>Fix All</span>
          </button>
        )}
      </div>

      {/* Interactive Grammarly-Style Highlighted Sentence */}
      <div
        className={`p-3 rounded-xl border text-sm sm:text-base leading-relaxed font-medium ${
          theme === 'dark' ? 'bg-[#0B1222]/90 border-[#293652]' : 'bg-white border-rose-100'
        }`}
      >
        {segments.map((seg, i) => {
          if (!seg.issue) {
            return <React.Fragment key={i}>{seg.text}</React.Fragment>;
          }
          const key = `${seg.startIndex}-${seg.text}`;
          const isSelected = activeMatch && `${activeMatch.startIndex}-${activeMatch.text}` === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedIssueKey(key)}
              className={`inline px-1 py-0.5 mx-0.5 rounded-md font-bold transition-all cursor-pointer underline decoration-wavy decoration-rose-500 decoration-2 underline-offset-4 ${
                isSelected
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'bg-rose-500/20 text-rose-500 dark:text-rose-400 hover:bg-rose-500/30'
              }`}
              title={`Click to fix "${seg.text}"`}
            >
              {seg.text}
            </button>
          );
        })}
      </div>

      {/* Click-to-Fix Suggestion Popover Card for the Selected Red Word */}
      {activeMatch?.issue && (
        <div
          className={`p-3.5 rounded-xl border space-y-2.5 shadow-lg ${
            theme === 'dark'
              ? 'bg-[#10182B] border-[#293652]'
              : 'bg-white border-[#E4E9F3]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 font-bold">
              <span className="text-rose-500 dark:text-rose-400">
                {getCategoryLabel(activeMatch.issue.category)}
              </span>
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
              <span className="text-[#3478FF] dark:text-[#43D5ED]">
                {activeMatch.issue.partOfSpeechHint}
              </span>
            </div>
            <span className="font-mono text-rose-400 line-through opacity-80">
              {activeMatch.issue.original}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeMatch.issue.suggestions.map((sug, sIdx) => (
              <button
                key={`${sug}-${sIdx}`}
                type="button"
                onClick={() => {
                  onApplyFix(activeMatch.issue!.original, sug, activeMatch.startIndex);
                  setSelectedIssueKey(null);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm transition-all hover:-translate-y-0.5 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{sug}</span>
              </button>
            ))}
          </div>

          <div className="space-y-0.5 text-xs">
            <p className={theme === 'dark' ? 'text-[#CBD5E1]' : 'text-[#334155]'}>
              {activeMatch.issue.explanationEn}
            </p>
            {activeMatch.issue.explanationBn && (
              <p className="font-[var(--font-bn)] text-[#3478FF] dark:text-[#43D5ED]">
                {activeMatch.issue.explanationBn}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
