import React from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { 
  Shield, 
  Crosshair, 
  FileText, 
  CheckCircle, 
  Settings, 
  LogOut, 
  User, 
  Clock, 
  BarChart2, 
  Menu, 
  X,
  Sparkles,
  BookOpen,
  Warehouse,
  Printer
} from 'lucide-react';
import { NotificationBellButton } from './NotificationCenter.tsx';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: 'dashboard' | 'printQueue' | 'newRegistration' | 'records' | 'approvals' | 'depotBridge' | 'settings' | 'documentation') => void;
  onNotificationNavigate?: (
    view: 'approvals' | 'printQueue' | 'records' | 'viewIdCard' | 'viewCertificate',
    recordId?: string
  ) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentView, onNavigate, onNotificationNavigate }) => {
  const { user, logout, branding, records, depotDispatches } = useSystem();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const pendingCount = records.filter(r => r.status === 'በሂደት ላይ').length;
  const depotActionCount = depotDispatches.filter(
    (d) => d.workflowStatus === 'INCOMING' || d.workflowStatus === 'NEEDS_FORM_COMPLETION'
  ).length;
  const isOfficial = user?.role === 'OFFICIAL';
  const isPrinter = user?.role === 'PRINTER';

  const now = new Date();
  const readyToPrintCount = records.filter(
    (r) =>
      r.status === 'የጸደቀ' &&
      !r.isSurrendered &&
      new Date(r.expiryDate) >= now &&
      (!r.idCardPrintedAt || !r.certificatePrintedAt)
  ).length;

  // Print-Only Operator strictly sees ONLY the Ready-for-Print Queue!
  // The Official (ሀላፊ / አጽዳቂ) does NOT register new weapons; only inspects and approves completed files!
  const navItems = isPrinter
    ? [
        { id: 'printQueue', label: 'ለፕሪንት የተዘጋጁ ዝርዝር (Print Queue)', icon: Printer, badge: readyToPrintCount },
      ]
    : isOfficial
    ? [
        { id: 'dashboard', label: 'ዳሽቦርድ', icon: BarChart2 },
        { id: 'depotBridge', label: 'ግምጃ ቤት መቀበያ', icon: Warehouse, badge: depotActionCount },
        { id: 'approvals', label: 'የማጽደቂያ መድረክ (መቆጣጠሪያ)', icon: CheckCircle, badge: pendingCount },
        { id: 'records', label: 'የተመዘገቡ ማህደሮች', icon: FileText },
        { id: 'settings', label: 'አርማዎችና ቅንብር', icon: Settings },
        { id: 'documentation', label: 'የሲስተም ሰነድ', icon: BookOpen },
      ]
    : [
        { id: 'dashboard', label: 'ዳሽቦርድ', icon: BarChart2 },
        { id: 'depotBridge', label: 'ግምጃ ቤት መቀበያ', icon: Warehouse, badge: depotActionCount },
        { id: 'newRegistration', label: '+ አዲስ ምዝገባ', icon: Crosshair },
        { id: 'records', label: 'የተመዘገቡ ማህደሮች', icon: FileText },
        { id: 'approvals', label: 'የማጽደቂያ ሁኔታ', icon: CheckCircle, badge: pendingCount },
        { id: 'settings', label: 'አርማዎችና ቅንብር', icon: Settings },
        { id: 'documentation', label: 'የሲስተም ሰነድ', icon: BookOpen },
      ];

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-2xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand & Emblem Logo */}
        <div 
          onClick={() => onNavigate(isPrinter ? 'printQueue' : 'dashboard')}
          className="flex items-center gap-3 cursor-pointer group shrink-0"
        >
          <div className="h-11 w-11 overflow-hidden rounded-full border border-blue-900/20 bg-white transition group-hover:scale-105 shadow-xs">
            <img
              src={branding.policeLogo}
              alt="Police Crest"
              className="h-full w-full rounded-full object-contain"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-black text-blue-950 font-serif tracking-wide leading-tight group-hover:text-blue-800">
              {branding.commissionNameAm}
            </span>
            <span className="text-[10.5px] font-semibold text-slate-600 leading-tight">
              የጦር መሳሪያ ምዝገባ እና ማረጋገጫ ሲስተም
            </span>
          </div>
        </div>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id as any)}
                className={`relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  isActive
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums leading-none ${
                    isActive
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Role Badge, Notification Bell & Logout */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <NotificationBellButton
            onNavigateView={(targetView, recordId) => {
              if (onNotificationNavigate) {
                onNotificationNavigate(targetView, recordId);
              } else if (
                targetView === 'approvals' ||
                targetView === 'printQueue' ||
                targetView === 'records'
              ) {
                onNavigate(targetView);
              }
            }}
          />

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-1.5 px-3">
            <div className={`h-2 w-2 rounded-full ${isPrinter ? 'bg-indigo-600' : isOfficial ? 'bg-emerald-600' : 'bg-blue-700'}`}></div>
            <div className="flex flex-col text-right">
              <span className="text-[11px] font-extrabold text-slate-900 leading-tight">
                {user?.fullName}
              </span>
              <span className="text-[10px] font-mono font-semibold text-blue-900 leading-tight">
                {isPrinter
                  ? `የፕሪንት ኦፕሬተር (${user?.username})`
                  : isOfficial
                  ? `የስራ ሂደት ሃላፊ (${user?.username})`
                  : `መዝጋቢ አድሚን (${user?.username})`}
              </span>
            </div>
          </div>

          <button
            onClick={logout}
            title="ውጣ (Logout)"
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {/* Mobile Notification Bell & Menu Toggle */}
        <div className="flex items-center gap-2 lg:hidden">
          <NotificationBellButton
            onNavigateView={(targetView, recordId) => {
              if (onNotificationNavigate) {
                onNotificationNavigate(targetView, recordId);
              } else if (
                targetView === 'approvals' ||
                targetView === 'printQueue' ||
                targetView === 'records'
              ) {
                onNavigate(targetView);
              }
            }}
          />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white p-4 lg:hidden space-y-1.5 shadow-lg">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id as any);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold transition cursor-pointer ${
                  isActive ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    isActive ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <div className="border-t border-slate-200 pt-3 mt-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">{user?.fullName}</span>
            <button
              onClick={logout}
              className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> ውጣ
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
