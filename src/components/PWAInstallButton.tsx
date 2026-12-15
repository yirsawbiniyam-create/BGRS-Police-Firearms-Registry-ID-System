import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="አፑን በስልክዎ ላይ ይጫኑ (Install App)"
        className={`flex items-center gap-1.5 rounded-xl bg-blue-900 text-white font-bold shadow-xs hover:bg-blue-800 transition cursor-pointer whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>አፑን በስልክ ጫን</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-900 font-bold hover:bg-blue-100 transition cursor-pointer whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>iPhone ላይ ጫን</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
              <h3 className="text-base font-black text-slate-900">
                በiPhone / iPad ላይ ኖትፊኬሽን እና አፕ መጫኛ
              </h3>
              <p className="mt-2.5 text-xs text-slate-700 leading-relaxed">
                1. በSafari ታችኛው አሞሌ ላይ ያለውን <b>Share</b> ምልክት ይጫኑ።<br />
                2. ወደ ታች በማሸብለል <b>Add to Home Screen</b> የሚለውን ይምረጡ።<br />
                3. አፑን ከHome Screen ከከፈቱ በኋላ <b>«ኖትፊኬሽን እና ድምፅ አንቃ»</b> የሚለውን ይጫኑ።
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-blue-900 py-2.5 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                ዝጋ (Close)
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>ከመስመር ውጭ (Offline) — የተቀመጠ መረጃ ጥቅም ላይ ውሏል</span>
    </div>
  );
};
