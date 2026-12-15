import React, { useState, useEffect } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { FirearmRegistration } from '../types/index.ts';
import {
  Printer,
  Search,
  IdCard,
  FileText,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Warehouse,
} from 'lucide-react';

interface PrintQueueViewProps {
  onSelectRecord: (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => void;
}

export const PrintQueueView: React.FC<PrintQueueViewProps> = ({ onSelectRecord }) => {
  const { records, user, branding, refreshFromFirestore } = useSystem();
  const [activeTab, setActiveTab] = useState<'pending' | 'printed'>('pending');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    refreshFromFirestore();
  }, []);

  const now = new Date();

  // Strictly ONLY approved, active (non-surrendered, non-expired) files ready for printing
  const readyForPrintRecords = records.filter((r) => {
    const isApproved = r.status === 'የጸደቀ';
    const isNotSurrendered = !r.isSurrendered;
    const isNotExpired = new Date(r.expiryDate) >= now;
    return isApproved && isNotSurrendered && isNotExpired;
  });

  const pendingPrintRecords = readyForPrintRecords.filter(
    (r) => !r.idCardPrintedAt || !r.certificatePrintedAt
  );
  const completedPrintRecords = readyForPrintRecords.filter(
    (r) => Boolean(r.idCardPrintedAt && r.certificatePrintedAt)
  );

  const tabRecords = activeTab === 'pending' ? pendingPrintRecords : completedPrintRecords;

  const filteredRecords = tabRecords.filter((r) => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    return (
      r.fullName.toLowerCase().includes(term) ||
      r.idCardNumber.toLowerCase().includes(term) ||
      r.certNumber.toLowerCase().includes(term) ||
      r.serialNumber.toLowerCase().includes(term) ||
      r.firearmType.toLowerCase().includes(term) ||
      (r.phoneNumber || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-blue-900/20 bg-white p-0.5 shadow-xs">
            <img
              src={branding.policeLogo}
              alt="Police Commission Logo"
              className="h-full w-full rounded-full object-contain"
            />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-900 text-white border border-white">
              <Printer className="h-2.5 w-2.5" />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 font-serif tracking-tight">
                ለፕሪንት የተዘጋጁ መታወቂያ እና ሰርቲፊኬት ዝርዝር
              </h1>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                Print-Only Queue
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              እንኳን ደህና መጡ <b className="text-slate-900">{user?.fullName}</b> — በሃላፊው ወይም በግምጃ ቤት ጸድቀው ለህትመት የደረሱ ሰነዶችን ብቻ በመምረጥ መታወቂያና ሰርቲፊኬት ፕሪንት ያድርጉ፡፡
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-80">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-500">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="በስም፣ በመታወቂያ ቁጥር፣ በንምራ..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-xs font-medium text-slate-900 placeholder-slate-400 shadow-2xs focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      {/* Tabs: Pending Print vs Already Printed */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap rounded-xl bg-slate-200/75 p-1 border border-slate-200 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition whitespace-nowrap cursor-pointer tabular-nums ${
              activeTab === 'pending'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>ለፕሪንት የቀረቡ / ያልታተሙ ({pendingPrintRecords.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('printed')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition whitespace-nowrap cursor-pointer tabular-nums ${
              activeTab === 'printed'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>ታትመው የተሰጡ ({completedPrintRecords.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-[11px] font-bold text-blue-900">
          <ShieldCheck className="h-4 w-4 text-blue-800 shrink-0" />
          <span>የጸደቁና ቀነ-ገደባቸው ያልተጠናቀቁ ብቻ ይታያሉ</span>
        </div>
      </div>

      {/* Print Queue Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                <th className="py-3.5 px-4">ፎቶ</th>
                <th className="py-3.5 px-4">መታወቂያ / ሰርቲፊኬት ቁጥር</th>
                <th className="py-3.5 px-4">የባለቤቱ ሙሉ ስም</th>
                <th className="py-3.5 px-4">የመሳሪያ ዝርዝር</th>
                <th className="py-3.5 px-4">የማጽደቂያ ምንጭ</th>
                <th className="py-3.5 px-4">የህትመት ሁኔታ</th>
                <th className="py-3.5 px-4 text-right">ፕሪንት አድርግ (Print)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-500">
                    <Printer className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-700 text-sm">
                      {activeTab === 'pending'
                        ? 'በአሁኑ ሰዓት ለፕሪንት የቀረበ አዲስ የጸደቀ ሰነድ የለም፡፡'
                        : 'እስካሁን ታትመው የተጠናቀቁ ሰነዶች የሉም፡፡'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      በሃላፊው ሲጸድቁ ወይም ከግምጃ ቤት የጸደቀ የፖሊስ ሪፖርት ሲደርስ እዚህ ዝርዝር ውስጥ በራስ-ሰር ይገባሉ፡፡
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const idPrinted = Boolean(r.idCardPrintedAt);
                  const certPrinted = Boolean(r.certificatePrintedAt);

                  return (
                    <tr key={r.id} className="transition hover:bg-slate-50">
                      {/* Photo */}
                      <td className="py-3 px-4">
                        <div className="h-12 w-10 overflow-hidden rounded-lg border border-slate-300 bg-slate-100">
                          {r.photoUrl ? (
                            <img
                              src={r.photoUrl}
                              alt={r.fullName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
                              ፎቶ
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Numbers */}
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-mono font-bold text-blue-950">{r.idCardNumber}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{r.certNumber}</div>
                      </td>

                      {/* Owner */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 text-sm">{r.fullName}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {r.woreda}፣ {r.kebele}
                          {r.phoneNumber ? (
                            <span className="ml-1.5 font-mono font-semibold text-blue-900">
                              ({r.phoneNumber})
                            </span>
                          ) : null}
                        </div>
                      </td>

                      {/* Weapon */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.firearmType}</div>
                        <div className="font-mono text-[11px] text-slate-600">
                          ንምራ፡ <span className="font-bold text-slate-900">{r.serialNumber}</span> • {r.bulletCount} ጥይት / {r.magazineCount} ካርታ
                        </div>
                      </td>

                      {/* Approval Source */}
                      <td className="py-3 px-4">
                        {r.sourceType === 'DEPOT_POLICE' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10.5px] font-bold text-blue-900 border border-blue-200 whitespace-nowrap">
                            <Warehouse className="h-3 w-3" />
                            የግምጃ ቤት ፖሊስ (ዝግጁ)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-800 border border-emerald-200 whitespace-nowrap">
                            <ShieldCheck className="h-3 w-3" />
                            በሃላፊ የጸደቀ
                          </span>
                        )}
                        <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                          የሚያበቃበት፡ {r.expiryDate}
                        </div>
                      </td>

                      {/* Per-Document Print Status */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border w-fit ${
                              idPrinted
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            {idPrinted ? '✓ መታወቂያ ታትሟል' : '• መታወቂያ አልታተመም'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border w-fit ${
                              certPrinted
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            {certPrinted ? '✓ ሰርቲፊኬት ታትሟል' : '• ሰርቲፊኬት አልታተመም'}
                          </span>
                        </div>
                      </td>

                      {/* Print Actions ONLY */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectRecord(r, 'idCard')}
                            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition cursor-pointer whitespace-nowrap shadow-2xs ${
                              idPrinted
                                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                                : 'bg-blue-900 text-white hover:bg-blue-800'
                            }`}
                          >
                            <IdCard className="h-4 w-4" />
                            <span>{idPrinted ? 'መታወቂያ ደግመህ ፕሪንት' : 'መታወቂያ ፕሪንት'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectRecord(r, 'certificate')}
                            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition cursor-pointer whitespace-nowrap shadow-2xs ${
                              certPrinted
                                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                                : 'bg-emerald-700 text-white hover:bg-emerald-600'
                            }`}
                          >
                            <FileText className="h-4 w-4" />
                            <span>{certPrinted ? 'ሰርቲፊኬት ደግመህ ፕሪንት' : 'ሰርቲፊኬት ፕሪንት'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
