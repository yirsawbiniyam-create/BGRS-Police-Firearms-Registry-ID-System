import React, { useState } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { FirearmOwnership, FirearmMechanism, FirearmRegistration, DepotDispatch } from '../types/index.ts';
import { 
  FileText, 
  Camera, 
  Edit3, 
  CheckCircle, 
  Save, 
  ArrowRight, 
  IdCard, 
  Shield, 
  Printer, 
  Sparkles,
  HelpCircle,
  AlertTriangle,
  Warehouse
} from 'lucide-react';
import { PhotoStudioModal } from './PhotoStudioModal.tsx';
import { SignatureModal } from './SignatureModal.tsx';
import { DEFAULT_SAMPLE_PHOTO, DEFAULT_REGISTRAR_SIGNATURE, DEFAULT_APPROVER_SIGNATURE } from '../utils/assets.ts';

interface RegistrationFormProps {
  onSuccess: (savedRecord: FirearmRegistration, targetView: 'idCard' | 'certificate') => void;
  initialData?: FirearmRegistration | null;
  depotDispatch?: DepotDispatch | null;
  onCancel?: () => void;
}

export const RegistrationForm: React.FC<RegistrationFormProps> = ({
  onSuccess,
  initialData,
  depotDispatch,
  onCancel,
}) => {
  const { 
    addRegistration, 
    updateRegistration,
    completeNonPoliceDispatchRegistration,
    getNextIdCardNumber, 
    getNextCertNumber, 
    branding, 
    credentials,
    user,
    records 
  } = useSystem();

  const officialApproverName = credentials.official.fullName?.trim() || 'ኮማንደር መንግስቱ በቀለ';
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const errorBannerRef = React.useRef<HTMLDivElement>(null);

  const showValidationError = (message: string) => {
    setFormError(message);
    setTimeout(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  // Form Fields State
  const [fullName, setFullName] = useState(initialData?.fullName || depotDispatch?.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(initialData?.phoneNumber || depotDispatch?.phoneNumber || '');
  const [region, setRegion] = useState(initialData?.region || depotDispatch?.region || 'ቤኒሻንጉል ጉሙዝ');
  const ZONE_OPTIONS = [
    'አሶሳ ዞን',
    'መተከል ዞን',
    'ከማሽ ዞን',
    'አሶሳ ከተማ አስ/ር',
    'ባምባሲ ከተማ አስ/ር',
    'ግልገል በለስ ከተማ አስ/ር',
    'ከማሽ ከተማ አስ/ር',
    'ማዖ ኮሞ ልዪ ወረዳ',
  ];
  const normalizeZoneOption = (rawZone?: string) => {
    if (!rawZone) return 'አሶሳ ዞን';
    if (rawZone === 'ካማሺ ዞን') return 'ከማሽ ዞን';
    if (rawZone === 'ማኦ ኮሞ ልዩ ወረዳ') return 'ማዖ ኮሞ ልዪ ወረዳ';
    return rawZone;
  };
  const [zone, setZone] = useState(normalizeZoneOption(initialData?.zone || depotDispatch?.zone));
  const [woreda, setWoreda] = useState(initialData?.woreda || depotDispatch?.woreda || 'አሶሳ ከተማ');
  const [kebele, setKebele] = useState(initialData?.kebele || depotDispatch?.kebele || '');
  const [houseNumber, setHouseNumber] = useState(initialData?.houseNumber || depotDispatch?.houseNumber || '');
  const [nationality, setNationality] = useState(initialData?.nationality || depotDispatch?.nationality || 'ኢትዮጵያዊ');
  const [age, setAge] = useState<number | ''>(initialData?.age || depotDispatch?.age || 35);
  const [occupation, setOccupation] = useState(initialData?.occupation || depotDispatch?.occupation || '');
  const [positionRole, setPositionRole] = useState(initialData?.positionRole || depotDispatch?.positionRole || '');
  const [nationalIdNumber, setNationalIdNumber] = useState(initialData?.nationalIdNumber || depotDispatch?.nationalIdNumber || '');
  const [nationalIdIssueDate, setNationalIdIssueDate] = useState(initialData?.nationalIdIssueDate || depotDispatch?.nationalIdIssueDate || '2016-01-10');

  // Firearm Details
  const PRESET_FIREARM_TYPES = [
    'ክላሽንኮቭ (AK-47)',
    'ሽጉጥ (Makarov 9mm)',
    'ሽጉጥ (Star/Beretta)',
    'ስናይፐር (SVD Dragunov)',
    'ኤም-16 (M-16)',
    'ብሬን (Bren Gun)',
  ];
  const initialFirearmType = initialData?.firearmType || depotDispatch?.firearmType || 'ክላሽንኮቭ (AK-47)';
  const isInitialPreset = PRESET_FIREARM_TYPES.includes(initialFirearmType);
  const [firearmTypeOption, setFirearmTypeOption] = useState(
    isInitialPreset ? initialFirearmType : 'ሌላ አይነት'
  );
  const [customFirearmType, setCustomFirearmType] = useState(
    isInitialPreset || initialFirearmType === 'ሌላ አይነት' || initialFirearmType === 'ሌላ'
      ? ''
      : initialFirearmType
  );
  const firearmType = firearmTypeOption === 'ሌላ አይነት' ? customFirearmType.trim() : firearmTypeOption;
  const [serialNumber, setSerialNumber] = useState(initialData?.serialNumber || depotDispatch?.serialNumber || '');
  const [weaponCode, setWeaponCode] = useState(initialData?.weaponCode || depotDispatch?.weaponCode || '');
  const [bulletCount, setBulletCount] = useState<number | ''>(initialData?.bulletCount ?? depotDispatch?.bulletCount ?? 30);
  const [magazineCount, setMagazineCount] = useState<number | ''>(initialData?.magazineCount ?? depotDispatch?.magazineCount ?? 2);
  const [ownership, setOwnership] = useState<FirearmOwnership>(initialData?.ownership || depotDispatch?.ownership || 'የግል');
  const [mechanism, setMechanism] = useState<FirearmMechanism>(initialData?.mechanism || depotDispatch?.mechanism || 'አውቶማቲክ');
  const [countryOfOrigin, setCountryOfOrigin] = useState(initialData?.countryOfOrigin || depotDispatch?.countryOfOrigin || 'ሩሲያ');
  const [manufactureYear, setManufactureYear] = useState(initialData?.manufactureYear || depotDispatch?.manufactureYear || '1990');

  // Dates and Places
  const [registrationPlace, setRegistrationPlace] = useState(initialData?.registrationPlace || 'አሶሳ');
  const [registrationDate, setRegistrationDate] = useState(
    initialData?.registrationDate || new Date().toISOString().split('T')[0]
  );
  const [expiryDate, setExpiryDate] = useState(() => {
    if (initialData?.expiryDate) return initialData.expiryDate;
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().split('T')[0];
  });

  // Media
  const [photoUrl, setPhotoUrl] = useState<string>(initialData?.photoUrl || depotDispatch?.photoUrl || DEFAULT_SAMPLE_PHOTO);
  const [hasAddedCustomPhoto, setHasAddedCustomPhoto] = useState<boolean>(
    Boolean(
      (initialData?.photoUrl && initialData.photoUrl !== DEFAULT_SAMPLE_PHOTO) ||
      (depotDispatch?.photoUrl && depotDispatch.photoUrl !== DEFAULT_SAMPLE_PHOTO) ||
      !depotDispatch
    )
  );
  const [ownerSignature, setOwnerSignature] = useState<string>(initialData?.ownerSignature || depotDispatch?.ownerSignature || '');
  const [registrarSignature, setRegistrarSignature] = useState<string>(
    initialData?.registrarSignature || branding.defaultRegistrarSignature || DEFAULT_REGISTRAR_SIGNATURE
  );
  const [registrarName, setRegistrarName] = useState(
    initialData?.registrarName || user?.fullName || 'ኢንስፔክተር አለሙ ከበደ'
  );
  const [approverName, setApproverName] = useState(() => {
    if (initialData?.customApproverOverride && initialData?.approverName?.trim()) {
      return initialData.approverName.trim();
    }
    if (initialData?.sourceType === 'DEPOT_POLICE' && initialData?.approverName?.trim()) {
      return initialData.approverName.trim();
    }
    return officialApproverName;
  });
  const [approverSignature, setApproverSignature] = useState<string>(
    initialData?.approverSignature || branding.defaultApproverSignature || DEFAULT_APPROVER_SIGNATURE
  );
  const [editableIdCardNumber, setEditableIdCardNumber] = useState(
    initialData?.idCardNumber || ''
  );
  const [editableCertNumber, setEditableCertNumber] = useState(
    initialData?.certNumber || ''
  );

  // Modals
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [signatureTarget, setSignatureTarget] = useState<'owner' | 'registrar' | 'approver' | null>(null);

  // Preview generated next numbers
  const nextIdNum = (initialData ? editableIdCardNumber : '') || initialData?.idCardNumber || getNextIdCardNumber();
  const nextCertNum = (initialData ? editableCertNumber : '') || initialData?.certNumber || getNextCertNumber();
  const isAlreadyApproved = initialData?.status === 'የጸደቀ';
  const isEditingExisting = Boolean(initialData);

  // Check duplicate serial number in existing records (Fraud prevention)
  const trimmedSerial = serialNumber.trim().toLowerCase();
  const duplicateMatch = trimmedSerial ? records.find(r => {
    if (initialData && r.id === initialData.id) return false;
    return r.serialNumber && r.serialNumber.trim().toLowerCase() === trimmedSerial;
  }) : null;

  const isDuplicateSurrendered = duplicateMatch 
    ? (duplicateMatch.status === 'ገቢ የተደረገ' || duplicateMatch.isSurrendered)
    : false;
  
  // If a duplicate is found and NOT surrendered, block registration!
  const isDuplicateBlocked = !!duplicateMatch && !isDuplicateSurrendered;

  const handleDateChange = (newRegDate: string) => {
    setRegistrationDate(newRegDate);
    try {
      const d = new Date(newRegDate);
      d.setFullYear(d.getFullYear() + 1);
      setExpiryDate(d.toISOString().split('T')[0]);
    } catch {
      // fallback
    }
  };

  const handleSubmit = async (e: React.FormEvent, targetAction: 'idCard' | 'certificate') => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    if (!fullName.trim()) {
      showValidationError('እባክዎ የባለመሳሪያውን ሙሉ ስም (Full Name) ያስገቡ!');
      return;
    }
    if (firearmTypeOption === 'ሌላ አይነት' && !customFirearmType.trim()) {
      showValidationError('እባክዎ "ሌላ አይነት" ስለመረጡ የመሳሪያውን አይነት ስም ይጻፉ!');
      return;
    }
    if (!serialNumber.trim()) {
      showValidationError('እባክዎ የመሳሪያውን ንምራ ቁጥር (Serial Number) ያስገቡ!');
      return;
    }
    if (depotDispatch?.recipientCategory === 'NON_POLICE' && !hasAddedCustomPhoto) {
      showValidationError('ፖሊስ ያልሆኑ በግል መታወቂያ የተላኩ ስለሆኑ እባክዎ በቅድሚያ 3x4 ጉርድ ፎቶ ይጨምሩ!');
      setIsPhotoModalOpen(true);
      return;
    }

    // Fraud prevention duplicate check: Cannot register an already actively licensed firearm
    if (isDuplicateBlocked && duplicateMatch) {
      showValidationError(`⚠️ ጥብቅ ማስጠንቀቂያ፡ ይህ የጦር መሳሪያ (ንምራ ቁጥር፡ ${duplicateMatch.serialNumber}) ቀደም ሲል በ${duplicateMatch.fullName} ስም ተመዝግቦ ያለ በመሆኑ ድጋሚ በሌላ ሰው ማውጣት በጥብቅ የተከለከለ ነው! መሳሪያው በፖሊስ ግምጃ ቤት ገቢ እስካልተደረገ ድረስ አዲስ ፈቃድ አይሰጥም፡፡`);
      return;
    }

    setIsSubmitting(true);
    try {
      if (initialData) {
        const shouldResubmitForApproval = initialData.status === 'የተከለከለ';
        const nextStatus = shouldResubmitForApproval ? ('በሂደት ላይ' as const) : initialData.status;
        const resolvedEditedApproverName =
          approverName.trim() || initialData.approverName || initialData.approvedBy || officialApproverName;

        const customApproverSig =
          approverSignature &&
          approverSignature !== DEFAULT_APPROVER_SIGNATURE &&
          approverSignature !== branding.defaultApproverSignature
            ? approverSignature
            : '';

        const customRegistrarSig =
          registrarSignature &&
          registrarSignature !== DEFAULT_REGISTRAR_SIGNATURE &&
          registrarSignature !== branding.defaultRegistrarSignature
            ? registrarSignature
            : '';

        const updatePayload: Partial<FirearmRegistration> = {
          idCardNumber: editableIdCardNumber.trim() || initialData.idCardNumber,
          certNumber: editableCertNumber.trim() || initialData.certNumber,
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
          region,
          zone,
          woreda,
          kebele,
          houseNumber,
          nationality,
          age: Number(age) || 30,
          occupation,
          positionRole,
          nationalIdNumber,
          nationalIdIssueDate,
          firearmType,
          serialNumber: serialNumber.trim(),
          weaponCode,
          bulletCount: Number(bulletCount) || 0,
          magazineCount: Number(magazineCount) || 1,
          ownership,
          mechanism,
          countryOfOrigin,
          manufactureYear,
          registrationPlace,
          registrationDate,
          expiryDate,
          photoUrl,
          ownerSignature,
          registrarName: registrarName.trim() || initialData.registrarName,
          registrarSignature: customRegistrarSig,
          approverName: resolvedEditedApproverName,
          approverSignature: customApproverSig,
          customApproverOverride:
            Boolean(approverName.trim()) && approverName.trim() !== officialApproverName,
          // Keep existing approved status intact when editing an approved record (NO re-approval needed)
          status: nextStatus,
          ...(nextStatus === 'የጸደቀ'
            ? {
                approvedBy: resolvedEditedApproverName,
                approvedAt: initialData.approvedAt || new Date().toISOString(),
              }
            : {}),
          ...(shouldResubmitForApproval ? { status: 'በሂደት ላይ' as const, rejectionReason: '' } : {}),
        };

        await updateRegistration(initialData.id, updatePayload);

        const updated: FirearmRegistration = {
          ...initialData,
          ...updatePayload,
        };
        onSuccess(updated, targetAction);
      } else if (depotDispatch) {
        const saved = await completeNonPoliceDispatchRegistration(depotDispatch.id, {
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
          region,
          zone,
          woreda,
          kebele,
          houseNumber,
          nationality,
          age: Number(age) || 30,
          occupation,
          positionRole,
          nationalIdNumber,
          nationalIdIssueDate,
          firearmType,
          serialNumber: serialNumber.trim(),
          weaponCode,
          bulletCount: Number(bulletCount) || 0,
          magazineCount: Number(magazineCount) || 1,
          ownership,
          mechanism,
          countryOfOrigin,
          manufactureYear,
          registrationPlace,
          registrationDate,
          expiryDate,
          photoUrl,
          ownerSignature: ownerSignature || DEFAULT_REGISTRAR_SIGNATURE,
          registrarName,
          registrarSignature:
            registrarSignature && registrarSignature !== DEFAULT_REGISTRAR_SIGNATURE && registrarSignature !== branding.defaultRegistrarSignature
              ? registrarSignature
              : '',
          approverName: officialApproverName,
          approverSignature: '',
        });
        onSuccess(saved, targetAction);
      } else {
        const saved = await addRegistration({
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
          region,
          zone,
          woreda,
          kebele,
          houseNumber,
          nationality,
          age: Number(age) || 30,
          occupation,
          positionRole,
          nationalIdNumber,
          nationalIdIssueDate,
          firearmType,
          serialNumber: serialNumber.trim(),
          weaponCode,
          bulletCount: Number(bulletCount) || 0,
          magazineCount: Number(magazineCount) || 1,
          ownership,
          mechanism,
          countryOfOrigin,
          manufactureYear,
          registrationPlace,
          registrationDate,
          expiryDate,
          photoUrl,
          ownerSignature: ownerSignature || DEFAULT_REGISTRAR_SIGNATURE,
          registrarName,
          registrarSignature:
            registrarSignature && registrarSignature !== DEFAULT_REGISTRAR_SIGNATURE && registrarSignature !== branding.defaultRegistrarSignature
              ? registrarSignature
              : '',
          approverName: officialApproverName,
          approverSignature: '',
        });
        onSuccess(saved, targetAction);
      }
    } catch (err) {
      console.error('Registration submission error:', err);
      showValidationError('ምዝገባውን በማስቀመጥ ላይ ችግር ተፈጥሯል፤ እባክዎ መረጃውን አረጋግጠው እንደገና ይሞክሩ፡፡');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-xs">
      {depotDispatch && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 shadow-2xs">
          <Warehouse className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-amber-900">
                ከግምጃ ቤት የተላከ (ፖሊስ ያልሆነ — በግል መታወቂያ): {depotDispatch.dispatchNumber}
              </span>
            </div>
            <p className="leading-relaxed text-slate-800">
              ቀጥታ ፕሪንት ከማድረግዎ በፊት ሙሉ መረጃውን እና <b>3x4 ጉርድ ፎቶ</b> ጨምረው ቅጹን በመሙላት ለስራ ሂደት ሃላፊው መላክ አለብዎት። ሃላፊው ሲያጸድቀው ፕሪንት ማድረግ ይችላሉ፣ ለግምጃ ቤቱም በራስ-ሰር ይገለጻል፡፡
            </p>
          </div>
        </div>
      )}
      {/* Already Approved Edit Banner */}
      {isAlreadyApproved && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950 shadow-2xs">
          <CheckCircle className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-black text-emerald-900">
              አስቀድሞ የጸደቀ መዝገብ ማሻሻያ (Approved Record — No Re-Approval Required)
            </p>
            <p className="leading-relaxed text-emerald-900">
              ይህ መታወቂያና ሰርቲፊኬት ቀድሞ የጸደቀ ስለሆነ ስም፣ ፎቶ፣ ፊርማዎችን፣ ቁጥሮችን እና ማንኛውንም መረጃ ማስተካከል ይችላሉ፤ ሲቀመጥ <b>ድጋሚ ማስጸደቅ ሳያስፈልግ በቀጥታ የጸደቀ ሆኖ ይቀጥላል</b>፡፡
            </p>
          </div>
        </div>
      )}

      {/* Header with Title and Sequential Numbers */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-200 pb-5 gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-black text-amber-900 border border-amber-200">
              {initialData ? 'የመዝገብ ማሻሻያ ቅጽ' : 'ይፋዊ መመዝገቢያ ቅጽ'}
            </span>
            <span className="text-xs text-slate-600 font-medium">
              በግለሰቦችና ተቋማት እጅ የሚገኙ የጦር መሳሪያዎች ምዝገባ
            </span>
          </div>
          <h2 className="mt-1.5 text-xl font-black text-slate-900 font-serif">
            {initialData ? 'የጦር መሳሪያ ምዝገባ ማሻሻያ (Edit Everything)' : 'የጦር መሳሪያ ምዝገባ ቅጽ (Firearm Registration Form)'}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {branding.commissionNameAm} • {branding.processNameAm}
          </p>
        </div>

        {/* Sequential Badges (Editable when editing existing record) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-right">
            <div className="text-[10px] font-bold text-blue-900">መታወቂያ ቁጥር</div>
            {initialData ? (
              <input
                type="text"
                value={editableIdCardNumber}
                onChange={(e) => setEditableIdCardNumber(e.target.value)}
                className="mt-0.5 w-32 rounded border border-blue-300 bg-white px-2 py-0.5 font-mono text-xs font-black text-slate-900 tabular-nums focus:border-blue-800 focus:outline-none"
              />
            ) : (
              <div className="font-mono text-xs font-black text-slate-900 tabular-nums">{nextIdNum}</div>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right">
            <div className="text-[10px] font-bold text-slate-600">የምስክር ወረቀት ቁጥር</div>
            {initialData ? (
              <input
                type="text"
                value={editableCertNumber}
                onChange={(e) => setEditableCertNumber(e.target.value)}
                className="mt-0.5 w-32 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs font-black text-slate-900 tabular-nums focus:border-blue-800 focus:outline-none"
              />
            ) : (
              <div className="font-mono text-xs font-black text-slate-900 tabular-nums">{nextCertNum}</div>
            )}
          </div>
        </div>
      </div>

      {formError && (
        <div
          ref={errorBannerRef}
          className="mt-4 flex items-start justify-between gap-3 rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-xs font-bold text-rose-900 shadow-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{formError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFormError(null)}
            className="text-rose-700 hover:text-rose-950 font-black px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <form onSubmit={(e) => handleSubmit(e, 'idCard')} className="mt-6 space-y-6">
        {/* ============================================================== */}
        {/* SECTION 1: REGISTRANT PHOTO & PERSONAL IDENTITY                */}
        {/* ============================================================== */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-900 text-xs font-bold text-white">1</span>
              የባለመሳሪያው ሙሉ መረጃ እና 3x4 ጉርድ ፎቶ
            </h3>
            <span className="text-xs font-semibold text-slate-600">ንጥል 1 - 6</span>
          </div>

          <div className="flex flex-col md:flex-row gap-6">
            {/* Passport Photo Frame & Studio Launcher */}
            <div className="flex flex-col items-center shrink-0">
              <div className={`relative h-36 w-28 overflow-hidden rounded-xl border-2 bg-white p-0.5 shadow-sm ${
                depotDispatch && !hasAddedCustomPhoto
                  ? 'border-rose-500 ring-2 ring-rose-200'
                  : 'border-blue-900/30'
              }`}>
                <img
                  src={photoUrl}
                  alt="Passport 3x4"
                  className="h-full w-full object-cover rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setIsPhotoModalOpen(true)}
                  className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/60 opacity-0 transition hover:opacity-100 text-white cursor-pointer"
                >
                  <Camera className="h-6 w-6 text-amber-300" />
                  <span className="mt-1 text-[10px] font-bold">ፎቶ ቀይር/አንሳ</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsPhotoModalOpen(true)}
                className={`mt-2.5 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer whitespace-nowrap ${
                  depotDispatch && !hasAddedCustomPhoto
                    ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
                    : 'bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100'
                }`}
              >
                <Camera className="h-3.5 w-3.5" /> {depotDispatch && !hasAddedCustomPhoto ? 'ፎቶ ጨምር (ግዴታ *)' : 'ፎቶ ቀይር (3x4)'}
              </button>
              <span className="mt-1.5 text-[10px] text-slate-600 text-center max-w-[130px] leading-tight">
                መታወቂያው ላይ የገባው ፎቶ ሰርቲፊኬቱ ላይም ይገባል
              </span>
            </div>

            {/* Registrant Form Inputs */}
            <div className="grid flex-1 grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  1. ሙሉ ስም (Full Name) *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="የአያት ስም ጨምሮ ሙሉ ስም"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center justify-between">
                  <span>ስልክ ቁጥር (Phone No.) *</span>
                  <span className="text-[10px] text-blue-900 font-bold">የባለመሳሪያው</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="ምሳሌ፡ 0911223344"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  3. ዜግነት (Nationality)
                </label>
                <input
                  type="text"
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  4. ዕድሜ (Age)
                </label>
                <input
                  type="number"
                  min="18"
                  max="100"
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value) || '')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  5. ስራ (Occupation)
                </label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="ምሳሌ፡ አርሶ አደር፣ ነጋዴ፣ ፖሊስ"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  ሃላፊነት (Position / Role)
                </label>
                <input
                  type="text"
                  value={positionRole}
                  onChange={(e) => setPositionRole(e.target.value)}
                  placeholder="ምሳሌ፡ የጥበቃ ሃላፊ፣ የግል"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  6. መታወቂያ ቁጥር (ID Card No.)
                </label>
                <input
                  type="text"
                  value={nationalIdNumber}
                  onChange={(e) => setNationalIdNumber(e.target.value)}
                  placeholder="የቀበሌ ወይም ብሔራዊ መታወቂያ ቁጥር"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  መታወቂያው የተሰጠበት ቀን (ID Issue Date)
                </label>
                <input
                  type="date"
                  value={nationalIdIssueDate}
                  onChange={(e) => setNationalIdIssueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
          </div>

          {/* Detailed Residential Address (ንጥል 2) */}
          <div className="mt-5 border-t border-slate-200 pt-4">
            <label className="block text-xs font-bold text-slate-800 mb-2">
              2. የመኖሪያ አድራሻ (Residential Address)
            </label>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div>
                <span className="text-[11px] font-semibold text-slate-600">ክልል</span>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-600">ዞን</span>
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                >
                  {ZONE_OPTIONS.map((zOpt) => (
                    <option key={zOpt} value={zOpt}>
                      {zOpt}
                    </option>
                  ))}
                  {!ZONE_OPTIONS.includes(zone) && (
                    <option value={zone}>{zone}</option>
                  )}
                </select>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-600">ወረዳ</span>
                <input
                  type="text"
                  value={woreda}
                  onChange={(e) => setWoreda(e.target.value)}
                  placeholder="ወረዳ"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-600">ቀበሌ</span>
                <input
                  type="text"
                  value={kebele}
                  onChange={(e) => setKebele(e.target.value)}
                  placeholder="ቀበሌ 01"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-600">የቤት ቁጥር</span>
                <input
                  type="text"
                  value={houseNumber}
                  onChange={(e) => setHouseNumber(e.target.value)}
                  placeholder="የቤት ቁ."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* SECTION 2: FIREARM TECHNICAL SPECIFICATIONS                    */}
        {/* ============================================================== */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-900 text-xs font-bold text-white">2</span>
              የጦር መሳሪያው ዝርዝር መረጃ (Firearm Specifications)
            </h3>
            <span className="text-xs font-semibold text-slate-600">ንጥል 7 - 10</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                7. የመሳሪያው አይነት (Firearm Type) *
              </label>
              <select
                value={firearmTypeOption}
                onChange={(e) => setFirearmTypeOption(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="ክላሽንኮቭ (AK-47)">ክላሽንኮቭ (AK-47)</option>
                <option value="ሽጉጥ (Makarov 9mm)">ሽጉጥ (Makarov 9mm)</option>
                <option value="ሽጉጥ (Star/Beretta)">ሽጉጥ (Star / Beretta)</option>
                <option value="ስናይፐር (SVD Dragunov)">ስናይፐር (SVD Dragunov)</option>
                <option value="ኤም-16 (M-16)">ኤም-16 (M-16)</option>
                <option value="ብሬን (Bren Gun)">ብሬን (Bren Gun)</option>
                <option value="ሌላ አይነት">ሌላ አይነት (በእጅ ይጻፉ)</option>
              </select>
              {firearmTypeOption === 'ሌላ አይነት' && (
                <div className="mt-2">
                  <label className="block text-[11px] font-bold text-blue-900 mb-1">
                    የመሳሪያውን አይነት እዚህ ይጻፉ *
                  </label>
                  <input
                    type="text"
                    required
                    value={customFirearmType}
                    onChange={(e) => setCustomFirearmType(e.target.value)}
                    placeholder="ለምሳሌ፡ ሽጉጥ (Glock 19) ወይም ካርባይን..."
                    className="w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-sm font-medium text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                ንምራ ቁጥር (Serial Number) *
              </label>
              <input
                type="text"
                required
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="ለምሳሌ፡ AK47-889102"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                መዝገብ ቁጥር (መዝ/ቁ)
              </label>
              <input
                type="text"
                value={weaponCode}
                onChange={(e) => setWeaponCode(e.target.value)}
                placeholder="ለምሳሌ፡ መዝ/ቁ 0422"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                8. የጥይት ብዛት (Bullet Count)
              </label>
              <input
                type="number"
                min="0"
                value={bulletCount}
                onChange={(e) => setBulletCount(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                የካርታ ብዛት (Magazine Count)
              </label>
              <input
                type="number"
                min="0"
                value={magazineCount}
                onChange={(e) => setMagazineCount(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                የመሳሪያው ባለቤትነት (Ownership)
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOwnership('የግል')}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
                    ownership === 'የግል'
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  የግል (Private)
                </button>
                <button
                  type="button"
                  onClick={() => setOwnership('የመንግስት')}
                  className={`flex-1 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
                    ownership === 'የመንግስት'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  የመንግስት (Govt)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                9. የመሳሪያው ይዘት (Mechanism)
              </label>
              <select
                value={mechanism}
                onChange={(e) => setMechanism(e.target.value as FirearmMechanism)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="አውቶማቲክ">አውቶማቲክ (Automatic)</option>
                <option value="ግማሽ አውቶማቲክ">ግማሽ አውቶማቲክ (Semi-Automatic)</option>
                <option value="አንድ በአንድ የሚተኩስ">አንድ በአንድ የሚተኩስ (Bolt/Single)</option>
                <option value="ሌላ">ሌላ (Other)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                10. የተሰራበት ሀገር (Country of Origin)
              </label>
              <input
                type="text"
                value={countryOfOrigin}
                onChange={(e) => setCountryOfOrigin(e.target.value)}
                placeholder="ለምሳሌ፡ ሩሲያ፣ ቻይና፣ ዩጎዝላቪያ"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                የተሰራበት ዓ/ም (Manufacture Year)
              </label>
              <input
                type="text"
                value={manufactureYear}
                onChange={(e) => setManufactureYear(e.target.value)}
                placeholder="ለምሳሌ፡ 1985"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {/* ============================================================== */}
          {/* DUPLICATE SERIAL NUMBER DETECTED (FRAUD PREVENTION & HISTORY) */}
          {/* ============================================================== */}
          {duplicateMatch && (
            <div className="mt-4">
              {isDuplicateBlocked ? (
                <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-5 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-rose-200 pb-3 gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-700 text-white font-black text-base shadow-2xs">
                        ⚠️
                      </span>
                      <div>
                        <h4 className="text-sm font-black text-rose-950">
                          ጥብቅ ማስጠንቀቂያ፡ ይህ የጦር መሳሪያ ቀደም ሲል በሲስተሙ ውስጥ የተመዘገበ ነው!
                        </h4>
                        <p className="text-[11px] text-rose-800">
                          ንምራ ቁጥር፡ <span className="font-mono font-bold text-rose-950 bg-rose-200/70 px-2 py-0.5 rounded">{duplicateMatch.serialNumber}</span>
                        </p>
                      </div>
                    </div>
                    <span className="self-start sm:self-auto rounded-full bg-rose-700 px-3 py-1 text-xs font-black text-white shadow-2xs">
                      ድጋሚ ማውጣት የተከለከለ ነው (Blocked)
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs text-rose-900 leading-relaxed font-semibold">
                    ይህ መሳሪያ በሲስተሙ ውስጥ በሌላ ሰው እጅ በህጋዊ ፈቃድ ላይ የሚገኝ በመሆኑ ድጋሚ ፈቃድ ማውጣት በጥብቅ የተከለከለ ነው! መሳሪያው በፖሊስ ግምጃ ቤት ገቢ እስካልተደረገ ድረስ በሌላ ሰው ስም ሊመዘገብ አይችልም፡፡
                  </p>

                  {/* ቀደም ሲል በማን እንደመዘገበ ሙሉ ፋይል */}
                  <div className="mt-3.5 rounded-xl border border-rose-200 bg-white p-4 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2 mb-3">
                      <span className="text-xs font-black text-blue-900">
                        ቀደም ሲል የተመዘገበበት ሙሉ ፋይል (Original Registered Owner File)
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-500">
                        የመዝገብ መለያ: {duplicateMatch.id}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      {/* Owner Photo */}
                      <div className="flex flex-col items-center shrink-0">
                        <div className="h-28 w-22 overflow-hidden rounded-lg border-2 border-rose-400 bg-slate-100 p-0.5 shadow-2xs">
                          {duplicateMatch.photoUrl ? (
                            <img src={duplicateMatch.photoUrl} alt={duplicateMatch.fullName} className="h-full w-full object-cover rounded" />
                          ) : (
                            <div className="h-full w-full flex items-center justify-center text-xs text-slate-500">ፎቶ የለም</div>
                          )}
                        </div>
                        <span className="text-[10px] font-bold text-slate-600 mt-1">የባለመሳሪያው ፎቶ</span>
                      </div>

                      {/* Details Grid */}
                      <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">1. የባለመሳሪያው ሙሉ ስም፡</span>
                          <span className="font-black text-slate-900 text-sm">{duplicateMatch.fullName}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">ስልክ ቁጥር፡</span>
                          <span className="font-bold text-amber-800 font-mono text-sm">{duplicateMatch.phoneNumber || 'ያልተመዘገበ'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">የመታወቂያ ካርድ ቁጥር፡</span>
                          <span className="font-mono font-bold text-blue-900 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">{duplicateMatch.idCardNumber}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">የምስክር ወረቀት ቁጥር፡</span>
                          <span className="font-mono font-bold text-slate-800">{duplicateMatch.certNumber}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">ብሔራዊ መታወቂያ ቁጥር፡</span>
                          <span className="font-mono text-slate-700">{duplicateMatch.nationalIdNumber}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">የመኖሪያ አድራሻ፡</span>
                          <span className="text-slate-800">{duplicateMatch.region}፣ {duplicateMatch.zone}፣ {duplicateMatch.woreda}፣ ቀበሌ {duplicateMatch.kebele}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">የመሳሪያው አይነትና መዝገብ ቁጥር፡</span>
                          <span className="font-semibold text-slate-900">{duplicateMatch.firearmType} ({duplicateMatch.weaponCode || 'መዝገብ ቁጥር የለውም'})</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">የጥይትና ካርት ብዛት፡</span>
                          <span className="font-semibold text-emerald-800">{duplicateMatch.bulletCount} ጥይት • {duplicateMatch.magazineCount} ካርት</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10.5px]">የተመዘገበበት ቀንና ሁኔታ፡</span>
                          <span className="font-bold text-slate-900">{duplicateMatch.registrationDate} ({duplicateMatch.status})</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-700 text-white font-black text-base shadow-2xs shrink-0">
                      ✓
                    </span>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-black text-emerald-950">
                          ይህ የጦር መሳሪያ ቀደም ሲል ገቢ የተደረገ (Surrendered) ስለሆነ በአዲስ መልክ ማውጣት ይቻላል!
                        </h4>
                        <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                          ገቢ የተደረገ መሳሪያ (Re-issuable)
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-emerald-900">
                        የጦር መሳሪያ ንምራ ቁጥር <b>{duplicateMatch.serialNumber}</b> ቀደም ሲል በ<b>{duplicateMatch.fullName}</b> ስም ተመዝግቦ የነበረ ቢሆንም፣ በምክንያት፡ <b>"{duplicateMatch.surrenderReason || 'በፖሊስ ግምጃ ቤት ገቢ ተደርጓል'}"</b> በ<b>{duplicateMatch.depotLocation || 'ዋና ግምጃ ቤት'}</b> ገቢ ተደርጓል፡፡ አሁን በአዲስ መልክ ማውጣትና አዲስ ፈቃድ መስጠት ይቻላል፡፡
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ============================================================== */}
        {/* SECTION 3: SIGNATURES, LOCATION & DATES                        */}
        {/* ============================================================== */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
          <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-900 text-xs font-bold text-white">3</span>
              ፊርማዎች፣ የተመዘገበበት ቦታ እና የአገልግሎት ማብቂያ ቀን
            </h3>
            <span className="text-xs font-semibold text-slate-600">የአንድ አመት አገልግሎት</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                የተመዘገበበት ቦታ (Registration Location)
              </label>
              <input
                type="text"
                value={registrationPlace}
                onChange={(e) => setRegistrationPlace(e.target.value)}
                placeholder="አሶሳ"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                የተመዘገበበት ቀን (Registration Date)
              </label>
              <input
                type="date"
                value={registrationDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-amber-900 mb-1">
                የሚያበቃበት / የሚታደስበት ቀን (Expiry Date - 1 Year)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm font-bold text-amber-950 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Owner Signature Launcher */}
            <div className="md:col-span-1 rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="block text-xs font-bold text-slate-800 mb-2">
                የባለመሳሪያው ዲጂታል ፊርማ (Owner)
              </span>
              <div className="flex items-center gap-2.5">
                <div className="h-14 w-28 overflow-hidden rounded-lg border border-slate-300 bg-white flex items-center justify-center p-1">
                  {ownerSignature ? (
                    <img src={ownerSignature} alt="Owner Signature" className="max-h-full max-w-full object-contain contrast-125" />
                  ) : (
                    <span className="text-[10px] text-slate-400 italic">ያልተፈረመ</span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setSignatureTarget('owner')}
                    className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> ፈርም / ቀይር
                  </button>
                </div>
              </div>
            </div>

            {/* Registrar Signature Launcher (የመዝጋቢው ፊርማ) */}
            <div className="md:col-span-1 rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="block text-xs font-bold text-slate-800 mb-2">
                የመዝጋቢው ዲጂታል ፊርማ (Registrar)
              </span>
              <div className="flex items-center gap-2.5">
                <div className="h-14 w-28 overflow-hidden rounded-lg border border-slate-300 bg-white flex items-center justify-center p-1">
                  {registrarSignature ? (
                    <img src={registrarSignature} alt="Registrar Signature" className="max-h-full max-w-full object-contain contrast-125" />
                  ) : (
                    <span className="text-[10px] text-slate-400 italic">ያልተፈረመ</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSignatureTarget('registrar')}
                  className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="h-3.5 w-3.5" /> ፈርም / ቀይር
                </button>
              </div>
            </div>

            {/* Registrar Name */}
            <div className="md:col-span-1 rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="block text-xs font-bold text-slate-800 mb-1">
                የመዝጋቢ ባለስልጣን ስም
              </span>
              <input
                type="text"
                value={registrarName}
                onChange={(e) => setRegistrarName(e.target.value)}
                placeholder="ኢንስፔክተር አለሙ ከበደ"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
              />
              <span className="mt-1.5 block text-[10.5px] text-slate-500">
                የኮሚሽኑ ማህተም እና ፍቃድ በሲስተሙ አውቶማቲክ ይተገበራል
              </span>
            </div>

            {/* Approver Name & Signature (Editable especially when editing existing/approved records) */}
            <div className="md:col-span-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div>
                <span className="block text-xs font-bold text-blue-950 mb-1">
                  የሚያጸድቀው / ያጸደቀው የስራ ሂደት ሃላፊ ስም (Approver Name)
                </span>
                <input
                  type="text"
                  value={approverName}
                  onChange={(e) => setApproverName(e.target.value)}
                  placeholder={officialApproverName}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-800 focus:outline-none"
                />
                <span className="mt-1 block text-[10.5px] text-slate-600">
                  በመታወቂያው እና በሰርቲፊኬቱ ላይ የሚወጣው የሃላፊው ስም
                </span>
              </div>

              <div>
                <span className="block text-xs font-bold text-blue-950 mb-1.5">
                  የሃላፊው ዲጂታል ፊርማ (Approver Signature)
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="h-14 w-32 overflow-hidden rounded-lg border border-slate-300 bg-white flex items-center justify-center p-1">
                    {approverSignature ? (
                      <img src={approverSignature} alt="Approver Signature" className="max-h-full max-w-full object-contain contrast-125" />
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">ያልተፈረመ</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSignatureTarget('approver')}
                    className="flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-50 cursor-pointer whitespace-nowrap shadow-2xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> የሃላፊ ፊርማ ቀይር
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproverSignature(branding.defaultApproverSignature || DEFAULT_APPROVER_SIGNATURE)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    ነባሩን መልስ
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* SUBMISSION & IMMEDIATE NEXT STEP BUTTONS                       */}
        {/* ============================================================== */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-t border-slate-200 pt-5">
          <div className="text-xs font-semibold text-slate-700 flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full shrink-0 ${isAlreadyApproved ? 'bg-emerald-600' : 'bg-amber-600'}`}></span>
            {isAlreadyApproved ? (
              <span className="text-emerald-900 font-bold">
                ይህ መዝገብ አስቀድሞ የጸደቀ ስለሆነ ለውጦች ሲቀመጡ ድጋሚ ማጽደቅ ሳያስፈልግ በቀጥታ የጸደቀ ሆኖ ይቀጥላል፡፡
              </span>
            ) : isEditingExisting && initialData?.status === 'በሂደት ላይ' ? (
              <span>
                ለውጦቹ ተቀምጠው ለስራ ሂደት ሃላፊው (<b className="text-blue-950">{approverName || officialApproverName}</b>) ማጽደቂያ እንደቀረቡ ይቆያሉ፡፡
              </span>
            ) : (
              <span>
                አድሚኑ መዝግቦ ወደ ስራ ሂደት ሃላፊው (<b className="text-blue-950">{officialApproverName}</b>) ይልካል፤ ሃላፊው ካጸደቀው በኋላ ብቻ ፕሪንት ይደረጋል፡፡
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 w-full md:w-auto">
            {onCancel && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onCancel}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                ተመለስ
              </button>
            )}

            {/* Submit & Open ID Card */}
            <button
              type="button"
              disabled={isDuplicateBlocked || isSubmitting}
              onClick={(e) => handleSubmit(e, 'idCard')}
              title={
                isDuplicateBlocked
                  ? `ይህ መሳሪያ (${duplicateMatch?.serialNumber}) ቀደም ሲል በ${duplicateMatch?.fullName} ስም ተመዝግቦ ያለ በመሆኑ አዲስ ፈቃድ ማውጣት አይቻልም!`
                  : isAlreadyApproved
                  ? 'ለውጡን አስቀምጥ (ድጋሚ ማጽደቅ ሳያስፈልግ)'
                  : 'መዝግበህ ወደ ሃላፊው ላክ'
              }
              className={`flex flex-1 md:flex-none items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold shadow-xs transition active:scale-[0.98] whitespace-nowrap ${
                isDuplicateBlocked || isSubmitting
                  ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
                  : isAlreadyApproved
                  ? 'bg-emerald-700 text-white hover:bg-emerald-600 cursor-pointer'
                  : 'bg-blue-900 text-white hover:bg-blue-800 cursor-pointer'
              }`}
            >
              <IdCard className="h-4 w-4 text-amber-300" />
              {isSubmitting
                ? 'በማስቀመጥ ላይ...'
                : isDuplicateBlocked
                ? 'መሳሪያው ቀደም ሲል ተመዝግቧል (የተከለከለ)'
                : isAlreadyApproved
                ? 'ለውጡን አስቀምጥና መታወቂያ እይ'
                : isEditingExisting && initialData?.status === 'በሂደት ላይ'
                ? 'ለውጡን አስቀምጥና መታወቂያ እይ'
                : 'መዝግበህ ወደ ሃላፊው ላክ (Send to Approver)'}
            </button>

            {/* Submit & Open Certificate */}
            <button
              type="button"
              disabled={isDuplicateBlocked || isSubmitting}
              onClick={(e) => handleSubmit(e, 'certificate')}
              title={
                isDuplicateBlocked
                  ? `ይህ መሳሪያ (${duplicateMatch?.serialNumber}) ቀደም ሲል በ${duplicateMatch?.fullName} ስም ተመዝግቦ ያለ በመሆኑ አዲስ ፈቃድ ማውጣት አይቻልም!`
                  : isAlreadyApproved
                  ? 'ለውጡን አስቀምጥና ሰርቲፊኬት እይ'
                  : 'ወደ ሃላፊው ላክና ሰርቲፊኬት እይ'
              }
              className={`flex flex-1 md:flex-none items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold border transition active:scale-[0.98] whitespace-nowrap ${
                isDuplicateBlocked || isSubmitting
                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50 cursor-pointer shadow-2xs'
              }`}
            >
              <FileText className="h-4 w-4 text-blue-900" />
              {isSubmitting
                ? 'በማስቀመጥ ላይ...'
                : isAlreadyApproved || (isEditingExisting && initialData?.status === 'በሂደት ላይ')
                ? 'ለውጡን አስቀምጥና ሰርቲፊኬት እይ'
                : 'ወደ ሃላፊው ላክና ሰርቲፊኬት እይ'}
            </button>
          </div>
        </div>
      </form>

      {/* Modals */}
      <PhotoStudioModal
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        onPhotoSelected={(newPhoto) => {
          setPhotoUrl(newPhoto);
          setHasAddedCustomPhoto(true);
        }}
        currentPhoto={photoUrl}
      />

      <SignatureModal
        isOpen={signatureTarget !== null}
        onClose={() => setSignatureTarget(null)}
        title={
          signatureTarget === 'registrar'
            ? 'የመዝጋቢው ባለስልጣን ዲጂታል ፊርማ (Registrar Signature)'
            : signatureTarget === 'approver'
            ? 'የስራ ሂደት ሃላፊው ዲጂታል ፊርማ (Approver Signature)'
            : 'የባለመሳሪያው ዲጂታል ፊርማ (Owner Signature)'
        }
        onSignatureSaved={(sig) => {
          if (signatureTarget === 'registrar') {
            setRegistrarSignature(sig);
          } else if (signatureTarget === 'approver') {
            setApproverSignature(sig);
          } else {
            setOwnerSignature(sig);
          }
          setSignatureTarget(null);
        }}
      />
    </div>
  );
};
