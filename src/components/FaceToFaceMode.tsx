import React, { useCallback, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  FlipVertical2,
  Save,
  Send,
  ChevronDown,
  Trash2,
  Check,
  Loader2,
  ArrowLeftRight,
} from 'lucide-react';
import { ConversationTurn } from '../types/language';
import { getLanguageByCode, getSpeechCodeForLang, isRtlLanguage } from '../data/languages';
import { SpeakOptions } from '../hooks/useSmartSpeech';

interface FaceToFaceModeProps {
  theme: 'dark' | 'light';
  langA: string;
  langB: string;
  onOpenPickerA: () => void;
  onOpenPickerB: () => void;
  onSwapSpeakers: () => void;
  onSpeak: (text: string, lang?: string, key?: string, opts?: SpeakOptions) => void;
  speakingKey: string | null;
  onSaveTranscript: (turns: ConversationTurn[]) => void;
}

export const FaceToFaceMode: React.FC<FaceToFaceModeProps> = ({
  theme,
  langA,
  langB,
  onOpenPickerA,
  onOpenPickerB,
  onSwapSpeakers,
  onSpeak,
  speakingKey,
  onSaveTranscript,
}) => {
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [flipTop, setFlipTop] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState<'A' | 'B' | null>(null);
  const [draftA, setDraftA] = useState('');
  const [draftB, setDraftB] = useState('');
  const [busySpeaker, setBusySpeaker] = useState<'A' | 'B' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const recRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);

  const metaA = getLanguageByCode(langA);
  const metaB = getLanguageByCode(langB);

  const translateTurn = useCallback(
    async (speaker: 'A' | 'B', spokenText: string) => {
      const cleaned = spokenText.trim();
      if (!cleaned) return;
      const src = speaker === 'A' ? langA : langB;
      const tgt = speaker === 'A' ? langB : langA;
      setBusySpeaker(speaker);
      setStatusMessage(null);
      try {
        const res = await fetch('/api/translate/quick', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleaned,
            sourceLang: src,
            targetLang: tgt,
            contextScene: 'Everyday',
          }),
        });
        const data = (await res.json()) as { translatedText?: string; error?: string };
        if (!res.ok || !data.translatedText) {
          throw new Error(data.error || 'Translation failed.');
        }

        const newTurn: ConversationTurn = {
          id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          sourceLang: src,
          targetLang: tgt,
          originalText: cleaned,
          translatedText: data.translatedText,
          timestamp: Date.now(),
        };

        setTurns((prev) => [newTurn, ...prev]);
        if (speaker === 'A') setDraftA('');
        else setDraftB('');

        // Auto-speak translated response for the other person
        onSpeak(data.translatedText, tgt, `f2f-${newTurn.id}`);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Could not translate speech.');
      } finally {
        setBusySpeaker(null);
      }
    },
    [langA, langB, onSpeak]
  );

  const stopRecording = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore
    }
    recRef.current = null;
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      try {
        mediaRecRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecRef.current = null;
    setActiveSpeaker(null);
  }, []);

  const startBackendRecording = useCallback(
    async (speaker: 'A' | 'B', langCode: string) => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setStatusMessage('Live microphone unavailable in this browser frame. Type directly below to converse!');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 400) return;
          setBusySpeaker(speaker);
          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                const raw = String(reader.result || '');
                resolve(raw.includes(',') ? raw.split(',')[1] : raw);
              };
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            const sttRes = await fetch('/api/stt', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
                langHint: langCode,
              }),
            });
            const sttData = (await sttRes.json()) as { transcript?: string; error?: string };
            if (sttRes.ok && sttData.transcript) {
              await translateTurn(speaker, sttData.transcript);
            } else {
              setStatusMessage(sttData.error || 'Could not recognize speech.');
            }
          } catch {
            setStatusMessage('Audio transcription failed. You can also type below.');
          } finally {
            setBusySpeaker(null);
          }
        };
        mediaRecRef.current = recorder;
        recorder.start();
        setActiveSpeaker(speaker);
      } catch {
        setStatusMessage('Microphone blocked by browser frame — type directly in either speaker box to translate & play audio.');
      }
    },
    [translateTurn]
  );

  const toggleSpeakerMic = (speaker: 'A' | 'B') => {
    setStatusMessage(null);
    if (activeSpeaker === speaker) {
      stopRecording();
      return;
    }
    stopRecording();

    const langCode = speaker === 'A' ? langA : langB;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      void startBackendRecording(speaker, langCode);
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
        onresult: ((e: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void) | null;
        start: () => void;
        stop: () => void;
      };

      recognition.lang = getSpeechCodeForLang(langCode);
      recognition.interimResults = true;
      recognition.continuous = false;

      let finalTranscript = '';

      recognition.onstart = () => setActiveSpeaker(speaker);
      recognition.onresult = (e) => {
        let interim = '';
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalTranscript += r[0].transcript + ' ';
          else interim += r[0].transcript;
        }
        const preview = (finalTranscript + interim).trim();
        if (speaker === 'A') setDraftA(preview);
        else setDraftB(preview);
      };
      recognition.onerror = (ev) => {
        setActiveSpeaker(null);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setStatusMessage('Browser blocked direct mic access — type below for instant spoken interpretation.');
        } else {
          void startBackendRecording(speaker, langCode);
        }
      };
      recognition.onend = () => {
        setActiveSpeaker(null);
        const spoken = finalTranscript.trim();
        if (spoken) {
          void translateTurn(speaker, spoken);
        }
      };

      recRef.current = recognition;
      recognition.start();
    } catch {
      void startBackendRecording(speaker, langCode);
    }
  };

  const surface =
    theme === 'dark'
      ? 'liquid-glass-dark border-[#293652]'
      : 'liquid-glass-light border-[#D8E2F4]';
  const sub =
    theme === 'dark' ? 'bg-[#0D162B]/90 border-[#293652]' : 'bg-[#F5F8FF] border-[#DCE3F0]';
  const muted = theme === 'dark' ? 'text-[#94A3B8]' : 'text-[#64748B]';

  const latestTurn = turns[0] || null;

  return (
    <div className="space-y-5 max-w-5xl mx-auto animate-fade-soft">
      {/* Compact Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Face-to-Face Live Interpreter
          </h1>
          <p className={`text-sm ${muted}`}>
            Split-screen bilingual conversation with automatic voice playback for both speakers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFlipTop((f) => !f)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              flipTop
                ? 'bg-[#3478FF] text-white border-[#3478FF]'
                : theme === 'dark'
                  ? 'bg-[#121D36] border-[#293652] hover:border-[#3478FF]/60'
                  : 'bg-white border-[#DCE3F0] hover:border-[#3478FF]/60'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
            <span>{flipTop ? 'Top Flipped 180°' : 'Flip Top Screen 180°'}</span>
          </button>

          <button
            type="button"
            onClick={onSwapSpeakers}
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              theme === 'dark'
                ? 'bg-[#121D36] border-[#293652] hover:border-[#3478FF]/60'
                : 'bg-white border-[#DCE3F0] hover:border-[#3478FF]/60'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Swap
          </button>

          {turns.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  onSaveTranscript(turns);
                  setSavedFeedback(true);
                  window.setTimeout(() => setSavedFeedback(false), 2000);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {savedFeedback ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savedFeedback ? 'Saved to History' : 'Save Transcript'}</span>
              </button>
              <button
                type="button"
                onClick={() => setTurns([])}
                className={`p-2 rounded-xl border transition-colors ${
                  theme === 'dark'
                    ? 'border-[#293652] text-slate-400 hover:text-rose-400'
                    : 'border-[#DCE3F0] text-slate-500 hover:text-rose-600'
                }`}
                title="Clear conversation"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 text-xs font-semibold text-amber-400">
          {statusMessage}
        </div>
      )}

      {/* Split-Screen Dual Speaker Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* SPEAKER B (Top on mobile, flips 180° for across-the-table partner) */}
        <div
          className={`p-5 sm:p-6 rounded-3xl border space-y-4 transition-transform duration-500 ${surface} ${
            flipTop ? 'rotate-180' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenPickerB}
              className={`px-3.5 py-2 rounded-xl border text-sm font-bold flex items-center gap-2 transition-colors ${sub}`}
            >
              <span>{metaB.countryFlag}</span>
              <span>Person B · {metaB.name}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
            <span className={`text-xs font-semibold ${muted}`}>{metaB.nativeName}</span>
          </div>

          <div
            dir={isRtlLanguage(langB) ? 'rtl' : 'ltr'}
            className={`min-h-[110px] p-4 rounded-2xl border flex flex-col justify-between gap-2 ${sub}`}
          >
            {latestTurn ? (
              <>
                <p className="text-lg sm:text-xl font-bold leading-relaxed font-[var(--font-bn)]">
                  {latestTurn.speaker === 'A' ? latestTurn.translatedText : latestTurn.originalText}
                </p>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#293652]/20">
                  <span className={`text-xs ${muted}`}>
                    {latestTurn.speaker === 'A' ? 'Translated for Person B' : 'Person B said'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSpeak(
                        latestTurn.speaker === 'A' ? latestTurn.translatedText : latestTurn.originalText,
                        langB,
                        `f2f-play-b`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{speakingKey === 'f2f-play-b' ? 'Stop' : 'Listen'}</span>
                  </button>
                </div>
              </>
            ) : (
              <p className={`text-sm ${muted}`}>
                Tap the microphone or type below to speak in {metaB.name} ({metaB.nativeName}).
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleSpeakerMic('B')}
              disabled={busySpeaker === 'B'}
              className={`h-12 px-5 rounded-2xl font-bold text-sm flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
                activeSpeaker === 'B'
                  ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/35'
                  : 'bg-gradient-to-r from-[#8855FF] to-[#3478FF] text-white hover:brightness-110'
              }`}
            >
              {busySpeaker === 'B' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : activeSpeaker === 'B' ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              <span>{activeSpeaker === 'B' ? 'Stop' : `Speak ${metaB.name}`}</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void translateTurn('B', draftB);
              }}
              className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-2xl border ${sub}`}
            >
              <input
                type="text"
                dir={isRtlLanguage(langB) ? 'rtl' : 'ltr'}
                value={draftB}
                onChange={(e) => setDraftB(e.target.value)}
                placeholder={`Type in ${metaB.name}...`}
                className="w-full bg-transparent outline-none text-sm"
              />
              <button
                type="submit"
                disabled={!draftB.trim() || busySpeaker === 'B'}
                className="p-2 rounded-xl bg-[#3478FF] text-white disabled:opacity-40"
                aria-label="Send speaker B message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* SPEAKER A */}
        <div className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${surface}`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenPickerA}
              className={`px-3.5 py-2 rounded-xl border text-sm font-bold flex items-center gap-2 transition-colors ${sub}`}
            >
              <span>{metaA.countryFlag}</span>
              <span>Person A · {metaA.name}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
            <span className={`text-xs font-semibold font-[var(--font-bn)] ${muted}`}>{metaA.nativeName}</span>
          </div>

          <div
            dir={isRtlLanguage(langA) ? 'rtl' : 'ltr'}
            className={`min-h-[110px] p-4 rounded-2xl border flex flex-col justify-between gap-2 ${sub}`}
          >
            {latestTurn ? (
              <>
                <p className="text-lg sm:text-xl font-bold leading-relaxed font-[var(--font-bn)]">
                  {latestTurn.speaker === 'B' ? latestTurn.translatedText : latestTurn.originalText}
                </p>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#293652]/20">
                  <span className={`text-xs ${muted}`}>
                    {latestTurn.speaker === 'B' ? 'Translated for Person A' : 'Person A said'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSpeak(
                        latestTurn.speaker === 'B' ? latestTurn.translatedText : latestTurn.originalText,
                        langA,
                        `f2f-play-a`
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{speakingKey === 'f2f-play-a' ? 'Stop' : 'Listen'}</span>
                  </button>
                </div>
              </>
            ) : (
              <p className={`text-sm font-[var(--font-bn)] ${muted}`}>
                Tap the microphone or type below to speak in {metaA.name} ({metaA.nativeName}).
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleSpeakerMic('A')}
              disabled={busySpeaker === 'A'}
              className={`h-12 px-5 rounded-2xl font-bold text-sm flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
                activeSpeaker === 'A'
                  ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/35'
                  : 'bg-gradient-to-r from-[#3478FF] to-[#06B6D4] text-white hover:brightness-110'
              }`}
            >
              {busySpeaker === 'A' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : activeSpeaker === 'A' ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              <span>{activeSpeaker === 'A' ? 'Stop' : `Speak ${metaA.name}`}</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void translateTurn('A', draftA);
              }}
              className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-2xl border ${sub}`}
            >
              <input
                type="text"
                dir={isRtlLanguage(langA) ? 'rtl' : 'ltr'}
                value={draftA}
                onChange={(e) => setDraftA(e.target.value)}
                placeholder={`Type in ${metaA.name}...`}
                className="w-full bg-transparent outline-none text-sm font-[var(--font-bn)]"
              />
              <button
                type="submit"
                disabled={!draftA.trim() || busySpeaker === 'A'}
                className="p-2 rounded-xl bg-[#3478FF] text-white disabled:opacity-40"
                aria-label="Send speaker A message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Live Conversation Transcript Feed */}
      {turns.length > 0 && (
        <div className={`p-5 rounded-3xl border space-y-3 ${surface}`}>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
            Conversation Transcript ({turns.length} turns)
          </h3>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${sub}`}
              >
                <div className="space-y-0.5">
                  <div className={`text-[11px] font-bold ${muted}`}>
                    Person {turn.speaker} · {getLanguageByCode(turn.sourceLang).name} →{' '}
                    {getLanguageByCode(turn.targetLang).name}
                  </div>
                  <p className="text-sm font-semibold font-[var(--font-bn)]">{turn.originalText}</p>
                  <p className="text-sm font-bold text-[#3478FF] dark:text-[#43D5ED] font-[var(--font-bn)]">
                    {turn.translatedText}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSpeak(turn.translatedText, turn.targetLang, `turn-${turn.id}`)}
                  className="px-3 py-1.5 rounded-xl bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold flex items-center gap-1.5 self-start sm:self-center shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Play
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
