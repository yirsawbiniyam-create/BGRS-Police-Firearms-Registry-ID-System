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
  const [entryCustomFirearmType, setEntryCustomFirearmType] = useState('');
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
      setFeedbackBanner('እባክዎ ሙሉ ስም እና የመሳሪያውን ንምራ ቁጥር (Serial Number) ያስገቡ!');
      return;
    }
    if (entryFirearmType === 'ሌላ አይነት' && !entryCustomFirearmType.trim()) {
      setFeedbackBanner('እባክዎ "ሌላ አይነት" ስለመረጡ የመሳሪያውን አይነት ይጻፉ!');
      return;
    }

    const resolvedEntryFirearmType =
      entryFirearmType === 'ሌላ አይነት' ? entryCustomFirearmType.trim() : entryFirearmType;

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
        firearmType: resolvedEntryFirearmType,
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
      setEntryCustomFirearmType('');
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
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-200">
                <Radio className="h-3.5 w-3.5 text-emerald-700" />
                ቀጥታ የግምጃ ቤት እና የፖሊስ ዲጂታል መታወቂያ ግንኙነት
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                Depot ↔ Police Digital ID ↔ Permit System
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-black text-slate-900 font-serif tracking-wide">
              የግምጃ ቤት ሪፖርት መቀበያ እና ማሳወቂያ ማዕከል
            </h1>
            <p className="mt-1 text-xs text-slate-600 max-w-3xl leading-relaxed">
              ከግምጃ ቤት ሲስተም የሚላኩ ሪፖርቶችን በሁለት መስመር ያስተናግዳል፦ <b className="text-slate-900">1) የፖሊስ ሪፖርት</b> (በፖሊስ ዲጂታል መታወቂያና በግምጃ ቤት ሃላፊ የጸደቀ) ሲደርስ ወዲያውኑ መቀበሉን ለግምጃ ቤት አሳውቆ <b className="text-slate-900">ቀጥታ ፕሪንት</b> ያደርጋል፤ <b className="text-slate-900">2) ፖሊስ ያልሆኑ</b> በግል መታወቂያ ሲላኩ በቅድሚያ <b className="text-slate-900">ፎርምና ፎቶ ተሞልቶ ለሃላፊው ቀርቦ ሲጸድቅ</b> ብቻ ፕሪንት ተደርጎ ለግምጃ ቤት ይገለጻል፡፡
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('bridge')}
            className="flex items-center gap-2 self-start lg:self-auto rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-black text-white shadow-xs hover:bg-blue-800 transition cursor-pointer whitespace-nowrap"
          >
            <Link2 className="h-4 w-4" />
            <span>ከግምጃ ቤት ሪፖርት ላክ / API አገናኝ</span>
          </button>
        </div>

        {/* 3-Node Connected Flow Strip */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-blue-900">
              <span>የፖሊስ ሪፖርት (ቀጥታ ፕሪንት)</span>
              <BadgeCheck className="h-4 w-4 text-blue-800" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-blue-950 font-mono tabular-nums">{policeReadyCount}</div>
            <p className="text-[11px] text-slate-600 mt-0.5">በግምጃ ቤት ሃላፊ የጸደቁ • መቀበሉ ተሳውቋል</p>
          </div>

          <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-amber-900">
              <span>ፖሊስ ያልሆኑ (ፎርምና ፎቶ ይጠብቃሉ)</span>
              <FileEdit className="h-4 w-4 text-amber-700" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-amber-900 font-mono tabular-nums">{nonPoliceNeedsFormCount}</div>
            <p className="text-[11px] text-slate-600 mt-0.5">ከፕሪንት በፊት ፎርምና ፎቶ መሙላት ግዴታ ነው</p>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
              <span>የሃላፊ ማጽደቅ የሚጠብቁ</span>
              <Clock className="h-4 w-4 text-indigo-700" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-indigo-950 font-mono tabular-nums">{pendingOfficialCount}</div>
            <p className="text-[11px] text-slate-600 mt-0.5">ፎርሙ ተሞልቶ ወደ ሃላፊው የቀረቡ</p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
              <span>ለግምጃ ቤት የተላኩ ማሳወቂያዎች</span>
              <BellRing className="h-4 w-4 text-emerald-700" />
            </div>
            <div className="mt-1.5 text-2xl font-black text-emerald-800 font-mono tabular-nums">{depotNotifications.length}</div>
            <p className="text-[11px] text-slate-600 mt-0.5">የመድረስ፣ የማጽደቅ እና የፕሪንት ማረጋገጫዎች</p>
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button onClick={() => setFeedbackBanner(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer font-bold">
            ✕
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'inbox'
              ? 'bg-blue-900 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Warehouse className="h-4 w-4" />
          <span>ከግምጃ ቤት የደረሱ ሪፖርቶች ({depotDispatches.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'notifications'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Send className="h-4 w-4" />
          <span>ለግምጃ ቤት የተላኩ ማሳወቂያዎች ({depotNotifications.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bridge')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'bridge'
              ? 'bg-blue-900 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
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
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-200/75 p-1 border border-slate-200">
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
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    filterCategory === tab.id
                      ? 'bg-white text-blue-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredDispatches.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <Warehouse className="mx-auto h-12 w-12 text-slate-400 mb-3" />
              <h3 className="text-base font-black text-slate-900">ከግምጃ ቤት የደረሰ ሪፖርት የለም</h3>
              <p className="mt-1 text-xs text-slate-600 max-w-md mx-auto">
                የግምጃ ቤት ሲስተም ሪፖርት ሲልክ እዚህ ወዲያውኑ ይታያል። ከግምጃ ቤት ጋር ለማገናኘት ወይም ሪፖርት ለመቀበል «የግምጃ ቤት API ማገናኛ እና መቀበያ» የሚለውን ይክፈቱ።
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('bridge')}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-black text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap shadow-xs"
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
                    className={`rounded-2xl border bg-white p-5 shadow-xs flex flex-col justify-between transition ${
                      isPolice
                        ? 'border-blue-200'
                        : dispatch.workflowStatus === 'NEEDS_FORM_COMPLETION'
                        ? 'border-amber-300'
                        : 'border-slate-200'
                    }`}
                  >
                    <div>
                      {/* Top Classification Banner */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black border ${
                              isPolice
                                ? 'bg-blue-50 text-blue-900 border-blue-200'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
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

                        <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                          {dispatch.dispatchNumber}
                        </span>
                      </div>

                      {/* Person & Weapon Info */}
                      <div className="flex items-start gap-3.5 mb-3">
                        <div className="h-14 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-slate-100 flex items-center justify-center">
                          {linkedRecord?.photoUrl || dispatch.photoUrl ? (
                            <img
                              src={linkedRecord?.photoUrl || dispatch.photoUrl}
                              alt={dispatch.fullName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-amber-800 text-center font-bold px-1">
                              ፎቶ ይፈልጋል
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="text-base font-black text-slate-900 leading-tight">
                            {isPolice && dispatch.policeRank ? `${dispatch.policeRank} ` : ''}
                            {dispatch.fullName}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {isPolice
                              ? `ፖሊስ መታወቂያ፡ ${dispatch.policeDigitalId || dispatch.nationalIdNumber}`
                              : `የግል/ቀበሌ መታወቂያ፡ ${dispatch.nationalIdNumber || 'በግል መታወቂያ'}`}
                            {dispatch.phoneNumber ? ` • ስልክ፡ ${dispatch.phoneNumber}` : ''}
                          </p>
                          <p className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                            የግምጃ ቤት ሃላፊ፡ {dispatch.depotApproverName}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs mb-4">
                        <div>
                          <span className="text-[10px] text-slate-500 block font-semibold">የመሳሪያ አይነት፡</span>
                          <span className="font-bold text-slate-900">{dispatch.firearmType}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-semibold">ንምራ ቁጥር (Serial)፡</span>
                          <span className="font-mono font-bold text-slate-900">{dispatch.serialNumber}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-semibold">ጥይት / ካርታ፡</span>
                          <span className="font-semibold text-emerald-800 tabular-nums">
                            {dispatch.bulletCount} ጥይት • {dispatch.magazineCount} ካርታ
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block font-semibold">የመታወቂያ ቁጥር፡</span>
                          <span className="font-mono font-bold text-blue-900">
                            {linkedRecord?.idCardNumber || 'ፎርም ሲሞላ ይሰጣል'}
                          </span>
                        </div>
                      </div>

                      {/* Workflow State Banner */}
                      {isPolice ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900 mb-4 flex items-center gap-2 font-medium">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                          <span>
                            {dispatch.workflowStatus === 'PRINTED_AND_ISSUED'
                              ? 'መቀበሉ ለግምጃ ቤት ተሳውቋል • ፕሪንት ተደርጎ ተሰጥቷል'
                              : 'የግምጃ ቤቱ ሃላፊ ስላጸደቀው መቀበልዎ ለግምጃ ቤት ተሳውቋል — ቀጥታ ፕሪንት ማድረግ ይችላሉ!'}
                          </span>
                        </div>
                      ) : dispatch.workflowStatus === 'NEEDS_FORM_COMPLETION' ? (
                        <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950 mb-4 flex items-center gap-2 font-medium">
                          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                          <span>
                            ፖሊስ ያልሆኑ በግል መታወቂያ ስለተላኩ <b>ቀጥታ ፕሪንት አይቻልም!</b> በቅድሚያ ፎርም ገብተው ፎቶ ጨምረው ይሙሉና ለሃላፊው ይላኩ።
                          </span>
                        </div>
                      ) : dispatch.workflowStatus === 'SENT_TO_APPROVER' ? (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-2.5 text-[11px] text-indigo-950 mb-4 flex items-center gap-2 font-medium">
                          <Lock className="h-4 w-4 text-indigo-700 shrink-0" />
                          <span>
                            ፎርምና ፎቶ ተሞልቶ ለሃላፊው ተልኳል — የስራ ሂደት ሃላፊው ሲያጸድቀው ፕሪንት ይከፈታል፣ ለግምጃ ቤትም ይገለጻል!
                          </span>
                        </div>
                      ) : dispatch.workflowStatus === 'REJECTED' ? (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-900 mb-4 font-medium">
                          በሃላፊው ተመልሷል / ውድቅ ተደርጓል፡ {dispatch.notes || linkedRecord?.rejectionReason}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900 mb-4 flex items-center gap-2 font-medium">
                          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                          <span>
                            በሃላፊው ጸድቋል፣ ለግምጃ ቤቱም ተሳውቋል — ፕሪንት ማድረግ ይችላሉ!
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons strictly following workflow rules */}
                    <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-end gap-2">
                      {isPolice && dispatch.workflowStatus === 'INCOMING' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const rec = await acknowledgePoliceDispatch(dispatch);
                            onOpenRecord(rec, 'idCard');
                          }}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-emerald-600 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="h-3.5 w-3.5" />
                          መቀበልህን አሳውቅና ቀጥታ ፕሪንት አድርግ
                        </button>
                      )}

                      {!isPolice && dispatch.workflowStatus === 'NEEDS_FORM_COMPLETION' && (
                        <button
                          type="button"
                          onClick={() => onCompleteNonPoliceForm(dispatch)}
                          className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-black text-white shadow-xs hover:bg-blue-800 cursor-pointer whitespace-nowrap"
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
                              className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                            >
                              <IdCard className="h-3.5 w-3.5 text-blue-900" /> የተሞላውን እይ (ፕሪንት ዝግ ነው)
                            </button>
                          )}
                          {user?.role === 'OFFICIAL' && (
                            <button
                              type="button"
                              onClick={onNavigateApprovals}
                              className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-black text-white hover:bg-emerald-600 cursor-pointer whitespace-nowrap"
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
                            className="flex items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            መታወቂያ ቀጥታ ፕሪንት አድርግ
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenRecord(linkedRecord, 'certificate')}
                            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                          >
                            <FileText className="h-3.5 w-3.5 text-blue-900" />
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
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <BellRing className="mx-auto h-12 w-12 text-slate-400 mb-3" />
              <h3 className="text-base font-black text-slate-900">ገና ለግምጃ ቤት የተላከ ማሳወቂያ የለም</h3>
              <p className="mt-1 text-xs text-slate-600">
                የፖሊስ ሪፖርት ሲደርስ፣ ፖሊስ ያልሆነ በሃላፊ ሲጸድቅ ወይም ፕሪንት ሲደረግ ማሳወቂያዎች እዚህ ይመዘገባሉ።
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {depotNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-black border ${
                          notif.eventType === 'RECEIVED_ACKNOWLEDGED'
                            ? 'bg-blue-50 text-blue-900 border-blue-200'
                            : notif.eventType === 'OFFICIAL_APPROVED_READY'
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : notif.eventType === 'PRINTED_AND_ISSUED'
                            ? 'bg-amber-50 text-amber-900 border-amber-300'
                            : notif.eventType === 'REJECTED_BY_OFFICIAL'
                            ? 'bg-rose-50 text-rose-900 border-rose-200'
                            : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                        }`}
                      >
                        {notif.titleAm}
                      </span>
                      <span className="font-mono text-[10px] text-slate-600">
                        {notif.dispatchNumber} {notif.idCardNumber ? `• ${notif.idCardNumber}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 leading-relaxed">{notif.messageAm}</p>
                    <p className="text-[10px] text-slate-500">
                      ያሳወቀው፡ {notif.acknowledgedBy} • {new Date(notif.createdAt).toLocaleString('am-ET')}
                    </p>
                  </div>

                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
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
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-black text-blue-950 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-800" />
                ከግምጃ ቤት የተላከ ሪፖርት መቀበያ / መሞከሪያ
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                የግምጃ ቤቱ ሲስተም ሪፖርት ሲልክ የሚሰራውን ሁለቱን መንገዶች (የፖሊስ ሪፖርት vs ፖሊስ ያልሆነ) እዚህ መሞከር ወይም በቀጥታ መቀበል ይችላሉ
              </p>
            </div>

            <form onSubmit={handleSubmitIncomingEntry} className="space-y-4">
              {/* Category Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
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
                        ? 'border-blue-800 bg-blue-50 text-blue-950 shadow-2xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <BadgeCheck className="h-4 w-4 text-blue-800" />
                      <span>የፖሊስ ሪፖርት</span>
                    </div>
                    <p className="text-[10px] font-normal text-slate-600 mt-1">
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
                        ? 'border-amber-600 bg-amber-50 text-amber-950 shadow-2xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <UserPlus className="h-4 w-4 text-amber-700" />
                      <span>ፖሊስ ያልሆነ</span>
                    </div>
                    <p className="text-[10px] font-normal text-slate-600 mt-1">
                      በራሳቸው መታወቂያ የተላከ (ፎርምና ፎቶ ሞልቶ ለሃላፊ ልኮ ሲጸድቅ ፕሪንት)
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 mb-1">ሙሉ ስም *</label>
                  <input
                    type="text"
                    required
                    value={entryName}
                    onChange={(e) => setEntryName(e.target.value)}
                    placeholder="ምሳሌ፡ ዳዊት በቀለ ታደሰ"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {entryCategory === 'POLICE' ? (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">የፖሊስ ማዕረግ</label>
                      <input
                        type="text"
                        value={entryRank}
                        onChange={(e) => setEntryRank(e.target.value)}
                        placeholder="ዋና ሳጅን"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">የፖሊስ ዲጂታል መታወቂያ ቁጥር</label>
                      <input
                        type="text"
                        value={entryPoliceDigitalId}
                        onChange={(e) => setEntryPoliceDigitalId(e.target.value)}
                        placeholder="BGRS-POL-0482"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">የራሳቸው መታወቂያ ቁጥር</label>
                    <input
                      type="text"
                      value={entryNationalId}
                      onChange={(e) => setEntryNationalId(e.target.value)}
                      placeholder="አሶ/88412/2016"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">ስልክ ቁጥር</label>
                  <input
                    type="tel"
                    value={entryPhone}
                    onChange={(e) => setEntryPhone(e.target.value)}
                    placeholder="0911223344"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">የመሳሪያ አይነት</label>
                  <select
                    value={entryFirearmType}
                    onChange={(e) => setEntryFirearmType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="ክላሽንኮቭ (AK-47)">ክላሽንኮቭ (AK-47)</option>
                    <option value="ሽጉጥ (Makarov 9mm)">ሽጉጥ (Makarov 9mm)</option>
                    <option value="ሽጉጥ (Star/Beretta)">ሽጉጥ (Star / Beretta)</option>
                    <option value="ኤም-16 (M-16)">ኤም-16 (M-16)</option>
                    <option value="ሌላ አይነት">ሌላ አይነት (በእጅ ይጻፉ)</option>
                  </select>
                  {entryFirearmType === 'ሌላ አይነት' && (
                    <input
                      type="text"
                      required
                      value={entryCustomFirearmType}
                      onChange={(e) => setEntryCustomFirearmType(e.target.value)}
                      placeholder="የመሳሪያውን አይነት እዚህ ይጻፉ..."
                      className="mt-2 w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">ንምራ ቁጥር (Serial) *</label>
                  <input
                    type="text"
                    required
                    value={entrySerial}
                    onChange={(e) => setEntrySerial(e.target.value)}
                    placeholder="AK47-992041-ET"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">የጥይት ብዛት</label>
                  <input
                    type="number"
                    min="0"
                    value={entryBullets}
                    onChange={(e) => setEntryBullets(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">የካርታ ብዛት</label>
                  <input
                    type="number"
                    min="0"
                    value={entryMagazines}
                    onChange={(e) => setEntryMagazines(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 mb-1">የግምጃ ቤት ሃላፊ ስም</label>
                  <input
                    type="text"
                    value={entryDepotApprover}
                    onChange={(e) => setEntryDepotApprover(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingDispatch}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-900 py-2.5 text-xs font-black text-white shadow-xs hover:bg-blue-800 transition cursor-pointer disabled:opacity-50"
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
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-200 pb-3">
                <h3 className="text-base font-black text-blue-950 flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-blue-800" />
                  የግምጃ ቤት ሲስተም መገናኛ አድራሻዎች (API & Firestore)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  የግምጃ ቤቱ ሲስተም በHTTP REST API ወይም በቀጥታ በCloud Firestore (`fregistry-id-system`) ማገናኘት ይችላል።
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-bold text-slate-800 block mb-1">1. ከግምጃ ቤት ሪፖርት መቀበያ Endpoint (POST):</span>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 p-2.5">
                    <code className="flex-1 font-mono text-[11px] text-emerald-900 break-all">
                      {incomingApiUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('incoming', incomingApiUrl)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      {copiedKey === 'incoming' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                      ኮፒ
                    </button>
                  </div>
                </div>

                <div>
                  <span className="font-bold text-slate-800 block mb-1">2. የግምጃ ቤቱ ሁኔታ መከታተያ (GET):</span>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 p-2.5">
                    <code className="flex-1 font-mono text-[11px] text-blue-900 break-all">
                      {statusApiUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('status', statusApiUrl)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      {copiedKey === 'status' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                      ኮፒ
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700">
                  <span className="font-bold text-slate-900 block mb-1">Firestore ቀጥታ Collections:</span>
                  <span>
                    • መቀበያ: <code className="text-emerald-800 font-mono font-semibold">depot_dispatches</code>
                    <br />• ማሳወቂያ መልሶ መላኪያ: <code className="text-blue-900 font-mono font-semibold">depot_notifications</code>
                  </span>
                </div>
              </div>

              {/* Callback Webhook Config */}
              <form onSubmit={handleSaveBridgeConfig} className="border-t border-slate-200 pt-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    የግምጃ ቤቱ መልስ መቀበያ Webhook URL (ለማሳወቂያ መመለሻ)
                  </label>
                  <input
                    type="url"
                    value={webhookUrlInput}
                    onChange={(e) => setWebhookUrlInput(e.target.value)}
                    placeholder="https://your-depot-system.example.com/api/firearms-notifications"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    የፖሊስ ዲጂታል መታወቂያ ሲስተም አድራሻ (ማጣቀሻ)
                  </label>
                  <input
                    type="text"
                    value={policeIdEndpointInput}
                    onChange={(e) => setPoliceIdEndpointInput(e.target.value)}
                    placeholder="https://police-digital-id.example.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={autoAck}
                    onChange={(e) => setAutoAck(e.target.checked)}
                    className="rounded border-slate-300 text-blue-900 focus:ring-blue-800"
                  />
                  <span>የፖሊስ ሪፖርት ሲደርስ በራስ-ሰር መቀበሉን ለግምጃ ቤት አሳውቅ</span>
                </label>

                <button
                  type="submit"
                  className="rounded-xl bg-blue-900 px-5 py-2 text-xs font-black text-white hover:bg-blue-800 transition cursor-pointer shadow-xs"
                >
                  የግንኙነት ቅንብር አስቀምጥ
                </button>
              </form>
            </div>

            {/* JSON Schema Examples */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <details className="group">
                <summary className="flex cursor-pointer items-center justify-between text-xs font-black text-blue-950">
                  <span>የግምጃ ቤት JSON Payload ናሙና (Police vs Non-Police)</span>
                  <span className="text-[10px] text-slate-500 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="mt-3 space-y-3 text-[10px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-blue-900">1. የፖሊስ ሪፖርት (POLICE):</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('jsonPolice', samplePoliceJson)}
                        className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                      >
                        {copiedKey === 'jsonPolice' ? 'ኮፒ ተደርጓል!' : 'ኮፒ'}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-100 p-3 font-mono text-emerald-900 overflow-x-auto border border-slate-200">
                      {samplePoliceJson}
                    </pre>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-amber-900">2. ፖሊስ ያልሆነ (NON_POLICE):</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('jsonCivilian', sampleCivilianJson)}
                        className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                      >
                        {copiedKey === 'jsonCivilian' ? 'ኮፒ ተደርጓል!' : 'ኮፒ'}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-100 p-3 font-mono text-slate-900 overflow-x-auto border border-slate-200">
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
