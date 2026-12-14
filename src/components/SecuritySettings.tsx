import React, { useState, useEffect } from 'react';
import { useSystem } from '../context/SystemContext.tsx';
import { 
  Shield, 
  Lock, 
  KeyRound, 
  User, 
  Check, 
  AlertCircle, 
  AlertTriangle, 
  RotateCcw, 
  Loader2, 
  ShieldCheck, 
  Eye, 
  EyeOff, 
  Fingerprint,
  CheckCircle2,
  LockKeyhole,
  Printer,
  UserPlus,
  Trash2,
  Power
} from 'lucide-react';

export const SecuritySettings: React.FC = () => {
  const { 
    user, 
    credentials, 
    updateAdminCredentials, 
    updateOfficialCredentials, 
    createPrinterAccount,
    updatePrinterAccount,
    deletePrinterAccount,
    resetCredentialsToDefault 
  } = useSystem();

  // Admin Form State
  const [adminUsername, setAdminUsername] = useState(credentials.admin.username);
  const [adminCurrentPass, setAdminCurrentPass] = useState('');
  const [adminNewPass, setAdminNewPass] = useState('');
  const [adminConfirmPass, setAdminConfirmPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminMessage, setAdminMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Official Form State
  const [officialUsername, setOfficialUsername] = useState(credentials.official.username);
  const [officialFullName, setOfficialFullName] = useState(credentials.official.fullName);
  const [officialTitle, setOfficialTitle] = useState(credentials.official.title);
  const [officialNewPass, setOfficialNewPass] = useState('');
  const [officialConfirmPass, setOfficialConfirmPass] = useState('');
  const [showOfficialPass, setShowOfficialPass] = useState(false);
  const [officialLoading, setOfficialLoading] = useState(false);
  const [officialMessage, setOfficialMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setAdminUsername(credentials.admin.username);
  }, [credentials.admin.username]);

  useEffect(() => {
    setOfficialUsername(credentials.official.username);
    setOfficialFullName(credentials.official.fullName);
    setOfficialTitle(credentials.official.title);
  }, [credentials.official.username, credentials.official.fullName, credentials.official.title]);

  // Reset Modal
  const [isResetting, setIsResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  // Print-Only Operator Creation State
  const [printerUsername, setPrinterUsername] = useState('');
  const [printerFullName, setPrinterFullName] = useState('');
  const [printerTitle, setPrinterTitle] = useState('የመታወቂያ እና ሰርቲፊኬት ፕሪንት ኦፕሬተር');
  const [printerPassword, setPrinterPassword] = useState('');
  const [printerConfirmPass, setPrinterConfirmPass] = useState('');
  const [showPrinterPass, setShowPrinterPass] = useState(false);
  const [printerLoading, setPrinterLoading] = useState(false);
  const [printerMessage, setPrinterMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Print-Only Operator Inline Password Reset State
  const [editingPrinterId, setEditingPrinterId] = useState<string | null>(null);
  const [editPrinterNewPass, setEditPrinterNewPass] = useState('');
  const [editPrinterLoading, setEditPrinterLoading] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  // Calculate password strength
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-slate-700' };
    let score = 0;
    if (pass.length >= 6) score++;
    if (pass.length >= 8) score++;
    if (/[0-9]/.test(pass)) score++;
    if (/[a-z]/.test(pass) && /[A-Z]/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;

    if (score <= 2) return { score: 1, label: 'ደካማ (Weak)', color: 'bg-rose-500' };
    if (score <= 3) return { score: 2, label: 'መካከለኛ (Medium)', color: 'bg-amber-500' };
    return { score: 3, label: 'እጅግ ጠንካራ (Strong)', color: 'bg-emerald-500' };
  };

  const adminPassStrength = getPasswordStrength(adminNewPass);
  const officialPassStrength = getPasswordStrength(officialNewPass);
  const printerPassStrength = getPasswordStrength(printerPassword);

  // Handle Admin Credentials Update
  const handleUpdateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMessage(null);

    if (!adminUsername.trim()) {
      setAdminMessage({ type: 'error', text: 'እባክዎ ትክክለኛ የአድሚን የተጠቃሚ ስም (Username) ያስገቡ!' });
      return;
    }

    if (!adminCurrentPass) {
      setAdminMessage({ type: 'error', text: 'ለውጡን ለማስቀመጥ አሁን የሚጠቀሙበትን የይለፍ ቃል (Current Password) ማስገባት ግዴታ ነው!' });
      return;
    }

    if (adminNewPass) {
      if (adminNewPass.length < 6) {
        setAdminMessage({ type: 'error', text: 'አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' });
        return;
      }
      if (adminNewPass !== adminConfirmPass) {
        setAdminMessage({ type: 'error', text: 'አዲሱ የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም!' });
        return;
      }
    }

    setAdminLoading(true);
    try {
      const res = await updateAdminCredentials(
        adminUsername,
        adminCurrentPass,
        adminNewPass || undefined
      );

      if (res.success) {
        setAdminMessage({ type: 'success', text: res.message });
        setAdminCurrentPass('');
        setAdminNewPass('');
        setAdminConfirmPass('');
      } else {
        setAdminMessage({ type: 'error', text: res.message });
      }
    } catch {
      setAdminMessage({ type: 'error', text: 'የአድሚን መረጃ ሲቀየር ስህተት ተፈጥሯል፤ እባክዎ እንደገና ይሞክሩ፡፡' });
    } finally {
      setAdminLoading(false);
    }
  };

  // Handle Official Credentials Update
  const handleUpdateOfficial = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfficialMessage(null);

    if (!officialUsername.trim()) {
      setOfficialMessage({ type: 'error', text: 'እባክዎ የሃላፊውን ትክክለኛ የተጠቃሚ ስም (Username) ያስገቡ!' });
      return;
    }

    if (officialNewPass) {
      if (officialNewPass.length < 6) {
        setOfficialMessage({ type: 'error', text: 'አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' });
        return;
      }
      if (officialNewPass !== officialConfirmPass) {
        setOfficialMessage({ type: 'error', text: 'የተረጋገጠው የይለፍ ቃል አይመሳሰልም!' });
        return;
      }
    }

    setOfficialLoading(true);
    try {
      const res = await updateOfficialCredentials(
        officialUsername,
        officialNewPass || undefined,
        officialFullName,
        officialTitle
      );

      if (res.success) {
        setOfficialMessage({ type: 'success', text: res.message });
        setOfficialNewPass('');
        setOfficialConfirmPass('');
      } else {
        setOfficialMessage({ type: 'error', text: res.message });
      }
    } catch {
      setOfficialMessage({ type: 'error', text: 'የሃላፊው መረጃ ሲቀየር ስህተት ተፈጥሯል፤ እባክዎ እንደገና ይሞክሩ፡፡' });
    } finally {
      setOfficialLoading(false);
    }
  };

  // Handle Create Print-Only Operator
  const handleCreatePrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrinterMessage(null);

    if (!printerUsername.trim() || !printerFullName.trim()) {
      setPrinterMessage({ type: 'error', text: 'እባክዎ የፕሪንት ኦፕሬተሩን ሙሉ ስም እና የተጠቃሚ ስም (Username) ያስገቡ!' });
      return;
    }

    if (printerPassword.length < 6) {
      setPrinterMessage({ type: 'error', text: 'የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' });
      return;
    }

    if (printerPassword !== printerConfirmPass) {
      setPrinterMessage({ type: 'error', text: 'የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም!' });
      return;
    }

    setPrinterLoading(true);
    try {
      const res = await createPrinterAccount(
        printerUsername,
        printerPassword,
        printerFullName,
        printerTitle
      );
      if (res.success) {
        setPrinterMessage({ type: 'success', text: res.message });
        setPrinterUsername('');
        setPrinterFullName('');
        setPrinterPassword('');
        setPrinterConfirmPass('');
      } else {
        setPrinterMessage({ type: 'error', text: res.message });
      }
    } catch {
      setPrinterMessage({ type: 'error', text: 'የፕሪንት ኦፕሬተር መለያ ሲከፈት ስህተት ተፈጥሯል፤ እባክዎ እንደገና ይሞክሩ፡፡' });
    } finally {
      setPrinterLoading(false);
    }
  };

  const handleTogglePrinterActive = async (printerId: string, currentActive: boolean) => {
    setPrinterMessage(null);
    const res = await updatePrinterAccount(printerId, { active: !currentActive });
    setPrinterMessage({ type: res.success ? 'success' : 'error', text: res.message });
  };

  const handleResetPrinterPass = async (printerId: string) => {
    if (editPrinterNewPass.trim().length < 6) {
      setPrinterMessage({ type: 'error', text: 'አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት ሊኖሩት ይገባል!' });
      return;
    }
    setEditPrinterLoading(true);
    try {
      const res = await updatePrinterAccount(printerId, { newPassword: editPrinterNewPass });
      setPrinterMessage({ type: res.success ? 'success' : 'error', text: res.message });
      if (res.success) {
        setEditingPrinterId(null);
        setEditPrinterNewPass('');
      }
    } finally {
      setEditPrinterLoading(false);
    }
  };

  const handleDeletePrinter = async (printerId: string, username: string) => {
    if (!confirm(`የፕሪንት ኦፕሬተር መለያ «${username}» በእርግጥ ይሰረዝ?`)) {
      return;
    }
    const res = await deletePrinterAccount(printerId);
    setPrinterMessage({ type: res.success ? 'success' : 'error', text: res.message });
  };

  // Handle Factory Reset
  const handleResetDefaults = async () => {
    if (!confirm('ሁሉንም የተጠቃሚ ስሞች እና የይለፍ ቃሎች ወደ ነባሪው የመነሻ መረጃ (admin / Admin@1234 እና admin2026 / Admin@2026) መመለስ ይፈልጋሉ?')) {
      return;
    }
    setIsResetting(true);
    try {
      const res = await resetCredentialsToDefault();
      setResetMessage(res.message);
      setAdminUsername('admin');
      setOfficialUsername('admin2026');
      setOfficialFullName('ኮማንደር መንግስቱ በቀለ');
      setOfficialTitle('የወንጀል መከላከል የስራ ሂደት ሃላፊ');
      setTimeout(() => setResetMessage(null), 5000);
    } catch {
      alert('የይለፍ ቃል ዳግም ማስጀመር አልተሳካም፡፡');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Non-Admin Notice */}
      {!isAdmin && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-950 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" />
          <span>
            ማሳሰቢያ፡ የተጠቃሚ ስሞችን እና የይለፍ ቃሎችን መቀየር የሚችለው <b>ዋናው የመረጃ እና ምዝገባ አድሚን (Super Admin)</b> ብቻ ነው፡፡
          </span>
        </div>
      )}

      {/* Global Reset Notification */}
      {resetMessage && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 flex items-center gap-2.5">
          <Check className="h-5 w-5 text-emerald-700" />
          <span>{resetMessage}</span>
        </div>
      )}

      {/* Grid: Admin Credentials Card & Official Credentials Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ========================================================= */}
        {/* CARD 1: MAIN ADMIN USERNAME & PASSWORD                    */}
        {/* ========================================================= */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 font-serif">
                    1. የዋና አድሚን መለያ እና የይለፍ ቃል (Admin Account)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    አድሚኑ የራሱን የተጠቃሚ ስም እና የይለፍ ቃል ይቀይራል
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-200 whitespace-nowrap">
                ዋና አድሚን
              </span>
            </div>

            {/* Current Account Details Tag */}
            <div className="mb-4 rounded-xl bg-slate-50 p-3 border border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">አሁን ያለው የአድሚን ዩዘርኔም፡</span>
              <span className="font-mono font-bold text-blue-950 bg-white px-2.5 py-1 rounded border border-slate-300">
                {credentials.admin.username}
              </span>
            </div>

            {adminMessage && (
              <div className={`mb-4 flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
                adminMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}>
                {adminMessage.type === 'success' ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
                )}
                <span>{adminMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUpdateAdmin} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  አዲስ የአድሚን የተጠቃሚ ስም (New Username) *
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1 flex items-center justify-between">
                  <span>አሁን የሚጠቀሙበት የይለፍ ቃል (Current Password) *</span>
                  <span className="text-[10px] text-blue-900">ለደህንነት ማረጋገጫ</span>
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    disabled={!isAdmin}
                    value={adminCurrentPass}
                    onChange={(e) => setAdminCurrentPass(e.target.value)}
                    placeholder="አሁን ያለዎትን የይለፍ ቃል ያስገቡ"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass(!showAdminPass)}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showAdminPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  አዲስ የይለፍ ቃል (New Password - ባዶ ከተተወ አይቀየርም)
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    disabled={!isAdmin}
                    value={adminNewPass}
                    onChange={(e) => setAdminNewPass(e.target.value)}
                    placeholder="አዲስ የይለፍ ቃል (ቢያንስ 6 ፊደላት)"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
                {adminNewPass && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-200 overflow-hidden">
                      <div className={`h-full ${adminPassStrength.color}`} style={{ width: `${(adminPassStrength.score / 3) * 100}%` }}></div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-600">{adminPassStrength.label}</span>
                  </div>
                )}
              </div>

              {adminNewPass && (
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    አዲሱን የይለፍ ቃል ያረጋግጡ (Confirm New Password) *
                  </label>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      required
                      disabled={!isAdmin}
                      value={adminConfirmPass}
                      onChange={(e) => setAdminConfirmPass(e.target.value)}
                      placeholder="አዲሱን የይለፍ ቃል ደግመው ያስገቡ"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={adminLoading || !isAdmin}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-900 py-2.5 text-xs font-black text-white hover:bg-blue-800 transition disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {adminLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                <span>የአድሚን መረጃዎችን አድስ (Save Admin Changes)</span>
              </button>
            </form>
          </div>
        </div>

        {/* ========================================================= */}
        {/* CARD 2: OFFICIAL / APPROVER USERNAME & PASSWORD           */}
        {/* ========================================================= */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-900 border border-blue-200">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 font-serif">
                    2. የስራ ሂደት ሃላፊ መለያ እና የይለፍ ቃል (Official Account)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    አድሚኑ የሃላፊውን የተጠቃሚ ስም እና የይለፍ ቃል ይቀይራል
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-900 border border-blue-200 whitespace-nowrap">
                የስራ ሂደት ሃላፊ
              </span>
            </div>

            {/* Current Account Details Tag */}
            <div className="mb-4 rounded-xl bg-slate-50 p-3 border border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">አሁን ያለው የሃላፊው ዩዘርኔም፡</span>
              <span className="font-mono font-bold text-blue-950 bg-white px-2.5 py-1 rounded border border-slate-300">
                {credentials.official.username}
              </span>
            </div>

            {officialMessage && (
              <div className={`mb-4 flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
                officialMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}>
                {officialMessage.type === 'success' ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
                )}
                <span>{officialMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleUpdateOfficial} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  የሃላፊው የተጠቃሚ ስም (Official Username) *
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={officialUsername}
                    onChange={(e) => setOfficialUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    የሃላፊው ሙሉ ስም (Full Name)
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={officialFullName}
                    onChange={(e) => setOfficialFullName(e.target.value)}
                    placeholder="ለምሳሌ፡ ኮማንደር መንግስቱ በቀለ"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    የስራ ማዕረግ (Title / Role)
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={officialTitle}
                    onChange={(e) => setOfficialTitle(e.target.value)}
                    placeholder="ለምሳሌ፡ የወንጀል መከላከል የስራ ሂደት ሃላፊ"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  አዲስ የሃላፊው የይለፍ ቃል (New Password - ባዶ ከተተወ አይቀየርም)
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showOfficialPass ? 'text' : 'password'}
                    disabled={!isAdmin}
                    value={officialNewPass}
                    onChange={(e) => setOfficialNewPass(e.target.value)}
                    placeholder="አዲስ የይለፍ ቃል ለሃላፊው ይፍጠሩ"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-10 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOfficialPass(!showOfficialPass)}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showOfficialPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {officialNewPass && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-200 overflow-hidden">
                      <div className={`h-full ${officialPassStrength.color}`} style={{ width: `${(officialPassStrength.score / 3) * 100}%` }}></div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-600">{officialPassStrength.label}</span>
                  </div>
                )}
              </div>

              {officialNewPass && (
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    የተፈጠረውን የይለፍ ቃል ያረጋግጡ (Confirm Password) *
                  </label>
                  <div className="relative">
                    <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type={showOfficialPass ? 'text' : 'password'}
                      required
                      disabled={!isAdmin}
                      value={officialConfirmPass}
                      onChange={(e) => setOfficialConfirmPass(e.target.value)}
                      placeholder="የሃላፊውን የይለፍ ቃል ደግመው ያስገቡ"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={officialLoading || !isAdmin}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-900 py-2.5 text-xs font-black text-white hover:bg-blue-800 transition disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {officialLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                <span>የሃላፊውን መረጃዎች አድስ (Save Official Changes)</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2B. PRINT-ONLY OPERATOR ACCOUNTS MANAGEMENT (ADMIN ONLY)  */}
      {/* ========================================================= */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-900 border border-indigo-200">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 font-serif">
                3. የፕሪንት ኦፕሬተር መለያ መክፈቻ እና ማስተዳደሪያ (Print-Only Accounts)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                በአድሚኑ የሚከፈት ተጨማሪ ዩዘርኔምና ፓስዎርድ — ገብቶ <b>ለፕሪንት የተዘጋጁትን ዝርዝር ብቻ</b> በማየት <b>መታወቂያ እና ሰርቲፊኬት ብቻ</b> ፕሪንት የሚያደርግ ክፍል
              </p>
            </div>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-900 border border-indigo-200 whitespace-nowrap tabular-nums">
            {(credentials.printers || []).length} የተከፈቱ የፕሪንት መለያዎች
          </span>
        </div>

        {/* Strict Isolation Notice */}
        <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-slate-700 leading-relaxed">
          <b className="text-blue-950">የተገደበ የመዳረሻ ህግ (Strict Print-Only Access)፦</b> በዚህ ክፍል የሚከፈት ተጠቃሚ ሲገባ ከፕሪንት ዝርዝር (ለህትመት የደረሱ የጸደቁ ሰነዶች) እና ከመታወቂያ/ሰርቲፊኬት ፕሪንት ገጽ ውጭ ዳሽቦርድ፣ ያልጸደቁ ሰነዶችን፣ አዲስ ምዝገባን፣ የመሳሪያ ቅየራን፣ ግምጃ ቤትን ወይም ቅንብሮችን <b>መክፈትና ማየት አይችልም</b>፡፡
        </div>

        {printerMessage && (
          <div className={`mb-5 flex items-center gap-2 rounded-xl p-3.5 text-xs font-bold border ${
            printerMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}>
            {printerMessage.type === 'success' ? (
              <Check className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            )}
            <span>{printerMessage.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create New Print Operator Form */}
          <form onSubmit={handleCreatePrinter} className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3.5 text-xs">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5 text-sm font-black text-slate-900">
              <UserPlus className="h-4 w-4 text-blue-900" />
              <span>አዲስ የፕሪንት ኦፕሬተር ዩዘርኔምና ፓስዎርድ ክፈት</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  ሙሉ ስም (Full Name) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!isAdmin}
                  value={printerFullName}
                  onChange={(e) => setPrinterFullName(e.target.value)}
                  placeholder="ለምሳሌ፡ ሳጅን ዳዊት አበበ"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  የተጠቃሚ ስም (Username) *
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={printerUsername}
                    onChange={(e) => setPrinterUsername(e.target.value)}
                    placeholder="ለምሳሌ፡ printer1"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                የስራ ድርሻ / ክፍል (Title)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={printerTitle}
                onChange={(e) => setPrinterTitle(e.target.value)}
                placeholder="የመታወቂያ እና ሰርቲፊኬት ፕሪንት ኦፕሬተር"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  የይለፍ ቃል (Password) *
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showPrinterPass ? 'text' : 'password'}
                    required
                    disabled={!isAdmin}
                    value={printerPassword}
                    onChange={(e) => setPrinterPassword(e.target.value)}
                    placeholder="ቢያንስ 6 ፊደላት"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-9 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPrinterPass(!showPrinterPass)}
                    className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPrinterPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  የይለፍ ቃሉን ያረጋግጡ *
                </label>
                <div className="relative">
                  <LockKeyhole className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type={showPrinterPass ? 'text' : 'password'}
                    required
                    disabled={!isAdmin}
                    value={printerConfirmPass}
                    onChange={(e) => setPrinterConfirmPass(e.target.value)}
                    placeholder="ደግመው ያስገቡ"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 placeholder-slate-400 focus:border-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>
            </div>

            {printerPassword && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded-full bg-slate-200 overflow-hidden">
                  <div className={`h-full ${printerPassStrength.color}`} style={{ width: `${(printerPassStrength.score / 3) * 100}%` }}></div>
                </div>
                <span className="text-[10px] font-bold text-slate-600">{printerPassStrength.label}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={printerLoading || !isAdmin}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-900 py-2.5 text-xs font-black text-white hover:bg-blue-800 transition disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {printerLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              <span>ተጨማሪ የፕሪንት መለያ ክፈት (Create Print Operator)</span>
            </button>
          </form>

          {/* Existing Print Operators List */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <span className="text-sm font-black text-slate-900">
                የተከፈቱ የፕሪንት ኦፕሬተር መለያዎች ዝርዝር
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">
                ፕሪንት ብቻ የተፈቀደላቸው
              </span>
            </div>

            {(!credentials.printers || credentials.printers.length === 0) ? (
              <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-slate-500 text-xs">
                <Printer className="h-8 w-8 text-slate-300 mb-2" />
                <p className="font-bold text-slate-700">እስካሁን የተከፈተ የፕሪንት ኦፕሬተር መለያ የለም</p>
                <p className="text-[11px] mt-1">በግራ በኩል ባለው ቅጽ አዲስ የፕሪንት ዩዘርኔምና ፓስዎርድ ይክፈቱ፡፡</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {credentials.printers.map((prt) => (
                  <div
                    key={prt.id}
                    className={`rounded-xl border p-3.5 bg-white shadow-2xs transition ${
                      prt.active !== false ? 'border-slate-200' : 'border-rose-200 bg-rose-50/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs">{prt.fullName}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                            prt.active !== false
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}>
                            {prt.active !== false ? 'ንቁ (Active)' : 'ታግዷል (Disabled)'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{prt.title}</div>
                        <div className="mt-1.5 inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono font-bold text-blue-950 border border-slate-200">
                          <span>Username:</span>
                          <span>{prt.username}</span>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPrinterId(editingPrinterId === prt.id ? null : prt.id);
                              setEditPrinterNewPass('');
                            }}
                            title="የይለፍ ቃል ቀይር"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            ፓስዎርድ ቀይር
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTogglePrinterActive(prt.id, prt.active !== false)}
                            title={prt.active !== false ? 'መለያውን አግድ' : 'መለያውን አንቃ'}
                            className={`rounded-lg border p-1.5 cursor-pointer transition ${
                              prt.active !== false
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeletePrinter(prt.id, prt.username)}
                            title="መለያውን ሰርዝ"
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isAdmin && editingPrinterId === prt.id && (
                      <div className="mt-3 pt-3 border-t border-slate-200 flex items-center gap-2">
                        <input
                          type="password"
                          value={editPrinterNewPass}
                          onChange={(e) => setEditPrinterNewPass(e.target.value)}
                          placeholder="አዲስ የይለፍ ቃል (ቢያንስ 6 ፊደላት)"
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-800 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={editPrinterLoading}
                          onClick={() => handleResetPrinterPass(prt.id)}
                          className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          {editPrinterLoading ? '...' : 'አስቀምጥ'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. ANTI-HACK & HARDENING ARCHITECTURE DASHBOARD           */}
      {/* ========================================================= */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3 mb-5">
          <Shield className="h-6 w-6 text-emerald-700" />
          <div>
            <h3 className="text-base font-black text-slate-900 font-serif">
              የሲስተም ደህንነት እና ፀረ-ጥቃት ጋሻ (Anti-Hack & System Hardening Status)
            </h3>
            <p className="text-xs text-slate-600">
              ይህ ሲስተም በማንም ሰው ወይም ጠላፊ (Hacker) እንዳይደፈር የተተገበሩ ቴክኒካዊ ጥበቃዎች
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex items-center gap-2 mb-2 text-emerald-900 font-bold">
              <Fingerprint className="h-4 w-4 text-emerald-700" />
              <span>ክሪፕቶግራፊክ ምስጠራ</span>
            </div>
            <p className="text-slate-700 text-[11px] leading-relaxed">
              የይለፍ ቃሎች በWeb Crypto API እና በ<b>Salted SHA-256</b> ተመስጥረው ነው የሚቀመጡት፤ በግልፅ ፅሁፍ አይገኙም፡፡
            </p>
            <span className="mt-3 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-black text-emerald-900">
              100% ደህንነቱ የተጠበቀ
            </span>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <div className="flex items-center gap-2 mb-2 text-blue-900 font-bold">
              <Lock className="h-4 w-4 text-blue-800" />
              <span>ፀረ-ተደጋጋሚ ሙከራ</span>
            </div>
            <p className="text-slate-700 text-[11px] leading-relaxed">
              ማንም ሰው የይለፍ ቃል ለመገመት ከ5 ጊዜ በላይ ከሞከረ ሲስተሙ በራስ-ሰር ለ<b>30 ሰከንድ ይቆለፋል</b> (Anti-Brute Force)፡፡
            </p>
            <span className="mt-3 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-[9px] font-black text-blue-900">
              ገባሪ ጥበቃ (Active)
            </span>
          </div>

          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4">
            <div className="flex items-center gap-2 mb-2 text-amber-900 font-bold">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              <span>የአድሚን ብቻ ቁጥጥር</span>
            </div>
            <p className="text-slate-700 text-[11px] leading-relaxed">
              የይለፍ ቃል እና ዩዘርኔም መቀየር የሚችለው የተፈቀደለት ዋናው <b>አድሚን ብቻ</b> ነው፤ ሌላ ማንም ሊቀይረው አይችልም፡፡
            </p>
            <span className="mt-3 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-black text-amber-900">
              RBAC የተረጋገጠ
            </span>
          </div>

          <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-4">
            <div className="flex items-center gap-2 mb-2 text-purple-900 font-bold">
              <CheckCircle2 className="h-4 w-4 text-purple-700" />
              <span>ደመና ማዕከል (Cloud Sync)</span>
            </div>
            <p className="text-slate-700 text-[11px] leading-relaxed">
              የተቀየሩ መረጃዎች በቀጥታ በክላውድ <b>Firestore</b> ውስጥ ሴቭ ስለሚደረጉ ኮምፒውተሩ ቢዘጋም አይጠፉም፡፡
            </p>
            <span className="mt-3 inline-block rounded-full bg-purple-100 px-2 py-0.5 text-[9px] font-black text-purple-900">
              ፋየርስቶር ሴቭድ
            </span>
          </div>
        </div>

        {/* Emergency Reset Button */}
        {isAdmin && (
          <div className="mt-6 border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-slate-900">
                ድንገተኛ የመለያ ዳግም ማስጀመሪያ (Emergency Factory Reset)
              </p>
              <p className="text-[11px] text-slate-600">
                የተቀየሩት የይለፍ ቃሎች ቢረሱ ወደ መጀመሪያው የመነሻ ይለፍ ቃል (Default) ይመልሳል
              </p>
            </div>
            <button
              onClick={handleResetDefaults}
              disabled={isResetting}
              className="flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 transition cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              {isResetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              <span>ነባሪ ይለፍ ቃሎችን መልስ (Reset Defaults)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
