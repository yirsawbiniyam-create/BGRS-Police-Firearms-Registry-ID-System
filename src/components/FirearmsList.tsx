import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { FirearmRegistration } from '../types/index.ts';
import { FirearmLifecycleModal } from './FirearmLifecycleModal.tsx';
import { 
  Search, 
  Filter, 
  IdCard, 
  FileText, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Edit3, 
  Trash2, 
  Printer, 
  Eye, 
  Lock, 
  RefreshCw,
  SlidersHorizontal,
  ChevronRight,
  ArrowRightLeft,
  Archive,
  History
} from 'lucide-react';

interface FirearmsListProps {
  onSelectRecord: (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => void;
  onEditRecord: (record: FirearmRegistration) => void;
}

export const FirearmsList: React.FC<FirearmsListProps> = ({
  onSelectRecord,
  onEditRecord,
}) => {
  const { records, deleteRegistration, renewRegistration, user } = useSystem();
  const [activeTab, setActiveTab] = useState<'all' | 'idCards' | 'certificates' | 'surrendered' | 'expired'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterOwnership, setFilterOwnership] = useState('all');
  const [selectedLifecycleRecord, setSelectedLifecycleRecord] = useState<FirearmRegistration | null>(null);

  const today = new Date();

  // Filtered list
  const filteredRecords = records.filter((r) => {
    // Search match
    const term = searchTerm.toLowerCase();
    const matchesSearch = 
      r.fullName.toLowerCase().includes(term) ||
      r.idCardNumber.toLowerCase().includes(term) ||
      r.serialNumber.toLowerCase().includes(term) ||
      r.woreda.toLowerCase().includes(term) ||
      r.firearmType.toLowerCase().includes(term);

    if (!matchesSearch) return false;

    // Filter by type
    if (filterType !== 'all' && !r.firearmType.includes(filterType)) return false;

    // Filter by ownership
    if (filterOwnership !== 'all' && r.ownership !== filterOwnership) return false;

    // Tab filter
    if (activeTab === 'surrendered') {
      return r.status === 'ገቢ የተደረገ' || r.isSurrendered;
    }
    if (activeTab === 'expired') {
      return new Date(r.expiryDate) < today;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-200 pb-5 gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 font-serif tracking-tight">
            የተመዘገቡ ሰዎችና ሰነዶች ማህደር (Firearms Registry Files)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            አንድ የተዋሀደ ፋይል፤ የመታወቂያ ካርዶች እና የሰርቲፊኬቶች ይፋዊ መዝገብ
          </p>
        </div>

        {/* Search Input */}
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

      {/* Tabs & Secondary Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap rounded-xl bg-slate-200/75 p-1 border border-slate-200 gap-1">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer tabular-nums ${
              activeTab === 'all'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            ጠቅላላ ማህደር ({records.length})
          </button>
          <button
            onClick={() => setActiveTab('idCards')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'idCards'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <IdCard className="h-3.5 w-3.5" />
            የመታወቂያ ካርዶች ለብቻ
          </button>
          <button
            onClick={() => setActiveTab('certificates')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'certificates'
                ? 'bg-blue-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-950'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            የምስክር ወረቀቶች ለብቻ
          </button>
          <button
            onClick={() => setActiveTab('surrendered')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer tabular-nums ${
              activeTab === 'surrendered'
                ? 'bg-rose-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-rose-50 hover:text-rose-800'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            ገቢ የተደረጉ ({records.filter(r => r.status === 'ገቢ የተደረገ' || r.isSurrendered).length})
          </button>
          <button
            onClick={() => setActiveTab('expired')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer tabular-nums ${
              activeTab === 'expired'
                ? 'bg-rose-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-rose-50 hover:text-rose-800'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            ቀነ-ገደብ ያለፈባቸው ({records.filter(r => new Date(r.expiryDate) < today).length})
          </button>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs focus:border-blue-800 focus:outline-none"
          >
            <option value="all">ሁሉም የመሳሪያ አይነቶች</option>
            <option value="ክላሽንኮቭ">ክላሽንኮቭ (AK-47)</option>
            <option value="ሽጉጥ">ሽጉጥ (Pistol)</option>
            <option value="ስናይፐር">ስናይፐር</option>
          </select>

          <select
            value={filterOwnership}
            onChange={(e) => setFilterOwnership(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 shadow-2xs focus:border-blue-800 focus:outline-none"
          >
            <option value="all">ሁሉም ንብረትነት</option>
            <option value="የግል">የግል ንብረት</option>
            <option value="የመንግስት">የመንግስት ንብረት</option>
          </select>
        </div>
      </div>

      {/* Main Records Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-bold">
                <th className="py-3.5 px-4">ፎቶ</th>
                <th className="py-3.5 px-4">የመታወቂያ ቁጥር / ሰርቲፊኬት</th>
                <th className="py-3.5 px-4">ሙሉ ስም እና አድራሻ</th>
                <th className="py-3.5 px-4">የመሳሪያ ዝርዝር</th>
                <th className="py-3.5 px-4">ጥይት / ካርታ</th>
                <th className="py-3.5 px-4">የሚያበቃበት ቀን</th>
                <th className="py-3.5 px-4">ሁኔታ (Status)</th>
                <th className="py-3.5 px-4 text-right">ሰነዶች እና እርምጃዎች</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 font-medium">
                    ምንም የተመዘገበ ሰነድ አልተገኘም፡፡
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const isExpired = new Date(r.expiryDate) < today;
                  const isApproved = r.status === 'የጸደቀ';

                  return (
                    <tr key={r.id} className="transition hover:bg-slate-50">
                      {/* Photo Thumbnail */}
                      <td className="py-3 px-4">
                        <div className="h-11 w-9 overflow-hidden rounded-md border border-slate-300 bg-slate-100">
                          <img
                            src={r.photoUrl}
                            alt={r.fullName}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      </td>

                      {/* ID & Cert Number */}
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-mono font-bold text-blue-900">{r.idCardNumber}</div>
                        <div className="text-[10.5px] text-slate-500 font-mono">{r.certNumber}</div>
                      </td>

                      {/* Full Name & Address & Phone */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 text-sm">{r.fullName}</div>
                        <div className="text-[11px] text-slate-600 truncate max-w-[220px]">
                          {r.woreda}፣ {r.kebele} {r.phoneNumber ? <span className="text-amber-800 font-semibold font-mono ml-1">({r.phoneNumber})</span> : ''}
                        </div>
                      </td>

                      {/* Firearm Specs */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.firearmType}</div>
                        <div className="font-mono text-[10.5px] text-slate-600">
                          ንምራ፡ <span className="text-slate-900 font-bold">{r.serialNumber}</span> ({r.ownership})
                        </div>
                      </td>

                      {/* Bullets & Magazines */}
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-bold text-emerald-800">{r.bulletCount} ጥይቶች</div>
                        <div className="text-[10.5px] text-slate-600">{r.magazineCount} ካርታ</div>
                      </td>

                      {/* Expiry Date */}
                      <td className="py-3 px-4 tabular-nums">
                        <div className={`font-semibold ${isExpired ? 'text-rose-700 font-bold' : 'text-slate-700'}`}>
                          {r.expiryDate}
                        </div>
                        {isExpired && (
                          <span className="text-[10px] font-bold text-rose-700">
                            (ጊዜው ያለፈበት / የታገደ)
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${
                          r.status === 'ገቢ የተደረገ' || r.isSurrendered
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : !isApproved
                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                            : isExpired
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}>
                          {r.status === 'ገቢ የተደረገ' || r.isSurrendered ? (
                            <>
                              <Archive className="h-3 w-3" /> ገቢ የተደረገ
                            </>
                          ) : !isApproved ? (
                            <>
                              <Clock className="h-3 w-3" /> በሂደት ላይ
                            </>
                          ) : isExpired ? (
                            <>
                              <AlertTriangle className="h-3 w-3" /> የታገደ
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> የጸደቀ
                            </>
                          )}
                        </span>
                      </td>

                      {/* Document Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Official direct approve if pending */}
                          {user?.role === 'OFFICIAL' && !isApproved && (
                            <button
                              onClick={() => {
                                onSelectRecord(r, 'idCard');
                              }}
                              className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600 shadow-2xs whitespace-nowrap cursor-pointer"
                            >
                              አጽድቅ
                            </button>
                          )}

                          {/* Firearm Lifecycle Management (Replace / Surrender / Ammo / Re-issue) */}
                          <button
                            onClick={() => setSelectedLifecycleRecord(r)}
                            title="መሳሪያ መቀየር፣ ገቢ ማድረግ፣ ጥይትና ካርት መጨመር፣ ወይም ገቢ የሆነውን ሌላ ማውጣት (መታወቂያ ቁጥሩ እንዳለ ሆኖ)"
                            className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition border bg-indigo-50 text-indigo-900 hover:bg-indigo-100 border-indigo-200 cursor-pointer shadow-2xs whitespace-nowrap"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-700" />
                            <span>ቅየራ/ገቢ/ጥይት</span>
                            {r.lifecycleHistory && r.lifecycleHistory.length > 0 && (
                              <span className="rounded-full bg-indigo-200 px-1.5 text-[9.5px] font-mono font-bold text-indigo-950 tabular-nums">
                                {r.lifecycleHistory.length}
                              </span>
                            )}
                          </button>

                          {/* View ATM ID Card */}
                          <button
                            onClick={() => onSelectRecord(r, 'idCard')}
                            title={isApproved ? "የኤቲኤም ሳይዝ መታወቂያውን እይ / ፕሪንት አድርግ" : "መታወቂያውን እይ (በሃላፊው እስኪጸድቅ ፕሪንት አይደረግም)"}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition border whitespace-nowrap cursor-pointer ${
                              isApproved 
                                ? 'bg-amber-50 text-amber-900 hover:bg-amber-100 border-amber-300'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-300'
                            }`}
                          >
                            <IdCard className="h-3.5 w-3.5" /> 
                            <span>መታወቂያ</span>
                            {!isApproved && <Lock className="h-3 w-3 text-amber-700" />}
                          </button>

                          {/* View A4 Certificate */}
                          <button
                            onClick={() => onSelectRecord(r, 'certificate')}
                            title={isApproved ? "የA4 ምስክር ወረቀቱን እይ / ፕሪንት አድርግ" : "ሰርቲፊኬቱን እይ (በሃላፊው እስኪጸድቅ ፕሪንት አይደረግም)"}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition border whitespace-nowrap cursor-pointer ${
                              isApproved
                                ? 'bg-white text-slate-800 hover:bg-slate-50 border-slate-300'
                                : 'bg-slate-50 text-slate-500 hover:bg-slate-100 border-slate-200'
                            }`}
                          >
                            <FileText className="h-3.5 w-3.5" /> 
                            <span>ሰርቲፊኬት</span>
                            {!isApproved && <Lock className="h-3 w-3 text-amber-700" />}
                          </button>

                          {/* Edit (allowed even after approval without requiring re-approval) */}
                          <button
                            onClick={() => onEditRecord(r)}
                            title="መረጃ / ስም / ፊርማ አርም (Edit)"
                            className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-900 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>አርም</span>
                          </button>

                          {/* Renew permit if expired */}
                          {isExpired && (
                            <button
                              onClick={() => renewRegistration(r.id)}
                              title="ፈቃድ አድስ (1 አመት ጨምር)"
                              className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Delete (Admin only) */}
                          {user?.role === 'ADMIN' && (
                            <button
                              onClick={() => {
                                if (confirm(`የ${r.fullName} ሰነድ በእርግጥ ይሰረዝ?`)) {
                                  deleteRegistration(r.id);
                                }
                              }}
                              title="ሰርዝ"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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

      {/* Firearm Lifecycle Management Modal (Replace, Surrender, Ammo, Re-issue) */}
      {selectedLifecycleRecord && (
        <FirearmLifecycleModal
          registration={selectedLifecycleRecord}
          onClose={() => setSelectedLifecycleRecord(null)}
        />
      )}
    </div>
  );
};
