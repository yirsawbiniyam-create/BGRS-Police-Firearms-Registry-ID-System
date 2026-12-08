import React, { useState } from 'react';
import { SystemProvider, useSystem } from './context/SystemContext.tsx';
import { FirearmRegistration, DepotDispatch } from './types/index.ts';
import { LoginForm } from './components/LoginForm.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Dashboard } from './components/Dashboard.tsx';
import { RegistrationForm } from './components/RegistrationForm.tsx';
import { FirearmsList } from './components/FirearmsList.tsx';
import { ApprovalQueue } from './components/ApprovalQueue.tsx';
import { DepotBridgeView } from './components/DepotBridgeView.tsx';
import { SystemSettings } from './components/SystemSettings.tsx';
import { IdCardView } from './components/IdCardView.tsx';
import { CertificateView } from './components/CertificateView.tsx';
import { PublicVerificationView } from './components/PublicVerificationView.tsx';
import { SystemDocumentation } from './components/SystemDocumentation.tsx';
import { ArrowLeft, IdCard, FileText, Printer, CheckCircle } from 'lucide-react';

type AppView = 
  | 'dashboard' 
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
  const [activeRecord, setActiveRecord] = useState<FirearmRegistration | null>(null);
  const [activeDepotDispatch, setActiveDepotDispatch] = useState<DepotDispatch | null>(null);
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

  // Handlers
  const handleSelectRecord = (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => {
    setActiveDepotDispatch(null);
    setActiveRecord(record);
    setCurrentView(targetView === 'idCard' ? 'viewIdCard' : 'viewCertificate');
  };

  const handleEditRecord = (record: FirearmRegistration) => {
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
    setCurrentView(targetView === 'idCard' ? 'viewIdCard' : 'viewCertificate');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-amber-500 selection:text-slate-950">
      {/* Top Navbar */}
      <div className="no-print">
        <Navbar
          currentView={currentView}
          onNavigate={(view) => {
            setCurrentView(view);
            setActiveRecord(null);
            setActiveDepotDispatch(null);
          }}
        />
      </div>

      {/* Main Container */}
      <main className="flex-1 px-4 py-6 md:px-8 max-w-7xl mx-auto w-full">
        {/* VIEW 1: DASHBOARD */}
        {currentView === 'dashboard' && (
          <Dashboard
            onNavigateToRecord={handleSelectRecord}
            onNavigateToNew={() => {
              setActiveDepotDispatch(null);
              setCurrentView('newRegistration');
            }}
            onNavigateToApprovals={() => setCurrentView('approvals')}
            onNavigateToDepot={() => setCurrentView('depotBridge')}
          />
        )}

        {/* VIEW: DEPOT & POLICE DIGITAL ID BRIDGE */}
        {currentView === 'depotBridge' && (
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
        {currentView === 'newRegistration' && (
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
        {currentView === 'editRegistration' && liveActiveRecord && (
          <RegistrationForm
            initialData={liveActiveRecord}
            onSuccess={handleRegistrationSuccess}
            onCancel={() => setCurrentView('records')}
          />
        )}

        {/* VIEW 4: MASTER RECORDS FILES */}
        {currentView === 'records' && (
          <FirearmsList
            onSelectRecord={handleSelectRecord}
            onEditRecord={handleEditRecord}
          />
        )}

        {/* VIEW 5: OFFICIAL APPROVAL QUEUE */}
        {currentView === 'approvals' && (
          <ApprovalQueue
            onViewRecord={handleSelectRecord}
          />
        )}

        {/* VIEW 6: SYSTEM ASSETS & BRANDING SETTINGS */}
        {currentView === 'settings' && (
          <SystemSettings />
        )}

        {/* VIEW: OFFICIAL SYSTEM DOCUMENTATION */}
        {currentView === 'documentation' && (
          <SystemDocumentation
            onBack={() => setCurrentView('dashboard')}
          />
        )}

        {/* VIEW 7: ATM-SIZED ID CARD (FRONT & BACK) */}
        {currentView === 'viewIdCard' && liveActiveRecord && (
          <div className="space-y-6">
            <div className="no-print flex items-center justify-between border-b border-slate-800 pb-4">
              <button
                onClick={() => setCurrentView('records')}
                className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> ወደ ሰነዶች ዝርዝር ተመለስ
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('viewCertificate')}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-amber-400 hover:bg-slate-700 transition cursor-pointer"
                >
                  <FileText className="h-4 w-4" /> የA4 ሰርቲፊኬቱን እይ
                </button>
              </div>
            </div>

            <IdCardView
              registration={liveActiveRecord}
              branding={branding}
              isApprover={user.role === 'OFFICIAL'}
              onEdit={() => setCurrentView('editRegistration')}
              showPrintActions={true}
              onPrinted={() => markDepotRecordPrinted(liveActiveRecord.id, 'idCard')}
            />
          </div>
        )}

        {/* VIEW 8: A4 REGISTRATION CERTIFICATE */}
        {currentView === 'viewCertificate' && liveActiveRecord && (
          <div className="space-y-6">
            <div className="no-print flex items-center justify-between border-b border-slate-800 pb-4">
              <button
                onClick={() => setCurrentView('records')}
                className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 transition cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> ወደ ሰነዶች ዝርዝር ተመለስ
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('viewIdCard')}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-amber-400 hover:bg-slate-700 transition cursor-pointer"
                >
                  <IdCard className="h-4 w-4" /> የኤቲኤም መታወቂያውን እይ
                </button>
              </div>
            </div>

            <CertificateView
              registration={liveActiveRecord}
              branding={branding}
              onBack={() => setCurrentView('records')}
              showActions={true}
              onPrinted={() => markDepotRecordPrinted(liveActiveRecord.id, 'certificate')}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="no-print mt-auto border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-500">
        <p>
          የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን የጦር መሳሪያ ምዝገባ እና ማረጋገጫ ሲስተም
        </p>
        <p className="text-[10px] text-slate-600 mt-0.5">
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
