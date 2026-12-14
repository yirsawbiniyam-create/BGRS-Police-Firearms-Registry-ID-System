import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Connect to the app's Firebase Firestore instance (Node-safe, without browser IndexedDB cache)
const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || 'AIzaSyCpd5LW_sIXI1zSqMdhYRT3ZE2bGaxSXI4',
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || 'fregistry-id-system.firebaseapp.com',
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'fregistry-id-system',
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || 'fregistry-id-system.firebasestorage.app',
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '508405206781',
  appId: process.env.VITE_FIREBASE_APP_ID || '1:508405206781:web:eddcd80043477257013894',
};

const fbApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
let dbInstance;
try {
  dbInstance = initializeFirestore(fbApp, {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  });
} catch {
  dbInstance = getFirestore(fbApp);
}
const db = dbInstance;

function stripUndefined<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) {
    return obj.map(stripUndefined) as unknown as T;
  }
  if (typeof obj === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefined(v);
      }
    }
    return clean as T;
  }
  return obj;
}

async function getDepotConfig() {
  try {
    const snap = await getDoc(doc(db, 'system_config', 'depot_integration'));
    if (snap.exists()) {
      return snap.data() as {
        depotWebhookUrl?: string;
        policeDigitalIdEndpoint?: string;
        depotSystemName?: string;
        autoAcknowledgePolice?: boolean;
      };
    }
  } catch (err) {
    console.warn('Could not read depot_integration config:', err);
  }
  return {
    depotWebhookUrl: process.env.DEPOT_WEBHOOK_URL || '',
    depotSystemName: 'የቤ/ጉ/ክ/ፖ/ኮ ዋና የጦር መሳሪያ ግምጃ ቤት ሲስተም',
    autoAcknowledgePolice: true,
  };
}

async function getBrandingForServer() {
  try {
    const [metaSnap, sigSnap] = await Promise.all([
      getDoc(doc(db, 'system_config', 'branding')),
      getDoc(doc(db, 'system_config', 'asset_approverSig')),
    ]);
    return {
      defaultApproverSignature: sigSnap.exists() ? (sigSnap.data()?.value as string) || '' : '',
      commissionNameAm: metaSnap.exists()
        ? (metaSnap.data()?.commissionNameAm as string) || 'የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን'
        : 'የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን',
    };
  } catch {
    return {
      defaultApproverSignature: '',
      commissionNameAm: 'የቤኒሻንጉል ጉሙዝ ክልል ፖሊስ ኮሚሽን',
    };
  }
}

async function deliverWebhookToDepot(payload: Record<string, unknown>, overrideUrl?: string) {
  const cfg = await getDepotConfig();
  const targetUrl = (overrideUrl || cfg.depotWebhookUrl || '').trim();
  if (!targetUrl) {
    return { delivered: false, statusCode: undefined as number | undefined, targetUrl: '' };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return {
      delivered: resp.ok,
      statusCode: resp.status,
      targetUrl,
    };
  } catch (err) {
    console.warn('Depot webhook delivery notice:', err);
    return { delivered: false, statusCode: 0, targetUrl };
  }
}

async function computeNextSequentialNumbers() {
  let maxIdNum = 0;
  let maxCertNum = 0;
  const currentYear = new Date().getFullYear();

  try {
    const snap = await getDocs(collection(db, 'firearms_records'));
    snap.forEach((d) => {
      const data = d.data();
      const idMatch = typeof data.idCardNumber === 'string' ? data.idCardNumber.match(/(\d+)$/) : null;
      if (idMatch) {
        const n = parseInt(idMatch[1], 10);
        if (!isNaN(n) && n > maxIdNum) maxIdNum = n;
      }
      const certMatch = typeof data.certNumber === 'string' ? data.certNumber.match(/^(\d+)\/ጦመ/) : null;
      if (certMatch) {
        const n = parseInt(certMatch[1], 10);
        if (!isNaN(n) && n > maxCertNum) maxCertNum = n;
      }
    });
  } catch (err) {
    console.warn('Sequential number scan fallback:', err);
  }

  return {
    idCardNumber: `ቤጉፖ-ጦመ-${String(maxIdNum + 1).padStart(4, '0')}`,
    certNumber: `${String(maxCertNum + 1).padStart(5, '0')}/ጦመ-${currentYear}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Allow cross-origin integration requests from the external Depot system
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Depot-Token');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // In-memory mirror to bridge temporary Firestore client unavailability within the active server instance
  const serverRecordsMirror = new Map<string, Record<string, unknown>>();

  const normalizeRecordPrefix = (rec: Record<string, unknown>) => {
    if (typeof rec.idCardNumber === 'string' && rec.idCardNumber.includes('ቤጌፖ')) {
      return { ...rec, idCardNumber: rec.idCardNumber.replace(/ቤጌፖ/g, 'ቤጉፖ') };
    }
    return rec;
  };

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'BGRS Police Firearms Registry & Depot Bridge',
      timestamp: new Date().toISOString(),
    });
  });

  // Records Relay API (Guarantees Admin -> Official -> Printer cross-device & same-origin Firestore delivery)
  app.get('/api/records', async (_req: Request, res: Response) => {
    try {
      const mergedMap = new Map<string, Record<string, unknown>>();
      serverRecordsMirror.forEach((rec, id) => {
        mergedMap.set(id, normalizeRecordPrefix(rec));
      });

      let loadedFromFirestore = false;
      try {
        const snap = await getDocs(collection(db, 'firearms_records'));
        snap.forEach((d) => {
          const remoteRec = normalizeRecordPrefix(d.data() as Record<string, unknown>);
          const recId = String(remoteRec.id || d.id);
          const existing = mergedMap.get(recId);
          const remoteUpdated = new Date(String(remoteRec.updatedAt || remoteRec.createdAt || 0)).getTime();
          const localUpdated = existing
            ? new Date(String(existing.updatedAt || existing.createdAt || 0)).getTime()
            : 0;
          if (!existing || remoteUpdated >= localUpdated) {
            mergedMap.set(recId, { ...remoteRec, id: recId });
            serverRecordsMirror.set(recId, { ...remoteRec, id: recId });
          }
        });
        loadedFromFirestore = true;
      } catch (fsErr) {
        console.warn('GET /api/records Firestore read notice:', fsErr);
      }

      const records = Array.from(mergedMap.values()).sort(
        (a, b) =>
          new Date(String(b.createdAt || 0)).getTime() -
          new Date(String(a.createdAt || 0)).getTime()
      );

      res.json({ ok: true, loadedFromFirestore, count: records.length, records });
    } catch (err) {
      console.error('Error in GET /api/records:', err);
      res.status(500).json({ ok: false, error: 'Failed to fetch records.' });
    }
  });

  app.post('/api/records', async (req: Request, res: Response) => {
    try {
      const rawRecord = req.body;
      if (!rawRecord || typeof rawRecord !== 'object' || !rawRecord.id) {
        res.status(400).json({ ok: false, error: 'Record object with valid id is required.' });
        return;
      }

      const cleanRecord = stripUndefined(normalizeRecordPrefix(rawRecord as Record<string, unknown>));
      const recordId = String(cleanRecord.id);
      serverRecordsMirror.set(recordId, cleanRecord);

      let persistedToFirestore = false;
      try {
        await setDoc(doc(db, 'firearms_records', recordId), cleanRecord, { merge: true });
        persistedToFirestore = true;
      } catch (fsErr) {
        console.warn(`POST /api/records Firestore write notice for ${recordId}:`, fsErr);
      }

      res.status(persistedToFirestore ? 201 : 202).json({
        ok: true,
        persistedToFirestore,
        record: cleanRecord,
      });
    } catch (err) {
      console.error('Error in POST /api/records:', err);
      res.status(500).json({ ok: false, error: 'Failed to save record.' });
    }
  });

  app.patch('/api/records/:id', async (req: Request, res: Response) => {
    try {
      const recordId = String(req.params.id || '').trim();
      const rawUpdates = req.body;
      if (!recordId || !rawUpdates || typeof rawUpdates !== 'object') {
        res.status(400).json({ ok: false, error: 'Record id and update payload are required.' });
        return;
      }

      const cleanUpdates = stripUndefined({
        ...(rawUpdates as Record<string, unknown>),
        updatedAt: String((rawUpdates as Record<string, unknown>).updatedAt || new Date().toISOString()),
      });

      const existing = serverRecordsMirror.get(recordId);
      if (existing) {
        serverRecordsMirror.set(recordId, normalizeRecordPrefix({ ...existing, ...cleanUpdates }));
      }

      let persistedToFirestore = false;
      try {
        await setDoc(doc(db, 'firearms_records', recordId), cleanUpdates, { merge: true });
        persistedToFirestore = true;
      } catch (fsErr) {
        console.warn(`PATCH /api/records/${recordId} Firestore write notice:`, fsErr);
      }

      res.json({ ok: true, persistedToFirestore, id: recordId });
    } catch (err) {
      console.error('Error in PATCH /api/records/:id:', err);
      res.status(500).json({ ok: false, error: 'Failed to update record.' });
    }
  });

  app.delete('/api/records/:id', async (req: Request, res: Response) => {
    try {
      const recordId = String(req.params.id || '').trim();
      if (!recordId) {
        res.status(400).json({ ok: false, error: 'Record id is required.' });
        return;
      }
      serverRecordsMirror.delete(recordId);
      try {
        await deleteDoc(doc(db, 'firearms_records', recordId));
      } catch (fsErr) {
        console.warn(`DELETE /api/records/${recordId} Firestore delete notice:`, fsErr);
      }
      res.json({ ok: true, id: recordId });
    } catch (err) {
      console.error('Error in DELETE /api/records/:id:', err);
      res.status(500).json({ ok: false, error: 'Failed to delete record.' });
    }
  });

  // Config & Credentials Relay API (Ensures Official's name & credentials always reach Certificate, ID Card, and all sessions)
  let serverCredentialsMirror: Record<string, unknown> | null = null;

  app.get('/api/config', async (_req: Request, res: Response) => {
    try {
      let authCredentials: Record<string, unknown> | null = serverCredentialsMirror;
      let brandingMeta: Record<string, unknown> | null = null;

      try {
        const [credSnap, brandingSnap] = await Promise.all([
          getDoc(doc(db, 'system_config', 'auth_credentials')),
          getDoc(doc(db, 'system_config', 'branding')),
        ]);
        if (credSnap.exists()) {
          authCredentials = credSnap.data() as Record<string, unknown>;
          serverCredentialsMirror = authCredentials;
        }
        if (brandingSnap.exists()) {
          brandingMeta = brandingSnap.data() as Record<string, unknown>;
        }
      } catch (fsErr) {
        console.warn('GET /api/config Firestore read notice:', fsErr);
      }

      res.json({ ok: true, authCredentials, brandingMeta });
    } catch (err) {
      console.error('Error in GET /api/config:', err);
      res.status(500).json({ ok: false, error: 'Failed to load config.' });
    }
  });

  app.post('/api/config/credentials', async (req: Request, res: Response) => {
    try {
      const creds = req.body;
      if (!creds || !creds.admin?.username || !creds.official?.username) {
        res.status(400).json({ ok: false, error: 'Valid credentials object is required.' });
        return;
      }
      const cleanCreds = stripUndefined(creds as Record<string, unknown>);
      serverCredentialsMirror = cleanCreds;

      let persistedToFirestore = false;
      try {
        await setDoc(doc(db, 'system_config', 'auth_credentials'), cleanCreds, { merge: true });
        persistedToFirestore = true;
      } catch (fsErr) {
        console.warn('POST /api/config/credentials Firestore write notice:', fsErr);
      }

      res.json({ ok: true, persistedToFirestore });
    } catch (err) {
      console.error('Error in POST /api/config/credentials:', err);
      res.status(500).json({ ok: false, error: 'Failed to save credentials.' });
    }
  });

  // 1. Incoming Dispatch Webhook from the Depot System (ግምጃ ቤት -> ሲስተም)
  // Supports both Police reports (with Police Digital ID + Depot Manager approval)
  // and Non-Police reports (personal ID, requires full registration form + photo + Official approval)
  app.post('/api/depot/incoming', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const fullName = String(body.fullName || body.recipientName || '').trim();
      const serialNumber = String(body.serialNumber || '').trim();

      if (!fullName || !serialNumber) {
        res.status(400).json({
          ok: false,
          error: 'fullName and serialNumber are required in the Depot dispatch payload.',
        });
        return;
      }

      const now = new Date().toISOString();
      const todayDate = now.split('T')[0];
      const nextYearDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const isPolice =
        body.recipientCategory === 'POLICE' ||
        body.isPoliceMember === true ||
        body.sourceSystem === 'DEPOT_POLICE_DIGITAL_ID' ||
        Boolean(body.policeDigitalId && body.recipientCategory !== 'NON_POLICE');

      const recipientCategory = isPolice ? 'POLICE' : 'NON_POLICE';
      const dispatchId = String(body.id || body.dispatchId || `dep-${Date.now()}`);
      const dispatchNumber = String(body.dispatchNumber || body.referenceNo || `ግቤ-${todayDate.slice(0, 4)}-${String(Date.now()).slice(-4)}`);
      const depotApproved = isPolice ? body.depotApproved !== false : Boolean(body.depotApproved);
      const depotApproverName = String(body.depotApproverName || 'የግምጃ ቤት ሃላፊ');
      const depotLocation = String(body.depotLocation || 'የቤ/ጉ/ክ/ፖ/ኮ ዋና የጦር መሳሪያ ግምጃ ቤት (አሶሳ)');

      // For Police reports approved by Depot Manager: immediately acknowledge receipt & create printable record
      let workflowStatus = recipientCategory === 'POLICE' && depotApproved
        ? 'ACKNOWLEDGED_READY_TO_PRINT'
        : 'NEEDS_FORM_COMPLETION';

      let linkedRecordId: string | undefined;
      let createdRecordSummary: Record<string, unknown> | undefined;

      if (recipientCategory === 'POLICE' && depotApproved) {
        const recordId = `rec-depot-${dispatchId}`;
        linkedRecordId = recordId;
        const { idCardNumber, certNumber } = await computeNextSequentialNumbers();
        const serverBranding = await getBrandingForServer();

        const newRecord = stripUndefined({
          id: recordId,
          fullName,
          region: String(body.region || 'ቤኒሻንጉል ጉሙዝ'),
          zone: String(body.zone || 'አሶሳ ዞን'),
          woreda: String(body.woreda || 'አሶሳ ከተማ'),
          kebele: String(body.kebele || 'ቀበሌ 01'),
          houseNumber: String(body.houseNumber || '-'),
          nationality: String(body.nationality || 'ኢትዮጵያዊ'),
          age: Number(body.age) || 30,
          occupation: String(body.occupation || (body.policeRank ? `የፖሊስ አባል (${body.policeRank})` : 'የፖሊስ አባል')),
          positionRole: String(body.positionRole || body.policeUnit || 'የክልል ፖሊስ'),
          phoneNumber: String(body.phoneNumber || ''),
          nationalIdNumber: String(body.nationalIdNumber || body.policeDigitalId || dispatchNumber),
          nationalIdIssueDate: String(body.nationalIdIssueDate || todayDate),
          firearmType: String(body.firearmType || 'ክላሽንኮቭ (AK-47)'),
          serialNumber,
          weaponCode: String(body.weaponCode || ''),
          bulletCount: Number(body.bulletCount) || 30,
          magazineCount: Number(body.magazineCount) || 1,
          ownership: body.ownership === 'የግል' ? 'የግል' : 'የመንግስት',
          mechanism: body.mechanism || 'አውቶማቲክ',
          countryOfOrigin: String(body.countryOfOrigin || 'ሩሲያ'),
          manufactureYear: String(body.manufactureYear || '1990'),
          idCardNumber,
          certNumber,
          registrationDate: todayDate,
          registrationPlace: String(body.registrationPlace || 'አሶሳ'),
          expiryDate: nextYearDate,
          photoUrl: String(body.photoUrl || ''),
          ownerSignature: String(body.ownerSignature || ''),
          registrarName: 'የግምጃ ቤት ቀጥታ ግንኙነት',
          registrarSignature: '',
          approverName: `${depotApproverName} (የግምጃ ቤት ሃላፊ)`,
          approverSignature: serverBranding.defaultApproverSignature,
          status: 'የጸደቀ',
          approvedAt: String(body.depotApprovedAt || now),
          approvedBy: `${depotApproverName} (የግምጃ ቤት ሃላፊ)`,
          sourceType: 'DEPOT_POLICE',
          depotDispatchId: dispatchId,
          depotDispatchNumber: dispatchNumber,
          policeDigitalId: body.policeDigitalId ? String(body.policeDigitalId) : undefined,
          policeRank: body.policeRank ? String(body.policeRank) : undefined,
          depotApproverName,
          depotApprovedAt: String(body.depotApprovedAt || now),
          depotLocation,
          createdAt: now,
          updatedAt: now,
        });

        await setDoc(doc(db, 'firearms_records', recordId), newRecord, { merge: true });
        createdRecordSummary = { id: recordId, idCardNumber, certNumber, status: 'የጸደቀ' };

        // Immediately send Receipt Acknowledgement notification back to the Depot
        const notifId = `notif-ack-${dispatchId}`;
        const notifBase = {
          id: notifId,
          dispatchId,
          dispatchNumber,
          recipientCategory: 'POLICE',
          recipientName: fullName,
          serialNumber,
          idCardNumber,
          eventType: 'RECEIVED_ACKNOWLEDGED',
          titleAm: 'የፖሊስ ሪፖርት መድረሱ ተረጋግጧል — ለቀጥታ ፕሪንት ዝግጁ',
          messageAm: `የፖሊስ አባል ${body.policeRank ? body.policeRank + ' ' : ''}${fullName} (ንምራ፡ ${serialNumber}) ሪፖርት ከግምጃ ቤት በትክክል ደርሷል፤ የግምጃ ቤቱ ሃላፊ (${depotApproverName}) ስላጸደቀው ቀጥታ ፕሪንት እንዲደረግ ተዘጋጅቷል (መታወቂያ ቁጥር፡ ${idCardNumber})፡፡`,
          acknowledgedBy: 'የመሳሪያ መታወቂያና ፈቃድ ሲስተም (ቀጥታ መቀበያ)',
          createdAt: now,
        };

        const webhookRes = await deliverWebhookToDepot(notifBase, body.callbackUrl);
        await setDoc(
          doc(db, 'depot_notifications', notifId),
          stripUndefined({
            ...notifBase,
            webhookDelivered: webhookRes.delivered,
            webhookStatusCode: webhookRes.statusCode,
            webhookTargetUrl: webhookRes.targetUrl,
          }),
          { merge: true }
        );
      }

      const dispatchDoc = stripUndefined({
        id: dispatchId,
        dispatchNumber,
        recipientCategory,
        sourceSystem: String(
          body.sourceSystem || (recipientCategory === 'POLICE' ? 'DEPOT_POLICE_DIGITAL_ID' : 'DEPOT_CIVILIAN_REGISTRY')
        ),
        policeDigitalId: body.policeDigitalId ? String(body.policeDigitalId) : undefined,
        policeRank: body.policeRank ? String(body.policeRank) : undefined,
        policeUnit: body.policeUnit ? String(body.policeUnit) : undefined,
        depotApproved,
        depotApproverName,
        depotApproverTitle: body.depotApproverTitle ? String(body.depotApproverTitle) : 'የግምጃ ቤት ሃላፊ',
        depotApprovedAt: String(body.depotApprovedAt || now),
        depotLocation,
        fullName,
        phoneNumber: body.phoneNumber ? String(body.phoneNumber) : undefined,
        nationalIdNumber: String(body.nationalIdNumber || body.policeDigitalId || ''),
        nationalIdIssueDate: body.nationalIdIssueDate ? String(body.nationalIdIssueDate) : undefined,
        region: body.region ? String(body.region) : 'ቤኒሻንጉል ጉሙዝ',
        zone: body.zone ? String(body.zone) : undefined,
        woreda: body.woreda ? String(body.woreda) : undefined,
        kebele: body.kebele ? String(body.kebele) : undefined,
        houseNumber: body.houseNumber ? String(body.houseNumber) : undefined,
        nationality: body.nationality ? String(body.nationality) : 'ኢትዮጵያዊ',
        age: body.age ? Number(body.age) : undefined,
        occupation: body.occupation ? String(body.occupation) : undefined,
        positionRole: body.positionRole ? String(body.positionRole) : undefined,
        photoUrl: body.photoUrl ? String(body.photoUrl) : undefined,
        ownerSignature: body.ownerSignature ? String(body.ownerSignature) : undefined,
        firearmType: String(body.firearmType || 'ክላሽንኮቭ (AK-47)'),
        serialNumber,
        weaponCode: String(body.weaponCode || ''),
        bulletCount: Number(body.bulletCount) || 0,
        magazineCount: Number(body.magazineCount) || 1,
        ownership: body.ownership === 'የግል' ? 'የግል' : 'የመንግስት',
        mechanism: body.mechanism || 'አውቶማቲክ',
        countryOfOrigin: String(body.countryOfOrigin || 'ሩሲያ'),
        manufactureYear: String(body.manufactureYear || '1990'),
        workflowStatus,
        linkedRecordId,
        receiptAcknowledgedAt: workflowStatus === 'ACKNOWLEDGED_READY_TO_PRINT' ? now : undefined,
        notes: body.notes ? String(body.notes) : undefined,
        receivedAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'depot_dispatches', dispatchId), dispatchDoc, { merge: true });

      res.status(201).json({
        ok: true,
        dispatch: dispatchDoc,
        record: createdRecordSummary || null,
        receiptAcknowledgedToDepot: workflowStatus === 'ACKNOWLEDGED_READY_TO_PRINT',
        requiresFormCompletionAndApproval: workflowStatus === 'NEEDS_FORM_COMPLETION',
      });
    } catch (err) {
      console.error('Error in POST /api/depot/incoming:', err);
      res.status(500).json({ ok: false, error: 'Failed to process incoming Depot dispatch.' });
    }
  });

  // 2. List all dispatches received from Depot
  app.get('/api/depot/dispatches', async (_req: Request, res: Response) => {
    try {
      const snap = await getDocs(collection(db, 'depot_dispatches'));
      const dispatches: unknown[] = [];
      snap.forEach((d) => dispatches.push(d.data()));
      res.json({ ok: true, count: dispatches.length, dispatches });
    } catch (err) {
      console.error('Error in GET /api/depot/dispatches:', err);
      res.status(500).json({ ok: false, error: 'Failed to fetch dispatches.' });
    }
  });

  // 3. Query status of a specific dispatch (for Depot polling)
  app.get('/api/depot/status/:dispatchId', async (req: Request, res: Response) => {
    try {
      const dispatchId = String(req.params.dispatchId || '');
      const dSnap = await getDoc(doc(db, 'depot_dispatches', dispatchId));
      if (!dSnap.exists()) {
        res.status(404).json({ ok: false, error: 'Dispatch not found' });
        return;
      }
      const dispatchData = dSnap.data();
      let linkedRecord: Record<string, unknown> | null = null;
      if (dispatchData.linkedRecordId) {
        const rSnap = await getDoc(doc(db, 'firearms_records', String(dispatchData.linkedRecordId)));
        if (rSnap.exists()) {
          const r = rSnap.data();
          linkedRecord = {
            id: r.id,
            idCardNumber: r.idCardNumber,
            certNumber: r.certNumber,
            status: r.status,
            approvedAt: r.approvedAt,
            approvedBy: r.approvedBy,
            printedAt: r.printedAt,
          };
        }
      }
      res.json({ ok: true, dispatch: dispatchData, linkedRecord });
    } catch (err) {
      console.error('Error in GET /api/depot/status/:dispatchId:', err);
      res.status(500).json({ ok: false, error: 'Failed to check dispatch status.' });
    }
  });

  // 4. Outgoing notification relay from this system back to the Depot Webhook URL
  app.post('/api/depot/notify', async (req: Request, res: Response) => {
    try {
      const notification = req.body || {};
      const webhookRes = await deliverWebhookToDepot(notification, notification.webhookTargetUrl);

      if (notification.id) {
        await setDoc(
          doc(db, 'depot_notifications', String(notification.id)),
          stripUndefined({
            ...notification,
            webhookDelivered: webhookRes.delivered,
            webhookStatusCode: webhookRes.statusCode,
            webhookTargetUrl: webhookRes.targetUrl,
          }),
          { merge: true }
        );
      }

      res.json({
        ok: true,
        webhookDelivered: webhookRes.delivered,
        webhookStatusCode: webhookRes.statusCode,
        webhookTargetUrl: webhookRes.targetUrl,
      });
    } catch (err) {
      console.error('Error in POST /api/depot/notify:', err);
      res.status(500).json({ ok: false, error: 'Failed to forward notification to Depot.' });
    }
  });

  // Mount Vite middleware in development, or serve static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BGRS Police Firearms Registry & Depot Bridge running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
