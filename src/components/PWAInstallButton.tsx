import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  theme: 'dark' | 'light';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ theme }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically suppress button when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-gradient-to-r from-[#3478FF] to-[#8855FF] border-transparent text-white shadow-md hover:opacity-95'
            : theme === 'dark'
              ? 'bg-[#18243D] border-[#293652] text-[#43D5ED] hover:border-[#43D5ED]'
              : 'bg-[#EDF2FC] border-[#D8E2F4] text-[#3478FF] hover:border-[#3478FF]'
        }`}
        title={
          isInstallable
            ? 'Install Aurora3D as a standalone app'
            : isIOS
              ? 'Install Aurora3D on iPhone / iPad'
              : 'Install Aurora3D Web App (PWA)'
        }
      >
        {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline">Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-fade-soft"
          onClick={() => setShowGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-5 ${
              theme === 'dark'
                ? 'bg-[#0C1427]/95 border-[#293652] text-[#F4F6FF]'
                : 'bg-white border-[#E4E9F3] text-[#18213A]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Aurora3D App Icon"
                  className="w-12 h-12 rounded-2xl border border-[#3478FF]/40 shadow-md"
                />
                <div>
                  <h3 className="text-base font-extrabold tracking-tight">
                    Install Aurora3D App
                  </h3>
                  <p className="text-xs opacity-75">
                    Progressive Web App · Offline Ready
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-xl opacity-70 hover:opacity-100"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm">
                <div
                  className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                    theme === 'dark'
                      ? 'bg-[#121D36] border-[#293652]'
                      : 'bg-[#F4F7FE] border-[#E4E9F3]'
                  }`}
                >
                  <Share className="w-4 h-4 text-[#3478FF] dark:text-[#43D5ED] shrink-0 mt-0.5" />
                  <p>
                    1. Tap the <strong>Share</strong> icon in your Safari toolbar.
                  </p>
                </div>
                <div
                  className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                    theme === 'dark'
                      ? 'bg-[#121D36] border-[#293652]'
                      : 'bg-[#F4F7FE] border-[#E4E9F3]'
                  }`}
                >
                  <PlusSquare className="w-4 h-4 text-[#8855FF] shrink-0 mt-0.5" />
                  <p>
                    2. Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div
                  className={`p-3.5 rounded-2xl border space-y-2 ${
                    theme === 'dark'
                      ? 'bg-[#121D36] border-[#293652]'
                      : 'bg-[#F4F7FE] border-[#E4E9F3]'
                  }`}
                >
                  <p className="font-semibold text-xs uppercase tracking-wider text-[#3478FF] dark:text-[#43D5ED]">
                    Install on Desktop or Android
                  </p>
                  <p className="text-xs leading-relaxed opacity-90">
                    1. Open Aurora3D in its own browser tab (Chrome, Edge, Brave, or Android Chrome).
                  </p>
                  <p className="text-xs leading-relaxed opacity-90">
                    2. Click the <strong>Install</strong> icon in the address bar — or open the browser menu (<strong>⋮</strong>) and tap <strong>Install Aurora3D</strong> / <strong>Add to Home screen</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Works full-screen like a native app with offline phrase memory &amp; cached assets.</span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-white text-sm font-bold shadow-md hover:opacity-95 transition-opacity"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
