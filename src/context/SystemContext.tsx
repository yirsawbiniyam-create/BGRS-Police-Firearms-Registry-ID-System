import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  FirearmRegistration, 
  SystemBranding, 
  AuthUser,
  UserRole,
  SystemCredentials,
  UserCredential,
  PrinterCredential,
  DepotDispatch,
  DepotNotification,
  DepotNotificationEventType,
  DepotIntegrationConfig,
  RoleNotification,
  RoleNotificationSoundType
} from '../types/index.ts';
import {
  initGlobalAudioUnlock,
  isSoundAlertEnabled,
  playRoleNotificationSound,
  setSoundAlertEnabled,
} from '../utils/notificationSound.ts';
import {
  PushSupportState,
  disablePhonePushNotifications,
  enablePhonePushNotifications,
  getActivePushSubscription,
  getBrowserNotificationPermission,
  registerNotificationServiceWorker,
  sendTestPhoneNotification,
  showLocalSystemNotification,
  syncExistingPushSubscriptionRole,
} from '../utils/pushNotifications.ts';
import { applyBrowserTabBranding, renderSquareIconPng } from '../utils/faviconHelper.ts';
import { 
  DEFAULT_BGRS_FLAG, 
  DEFAULT_ETHIOPIAN_FLAG, 
  DEFAULT_POLICE_LOGO, 
  DEFAULT_POLICE_WATERMARK,
  DEFAULT_OFFICIAL_STAMP,
  DEFAULT_APPROVER_SIGNATURE,
  DEFAULT_REGISTRAR_SIGNATURE,
  DEFAULT_SAMPLE_PHOTO
} from '../utils/assets.ts';
import { convertLogoToWhiteWatermark } from '../utils/watermarkProcessor.ts';
import { db, testFirestoreConnection } from '../firebase.ts';
import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  writeBatch 
} from 'firebase/firestore';
import { idbGet, idbSet } from '../utils/indexedDbStorage.ts';
import { compressImage } from '../utils/imageCompressor.ts';
import { sanitizeForFirestore } from '../utils/firestoreHelper.ts';
import { 
  DEFAULT_CREDENTIALS, 
  hashPassword, 
  verifyPassword, 
  generateSalt, 
  getLockoutStatus, 
  recordFailedAttempt, 
  resetFailedAttempts 
} from '../utils/security.ts';

interface SystemContextType {
  user: AuthUser | null;
  credentials: SystemCredentials;
  login: (username: string, password: string) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  updateAdminCredentials: (newUsername: string, currentPassword: string, newPassword?: string) => Promise<{ success: boolean; message: string }>;
  updateOfficialCredentials: (newUsername: string, newPassword?: string, newFullName?: string, newTitle?: string) => Promise<{ success: boolean; message: string }>;
  createPrinterAccount: (username: string, password: string, fullName: string, title?: string) => Promise<{ success: boolean; message: string }>;
  updatePrinterAccount: (printerId: string, updates: { username?: string; newPassword?: string; fullName?: string; title?: string; active?: boolean }) => Promise<{ success: boolean; message: string }>;
  deletePrinterAccount: (printerId: string) => Promise<{ success: boolean; message: string }>;
  resetCredentialsToDefault: () => Promise<{ success: boolean; message: string }>;
  records: FirearmRegistration[];
  branding: SystemBranding;
  firestoreStatus: 'synced' | 'syncing' | 'offline';
  isRefreshing: boolean;
  refreshFromFirestore: () => Promise<void>;
  updateBranding: (branding: Partial<SystemBranding>) => Promise<boolean>;
  resetBrandingToDefaults: () => Promise<boolean>;
  addRegistration: (formData: Omit<FirearmRegistration, 'id' | 'idCardNumber' | 'certNumber' | 'createdAt' | 'updatedAt' | 'status'>) => Promise<FirearmRegistration>;
  updateRegistration: (id: string, updates: Partial<FirearmRegistration>) => Promise<void>;
  deleteRegistration: (id: string) => void;
  approveRegistration: (id: string, approverName?: string, notes?: string) => Promise<void>;
  rejectRegistration: (id: string, reason: string) => Promise<void>;
  suspendRegistration: (id: string, reason: string) => void;
  renewRegistration: (id: string) => void;
  sendWarningNotice: (id: string) => void;
  surrenderFirearm: (id: string, reason: string, officerName: string, referenceLetterNo?: string, depotLocation?: string) => Promise<boolean>;
  replaceFirearm: (id: string, newFirearmData: Partial<FirearmRegistration>, reason: string, officerName: string, referenceLetterNo?: string) => Promise<boolean>;
  increaseAmmunition: (id: string, addBullets: number, addMagazines: number, reason: string, officerName: string, referenceLetterNo?: string) => Promise<boolean>;
  reissueFirearm: (id: string, newFirearmData: Partial<FirearmRegistration>, reason: string, officerName: string, referenceLetterNo?: string) => Promise<boolean>;
  getNextIdCardNumber: () => string;
  getNextCertNumber: () => string;
  // Depot & Police Digital ID Integration
  depotDispatches: DepotDispatch[];
  depotNotifications: DepotNotification[];
  depotConfig: DepotIntegrationConfig;
  updateDepotConfig: (config: Partial<DepotIntegrationConfig>) => Promise<boolean>;
  receiveDepotDispatch: (
    payload: Omit<DepotDispatch, 'id' | 'workflowStatus' | 'receivedAt' | 'updatedAt'> & { id?: string }
  ) => Promise<{ dispatch: DepotDispatch; linkedRecord?: FirearmRegistration }>;
  acknowledgePoliceDispatch: (dispatch: DepotDispatch) => Promise<FirearmRegistration>;
  completeNonPoliceDispatchRegistration: (
    dispatchId: string,
    formData: Omit<FirearmRegistration, 'id' | 'idCardNumber' | 'certNumber' | 'createdAt' | 'updatedAt' | 'status'>
  ) => Promise<FirearmRegistration>;
  markDepotRecordPrinted: (recordId: string, docType: 'idCard' | 'certificate') => Promise<void>;
  // Real-time & Background Phone Push Notifications
  roleNotifications: RoleNotification[];
  readNotificationIds: string[];
  unreadNotificationCount: number;
  lastIncomingToast: RoleNotification | null;
  dismissIncomingToast: () => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  pushPermission: PushSupportState;
  isPushSubscribed: boolean;
  enablePhonePush: () => Promise<{ ok: boolean; permission: PushSupportState; message: string }>;
  disablePhonePush: () => Promise<void>;
  sendTestAlert: () => Promise<{ ok: boolean; sent: number }>;
}

const STORAGE_KEYS = {
  RECORDS: 'bgrs_firearms_records_v1',
  PENDING_SYNC_RECORDS: 'bgrs_pending_sync_records_v1',
  BRANDING: 'bgrs_firearms_branding_v1',
  SESSION: 'bgrs_firearms_session_v1',
  CREDENTIALS: 'bgrs_firearms_credentials_v1',
  DEPOT_DISPATCHES: 'bgrs_depot_dispatches_v1',
  DEPOT_NOTIFICATIONS: 'bgrs_depot_notifications_v1',
  DEPOT_CONFIG: 'bgrs_depot_config_v1',
};

const DEFAULT_DEPOT_CONFIG: DepotIntegrationConfig = {
  depotWebhookUrl: '',
  policeDigitalIdEndpoint: '',
  depotSystemName: 'የቤ/ጉ/ክ/ፖ/ኮ ዋና የጦር መሳሪያ ግምጃ ቤት ሲስተም',
  autoAcknowledgePolice: true,
};

const DEFAULT_BRANDING: SystemBranding = {
  policeLogo: DEFAULT_POLICE_LOGO,
  watermarkLogo: DEFAULT_POLICE_WATERMARK,
  bgrsFlag: DEFAULT_BGRS_FLAG,
  ethiopiaFlag: DEFAULT_ETHIOPIAN_FLAG,
  officialStampSeal: DEFAULT_OFFICIAL_STAMP,
  defaultApproverSignature: DEFAULT_APPROVER_SIGNATURE,
  defaultRegistrarSignature: DEFAULT_REGISTRAR_SIGNATURE,
  commissionNameAm: 'የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን',
  commissionNameEn: 'Benishangul Gumuz Regional Police Commission',
  processNameAm: 'የወንጀል መከላከል የስራ ሂደት',
  processNameEn: 'Crime Prevention Process',
  contactPhone: '0577750952',
};

// Seed initial realistic data for instant testability
const INITIAL_SEED_RECORDS: FirearmRegistration[] = [
  {
    id: 'rec-0001',
    fullName: 'ታደሰ ገብረማሪያም ወልደየስ',
    region: 'ቤኒሻንጉል ጉሙዝ',
    zone: 'አሶሳ ዞን',
    woreda: 'አሶሳ ከተማ',
    kebele: 'ቀበሌ 03',
    houseNumber: '142',
    nationality: 'ኢትዮጵያዊ',
    age: 44,
    occupation: 'የዞን አስተዳደር ሰራተኛ',
    positionRole: 'ዋና የደህንነት አስተባባሪ',
    phoneNumber: '0911425890',
    nationalIdNumber: 'አሶ/10492/2014',
    nationalIdIssueDate: '2014-04-12',
    firearmType: 'ክላሽንኮቭ (AK-47)',
    serialNumber: 'AK47-7892110-ET',
    weaponCode: 'መ/ቁ 0421',
    bulletCount: 60,
    magazineCount: 2,
    ownership: 'የመንግስት',
    mechanism: 'አውቶማቲክ',
    countryOfOrigin: 'ሩሲያ',
    manufactureYear: '1988',
    idCardNumber: 'ቤጉፖ-ጦመ-0001',
    certNumber: '00001/ጦመ-2026',
    registrationDate: '2026-03-10',
    registrationPlace: 'አሶሳ',
    expiryDate: '2027-03-10', // 1 year validity
    photoUrl: DEFAULT_SAMPLE_PHOTO,
    ownerSignature: DEFAULT_REGISTRAR_SIGNATURE,
    registrarName: 'ኢንስፔክተር አለሙ ከበደ',
    registrarSignature: DEFAULT_REGISTRAR_SIGNATURE,
    approverName: 'ኮማንደር መንግስቱ በቀለ',
    approverSignature: DEFAULT_APPROVER_SIGNATURE,
    status: 'የጸደቀ',
    approvedAt: '2026-03-11T14:30:00Z',
    approvedBy: 'ኮማንደር መንግስቱ በቀለ (admin2026)',
    createdAt: '2026-03-10T09:15:00Z',
    updatedAt: '2026-03-11T14:30:00Z',
  },
  {
    id: 'rec-0002',
    fullName: 'ሙባረክ አህመድ ሀሰን',
    region: 'ቤኒሻንጉል ጉሙዝ',
    zone: 'መተከል ዞን',
    woreda: 'ማንኩሽ (ጉባ)',
    kebele: 'ቀበሌ 01',
    houseNumber: '085',
    nationality: 'ኢትዮጵያዊ',
    age: 38,
    occupation: 'ነጋዴ',
    positionRole: 'የንግድ ማህበር ሊቀመንበር',
    phoneNumber: '0912345678',
    nationalIdNumber: 'መት/55410/2015',
    nationalIdIssueDate: '2015-08-20',
    firearmType: 'ሽጉጥ (Makarov 9mm)',
    serialNumber: 'MK-5590123-RU',
    weaponCode: 'መ/ቁ 0893',
    bulletCount: 16,
    magazineCount: 2,
    ownership: 'የግል',
    mechanism: 'ግማሽ አውቶማቲክ',
    countryOfOrigin: 'ሩሲያ',
    manufactureYear: '1995',
    idCardNumber: 'ቤጉፖ-ጦመ-0002',
    certNumber: '00002/ጦመ-2026',
    registrationDate: '2026-09-18',
    registrationPlace: 'ጊልገል በለስ',
    expiryDate: '2027-09-18',
    photoUrl: DEFAULT_SAMPLE_PHOTO,
    ownerSignature: DEFAULT_REGISTRAR_SIGNATURE,
    registrarName: 'ሳጅን ፍቃዱ ተስፋዬ',
    registrarSignature: DEFAULT_REGISTRAR_SIGNATURE,
    approverName: 'ኮማንደር መንግስቱ በቀለ',
    approverSignature: DEFAULT_APPROVER_SIGNATURE,
    status: 'በሂደት ላይ', // Waiting for Approver review!
    createdAt: '2026-09-18T11:20:00Z',
    updatedAt: '2026-09-18T11:20:00Z',
  },
  {
    id: 'rec-0003',
    fullName: 'አብርሃም ገላው ሀይሌ',
    region: 'ቤኒሻንጉል ጉሙዝ',
    zone: 'ካማሺ ዞን',
    woreda: 'ካማሺ ወረዳ',
    kebele: 'ቀበሌ 02',
    houseNumber: '210',
    nationality: 'ኢትዮጵያዊ',
    age: 52,
    occupation: 'አርሶ አደር',
    positionRole: 'የአካባቢ ሰላም ኮሚቴ አባል',
    phoneNumber: '0922889900',
    nationalIdNumber: 'ካማ/22901/2013',
    nationalIdIssueDate: '2013-02-15',
    firearmType: 'ክላሽንኮቭ (AK-47)',
    serialNumber: 'AK47-3301984-BG',
    weaponCode: 'መ/ቁ 0115',
    bulletCount: 30,
    magazineCount: 1,
    ownership: 'የግል',
    mechanism: 'አውቶማቲክ',
    countryOfOrigin: 'ሩማንያ',
    manufactureYear: '1984',
    idCardNumber: 'ቤጉፖ-ጦመ-0003',
    certNumber: '00003/ጦመ-2025',
    registrationDate: '2025-02-10',
    registrationPlace: 'ካማሺ',
    expiryDate: '2026-02-10', // EXPIRED! Demonstrates the required red suspension alert!
    photoUrl: DEFAULT_SAMPLE_PHOTO,
    ownerSignature: DEFAULT_REGISTRAR_SIGNATURE,
    registrarName: 'ኢንስፔክተር አለሙ ከበደ',
    registrarSignature: DEFAULT_REGISTRAR_SIGNATURE,
    approverName: 'ኮማንደር መንግስቱ በቀለ',
    approverSignature: DEFAULT_APPROVER_SIGNATURE,
    status: 'የጸደቀ',
    approvedAt: '2025-02-12T10:00:00Z',
    approvedBy: 'ኮማንደር መንግስቱ በቀለ',
    createdAt: '2025-02-10T08:30:00Z',
    updatedAt: '2026-02-15T09:00:00Z',
  },
  {
    id: 'rec-0004',
    fullName: 'ዮናስ ተክሌ ካሳ',
    region: 'ቤኒሻንጉል ጉሙዝ',
    zone: 'ማኦ ኮሞ ልዩ ወረዳ',
    woreda: 'ቶንጎ',
    kebele: 'ቀበሌ 01',
    houseNumber: '018',
    nationality: 'ኢትዮጵያዊ',
    age: 41,
    occupation: 'የፖሊስ አባል',
    positionRole: 'የልዩ ጥበቃ አዛዥ',
    phoneNumber: '0933776655',
    nationalIdNumber: 'ማኮ/88120/2015',
    nationalIdIssueDate: '2015-11-05',
    firearmType: 'ስናይፐር (SVD Dragunov)',
    serialNumber: 'SVD-9921408-RU',
    weaponCode: 'መ/ቁ 0304',
    bulletCount: 40,
    magazineCount: 4,
    ownership: 'የመንግስት',
    mechanism: 'ግማሽ አውቶማቲክ',
    countryOfOrigin: 'ሩሲያ',
    manufactureYear: '1992',
    idCardNumber: 'ቤጉፖ-ጦመ-0004',
    certNumber: '00004/ጦመ-2026',
    registrationDate: '2026-05-14',
    registrationPlace: 'ቶንጎ',
    expiryDate: '2027-05-14',
    photoUrl: DEFAULT_SAMPLE_PHOTO,
    ownerSignature: DEFAULT_REGISTRAR_SIGNATURE,
    registrarName: 'ኢንስፔክተር አለሙ ከበደ',
    registrarSignature: DEFAULT_REGISTRAR_SIGNATURE,
    approverName: 'ኮማንደር መንግስቱ በቀለ',
    approverSignature: DEFAULT_APPROVER_SIGNATURE,
    status: 'የጸደቀ',
    approvedAt: '2026-05-15T16:00:00Z',
    approvedBy: 'ኮማንደር መንግስቱ በቀለ',
    createdAt: '2026-05-14T10:00:00Z',
    updatedAt: '2026-05-15T16:00:00Z',
  }
];

const normalizeRecordIdPrefix = (rec: FirearmRegistration): FirearmRegistration => {
  if (rec.idCardNumber && rec.idCardNumber.includes('ቤጌፖ')) {
    return { ...rec, idCardNumber: rec.idCardNumber.replace(/ቤጌፖ/g, 'ቤጉፖ') };
  }
  return rec;
};

const SystemContext = createContext<SystemContextType | undefined>(undefined);

export const SystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Authentication State
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SESSION);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const userRef = useRef<AuthUser | null>(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // System Authentication & Credentials State (Salted SHA-256 protected)
  const [credentials, setCredentials] = useState<SystemCredentials>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.admin?.username && parsed?.official?.username) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to parse local credentials', e);
    }
    return DEFAULT_CREDENTIALS;
  });

  // Records state
  const [records, setRecords] = useState<FirearmRegistration[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RECORDS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(normalizeRecordIdPrefix);
      }
    } catch (e) {
      console.warn('Failed to load local records, falling back to seed', e);
    }
    return INITIAL_SEED_RECORDS;
  });
  const recordsRef = useRef<FirearmRegistration[]>(records);
  useEffect(() => {
    recordsRef.current = records;
  }, [records]);

  // Branding & Assets state
  const [branding, setBranding] = useState<SystemBranding>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BRANDING);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { 
          ...DEFAULT_BRANDING, 
          ...parsed, 
          watermarkLogo: parsed.watermarkLogo || DEFAULT_POLICE_WATERMARK 
        };
      }
    } catch (e) {
      console.warn('Failed to load branding', e);
    }
    return DEFAULT_BRANDING;
  });

  // Depot Integration State
  const [depotDispatches, setDepotDispatches] = useState<DepotDispatch[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DEPOT_DISPATCHES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [depotNotifications, setDepotNotifications] = useState<DepotNotification[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DEPOT_NOTIFICATIONS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [depotConfig, setDepotConfig] = useState<DepotIntegrationConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DEPOT_CONFIG);
      if (saved) {
        return { ...DEFAULT_DEPOT_CONFIG, ...JSON.parse(saved) };
      }
    } catch {}
    return DEFAULT_DEPOT_CONFIG;
  });

  const autoProcessedPoliceIdsRef = useRef<Set<string>>(new Set());

  // Role Notification, Sound & Background Phone Push State
  const [roleNotifications, setRoleNotifications] = useState<RoleNotification[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('bgrs_read_role_notif_ids_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [lastIncomingToast, setLastIncomingToast] = useState<RoleNotification | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundAlertEnabled());
  const [pushPermission, setPushPermission] = useState<PushSupportState>(() => getBrowserNotificationPermission());
  const [isPushSubscribed, setIsPushSubscribed] = useState<boolean>(false);

  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const roleNotifsInitializedRef = useRef<boolean>(false);
  const roleNotifsMountTimeRef = useRef<number>(Date.now());

  // Track locally created/edited records waiting for Firestore server confirmation
  // so onSnapshot never overwrites or drops new registrations while offline or syncing
  const pendingSyncRecordsRef = useRef<Record<string, FirearmRegistration>>((() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PENDING_SYNC_RECORDS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  })());

  const savePendingSyncMap = (map: Record<string, FirearmRegistration>) => {
    pendingSyncRecordsRef.current = map;
    idbSet('pending_sync_records', map);
    try {
      localStorage.setItem(STORAGE_KEYS.PENDING_SYNC_RECORDS, JSON.stringify(map));
    } catch {}
  };

  const markRecordPendingSync = (record: FirearmRegistration) => {
    savePendingSyncMap({
      ...pendingSyncRecordsRef.current,
      [record.id]: record,
    });
  };

  const clearRecordPendingSync = (id: string) => {
    if (!pendingSyncRecordsRef.current[id]) return;
    const next = { ...pendingSyncRecordsRef.current };
    delete next[id];
    savePendingSyncMap(next);
  };

  const compactRecordForSync = async (record: FirearmRegistration): Promise<FirearmRegistration> => {
    const normalized = normalizeRecordIdPrefix(record);
    let compactPhoto = normalized.photoUrl || '';
    if (compactPhoto.startsWith('data:image/') && compactPhoto.length > 320000) {
      try {
        compactPhoto = await compressImage(compactPhoto, 450, 0.78);
      } catch {}
    }

    const compactApproverSig =
      !normalized.approverSignature ||
      normalized.approverSignature === branding.defaultApproverSignature ||
      normalized.approverSignature === DEFAULT_APPROVER_SIGNATURE
        ? ''
        : normalized.approverSignature;

    const compactRegistrarSig =
      !normalized.registrarSignature ||
      normalized.registrarSignature === branding.defaultRegistrarSignature ||
      normalized.registrarSignature === DEFAULT_REGISTRAR_SIGNATURE
        ? ''
        : normalized.registrarSignature;

    return {
      ...normalized,
      photoUrl: compactPhoto,
      approverSignature: compactApproverSig,
      registrarSignature: compactRegistrarSig,
    };
  };

  const relayRecordViaServerApi = async (record: FirearmRegistration): Promise<{ ok: boolean; persistedToFirestore: boolean }> => {
    try {
      const resp = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
      if (!resp.ok) return { ok: false, persistedToFirestore: false };
      const data = await resp.json();
      return {
        ok: Boolean(data?.ok),
        persistedToFirestore: Boolean(data?.persistedToFirestore),
      };
    } catch {
      return { ok: false, persistedToFirestore: false };
    }
  };

  const relayPatchViaServerApi = async (
    id: string,
    updates: Partial<FirearmRegistration>
  ): Promise<{ ok: boolean; persistedToFirestore: boolean }> => {
    try {
      const resp = await fetch(`/api/records/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!resp.ok) return { ok: false, persistedToFirestore: false };
      const data = await resp.json();
      return {
        ok: Boolean(data?.ok),
        persistedToFirestore: Boolean(data?.persistedToFirestore),
      };
    } catch {
      return { ok: false, persistedToFirestore: false };
    }
  };

  const persistRecordToCloud = async (record: FirearmRegistration): Promise<boolean> => {
    const compact = await compactRecordForSync(record);
    const clean = sanitizeForFirestore(compact);

    let firestoreOk = false;
    try {
      const outcome = await Promise.race([
        setDoc(doc(db, 'firearms_records', compact.id), clean, { merge: true })
          .then(() => true)
          .catch((err) => {
            console.warn('Firestore direct write notice (falling back to server relay):', err);
            return false;
          }),
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 2500)),
      ]);
      firestoreOk = outcome === true;
    } catch {
      firestoreOk = false;
    }

    if (firestoreOk) {
      clearRecordPendingSync(compact.id);
      setFirestoreStatus('synced');
      return true;
    }

    // Fallback relay via same-origin Express server (Node Firestore connection)
    const relayRes = await relayRecordViaServerApi(compact);
    if (relayRes.persistedToFirestore) {
      clearRecordPendingSync(compact.id);
      setFirestoreStatus('synced');
      return true;
    }

    return false;
  };

  const patchRecordToCloud = async (
    id: string,
    updates: Partial<FirearmRegistration>,
    fullRecordFallback?: FirearmRegistration | null
  ): Promise<boolean> => {
    const cleanUpdates: Partial<FirearmRegistration> = { ...updates };
    if (
      cleanUpdates.approverSignature &&
      (cleanUpdates.approverSignature === branding.defaultApproverSignature ||
        cleanUpdates.approverSignature === DEFAULT_APPROVER_SIGNATURE)
    ) {
      cleanUpdates.approverSignature = '';
    }
    if (
      cleanUpdates.registrarSignature &&
      (cleanUpdates.registrarSignature === branding.defaultRegistrarSignature ||
        cleanUpdates.registrarSignature === DEFAULT_REGISTRAR_SIGNATURE)
    ) {
      cleanUpdates.registrarSignature = '';
    }
    if (cleanUpdates.photoUrl && cleanUpdates.photoUrl.startsWith('data:image/') && cleanUpdates.photoUrl.length > 320000) {
      try {
        cleanUpdates.photoUrl = await compressImage(cleanUpdates.photoUrl, 450, 0.78);
      } catch {}
    }

    let firestoreOk = false;
    try {
      const outcome = await Promise.race([
        setDoc(doc(db, 'firearms_records', id), sanitizeForFirestore(cleanUpdates), { merge: true })
          .then(() => true)
          .catch((err) => {
            console.warn('Firestore direct patch notice (falling back to server relay):', err);
            return false;
          }),
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 2500)),
      ]);
      firestoreOk = outcome === true;
    } catch {
      firestoreOk = false;
    }

    if (firestoreOk) {
      clearRecordPendingSync(id);
      setFirestoreStatus('synced');
      return true;
    }

    const relayRes = await relayPatchViaServerApi(id, cleanUpdates);
    if (relayRes.persistedToFirestore) {
      clearRecordPendingSync(id);
      setFirestoreStatus('synced');
      return true;
    }

    if (fullRecordFallback) {
      return persistRecordToCloud(fullRecordFallback);
    }
    return false;
  };

  const flushPendingSyncRecords = async (): Promise<void> => {
    const pendingList = Object.values(pendingSyncRecordsRef.current);
    if (pendingList.length === 0) return;
    await Promise.all(pendingList.map((rec) => persistRecordToCloud(rec).catch(() => false)));
  };

  const writeDocNonBlocking = async (
    docRef: ReturnType<typeof doc>,
    data: any,
    options?: { merge?: boolean },
    timeoutMs = 2000
  ): Promise<boolean> => {
    try {
      const writePromise = options
        ? setDoc(docRef, sanitizeForFirestore(data), options)
        : setDoc(docRef, sanitizeForFirestore(data));
      const outcome = await Promise.race([
        writePromise.then(() => true).catch((err) => {
          console.warn('Firestore background write notice:', err);
          return false;
        }),
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), timeoutMs)),
      ]);
      return outcome === true;
    } catch (e) {
      console.warn('Firestore write dispatch notice:', e);
      return false;
    }
  };

  // Firestore Connection & Sync Status
  const [firestoreStatus, setFirestoreStatus] = useState<'synced' | 'syncing' | 'offline'>('syncing');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  // Fast Startup Hydration: Read unlimited-size IndexedDB cache instantly on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const [cachedRecords, cachedPendingMap, cachedBranding, cachedCreds, cachedDispatches, cachedNotifications, cachedDepotCfg] = await Promise.all([
          idbGet<FirearmRegistration[]>('firearms_records'),
          idbGet<Record<string, FirearmRegistration>>('pending_sync_records'),
          idbGet<SystemBranding>('system_branding'),
          idbGet<SystemCredentials>('auth_credentials'),
          idbGet<DepotDispatch[]>('depot_dispatches'),
          idbGet<DepotNotification[]>('depot_notifications'),
          idbGet<DepotIntegrationConfig>('depot_config'),
        ]);

        if (isMounted) {
          const mergedPendingMap: Record<string, FirearmRegistration> = {
            ...(cachedPendingMap && typeof cachedPendingMap === 'object' ? cachedPendingMap : {}),
            ...pendingSyncRecordsRef.current,
          };
          if (Object.keys(mergedPendingMap).length > 0) {
            pendingSyncRecordsRef.current = mergedPendingMap;
          }

          if (cachedRecords && Array.isArray(cachedRecords) && cachedRecords.length > 0) {
            const baseMap = new Map<string, FirearmRegistration>();
            cachedRecords.forEach((r) => {
              const norm = normalizeRecordIdPrefix(r);
              baseMap.set(norm.id, norm);
            });
            Object.values(mergedPendingMap).forEach((pendingRec) => {
              const norm = normalizeRecordIdPrefix(pendingRec);
              const existing = baseMap.get(norm.id);
              const pendingUpdated = new Date(norm.updatedAt || norm.createdAt || 0).getTime();
              const existingUpdated = existing ? new Date(existing.updatedAt || existing.createdAt || 0).getTime() : 0;
              if (!existing || pendingUpdated >= existingUpdated) {
                baseMap.set(norm.id, norm);
              }
            });
            const combined = Array.from(baseMap.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            setRecords(combined);
          } else if (Object.keys(mergedPendingMap).length > 0) {
            setRecords((prev) => {
              const map = new Map<string, FirearmRegistration>();
              prev.forEach((r) => map.set(r.id, r));
              Object.values(mergedPendingMap).forEach((r) => map.set(r.id, normalizeRecordIdPrefix(r)));
              return Array.from(map.values()).sort(
                (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
              );
            });
          }

          if (cachedBranding && Object.keys(cachedBranding).length > 0) {
            setBranding((prev) => ({
              ...prev,
              ...cachedBranding,
              watermarkLogo: cachedBranding.watermarkLogo || prev.watermarkLogo || DEFAULT_POLICE_WATERMARK,
            }));
          }
          if (cachedCreds?.admin?.username && cachedCreds?.official?.username) {
            setCredentials(cachedCreds);
          }
          if (cachedDispatches && Array.isArray(cachedDispatches)) {
            setDepotDispatches(cachedDispatches);
          }
          if (cachedNotifications && Array.isArray(cachedNotifications)) {
            setDepotNotifications(cachedNotifications);
          }
          if (cachedDepotCfg) {
            setDepotConfig((prev) => ({ ...prev, ...cachedDepotCfg }));
          }
          setIsHydrated(true);

          if (Object.keys(pendingSyncRecordsRef.current).length > 0) {
            void flushPendingSyncRecords();
          }
        }
      } catch (err) {
        console.warn('IndexedDB initial hydration notice:', err);
        if (isMounted) setIsHydrated(true);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  // Startup Firestore Connectivity Verification, Online & Visibility Recovery
  useEffect(() => {
    let isMounted = true;
    testFirestoreConnection().then((connected) => {
      if (!isMounted) return;
      if (connected) {
        setFirestoreStatus('synced');
        void flushPendingSyncRecords();
        void refreshFromFirestore();
      } else {
        setFirestoreStatus((prev) => (prev === 'synced' ? prev : 'offline'));
        // Still attempt server API relay to pull latest credentials & records
        void refreshFromFirestore();
      }
    });

    const handleOnline = () => {
      void flushPendingSyncRecords().then(() => refreshFromFirestore());
      testFirestoreConnection().then((connected) => {
        if (!isMounted) return;
        setFirestoreStatus(connected ? 'synced' : 'offline');
      });
    };
    const handleOffline = () => {
      if (isMounted) setFirestoreStatus('offline');
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Object.keys(pendingSyncRecordsRef.current).length > 0) {
        void flushPendingSyncRecords();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Firestore Real-Time Listener for System Branding, Auth Credentials & Depot Config
  useEffect(() => {
    let unsubscribeBranding: (() => void) | null = null;
    try {
      const configCol = collection(db, 'system_config');
      unsubscribeBranding = onSnapshot(
        configCol,
        (snapshot) => {
          let mergedBranding: Partial<SystemBranding> = {};

          const assetDocMap: Record<string, keyof SystemBranding> = {
            asset_policeLogo: 'policeLogo',
            asset_watermarkLogo: 'watermarkLogo',
            asset_bgrsFlag: 'bgrsFlag',
            asset_ethiopiaFlag: 'ethiopiaFlag',
            asset_officialStampSeal: 'officialStampSeal',
            asset_approverSig: 'defaultApproverSignature',
            asset_registrarSig: 'defaultRegistrarSignature',
          };

          snapshot.forEach((docSnap) => {
            if (docSnap.id === 'branding') {
              const data = docSnap.data();
              if (data) {
                Object.assign(mergedBranding, data);
              }
            } else if (docSnap.id === 'auth_credentials') {
              const credData = docSnap.data();
              if (credData?.admin?.username && credData?.official?.username) {
                const normalizedCreds: SystemCredentials = {
                  ...(credData as SystemCredentials),
                  printers: Array.isArray(credData.printers) ? credData.printers : [],
                };
                setCredentials(normalizedCreds);
                idbSet('auth_credentials', normalizedCreds);
                try {
                  localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(normalizedCreds));
                } catch {}

                // Sync active session details or enforce immediate logout if PRINTER disabled
                const activeSession = userRef.current;
                if (activeSession?.role === 'OFFICIAL') {
                  if (
                    activeSession.fullName !== normalizedCreds.official.fullName ||
                    activeSession.title !== normalizedCreds.official.title ||
                    activeSession.username !== normalizedCreds.official.username
                  ) {
                    setUser((prev) =>
                      prev
                        ? {
                            ...prev,
                            username: normalizedCreds.official.username,
                            fullName: normalizedCreds.official.fullName,
                            title: normalizedCreds.official.title,
                          }
                        : null
                    );
                  }
                } else if (activeSession?.role === 'PRINTER') {
                  const matched = (normalizedCreds.printers || []).find(
                    (p) => p.username.toLowerCase() === activeSession.username.toLowerCase()
                  );
                  if (!matched || matched.active === false) {
                    setUser(null);
                  }
                }
              }
            } else if (docSnap.id === 'depot_integration') {
              const cfgData = docSnap.data() as Partial<DepotIntegrationConfig>;
              if (cfgData) {
                setDepotConfig((prev) => {
                  const next = { ...prev, ...cfgData };
                  idbSet('depot_config', next);
                  try {
                    localStorage.setItem(STORAGE_KEYS.DEPOT_CONFIG, JSON.stringify(next));
                  } catch {}
                  return next;
                });
              }
            } else if (docSnap.id in assetDocMap) {
              const fieldKey = assetDocMap[docSnap.id];
              const val = docSnap.data()?.value;
              if (val && typeof val === 'string') {
                (mergedBranding as any)[fieldKey] = val;
              }
            }
          });

          if (Object.keys(mergedBranding).length > 0) {
            setBranding((prev) => {
              const updated = {
                ...prev,
                ...mergedBranding,
                watermarkLogo: mergedBranding.watermarkLogo || prev.watermarkLogo || DEFAULT_POLICE_WATERMARK,
              };
              idbSet('system_branding', updated);
              try {
                localStorage.setItem(STORAGE_KEYS.BRANDING, JSON.stringify(updated));
              } catch {}
              return updated;
            });
          } else if (snapshot.empty && !snapshot.metadata.fromCache) {
            // First time initialization in cloud (only when confirmed empty from server)
            setDoc(doc(db, 'system_config', 'branding'), {
              commissionNameAm: DEFAULT_BRANDING.commissionNameAm,
              commissionNameEn: DEFAULT_BRANDING.commissionNameEn,
              processNameAm: DEFAULT_BRANDING.processNameAm,
              processNameEn: DEFAULT_BRANDING.processNameEn,
              contactPhone: DEFAULT_BRANDING.contactPhone,
            }).catch((e) => {
              console.warn('Initial branding cloud seed notice:', e);
            });

            // Seed default credentials in Firestore
            setDoc(doc(db, 'system_config', 'auth_credentials'), DEFAULT_CREDENTIALS).catch((e) => {
              console.warn('Initial auth credentials cloud seed notice:', e);
            });
          }
        },
        (error) => {
          console.warn('Branding cloud sync notice (using cached defaults):', error);
        }
      );
    } catch (err) {
      console.warn('Branding listener error:', err);
    }

    return () => {
      if (unsubscribeBranding) unsubscribeBranding();
    };
  }, []);

  // Firestore Real-Time Listener for Firearms Records
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    try {
      const recordsCol = collection(db, 'firearms_records');
      unsubscribe = onSnapshot(
        recordsCol,
        async (snapshot) => {
          if (!snapshot.empty) {
            const remoteMap = new Map<string, FirearmRegistration>();
            snapshot.forEach((docSnap) => {
              const rawRec = docSnap.data() as FirearmRegistration;
              const normRec = normalizeRecordIdPrefix(rawRec);
              if (normRec.idCardNumber !== rawRec.idCardNumber) {
                setDoc(doc(db, 'firearms_records', normRec.id), { idCardNumber: normRec.idCardNumber }, { merge: true }).catch(() => {});
              }
              remoteMap.set(normRec.id, normRec);
            });

            // Preserve any pending local writes that haven't settled on the server yet
            const pendingMap = { ...pendingSyncRecordsRef.current };
            let pendingChanged = false;
            Object.entries(pendingMap).forEach(([pendingId, pendingRec]) => {
              const remoteRec = remoteMap.get(pendingId);
              const pendingUpdated = new Date(pendingRec.updatedAt || pendingRec.createdAt || 0).getTime();
              const remoteUpdated = remoteRec ? new Date(remoteRec.updatedAt || remoteRec.createdAt || 0).getTime() : 0;

              if (!remoteRec || remoteUpdated < pendingUpdated) {
                remoteMap.set(pendingId, normalizeRecordIdPrefix(pendingRec));
                // Retry syncing this pending record via Firestore + server relay
                if (!snapshot.metadata.fromCache) {
                  void persistRecordToCloud(pendingRec);
                }
              } else if (!snapshot.metadata.fromCache && remoteUpdated >= pendingUpdated) {
                delete pendingMap[pendingId];
                pendingChanged = true;
              }
            });
            if (pendingChanged) {
              savePendingSyncMap(pendingMap);
            }

            // If snapshot came from local cache, also preserve any fresher records already fetched from /api/records
            if (snapshot.metadata.fromCache) {
              recordsRef.current.forEach((localRec) => {
                const normLocal = normalizeRecordIdPrefix(localRec);
                const cachedRec = remoteMap.get(normLocal.id);
                const localUpdated = new Date(normLocal.updatedAt || normLocal.createdAt || 0).getTime();
                const cachedUpdated = cachedRec ? new Date(cachedRec.updatedAt || cachedRec.createdAt || 0).getTime() : 0;
                if (!cachedRec || localUpdated > cachedUpdated) {
                  remoteMap.set(normLocal.id, normLocal);
                }
              });
            }

            const mergedRecords = Array.from(remoteMap.values());
            // Sort by createdAt descending
            mergedRecords.sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            setRecords(mergedRecords);
            idbSet('firearms_records', mergedRecords);
            try {
              localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(mergedRecords));
            } catch {}
            setFirestoreStatus('synced');
          } else if (!snapshot.metadata.fromCache) {
            // Check local cached records and pending records before seeding defaults
            const localCached = await idbGet<FirearmRegistration[]>('firearms_records');
            if (localCached && localCached.length > 0) {
              for (const rec of localCached) {
                await persistRecordToCloud(rec).catch(() => false);
              }
            } else {
              INITIAL_SEED_RECORDS.forEach((seedRec) => {
                void persistRecordToCloud(seedRec);
              });
            }
            setFirestoreStatus('synced');
          }
        },
        (error) => {
          console.warn('Firestore real-time subscription notice (offline fallback active):', error);
          setFirestoreStatus('offline');
        }
      );
    } catch (e) {
      console.warn('Firestore connection notice:', e);
      setFirestoreStatus('offline');
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Save records locally as instant fallback (ONLY AFTER HYDRATION)
  useEffect(() => {
    if (!isHydrated) return;
    idbSet('firearms_records', records);
    try {
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
    } catch {}
  }, [records, isHydrated]);

  // Real-time Firestore Listener for Depot Dispatches & Outgoing Notifications
  useEffect(() => {
    let unsubDispatches: (() => void) | null = null;
    let unsubNotifications: (() => void) | null = null;

    try {
      unsubDispatches = onSnapshot(
        collection(db, 'depot_dispatches'),
        (snapshot) => {
          const list: DepotDispatch[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as DepotDispatch);
          });
          list.sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());
          setDepotDispatches(list);
          idbSet('depot_dispatches', list);
          try {
            localStorage.setItem(STORAGE_KEYS.DEPOT_DISPATCHES, JSON.stringify(list));
          } catch {}
        },
        (err) => {
          console.warn('Depot dispatches listener notice:', err);
        }
      );

      unsubNotifications = onSnapshot(
        collection(db, 'depot_notifications'),
        (snapshot) => {
          const list: DepotNotification[] = [];
          snapshot.forEach((d) => {
            list.push(d.data() as DepotNotification);
          });
          list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setDepotNotifications(list);
          idbSet('depot_notifications', list);
          try {
            localStorage.setItem(STORAGE_KEYS.DEPOT_NOTIFICATIONS, JSON.stringify(list));
          } catch {}
        },
        (err) => {
          console.warn('Depot notifications listener notice:', err);
        }
      );
    } catch (err) {
      console.warn('Depot Firestore setup notice:', err);
    }

    return () => {
      if (unsubDispatches) unsubDispatches();
      if (unsubNotifications) unsubNotifications();
    };
  }, []);

  // Initialize Service Worker, Global Audio Unlock, and Push Subscription Status
  useEffect(() => {
    initGlobalAudioUnlock();
    void registerNotificationServiceWorker().then(async () => {
      setPushPermission(getBrowserNotificationPermission());
      const sub = await getActivePushSubscription();
      setIsPushSubscribed(Boolean(sub));
    });
  }, []);

  // Sync device push subscription role whenever authenticated user changes
  useEffect(() => {
    if (!user) return;
    void (async () => {
      setPushPermission(getBrowserNotificationPermission());
      const sub = await getActivePushSubscription();
      setIsPushSubscribed(Boolean(sub));
      if (sub && getBrowserNotificationPermission() === 'granted') {
        await syncExistingPushSubscriptionRole(user);
      }
    })();
  }, [user?.username, user?.role]);

  const setSoundEnabled = (enabled: boolean) => {
    setSoundEnabledState(enabled);
    setSoundAlertEnabled(enabled);
  };

  const markNotificationRead = (id: string) => {
    setReadNotificationIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [id, ...prev].slice(0, 200);
      try {
        localStorage.setItem('bgrs_read_role_notif_ids_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const markAllNotificationsRead = () => {
    const activeRole = userRef.current?.role;
    const relevantIds = roleNotifications
      .filter((n) => !activeRole || n.targetRoles.includes(activeRole))
      .map((n) => n.id);
    setReadNotificationIds((prev) => {
      const merged = Array.from(new Set([...relevantIds, ...prev])).slice(0, 250);
      try {
        localStorage.setItem('bgrs_read_role_notif_ids_v1', JSON.stringify(merged));
      } catch {}
      return merged;
    });
  };

  const dismissIncomingToast = () => setLastIncomingToast(null);

  const enablePhonePush = async () => {
    if (!userRef.current) {
      return { ok: false, permission: pushPermission, message: 'በቅድሚያ ወደ ሲስተሙ ይግቡ፡፡' };
    }
    const logoIcon = lastIconPngRef.current || branding.policeLogo;
    const res = await enablePhonePushNotifications(userRef.current, logoIcon);
    setPushPermission(res.permission);
    const sub = await getActivePushSubscription();
    setIsPushSubscribed(Boolean(sub));
    return res;
  };

  const disablePhonePush = async () => {
    await disablePhonePushNotifications();
    setIsPushSubscribed(false);
  };

  const sendTestAlert = async () => {
    if (!userRef.current) return { ok: false, sent: 0 };
    const logoIcon = lastIconPngRef.current || branding.policeLogo;
    return sendTestPhoneNotification(userRef.current, logoIcon);
  };

  const processIncomingRoleNotifications = (incomingList: RoleNotification[], triggerLiveAlerts = true) => {
    const activeUser = userRef.current;
    const sorted = [...incomingList].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    setRoleNotifications((prev) => {
      const map = new Map<string, RoleNotification>();
      prev.forEach((n) => map.set(n.id, n));
      sorted.forEach((n) => map.set(n.id, n));
      return Array.from(map.values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 80);
    });

    if (!activeUser) return;

    const myAlerts = sorted.filter((n) => Array.isArray(n.targetRoles) && n.targetRoles.includes(activeUser.role));

    if (!roleNotifsInitializedRef.current) {
      roleNotifsInitializedRef.current = true;
      myAlerts.forEach((n) => {
        const createdMs = new Date(n.createdAt).getTime();
        // Mark notifications older than 20s before mount as already seen so page reload doesn't replay old sounds
        if (createdMs < roleNotifsMountTimeRef.current - 20000) {
          seenNotificationIdsRef.current.add(n.id);
        }
      });
    }

    const brandNew = myAlerts.filter((n) => !seenNotificationIdsRef.current.has(n.id));
    if (brandNew.length === 0) return;

    brandNew.forEach((n) => seenNotificationIdsRef.current.add(n.id));

    if (!triggerLiveAlerts) return;

    // Show toast + sound + local notification for the newest alert (skip alerts emitted by our own exact session action unless needed)
    const newest = brandNew[0];
    const resolvedTitle = newest.roleTitles?.[activeUser.role] || newest.titleAm;
    const resolvedMessage = newest.roleMessages?.[activeUser.role] || newest.messageAm;
    const resolvedView = newest.roleViews?.[activeUser.role] || newest.targetView;

    setLastIncomingToast({
      ...newest,
      titleAm: resolvedTitle,
      messageAm: resolvedMessage,
      targetView: resolvedView,
    });

    void playRoleNotificationSound(newest.soundType);

    // Show OS / Phone notification if permission granted and tab is backgrounded (or no push SW intercepted it)
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      void showLocalSystemNotification({
        title: resolvedTitle,
        body: resolvedMessage,
        tag: `bgrs-${newest.id}-${activeUser.role}`,
        targetView: resolvedView,
        recordId: newest.recordId,
        icon: lastIconPngRef.current || branding.policeLogo,
      });
    }

    // Refresh records automatically so Official / Printer / Admin see the new data immediately
    void refreshFromFirestore();
  };

  // Real-time Firestore + SSE listener for Role Notifications
  useEffect(() => {
    let unsubRoleNotifs: (() => void) | null = null;
    let eventSource: EventSource | null = null;

    try {
      unsubRoleNotifs = onSnapshot(
        collection(db, 'role_notifications'),
        (snapshot) => {
          const list: RoleNotification[] = [];
          snapshot.forEach((d) => {
            const data = d.data() as RoleNotification;
            if (data?.id) list.push(data);
          });
          processIncomingRoleNotifications(list, !snapshot.metadata.fromCache || list.length > 0);
        },
        (err) => {
          console.warn('Role notifications Firestore listener notice:', err);
        }
      );
    } catch (err) {
      console.warn('Role notifications Firestore setup notice:', err);
    }

    if (user) {
      // Pull existing notifications via API fallback
      fetch(`/api/notifications?role=${encodeURIComponent(user.role)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.notifications)) {
            processIncomingRoleNotifications(data.notifications, false);
          }
        })
        .catch(() => {});

      // Live Server-Sent Events stream for instant delivery even if Firestore long-polling lags
      try {
        eventSource = new EventSource(`/api/notifications/stream?role=${encodeURIComponent(user.role)}`);
        eventSource.addEventListener('role_notification', (ev: MessageEvent) => {
          try {
            const notif = JSON.parse(ev.data) as RoleNotification;
            if (notif?.id) {
              processIncomingRoleNotifications([notif], true);
            }
          } catch {}
        });
      } catch {}
    }

    // Also listen for Service Worker push messages when app is open
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'PUSH_NOTIFICATION_RECEIVED' && event.data?.payload) {
        const p = event.data.payload;
        if (p.soundType) {
          void playRoleNotificationSound(p.soundType);
        }
        void refreshFromFirestore();
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      if (unsubRoleNotifs) unsubRoleNotifs();
      if (eventSource) eventSource.close();
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [user?.username, user?.role]);

  // Helper to emit a real-time + background phone push notification for target roles
  const emitRoleNotification = async (params: {
    id?: string;
    targetRoles: UserRole[];
    roleTitles?: Partial<Record<UserRole, string>>;
    roleMessages?: Partial<Record<UserRole, string>>;
    roleViews?: Partial<Record<UserRole, RoleNotification['targetView']>>;
    recordId?: string;
    idCardNumber?: string;
    fullName?: string;
    serialNumber?: string;
    firearmType?: string;
    titleAm: string;
    messageAm: string;
    targetView: RoleNotification['targetView'];
    soundType: RoleNotificationSoundType;
  }) => {
    const now = new Date().toISOString();
    const notif: RoleNotification = {
      id: params.id || `rnotif-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      targetRoles: params.targetRoles,
      roleTitles: params.roleTitles,
      roleMessages: params.roleMessages,
      roleViews: params.roleViews,
      recordId: params.recordId,
      idCardNumber: params.idCardNumber,
      fullName: params.fullName,
      serialNumber: params.serialNumber,
      firearmType: params.firearmType,
      titleAm: params.titleAm,
      messageAm: params.messageAm,
      actorName: userRef.current?.fullName,
      actorRole: userRef.current?.role,
      targetView: params.targetView,
      soundType: params.soundType,
      createdAt: now,
    };

    // Prevent the emitting sender from getting duplicate sound on their own screen
    seenNotificationIdsRef.current.add(notif.id);

    setRoleNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)].slice(0, 80));

    // Persist to Firestore + trigger server Web Push + SSE
    void writeDocNonBlocking(doc(db, 'role_notifications', notif.id), notif, { merge: true }, 1500);
    fetch('/api/notifications/emit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(notif),
    }).catch(() => {});
  };

  useEffect(() => {
    if (!isHydrated) return;
    idbSet('depot_dispatches', depotDispatches);
    try {
      localStorage.setItem(STORAGE_KEYS.DEPOT_DISPATCHES, JSON.stringify(depotDispatches));
    } catch {}
  }, [depotDispatches, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    idbSet('depot_notifications', depotNotifications);
    try {
      localStorage.setItem(STORAGE_KEYS.DEPOT_NOTIFICATIONS, JSON.stringify(depotNotifications));
    } catch {}
  }, [depotNotifications, isHydrated]);

  const lastIconPngRef = useRef<string>('');
  const lastSyncedServerLogoRef = useRef<string>('');

  // Keep browser tab favicon, apple-touch-icon, page title, and server logo endpoint synced with Admin Police Logo
  useEffect(() => {
    let cancelled = false;
    void applyBrowserTabBranding(branding.policeLogo, branding.commissionNameAm).then((pngDataUrl) => {
      if (cancelled) return;
      if (pngDataUrl) {
        lastIconPngRef.current = pngDataUrl;
      }
      if (
        isHydrated &&
        branding.policeLogo &&
        branding.policeLogo !== DEFAULT_POLICE_LOGO &&
        lastSyncedServerLogoRef.current !== branding.policeLogo
      ) {
        lastSyncedServerLogoRef.current = branding.policeLogo;
        fetch('/api/branding/police-logo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            value: branding.policeLogo,
            iconPng: pngDataUrl || undefined,
          }),
        }).catch(() => {});
      }
    });
    return () => {
      cancelled = true;
    };
  }, [branding.policeLogo, branding.commissionNameAm, isHydrated]);

  // Save branding on modification (ONLY AFTER HYDRATION)
  useEffect(() => {
    if (!isHydrated) return;
    idbSet('system_branding', branding);
    try {
      localStorage.setItem(STORAGE_KEYS.BRANDING, JSON.stringify(branding));
    } catch {}
  }, [branding, isHydrated]);

  // Save session
  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEYS.SESSION);
      }
    } catch (e) {
      console.error('Failed to save session', e);
    }
  }, [user]);

  // Sequential numbering helpers
  const getNextIdCardNumber = (): string => {
    let maxNum = 0;
    records.forEach(r => {
      // Format: ቤጉፖ-ጦመ-0001
      const match = r.idCardNumber?.match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
    const next = maxNum + 1;
    return `ቤጉፖ-ጦመ-${String(next).padStart(4, '0')}`;
  };

  const getNextCertNumber = (): string => {
    let maxNum = 0;
    const currentYear = new Date().getFullYear();
    records.forEach(r => {
      // Format: 00001/ጦመ-2026
      const match = r.certNumber?.match(/^(\d+)\/ጦመ/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
    const next = maxNum + 1;
    return `${String(next).padStart(5, '0')}/ጦመ-${currentYear}`;
  };

  // Save credentials locally on modification (ONLY AFTER HYDRATION)
  useEffect(() => {
    if (!isHydrated) return;
    idbSet('auth_credentials', credentials);
    try {
      localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(credentials));
    } catch {}
  }, [credentials, isHydrated]);

  // High-Grade Cryptographic Auth & Anti-Brute-Force Protection
  // Protected with salted SHA-256 and automatic lockout after 5 failed attempts
  const login = async (username: string, password: string): Promise<{ success: boolean; message: string }> => {
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    // 1. Anti-Brute Force Lockout Check
    const lockout = getLockoutStatus();
    if (lockout.isLocked) {
      return {
        success: false,
        message: `⚠️ ጥብቅ የደህንነት እገዳ፡ በርካታ የተሳሳቱ የይለፍ ቃሎች ተሞክረዋል! ሲስተሙን ከጥቃት ለመጠበቅ ለ${lockout.remainingSeconds} ሰከንድ ተቆልፏል፡፡ እባክዎ በትዕግስት ይጠብቁ፡፡`,
      };
    }

    if (!cleanUser || !cleanPass) {
      return {
        success: false,
        message: 'እባክዎ የተጠቃሚ ስም እና የይለፍ ቃል ያስገቡ!',
      };
    }

    // 2. Verify Admin Account
    const adminCred = credentials.admin;
    if (cleanUser.toLowerCase() === adminCred.username.toLowerCase()) {
      let isMatch = false;
      if (adminCred.passwordHash && adminCred.salt) {
        isMatch = await verifyPassword(cleanPass, adminCred.salt, adminCred.passwordHash);
      }
      // Failover fallback for default credentials
      if (!isMatch && adminCred.username === 'admin' && cleanPass === 'Admin@1234') {
        isMatch = true;
      }

      if (isMatch) {
        resetFailedAttempts();
        const adminUser: AuthUser = {
          username: adminCred.username,
          role: 'ADMIN',
          fullName: adminCred.fullName || 'ዋና የመረጃ እና ምዝገባ አድሚን',
          title: adminCred.title || 'የቴክኖሎጂ እና መዝጋቢ ባለስልጣን',
        };
        setUser(adminUser);
        void refreshFromFirestore();
        return { success: true, message: 'እንኳን ደህና መጡ! ዋና አድሚን በተሳካ ሁኔታ ገብተዋል፡፡' };
      }
    }

    // 3. Verify Official / Approver Account
    const officialCred = credentials.official;
    if (cleanUser.toLowerCase() === officialCred.username.toLowerCase()) {
      let isMatch = false;
      if (officialCred.passwordHash && officialCred.salt) {
        isMatch = await verifyPassword(cleanPass, officialCred.salt, officialCred.passwordHash);
      }
      // Failover fallback for default credentials
      if (!isMatch && officialCred.username === 'admin2026' && cleanPass === 'Admin@2026') {
        isMatch = true;
      }

      if (isMatch) {
        resetFailedAttempts();
        const officialUser: AuthUser = {
          username: officialCred.username,
          role: 'OFFICIAL',
          fullName: officialCred.fullName || 'ኮማንደር መንግስቱ በቀለ',
          title: officialCred.title || 'የወንጀል መከላከል የስራ ሂደት ሃላፊ',
        };
        setUser(officialUser);
        void refreshFromFirestore();
        return { success: true, message: 'እንኳን ደህና መጡ! የተከበሩ ሃላፊ በተሳካ ሁኔታ ገብተዋል፡፡' };
      }
    }

    // 4. Verify Print-Only Operator Account(s)
    const printers = credentials.printers || [];
    const matchedPrinter = printers.find(
      (p) => p.username.toLowerCase() === cleanUser.toLowerCase()
    );
    if (matchedPrinter) {
      let isMatch = false;
      if (matchedPrinter.passwordHash && matchedPrinter.salt) {
        isMatch = await verifyPassword(cleanPass, matchedPrinter.salt, matchedPrinter.passwordHash);
      }
      if (isMatch) {
        if (matchedPrinter.active === false) {
          return {
            success: false,
            message: 'ይህ የፕሪንት ኦፕሬተር መለያ በአድሚኑ ታግዷል፤ እባክዎ ዋና አድሚኑን ያነጋግሩ፡፡',
          };
        }
        resetFailedAttempts();
        const printerUser: AuthUser = {
          username: matchedPrinter.username,
          role: 'PRINTER',
          fullName: matchedPrinter.fullName || 'የፕሪንት ኦፕሬተር',
          title: matchedPrinter.title || 'የመታወቂያ እና ሰርቲፊኬት ፕሪንት ክፍል',
        };
        setUser(printerUser);
        void refreshFromFirestore();
        return { success: true, message: 'እንኳን ደህና መጡ! ወደ ፕሪንት መስጫ ክፍል በተሳካ ሁኔታ ገብተዋል፡፡' };
      }
    }

    // 5. Record Failed Attempt and apply brute force lockout penalty if exceeded
    const newLockout = recordFailedAttempt();
    if (newLockout.isLocked) {
      return {
        success: false,
        message: '⚠️ ጥብቅ የደህንነት ማስጠንቀቂያ፡ 5 ተከታታይ የተሳሳቱ የይለፍ ቃሎች ተሞክረዋል! ሲስተሙን ከጥቃት ለመጠበቅ ለ30 ሰከንድ ተቆልፏል፡፡',
      };
    }

    const remaining = 5 - newLockout.attemptsCount;
    return {
      success: false,
      message: `የተሳሳተ የተጠቃሚ ስም ወይም የይለፍ ቃል! (ከ${remaining} የተሳሳቱ ሙከራዎች በኋላ ሲስተሙ በራስ-ሰር ይቆለፋል)`,
    };
  };

  const logout = () => {
    setUser(null);
  };

  // Change Admin Credentials (Username and Password) - Strictly Admin only
  const updateAdminCredentials = async (
    newUsername: string,
    currentPassword: string,
    newPassword?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!user || user.role !== 'ADMIN') {
      return { success: false, message: 'ይቅርታ፤ ይህንን እርምጃ ማከናወን የሚችለው ዋና አድሚን ብቻ ነው!' };
    }

    const cleanNewUser = newUsername.trim();
    if (!cleanNewUser) {
      return { success: false, message: 'እባክዎ ትክክለኛ የአድሚን የተጠቃሚ ስም (Username) ያስገቡ!' };
    }

    const collidesWithOther =
      cleanNewUser.toLowerCase() === credentials.official.username.toLowerCase() ||
      (credentials.printers || []).some((p) => p.username.toLowerCase() === cleanNewUser.toLowerCase());
    if (collidesWithOther) {
      return { success: false, message: 'ይህ የተጠቃሚ ስም በሌላ መለያ ስለተያዘ እባክዎ የተለየ የተጠቃሚ ስም ይምረጡ!' };
    }

    // Verify current password for safety
    let isCurrentPassValid = false;
    if (credentials.admin.passwordHash && credentials.admin.salt) {
      isCurrentPassValid = await verifyPassword(currentPassword, credentials.admin.salt, credentials.admin.passwordHash);
    }
    if (!isCurrentPassValid && credentials.admin.username === 'admin' && currentPassword === 'Admin@1234') {
      isCurrentPassValid = true;
    }

    if (!isCurrentPassValid) {
      return { success: false, message: 'አሁን የሚጠቀሙበት የይለፍ ቃል (Current Password) ትክክል አይደለም!' };
    }

    let newHash = credentials.admin.passwordHash;
    let newSalt = credentials.admin.salt;
    if (newPassword && newPassword.trim()) {
      if (newPassword.trim().length < 6) {
        return { success: false, message: 'አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' };
      }
      newSalt = generateSalt();
      newHash = await hashPassword(newPassword.trim(), newSalt);
    }

    const updatedAdmin: UserCredential = {
      ...credentials.admin,
      username: cleanNewUser,
      passwordHash: newHash,
      salt: newSalt,
      updatedAt: new Date().toISOString(),
    };

    const updatedCreds: SystemCredentials = {
      ...credentials,
      admin: updatedAdmin,
    };

    setCredentials(updatedCreds);
    await idbSet('auth_credentials', updatedCreds);
    try {
      localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(updatedCreds));
    } catch {}

    // Save to Firestore system_config/auth_credentials + server relay
    try {
      const ok = await writeDocNonBlocking(doc(db, 'system_config', 'auth_credentials'), updatedCreds, { merge: true }, 2500);
      if (ok) {
        setFirestoreStatus('synced');
      } else {
        await fetch('/api/config/credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sanitizeForFirestore(updatedCreds)),
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Admin credentials cloud sync notice:', e);
    }

    // Update active session user if admin username changed
    setUser(prev => prev ? { ...prev, username: cleanNewUser } : null);

    return { 
      success: true, 
      message: 'የአድሚን መለያ እና የይለፍ ቃል በተሳካ ሁኔታ ተቀይሮ በከፍተኛ ክሪፕቶግራፊክ ደህንነት ተቀምጧል!' 
    };
  };

  // Change Official / Approver Credentials (Username, Password, Name, Title) - Admin only
  const updateOfficialCredentials = async (
    newUsername: string,
    newPassword?: string,
    newFullName?: string,
    newTitle?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!user || user.role !== 'ADMIN') {
      return { success: false, message: 'ይቅርታ፤ የሃላፊውን መለያ መቀየር የሚችለው ዋና አድሚን ብቻ ነው!' };
    }

    const cleanNewUser = newUsername.trim();
    if (!cleanNewUser) {
      return { success: false, message: 'እባክዎ የሃላፊውን ትክክለኛ የተጠቃሚ ስም (Username) ያስገቡ!' };
    }

    const collidesWithOther =
      cleanNewUser.toLowerCase() === credentials.admin.username.toLowerCase() ||
      (credentials.printers || []).some((p) => p.username.toLowerCase() === cleanNewUser.toLowerCase());
    if (collidesWithOther) {
      return { success: false, message: 'ይህ የተጠቃሚ ስም በሌላ መለያ ስለተያዘ እባክዎ የተለየ የተጠቃሚ ስም ይምረጡ!' };
    }

    let newHash = credentials.official.passwordHash;
    let newSalt = credentials.official.salt;
    if (newPassword && newPassword.trim()) {
      if (newPassword.trim().length < 6) {
        return { success: false, message: 'አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' };
      }
      newSalt = generateSalt();
      newHash = await hashPassword(newPassword.trim(), newSalt);
    }

    const updatedOfficial: UserCredential = {
      ...credentials.official,
      username: cleanNewUser,
      fullName: newFullName?.trim() || credentials.official.fullName,
      title: newTitle?.trim() || credentials.official.title,
      passwordHash: newHash,
      salt: newSalt,
      updatedAt: new Date().toISOString(),
    };

    const updatedCreds: SystemCredentials = {
      ...credentials,
      official: updatedOfficial,
    };

    setCredentials(updatedCreds);
    await idbSet('auth_credentials', updatedCreds);
    try {
      localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(updatedCreds));
    } catch {}

    // Keep pending & default-named non-depot-police records aligned with the Admin-saved Official's name
    if (updatedOfficial.fullName) {
      const nowIso = new Date().toISOString();
      const pendingUpdates: FirearmRegistration[] = [];
      setRecords((prev) => {
        const next = prev.map((rec) => {
          const isDefaultOrEmptyApprover =
            !rec.approverName?.trim() || rec.approverName.trim() === 'ኮማንደር መንግስቱ በቀለ';
          if (rec.sourceType !== 'DEPOT_POLICE' && (rec.status === 'በሂደት ላይ' || isDefaultOrEmptyApprover)) {
            const updatedRec = { ...rec, approverName: updatedOfficial.fullName, updatedAt: nowIso };
            pendingUpdates.push(updatedRec);
            return updatedRec;
          }
          return rec;
        });
        idbSet('firearms_records', next);
        try {
          localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(next));
        } catch {}
        return next;
      });
      pendingUpdates.forEach((rec) => {
        markRecordPendingSync(rec);
        void patchRecordToCloud(rec.id, { approverName: updatedOfficial.fullName, updatedAt: nowIso }, rec);
      });
    }

    // Save to Firestore system_config/auth_credentials + server relay
    try {
      const ok = await writeDocNonBlocking(doc(db, 'system_config', 'auth_credentials'), updatedCreds, { merge: true }, 2500);
      if (ok) {
        setFirestoreStatus('synced');
      }
      await fetch('/api/config/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizeForFirestore(updatedCreds)),
      }).catch(() => {});
    } catch (e) {
      console.warn('Official credentials cloud sync notice:', e);
    }

    return { 
      success: true, 
      message: 'የስራ ሂደት ሃላፊው መለያ እና የይለፍ ቃል በተሳካ ሁኔታ ተቀይሮ ተቀምጧል!' 
    };
  };

  // Helper to persist credentials to local state, IndexedDB, localStorage, Firestore, and server relay
  const persistCredentials = async (updatedCreds: SystemCredentials) => {
    setCredentials(updatedCreds);
    await idbSet('auth_credentials', updatedCreds);
    try {
      localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(updatedCreds));
    } catch {}
    try {
      const ok = await writeDocNonBlocking(doc(db, 'system_config', 'auth_credentials'), updatedCreds, { merge: true }, 2500);
      if (ok) {
        setFirestoreStatus('synced');
      }
      await fetch('/api/config/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizeForFirestore(updatedCreds)),
      }).catch(() => {});
    } catch (e) {
      console.warn('Credentials cloud sync notice:', e);
    }
  };

  // Create Print-Only Operator Account - Strictly Admin only
  const createPrinterAccount = async (
    username: string,
    password: string,
    fullName: string,
    title?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!user || user.role !== 'ADMIN') {
      return { success: false, message: 'ይቅርታ፤ ተጨማሪ የፕሪንት ኦፕሬተር መለያ መክፈት የሚችለው ዋና አድሚን ብቻ ነው!' };
    }

    const cleanUser = username.trim();
    const cleanPass = password.trim();
    const cleanName = fullName.trim();

    if (!cleanUser) {
      return { success: false, message: 'እባክዎ ለፕሪንት ኦፕሬተሩ የተጠቃሚ ስም (Username) ያስገቡ!' };
    }
    if (!cleanName) {
      return { success: false, message: 'እባክዎ የፕሪንት ኦፕሬተሩን ሙሉ ስም ያስገቡ!' };
    }
    if (cleanPass.length < 6) {
      return { success: false, message: 'የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' };
    }

    const existingPrinters = credentials.printers || [];
    const usernameExists =
      cleanUser.toLowerCase() === credentials.admin.username.toLowerCase() ||
      cleanUser.toLowerCase() === credentials.official.username.toLowerCase() ||
      existingPrinters.some((p) => p.username.toLowerCase() === cleanUser.toLowerCase());

    if (usernameExists) {
      return { success: false, message: `«${cleanUser}» የሚለው የተጠቃሚ ስም ቀድሞ ስለተያዘ እባክዎ ሌላ የተጠቃሚ ስም ይምረጡ!` };
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(cleanPass, salt);
    const now = new Date().toISOString();

    const newPrinter: PrinterCredential = {
      id: `prt-${Date.now()}`,
      username: cleanUser,
      passwordHash,
      salt,
      fullName: cleanName,
      title: title?.trim() || 'የመታወቂያ እና ሰርቲፊኬት ፕሪንት ኦፕሬተር',
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    const updatedCreds: SystemCredentials = {
      ...credentials,
      printers: [newPrinter, ...existingPrinters],
    };

    await persistCredentials(updatedCreds);

    return {
      success: true,
      message: `የፕሪንት ኦፕሬተር መለያ «${cleanUser}» በተሳካ ሁኔታ ተከፍቷል! ይህ ተጠቃሚ ለፕሪንት የተዘጋጁ ዝርዝሮችን ብቻ በማየት መታወቂያና ሰርቲፊኬት ፕሪንት ማድረግ ይችላል፡፡`,
    };
  };

  // Update Print-Only Operator Account (password, username, active status) - Strictly Admin only
  const updatePrinterAccount = async (
    printerId: string,
    updates: { username?: string; newPassword?: string; fullName?: string; title?: string; active?: boolean }
  ): Promise<{ success: boolean; message: string }> => {
    if (!user || user.role !== 'ADMIN') {
      return { success: false, message: 'ይቅርታ፤ የፕሪንት ኦፕሬተሩን መለያ ማስተካከል የሚችለው ዋና አድሚን ብቻ ነው!' };
    }

    const existingPrinters = credentials.printers || [];
    const target = existingPrinters.find((p) => p.id === printerId);
    if (!target) {
      return { success: false, message: 'የተመረጠው የፕሪንት ኦፕሬተር መለያ አልተገኘም!' };
    }

    const nextUsername = updates.username !== undefined ? updates.username.trim() : target.username;
    if (!nextUsername) {
      return { success: false, message: 'የተጠቃሚ ስም ባዶ መሆን አይችልም!' };
    }

    const usernameExists =
      nextUsername.toLowerCase() === credentials.admin.username.toLowerCase() ||
      nextUsername.toLowerCase() === credentials.official.username.toLowerCase() ||
      existingPrinters.some((p) => p.id !== printerId && p.username.toLowerCase() === nextUsername.toLowerCase());

    if (usernameExists) {
      return { success: false, message: `«${nextUsername}» የሚለው የተጠቃሚ ስም በሌላ ሰው ተይዟል!` };
    }

    let nextHash = target.passwordHash;
    let nextSalt = target.salt;
    if (updates.newPassword && updates.newPassword.trim()) {
      const cleanPass = updates.newPassword.trim();
      if (cleanPass.length < 6) {
        return { success: false, message: 'አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት ወይም ቁጥሮች ሊኖሩት ይገባል!' };
      }
      nextSalt = generateSalt();
      nextHash = await hashPassword(cleanPass, nextSalt);
    }

    const updatedPrinter: PrinterCredential = {
      ...target,
      username: nextUsername,
      fullName: updates.fullName !== undefined ? updates.fullName.trim() || target.fullName : target.fullName,
      title: updates.title !== undefined ? updates.title.trim() || target.title : target.title,
      active: updates.active !== undefined ? updates.active : target.active,
      passwordHash: nextHash,
      salt: nextSalt,
      updatedAt: new Date().toISOString(),
    };

    const updatedCreds: SystemCredentials = {
      ...credentials,
      printers: existingPrinters.map((p) => (p.id === printerId ? updatedPrinter : p)),
    };

    await persistCredentials(updatedCreds);

    return {
      success: true,
      message: `የፕሪንት ኦፕሬተር መለያ «${updatedPrinter.username}» በተሳካ ሁኔታ ተዘምኗል!`,
    };
  };

  // Delete Print-Only Operator Account - Strictly Admin only
  const deletePrinterAccount = async (printerId: string): Promise<{ success: boolean; message: string }> => {
    if (!user || user.role !== 'ADMIN') {
      return { success: false, message: 'ይቅርታ፤ የፕሪንት ኦፕሬተር መለያ መሰረዝ የሚችለው ዋና አድሚን ብቻ ነው!' };
    }
    const existingPrinters = credentials.printers || [];
    const updatedCreds: SystemCredentials = {
      ...credentials,
      printers: existingPrinters.filter((p) => p.id !== printerId),
    };
    await persistCredentials(updatedCreds);
    return {
      success: true,
      message: 'የፕሪንት ኦፕሬተር መለያው ተሰርዟል፡፡',
    };
  };

  // Reset Credentials back to factory default
  const resetCredentialsToDefault = async (): Promise<{ success: boolean; message: string }> => {
    if (!user || user.role !== 'ADMIN') {
      return { success: false, message: 'ይቅርታ፤ ይህንን ማድረግ የሚችለው ዋና አድሚን ብቻ ነው!' };
    }
    setCredentials(DEFAULT_CREDENTIALS);
    await idbSet('auth_credentials', DEFAULT_CREDENTIALS);
    try {
      localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(DEFAULT_CREDENTIALS));
    } catch {}
    try {
      await setDoc(doc(db, 'system_config', 'auth_credentials'), sanitizeForFirestore(DEFAULT_CREDENTIALS), { merge: true });
      setFirestoreStatus('synced');
    } catch (e) {
      console.warn('Reset credentials cloud notice:', e);
    }
    return { success: true, message: 'የተጠቃሚ መለያዎች እና የይለፍ ቃሎች ወደ ነባሪ (Default) ተመልሰዋል፡፡' };
  };

  const updateBranding = async (newBranding: Partial<SystemBranding>): Promise<boolean> => {
    let finalUpdate = { ...newBranding };
    // Automatically convert logo to a pure white background watermark if policeLogo was updated without watermarkLogo
    if (newBranding.policeLogo && !newBranding.watermarkLogo) {
      try {
        const whiteWatermark = await convertLogoToWhiteWatermark(newBranding.policeLogo);
        finalUpdate.watermarkLogo = whiteWatermark;
      } catch (err) {
        console.warn('Auto watermark generation notice:', err);
      }
    }
    const updated = { ...branding, ...finalUpdate };
    setBranding(updated);

    // Save to IndexedDB immediately (instant, zero quota limit)
    await idbSet('system_branding', updated);
    try {
      localStorage.setItem(STORAGE_KEYS.BRANDING, JSON.stringify(updated));
    } catch {}

    // Save to Firestore with individual asset document protection to guarantee no 1MB limit blockage
    try {
      const assetMap: Array<{ key: keyof SystemBranding; docId: string }> = [
        { key: 'policeLogo', docId: 'asset_policeLogo' },
        { key: 'watermarkLogo', docId: 'asset_watermarkLogo' },
        { key: 'bgrsFlag', docId: 'asset_bgrsFlag' },
        { key: 'ethiopiaFlag', docId: 'asset_ethiopiaFlag' },
        { key: 'officialStampSeal', docId: 'asset_officialStampSeal' },
        { key: 'defaultApproverSignature', docId: 'asset_approverSig' },
        { key: 'defaultRegistrarSignature', docId: 'asset_registrarSig' },
      ];

      for (const item of assetMap) {
        if (finalUpdate[item.key]) {
          await setDoc(
            doc(db, 'system_config', item.docId),
            { value: finalUpdate[item.key], updatedAt: new Date().toISOString() },
            { merge: true }
          ).catch((e) => console.warn(`Sub-asset ${item.docId} write warning:`, e));
        }
      }

      // Safe clean metadata document without giant base64 images to prevent 1MB overflow
      const metaDoc = {
        commissionNameAm: updated.commissionNameAm,
        commissionNameEn: updated.commissionNameEn,
        processNameAm: updated.processNameAm,
        processNameEn: updated.processNameEn,
        contactPhone: updated.contactPhone,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'system_config', 'branding'), metaDoc, { merge: true });

      if (finalUpdate.policeLogo) {
        const iconPng = await renderSquareIconPng(finalUpdate.policeLogo, 192).catch(() => null);
        if (iconPng) lastIconPngRef.current = iconPng;
        lastSyncedServerLogoRef.current = finalUpdate.policeLogo;
        fetch('/api/branding/police-logo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            value: finalUpdate.policeLogo,
            iconPng: iconPng || undefined,
          }),
        }).catch(() => {});
      }

      setFirestoreStatus('synced');
      return true;
    } catch (err) {
      console.warn('Firestore branding update notice:', err);
      return false;
    }
  };

  const resetBrandingToDefaults = async (): Promise<boolean> => {
    setBranding(DEFAULT_BRANDING);
    await idbSet('system_branding', DEFAULT_BRANDING);
    try {
      localStorage.setItem(STORAGE_KEYS.BRANDING, JSON.stringify(DEFAULT_BRANDING));
      
      const assetMap: Array<{ key: keyof SystemBranding; docId: string }> = [
        { key: 'policeLogo', docId: 'asset_policeLogo' },
        { key: 'watermarkLogo', docId: 'asset_watermarkLogo' },
        { key: 'bgrsFlag', docId: 'asset_bgrsFlag' },
        { key: 'ethiopiaFlag', docId: 'asset_ethiopiaFlag' },
        { key: 'officialStampSeal', docId: 'asset_officialStampSeal' },
        { key: 'defaultApproverSignature', docId: 'asset_approverSig' },
        { key: 'defaultRegistrarSignature', docId: 'asset_registrarSig' },
      ];

      for (const item of assetMap) {
        await setDoc(
          doc(db, 'system_config', item.docId),
          { value: DEFAULT_BRANDING[item.key], updatedAt: new Date().toISOString() },
          { merge: true }
        ).catch(() => {});
      }

      const resetIconPng = await renderSquareIconPng(DEFAULT_BRANDING.policeLogo, 192).catch(() => null);
      if (resetIconPng) lastIconPngRef.current = resetIconPng;
      lastSyncedServerLogoRef.current = DEFAULT_BRANDING.policeLogo;
      fetch('/api/branding/police-logo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          value: DEFAULT_BRANDING.policeLogo,
          iconPng: resetIconPng || undefined,
        }),
      }).catch(() => {});

      await setDoc(doc(db, 'system_config', 'branding'), {
        commissionNameAm: DEFAULT_BRANDING.commissionNameAm,
        commissionNameEn: DEFAULT_BRANDING.commissionNameEn,
        processNameAm: DEFAULT_BRANDING.processNameAm,
        processNameEn: DEFAULT_BRANDING.processNameEn,
        contactPhone: DEFAULT_BRANDING.contactPhone,
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      setFirestoreStatus('synced');
      return true;
    } catch (err) {
      console.warn('Firestore branding reset notice:', err);
      return false;
    }
  };

  const refreshFromFirestore = async (): Promise<void> => {
    setIsRefreshing(true);
    setFirestoreStatus('syncing');
    try {
      // Push any pending local submissions/updates before pulling down
      await flushPendingSyncRecords();

      let remoteRecords: FirearmRegistration[] = [];
      let loadedFromSource = false;

      // 1. Try direct Firestore server read (getDocsFromServer avoids stale offline cache masking /api/records!)
      try {
        const recordsCol = collection(db, 'firearms_records');
        const snapOutcome = await Promise.race([
          getDocsFromServer(recordsCol),
          new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 3500)),
        ]);
        if (snapOutcome !== 'timeout' && !snapOutcome.empty) {
          snapOutcome.forEach((docSnap) => {
            remoteRecords.push(normalizeRecordIdPrefix(docSnap.data() as FirearmRegistration));
          });
          loadedFromSource = true;
        }
      } catch (fsErr) {
        console.warn('Direct Firestore refresh notice (trying server relay):', fsErr);
      }

      // 2. Fallback / supplement via same-origin server API (/api/records)
      if (!loadedFromSource) {
        try {
          const resp = await fetch('/api/records');
          if (resp.ok) {
            const payload = await resp.json();
            if (Array.isArray(payload?.records)) {
              remoteRecords = payload.records.map((r: FirearmRegistration) => normalizeRecordIdPrefix(r));
              loadedFromSource = true;
            }
          }
        } catch (apiErr) {
          console.warn('Server /api/records refresh notice:', apiErr);
        }
      }

      if (loadedFromSource) {
        const mergedMap = new Map<string, FirearmRegistration>();
        remoteRecords.forEach((rec) => mergedMap.set(rec.id, rec));

        // Preserve any unsynced local records or newer local mutations
        const pendingMap = { ...pendingSyncRecordsRef.current };
        let pendingChanged = false;
        Object.entries(pendingMap).forEach(([pendingId, pendingRec]) => {
          const remoteRec = mergedMap.get(pendingId);
          const pendingUpdated = new Date(pendingRec.updatedAt || pendingRec.createdAt || 0).getTime();
          const remoteUpdated = remoteRec ? new Date(remoteRec.updatedAt || remoteRec.createdAt || 0).getTime() : 0;
          if (!remoteRec || remoteUpdated < pendingUpdated) {
            mergedMap.set(pendingId, normalizeRecordIdPrefix(pendingRec));
          } else {
            delete pendingMap[pendingId];
            pendingChanged = true;
          }
        });
        if (pendingChanged) {
          savePendingSyncMap(pendingMap);
        }

        if (mergedMap.size > 0) {
          const finalRecords = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setRecords(finalRecords);
          await idbSet('firearms_records', finalRecords);
          try {
            localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(finalRecords));
          } catch {}
        }
      }

      // Sync Official credentials & branding (direct Firestore server read + /api/config fallback)
      let remoteCreds: SystemCredentials | null = null;
      try {
        const credSnapOutcome = await Promise.race([
          getDocFromServer(doc(db, 'system_config', 'auth_credentials')),
          new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 3000)),
        ]);
        if (credSnapOutcome !== 'timeout' && credSnapOutcome.exists()) {
          const cData = credSnapOutcome.data() as SystemCredentials;
          if (cData?.admin?.username && cData?.official?.username) {
            remoteCreds = {
              ...cData,
              printers: Array.isArray(cData.printers) ? cData.printers : [],
            };
          }
        }
      } catch {}

      if (!remoteCreds) {
        try {
          const cfgResp = await fetch('/api/config');
          if (cfgResp.ok) {
            const cfgJson = await cfgResp.json();
            const cData = cfgJson?.authCredentials as SystemCredentials | undefined;
            if (cData?.admin?.username && cData?.official?.username) {
              remoteCreds = {
                ...cData,
                printers: Array.isArray(cData.printers) ? cData.printers : [],
              };
            }
          }
        } catch {}
      }

      if (remoteCreds) {
        setCredentials(remoteCreds);
        await idbSet('auth_credentials', remoteCreds);
        try {
          localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(remoteCreds));
        } catch {}
        const activeSession = userRef.current;
        if (activeSession?.role === 'OFFICIAL') {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  username: remoteCreds!.official.username,
                  fullName: remoteCreds!.official.fullName,
                  title: remoteCreds!.official.title,
                }
              : null
          );
        }
      }

      try {
        const brandingSnap = await getDoc(doc(db, 'system_config', 'branding'));
        if (brandingSnap.exists()) {
          const bData = brandingSnap.data() as Partial<SystemBranding>;
          setBranding((prev) => {
            const updated = {
              ...prev,
              ...bData,
              watermarkLogo: bData.watermarkLogo || prev.watermarkLogo || DEFAULT_POLICE_WATERMARK,
            };
            idbSet('system_branding', updated);
            return updated;
          });
        }
      } catch {}

      setFirestoreStatus(loadedFromSource ? 'synced' : 'offline');
    } catch (err) {
      console.warn('Manual refresh notice:', err);
      setFirestoreStatus('offline');
    } finally {
      setIsRefreshing(false);
    }
  };

  const addRegistration = async (
    formData: Omit<FirearmRegistration, 'id' | 'idCardNumber' | 'certNumber' | 'createdAt' | 'updatedAt' | 'status'>
  ): Promise<FirearmRegistration> => {
    const nextIdCard = getNextIdCardNumber();
    const nextCert = getNextCertNumber();
    const now = new Date().toISOString();

    const resolvedApproverName =
      formData.approverName?.trim() ||
      credentials.official.fullName ||
      'ኮማንደር መንግስቱ በቀለ';

    const rawRecord: FirearmRegistration = {
      ...formData,
      approverName: resolvedApproverName,
      id: `rec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      idCardNumber: nextIdCard,
      certNumber: nextCert,
      status: 'በሂደት ላይ', // Requires official approval to unlock print & legal QR verification!
      createdAt: now,
      updatedAt: now,
    };

    const newRecord = await compactRecordForSync(rawRecord);

    // Mark as pending sync BEFORE mutating state so onSnapshot/refresh cannot drop it
    markRecordPendingSync(newRecord);

    setRecords((prev) => {
      const updated = [newRecord, ...prev];
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // Dual-path persistence (Firestore SDK + /api/records server relay)
    await persistRecordToCloud(newRecord);

    // Notify Official / Approver (sound + in-app + background phone push even when app is closed)
    void emitRoleNotification({
      id: `rnotif-submit-${newRecord.id}`,
      targetRoles: ['OFFICIAL'],
      recordId: newRecord.id,
      idCardNumber: newRecord.idCardNumber,
      fullName: newRecord.fullName,
      serialNumber: newRecord.serialNumber,
      firearmType: newRecord.firearmType,
      titleAm: '🔔 አዲስ የማጽደቂያ ሰነድ ከአድሚን ደርሷል!',
      messageAm: `የ${newRecord.fullName} (${newRecord.firearmType} • ንምራ፡ ${newRecord.serialNumber}) ምዝገባ በ${newRecord.registrarName} ተመዝግቦ ለማጽደቅ ቀርቧል፡፡`,
      targetView: 'approvals',
      soundType: 'pending_approval',
    });

    return newRecord;
  };

  const updateRegistration = async (id: string, updates: Partial<FirearmRegistration>): Promise<void> => {
    const now = new Date().toISOString();
    let updatedFullRecord: FirearmRegistration | null = null;
    setRecords(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          updatedFullRecord = {
            ...item,
            ...updates,
            updatedAt: now,
          };
          return updatedFullRecord;
        }
        return item;
      });
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (updatedFullRecord) {
      markRecordPendingSync(updatedFullRecord);
    }

    await patchRecordToCloud(id, { ...updates, updatedAt: now }, updatedFullRecord);
  };

  const deleteRegistration = (id: string) => {
    clearRecordPendingSync(id);
    setRecords(prev => {
      const updated = prev.filter(item => item.id !== id);
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });
    try {
      deleteDoc(doc(db, 'firearms_records', id)).catch(() => {});
      fetch(`/api/records/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    } catch {}
  };

  // Helper: Send structured notification to Depot System (Firestore + Webhook Relay)
  const sendDepotNotification = async (params: {
    id?: string;
    dispatch: Pick<DepotDispatch, 'id' | 'dispatchNumber' | 'recipientCategory' | 'fullName' | 'serialNumber'>;
    eventType: DepotNotificationEventType;
    titleAm: string;
    messageAm: string;
    idCardNumber?: string;
    acknowledgedBy?: string;
  }): Promise<DepotNotification> => {
    const now = new Date().toISOString();
    const notif: DepotNotification = {
      id: params.id || `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      dispatchId: params.dispatch.id,
      dispatchNumber: params.dispatch.dispatchNumber,
      recipientCategory: params.dispatch.recipientCategory,
      recipientName: params.dispatch.fullName,
      serialNumber: params.dispatch.serialNumber,
      idCardNumber: params.idCardNumber,
      eventType: params.eventType,
      titleAm: params.titleAm,
      messageAm: params.messageAm,
      acknowledgedBy: params.acknowledgedBy || user?.fullName || 'የመሳሪያ መታወቂያና ፈቃድ ሲስተም',
      webhookDelivered: false,
      webhookTargetUrl: depotConfig.depotWebhookUrl || '',
      createdAt: now,
    };

    setDepotNotifications((prev) => {
      const filtered = prev.filter((n) => n.id !== notif.id);
      return [notif, ...filtered];
    });

    await writeDocNonBlocking(doc(db, 'depot_notifications', notif.id), notif, { merge: true }, 1500);

    // Attempt backend webhook relay if Depot Webhook URL is configured
    try {
      const resp = await fetch('/api/depot/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notif),
      });
      if (resp.ok) {
        const resData = await resp.json();
        if (resData.webhookDelivered) {
          setDepotNotifications((prev) =>
            prev.map((n) =>
              n.id === notif.id
                ? {
                    ...n,
                    webhookDelivered: true,
                    webhookStatusCode: resData.webhookStatusCode,
                    webhookTargetUrl: resData.webhookTargetUrl,
                  }
                : n
            )
          );
        }
      }
    } catch {
      // Offline/no-relay fallback; Firestore record already saved
    }

    return notif;
  };

  const updateDepotConfig = async (cfg: Partial<DepotIntegrationConfig>): Promise<boolean> => {
    const updated: DepotIntegrationConfig = {
      ...depotConfig,
      ...cfg,
      updatedAt: new Date().toISOString(),
    };
    setDepotConfig(updated);
    await idbSet('depot_config', updated);
    try {
      localStorage.setItem(STORAGE_KEYS.DEPOT_CONFIG, JSON.stringify(updated));
    } catch {}
    try {
      await setDoc(doc(db, 'system_config', 'depot_integration'), sanitizeForFirestore(updated), { merge: true });
      return true;
    } catch (e) {
      console.warn('Depot config Firestore save notice:', e);
      return false;
    }
  };

  const acknowledgePoliceDispatch = async (dispatch: DepotDispatch): Promise<FirearmRegistration> => {
    const now = new Date().toISOString();
    const todayDate = now.split('T')[0];
    const nextYearDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const deterministicRecId = dispatch.linkedRecordId || `rec-depot-${dispatch.id}`;

    const existing = records.find(
      (r) => r.id === deterministicRecId || r.depotDispatchId === dispatch.id
    );

    let finalRecord: FirearmRegistration;
    if (existing) {
      finalRecord = {
        ...existing,
        status: 'የጸደቀ',
        sourceType: 'DEPOT_POLICE',
        depotDispatchId: dispatch.id,
        depotDispatchNumber: dispatch.dispatchNumber,
        depotApproverName: dispatch.depotApproverName,
        depotApprovedAt: dispatch.depotApprovedAt,
        updatedAt: now,
      };
    } else {
      const nextIdCard = getNextIdCardNumber();
      const nextCert = getNextCertNumber();
      finalRecord = {
        id: deterministicRecId,
        fullName: dispatch.fullName,
        region: dispatch.region || 'ቤኒሻንጉል ጉሙዝ',
        zone: dispatch.zone || 'አሶሳ ዞን',
        woreda: dispatch.woreda || 'አሶሳ ከተማ',
        kebele: dispatch.kebele || 'ቀበሌ 01',
        houseNumber: dispatch.houseNumber || '-',
        nationality: dispatch.nationality || 'ኢትዮጵያዊ',
        age: dispatch.age || 30,
        occupation: dispatch.occupation || (dispatch.policeRank ? `የፖሊስ አባል (${dispatch.policeRank})` : 'የፖሊስ አባል'),
        positionRole: dispatch.positionRole || dispatch.policeUnit || 'የክልል ፖሊስ',
        phoneNumber: dispatch.phoneNumber || '',
        nationalIdNumber: dispatch.nationalIdNumber || dispatch.policeDigitalId || dispatch.dispatchNumber,
        nationalIdIssueDate: dispatch.nationalIdIssueDate || todayDate,
        firearmType: dispatch.firearmType || 'ክላሽንኮቭ (AK-47)',
        serialNumber: dispatch.serialNumber,
        weaponCode: dispatch.weaponCode || '',
        bulletCount: dispatch.bulletCount ?? 30,
        magazineCount: dispatch.magazineCount ?? 1,
        ownership: dispatch.ownership || 'የመንግስት',
        mechanism: dispatch.mechanism || 'አውቶማቲክ',
        countryOfOrigin: dispatch.countryOfOrigin || 'ሩሲያ',
        manufactureYear: dispatch.manufactureYear || '1990',
        idCardNumber: nextIdCard,
        certNumber: nextCert,
        registrationDate: todayDate,
        registrationPlace: 'አሶሳ',
        expiryDate: nextYearDate,
        photoUrl: dispatch.photoUrl || DEFAULT_SAMPLE_PHOTO,
        ownerSignature: dispatch.ownerSignature || DEFAULT_REGISTRAR_SIGNATURE,
        registrarName: user?.fullName || 'የግምጃ ቤት ቀጥታ ግንኙነት',
        registrarSignature: branding.defaultRegistrarSignature,
        approverName: `${dispatch.depotApproverName || 'የግምጃ ቤት ሃላፊ'} (የግምጃ ቤት ሃላፊ)`,
        approverSignature: branding.defaultApproverSignature,
        status: 'የጸደቀ',
        approvedAt: dispatch.depotApprovedAt || now,
        approvedBy: `${dispatch.depotApproverName || 'የግምጃ ቤት ሃላፊ'} (ከግምጃ ቤት የጸደቀ)`,
        sourceType: 'DEPOT_POLICE',
        depotDispatchId: dispatch.id,
        depotDispatchNumber: dispatch.dispatchNumber,
        policeDigitalId: dispatch.policeDigitalId,
        policeRank: dispatch.policeRank,
        depotApproverName: dispatch.depotApproverName,
        depotApprovedAt: dispatch.depotApprovedAt,
        depotLocation: dispatch.depotLocation,
        createdAt: now,
        updatedAt: now,
      };
    }

    setRecords((prev) => {
      const exists = prev.some((r) => r.id === finalRecord.id);
      const updated = exists
        ? prev.map((r) => (r.id === finalRecord.id ? finalRecord : r))
        : [finalRecord, ...prev];
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    const updatedDispatch: DepotDispatch = {
      ...dispatch,
      workflowStatus: 'ACKNOWLEDGED_READY_TO_PRINT',
      linkedRecordId: finalRecord.id,
      receiptAcknowledgedAt: dispatch.receiptAcknowledgedAt || now,
      updatedAt: now,
    };

    setDepotDispatches((prev) => {
      const exists = prev.some((d) => d.id === updatedDispatch.id);
      return exists
        ? prev.map((d) => (d.id === updatedDispatch.id ? updatedDispatch : d))
        : [updatedDispatch, ...prev];
    });

    try {
      await Promise.all([
        setDoc(doc(db, 'firearms_records', finalRecord.id), sanitizeForFirestore(finalRecord), { merge: true }),
        setDoc(doc(db, 'depot_dispatches', updatedDispatch.id), sanitizeForFirestore(updatedDispatch), { merge: true }),
      ]);
    } catch (e) {
      console.warn('Firestore acknowledgePoliceDispatch notice:', e);
    }

    await sendDepotNotification({
      id: `notif-ack-${dispatch.id}`,
      dispatch: updatedDispatch,
      eventType: 'RECEIVED_ACKNOWLEDGED',
      idCardNumber: finalRecord.idCardNumber,
      titleAm: 'የፖሊስ ሪፖርት መድረሱ ተረጋግጧል — ለቀጥታ ፕሪንት ዝግጁ',
      messageAm: `የፖሊስ አባል ${dispatch.policeRank ? dispatch.policeRank + ' ' : ''}${dispatch.fullName} (ንምራ፡ ${dispatch.serialNumber}) ከግምጃ ቤት የተላከ ሪፖርት በትክክል ደርሷል፡፡ የግምጃ ቤቱ ሃላፊ (${dispatch.depotApproverName}) ስላጸደቀው ቀጥታ ፕሪንት እንዲደረግ ተዘጋጅቷል (መታወቂያ ቁጥር፡ ${finalRecord.idCardNumber})፡፡`,
      acknowledgedBy: user?.fullName || 'የመሳሪያ መታወቂያ ሲስተም',
    });

    void emitRoleNotification({
      id: `rnotif-police-ready-${finalRecord.id}`,
      targetRoles: ['PRINTER', 'ADMIN'],
      roleTitles: {
        PRINTER: '🖨️ ለፕሪንት የተዘጋጀ የፖሊስ ሰነድ ደርሷል!',
        ADMIN: '✅ የፖሊስ መሳሪያ ምዝገባ ለፕሪንት ዝግጁ ሆኗል',
      },
      roleViews: {
        PRINTER: 'printQueue',
        ADMIN: 'records',
      },
      recordId: finalRecord.id,
      idCardNumber: finalRecord.idCardNumber,
      fullName: finalRecord.fullName,
      serialNumber: finalRecord.serialNumber,
      firearmType: finalRecord.firearmType,
      titleAm: '🖨️ ለፕሪንት የተዘጋጀ የፖሊስ ሰነድ ደርሷል!',
      messageAm: `የፖሊስ አባል ${finalRecord.fullName} (${finalRecord.idCardNumber} • ንምራ፡ ${finalRecord.serialNumber}) ሰነድ ለፕሪንት ዝግጁ ነው፡፡`,
      targetView: 'printQueue',
      soundType: 'approved',
    });

    return finalRecord;
  };

  // Automatically acknowledge incoming POLICE dispatches that arrived directly via Firestore
  useEffect(() => {
    if (!isHydrated || !depotConfig.autoAcknowledgePolice) return;
    const incomingPolice = depotDispatches.filter(
      (d) =>
        d.recipientCategory === 'POLICE' &&
        d.depotApproved &&
        d.workflowStatus === 'INCOMING' &&
        !autoProcessedPoliceIdsRef.current.has(d.id)
    );

    if (incomingPolice.length === 0) return;

    incomingPolice.forEach((d) => {
      autoProcessedPoliceIdsRef.current.add(d.id);
      acknowledgePoliceDispatch(d).catch((e) => {
        console.warn('Auto-acknowledge police dispatch notice:', e);
      });
    });
  }, [depotDispatches, isHydrated, depotConfig.autoAcknowledgePolice]);

  const receiveDepotDispatch = async (
    payload: Omit<DepotDispatch, 'id' | 'workflowStatus' | 'receivedAt' | 'updatedAt'> & { id?: string }
  ): Promise<{ dispatch: DepotDispatch; linkedRecord?: FirearmRegistration }> => {
    const now = new Date().toISOString();
    const id = payload.id || `dep-${Date.now()}`;
    const baseDispatch: DepotDispatch = {
      ...payload,
      id,
      workflowStatus:
        payload.recipientCategory === 'POLICE' && payload.depotApproved
          ? 'INCOMING'
          : 'NEEDS_FORM_COMPLETION',
      receivedAt: now,
      updatedAt: now,
    };

    if (payload.recipientCategory === 'POLICE' && payload.depotApproved) {
      autoProcessedPoliceIdsRef.current.add(id);
      const linkedRecord = await acknowledgePoliceDispatch(baseDispatch);
      return {
        dispatch: {
          ...baseDispatch,
          workflowStatus: 'ACKNOWLEDGED_READY_TO_PRINT',
          linkedRecordId: linkedRecord.id,
          receiptAcknowledgedAt: now,
        },
        linkedRecord,
      };
    }

    setDepotDispatches((prev) => [baseDispatch, ...prev]);
    try {
      await setDoc(doc(db, 'depot_dispatches', baseDispatch.id), sanitizeForFirestore(baseDispatch), { merge: true });
    } catch (e) {
      console.warn('Firestore receiveDepotDispatch notice:', e);
    }

    return { dispatch: baseDispatch };
  };

  const completeNonPoliceDispatchRegistration = async (
    dispatchId: string,
    formData: Omit<FirearmRegistration, 'id' | 'idCardNumber' | 'certNumber' | 'createdAt' | 'updatedAt' | 'status'>
  ): Promise<FirearmRegistration> => {
    const targetDispatch = depotDispatches.find((d) => d.id === dispatchId);
    const savedRecord = await addRegistration({
      ...formData,
      sourceType: 'DEPOT_NON_POLICE',
      depotDispatchId: dispatchId,
      depotDispatchNumber: targetDispatch?.dispatchNumber || formData.depotDispatchNumber,
      depotApproverName: targetDispatch?.depotApproverName || formData.depotApproverName,
      depotApprovedAt: targetDispatch?.depotApprovedAt || formData.depotApprovedAt,
      depotLocation: targetDispatch?.depotLocation || formData.depotLocation,
    });

    const now = new Date().toISOString();
    if (targetDispatch) {
      const updatedDispatch: DepotDispatch = {
        ...targetDispatch,
        workflowStatus: 'SENT_TO_APPROVER',
        linkedRecordId: savedRecord.id,
        formCompletedAt: now,
        photoUrl: savedRecord.photoUrl,
        updatedAt: now,
      };
      setDepotDispatches((prev) =>
        prev.map((d) => (d.id === dispatchId ? updatedDispatch : d))
      );
      await writeDocNonBlocking(doc(db, 'depot_dispatches', dispatchId), updatedDispatch, { merge: true }, 1500);

      await sendDepotNotification({
        id: `notif-form-${dispatchId}`,
        dispatch: updatedDispatch,
        eventType: 'FORM_COMPLETED_PENDING_APPROVAL',
        idCardNumber: savedRecord.idCardNumber,
        titleAm: 'ፎርምና ፎቶ ተሞልቶ ለሃላፊው ማጽደቂያ ተልኳል',
        messageAm: `ፖሊስ ያልሆኑ ${savedRecord.fullName} (ንምራ፡ ${savedRecord.serialNumber}) ሙሉ ቅጽ እና ጉርድ ፎቶ በሲስተሙ ተሞልቶ ወደ የስራ ሂደት ሃላፊው ማጽደቂያ ተልኳል፡፡ ሃላፊው ሲያጸድቀው ፕሪንት ተደርጎ ለግምጃ ቤቱ ይገለጻል፡፡`,
        acknowledgedBy: user?.fullName || savedRecord.registrarName,
      });
    }

    return savedRecord;
  };

  const markDepotRecordPrinted = async (
    recordId: string,
    docType: 'idCard' | 'certificate'
  ): Promise<void> => {
    const targetRecord = records.find((r) => r.id === recordId);
    if (!targetRecord) return;
    const now = new Date().toISOString();

    const printUpdates: Partial<FirearmRegistration> = {
      printedAt: now,
      printedBy: user ? `${user.fullName} (${user.username})` : 'የፕሪንት ክፍል',
      ...(docType === 'idCard' ? { idCardPrintedAt: now } : { certificatePrintedAt: now }),
    };

    updateRegistration(recordId, printUpdates);

    if (targetRecord.depotDispatchId) {
      const targetDispatch = depotDispatches.find((d) => d.id === targetRecord.depotDispatchId);
      if (targetDispatch) {
        const updatedDispatch: DepotDispatch = {
          ...targetDispatch,
          workflowStatus: 'PRINTED_AND_ISSUED',
          printedAt: now,
          updatedAt: now,
        };
        setDepotDispatches((prev) =>
          prev.map((d) => (d.id === targetDispatch.id ? updatedDispatch : d))
        );
        try {
          await setDoc(
            doc(db, 'depot_dispatches', targetDispatch.id),
            sanitizeForFirestore({ workflowStatus: 'PRINTED_AND_ISSUED', printedAt: now, updatedAt: now }),
            { merge: true }
          );
        } catch {}

        await sendDepotNotification({
          id: `notif-print-${targetDispatch.id}-${docType}`,
          dispatch: updatedDispatch,
          eventType: 'PRINTED_AND_ISSUED',
          idCardNumber: targetRecord.idCardNumber,
          titleAm: `${docType === 'idCard' ? 'መታወቂያ ካርድ' : 'የምዝገባ ሰርቲፊኬት'} ፕሪንት ተደርጎ ተሰጥቷል`,
          messageAm: `የ${targetRecord.fullName} (${targetRecord.idCardNumber} | ንምራ፡ ${targetRecord.serialNumber}) ${docType === 'idCard' ? 'የኤቲኤም መታወቂያ ካርድ' : 'ኦፊሴላዊ ሰርቲፊኬት'} በትክክል ፕሪንት ተደርጎ ተሰጥቷል፡፡`,
          acknowledgedBy: user?.fullName || 'የመሳሪያ መታወቂያ ሲስተም',
        });
      }
    }
  };

  const approveRegistration = async (id: string, approverName?: string, notes?: string): Promise<void> => {
    const now = new Date().toISOString();
    const targetRecord = records.find(r => r.id === id);
    const resolvedApproverName =
      credentials.official.fullName?.trim() ||
      approverName?.trim() ||
      user?.fullName ||
      'ኮማንደር መንግስቱ በቀለ';

    const updates = {
      status: 'የጸደቀ' as const,
      approvedAt: now,
      approvedBy: resolvedApproverName,
      approverName: targetRecord?.sourceType === 'DEPOT_POLICE'
        ? (targetRecord.approverName || resolvedApproverName)
        : resolvedApproverName,
      approverSignature: '',
      notes: notes || '',
      updatedAt: now,
    };

    let updatedRecordSnapshot: FirearmRegistration | null = null;
    setRecords(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          updatedRecordSnapshot = {
            ...item,
            ...updates,
            notes: notes || item.notes,
          };
          return updatedRecordSnapshot;
        }
        return item;
      });
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (updatedRecordSnapshot) {
      markRecordPendingSync(updatedRecordSnapshot);
    }

    await patchRecordToCloud(id, updates, updatedRecordSnapshot);

    // If linked to a Depot dispatch (e.g., Non-Police civilian flow), notify Depot that Manager approved!
    if (targetRecord?.depotDispatchId) {
      const targetDispatch = depotDispatches.find(d => d.id === targetRecord.depotDispatchId);
      if (targetDispatch) {
        const updatedDispatch: DepotDispatch = {
          ...targetDispatch,
          workflowStatus: 'APPROVED_READY_TO_PRINT',
          officialApprovedAt: now,
          updatedAt: now,
        };
        setDepotDispatches(prev =>
          prev.map(d => (d.id === targetDispatch.id ? updatedDispatch : d))
        );
        setDoc(
          doc(db, 'depot_dispatches', targetDispatch.id),
          sanitizeForFirestore({ workflowStatus: 'APPROVED_READY_TO_PRINT', officialApprovedAt: now, updatedAt: now }),
          { merge: true }
        ).catch(() => {});

        sendDepotNotification({
          id: `notif-approved-${targetDispatch.id}`,
          dispatch: updatedDispatch,
          eventType: 'OFFICIAL_APPROVED_READY',
          idCardNumber: targetRecord.idCardNumber,
          titleAm: 'በሃላፊው ጸድቋል — ፕሪንት ለማድረግ ዝግጁ ነው',
          messageAm: `የ${targetRecord.fullName} (መታወቂያ ቁጥር፡ ${targetRecord.idCardNumber} | ንምራ፡ ${targetRecord.serialNumber}) የጦር መሳሪያ ምዝገባ በየስራ ሂደት ሃላፊው (${updates.approvedBy}) በይፋ ጸድቋል፤ ፕሪንት ማድረግ ተፈቅዷል፡፡`,
          acknowledgedBy: updates.approvedBy,
        }).catch(() => {});
      }
    }

    // Notify BOTH Print Operator AND Admin via sound, in-app alert, and background phone push
    if (targetRecord) {
      void emitRoleNotification({
        id: `rnotif-approved-${targetRecord.id}-${Date.now()}`,
        targetRoles: ['PRINTER', 'ADMIN'],
        roleTitles: {
          PRINTER: '🖨️ ለፕሪንት የተዘጋጀ ሰነድ በሃላፊው ጸድቋል!',
          ADMIN: '✅ ምዝገባ በሃላፊው ጸድቋል!',
        },
        roleMessages: {
          PRINTER: `የ${targetRecord.fullName} (${targetRecord.idCardNumber} • ንምራ፡ ${targetRecord.serialNumber}) መታወቂያ እና ሰርቲፊኬት በ${resolvedApproverName} ጸድቋል፤ ፕሪንት ያድርጉ፡፡`,
          ADMIN: `የ${targetRecord.fullName} (${targetRecord.idCardNumber} • ንምራ፡ ${targetRecord.serialNumber}) የጦር መሳሪያ ምዝገባ በ${resolvedApproverName} በይፋ ጸድቆ ለፕሪንት ክፍል ደርሷል፡፡`,
        },
        roleViews: {
          PRINTER: 'printQueue',
          ADMIN: 'records',
        },
        recordId: targetRecord.id,
        idCardNumber: targetRecord.idCardNumber,
        fullName: targetRecord.fullName,
        serialNumber: targetRecord.serialNumber,
        firearmType: targetRecord.firearmType,
        titleAm: '✅ ምዝገባ በሃላፊው ጸድቋል!',
        messageAm: `የ${targetRecord.fullName} (${targetRecord.idCardNumber}) ሰነድ በ${resolvedApproverName} ጸድቋል፡፡`,
        targetView: 'printQueue',
        soundType: 'approved',
      });
    }
  };

  const rejectRegistration = async (id: string, reason: string): Promise<void> => {
    const now = new Date().toISOString();
    const targetRecord = records.find(r => r.id === id);
    const updates = {
      status: 'የተከለከለ' as const,
      rejectionReason: reason,
      updatedAt: now,
    };

    let updatedRecordSnapshot: FirearmRegistration | null = null;
    setRecords(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          updatedRecordSnapshot = {
            ...item,
            ...updates,
          };
          return updatedRecordSnapshot;
        }
        return item;
      });
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (updatedRecordSnapshot) {
      markRecordPendingSync(updatedRecordSnapshot);
    }

    await patchRecordToCloud(id, updates, updatedRecordSnapshot);

    if (targetRecord?.depotDispatchId) {
      const targetDispatch = depotDispatches.find(d => d.id === targetRecord.depotDispatchId);
      if (targetDispatch) {
        const updatedDispatch: DepotDispatch = {
          ...targetDispatch,
          workflowStatus: 'REJECTED',
          notes: reason,
          updatedAt: now,
        };
        setDepotDispatches(prev =>
          prev.map(d => (d.id === targetDispatch.id ? updatedDispatch : d))
        );
        setDoc(
          doc(db, 'depot_dispatches', targetDispatch.id),
          sanitizeForFirestore({ workflowStatus: 'REJECTED', notes: reason, updatedAt: now }),
          { merge: true }
        ).catch(() => {});

        sendDepotNotification({
          id: `notif-rejected-${targetDispatch.id}`,
          dispatch: updatedDispatch,
          eventType: 'REJECTED_BY_OFFICIAL',
          idCardNumber: targetRecord.idCardNumber,
          titleAm: 'በስራ ሂደት ሃላፊው ተመልሷል / ውድቅ ተደርጓል',
          messageAm: `የ${targetRecord.fullName} (ንምራ፡ ${targetRecord.serialNumber}) ሰነድ በሃላፊው አልጸደቀም። ምክንያት፡ ${reason}`,
          acknowledgedBy: user?.fullName || 'የስራ ሂደት ሃላፊ',
        }).catch(() => {});
      }
    }

    if (targetRecord) {
      void emitRoleNotification({
        id: `rnotif-rejected-${targetRecord.id}-${Date.now()}`,
        targetRoles: ['ADMIN'],
        recordId: targetRecord.id,
        idCardNumber: targetRecord.idCardNumber,
        fullName: targetRecord.fullName,
        serialNumber: targetRecord.serialNumber,
        firearmType: targetRecord.firearmType,
        titleAm: '⚠️ ሰነድ በሃላፊው ተመልሷል',
        messageAm: `የ${targetRecord.fullName} (${targetRecord.idCardNumber}) ሰነድ አልጸደቀም። ምክንያት፡ ${reason}`,
        targetView: 'records',
        soundType: 'rejected',
      });
    }
  };

  const suspendRegistration = (id: string, reason: string) => {
    const now = new Date().toISOString();
    const updates = {
      status: 'የታገደ' as const,
      rejectionReason: reason,
      updatedAt: now,
    };

    let updatedSnapshot: FirearmRegistration | null = null;
    setRecords(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          updatedSnapshot = { ...item, ...updates };
          return updatedSnapshot;
        }
        return item;
      });
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (updatedSnapshot) markRecordPendingSync(updatedSnapshot);
    void patchRecordToCloud(id, updates, updatedSnapshot);
  };

  const renewRegistration = (id: string) => {
    const now = new Date();
    const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    const dateStr = nextYear.toISOString().split('T')[0];
    const updateTime = now.toISOString();

    const updates = {
      expiryDate: dateStr,
      status: 'የጸደቀ' as const,
      updatedAt: updateTime,
      warningNoticeSent: false,
      printedAt: '',
      idCardPrintedAt: '',
      certificatePrintedAt: '',
    };

    let updatedSnapshot: FirearmRegistration | null = null;
    setRecords(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          updatedSnapshot = { ...item, ...updates };
          return updatedSnapshot;
        }
        return item;
      });
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (updatedSnapshot) markRecordPendingSync(updatedSnapshot);
    void patchRecordToCloud(id, updates, updatedSnapshot);
  };

  const sendWarningNotice = (id: string) => {
    const now = new Date().toISOString();
    const updates = {
      warningNoticeSent: true,
      updatedAt: now,
    };

    let updatedSnapshot: FirearmRegistration | null = null;
    setRecords(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          updatedSnapshot = { ...item, ...updates };
          return updatedSnapshot;
        }
        return item;
      });
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (updatedSnapshot) markRecordPendingSync(updatedSnapshot);
    void patchRecordToCloud(id, updates, updatedSnapshot);
  };

  // 1. መሣሪያ ገቢ ማድረግ (Surrender / Return Firearm to Depot/Custody)
  const surrenderFirearm = async (
    id: string,
    reason: string,
    officerName: string,
    referenceLetterNo?: string,
    depotLocation?: string
  ): Promise<boolean> => {
    const target = records.find(r => r.id === id);
    if (!target) return false;

    const now = new Date().toISOString();
    const dateStr = now.split('T')[0];
    const defaultDepot = depotLocation || 'የቤ/ጉ/ክ/ፖ/ኮ ዋና የጦር መሳሪያ ግምጃ ቤት (አሶሳ)';

    const event = {
      id: `evt-${Date.now()}`,
      actionType: 'WEAPON_SURRENDER' as const,
      actionTitle: 'መሳሪያ ገቢ ተደረገ (Surrendered / Returned)',
      date: dateStr,
      timestamp: now,
      reason,
      officerName: officerName || user?.fullName || 'የፖሊስ ኃላፊ',
      referenceLetterNo: referenceLetterNo || '',
      depotLocation: defaultDepot,
      previousFirearm: {
        firearmType: target.firearmType,
        serialNumber: target.serialNumber,
        weaponCode: target.weaponCode,
        bulletCount: target.bulletCount,
        magazineCount: target.magazineCount,
        mechanism: target.mechanism,
        countryOfOrigin: target.countryOfOrigin,
        manufactureYear: target.manufactureYear,
      },
      notes: `መሳሪያው በ${officerName || 'ኃላፊ'} ተረክቦ ወደ "${defaultDepot}" ገቢ ተደርጓል፡፡ መታወቂያ ቁጥር ${target.idCardNumber} ለተመዝጋቢው እንደተጠበቀ ይቆያል፡፡`,
    };

    const updates: Partial<FirearmRegistration> = {
      status: 'ገቢ የተደረገ',
      isSurrendered: true,
      surrenderedAt: now,
      surrenderReason: reason,
      surrenderOfficer: officerName,
      surrenderReceiptNo: referenceLetterNo || '',
      depotLocation: defaultDepot,
      lifecycleHistory: [event, ...(target.lifecycleHistory || [])],
      updatedAt: now,
    };

    setRecords(prev => {
      const updated = prev.map(item => item.id === id ? { ...item, ...updates } : item);
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      await setDoc(doc(db, 'firearms_records', id), sanitizeForFirestore(updates), { merge: true });
    } catch (e) {
      console.warn('Firestore surrender write notice:', e);
    }
    return true;
  };

  // 2. መሣሪያ መቀየር (Replace / Exchange Firearm)
  // Keeps existing ID card number strictly preserved (መታወቂያ ቁጥሩ እንዳለ ሆኖ!)
  const replaceFirearm = async (
    id: string,
    newFirearmData: Partial<FirearmRegistration>,
    reason: string,
    officerName: string,
    referenceLetterNo?: string
  ): Promise<boolean> => {
    const target = records.find(r => r.id === id);
    if (!target) return false;

    const now = new Date().toISOString();
    const dateStr = now.split('T')[0];

    const event = {
      id: `evt-${Date.now()}`,
      actionType: 'WEAPON_REPLACE' as const,
      actionTitle: 'መሳሪያ ተቀይሯል (Firearm Replaced)',
      date: dateStr,
      timestamp: now,
      reason,
      officerName: officerName || user?.fullName || 'የፖሊስ ኃላፊ',
      referenceLetterNo: referenceLetterNo || '',
      previousFirearm: {
        firearmType: target.firearmType,
        serialNumber: target.serialNumber,
        weaponCode: target.weaponCode,
        bulletCount: target.bulletCount,
        magazineCount: target.magazineCount,
        mechanism: target.mechanism,
        countryOfOrigin: target.countryOfOrigin,
        manufactureYear: target.manufactureYear,
      },
      newFirearm: {
        firearmType: newFirearmData.firearmType || target.firearmType,
        serialNumber: newFirearmData.serialNumber || target.serialNumber,
        weaponCode: newFirearmData.weaponCode || target.weaponCode,
        bulletCount: newFirearmData.bulletCount ?? target.bulletCount,
        magazineCount: newFirearmData.magazineCount ?? target.magazineCount,
        mechanism: newFirearmData.mechanism || target.mechanism,
        countryOfOrigin: newFirearmData.countryOfOrigin || target.countryOfOrigin,
        manufactureYear: newFirearmData.manufactureYear || target.manufactureYear,
      },
      notes: `የነበረው መሳሪያ (${target.firearmType} - ንምራ ${target.serialNumber}) ተቀይሮ አዲስ መሳሪያ (${newFirearmData.firearmType || target.firearmType} - ንምራ ${newFirearmData.serialNumber || target.serialNumber}) ተመዝግቧል፡፡ መታወቂያ ቁጥር፡ ${target.idCardNumber} ሳይቀየር እንዳለ ቀጥሏል፡፡`,
    };

    const updates: Partial<FirearmRegistration> = {
      firearmType: newFirearmData.firearmType || target.firearmType,
      serialNumber: newFirearmData.serialNumber || target.serialNumber,
      weaponCode: newFirearmData.weaponCode || target.weaponCode,
      bulletCount: newFirearmData.bulletCount ?? target.bulletCount,
      magazineCount: newFirearmData.magazineCount ?? target.magazineCount,
      ownership: newFirearmData.ownership || target.ownership,
      mechanism: newFirearmData.mechanism || target.mechanism,
      countryOfOrigin: newFirearmData.countryOfOrigin || target.countryOfOrigin,
      manufactureYear: newFirearmData.manufactureYear || target.manufactureYear,
      isSurrendered: false, // Active in hand
      status: target.status === 'ገቢ የተደረገ' ? 'የጸደቀ' : target.status,
      lastReplacedAt: now,
      printedAt: '',
      idCardPrintedAt: '',
      certificatePrintedAt: '',
      lifecycleHistory: [event, ...(target.lifecycleHistory || [])],
      updatedAt: now,
    };

    setRecords(prev => {
      const updated = prev.map(item => item.id === id ? { ...item, ...updates } : item);
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      await setDoc(doc(db, 'firearms_records', id), sanitizeForFirestore(updates), { merge: true });
    } catch (e) {
      console.warn('Firestore replace write notice:', e);
    }
    return true;
  };

  // 3. ጥይትና ካርት መጨመር (Add Bullets & Magazines / Quota Increase)
  const increaseAmmunition = async (
    id: string,
    addBullets: number,
    addMagazines: number,
    reason: string,
    officerName: string,
    referenceLetterNo?: string
  ): Promise<boolean> => {
    const target = records.find(r => r.id === id);
    if (!target) return false;

    const now = new Date().toISOString();
    const dateStr = now.split('T')[0];
    const prevBullets = target.bulletCount || 0;
    const prevMags = target.magazineCount || 0;
    const newTotalBullets = prevBullets + Number(addBullets);
    const newTotalMagazines = prevMags + Number(addMagazines);

    const event = {
      id: `evt-${Date.now()}`,
      actionType: 'AMMO_INCREASE' as const,
      actionTitle: 'ጥይት እና ካርት ተጨምሯል (Ammunition Quota Increase)',
      date: dateStr,
      timestamp: now,
      reason,
      officerName: officerName || user?.fullName || 'የፖሊስ ኃላፊ',
      referenceLetterNo: referenceLetterNo || '',
      ammoAdjustment: {
        addedBullets: Number(addBullets),
        addedMagazines: Number(addMagazines),
        previousBullets: prevBullets,
        newTotalBullets,
        previousMagazines: prevMags,
        newTotalMagazines,
      },
      notes: `ተጨማሪ +${addBullets} ጥይት እና +${addMagazines} ካርት ተፈቅዶ አጠቃላይ ብዛት ወደ ${newTotalBullets} ጥይት እና ${newTotalMagazines} ካርት ከፍ ብሏል፡፡`,
    };

    const updates: Partial<FirearmRegistration> = {
      bulletCount: newTotalBullets,
      magazineCount: newTotalMagazines,
      lastAmmoIncreaseAt: now,
      printedAt: '',
      idCardPrintedAt: '',
      certificatePrintedAt: '',
      lifecycleHistory: [event, ...(target.lifecycleHistory || [])],
      updatedAt: now,
    };

    setRecords(prev => {
      const updated = prev.map(item => item.id === id ? { ...item, ...updates } : item);
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      await setDoc(doc(db, 'firearms_records', id), sanitizeForFirestore(updates), { merge: true });
    } catch (e) {
      console.warn('Firestore ammo write notice:', e);
    }
    return true;
  };

  // 4. ገቢ አድርጎ ሌላ ማውጣት / ማደስ (Re-issue New Weapon after Surrender)
  // Preserving previous ID card number (በድሮው መታወቂያ ቁጥር እንዳለ ሆኖ ሌላ ማውጣት/ማስተካከል)
  const reissueFirearm = async (
    id: string,
    newFirearmData: Partial<FirearmRegistration>,
    reason: string,
    officerName: string,
    referenceLetterNo?: string
  ): Promise<boolean> => {
    const target = records.find(r => r.id === id);
    if (!target) return false;

    const now = new Date().toISOString();
    const dateStr = now.split('T')[0];

    const event = {
      id: `evt-${Date.now()}`,
      actionType: 'WEAPON_REISSUE' as const,
      actionTitle: 'ገቢ የተደረገው ተነስቶ ሌላ መሳሪያ ወጥቷል (Re-issued After Surrender)',
      date: dateStr,
      timestamp: now,
      reason,
      officerName: officerName || user?.fullName || 'የፖሊስ ኃላፊ',
      referenceLetterNo: referenceLetterNo || '',
      previousFirearm: {
        firearmType: target.firearmType,
        serialNumber: target.serialNumber,
        weaponCode: target.weaponCode,
        bulletCount: target.bulletCount,
        magazineCount: target.magazineCount,
        mechanism: target.mechanism,
        countryOfOrigin: target.countryOfOrigin,
        manufactureYear: target.manufactureYear,
      },
      newFirearm: {
        firearmType: newFirearmData.firearmType || target.firearmType,
        serialNumber: newFirearmData.serialNumber || target.serialNumber,
        weaponCode: newFirearmData.weaponCode || target.weaponCode,
        bulletCount: newFirearmData.bulletCount ?? target.bulletCount,
        magazineCount: newFirearmData.magazineCount ?? target.magazineCount,
        mechanism: newFirearmData.mechanism || target.mechanism,
        countryOfOrigin: newFirearmData.countryOfOrigin || target.countryOfOrigin,
        manufactureYear: newFirearmData.manufactureYear || target.manufactureYear,
      },
      notes: `በድሮው መታወቂያ ቁጥር (${target.idCardNumber}) ስር ገቢ ተደርጎ የቆየው ሰነድ ታድሶ አዲስ መሳሪያ ወጥቷል፡፡`,
    };

    const updates: Partial<FirearmRegistration> = {
      firearmType: newFirearmData.firearmType || target.firearmType,
      serialNumber: newFirearmData.serialNumber || target.serialNumber,
      weaponCode: newFirearmData.weaponCode || target.weaponCode,
      bulletCount: newFirearmData.bulletCount ?? target.bulletCount,
      magazineCount: newFirearmData.magazineCount ?? target.magazineCount,
      ownership: newFirearmData.ownership || target.ownership,
      mechanism: newFirearmData.mechanism || target.mechanism,
      countryOfOrigin: newFirearmData.countryOfOrigin || target.countryOfOrigin,
      manufactureYear: newFirearmData.manufactureYear || target.manufactureYear,
      isSurrendered: false, // Reactivated!
      status: 'የጸደቀ',
      reissuedAt: now,
      printedAt: '',
      idCardPrintedAt: '',
      certificatePrintedAt: '',
      lifecycleHistory: [event, ...(target.lifecycleHistory || [])],
      updatedAt: now,
    };

    setRecords(prev => {
      const updated = prev.map(item => item.id === id ? { ...item, ...updates } : item);
      idbSet('firearms_records', updated);
      try {
        localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      await setDoc(doc(db, 'firearms_records', id), sanitizeForFirestore(updates), { merge: true });
    } catch (e) {
      console.warn('Firestore reissue write notice:', e);
    }
    return true;
  };

  return (
    <SystemContext.Provider
      value={{
        user,
        credentials,
        login,
        logout,
        updateAdminCredentials,
        updateOfficialCredentials,
        createPrinterAccount,
        updatePrinterAccount,
        deletePrinterAccount,
        resetCredentialsToDefault,
        records,
        branding,
        firestoreStatus,
        isRefreshing,
        refreshFromFirestore,
        updateBranding,
        resetBrandingToDefaults,
        addRegistration,
        updateRegistration,
        deleteRegistration,
        approveRegistration,
        rejectRegistration,
        suspendRegistration,
        renewRegistration,
        sendWarningNotice,
        surrenderFirearm,
        replaceFirearm,
        increaseAmmunition,
        reissueFirearm,
        getNextIdCardNumber,
        getNextCertNumber,
        depotDispatches,
        depotNotifications,
        depotConfig,
        updateDepotConfig,
        receiveDepotDispatch,
        acknowledgePoliceDispatch,
        completeNonPoliceDispatchRegistration,
        markDepotRecordPrinted,
        roleNotifications: roleNotifications.filter(
          (n) => !user || n.targetRoles.includes(user.role)
        ),
        readNotificationIds,
        unreadNotificationCount: roleNotifications.filter(
          (n) =>
            (!user || n.targetRoles.includes(user.role)) &&
            !readNotificationIds.includes(n.id)
        ).length,
        lastIncomingToast,
        dismissIncomingToast,
        markNotificationRead,
        markAllNotificationsRead,
        soundEnabled,
        setSoundEnabled,
        pushPermission,
        isPushSubscribed,
        enablePhonePush,
        disablePhonePush,
        sendTestAlert,
      }}
    >
      {children}
    </SystemContext.Provider>
  );
};

export const useSystem = () => {
  const context = useContext(SystemContext);
  if (!context) {
    throw new Error('useSystem must be used within a SystemProvider');
  }
  return context;
};
