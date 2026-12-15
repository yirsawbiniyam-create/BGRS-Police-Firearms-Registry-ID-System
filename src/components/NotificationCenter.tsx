import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  CheckCheck,
  Smartphone,
  X,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useSystem } from '../context/SystemContext.tsx';
import { RoleNotification } from '../types/index.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface NavigationProps {
  onNavigateView: (
    view: 'approvals' | 'printQueue' | 'records' | 'viewIdCard' | 'viewCertificate',
    recordId?: string
  ) => void;
}

export const NotificationBellButton: React.FC<NavigationProps> = ({ onNavigateView }) => {
  const {
    user,
    branding,
    roleNotifications,
    readNotificationIds,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    soundEnabled,
    setSoundEnabled,
    pushPermission,
    isPushSubscribed,
    enablePhonePush,
    sendTestAlert,
  } = useSystem();

  const [open, setOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  if (!user) return null;

  const isPhoneAlertsActive = pushPermission === 'granted' && isPushSubscribed;

  const handleEnablePush = async () => {
    setBusy(true);
    try {
      const res = await enablePhonePush();
      setStatusMessage(res.message);
      setTimeout(() => setStatusMessage(null), 5000);
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    try {
      await sendTestAlert();
      setStatusMessage('የሙከራ ድምፅና የስልክ ኖትፊኬሽን ተልኳል!');
      setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenNotif = (notif: RoleNotification) => {
    markNotificationRead(notif.id);
    const view = notif.roleViews?.[user.role] || notif.targetView;
    onNavigateView(view, notif.recordId);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="ኖትፊኬሽኖች እና የድምፅ ማንቂያ (Notifications)"
        className={`relative flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
          unreadNotificationCount > 0
            ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-xs'
            : isPhoneAlertsActive
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/70'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        {unreadNotificationCount > 0 ? (
          <BellRing className="h-4 w-4 text-amber-700 animate-bounce" />
        ) : (
          <Bell className={`h-4 w-4 ${isPhoneAlertsActive ? 'text-emerald-700' : 'text-slate-700'}`} />
        )}
        {unreadNotificationCount > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white tabular-nums">
            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-16 z-50 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-blue-900/20 bg-white p-0.5 shadow-2xs">
                <img
                  src={branding.policeLogo}
                  alt="Police Logo"
                  className="h-full w-full rounded-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5 truncate">
                  <span>የኖትፊኬሽን እና የድምፅ ማዕከል</span>
                </h3>
                <p className="text-[10.5px] text-slate-500 mt-0.5 truncate">
                  {user.role === 'OFFICIAL'
                    ? 'ከአድሚን የሚላኩ የማጽደቂያ መልዕክቶች'
                    : user.role === 'PRINTER'
                    ? 'በሃላፊው ጸድቀው ለፕሪንት የደረሱ ሰነዶች'
                    : 'የሃላፊ ውሳኔ እና የሲስተም ማሳወቂያዎች'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                title={soundEnabled ? 'ድምፅ አጥፋ' : 'ድምፅ አንቃ'}
                className={`rounded-lg border px-2 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  soundEnabled
                    ? 'border-blue-200 bg-blue-50 text-blue-900'
                    : 'border-slate-300 bg-white text-slate-500'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{soundEnabled ? 'ድምፅ ክፍት' : 'ዝም'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Phone Push Status & Controls */}
          <div className="border-b border-slate-200 bg-blue-50/60 px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <Smartphone className={`h-3.5 w-3.5 shrink-0 ${isPhoneAlertsActive ? 'text-emerald-700' : 'text-amber-700'}`} />
                <span className={isPhoneAlertsActive ? 'text-emerald-900' : 'text-amber-950'}>
                  {isPhoneAlertsActive
                    ? '✓ የስልክ ኖትፊኬሽን ነቅቷል (ሲስተሙ ባይከፈትም ይደርሳል)'
                    : 'የስልክ ኖትፊኬሽን (App ባይከፈትም) አልነቃም'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isPhoneAlertsActive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleEnablePush}
                  className="flex items-center gap-1 rounded-lg bg-blue-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-800 cursor-pointer disabled:opacity-60"
                >
                  <BellRing className="h-3 w-3" />
                  <span>በስልክ እና በድምፅ አንቃ</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleTest}
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 cursor-pointer disabled:opacity-60"
              >
                <Volume2 className="h-3 w-3 text-blue-900" />
                <span>ድምፅና ኖትፊኬሽን ሞክር</span>
              </button>
              <PWAInstallButton compact />
            </div>

            {statusMessage && (
              <div className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-950">
                {statusMessage}
              </div>
            )}
          </div>

          {/* List Controls */}
          {roleNotifications.length > 0 && unreadNotificationCount > 0 && (
            <div className="flex justify-end border-b border-slate-100 bg-white px-4 py-1.5">
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="flex items-center gap-1 text-[11px] font-bold text-blue-800 hover:text-blue-950 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>ሁሉንም እንደተነበበ ምልክት አድርግ</span>
              </button>
            </div>
          )}

          {/* Notification Items */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {roleNotifications.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500">
                <Bell className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="font-bold text-slate-700">እስካሁን አዲስ ኖትፊኬሽን የለም</p>
                <p className="text-[11px] mt-0.5">
                  አዲስ ምዝገባ ወይም ማጽደቂያ ሲኖር እዚህ በድምፅና በስልክ ማሳወቂያ ይታያል።
                </p>
              </div>
            ) : (
              roleNotifications.slice(0, 20).map((notif) => {
                const isRead = readNotificationIds.includes(notif.id);
                const title = notif.roleTitles?.[user.role] || notif.titleAm;
                const message = notif.roleMessages?.[user.role] || notif.messageAm;

                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleOpenNotif(notif)}
                    className={`w-full text-left px-4 py-3 transition hover:bg-slate-50 cursor-pointer flex items-start gap-2.5 ${
                      isRead ? 'bg-white' : 'bg-amber-50/50'
                    }`}
                  >
                    <div className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
                      <img
                        src={branding.policeLogo}
                        alt="Police Logo"
                        className="h-full w-full rounded-full object-contain"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white ${
                          notif.soundType === 'approved'
                            ? 'bg-emerald-600 text-white'
                            : notif.soundType === 'rejected'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {notif.soundType === 'approved' ? (
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        ) : notif.soundType === 'rejected' ? (
                          <AlertTriangle className="h-2.5 w-2.5" />
                        ) : (
                          <BellRing className="h-2.5 w-2.5" />
                        )}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {title}
                        </span>
                        {!isRead && (
                          <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-700 mt-0.5 leading-snug line-clamp-2">
                        {message}
                      </p>
                      <span className="text-[10px] text-slate-400 mt-1 block font-mono">
                        {new Date(notif.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PhonePushActivationBanner: React.FC = () => {
  const { user, branding, pushPermission, isPushSubscribed, enablePhonePush, sendTestAlert } = useSystem();
  const [dismissed, setDismissed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!user || dismissed) return null;
  if (pushPermission === 'granted' && isPushSubscribed) return null;
  if (pushPermission === 'unsupported') return null;

  const handleActivate = async () => {
    setLoading(true);
    try {
      const res = await enablePhonePush();
      setFeedback(res.message);
      if (res.ok) {
        setTimeout(() => setDismissed(true), 4500);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="no-print mb-5 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-amber-50 p-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-blue-900/20 bg-white p-0.5 shadow-xs">
            <img
              src={branding.policeLogo}
              alt="Police Logo"
              className="h-full w-full rounded-full object-contain"
            />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue-900 text-white border border-white">
              <BellRing className="h-2.5 w-2.5" />
            </span>
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-slate-900">
              {user.role === 'OFFICIAL'
                ? 'ሲስተሙ ባይከፈትም ከአድሚን ሲላክልዎ በስልክዎ ላይ በድምፅ እና በኖትፊኬሽን ይቀበሉ'
                : user.role === 'PRINTER'
                ? 'ሃላፊው ሲያጸድቅ ሲስተሙ ባይከፈትም በስልክዎ እና በድምፅ ኖትፊኬሽን ይቀበሉ'
                : 'ሃላፊው ሲያጸድቅ ወይም ሲመልስ በስልክዎ ላይ በድምፅ እና በኖትፊኬሽን ይቀበሉ'}
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              ስልክዎ ተቆልፎ ወይም ሲስተሙ ተዘግቶ ቢሆንም ወዲያውኑ መልዕክት እንዲደርስዎ «በስልክና በድምፅ አንቃ» የሚለውን አንዴ ይጫኑ (በiPhone ላይ መጀመሪያ ወደ Home Screen ይጫኑ)።
            </p>
            {feedback && (
              <p className="mt-1.5 text-[11px] font-bold text-blue-900">{feedback}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={handleActivate}
            className="flex items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-blue-800 transition cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Smartphone className="h-4 w-4" />
            <span>{loading ? 'በማንቃት ላይ...' : 'በስልክና በድምፅ አንቃ'}</span>
          </button>

          <PWAInstallButton compact />

          {pushPermission === 'granted' && (
            <button
              type="button"
              onClick={() => void sendTestAlert()}
              className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600" /> ሙከራ
            </button>
          )}

          <button
            type="button"
            onClick={() => setDismissed(true)}
            title="ዝጋ"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const LiveNotificationToast: React.FC<NavigationProps> = ({ onNavigateView }) => {
  const { lastIncomingToast, dismissIncomingToast, markNotificationRead, user, branding } = useSystem();

  useEffect(() => {
    if (!lastIncomingToast) return;
    const timer = setTimeout(() => {
      dismissIncomingToast();
    }, 12000);
    return () => clearTimeout(timer);
  }, [lastIncomingToast?.id]);

  if (!lastIncomingToast || !user) return null;

  const isApproved = lastIncomingToast.soundType === 'approved';
  const isRejected = lastIncomingToast.soundType === 'rejected';

  const handleOpen = () => {
    markNotificationRead(lastIncomingToast.id);
    const view = lastIncomingToast.roleViews?.[user.role] || lastIncomingToast.targetView;
    onNavigateView(view, lastIncomingToast.recordId);
    dismissIncomingToast();
  };

  return (
    <div className="no-print fixed top-16 right-4 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border-2 bg-white p-4 shadow-2xl transition-all duration-300 border-blue-900">
      <div className="flex items-start gap-3">
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-blue-900/20 bg-white p-0.5 shadow-xs">
          <img
            src={branding.policeLogo}
            alt="Police Logo"
            className="h-full w-full rounded-full object-contain"
          />
          <span
            className={`absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-white ${
              isApproved ? 'bg-emerald-700' : isRejected ? 'bg-rose-700' : 'bg-amber-600'
            }`}
          >
            {isApproved ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : isRejected ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <BellRing className="h-3 w-3 animate-pulse" />
            )}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-xs font-black text-slate-900 leading-snug">
              {lastIncomingToast.titleAm}
            </h4>
            <button
              type="button"
              onClick={dismissIncomingToast}
              className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-[11px] font-medium text-slate-700 leading-relaxed">
            {lastIncomingToast.messageAm}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpen}
              className="flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-blue-800 cursor-pointer"
            >
              <span>አሁን ክፈት እና እይ</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={dismissIncomingToast}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              ዝጋ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
