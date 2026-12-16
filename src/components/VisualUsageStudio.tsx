import React, { useState, useEffect } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, RotateCcw, Film, Sparkles } from 'lucide-react';
import type { VisualUsageScene } from '../types/language';
import { AnimatedSceneCanvas } from './AnimatedSceneCanvas';
import { Card3D } from './Card3D';

interface VisualUsageStudioProps {
  scenes: VisualUsageScene[];
  theme: 'dark' | 'light';
  onSpeak: (text: string, lang?: string) => void;
  sourceLang: string;
}

function highlightTermInSentence(sentence: string, highlightWord: string) {
  if (!highlightWord?.trim()) return sentence;
  const escaped = highlightWord.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(\\b${escaped}\\w*\\b)`, 'gi');
  const parts = sentence.split(regex);
  return parts.map((part, idx) =>
    regex.test(part) ? (
      <mark key={idx} className="bg-[#3478FF]/35 text-[#6CE5FA] px-1.5 py-0.5 rounded-md font-bold">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function VisualUsageStudio({ scenes, theme, onSpeak, sourceLang }: VisualUsageStudioProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [speed, setSpeed] = useState<0.75 | 1 | 1.5>(1);
  const [hoveredCardIdx, setHoveredCardIdx] = useState<number | null>(null);

  const safeScenes = scenes && scenes.length > 0 ? scenes : [];
  const currentScene = safeScenes[activeIndex] || safeScenes[0];

  useEffect(() => {
    setActiveIndex(0);
    setProgress(0);
    setIsPlaying(true);
  }, [scenes]);

  useEffect(() => {
    if (!isPlaying || safeScenes.length === 0) return;

    const tickMs = 90;
    const sceneDurationMs = 6200 / speed;
    const step = (tickMs / sceneDurationMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          setActiveIndex((idx) => (idx + 1) % safeScenes.length);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, safeScenes.length, speed]);

  useEffect(() => {
    if (isPlaying && voiceEnabled && currentScene?.captionSource) {
      onSpeak(currentScene.captionSource, sourceLang === 'bn' ? 'bn-BD' : 'en-US');
    }
  }, [activeIndex, isPlaying, voiceEnabled]);

  if (safeScenes.length === 0) return null;

  const subSurface =
    theme === 'dark' ? 'card-3d-dark border-[#293652]' : 'card-3d-light border-[#E4E9F3]';
  const mutedText = theme === 'dark' ? 'text-[#A8B3CC]' : 'text-[#69748C]';

  return (
    <div className="space-y-8 animate-fade-soft">
      {/* LIVE 3D ANIMATED SCENE PLAYER */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#3478FF] dark:text-[#43D5ED]" />
            <h3 className="text-base font-bold">Animated Visual Scenes</h3>
          </div>
          <span className={`text-xs ${mutedText}`}>
            Scene {activeIndex + 1} of {safeScenes.length} · {currentScene.title}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Widescreen 3D Stage */}
          <div className="lg:col-span-8 flex flex-col">
            <Card3D
              intensity={3}
              glare={false}
              className={`relative aspect-video rounded-2xl overflow-hidden border shadow-2xl ${
                theme === 'dark' ? 'border-[#293652]' : 'border-[#E4E9F3]'
              }`}
            >
              <AnimatedSceneCanvas
                preset={currentScene.animationPreset || 'park-walk'}
                accentTone={currentScene.accentTone || 'blue'}
                theme={theme}
                isPlaying={isPlaying}
                highlightWord={currentScene.highlightWord}
                speed={speed}
              />

              {/* Top Scene Context */}
              <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between text-xs font-semibold text-white drop-shadow pointer-events-none">
                <span>
                  {currentScene.partOfSpeech} · {currentScene.titleTarget}
                </span>
                <span className="text-[#6CE5FA] font-[var(--font-bn)]">{currentScene.meaningTarget}</span>
              </div>

              {/* Bottom Subtitle Scrim */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050914]/95 via-[#050914]/75 to-transparent pt-12 pb-4 px-5 text-white">
                <p className="text-sm sm:text-base font-medium leading-snug">
                  {highlightTermInSentence(currentScene.captionSource, currentScene.highlightWord)}
                </p>
                <p className="text-xs sm:text-sm text-[#D7E0F7] mt-1 font-[var(--font-bn)]">
                  {currentScene.captionTarget}
                </p>

                {/* Scrubber bar */}
                <div className="flex gap-1.5 mt-3">
                  {safeScenes.map((s, idx) => (
                    <button
                      key={s.id || idx}
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        setProgress(0);
                      }}
                      aria-label={`Jump to scene ${idx + 1}`}
                      className="flex-1 h-1.5 rounded-full bg-white/25 overflow-hidden"
                    >
                      <div
                        className="h-full bg-gradient-to-r from-[#3478FF] to-[#43D5ED] transition-all duration-100"
                        style={{
                          width: idx < activeIndex ? '100%' : idx === activeIndex ? `${progress}%` : '0%',
                        }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </Card3D>

            {/* Video Transport Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 transition-opacity shadow-md"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex((idx) => (idx > 0 ? idx - 1 : safeScenes.length - 1));
                    setProgress(0);
                  }}
                  className={`p-2 rounded-xl border transition-colors ${subSurface}`}
                  title="Previous Scene"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex((idx) => (idx + 1) % safeScenes.length);
                    setProgress(0);
                  }}
                  className={`p-2 rounded-xl border transition-colors ${subSurface}`}
                  title="Next Scene"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex(0);
                    setProgress(0);
                    setIsPlaying(true);
                  }}
                  className={`p-2 rounded-xl border transition-colors ${subSurface}`}
                  title="Restart"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {/* Speed Selector */}
                <div className={`inline-flex items-center p-0.5 rounded-xl border text-[11px] font-bold ${subSurface}`}>
                  {([0.75, 1, 1.5] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`px-2 py-1 rounded-lg transition-colors tabular-nums ${
                        speed === sp
                          ? 'bg-[#3478FF] text-white'
                          : mutedText
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    if (next && currentScene?.captionSource) {
                      onSpeak(currentScene.captionSource, sourceLang === 'bn' ? 'bn-BD' : 'en-US');
                    }
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${subSurface}`}
                >
                  {voiceEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#43D5ED]" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3D Scene Playlist Column */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            {safeScenes.map((scene, idx) => {
              const selected = idx === activeIndex;
              return (
                <Card3D key={scene.id || idx} intensity={4}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setProgress(0);
                      setIsPlaying(true);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all ${
                      selected
                        ? theme === 'dark'
                          ? 'bg-[#18243D] border-[#3478FF] shadow-[0_10px_28px_-12px_rgba(52,120,255,0.6)]'
                          : 'bg-[#EDF2FC] border-[#4169F5]'
                        : `${subSurface} hover:border-[#3478FF]/60`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#3478FF] dark:text-[#43D5ED]">
                        0{idx + 1}. {scene.title}
                      </span>
                      <span className={mutedText}>{scene.partOfSpeech}</span>
                    </div>
                    <p className="text-sm font-bold mt-1 font-[var(--font-bn)]">{scene.meaningTarget}</p>
                    <p className={`text-xs mt-1 line-clamp-2 ${mutedText}`}>{scene.captionSource}</p>
                  </button>
                </Card3D>
              );
            })}
          </div>
        </div>
      </div>

      {/* LIVE 3D ILLUSTRATED MEANING CARDS */}
      <div className="space-y-4 pt-6 border-t border-[#293652]/25">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#8855FF]" />
          <h3 className="text-base font-bold">Interactive 3D Visual Cards</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {safeScenes.map((scene, idx) => (
            <Card3D
              key={scene.id || idx}
              intensity={6}
              className={`rounded-2xl overflow-hidden border flex flex-col cursor-pointer transition-colors hover:border-[#3478FF] ${subSurface}`}
              onClick={() => {
                setActiveIndex(idx);
                setProgress(0);
                setIsPlaying(true);
              }}
            >
              <div
                className="relative aspect-[16/10] w-full"
                onMouseEnter={() => setHoveredCardIdx(idx)}
                onMouseLeave={() => setHoveredCardIdx(null)}
              >
                <AnimatedSceneCanvas
                  preset={scene.animationPreset || 'park-walk'}
                  accentTone={scene.accentTone || 'blue'}
                  theme={theme}
                  isPlaying={hoveredCardIdx === idx || idx === activeIndex}
                  staticSnapshotTime={1.8 + idx * 1.4}
                  highlightWord={scene.highlightWord}
                  speed={0.85}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent pt-6 pb-2.5 px-3 flex items-center justify-between text-[11px] font-semibold text-white">
                  <span>{scene.title}</span>
                  <span className="text-[#6CE5FA]">{scene.partOfSpeech}</span>
                </div>
              </div>

              <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-bold text-[#3478FF] dark:text-[#43D5ED] font-[var(--font-bn)]">
                      {scene.meaningTarget}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSpeak(scene.captionSource, sourceLang === 'bn' ? 'bn-BD' : 'en-US');
                      }}
                      className={`p-1.5 rounded-lg ${mutedText} hover:text-[#3478FF] transition-colors`}
                      title="Listen"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm mt-1.5 leading-relaxed">{scene.captionSource}</p>
                  <p className={`text-xs mt-1 font-[var(--font-bn)] ${mutedText}`}>{scene.captionTarget}</p>
                </div>
              </div>
            </Card3D>
          ))}
        </div>
      </div>
    </div>
  );
}
