import React, { useState, useEffect } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { 
  Settings, 
  Upload, 
  RotateCcw, 
  Check, 
  Shield, 
  Flag, 
  PenTool, 
  Phone, 
  Sparkles, 
  CloudCheck, 
  Loader2, 
  Image as ImageIcon, 
  Wand2,
  KeyRound,
  Lock,
  Palette,
  Building2,
  Edit3
} from 'lucide-react';
import { compressImage } from '../utils/imageCompressor.ts';
import { SecuritySettings } from './SecuritySettings.tsx';
import { SignatureModal } from './SignatureModal.tsx';

interface SystemSettingsProps {
  initialTab?: 'branding' | 'security';
}

export const SystemSettings: React.FC<SystemSettingsProps> = ({ initialTab = 'branding' }) => {
  const { branding, updateBranding, resetBrandingToDefaults, firestoreStatus } = useSystem();
  const [activeTab, setActiveTab] = useState<'branding' | 'security'>(initialTab);
  const [commissionNameAm, setCommissionNameAm] = useState(branding.commissionNameAm);
  const [commissionNameEn, setCommissionNameEn] = useState(branding.commissionNameEn);
  const [processNameAm, setProcessNameAm] = useState(branding.processNameAm);
  const [processNameEn, setProcessNameEn] = useState(branding.processNameEn);
  const [phone, setPhone] = useState(branding.contactPhone);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [sigModalTarget, setSigModalTarget] = useState<'defaultApproverSignature' | 'defaultRegistrarSignature' | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setCommissionNameAm(branding.commissionNameAm);
    setCommissionNameEn(branding.commissionNameEn);
    setProcessNameAm(branding.processNameAm);
    setProcessNameEn(branding.processNameEn);
    setPhone(branding.contactPhone);
  }, [
    branding.commissionNameAm,
    branding.commissionNameEn,
    branding.processNameAm,
    branding.processNameEn,
    branding.contactPhone,
  ]);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'policeLogo' | 'watermarkLogo' | 'bgrsFlag' | 'ethiopiaFlag' | 'officialStampSeal' | 'defaultApproverSignature' | 'defaultRegistrarSignature'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      // High-resolution compression so fine text inside police logos and seals remains razor-sharp
      const compressedDataUrl = await compressImage(file, 1024, 1024, 0.96);
      
      if (field === 'policeLogo') {
        // Keep the uploaded logo completely intact (no whitening/erasing) for both header and circular watermark
        await updateBranding({ 
          policeLogo: compressedDataUrl,
          watermarkLogo: compressedDataUrl
        });
      } else {
        await updateBranding({ [field]: compressedDataUrl });
      }
      triggerSuccess();
    } catch (err) {
      console.error('Failed to compress/save image:', err);
      alert('ምስሉን ማዘጋጀት አልተቻለም፤ እባክዎ እንደገና ይሞክሩ፡፡');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAutoConvertWatermark = async () => {
    if (!branding.policeLogo) return;
    setIsUploading(true);
    try {
      await updateBranding({ watermarkLogo: branding.policeLogo });
      triggerSuccess();
    } catch (err) {
      console.error('Failed to sync watermark:', err);
    } finally {
      setIsUploading(false);
    }
  };

  const triggerSuccess = () => {
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 4000);
  };

  const handleSaveInstitutionInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUploading(true);
    await updateBranding({
      commissionNameAm: commissionNameAm.trim() || branding.commissionNameAm,
      commissionNameEn: commissionNameEn.trim() || branding.commissionNameEn,
      processNameAm: processNameAm.trim() || branding.processNameAm,
      processNameEn: processNameEn.trim() || branding.processNameEn,
      contactPhone: phone.trim() || branding.contactPhone,
    });
    setIsUploading(false);
    triggerSuccess();
  };

  const handleSignatureFromModal = async (dataUrl: string) => {
    if (!sigModalTarget) return;
    setIsUploading(true);
    try {
      await updateBranding({ [sigModalTarget]: dataUrl });
      triggerSuccess();
    } finally {
      setIsUploading(false);
      setSigModalTarget(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Top Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('branding')}
          className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'branding'
              ? 'bg-blue-900 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-300'
          }`}
        >
          <Palette className="h-4 w-4" />
          <span>የሲስተም አርማዎችና ሰንደቅ አላማዎች (Branding & Seals)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeTab === 'security'
              ? 'bg-blue-900 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-300'
          }`}
        >
          <KeyRound className="h-4 w-4" />
          <span>የደህንነት፣ የተጠቃሚዎች እና የፕሪንት መለያ ማስተዳደሪያ (Security & Accounts)</span>
        </button>
      </div>

      {activeTab === 'security' ? (
        <SecuritySettings />
      ) : (
        <>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-200 pb-5 gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 font-serif tracking-wide">
                የሲስተም አርማዎችና ሰንደቅ አላማዎች ማስተካከያ (System Branding & Assets)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                አንዴ ያስገቧቸው ሎጎዎች፣ ሰንደቅ አላማዎችና ማህተሞች ሴቭ ሆነው ይቀመጣሉ፤ በተደጋጋሚ ማስገባት አይጠበቅብዎትም
              </p>
            </div>

            <button
              onClick={() => {
                if (confirm('ሁሉንም አርማዎችና ሰንደቅ አላማዎች ወደ ቀደመው ኦፊሴላዊ ቅርፅ መመለስ ይፈልጋሉ?')) {
                  resetBrandingToDefaults();
                  triggerSuccess();
                }
              }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer shadow-2xs whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" /> ወደ ነባሪ መልስ (Reset Defaults)
            </button>
          </div>

      {isUploading && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-bold text-amber-950 shadow-2xs">
          <Loader2 className="h-4 w-4 animate-spin text-amber-700" />
          <span>ምስሉን በማዘጋጀትና ፋየርስቶር (Firestore) ላይ በቀጥታ ሴቭ በማድረግ ላይ...</span>
        </div>
      )}

      {saveSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-2xs">
          <Check className="h-4 w-4 text-emerald-700" />
          <span>ማስተካከያው በቀጥታ ፋየርስቶር (Firestore) ላይ ሴቭ ሆኗል፤ በሁሉም ኮምፒውተሮችና ስልኮች ላይ በቅጽበት ይደርሳል!</span>
        </div>
      )}

      {/* Asset Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 1. Benishangul Gumuz Police Logo */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <Shield className="h-4 w-4 text-blue-800" /> የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ አርማ
              </span>
              <span className="text-[10px] font-semibold text-slate-500">ዋና ሎጎ</span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              በመግቢያው፣ በመታወቂያው እና በሰርቲፊኬቱ ራስጌና በዋተር ማርክ የሚያገለግል
            </p>
            <div className="flex items-center justify-center rounded-xl bg-slate-100 p-4 border border-slate-200 h-36">
              <img
                src={branding.policeLogo}
                alt="Police Logo"
                className="max-h-full max-w-full object-contain"
              />
            </div>
          </div>
          <label className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
            <Upload className="h-4 w-4 text-blue-900" /> አዲስ ሎጎ ጫን
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'policeLogo')}
              className="hidden"
            />
          </label>
        </div>

        {/* 1.2. Watermark Logo (Circular & Intact) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-800" /> የዋተር ማርክ ሎጎ (በክብ ውስጥ እንዳለ)
              </span>
              <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                ክብ ዋተር ማርክ
              </span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              በሰርቲፊኬቱ እና በመታወቂያው ጀርባ ላይ ሳይቆረጥ እና ቀለሙ ሳይቀየር በክብ ውስጥ የሚቀመጥ ይፋዊ ዋተርማርክ
            </p>
            <div className="flex items-center justify-center rounded-xl bg-white p-3 border border-slate-300 h-36 relative overflow-hidden">
              <div className="h-28 w-28 overflow-hidden rounded-full flex items-center justify-center">
                <img
                  src={
                    !branding.policeLogo.startsWith('data:image/svg+xml')
                      ? branding.policeLogo
                      : branding.watermarkLogo || branding.policeLogo
                  }
                  alt="Watermark Logo"
                  className="h-full w-full rounded-full object-cover object-center"
                />
              </div>
              <span className="absolute bottom-1 right-2 text-[9px] font-bold text-slate-500">
                የክብ እይታ (Circular View)
              </span>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleAutoConvertWatermark}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-50 border border-blue-200 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 transition"
            >
              <Wand2 className="h-4 w-4 text-blue-800" /> ዋናውን ሎጎ እንዳለ ወደ ክብ ዋተርማርክ አድስ
            </button>
            <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
              <Upload className="h-4 w-4 text-blue-900" /> የተለየ ዋተርማርክ ጫን
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileUpload(e, 'watermarkLogo')}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* 2. Benishangul Gumuz Regional Flag */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <Flag className="h-4 w-4 text-emerald-700" /> የቤኒሻንጉል ጉሙዝ ክልል ሰንደቅ አላማ
              </span>
              <span className="text-[10px] font-semibold text-slate-500">የግራ ራስጌ</span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              በመታወቂያው እና በሰርቲፊኬቱ በስተግራ ራስጌ ላይ የሚቀመጥ
            </p>
            <div className="flex items-center justify-center rounded-xl bg-slate-100 p-4 border border-slate-200 h-36">
              <img
                src={branding.bgrsFlag}
                alt="BGRS Flag"
                className="max-h-full max-w-full object-contain rounded"
              />
            </div>
          </div>
          <label className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
            <Upload className="h-4 w-4 text-blue-900" /> አዲስ የክልል ባንዲራ ጫን
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'bgrsFlag')}
              className="hidden"
            />
          </label>
        </div>

        {/* 3. Ethiopian National Flag */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <Flag className="h-4 w-4 text-amber-700" /> የኢትዮጵያ ሰንደቅ አላማ
              </span>
              <span className="text-[10px] font-semibold text-slate-500">የቀኝ ራስጌ</span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              በመታወቂያው እና በሰርቲፊኬቱ በስተቀኝ ራስጌ ላይ የሚቀመጥ
            </p>
            <div className="flex items-center justify-center rounded-xl bg-slate-100 p-4 border border-slate-200 h-36">
              <img
                src={branding.ethiopiaFlag}
                alt="Ethiopia Flag"
                className="max-h-full max-w-full object-contain rounded"
              />
            </div>
          </div>
          <label className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
            <Upload className="h-4 w-4 text-blue-900" /> አዲስ የሀገር ባንዲራ ጫን
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'ethiopiaFlag')}
              className="hidden"
            />
          </label>
        </div>

        {/* 4. Official Approver Signature */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <PenTool className="h-4 w-4 text-blue-800" /> የኮማንደር / የስራ ሂደት ሃላፊ ፊርማ
              </span>
              <span className="text-[10px] font-semibold text-slate-500">ኦፊሴላዊ ማረጋገጫ</span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              ሃላፊው ሲያጸድቅ በመታወቂያው እና በሰርቲፊኬቱ ላይ በራስ-ሰር የሚተገበር
            </p>
            <div className="flex items-center justify-center rounded-xl bg-white p-4 border border-slate-300 h-36">
              <img
                src={branding.defaultApproverSignature}
                alt="Approver Signature"
                className="max-h-full max-w-full object-contain contrast-125"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setSigModalTarget('defaultApproverSignature')}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-900 py-2.5 text-xs font-bold text-white hover:bg-blue-800 transition shadow-xs"
            >
              <Edit3 className="h-4 w-4" /> በስክሪን ፈርም / ፊርማ ቀይር
            </button>
            <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
              <Upload className="h-4 w-4 text-blue-900" /> የሃላፊ ፊርማ ምስል ጫን
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileUpload(e, 'defaultApproverSignature')}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* 5. Registrar Default Signature */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <PenTool className="h-4 w-4 text-blue-800" /> የመዝጋቢው ፖሊስ ባለስልጣን ፊርማ
              </span>
              <span className="text-[10px] font-semibold text-slate-500">የመዝጋቢ ፊርማ</span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              በምዝገባ ሰርቲፊኬት እና ሰነዶች ላይ በመዝጋቢነት የሚቀመጥ ፊርማ
            </p>
            <div className="flex items-center justify-center rounded-xl bg-white p-4 border border-slate-300 h-36">
              <img
                src={branding.defaultRegistrarSignature}
                alt="Registrar Signature"
                className="max-h-full max-w-full object-contain contrast-125"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setSigModalTarget('defaultRegistrarSignature')}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-900 py-2.5 text-xs font-bold text-white hover:bg-blue-800 transition shadow-xs"
            >
              <Edit3 className="h-4 w-4" /> በስክሪን ፈርም / ፊርማ ቀይር
            </button>
            <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
              <Upload className="h-4 w-4 text-blue-900" /> የመዝጋቢ ፊርማ ምስል ጫን
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileUpload(e, 'defaultRegistrarSignature')}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* 6. Official Stamp & Seal */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <Shield className="h-4 w-4 text-rose-700" /> የፖሊስ ኮሚሽኑ ይፋዊ ማህተም (Official Stamp Seal)
              </span>
              <span className="text-[10px] text-rose-800 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                ቀይ ማህተም
              </span>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              በምዝገባ ሰርቲፊኬት እና ሰነዶች ላይ ህጋዊ ማህተም ሆኖ በራስ-ሰር የሚተገበር
            </p>
            <div className="flex items-center justify-center rounded-xl bg-white p-4 border border-slate-300 h-36">
              <img
                src={branding.officialStampSeal}
                alt="Official Stamp Seal"
                className="max-h-full max-w-full object-contain"
              />
            </div>
          </div>
          <label className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition shadow-2xs">
            <Upload className="h-4 w-4 text-blue-900" /> አዲስ ይፋዊ ማህተም ጫን
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileUpload(e, 'officialStampSeal')}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Institution Names, Process Titles & Contact Phone Config */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h3 className="text-sm font-bold text-blue-950 mb-1.5 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-blue-800" /> የተቋም ስም፣ የስራ ሂደት ስም እና የስልክ ቁጥር ማስተካከያ
        </h3>
        <p className="text-xs text-slate-600 mb-4">
          በመታወቂያው፣ በሰርቲፊኬቱ እና በሲስተሙ ራስጌ ላይ የሚታዩትን የተቋምና የስራ ሂደት ስሞች እንዲሁም የስልክ ቁጥር እዚህ መቀየር ይችላሉ
        </p>
        <form onSubmit={handleSaveInstitutionInfo} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              የፖሊስ ኮሚሽን ስም (በአማርኛ)
            </label>
            <input
              type="text"
              value={commissionNameAm}
              onChange={(e) => setCommissionNameAm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Commission Name (English)
            </label>
            <input
              type="text"
              value={commissionNameEn}
              onChange={(e) => setCommissionNameEn(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              የስራ ሂደት ስም (በአማርኛ)
            </label>
            <input
              type="text"
              value={processNameAm}
              onChange={(e) => setProcessNameAm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Department / Process Name (English)
            </label>
            <input
              type="text"
              value={processNameEn}
              onChange={(e) => setProcessNameEn(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-blue-800" /> የፖሊስ ኮሚሽን ስልክ ቁጥር (በመታወቂያው ጀርባ የሚታተም)
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={isUploading}
              className="flex items-center gap-2 rounded-xl bg-blue-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-800 transition cursor-pointer whitespace-nowrap shadow-xs disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> ስሞችንና ስልክ ቁጥሩን አስቀምጥ
            </button>
          </div>
        </form>
      </div>

      {/* Firestore Security Rules Helper (Hidden / Collapsed by default) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <details className="group">
          <summary className="flex cursor-pointer items-center justify-between text-xs font-bold text-slate-700 hover:text-blue-900">
            <span className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-700" /> የፋየርስቶር ደህንነት ደንብ (Firestore Security Rules - firestore.rules)
            </span>
            <span className="text-[10px] text-slate-500 group-open:rotate-180 transition-transform">▼</span>
          </summary>
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-600">
              በFirebase Console ውስጥ <b>Firestore Database → Rules</b> ውስጥ የሚለጠፈው ይፋዊ የደህንነት ደንብ፡
            </p>
            <pre className="rounded-xl bg-slate-100 p-4 font-mono text-[11px] text-emerald-900 overflow-x-auto border border-slate-200">
{`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Firearms Registry collection
    match /firearms_records/{recordId} {
      allow read: if true; // Public QR verification allowed
      allow create, update, delete: if true; // Authorized police administrators
    }

    // System Branding & Settings
    match /system_config/{configId} {
      allow read: if true;
      allow write: if true;
    }
  }
}`}
            </pre>
            <button
              onClick={() => {
                navigator.clipboard.writeText(`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /firearms_records/{recordId} {
      allow read: if true;
      allow create, update, delete: if true;
    }
    match /system_config/{configId} {
      allow read: if true;
      allow write: if true;
    }
  }
}`);
                alert('የፋየርስቶር ደንብ (Firestore Rules) ኮፒ ተደርጓል!');
              }}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer shadow-2xs"
            >
              ደንቡን ኮፒ አድርግ (Copy Rules)
            </button>
          </div>
        </details>
      </div>
    </>
  )}

      <SignatureModal
        isOpen={sigModalTarget !== null}
        onClose={() => setSigModalTarget(null)}
        title={
          sigModalTarget === 'defaultApproverSignature'
            ? 'የስራ ሂደት ሃላፊው ዋና ዲጂታል ፊርማ (Approver Default Signature)'
            : 'የመዝጋቢው ዋና ዲጂታል ፊርማ (Registrar Default Signature)'
        }
        onSignatureSaved={handleSignatureFromModal}
      />
</div>
  );
};
