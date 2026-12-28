import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Check, Clock, Globe2 } from 'lucide-react';
import {
  ALL_SOURCE_LANGUAGES,
  WORLD_LANGUAGES,
  WorldLanguage,
  getLanguageByCode,
} from '../data/languages';

const RECENT_STORAGE_KEY = 'aurora3d-recent-langs-v1';

interface LanguagePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCode: string;
  onSelect: (code: string) => void;
  allowAuto?: boolean;
  title?: string;
  theme: 'dark' | 'light';
}

function loadRecentCodes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return ['en', 'bn', 'ar', 'ja', 'es', 'hi'];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((c): c is string => typeof c === 'string').slice(0, 8);
    }
  } catch {
    // Ignore storage issues
  }
  return ['en', 'bn', 'ar', 'ja', 'es', 'hi'];
}

export function recordRecentLanguage(code: string): string[] {
  if (!code || code === 'auto') return loadRecentCodes();
  const prev = loadRecentCodes();
  const next = [code, ...prev.filter((c) => c !== code)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export const LanguagePickerModal: React.FC<LanguagePickerModalProps> = ({
  isOpen,
  onClose,
  selectedCode,
  onSelect,
  allowAuto = false,
  title = 'Select Language',
  theme,
}) => {
  const [query, setQuery] = useState('');
  const [recentCodes, setRecentCodes] = useState<string[]>(() => loadRecentCodes());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setRecentCodes(loadRecentCodes());
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const pool = allowAuto ? ALL_SOURCE_LANGUAGES : WORLD_LANGUAGES;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q) ||
        lang.region.toLowerCase().includes(q)
    );
  }, [pool, query]);

  const recentLanguages = useMemo<WorldLanguage[]>(() => {
    return recentCodes
      .map((code) => getLanguageByCode(code))
      .filter((l) => l.code !== 'auto');
  }, [recentCodes]);

  if (!isOpen) return null;

  const handleChoose = (code: string) => {
    const updated = recordRecentLanguage(code);
    setRecentCodes(updated);
    onSelect(code);
    onClose();
  };

  const panelSurface =
    theme === 'dark'
      ? 'liquid-glass-dark border-[#293652] text-[#F4F6FF]'
      : 'liquid-glass-light border-[#D8E2F4] text-[#18213A]';
  const muted = theme === 'dark' ? 'text-[#94A3B8]' : 'text-[#64748B]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-soft"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-2xl max-h-[82vh] rounded-3xl border flex flex-col overflow-hidden shadow-2xl ${panelSurface}`}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#293652]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe2 className="w-5 h-5 text-[#3478FF] dark:text-[#43D5ED]" />
            <div>
              <h2 className="text-base font-extrabold tracking-tight">{title}</h2>
              <p className={`text-xs ${muted}`}>{WORLD_LANGUAGES.length}+ world languages supported</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${
              theme === 'dark' ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
            }`}
            aria-label="Close language picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="px-5 pt-4 pb-3 space-y-3 border-b border-[#293652]/20">
          <div
            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border ${
              theme === 'dark'
                ? 'bg-[#0B1222]/85 border-[#293652] focus-within:border-[#3478FF]'
                : 'bg-white border-[#DCE3F0] focus-within:border-[#3478FF]'
            }`}
          >
            <Search className="w-4 h-4 text-[#3478FF] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language, country, or native script (e.g. Bengali, বাংলা, Japan, Arabic)..."
              className="w-full bg-transparent outline-none text-sm font-medium"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className={`p-1 ${muted}`}>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Recently Used Quick-Select Bar */}
          {!query && recentLanguages.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[11px] font-semibold flex items-center gap-1 mr-1 ${muted}`}>
                <Clock className="w-3 h-3" /> Recent:
              </span>
              {allowAuto && (
                <button
                  type="button"
                  onClick={() => handleChoose('auto')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                    selectedCode === 'auto'
                      ? 'bg-[#3478FF] text-white border-[#3478FF]'
                      : theme === 'dark'
                        ? 'bg-[#131F3A] border-[#293652] hover:border-[#3478FF]/60'
                        : 'bg-[#F5F8FF] border-[#DCE3F0] hover:border-[#3478FF]/60'
                  }`}
                >
                  ✨ Auto-Detect
                </button>
              )}
              {recentLanguages.map((lang) => (
                <button
                  key={`rec-${lang.code}`}
                  type="button"
                  onClick={() => handleChoose(lang.code)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                    selectedCode === lang.code
                      ? 'bg-[#3478FF] text-white border-[#3478FF]'
                      : theme === 'dark'
                        ? 'bg-[#131F3A] border-[#293652] hover:border-[#3478FF]/60'
                        : 'bg-[#F5F8FF] border-[#DCE3F0] hover:border-[#3478FF]/60'
                  }`}
                >
                  {lang.countryFlag} {lang.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Languages Grid */}
        <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {filtered.length === 0 ? (
            <div className={`col-span-full py-10 text-center text-sm ${muted}`}>
              No language matched “{query}”.
            </div>
          ) : (
            filtered.map((lang) => {
              const isSelected = lang.code === selectedCode;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleChoose(lang.code)}
                  className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#3478FF]/18 border-[#3478FF] shadow-sm'
                      : theme === 'dark'
                        ? 'bg-[#0D162A]/70 border-[#293652]/70 hover:border-[#3478FF]/60 hover:bg-[#13203C]'
                        : 'bg-white/80 border-[#E2E8F0] hover:border-[#3478FF]/60 hover:bg-[#F5F9FF]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg shrink-0" aria-hidden="true">
                      {lang.countryFlag}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1.5">
                        <span className="truncate">{lang.name}</span>
                        {lang.rtl && (
                          <span className="text-[10px] font-mono text-amber-400 shrink-0">RTL</span>
                        )}
                      </div>
                      <div className={`text-xs truncate font-[var(--font-bn)] ${muted}`}>
                        {lang.nativeName}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#3478FF] dark:text-[#43D5ED] shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
