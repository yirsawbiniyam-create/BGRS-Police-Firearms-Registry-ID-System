import React, { useState, useEffect } from 'react';
import { SystemProvider, useSystem } from './context/SystemContext.tsx';
import { FirearmRegistration, DepotDispatch } from './types/index.ts';
import { LoginForm } from './components/LoginForm.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Dashboard } from './components/Dashboard.tsx';
import { PrintQueueView } from './components/PrintQueueView.tsx';
import { RegistrationForm } from './components/RegistrationForm.tsx';
import { FirearmsList } from './components/FirearmsList.tsx';
import { ApprovalQueue } from './components/ApprovalQueue.tsx';
import { DepotBridgeView } from './components/DepotBridgeView.tsx';
import { SystemSettings } from './components/SystemSettings.tsx';
import { IdCardView } from './components/IdCardView.tsx';
import { CertificateView } from './components/CertificateView.tsx';
import { PublicVerificationView } from './components/PublicVerificationView.tsx';
import { SystemDocumentation } from './components/SystemDocumentation.tsx';
import { LiveNotificationToast, PhonePushActivationBanner } from './components/NotificationCenter.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { ArrowLeft, IdCard, FileText, Printer, CheckCircle } from 'lucide-react';

type AppView = 
  | 'dashboard' 
  | 'printQueue'
  | 'newRegistration' 
  | 'records' 
  | 'approvals' 
  | 'depotBridge'
  | 'settings' 
  | 'documentation'
  | 'viewIdCard' 
  | 'viewCertificate' 
  | 'editRegistration';

const MainApp: React.FC = () => {
  const { user, records, branding, markDepotRecordPrinted } = useSystem();
  const [currentView, setCurrentView] = useState<AppView>('dashboard');
  const [settingsInitialTab, setSettingsInitialTab] = useState<'branding' | 'security'>('branding');
  const [activeRecord, setActiveRecord] = useState<FirearmRegistration | null>(null);
  const [activeDepotDispatch, setActiveDepotDispatch] = useState<DepotDispatch | null>(null);
  const [registrationConfirmation, setRegistrationConfirmation] = useState<string | null>(null);

  const navigateFromNotification = (
    targetView: 'approvals' | 'printQueue' | 'records' | 'viewIdCard' | 'viewCertificate',
    recordId?: string
  ) => {
    if (!user) return;
    setRegistrationConfirmation(null);
    setActiveDepotDispatch(null);

    if (user.role === 'PRINTER') {
      if ((targetView === 'viewIdCard' || targetView === 'viewCertificate') && recordId) {
        const rec = records.find((r) => r.id === recordId) || null;
        if (rec && rec.status === 'የጸደቀ' && !rec.isSurrendered && new Date(rec.expiryDate) >= new Date()) {
          setActiveRecord(rec);
          setCurrentView(targetView);
          return;
        }
      }
      setActiveRecord(null);
      setCurrentView('printQueue');
      return;
    }

    if ((targetView === 'viewIdCard' || targetView === 'viewCertificate') && recordId) {
      const rec = records.find((r) => r.id === recordId) || null;
      if (rec) {
        setActiveRecord(rec);
        setCurrentView(targetView);
        return;
      }
    }

    if (targetView === 'approvals' || targetView === 'records' || targetView === 'printQueue') {
      setActiveRecord(null);
      setCurrentView(targetView);
    }
  };

  useEffect(() => {
    if (!user) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const urlView = params.get('view');
      const urlRecordId = params.get('recordId') || undefined;
      if (
        urlView === 'approvals' ||
        urlView === 'printQueue' ||
        urlView === 'records' ||
        urlView === 'viewIdCard' ||
        urlView === 'viewCertificate'
      ) {
        navigateFromNotification(urlView, urlRecordId);
        params.delete('view');
        params.delete('recordId');
        const cleaned = params.toString();
        window.history.replaceState({}, '', window.location.pathname + (cleaned ? `?${cleaned}` : ''));
        return;
      }
    } catch {}

    if (user.role === 'PRINTER') {
      setCurrentView('printQueue');
      setActiveRecord(null);
      setActiveDepotDispatch(null);
    } else if (currentView === 'printQueue') {
      setCurrentView('dashboard');
    }
  }, [user?.username, user?.role]);

  // Handle Service Worker notification clicks while app is already open or minimized
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwClick = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_CLICK' && event.data?.payload) {
        const { targetView, recordId } = event.data.payload;
        if (
          targetView === 'approvals' ||
          targetView === 'printQueue' ||
          targetView === 'records' ||
          targetView === 'viewIdCard' ||
          targetView === 'viewCertificate'
        ) {
          navigateFromNotification(targetView, recordId);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwClick);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwClick);
  }, [user?.username, user?.role, records]);
  const [verifyIdParam] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('verify');
    } catch {
      return null;
    }
  });

  // When QR code is scanned: Isolated public verification view.
  // Strictly verifies authenticity and validity only; prevents entry into the main dashboard/system.
  if (verifyIdParam) {
    const cleanParam = decodeURIComponent(verifyIdParam).trim().toLowerCase();
    const normalizedParam = cleanParam.replace(/ቤጌፖ/g, 'ቤጉፖ');
    const targetRecord = records.find((r) => {
      const recId = (r.idCardNumber || '').toLowerCase();
      return recId === cleanParam || recId === normalizedParam || recId.replace(/ቤጌፖ/g, 'ቤጉፖ') === normalizedParam;
    }) || null;

    return (
      <PublicVerificationView
        registration={targetRecord}
        idNumber={verifyIdParam}
        branding={branding}
      />
    );
  }

  // If not authenticated, render Login Screen
  if (!user) {
    return <LoginForm />;
  }

  const liveActiveRecord = activeRecord
    ? records.find((r) => r.id === activeRecord.id) || activeRecord
    : null;

  const isPrinter = user.role === 'PRINTER';

  const isRecordPrintable = (rec: FirearmRegistration | null): boolean => {
    if (!rec) return false;
    return (
      rec.status === 'የጸደቀ' &&
      !rec.isSurrendered &&
      new Date(rec.expiryDate) >= new Date()
    );
  };

  // Hard RBAC isolation: PRINTER users may ONLY access printQueue, or viewIdCard / viewCertificate of an eligible approved record
  const effectiveView: AppView = isPrinter
    ? (currentView === 'viewIdCard' || currentView === 'viewCertificate') && isRecordPrintable(liveActiveRecord)
      ? currentView
      : 'printQueue'
    : currentView;

  // Handlers
  const handleSelectRecord = (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => {
    if (isPrinter && !isRecordPrintable(record)) {
      return;
    }
    setActiveDepotDispatch(null);
    setActiveRecord(record);
    setCurrentView(targetView === 'idCard' ? 'viewIdCard' : 'viewCertificate');
  };

  const handleEditRecord = (record: FirearmRegistration) => {
    if (isPrinter) return;
    setActiveDepotDispatch(null);
    setActiveRecord(record);
    setCurrentView('editRegistration');
  };

  const handleRegistrationSuccess = (
    savedRecord: FirearmRegistration, 
    targetView: 'idCard' | 'certificate'
  ) => {
    setActiveDepotDispatch(null);
    setActiveRecord(savedRecord);
    if (savedRecord.status === 'በሂደት ላይ') {
      setRegistrationConfirmation(
        `የ${savedRecord.fullName} ምዝገባ (${savedRecord.idCardNumber}) በተሳካ ሁኔታ ተመዝግቦ ወደ ስራ ሂደት ሃላፊው (${savedRecord.approverName || 'ሃላፊ'}) ማጽደቂያ ተልኳል!`
      );
    } else if (savedRecord.status === 'የጸደቀ') {
      setRegistrationConfirmation(
        `የ${savedRecord.fullName} መዝገብ (${savedRecord.idCardNumber}) በተሳካ ሁኔታ ተዘምኗል — ድጋሚ ማጽደቅ ሳያስፈልግ በቀጥታ የጸደቀ ሆኖ ቀጥሏል!`
      );
    } else {
      setRegistrationConfirmation(
        `የ${savedRecord.fullName} መዝገብ (${savedRecord.idCardNumber}) በተሳካ ሁኔታ ተዘምኗል!`
      );
    }
    setCurrentView(targetView === 'idCard' ? 'viewIdCard' : 'viewCertificate');
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col selection:bg-blue-900 selection:text-white">
      {/* Top Navbar */}
      <div className="no-print">
        <Navbar
          currentView={effectiveView}
          onNavigate={(view) => {
            if (isPrinter && view !== 'printQueue') {
              setCurrentView('printQueue');
              setActiveRecord(null);
              setActiveDepotDispatch(null);
              return;
            }
            if (view === 'settings') {
              setSettingsInitialTab('branding');
            }
            setRegistrationConfirmation(null);
            setCurrentView(view);
            setActiveRecord(null);
            setActiveDepotDispatch(null);
          }}
          onNotificationNavigate={navigateFromNotification}
        />
      </div>

      {/* Live Real-Time Toast & Offline Indicator */}
      <LiveNotificationToast onNavigateView={navigateFromNotification} />
      <OfflineIndicator />

      {/* Main Container */}
      <main className="flex-1 px-4 py-6 md:px-8 max-w-7xl mx-auto w-full">
        <PhonePushActivationBanner />
        {registrationConfirmation && (effectiveView === 'viewIdCard' || effectiveView === 'viewCertificate') && (
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-950 shadow-sm">
            <div className="flex items-center gap-2.5">
              <CheckCircle className="h-5 w-5 text-emerald-700 shrink-0" />
              <span>{registrationConfirmation}</span>
            </div>
            <div className="flex items-center gap-2">
              {!isPrinter && (
                <>
                  {liveActiveRecord?.status === 'በሂደት ላይ' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegistrationConfirmation(null);
                        setCurrentView('approvals');
                      }}
                      className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                    >
                      የማጽደቂያ ሁኔታ እይ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRegistrationConfirmation(null);
                      setActiveRecord(null);
                      setCurrentView('newRegistration');
                    }}
                    className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    + ሌላ አዲስ መዝግብ
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setRegistrationConfirmation(null)}
                className="px-1.5 text-emerald-800 hover:text-emerald-950 cursor-pointer font-black"
              >
                ✕
              </button>
            </div>
          </div>
        )}
        {/* VIEW: PRINT-ONLY OPERATOR QUEUE */}
        {effectiveView === 'printQueue' && (
          <PrintQueueView onSelectRecord={handleSelectRecord} />
        )}

        {/* VIEW 1: DASHBOARD */}
        {!isPrinter && effectiveView === 'dashboard' && (
          <Dashboard
            onNavigateToRecord={handleSelectRecord}
            onNavigateToNew={() => {
              setActiveDepotDispatch(null);
              setCurrentView('newRegistration');
            }}
            onNavigateToApprovals={() => setCurrentView('approvals')}
            onNavigateToDepot={() => setCurrentView('depotBridge')}
            onNavigateToSecurity={() => {
              setSettingsInitialTab('security');
              setCurrentView('settings');
            }}
          />
        )}

        {/* VIEW: DEPOT & POLICE DIGITAL ID BRIDGE */}
        {!isPrinter && effectiveView === 'depotBridge' && (
          <DepotBridgeView
            onOpenRecord={handleSelectRecord}
            onCompleteNonPoliceForm={(dispatch) => {
              setActiveDepotDispatch(dispatch);
              setActiveRecord(null);
              setCurrentView('newRegistration');
            }}
            onNavigateApprovals={() => setCurrentView('approvals')}
          />
        )}

        {/* VIEW 2: NEW REGISTRATION (ALSO USED FOR NON-POLICE DEPOT FORM COMPLETION) */}
        {!isPrinter && effectiveView === 'newRegistration' && (
          <RegistrationForm
            depotDispatch={activeDepotDispatch}
            onSuccess={handleRegistrationSuccess}
            onCancel={() => {
              const cameFromDepot = Boolean(activeDepotDispatch);
              setActiveDepotDispatch(null);
              setCurrentView(cameFromDepot ? 'depotBridge' : 'dashboard');
            }}
          />
        )}

        {/* VIEW 3: EDIT EXISTING RECORD */}
        {!isPrinter && effectiveView === 'editRegistration' && liveActiveRecord && (
          <RegistrationForm
            initialData={liveActiveRecord}
            onSuccess={handleRegistrationSuccess}
            onCancel={() => setCurrentView('records')}
          />
        )}

        {/* VIEW 4: MASTER RECORDS FILES */}
        {!isPrinter && effectiveView === 'records' && (
          <FirearmsList
            onSelectRecord={handleSelectRecord}
            onEditRecord={handleEditRecord}
          />
        )}

        {/* VIEW 5: OFFICIAL APPROVAL QUEUE */}
        {!isPrinter && effectiveView === 'approvals' && (
          <ApprovalQueue
            onViewRecord={handleSelectRecord}
          />
        )}

        {/* VIEW 6: SYSTEM ASSETS & BRANDING SETTINGS */}
        {!isPrinter && effectiveView === 'settings' && (
          <SystemSettings initialTab={settingsInitialTab} />
        )}

        {/* VIEW: OFFICIAL SYSTEM DOCUMENTATION */}
        {!isPrinter && effectiveView === 'documentation' && (
          <SystemDocumentation
            onBack={() => setCurrentView('dashboard')}
          />
        )}

        {/* VIEW 7: ATM-SIZED ID CARD (FRONT & BACK) */}
        {effectiveView === 'viewIdCard' && liveActiveRecord && (
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <button
                onClick={() => setCurrentView(isPrinter ? 'printQueue' : 'records')}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4 text-slate-600" />
                {isPrinter ? 'ወደ ፕሪንት ዝርዝር ተመለስ' : 'ወደ ሰነዶች ዝርዝር ተመለስ'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('viewCertificate')}
                  className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 transition cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <FileText className="h-4 w-4 text-blue-800" /> የA4 ሰርቲፊኬቱን እይ
                </button>
              </div>
            </div>

            <IdCardView
              registration={liveActiveRecord}
              branding={branding}
              isApprover={user.role === 'OFFICIAL'}
              onEdit={isPrinter ? undefined : () => setCurrentView('editRegistration')}
              showPrintActions={true}
              readOnlyPrintMode={isPrinter}
              onPrinted={() => markDepotRecordPrinted(liveActiveRecord.id, 'idCard')}
            />
          </div>
        )}

        {/* VIEW 8: A4 REGISTRATION CERTIFICATE */}
        {effectiveView === 'viewCertificate' && liveActiveRecord && (
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <button
                onClick={() => setCurrentView(isPrinter ? 'printQueue' : 'records')}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4 text-slate-600" />
                {isPrinter ? 'ወደ ፕሪንት ዝርዝር ተመለስ' : 'ወደ ሰነዶች ዝርዝር ተመለስ'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('viewIdCard')}
                  className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 transition cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <IdCard className="h-4 w-4 text-blue-800" /> የኤቲኤም መታወቂያውን እይ
                </button>
              </div>
            </div>

            <CertificateView
              registration={liveActiveRecord}
              branding={branding}
              onBack={() => setCurrentView(isPrinter ? 'printQueue' : 'records')}
              onEdit={isPrinter ? undefined : () => setCurrentView('editRegistration')}
              showActions={true}
              readOnlyPrintMode={isPrinter}
              onPrinted={() => markDepotRecordPrinted(liveActiveRecord.id, 'certificate')}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="no-print mt-auto border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-700">
        <p className="font-semibold">
          የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን የጦር መሳሪያ ምዝገባ እና ማረጋገጫ ሲስተም
        </p>
        <p className="text-[11px] text-slate-500 mt-0.5">
          የተዘጋጀዉ በቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን ቴክኖሎጂ ማስፋፊያና መረጃ ማዕከል (D.I BY)
        </p>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <SystemProvider>
      <MainApp />
    </SystemProvider>
  );
}
