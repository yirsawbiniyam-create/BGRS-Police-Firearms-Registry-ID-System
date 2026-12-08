import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import {
  DepotDispatch,
  FirearmRegistration,
  FirearmMechanism,
  FirearmOwnership,
  DispatchRecipientCategory,
} from '../types/index.ts';
import {
  DEFAULT_SAMPLE_PHOTO,
} from '../utils/assets.ts';
import {
  Warehouse,
  ShieldCheck,
  Printer,
  FileText,
  IdCard,
  Send,
  BellRing,
  CheckCircle2,
  Clock,
  Lock,
  AlertTriangle,
  Link2,
  Copy,
  Check,
  UserPlus,
  BadgeCheck,
  ArrowRight,
  Radio,
  Sparkles,
  FileEdit,
} from 'lucide-react';

interface DepotBridgeViewProps {
  onOpenRecord: (record: FirearmRegistration, targetView: 'idCard' | 'certificate') => void;
  onCompleteNonPoliceForm: (dispatch: DepotDispatch) => void;
  onNavigateApprovals: () => void;
}

export const DepotBridgeView: React.FC<DepotBridgeViewProps> = ({
  onOpenRecord,
  onCompleteNonPoliceForm,
  onNavigateApprovals,
}) => {
  const {
    depotDispatches,
    depotNotifications,
    depotConfig,
    updateDepotConfig,
    receiveDepotDispatch,
    acknowledgePoliceDispatch,
    records,
    user,
  } = useSystem();

  const [activeTab, setActiveTab] = useState<'inbox' | 'notifications' | 'bridge'>('inbox');
  const [filterCategory, setFilterCategory] = useState<'ALL' | 'POLICE' | 'NON_POLICE' | 'READY'>('ALL');
  const [webhookUrlInput, setWebhookUrlInput] = useState(depotConfig.depotWebhookUrl || '');
  const [depotNameInput, setDepotNameInput] = useState(
    depotConfig.depotSystemName || 'የቤ/ጉ/ክ/ፖ/ኮ ዋና የጦር መሳሪያ ግምጃ ቤት ሲስተም'
  );
  const [policeIdEndpointInput, setPoliceIdEndpointInput] = useState(
    depotConfig.policeDigitalIdEndpoint || ''
  );
  const [autoAck, setAutoAck] = useState(depotConfig.autoAcknowledgePolice !== false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [isSubmittingDispatch, setIsSubmittingDispatch] = useState(false);

  // Incoming dispatch entry / integration test state
  const [entryCategory, setEntryCategory] = useState<DispatchRecipientCategory>('POLICE');
  const [entryName, setEntryName] = useState('');
  const [entryRank, setEntryRank] = useState('ዋና ሳጅን');
  const [entryPoliceDigitalId, setEntryPoliceDigitalId] = useState('');
  const [entryNationalId, setEntryNationalId] = useState('');
  const [entryPhone, setEntryPhone] = useState('');
  const [entryFirearmType, setEntryFirearmType] = useState('ክላሽንኮቭ (AK-47)');
  const [entrySerial, setEntrySerial] = useState('');
  const [entryWeaponCode, setEntryWeaponCode] = useState('');
  const [entryBullets, setEntryBullets] = useState(30);
  const [entryMagazines, setEntryMagazines] = useState(2);
  const [entryOwnership, setEntryOwnership] = useState<FirearmOwnership>('የመንግስት');
  const [entryMechanism, setEntryMechanism] = useState<FirearmMechanism>('አውቶማቲክ');
  const [entryDepotApprover, setEntryDepotApprover] = useState('ኮማንደር ታሪኩ አበበ (የግምጃ ቤት ሃላፊ)');

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const incomingApiUrl = `${baseUrl}/api/depot/incoming`;
  const statusApiUrl = `${baseUrl}/api/depot/status/{dispatchId}`;

  const policeReadyCount = depotDispatches.filter(
    (d) =>
      d.recipientCategory === 'POLICE' &&
      (d.workflowStatus === 'ACKNOWLEDGED_READY_TO_PRINT' || d.workflowStatus === 'PRINTED_AND_ISSUED')
  ).length;
  const nonPoliceNeedsFormCount = depotDispatches.filter(
    (d) => d.recipientCategory === 'NON_POLICE' && d.workflowStatus === 'NEEDS_FORM_COMPLETION'
  ).length;
  const pendingOfficialCount = depotDispatches.filter(
    (d) => d.workflowStatus === 'SENT_TO_APPROVER'
  ).length;

  const filteredDispatches = depotDispatches.filter((d) => {
    if (filterCategory === 'POLICE') return d.recipientCategory === 'POLICE';
    if (filterCategory === 'NON_POLICE') return d.recipientCategory === 'NON_POLICE';
    if (filterCategory === 'READY') {
      return (
        d.workflowStatus === 'ACKNOWLEDGED_READY_TO_PRINT' ||
        d.workflowStatus === 'APPROVED_READY_TO_PRINT'
      );
    }
    return true;
  });

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleSaveBridgeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateDepotConfig({
      depotWebhookUrl: webhookUrlInput.trim(),
      depotSystemName: depotNameInput.trim(),
      policeDigitalIdEndpoint: policeIdEndpointInput.trim(),
      autoAcknowledgePolice: autoAck,
    });
    setFeedbackBanner('የግምጃ ቤት እና የፖሊስ ዲጂታል መታወቂያ ግንኙነት ቅንብር በተሳካ ሁኔታ ተቀምጧል!');
    setTimeout(() => setFeedbackBanner(null), 4000);
  };

  const handleFindLinkedRecord = (dispatch: DepotDispatch): FirearmRegistration | undefined => {
    if (dispatch.linkedRecordId) {
      const byId = records.find((r) => r.id === dispatch.linkedRecordId);
      if (byId) return byId;
    }
    return records.find((r) => r.depotDispatchId === dispatch.id);
  };

  const handleSubmitIncomingEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryName.trim() || !entrySerial.trim()) {
      alert('እባክዎ ሙሉ ስም እና የመሳሪያውን ንምራ ቁጥር (Serial Number) ያስገቡ!');
      return;
    }

    setIsSubmittingDispatch(true);
    try {
      const now = new Date().toISOString();
      const dispatchNo = `ግቤ-${now.slice(0, 4)}-${String(Date.now()).slice(-4)}`;
      const result = await receiveDepotDispatch({
        dispatchNumber: dispatchNo,
        recipientCategory: entryCategory,
        sourceSystem:
          entryCategory === 'POLICE' ? 'DEPOT_POLICE_DIGITAL_ID' : 'DEPOT_CIVILIAN_REGISTRY',
        policeDigitalId: entryCategory === 'POLICE' ? entryPoliceDigitalId.trim() || `POL-${String(Date.now()).slice(-5)}` : undefined,
        policeRank: entryCategory === 'POLICE' ? entryRank : undefined,
        policeUnit: entryCategory === 'POLICE' ? 'የክልል ፖሊስ ኮሚሽን' : undefined,
        depotApproved: entryCategory === 'POLICE',
        depotApproverName: entryDepotApprover.trim() || 'የግምጃ ቤት ሃላፊ',
        depotApproverTitle: 'የግምጃ ቤት ሃላፊ',
        depotApprovedAt: now,
        depotLocation: depotConfig.depotSystemName,
        fullName: entryName.trim(),
        phoneNumber: entryPhone.trim(),
        nationalIdNumber:
          entryCategory === 'POLICE'
            ? entryPoliceDigitalId.trim() || entryNationalId.trim() || dispatchNo
            : entryNationalId.trim() || 'በግል መታወቂያ',
        ownership: entryOwnership,
        mechanism: entryMechanism,
        firearmType: entryFirearmType,
        serialNumber: entrySerial.trim(),
        weaponCode: entryWeaponCode.trim(),
        bulletCount: Number(entryBullets) || 0,
        magazineCount: Number(entryMagazines) || 1,
        countryOfOrigin: 'ሩሲያ',
        manufactureYear: '1992',
        // Police Digital ID sends photo automatically; Non-Police comes WITHOUT photo so registrar adds it in form!
        photoUrl: entryCategory === 'POLICE' ? DEFAULT_SAMPLE_PHOTO : undefined,
        occupation: entryCategory === 'POLICE' ? `የፖሊስ አባል (${entryRank})` : '',
      });

      setEntryName('');
      setEntrySerial('');
      setEntryWeaponCode('');
      setEntryPhone('');
      setEntryPoliceDigitalId('');
      setEntryNationalId('');
      setActiveTab('inbox');

      if (entryCategory === 'POLICE' && result.linkedRecord) {
        setFeedbackBanner(
          `የፖሊስ ሪፖርት (${result.dispatch.fullName}) ደርሷል — መቀበሉ ለግምጃ ቤት ወዲያውኑ ተሳውቆ ለቀጥታ ፕሪንት ዝግጁ ሆኗል!`
        );
      } else {
        setFeedbackBanner(
          `ፖሊስ ያልሆኑ (${result.dispatch.fullName}) ሪፖርት ደርሷል — ቀጥታ ፕሪንት አይቻልም፤ «ፎርም ገብተህ ሙላ» የሚለውን ተጭነው ፎርሙንና ፎቶውን ይሙሉ!`
        );
      }
      setTimeout(() => setFeedbackBanner(null), 5000);
    } finally {
      setIsSubmittingDispatch(false);
    }
  };

  const samplePoliceJson = JSON.stringify(
    {
      dispatchNumber: 'ግቤ-2026-0105',
      recipientCategory: 'POLICE',
      sourceSystem: 'DEPOT_POLICE_DIGITAL_ID',
      policeDigitalId: 'BGRS-POL-0482',
      policeRank: 'ዋና ሳጅን',
      policeUnit: 'አሶሳ ከተማ ፖሊስ',
      depotApproved: true,
      depotApproverName: 'ኮማንደር ታሪኩ አበበ',
      fullName: 'ዳዊት በቀለ ታደሰ',
      phoneNumber: '0911554433',
      firearmType: 'ክላሽንኮቭ (AK-47)',
      serialNumber: 'AK47-992041-ET',
      weaponCode: 'መ/ቁ 1120',
      bulletCount: 60,
      magazineCount: 2,
      ownership: 'የመንግስት',
      mechanism: 'አውቶማቲክ',
      photoUrl: 'data:image/jpeg;base64,...',
    },
    null,
    2
  );

  const sampleCivilianJson = JSON.stringify(
    {
      dispatchNumber: 'ግቤ-2026-0106',
      recipientCategory: 'NON_POLICE',
      sourceSystem: 'DEPOT_CIVILIAN_REGISTRY',
      depotApproved: false,
      depotApproverName: 'ኮማንደር ታሪኩ አበበ',
      fullName: 'አብዱራህማን ሙሳ ከድር',
      nationalIdNumber: 'አሶ/88412/2016',
      phoneNumber: '0912998877',
      firearmType: 'ሽጉጥ (Makarov 9mm)',
      serialNumber: 'MK-441209-RU',
      weaponCode: 'መ/ቁ 1121',
      bulletCount: 16,
      magazineCount: 2,
      ownership: 'የግል',
      mechanism: 'ግማሽ አውቶማቲክ',
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      {/* Top Architecture Header */}
      <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 p-6 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1 text-xs font-black text-emerald-400 border border-emerald-500/30">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                ቀጥታ የግምጃ ቤት እና የፖሊስ ዲጂታል መታወቂያ ግንኙነት
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Depot ↔ Police Digital ID ↔ Permit System
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-black text-white font-serif tracking-wide">
              የግምጃ ቤት ሪፖርት መቀበያ እና ማሳወቂያ ማዕከል
            </h1>
            <p className="mt-1 text-xs text-slate-300 max-w-3xl leading-relaxed">
              ከግምጃ ቤት ሲስተም የሚላኩ ሪፖርቶችን በሁለት መስመር ያስተናግዳል፦ <b>1) የፖሊስ ሪፖርት</b> (በፖሊስ ዲጂታል መታወቂያና በግምጃ ቤት ሃላፊ የጸደቀ) ሲደርስ ወዲያውኑ መቀበሉን ለግምጃ ቤት አሳውቆ <b>ቀጥታ ፕሪንት</b> ያደርጋል፤ <b>2) ፖሊስ ያልሆኑ</b> በግል መታወቂያ ሲላኩ በቅድሚያ <b>ፎርምና ፎቶ ተሞልቶ ለሃላፊው ቀርቦ ሲጸድቅ</b> ብቻ ፕሪንት ተደርጎ ለግምጃ ቤት ይገለጻል፡፡
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('bridge')}
            className="flex items-center gap-2 self-start lg:self-auto rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:bg-amber-400 transition cursor-pointer"
          >
            <Link2 className="h-4 w-4" />
            <span>ከግምጃ ቤት ሪፖርት ላክ / API አገናኝ</span>
          </button>
        </div>

        {/* 3-Node Connected Flow Strip */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-blue-500/30 bg-blue-950/30 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-blue-300">
              <span>የፖሊስ ሪፖርት (ቀጥታ ፕሪንት)</span>
              <BadgeCheck className="h-4 w-4 text-blue-400" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-white font-mono">{policeReadyCount}</div>
            <p className="text-[10px] text-slate-400 mt-0.5">በግምጃ ቤት ሃላፊ የጸደቁ • መቀበሉ ተሳውቋል</p>
          </div>

          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/25 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-amber-300">
              <span>ፖሊስ ያልሆኑ (ፎርምና ፎቶ ይጠብቃሉ)</span>
              <FileEdit className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-amber-300 font-mono">{nonPoliceNeedsFormCount}</div>
            <p className="text-[10px] text-slate-400 mt-0.5">ከፕሪንት በፊት ፎርምና ፎቶ መሙላት ግዴታ ነው</p>
          </div>

          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/25 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-300">
              <span>የሃላፊ ማጽደቅ የሚጠብቁ</span>
              <Clock className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-white font-mono">{pendingOfficialCount}</div>
            <p className="text-[10px] text-slate-400 mt-0.5">ፎርሙ ተሞልቶ ወደ ሃላፊው የቀረቡ</p>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/25 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
              <span>ለግምጃ ቤት የተላኩ ማሳወቂያዎች</span>
              <BellRing className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-emerald-300 font-mono">{depotNotifications.length}</div>
            <p className="text-[10px] text-slate-400 mt-0.5">የመድረስ፣ የማጽደቅ እና የፕሪንት ማረጋገጫዎች</p>
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-500/50 bg-emerald-500/15 p-4 text-xs font-bold text-emerald-300 shadow-lg">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button onClick={() => setFeedbackBanner(null)} className="text-slate-400 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
            activeTab === 'inbox'
              ? 'bg-amber-500 text-slate-950 shadow-lg'
              : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }`}
        >
          <Warehouse className="h-4 w-4" />
          <span>ከግምጃ ቤት የደረሱ ሪፖርቶች ({depotDispatches.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
            activeTab === 'notifications'
              ? 'bg-emerald-500 text-slate-950 shadow-lg'
              : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }`}
        >
          <Send className="h-4 w-4" />
          <span>ለግምጃ ቤት የተላኩ ማሳወቂያዎች ({depotNotifications.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bridge')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
            activeTab === 'bridge'
              ? 'bg-blue-600 text-white shadow-lg'
              : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }`}
        >
          <Link2 className="h-4 w-4" />
          <span>የግምጃ ቤት API ማገናኛ እና መቀበያ (Bridge & Setup)</span>
        </button>
      </div>

      {/* ================================================================== */}
      {/* TAB 1: INCOMING DISPATCHES INBOX                                   */}
      {/* ================================================================== */}
      {activeTab === 'inbox' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-900 p-1 border border-slate-800">
              {[
                { id: 'ALL', label: `ሁሉም (${depotDispatches.length})` },
                {
                  id: 'POLICE',
                  label: `የፖሊስ ሪፖርት (${depotDispatches.filter((d) => d.recipientCategory === 'POLICE').length})`,
                },
                {
                  id: 'NON_POLICE',
                  label: `ፖሊስ ያልሆኑ (${depotDispatches.filter((d) => d.recipientCategory === 'NON_POLICE').length})`,
                },
                { id: 'READY', label: 'ለፕሪንት ዝግጁ' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterCategory(tab.id as any)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    filterCategory === tab.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredDispatches.length === 0 ? (
            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-10 text-center">
              <Warehouse className="mx-auto h-12 w-12 text-slate-600 mb-3" />
              <h3 className="text-base font-black text-white">ከግምጃ ቤት የደረሰ ሪፖርት የለም</h3>
              <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
                የግምጃ ቤት ሲስተም ሪፖርት ሲልክ እዚህ ወዲያውኑ ይታያል። ከግምጃ ቤት ጋር ለማገናኘት ወይም ሪፖርት ለመቀበል «የግምጃ ቤት API ማገናኛ እና መቀበያ» የሚለውን ይክፈቱ።
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('bridge')}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Link2 className="h-4 w-4" /> ማገናኛውን እና መላኪያውን ክፈት
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredDispatches.map((dispatch) => {
                const isPolice = dispatch.recipientCategory === 'POLICE';
                const linkedRecord = handleFindLinkedRecord(dispatch);
                const isReadyToPrint =
                  dispatch.workflowStatus === 'ACKNOWLEDGED_READY_TO_PRINT' ||
                  dispatch.workflowStatus === 'APPROVED_READY_TO_PRINT' ||
                  dispatch.workflowStatus === 'PRINTED_AND_ISSUED';
                const canPrintNow =
                  isReadyToPrint && linkedRecord && linkedRecord.status === 'የጸደቀ';

                return (
                  <div
                    key={dispatch.id}
                    className={`rounded-3xl border p-5 shadow-xl flex flex-col justify-between transition ${
                      isPolice
                        ? 'border-blue-500/40 bg-slate-900/95'
                        : dispatch.workflowStatus === 'NEEDS_FORM_COMPLETION'
                        ? 'border-amber-500/50 bg-slate-900/95'
                        : 'border-slate-700 bg-slate-900/95'
                    }`}
                  >
                    <div>
                      {/* Top Classification Banner */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black border ${
                              isPolice
                                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            {isPolice ? (
                              <>
                                <BadgeCheck className="h-3.5 w-3.5" />
                                የፖሊስ ሪፖርት (ፖሊስ ዲጂታል መታወቂያ)
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3.5 w-3.5" />
                                ፖሊስ ያልሆነ (በግል መታወቂያ የተላከ)
                              </>
                            )}
                          </span>
                        </div>

                        <span className="font-mono text-[11px] font-bold text-slate-300 bg-slate-950 px-2.5 py-1 rounded border border-slate-800">
                          {dispatch.dispatchNumber}
                        </span>
                      </div>

                      {/* Person & Weapon Info */}
                      <div className="flex items-start gap-3.5 mb-3">
                        <div className="h-14 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 flex items-center justify-center">
                          {linkedRecord?.photoUrl || dispatch.photoUrl ? (
                            <img
                              src={linkedRecord?.photoUrl || dispatch.photoUrl}
                              alt={dispatch.fullName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-amber-400 text-center font-bold px-1">
                              ፎቶ ይፈልጋል
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="text-base font-black text-white leading-tight">
                            {isPolice && dispatch.policeRank ? `${dispatch.policeRank} ` : ''}
                            {dispatch.fullName}
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {isPolice
                              ? `ፖሊስ መታወቂያ፡ ${dispatch.policeDigitalId || dispatch.nationalIdNumber}`
                              : `የግል/ቀበሌ መታወቂያ፡ ${dispatch.nationalIdNumber || 'በግል መታወቂያ'}`}
                            {dispatch.phoneNumber ? ` • ስልክ፡ ${dispatch.phoneNumber}` : ''}
                          </p>
                          <p className="text-[11px] text-emerald-400 font-semibold mt-0.5">
                            የግምጃ ቤት ሃላፊ፡ {dispatch.depotApproverName}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-xs mb-4">
                        <div>
                          <span className="text-[10px] text-slate-400 block">የመሳሪያ አይነት፡</span>
                          <span className="font-bold text-amber-300">{dispatch.firearmType}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">ንምራ ቁጥር (Serial)፡</span>
                          <span className="font-mono font-bold text-white">{dispatch.serialNumber}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">ጥይት / ካርታ፡</span>
                          <span className="font-semibold text-emerald-400">
                            {dispatch.bulletCount} ጥይት • {dispatch.magazineCount} ካርታ
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">የመታወቂያ ቁጥር፡</span>
                          <span className="font-mono font-bold text-slate-200">
                            {linkedRecord?.idCardNumber || 'ፎርም ሲሞላ ይሰጣል'}
                          </span>
                        </div>
                      </div>

                      {/* Workflow State Banner */}
                      {isPolice ? (
                        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-2.5 text-[11px] text-emerald-200 mb-4 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span>
                            {dispatch.workflowStatus === 'PRINTED_AND_ISSUED'
                              ? 'መቀበሉ ለግምጃ ቤት ተሳውቋል • ፕሪንት ተደርጎ ተሰጥቷል'
                              : 'የግምጃ ቤቱ ሃላፊ ስላጸደቀው መቀበልዎ ለግምጃ ቤት ተሳውቋል — ቀጥታ ፕሪንት ማድረግ ይችላሉ!'}
                          </span>
                        </div>
                      ) : dispatch.workflowStatus === 'NEEDS_FORM_COMPLETION' ? (
                        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-2.5 text-[11px] text-amber-200 mb-4 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                          <span>
                            ፖሊስ ያልሆኑ በግል መታወቂያ ስለተላኩ <b>ቀጥታ ፕሪንት አይቻልም!</b> በቅድሚያ ፎርም ገብተው ፎቶ ጨምረው ይሙሉና ለሃላፊው ይላኩ።
                          </span>
                        </div>
                      ) : dispatch.workflowStatus === 'SENT_TO_APPROVER' ? (
                        <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/40 p-2.5 text-[11px] text-indigo-200 mb-4 flex items-center gap-2">
                          <Lock className="h-4 w-4 text-indigo-400 shrink-0" />
                          <span>
                            ፎርምና ፎቶ ተሞልቶ ለሃላፊው ተልኳል — የስራ ሂደት ሃላፊው ሲያጸድቀው ፕሪንት ይከፈታል፣ ለግምጃ ቤትም ይገለጻል!
                          </span>
                        </div>
                      ) : dispatch.workflowStatus === 'REJECTED' ? (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-2.5 text-[11px] text-rose-200 mb-4">
                          በሃላፊው ተመልሷል / ውድቅ ተደርጓል፡ {dispatch.notes || linkedRecord?.rejectionReason}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-2.5 text-[11px] text-emerald-200 mb-4 flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span>
                            በሃላፊው ጸድቋል፣ ለግምጃ ቤቱም ተሳውቋል — ፕሪንት ማድረግ ይችላሉ!
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons strictly following workflow rules */}
                    <div className="border-t border-slate-800 pt-3 flex flex-wrap items-center justify-end gap-2">
                      {isPolice && dispatch.workflowStatus === 'INCOMING' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const rec = await acknowledgePoliceDispatch(dispatch);
                            onOpenRecord(rec, 'idCard');
                          }}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow hover:bg-emerald-500 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          መቀበልህን አሳውቅና ቀጥታ ፕሪንት አድርግ
                        </button>
                      )}

                      {!isPolice && dispatch.workflowStatus === 'NEEDS_FORM_COMPLETION' && (
                        <button
                          type="button"
                          onClick={() => onCompleteNonPoliceForm(dispatch)}
                          className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:from-amber-400 hover:to-amber-500 cursor-pointer"
                        >
                          <FileEdit className="h-4 w-4" />
                          ፎርም ገብተህ ሙላ እና ፎቶ ጨምር
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      )}

                      {!isPolice && dispatch.workflowStatus === 'SENT_TO_APPROVER' && (
                        <>
                          {linkedRecord && (
                            <button
                              type="button"
                              onClick={() => onOpenRecord(linkedRecord, 'idCard')}
                              className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                            >
                              <IdCard className="h-3.5 w-3.5 text-amber-400" /> የተሞላውን እይ (ፕሪንት ዝግ ነው)
                            </button>
                          )}
                          {user?.role === 'OFFICIAL' && (
                            <button
                              type="button"
                              onClick={onNavigateApprovals}
                              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-500 cursor-pointer"
                            >
                              <ShieldCheck className="h-4 w-4" /> ወደ ማጽደቂያ ገጽ ግባ
                            </button>
                          )}
                        </>
                      )}

                      {canPrintNow && linkedRecord && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenRecord(linkedRecord, 'idCard')}
                            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:from-amber-400 hover:to-amber-500 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            መታወቂያ ቀጥታ ፕሪንት አድርግ
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenRecord(linkedRecord, 'certificate')}
                            className="flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5 text-amber-400" />
                            ሰርቲፊኬት ፕሪንት
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: OUTGOING NOTIFICATIONS LOG BACK TO DEPOT                    */}
      {/* ================================================================== */}
      {activeTab === 'notifications' && (
        <div className="space-y-4">
          {depotNotifications.length === 0 ? (
            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-10 text-center">
              <BellRing className="mx-auto h-12 w-12 text-slate-600 mb-3" />
              <h3 className="text-base font-black text-white">ገና ለግምጃ ቤት የተላከ ማሳወቂያ የለም</h3>
              <p className="mt-1 text-xs text-slate-400">
                የፖሊስ ሪፖርት ሲደርስ፣ ፖሊስ ያልሆነ በሃላፊ ሲጸድቅ ወይም ፕሪንት ሲደረግ ማሳወቂያዎች እዚህ ይመዘገባሉ።
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {depotNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-black border ${
                          notif.eventType === 'RECEIVED_ACKNOWLEDGED'
                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                            : notif.eventType === 'OFFICIAL_APPROVED_READY'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : notif.eventType === 'PRINTED_AND_ISSUED'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : notif.eventType === 'REJECTED_BY_OFFICIAL'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                        }`}
                      >
                        {notif.titleAm}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {notif.dispatchNumber} {notif.idCardNumber ? `• ${notif.idCardNumber}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{notif.messageAm}</p>
                    <p className="text-[10px] text-slate-500">
                      ያሳወቀው፡ {notif.acknowledgedBy} • {new Date(notif.createdAt).toLocaleString('am-ET')}
                    </p>
                  </div>

                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      {notif.webhookDelivered
                        ? 'ለግምጃ ቤት Webhook & Cloud ደርሷል'
                        : 'በደመና ዳታቤዝ ለግምጃ ቤት ተልኳል'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: INTEGRATION SETUP, ENDPOINTS & INCOMING DISPATCH ENTRY      */}
      {/* ================================================================== */}
      {activeTab === 'bridge' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Receive / Send Dispatch Entry Form */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-xl">
            <div className="border-b border-slate-800 pb-3 mb-4">
              <h3 className="text-base font-black text-amber-400 flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                ከግምጃ ቤት የተላከ ሪፖርት መቀበያ / መሞከሪያ
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                የግምጃ ቤቱ ሲስተም ሪፖርት ሲልክ የሚሰራውን ሁለቱን መንገዶች (የፖሊስ ሪፖርት vs ፖሊስ ያልሆነ) እዚህ መሞከር ወይም በቀጥታ መቀበል ይችላሉ
              </p>
            </div>

            <form onSubmit={handleSubmitIncomingEntry} className="space-y-4">
              {/* Category Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  ከግምጃ ቤት የተላከው አካል አይነት *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryCategory('POLICE');
                      setEntryOwnership('የመንግስት');
                    }}
                    className={`rounded-xl p-3 text-xs font-black border text-left transition cursor-pointer ${
                      entryCategory === 'POLICE'
                        ? 'border-blue-500 bg-blue-600/20 text-blue-200 shadow'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <BadgeCheck className="h-4 w-4 text-blue-400" />
                      <span>የፖሊስ ሪፖርት</span>
                    </div>
                    <p className="text-[10px] font-normal text-slate-400 mt-1">
                      ከፖሊስ ዲጂታል መታወቂያ + በግምጃ ቤት ሃላፊ የጸደቀ (ቀጥታ መቀበሉን አሳውቆ ፕሪንት)
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEntryCategory('NON_POLICE');
                      setEntryOwnership('የግል');
                    }}
                    className={`rounded-xl p-3 text-xs font-black border text-left transition cursor-pointer ${
                      entryCategory === 'NON_POLICE'
                        ? 'border-amber-500 bg-amber-600/20 text-amber-200 shadow'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <UserPlus className="h-4 w-4 text-amber-400" />
                      <span>ፖሊስ ያልሆነ</span>
                    </div>
                    <p className="text-[10px] font-normal text-slate-400 mt-1">
                      በራሳቸው መታወቂያ የተላከ (ፎርምና ፎቶ ሞልቶ ለሃላፊ ልኮ ሲጸድቅ ፕሪንት)
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">ሙሉ ስም *</label>
                  <input
                    type="text"
                    required
                    value={entryName}
                    onChange={(e) => setEntryName(e.target.value)}
                    placeholder="ምሳሌ፡ ዳዊት በቀለ ታደሰ"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {entryCategory === 'POLICE' ? (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">የፖሊስ ማዕረግ</label>
                      <input
                        type="text"
                        value={entryRank}
                        onChange={(e) => setEntryRank(e.target.value)}
                        placeholder="ዋና ሳጅን"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">የፖሊስ ዲጂታል መታወቂያ ቁጥር</label>
                      <input
                        type="text"
                        value={entryPoliceDigitalId}
                        onChange={(e) => setEntryPoliceDigitalId(e.target.value)}
                        placeholder="BGRS-POL-0482"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">የራሳቸው መታወቂያ ቁጥር</label>
                    <input
                      type="text"
                      value={entryNationalId}
                      onChange={(e) => setEntryNationalId(e.target.value)}
                      placeholder="አሶ/88412/2016"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">ስልክ ቁጥር</label>
                  <input
                    type="tel"
                    value={entryPhone}
                    onChange={(e) => setEntryPhone(e.target.value)}
                    placeholder="0911223344"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">የመሳሪያ አይነት</label>
                  <select
                    value={entryFirearmType}
                    onChange={(e) => setEntryFirearmType(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="ክላሽንኮቭ (AK-47)">ክላሽንኮቭ (AK-47)</option>
                    <option value="ሽጉጥ (Makarov 9mm)">ሽጉጥ (Makarov 9mm)</option>
                    <option value="ሽጉጥ (Star/Beretta)">ሽጉጥ (Star / Beretta)</option>
                    <option value="ኤም-16 (M-16)">ኤም-16 (M-16)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">ንምራ ቁጥር (Serial) *</label>
                  <input
                    type="text"
                    required
                    value={entrySerial}
                    onChange={(e) => setEntrySerial(e.target.value)}
                    placeholder="AK47-992041-ET"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">የጥይት ብዛት</label>
                  <input
                    type="number"
                    min="0"
                    value={entryBullets}
                    onChange={(e) => setEntryBullets(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">የካርታ ብዛት</label>
                  <input
                    type="number"
                    min="0"
                    value={entryMagazines}
                    onChange={(e) => setEntryMagazines(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">የግምጃ ቤት ሃላፊ ስም</label>
                  <input
                    type="text"
                    value={entryDepotApprover}
                    onChange={(e) => setEntryDepotApprover(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingDispatch}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:bg-amber-400 transition cursor-pointer disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>
                  {entryCategory === 'POLICE'
                    ? 'የፖሊስ ሪፖርት ተቀበል (ቀጥታ አሳውቅና ለፕሪንት ክፈት)'
                    : 'ፖሊስ ያልሆነ ሪፖርት ተቀበል (ወደ ፎርም መሙያ ላክ)'}
                </span>
              </button>
            </form>
          </div>

          {/* Right: API Endpoints, Webhook Callback & Firestore Bridge Settings */}
          <div className="space-y-5">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-xl space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-blue-300 flex items-center gap-2">
                  <Link2 className="h-4 w-4" />
                  የግምጃ ቤት ሲስተም መገናኛ አድራሻዎች (API & Firestore)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  የግምጃ ቤቱ ሲስተም በHTTP REST API ወይም በቀጥታ በCloud Firestore (`fregistry-id-system`) ማገናኘት ይችላል።
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-bold text-slate-300 block mb-1">1. ከግምጃ ቤት ሪፖርት መቀበያ Endpoint (POST):</span>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                    <code className="flex-1 font-mono text-[11px] text-emerald-400 break-all">
                      {incomingApiUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('incoming', incomingApiUrl)}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer flex items-center gap-1"
                    >
                      {copiedKey === 'incoming' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      ኮፒ
                    </button>
                  </div>
                </div>

                <div>
                  <span className="font-bold text-slate-300 block mb-1">2. የግምጃ ቤቱ ሁኔታ መከታተያ (GET):</span>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                    <code className="flex-1 font-mono text-[11px] text-amber-300 break-all">
                      {statusApiUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('status', statusApiUrl)}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer flex items-center gap-1"
                    >
                      {copiedKey === 'status' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      ኮፒ
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-300">
                  <span className="font-bold text-amber-400 block mb-1">Firestore ቀጥታ Collections:</span>
                  <span>
                    • መቀበያ: <code className="text-emerald-400 font-mono">depot_dispatches</code>
                    <br />• ማሳወቂያ መልሶ መላኪያ: <code className="text-blue-400 font-mono">depot_notifications</code>
                  </span>
                </div>
              </div>

              {/* Callback Webhook Config */}
              <form onSubmit={handleSaveBridgeConfig} className="border-t border-slate-800 pt-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    የግምጃ ቤቱ መልስ መቀበያ Webhook URL (ለማሳወቂያ መመለሻ)
                  </label>
                  <input
                    type="url"
                    value={webhookUrlInput}
                    onChange={(e) => setWebhookUrlInput(e.target.value)}
                    placeholder="https://your-depot-system.example.com/api/firearms-notifications"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    የፖሊስ ዲጂታል መታወቂያ ሲስተም አድራሻ (ማጣቀሻ)
                  </label>
                  <input
                    type="text"
                    value={policeIdEndpointInput}
                    onChange={(e) => setPoliceIdEndpointInput(e.target.value)}
                    placeholder="https://police-digital-id.example.com"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAck}
                    onChange={(e) => setAutoAck(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950"
                  />
                  <span>የፖሊስ ሪፖርት ሲደርስ በራስ-ሰር መቀበሉን ለግምጃ ቤት አሳውቅ</span>
                </label>

                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-black text-white hover:bg-blue-500 transition cursor-pointer"
                >
                  የግንኙነት ቅንብር አስቀምጥ
                </button>
              </form>
            </div>

            {/* JSON Schema Examples */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl">
              <details className="group">
                <summary className="flex cursor-pointer items-center justify-between text-xs font-black text-amber-400">
                  <span>የግምጃ ቤት JSON Payload ናሙና (Police vs Non-Police)</span>
                  <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="mt-3 space-y-3 text-[10px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-blue-300">1. የፖሊስ ሪፖርት (POLICE):</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('jsonPolice', samplePoliceJson)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedKey === 'jsonPolice' ? 'ኮፒ ተደርጓል!' : 'ኮፒ'}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-950 p-3 font-mono text-emerald-300 overflow-x-auto border border-slate-800">
                      {samplePoliceJson}
                    </pre>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-amber-300">2. ፖሊስ ያልሆነ (NON_POLICE):</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('jsonCivilian', sampleCivilianJson)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedKey === 'jsonCivilian' ? 'ኮፒ ተደርጓል!' : 'ኮፒ'}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-950 p-3 font-mono text-amber-200 overflow-x-auto border border-slate-800">
                      {sampleCivilianJson}
                    </pre>
                  </div>
                </div>
              </details>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
