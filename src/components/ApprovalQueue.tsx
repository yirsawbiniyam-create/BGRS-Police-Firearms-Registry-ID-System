import React, { useState, useEffect } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { FirearmRegistration } from '../types/index.ts';
import { 
  ShieldCheck, 
  CheckCircle, 
  XCircle, 
  Clock, 
  FileText, 
  IdCard, 
  AlertCircle, 
  Search,
  Lock,
  UserCheck,
  RefreshCw
} from 'lucide-react';

interface ApprovalQueueProps {
  onViewRecord: (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => void;
}

export const ApprovalQueue: React.FC<ApprovalQueueProps> = ({ onViewRecord }) => {
  const {
    records,
    approveRegistration,
    rejectRegistration,
    refreshFromFirestore,
    isRefreshing,
    user,
    credentials,
  } = useSystem();
  const [rejectingRecordId, setRejectingRecordId] = useState<string | null>(null);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    refreshFromFirestore();
  }, []);

  const officialDisplayName = credentials.official.fullName?.trim() || 'ኮማንደር መንግስቱ በቀለ';
  const pendingRecords = records.filter((r) => r.status === 'በሂደት ላይ');
  const isOfficialUser = user?.role === 'OFFICIAL';

  const handleApprove = async (id: string, name: string, hasDepotLink?: boolean) => {
    if (processingId) return;
    setActionErrorMsg(null);
    setProcessingId(id);
    try {
      await approveRegistration(id, officialDisplayName || user?.fullName, approvalNotes || 'በይፋ ተረጋግጦ ጸድቋል');
      setActionSuccessMsg(
        hasDepotLink
          ? `የ${name} የጦር መሳሪያ ምዝገባ በ${officialDisplayName} በይፋ ጸድቋል! ፕሪንት ማድረግ ተፈቅዷል፣ ለግምጃ ቤቱም በቀጥታ ተሳውቋል፡፡`
          : `የ${name} የጦር መሳሪያ ምዝገባ በ${officialDisplayName} በይፋ ጸድቋል! ፕሪንት ማድረግ ተፈቅዷል፡፡`
      );
      setRejectingRecordId(null);
      setApprovalNotes('');
      setTimeout(() => setActionSuccessMsg(null), 4000);
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (id: string, name: string) => {
    if (processingId) return;
    if (!rejectionReason.trim()) {
      setActionErrorMsg('እባክዎ የተከለከለበትን / ማስተካከያ የሚያስፈልገውን ምክንያት ይግለጹ!');
      return;
    }
    setActionErrorMsg(null);
    setProcessingId(id);
    try {
      await rejectRegistration(id, rejectionReason.trim());
      setActionSuccessMsg(`የ${name} የጦር መሳሪያ ምዝገባ ውድቅ ተደርጓል፡፡`);
      setRejectingRecordId(null);
      setRejectionReason('');
      setTimeout(() => setActionSuccessMsg(null), 4000);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-200 pb-5 gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
              የስራ ሂደት ሃላፊ ማረጋገጫ ክፍል
            </span>
            <span className="text-xs text-slate-500 font-mono">
              Official Review Portal
            </span>
          </div>
          <h2 className="mt-1.5 text-xl font-black text-slate-900 font-serif tracking-tight">
            የጦር መሳሪያ ምዝገባ ማጽደቂያ እና ማረጋገጫ (Official Approval Queue)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            ማሳሰቢያ፡ መታወቂያው እና ሰርቲፊኬቱ ፕሪንት የሚደረጉትና በኪውአር ኮድ ህጋዊ የሚሆኑት በስራ ሂደት ሃላፊው ሲጸድቁ ብቻ ነው!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => refreshFromFirestore()}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 transition cursor-pointer disabled:opacity-60 shadow-2xs whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'በማምጣት ላይ...' : 'አዲስ መዝገቦችን አምጣ (Refresh)'}
          </button>
          <span className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 tabular-nums shadow-2xs">
            {pendingRecords.length} ማረጋገጫ የሚጠብቁ ሰነዶች
          </span>
        </div>
      </div>

      {actionSuccessMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-2xs">
          <CheckCircle className="h-5 w-5 text-emerald-700 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {actionErrorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs font-bold text-rose-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-rose-700 shrink-0" />
            <span>{actionErrorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionErrorMsg(null)}
            className="text-rose-700 hover:text-rose-950 font-black px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Role permission alert */}
      {!isOfficialUser && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-amber-700 shrink-0" />
            <div>
              <b>የመዝጋቢ አድሚን እይታ፡</b> ማጽደቅ የሚችሉት የስራ ሂደት ሃላፊው (<b>{officialDisplayName}</b>) ናቸው፡፡ አድሚኑ መዝግቦ ያቀርባል፤ ሃላፊው አጽድቆ ፕሪንት ይፈቅዳል፡፡
            </div>
          </div>
        </div>
      )}

      {pendingRecords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 mb-3">
            <CheckCircle className="h-8 w-8" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            በአሁኑ ሰዓት ማረጋገጫ የሚጠብቅ ሰነድ የለም!
          </h3>
          <p className="mt-1 text-xs text-slate-600 max-w-sm">
            ሁሉም የተመዘገቡ የጦር መሳሪያዎች በስራ ሂደት ሃላፊው ተረጋግጠው ጸድቀዋል፡፡
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {pendingRecords.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                {/* Header Row */}
                <div className="flex items-start justify-between border-b border-slate-200 pb-3.5 mb-4 gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-10 overflow-hidden rounded-md border border-slate-300 bg-slate-100 shadow-2xs shrink-0">
                      <img
                        src={r.photoUrl}
                        alt={r.fullName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <h4 className="text-base font-black text-slate-900">{r.fullName}</h4>
                      <p className="text-xs text-slate-600">
                        {r.woreda}፣ {r.kebele} • {r.occupation}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200 tabular-nums">
                      {r.idCardNumber}
                    </span>
                    <span className="block text-[10.5px] text-slate-500 font-mono mt-1 tabular-nums">
                      {r.certNumber}
                    </span>
                    {r.depotDispatchId && (
                      <span className="mt-1 inline-block rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-900">
                        ከግምጃ ቤት ({r.depotDispatchNumber}) • ሲጸድቅ ለግምጃ ቤት ይገለጻል
                      </span>
                    )}
                  </div>
                </div>

                {/* Firearm Specs Grid */}
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200 mb-4">
                  <div>
                    <span className="text-slate-600">የመሳሪያው አይነት፡</span>
                    <p className="font-bold text-slate-900 mt-0.5">{r.firearmType}</p>
                  </div>
                  <div>
                    <span className="text-slate-600">ንምራ ቁጥር (Serial)፡</span>
                    <p className="font-mono font-bold text-blue-900 mt-0.5">{r.serialNumber}</p>
                  </div>
                  <div>
                    <span className="text-slate-600">የጥይት / ካርታ ብዛት፡</span>
                    <p className="font-bold text-emerald-800 mt-0.5 tabular-nums">
                      {r.bulletCount} ጥይት | {r.magazineCount} ካርታ
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-600">ንብረትነት / አሰራር፡</span>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {r.ownership} ({r.mechanism})
                    </p>
                  </div>
                  <div className="col-span-2 border-t border-slate-200 pt-2 flex flex-wrap justify-between gap-2 text-[11px]">
                    <span className="text-slate-600">የመዘገበው፡ <b className="text-slate-900">{r.registrarName}</b></span>
                    <span className="text-slate-600 tabular-nums">የተመዘገበበት፡ <b className="text-slate-900">{r.registrationDate}</b></span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="border-t border-slate-200 pt-4 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onViewRecord(r, 'idCard')}
                      className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <IdCard className="h-3.5 w-3.5 text-blue-900" /> መታወቂያ እይ
                    </button>
                    <button
                      onClick={() => onViewRecord(r, 'certificate')}
                      className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5 text-slate-600" /> ሰርቲፊኬት እይ
                    </button>
                  </div>

                  {/* Approval Actions: STRICTLY FOR OFFICIAL ONLY */}
                  {isOfficialUser ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={processingId === r.id}
                        onClick={() => {
                          setActionErrorMsg(null);
                          setRejectionReason('');
                          setRejectingRecordId(rejectingRecordId === r.id ? null : r.id);
                        }}
                        className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        መልስ / ከልክል
                      </button>
                      <button
                        type="button"
                        disabled={processingId === r.id}
                        onClick={() => handleApprove(r.id, r.fullName, Boolean(r.depotDispatchId))}
                        className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-emerald-600 active:scale-[0.98] cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <UserCheck className="h-4 w-4" />
                        {processingId === r.id ? 'በማጽደቅ ላይ...' : 'አጽድቅ እና ፕሪንት ፍቀድ'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-1.5 border border-amber-200 text-amber-900 text-xs font-semibold">
                      <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                      <span>የሃላፊውን ({officialDisplayName}) ማረጋገጫ በመጠባበቅ ላይ</span>
                    </div>
                  )}
                </div>

                {isOfficialUser && rejectingRecordId === r.id && (
                  <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 space-y-2">
                    <label className="block text-[11px] font-bold text-rose-900">
                      የተከለከለበት ወይም ማስተካከያ የሚያስፈልገው ምክንያት *
                    </label>
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="ምክንያቱን እዚህ ይጻፉ..."
                      className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-rose-600 focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingRecordId(null);
                          setRejectionReason('');
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        ሰርዝ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(r.id, r.fullName)}
                        className="rounded-lg bg-rose-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-600 cursor-pointer"
                      >
                        ውድቅ አድርግ / መልስ
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
