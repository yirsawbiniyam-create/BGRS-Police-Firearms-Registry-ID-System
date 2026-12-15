export type UserRole = 'ADMIN' | 'OFFICIAL' | 'PRINTER' | 'PUBLIC';

export interface AuthUser {
  username: string;
  role: UserRole;
  fullName: string;
  title: string;
}

export interface UserCredential {
  username: string;
  passwordHash: string; // Salted SHA-256 hash
  salt: string;
  fullName: string;
  title: string;
  updatedAt?: string;
}

export interface PrinterCredential extends UserCredential {
  id: string;
  active: boolean;
  createdAt?: string;
}

export interface SystemCredentials {
  admin: UserCredential;
  official: UserCredential;
  printers?: PrinterCredential[];
}

export type FirearmOwnership = 'የመንግስት' | 'የግል';

export type FirearmMechanism = 
  | 'አውቶማቲክ' 
  | 'ግማሽ አውቶማቲክ' 
  | 'አንድ በአንድ የሚተኩስ' 
  | 'ሌላ';

export type RegistrationStatus = 
  | 'በሂደት ላይ'    // Pending Approval
  | 'የጸደቀ'         // Approved
  | 'የተከለከለ'       // Rejected
  | 'የታገደ'        // Suspended / Revoked
  | 'ገቢ የተደረገ';   // Surrendered / Returned to Custody

export type LifecycleActionType = 
  | 'WEAPON_SURRENDER'      // መሳሪያ ገቢ ማድረግ (Surrender / Return to Depot)
  | 'WEAPON_REPLACE'        // መሳሪያ መቀየር (Replace / Exchange Firearm)
  | 'AMMO_INCREASE'         // ጥይት እና ካርት መጨመር (Increase Ammo & Magazines)
  | 'WEAPON_REISSUE'        // ገቢ የተደረገውን ሌላ ማውጣት / ማደስ (Re-issue after surrender)
  | 'RECORD_UPDATE';        // መረጃ ማስተካከል (General Update)

export interface FirearmLifecycleEvent {
  id: string;
  actionType: LifecycleActionType;
  actionTitle: string;            // e.g. "መሳሪያ ገቢ ተደርጓል", "መሳሪያ ተቀይሯል", "ጥይትና ካርት ተጨምሯል"
  date: string;                   // Date of action (YYYY-MM-DD or Eth date)
  timestamp: string;              // ISO timestamp
  reason: string;                 // ምክንያት (Compulsory Reason/Justification)
  officerName: string;            // የፈቀደው / የተረከበው ኃላፊ
  referenceLetterNo?: string;     // የማመልከቻ / የደብዳቤ / የደረሰኝ ቁጥር
  depotLocation?: string;         // መሳሪያው የተቀመጠበት ግምጃ ቤት
  // Before & After snapshots
  previousFirearm?: {
    firearmType: string;
    serialNumber: string;
    weaponCode: string;
    bulletCount: number;
    magazineCount: number;
    mechanism?: string;
    countryOfOrigin?: string;
    manufactureYear?: string;
  };
  newFirearm?: {
    firearmType: string;
    serialNumber: string;
    weaponCode: string;
    bulletCount: number;
    magazineCount: number;
    mechanism?: string;
    countryOfOrigin?: string;
    manufactureYear?: string;
  };
  ammoAdjustment?: {
    addedBullets: number;
    addedMagazines: number;
    previousBullets: number;
    newTotalBullets: number;
    previousMagazines: number;
    newTotalMagazines: number;
  };
  notes?: string;
}

export interface FirearmRegistration {
  id: string;
  // Registrant Info (የባለመሳሪያው መረጃ)
  fullName: string;                // 1. ሙሉ ስም
  region: string;                  // 2. ክልል (default: ቤኒሻንጉል ጉሙዝ)
  zone: string;                    // ዞን (e.g., አሶሳ, መተከል, ካማሺ, ማኦ ኮሞ)
  woreda: string;                  // ወረዳ
  kebele: string;                  // ቀበሌ
  houseNumber: string;             // የቤት ቁጥር
  nationality: string;             // 3. ዜግነት (default: ኢትዮጵያዊ)
  age: number;                     // 4. ዕድሜ
  occupation: string;              // 5. ስራ
  positionRole: string;            // ሃላፊነት
  phoneNumber?: string;            // የስልክ ቁጥር (Phone Number)
  nationalIdNumber: string;        // 6. መታወቂያ ቁጥር
  nationalIdIssueDate: string;     // የተሰጠበት ቀን
  
  // Firearm Info (የመሳሪያው መረጃ)
  firearmType: string;             // 7. የመሳሪያው አይነት (ክላሽንኮቭ, ሽጉጥ, ወዘተ)
  serialNumber: string;            // ንምራ ቁጥር (Serial No)
  weaponCode: string;              // የመ/ቁ (Firearm Reg Code)
  bulletCount: number;             // 8. የጥይት ብዛት
  magazineCount: number;           // የካርታ ብዛት
  ownership: FirearmOwnership;     // የመንግስት / የግል
  mechanism: FirearmMechanism;     // 9. የመሳሪያው ይዘት
  countryOfOrigin: string;         // 10. የተሰራበት ሀገር
  manufactureYear: string;         // ዓ/ም (የተሰራበት ዓ/ም)
  
  // Identification & Official Numbers
  idCardNumber: string;            // e.g. ቤጉፖ-ጦመ-0001 (Preserved across weapon changes)
  certNumber: string;              // e.g. 00001/ጦመ-2026
  
  // Registration & Validation Details
  registrationDate: string;        // የተመዘገበበት ቀንና ዓ/ም
  registrationPlace: string;       // የተመዘገበበት ቦታ (e.g., አሶሳ)
  expiryDate: string;              // የሚታደስበት ጊዜ (1 year from issue)
  
  // Signatures and Photos
  photoUrl: string;                // ጉርድ ፎቶ 3x4
  ownerSignature: string;          // የባለ መሳሪያው ፊርማ
  registrarName: string;           // የመዝጋቢ ባለስልጣን ስም
  registrarSignature: string;      // የመዝጋቢ ፊርማ
  approverName: string;            // የሀላፊው ስም
  approverSignature: string;       // የሀላፊው ፊርማ
  customApproverOverride?: boolean;

  // Approval & Lifecycle State
  status: RegistrationStatus;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  warningNoticeSent?: boolean;
  notes?: string;

  // Depot & Police Digital ID Integration linkage
  sourceType?: 'MANUAL' | 'DEPOT_POLICE' | 'DEPOT_NON_POLICE';
  depotDispatchId?: string;
  depotDispatchNumber?: string;
  policeDigitalId?: string;
  policeRank?: string;
  depotApproverName?: string;
  depotApprovedAt?: string;
  printedAt?: string;
  idCardPrintedAt?: string;
  certificatePrintedAt?: string;
  printedBy?: string;

  // Surrender & Reissue lifecycle details
  isSurrendered?: boolean;
  surrenderedAt?: string;
  surrenderReason?: string;
  surrenderOfficer?: string;
  surrenderReceiptNo?: string;
  depotLocation?: string;
  reissuedAt?: string;
  lastReplacedAt?: string;
  lastAmmoIncreaseAt?: string;

  // Audit trail of all weapon surrenders, swaps, ammo adjustments
  lifecycleHistory?: FirearmLifecycleEvent[];

  createdAt: string;
  updatedAt: string;
}

export type DispatchRecipientCategory = 'POLICE' | 'NON_POLICE';

export type DepotWorkflowStatus =
  | 'INCOMING'
  | 'ACKNOWLEDGED_READY_TO_PRINT'
  | 'NEEDS_FORM_COMPLETION'
  | 'SENT_TO_APPROVER'
  | 'APPROVED_READY_TO_PRINT'
  | 'REJECTED'
  | 'PRINTED_AND_ISSUED';

export interface DepotDispatch {
  id: string;
  dispatchNumber: string;
  recipientCategory: DispatchRecipientCategory;
  sourceSystem: string;
  policeDigitalId?: string;
  policeRank?: string;
  policeUnit?: string;
  depotApproved: boolean;
  depotApproverName: string;
  depotApproverTitle?: string;
  depotApprovedAt: string;
  depotLocation: string;

  // Person details sent from Depot / Police Digital ID
  fullName: string;
  phoneNumber?: string;
  nationalIdNumber: string;
  nationalIdIssueDate?: string;
  region?: string;
  zone?: string;
  woreda?: string;
  kebele?: string;
  houseNumber?: string;
  nationality?: string;
  age?: number;
  occupation?: string;
  positionRole?: string;
  photoUrl?: string;
  ownerSignature?: string;

  // Firearm specifications from Depot
  firearmType: string;
  serialNumber: string;
  weaponCode: string;
  bulletCount: number;
  magazineCount: number;
  ownership: FirearmOwnership;
  mechanism: FirearmMechanism;
  countryOfOrigin: string;
  manufactureYear: string;

  // Workflow & Synchronization status
  workflowStatus: DepotWorkflowStatus;
  linkedRecordId?: string;
  receiptAcknowledgedAt?: string;
  formCompletedAt?: string;
  officialApprovedAt?: string;
  printedAt?: string;
  notes?: string;
  receivedAt: string;
  updatedAt: string;
}

export type DepotNotificationEventType =
  | 'RECEIVED_ACKNOWLEDGED'
  | 'FORM_COMPLETED_PENDING_APPROVAL'
  | 'OFFICIAL_APPROVED_READY'
  | 'REJECTED_BY_OFFICIAL'
  | 'PRINTED_AND_ISSUED';

export interface DepotNotification {
  id: string;
  dispatchId: string;
  dispatchNumber: string;
  recipientCategory: DispatchRecipientCategory;
  recipientName: string;
  serialNumber: string;
  idCardNumber?: string;
  eventType: DepotNotificationEventType;
  titleAm: string;
  messageAm: string;
  acknowledgedBy: string;
  webhookDelivered: boolean;
  webhookStatusCode?: number;
  webhookTargetUrl?: string;
  createdAt: string;
}

export interface DepotIntegrationConfig {
  depotWebhookUrl: string;
  policeDigitalIdEndpoint?: string;
  depotSystemName: string;
  autoAcknowledgePolice: boolean;
  updatedAt?: string;
}

export interface SystemBranding {
  policeLogo: string;
  watermarkLogo?: string;
  bgrsFlag: string;
  ethiopiaFlag: string;
  officialStampSeal: string;
  defaultApproverSignature: string;
  defaultRegistrarSignature: string;
  commissionNameAm: string;
  commissionNameEn: string;
  processNameAm: string;
  processNameEn: string;
  contactPhone: string;
}

export interface MonthlyStats {
  month: string;
  totalRegistered: number;
  approvedCount: number;
  expiredCount: number;
  totalBullets: number;
}

export type RoleNotificationSoundType = 'pending_approval' | 'approved' | 'rejected';

export interface RoleNotification {
  id: string;
  targetRoles: UserRole[];
  roleTitles?: Partial<Record<UserRole, string>>;
  roleMessages?: Partial<Record<UserRole, string>>;
  roleViews?: Partial<Record<UserRole, 'approvals' | 'printQueue' | 'records' | 'viewIdCard' | 'viewCertificate'>>;
  recordId?: string;
  idCardNumber?: string;
  fullName?: string;
  serialNumber?: string;
  firearmType?: string;
  titleAm: string;
  messageAm: string;
  actorName?: string;
  actorRole?: UserRole;
  targetView: 'approvals' | 'printQueue' | 'records' | 'viewIdCard' | 'viewCertificate';
  soundType: RoleNotificationSoundType;
  readByRoles?: UserRole[];
  createdAt: string;
}

