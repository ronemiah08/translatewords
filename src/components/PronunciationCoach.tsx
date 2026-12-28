import React, { useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, X, Gauge, Award, Upload, RotateCcw } from 'lucide-react';
import { SpeakOptions } from '../hooks/useSmartSpeech';

interface PronunciationCoachProps {
  isOpen: boolean;
  onClose: () => void;
  targetText: string;
  syllableBreakdown?: string;
  langCode?: string;
  theme: 'dark' | 'light';
  onSpeak: (text: string, lang?: string, key?: string, opts?: SpeakOptions) => void;
}

function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/[^a-z0-9\u0980-\u09FF']/gi, '');
}

function wordSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.82;
  const maxLen = Math.max(a.length, b.length);
  let matches = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) matches++;
  }
  return matches / maxLen;
}

export const PronunciationCoach: React.FC<PronunciationCoachProps> = ({
  isOpen,
  onClose,
  targetText,
  syllableBreakdown,
  langCode = 'en-US',
  theme,
  onSpeak,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [busyTranscribing, setBusyTranscribing] = useState(false);
  const [coachHint, setCoachHint] = useState<string | null>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const evaluation = useMemo(() => {
    const expectedWords = targetText
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const actualTokens = spokenText
      .trim()
      .split(/\s+/)
      .map(normalizeWord)
      .filter(Boolean);

    if (actualTokens.length === 0) {
      return { score: null as number | null, tokens: expectedWords.map((w) => ({ word: w, status: 'pending' as const })) };
    }

    let matchedWeight = 0;
    const tokens = expectedWords.map((word) => {
      const norm = normalizeWord(word);
      let best = 0;
      for (const act of actualTokens) {
        const sim = wordSimilarity(norm, act);
        if (sim > best) best = sim;
      }
      if (best >= 0.8) {
        matchedWeight += 1;
        return { word, status: 'hit' as const };
      }
      if (best >= 0.55) {
        matchedWeight += 0.55;
        return { word, status: 'close' as const };
      }
      return { word, status: 'miss' as const };
    });

    const score = Math.min(100, Math.round((matchedWeight / Math.max(1, expectedWords.length)) * 100));
    return { score, tokens };
  }, [targetText, spokenText]);

  if (!isOpen) return null;

  const stopMic = () => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore
    }
    recRef.current = null;
    setIsRecording(false);
  };

  const togglePracticeMic = () => {
    setCoachHint(null);
    if (isRecording) {
      stopMic();
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setCoachHint('Live mic is unavailable in this browser — upload a short voice clip or type what you heard.');
      return;
    }

    try {
      const recognition = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        start: () => void;
        stop: () => void;
      };
      recognition.lang = langCode;
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onstart = () => {
        setSpokenText('');
        setIsRecording(true);
      };
      recognition.onresult = (e) => {
        let combined = '';
        for (let i = 0; i < e.results.length; i++) {
          combined += e.results[i][0].transcript + ' ';
        }
        setSpokenText(combined.trim());
      };
      recognition.onerror = (ev) => {
        setIsRecording(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setCoachHint('Mic permission is blocked in this frame — use "Upload Voice Clip" below to score your pronunciation via backend AI!');
        }
      };
      recognition.onend = () => setIsRecording(false);

      recRef.current = recognition;
      recognition.start();
    } catch {
      setCoachHint('Could not start mic — try uploading a voice clip below.');
    }
  };

  const handleAudioUpload = async (file: File) => {
    setBusyTranscribing(true);
    setCoachHint(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const raw = String(reader.result || '');
          resolve(raw.includes(',') ? raw.split(',')[1] : raw);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/stt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || 'audio/mp3',
          langHint: langCode,
        }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (res.ok && data.transcript) {
        setSpokenText(data.transcript);
      } else {
        setCoachHint(data.error || 'Could not transcribe audio clip.');
      }
    } catch {
      setCoachHint('Audio upload failed.');
    } finally {
      setBusyTranscribing(false);
    }
  };

  const panel =
    theme === 'dark'
      ? 'liquid-glass-dark border-[#293652] text-[#F4F6FF]'
      : 'liquid-glass-light border-[#D8E2F4] text-[#18213A]';
  const sub =
    theme === 'dark' ? 'bg-[#0C1428]/90 border-[#293652]' : 'bg-[#F5F8FF] border-[#DCE3F0]';
  const muted = theme === 'dark' ? 'text-[#94A3B8]' : 'text-[#64748B]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-soft"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          stopMic();
          onClose();
        }
      }}
    >
      <div className={`w-full max-w-xl rounded-3xl border p-6 space-y-5 shadow-2xl ${panel}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#3478FF] dark:text-[#43D5ED]" />
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">Pronunciation Shadowing Coach</h2>
              <p className={`text-xs ${muted}`}>Listen first, then speak clearly to score your fluency.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopMic();
              onClose();
            }}
            className={`p-2 rounded-xl ${theme === 'dark' ? 'hover:bg-white/10' : 'hover:bg-slate-100'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Phrase with Word-by-Word Highlighting */}
        <div className={`p-5 rounded-2xl border space-y-3 ${sub}`}>
          <div className="flex flex-wrap gap-1.5 text-xl font-extrabold leading-relaxed">
            {evaluation.tokens.map((t, idx) => (
              <span
                key={`${t.word}-${idx}`}
                className={
                  t.status === 'hit'
                    ? 'text-emerald-400'
                    : t.status === 'close'
                      ? 'text-amber-400 underline decoration-amber-400/60'
                      : t.status === 'miss'
                        ? 'text-rose-400 underline decoration-wavy decoration-rose-400'
                        : ''
                }
              >
                {t.word}
              </span>
            ))}
          </div>

          {syllableBreakdown && (
            <p className="font-mono text-xs font-semibold text-[#3478FF] dark:text-[#43D5ED]">
              Syllables: {syllableBreakdown}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSpeak(targetText, langCode, 'coach-normal')}
              className="px-3.5 py-1.5 rounded-xl bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold flex items-center gap-1.5 hover:bg-[#3478FF]/25"
            >
              <Volume2 className="w-3.5 h-3.5" /> Listen Normal
            </button>
            <button
              type="button"
              onClick={() => onSpeak(targetText, langCode, 'coach-slow', { slow: true })}
              className="px-3.5 py-1.5 rounded-xl bg-[#8855FF]/15 text-[#8855FF] dark:text-[#C4B5FD] text-xs font-bold flex items-center gap-1.5 hover:bg-[#8855FF]/25"
            >
              <Gauge className="w-3.5 h-3.5" /> 0.65× Slow
            </button>
          </div>
        </div>

        {/* Practice Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={togglePracticeMic}
            className={`flex-1 py-3 px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              isRecording
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/35'
                : 'bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white hover:brightness-110'
            }`}
          >
            {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isRecording ? 'Stop Recording' : 'Tap & Speak Now'}</span>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleAudioUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={busyTranscribing}
            onClick={() => fileRef.current?.click()}
            className={`py-3 px-4 rounded-2xl border text-xs font-bold flex items-center gap-1.5 ${sub}`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{busyTranscribing ? 'Scoring...' : 'Upload Clip'}</span>
          </button>

          {spokenText && (
            <button
              type="button"
              onClick={() => setSpokenText('')}
              className={`p-3 rounded-2xl border ${sub}`}
              title="Reset attempt"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        {coachHint && <p className="text-xs text-amber-400 font-medium">{coachHint}</p>}

        {/* Fluency Score Readout */}
        {evaluation.score !== null && (
          <div className={`p-4 rounded-2xl border space-y-2 ${sub}`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold ${muted}`}>Fluency &amp; Accuracy Score</span>
              <span
                className={`text-2xl font-extrabold tabular-nums ${
                  evaluation.score >= 85
                    ? 'text-emerald-400'
                    : evaluation.score >= 60
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {evaluation.score}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-700/30 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  evaluation.score >= 85
                    ? 'bg-emerald-400'
                    : evaluation.score >= 60
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
                style={{ width: `${evaluation.score}%` }}
              />
            </div>
            <p className={`text-xs ${muted}`}>
              You said: <span className="font-semibold text-current">“{spokenText}”</span>
            </p>
            <p className="text-xs font-[var(--font-bn)] text-[#3478FF] dark:text-[#43D5ED]">
              {evaluation.score >= 85
                ? 'অসাধারণ উচ্চারণ! আপনার ফ্লুয়েন্সি নেটিভ লেভেলের কাছাকাছি।'
                : evaluation.score >= 60
                  ? 'ভালো হয়েছে! লাল বা হলুদ রঙের শব্দগুলো 0.65× Slow অডিও শুনে আরেকবার চেষ্টা করুন।'
                  : 'আরেকবার ধীরে ধীরে প্রতিটি সিলেবল পরিষ্কার করে বলার চেষ্টা করুন।'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
