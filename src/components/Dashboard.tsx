import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { 
  Shield, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Crosshair, 
  Layers, 
  Send, 
  Calendar, 
  BarChart3, 
  Users, 
  FileSpreadsheet, 
  Printer, 
  Search, 
  ArrowUpRight,
  Sparkles,
  Warehouse
} from 'lucide-react';
import { FirearmRegistration } from '../types/index.ts';

interface DashboardProps {
  onNavigateToRecord: (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => void;
  onNavigateToNew: () => void;
  onNavigateToApprovals: () => void;
  onNavigateToDepot?: () => void;
  onNavigateToSecurity?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  onNavigateToRecord,
  onNavigateToNew,
  onNavigateToApprovals,
  onNavigateToDepot,
  onNavigateToSecurity,
}) => {
  const { records, branding, user, sendWarningNotice, renewRegistration, depotDispatches } = useSystem();
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [warningFeedback, setWarningFeedback] = useState<string | null>(null);

  const depotPoliceReady = depotDispatches.filter(
    (d) => d.recipientCategory === 'POLICE' && (d.workflowStatus === 'ACKNOWLEDGED_READY_TO_PRINT' || d.workflowStatus === 'INCOMING')
  ).length;
  const depotNonPoliceNeedsForm = depotDispatches.filter(
    (d) => d.recipientCategory === 'NON_POLICE' && d.workflowStatus === 'NEEDS_FORM_COMPLETION'
  ).length;

  // Today
  const today = new Date();

  // Metrics calculation
  const totalFirearms = records.length;
  const approvedCount = records.filter(r => r.status === 'የጸደቀ').length;
  const pendingCount = records.filter(r => r.status === 'በሂደት ላይ').length;
  const suspendedCount = records.filter(r => r.status === 'የታገደ').length;
  const surrenderedCount = records.filter(r => r.status === 'ገቢ የተደረገ' || r.isSurrendered).length;

  // Total bullets and magazines
  const totalBullets = records.reduce((sum, r) => sum + (Number(r.bulletCount) || 0), 0);
  const totalMagazines = records.reduce((sum, r) => sum + (Number(r.magazineCount) || 0), 0);

  // Expired records (expiryDate < today)
  const expiredRecords = records.filter(r => {
    return new Date(r.expiryDate) < today;
  });

  // Expiring soon (within 30 days)
  const expiringSoonRecords = records.filter(r => {
    const exp = new Date(r.expiryDate);
    const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 30;
  });

  // Group by firearm type
  const typeMap: { [key: string]: { count: number; bullets: number; magazines: number; govt: number; private: number } } = {};
  records.forEach(r => {
    const type = r.firearmType || 'ሌላ';
    if (!typeMap[type]) {
      typeMap[type] = { count: 0, bullets: 0, magazines: 0, govt: 0, private: 0 };
    }
    typeMap[type].count += 1;
    typeMap[type].bullets += Number(r.bulletCount) || 0;
    typeMap[type].magazines += Number(r.magazineCount) || 0;
    if (r.ownership === 'የመንግስት') {
      typeMap[type].govt += 1;
    } else {
      typeMap[type].private += 1;
    }
  });

  // Group by Ownership
  const govtCount = records.filter(r => r.ownership === 'የመንግስት').length;
  const privateCount = records.filter(r => r.ownership === 'የግል').length;

  // Monthly breakdown
  const monthlyData = [
    { month: 'መስከረም / Sep', count: 18, bullets: 420 },
    { month: 'ጥቅምት / Oct', count: 24, bullets: 680 },
    { month: 'ህዳር / Nov', count: 31, bullets: 890 },
    { month: 'ታህሳስ / Dec', count: 27, bullets: 710 },
    { month: 'ጥር / Jan', count: 35, bullets: 1100 },
    { month: 'የካቲት / Feb', count: 42, bullets: 1450 },
    { month: 'መጋቢት / Mar', count: records.length, bullets: totalBullets },
  ];

  const handleSendWarning = (id: string, name: string) => {
    sendWarningNotice(id);
    setWarningFeedback(`የማደሻ ማስጠንቀቂያ ደብዳቤ/መልእክት ለ${name} እና ለመዝጋቢ ፖሊስ ተልኳል!`);
    setTimeout(() => setWarningFeedback(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Top Welcome & Notification Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-blue-900/20 bg-white p-1 shadow-xs">
            <img
              src={branding.policeLogo}
              alt="Police Commission Logo"
              className="h-full w-full rounded-full object-contain"
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900 border border-amber-200">
                {branding.processNameAm}
              </span>
              <span className="text-xs text-slate-600 font-mono">
                {today.toLocaleDateString('am-ET', { dateStyle: 'full' })}
              </span>
            </div>
            <h1 className="mt-1.5 text-2xl font-black text-slate-900 font-serif tracking-tight">
              የጦር መሳሪያ ምዝገባና ማረጋገጫ ዳሽቦርድ
            </h1>
            <p className="text-xs text-slate-700 mt-0.5">
              እንኳን ደህና መጡ <b className="text-slate-900">{user?.fullName}</b> ({user?.role === 'OFFICIAL' ? 'የስራ ሂደት ሃላፊ' : 'መዝጋቢ አድሚን'})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onNavigateToDepot && (
            <button
              onClick={onNavigateToDepot}
              className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-900 hover:bg-blue-100 transition cursor-pointer whitespace-nowrap shadow-2xs"
            >
              <Warehouse className="h-4 w-4 text-blue-800" />
              <span>ግምጃ ቤት መቀበያ</span>
              {(depotPoliceReady > 0 || depotNonPoliceNeedsForm > 0) && (
                <span className="rounded-full bg-blue-900 px-2 py-0.5 text-[10px] font-black text-white tabular-nums">
                  {depotPoliceReady + depotNonPoliceNeedsForm}
                </span>
              )}
            </button>
          )}

          {user?.role === 'OFFICIAL' ? (
            <button
              onClick={onNavigateToApprovals}
              className="flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-emerald-600 transition cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span className="tabular-nums">የማጽደቂያ መድረክ ({pendingCount} ሰነዶች ይጠብቃሉ)</span>
            </button>
          ) : (
            <>
              {pendingCount > 0 && (
                <button
                  onClick={onNavigateToApprovals}
                  className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 transition cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <Clock className="h-4 w-4 text-amber-700" />
                  <span className="tabular-nums">{pendingCount} ወደ ሃላፊው የተላኩ ሰነዶች</span>
                </button>
              )}

              {user?.role === 'ADMIN' && onNavigateToSecurity && (
                <button
                  onClick={onNavigateToSecurity}
                  className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition cursor-pointer whitespace-nowrap shadow-2xs"
                >
                  <Printer className="h-4 w-4 text-indigo-700" />
                  <span>የፕሪንት መለያ ክፈት</span>
                </button>
              )}

              <button
                onClick={onNavigateToNew}
                className="flex items-center gap-2 rounded-xl bg-blue-900 px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-blue-800 transition cursor-pointer whitespace-nowrap"
              >
                <Crosshair className="h-4 w-4 text-amber-300" />
                <span>+ አዲስ መሳሪያ መዝግብ</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Depot Integration Quick Alert Banner */}
      {onNavigateToDepot && (depotPoliceReady > 0 || depotNonPoliceNeedsForm > 0) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 p-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-900 border border-blue-200">
              <Warehouse className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xs font-black text-blue-950">
                ከግምጃ ቤት ሲስተም የደረሱ የመሳሪያ ሪፖርቶች አሉ
              </h3>
              <p className="text-[11px] text-slate-700 mt-0.5">
                {depotPoliceReady > 0 && (
                  <span className="mr-3 text-emerald-800 font-bold tabular-nums">
                    • {depotPoliceReady} የፖሊስ ሪፖርት (ቀጥታ ለፕሪንት ዝግጁ)
                  </span>
                )}
                {depotNonPoliceNeedsForm > 0 && (
                  <span className="text-amber-900 font-bold tabular-nums">
                    • {depotNonPoliceNeedsForm} ፖሊስ ያልሆኑ (ፎርምና ፎቶ መሙላት የሚፈልጉ)
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onNavigateToDepot}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 transition shrink-0 cursor-pointer whitespace-nowrap shadow-2xs"
          >
            <span>ግምጃ ቤት መቀበያ ክፈት</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Warning Feedback Banner */}
      {warningFeedback && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-2xs">
          <span>{warningFeedback}</span>
          <button onClick={() => setWarningFeedback(null)} className="text-emerald-700 hover:text-emerald-950 cursor-pointer px-1.5">✕</button>
        </div>
      )}

      {/* ============================================================== */}
      {/* 1. AGGREGATE SUMMARY STATS CARDS                               */}
      {/* ============================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Firearms */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-600 mb-2">
            <span className="text-xs font-bold">ጠቅላላ የተመዘገቡ መሳሪያዎች</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 border border-amber-200">
              <Shield className="h-4 w-4 text-amber-700" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 font-mono tabular-nums">{totalFirearms}</div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600 border-t border-slate-100 pt-2 gap-1 tabular-nums">
            <span>የጸደቁ፡ <b className="text-emerald-700">{approvedCount}</b></span>
            <span>ገቢ፡ <b className="text-rose-700">{surrenderedCount}</b></span>
            <span>በሂደት፡ <b className="text-amber-700">{pendingCount}</b></span>
          </div>
        </div>

        {/* Total Bullets */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-600 mb-2">
            <span className="text-xs font-bold">የጥይት ጠቅላላ ድምር</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200">
              <Crosshair className="h-4 w-4 text-emerald-700" />
            </div>
          </div>
          <div className="text-3xl font-black text-emerald-800 font-mono tabular-nums">{totalBullets.toLocaleString()}</div>
          <div className="mt-2.5 text-[11px] text-slate-600 border-t border-slate-100 pt-2 tabular-nums">
            ጠቅላላ የካርታ ብዛት፡ <b className="text-slate-900">{totalMagazines} ካርታዎች</b>
          </div>
        </div>

        {/* Ownership Split */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-600 mb-2">
            <span className="text-xs font-bold">የመሳሪያ ንብረትነት</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 border border-blue-200">
              <Users className="h-4 w-4 text-blue-900" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <div className="text-2xl font-black text-blue-900 font-mono">{govtCount}</div>
            <span className="text-xs font-semibold text-slate-700">የመንግስት</span>
            <span className="text-slate-300">|</span>
            <div className="text-2xl font-black text-amber-700 font-mono">{privateCount}</div>
            <span className="text-xs font-semibold text-slate-700">የግል</span>
          </div>
          <div className="mt-2.5 text-[11px] text-slate-600 border-t border-slate-100 pt-2 tabular-nums">
            የመንግስት ድርሻ፡ <b className="text-slate-900">{totalFirearms > 0 ? Math.round((govtCount / totalFirearms) * 100) : 0}%</b>
          </div>
        </div>

        {/* Overdue / Expired Licenses */}
        <div className={`rounded-2xl border p-5 shadow-xs relative overflow-hidden ${
          expiredRecords.length > 0 
            ? 'border-rose-300 bg-rose-50/70 text-rose-950' 
            : 'border-slate-200 bg-white text-slate-700'
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold">ቀነ-ገደብ ያለፈባቸው (የታገዱ)</span>
            <div className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
              expiredRecords.length > 0 ? 'bg-rose-100 border-rose-200 text-rose-700' : 'bg-slate-100 border-slate-200 text-slate-500'
            }`}>
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className={`text-3xl font-black font-mono tabular-nums ${expiredRecords.length > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {expiredRecords.length}
          </div>
          <div className={`mt-2.5 text-[11px] border-t pt-2 tabular-nums ${
            expiredRecords.length > 0 ? 'border-rose-200 text-rose-900' : 'border-slate-100 text-slate-600'
          }`}>
            በ1 ወር ውስጥ የሚታደሱ፡ <b className="text-amber-800">{expiringSoonRecords.length}</b>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. OVERDUE RENEWAL TRACKER & WARNING DISPATCH TABLE            */}
      {/* ============================================================== */}
      {expiredRecords.length > 0 && (
        <div className="rounded-2xl border border-rose-300 bg-white p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-rose-200 pb-3.5 gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 border border-rose-200">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-rose-900 font-serif">
                  ቀነ-ገደብ ያለፈባቸው የጦር መሳሪያዎች (ማስጠንቀቂያ የሚያስፈልጋቸው)
                </h3>
                <p className="text-xs text-slate-600">
                  መሳሪያዉ ከተፈቀደለት 1 አመት ስላለፈው ታግዷል፤ ባለመሳሪያው ቀርቦ እንዲያድስ ማስጠንቀቂያ ይላኩ
                </p>
              </div>
            </div>
            <span className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-black text-rose-800 border border-rose-200 tabular-nums self-start sm:self-auto">
              {expiredRecords.length} የታገዱ መሳሪያዎች
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                  <th className="py-2.5 px-3">የመታወቂያ ቁጥር</th>
                  <th className="py-2.5 px-3">የባለመሳሪያው ስም</th>
                  <th className="py-2.5 px-3">የመሳሪያው አይነት</th>
                  <th className="py-2.5 px-3">ንምራ ቁጥር</th>
                  <th className="py-2.5 px-3">ያበቃበት ቀን</th>
                  <th className="py-2.5 px-3 text-right">እርምጃ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {expiredRecords.map(r => (
                  <tr key={r.id} className="hover:bg-rose-50/50">
                    <td className="py-3 px-3 font-mono font-bold text-blue-900 tabular-nums">{r.idCardNumber}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">{r.fullName}</td>
                    <td className="py-3 px-3 text-slate-700">{r.firearmType}</td>
                    <td className="py-3 px-3 font-mono text-slate-700">{r.serialNumber}</td>
                    <td className="py-3 px-3 font-semibold text-rose-700 tabular-nums">{r.expiryDate} (ያለፈበት)</td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleSendWarning(r.id, r.fullName)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                            r.warningNoticeSent
                              ? 'bg-slate-100 text-slate-600 border border-slate-300'
                              : 'bg-rose-700 text-white hover:bg-rose-600 shadow-2xs'
                          }`}
                        >
                          <Send className="h-3 w-3" />
                          {r.warningNoticeSent ? 'ማስጠንቀቂያ ተልኳል' : 'ማስጠንቀቂያ ላክ'}
                        </button>
                        <button
                          onClick={() => renewRegistration(r.id)}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 transition shadow-2xs whitespace-nowrap cursor-pointer"
                        >
                          ፈቃድ አድስ
                        </button>
                        <button
                          onClick={() => onNavigateToRecord(r, 'idCard')}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          እይ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. FIREARMS BREAKDOWN BY TYPE WITH VISUAL BAR CHARTS            */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Firearm Types & Ammo Bar Stats */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 mb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 font-serif">
                የተመዘገቡ የጦር መሳሪያዎች በዓይነትና ጥይት ብዛት (Firearm Types Breakdown)
              </h3>
              <p className="text-xs text-slate-600">
                ተመሳሳይ መሳሪያዎች ተለይተው በጠቅላላ ድምር ቀርበዋል
              </p>
            </div>
            <BarChart3 className="h-5 w-5 text-blue-900" />
          </div>

          <div className="space-y-3.5">
            {Object.entries(typeMap).map(([type, stats]) => {
              const percentage = totalFirearms > 0 ? Math.round((stats.count / totalFirearms) * 100) : 0;
              return (
                <div key={type} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{type}</span>
                      <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10.5px] font-bold text-blue-900 tabular-nums">
                        {stats.count} መሳሪያዎች
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] tabular-nums">
                      <span className="text-emerald-800 font-bold">{stats.bullets} ጥይቶች</span>
                      <span className="text-slate-600 font-medium">{stats.magazines} ካርታዎች</span>
                      <span className="font-black text-blue-900">{percentage}%</span>
                    </div>
                  </div>

                  {/* Visual Bar representation */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-900 to-blue-600 transition-all duration-500"
                      style={{ width: `${Math.max(percentage, 5)}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                    <span>የመንግስት፡ <b className="text-slate-800">{stats.govt}</b> | የግል፡ <b className="text-slate-800">{stats.private}</b></span>
                    <span className="text-slate-500 font-mono">ንብረትነት</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 1 Col: Monthly Report & Summary Generator */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 mb-4">
              <h3 className="text-base font-black text-slate-900 font-serif">
                የወርሃዊ ሪፖርት ማጠቃለያ (Monthly Report)
              </h3>
              <Calendar className="h-5 w-5 text-blue-900" />
            </div>

            <div className="space-y-2.5">
              {monthlyData.slice(-4).map((m, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs border border-slate-200">
                  <span className="font-bold text-slate-800">{m.month}</span>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="font-bold text-slate-900 font-mono">{m.count} መሳሪያዎች</span>
                    <span className="text-emerald-800 font-bold font-mono text-[11px]">{m.bullets} ጥይት</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950">
              <p className="font-extrabold">ኦፊሴላዊ የፖሊስ ኮሚሽን ሪፖርት</p>
              <p className="text-[11px] text-slate-700 mt-1 leading-relaxed">
                ሪፖርቱ በወር የተመዘገቡ የጦር መሳሪያዎች፣ ጥይቶች፣ የጸደቁና የታገዱ ፈቃዶች ሙሉ ዝርዝር ያካትታል፡፡
              </p>
            </div>
            <button
              onClick={() => window.print()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
            >
              <Printer className="h-4 w-4 text-blue-900" />
              የወሩን ሪፖርት ፕሪንት አድርግ (Print Monthly Report)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
