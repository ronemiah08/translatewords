import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [offlineReadyToast, setOfflineReadyToast] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);

  useEffect(() => {
    const onOfflineReady = () => {
      setOfflineReadyToast(true);
      window.setTimeout(() => setOfflineReadyToast(false), 3800);
    };
    const onNeedRefresh = () => {
      setNeedRefresh(true);
    };

    window.addEventListener('aurora-pwa-offline-ready', onOfflineReady);
    window.addEventListener('aurora-pwa-need-refresh', onNeedRefresh);
    return () => {
      window.removeEventListener('aurora-pwa-offline-ready', onOfflineReady);
      window.removeEventListener('aurora-pwa-need-refresh', onNeedRefresh);
    };
  }, []);

  if (!isOnline) {
    return (
      <div className="fixed bottom-4 left-4 z-[85] flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/95 backdrop-blur-md px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xl animate-fade-soft">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>Offline Mode — Cached translations &amp; phrase memory active.</span>
      </div>
    );
  }

  if (needRefresh) {
    return (
      <div className="fixed bottom-4 left-4 z-[85] flex items-center gap-2.5 rounded-2xl border border-[#3478FF]/45 bg-[#0C1427]/95 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-white shadow-xl animate-fade-soft">
        <RefreshCw className="w-3.5 h-3.5 text-[#43D5ED]" />
        <span>New app version ready</span>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#3478FF] to-[#8855FF] text-[11px] font-bold text-white"
        >
          Update
        </button>
      </div>
    );
  }

  if (offlineReadyToast) {
    return (
      <div className="fixed bottom-4 left-4 z-[85] flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-[#0C1427]/95 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-emerald-300 shadow-xl animate-fade-soft">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
        <span>Aurora3D is ready for offline use.</span>
      </div>
    );
  }

  return null;
};
