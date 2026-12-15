import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import type * as WebPushType from 'web-push';

const require = createRequire(import.meta.url);
const webPush = require('web-push') as typeof WebPushType;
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

  // In-memory mirrors for push subscriptions & role notifications
  interface StoredPushSubscription {
    id: string;
    endpoint: string;
    subscription: {
      endpoint: string;
      expirationTime?: number | null;
      keys: { p256dh: string; auth: string };
    };
    role: 'ADMIN' | 'OFFICIAL' | 'PRINTER';
    username: string;
    fullName: string;
    deviceLabel: string;
    updatedAt: string;
  }

  interface RoleNotificationPayload {
    id: string;
    targetRoles: Array<'ADMIN' | 'OFFICIAL' | 'PRINTER'>;
    roleTitles?: Record<string, string>;
    roleMessages?: Record<string, string>;
    roleViews?: Record<string, string>;
    recordId?: string;
    idCardNumber?: string;
    fullName?: string;
    serialNumber?: string;
    firearmType?: string;
    titleAm: string;
    messageAm: string;
    actorName?: string;
    actorRole?: string;
    targetView: string;
    soundType: 'pending_approval' | 'approved' | 'rejected';
    createdAt: string;
  }

  const pushSubscriptionsMirror = new Map<string, StoredPushSubscription>();
  const roleNotificationsMirror = new Map<string, RoleNotificationPayload>();
  const dispatchedNotificationIds = new Set<string>();
  const sseClients = new Set<{ res: Response; role: string }>();

  interface PoliceLogoCache {
    value: string;
    iconPng?: string;
    version: number;
    fetchedAt: number;
  }
  let serverPoliceLogoMirror: PoliceLogoCache | null = null;

  function parseDataImageUrl(dataUrl: string): { buffer: Buffer; contentType: string } | null {
    if (!dataUrl || typeof dataUrl !== 'string') return null;
    const base64Match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (base64Match) {
      const rawMime = base64Match[1].toLowerCase();
      const contentType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      const cleanB64 = base64Match[2].replace(/\s+/g, '');
      return { buffer: Buffer.from(cleanB64, 'base64'), contentType };
    }
    const utf8SvgMatch = dataUrl.match(/^data:image\/svg\+xml(?:;charset=[^,;]+)?(?:;utf8)?,([\s\S]+)$/i);
    if (utf8SvgMatch) {
      try {
        const decoded = decodeURIComponent(utf8SvgMatch[1]);
        return { buffer: Buffer.from(decoded, 'utf-8'), contentType: 'image/svg+xml; charset=utf-8' };
      } catch {
        return { buffer: Buffer.from(utf8SvgMatch[1], 'utf-8'), contentType: 'image/svg+xml; charset=utf-8' };
      }
    }
    return null;
  }

  async function loadPoliceLogoFromServer(forceRefresh = false): Promise<{
    buffer: Buffer;
    contentType: string;
    version: number;
  }> {
    const now = Date.now();
    if (!serverPoliceLogoMirror || forceRefresh || now - serverPoliceLogoMirror.fetchedAt > 15000) {
      try {
        const [logoSnap, iconSnap] = await Promise.all([
          getDoc(doc(db, 'system_config', 'asset_policeLogo')),
          getDoc(doc(db, 'system_config', 'asset_policeLogo_icon192')),
        ]);
        const val = logoSnap.exists() ? String(logoSnap.data()?.value || '') : '';
        const iconPng = iconSnap.exists() ? String(iconSnap.data()?.value || '') : '';
        if (val || iconPng) {
          const prevCombined = `${serverPoliceLogoMirror?.iconPng || ''}|${serverPoliceLogoMirror?.value || ''}`;
          const nextCombined = `${iconPng}|${val}`;
          const nextVersion =
            serverPoliceLogoMirror && prevCombined === nextCombined
              ? serverPoliceLogoMirror.version
              : now;
          serverPoliceLogoMirror = {
            value: val,
            iconPng: iconPng || undefined,
            version: nextVersion,
            fetchedAt: now,
          };
        } else if (!serverPoliceLogoMirror) {
          serverPoliceLogoMirror = { value: '', version: now, fetchedAt: now };
        } else {
          serverPoliceLogoMirror.fetchedAt = now;
        }
      } catch {
        if (!serverPoliceLogoMirror) {
          serverPoliceLogoMirror = { value: '', version: now, fetchedAt: now };
        }
      }
    }

    const preferredSource = serverPoliceLogoMirror?.iconPng || serverPoliceLogoMirror?.value || '';
    const parsed = parseDataImageUrl(preferredSource);
    if (parsed) {
      return { ...parsed, version: serverPoliceLogoMirror?.version || now };
    }

    const fallbackPaths = [
      path.resolve(__dirname, isProduction ? 'dist/pwa-192x192.png' : 'public/pwa-192x192.png'),
      path.resolve(__dirname, 'public/pwa-192x192.png'),
    ];
    for (const p of fallbackPaths) {
      if (fs.existsSync(p)) {
        return {
          buffer: fs.readFileSync(p),
          contentType: 'image/png',
          version: serverPoliceLogoMirror?.version || 1,
        };
      }
    }

    return {
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#1e3a8a"/></svg>', 'utf-8'),
      contentType: 'image/svg+xml; charset=utf-8',
      version: 1,
    };
  }

  let cachedVapidKeys: { publicKey: string; privateKey: string; subject: string } | null = null;
  let vapidConfigured = false;

  const getVapidSubject = () => {
    const raw = (process.env.VAPID_SUBJECT || '').trim();
    if (raw.startsWith('mailto:') || raw.startsWith('https://')) return raw;
    return 'mailto:admin@bgrs-police.gov.et';
  };

  async function ensureVapidKeys() {
    if (cachedVapidKeys && vapidConfigured) return cachedVapidKeys;

    const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
    const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
    const subject = getVapidSubject();

    if (envPub && envPriv) {
      cachedVapidKeys = { publicKey: envPub, privateKey: envPriv, subject };
      webPush.setVapidDetails(subject, envPub, envPriv);
      vapidConfigured = true;
      return cachedVapidKeys;
    }

    try {
      const snap = await getDoc(doc(db, 'system_config', 'web_push_vapid'));
      if (snap.exists()) {
        const data = snap.data() as { publicKey?: string; privateKey?: string };
        if (data?.publicKey && data?.privateKey) {
          cachedVapidKeys = { publicKey: data.publicKey, privateKey: data.privateKey, subject };
          webPush.setVapidDetails(subject, data.publicKey, data.privateKey);
          vapidConfigured = true;
          return cachedVapidKeys;
        }
      }
    } catch (err) {
      console.warn('Could not read VAPID keys from Firestore:', err);
    }

    const generated = webPush.generateVAPIDKeys();
    cachedVapidKeys = { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
    webPush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
    vapidConfigured = true;

    try {
      await setDoc(
        doc(db, 'system_config', 'web_push_vapid'),
        {
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not persist generated VAPID keys to Firestore:', err);
    }

    return cachedVapidKeys;
  }

  function hashEndpoint(endpoint: string): string {
    return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
  }

  function isValidPushEndpointUrl(endpoint: string): boolean {
    try {
      const u = new URL(endpoint);
      return u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  async function loadPushSubscriptionsForRoles(targetRoles: string[]): Promise<StoredPushSubscription[]> {
    const merged = new Map<string, StoredPushSubscription>();
    pushSubscriptionsMirror.forEach((sub, id) => {
      if (targetRoles.includes(sub.role)) merged.set(id, sub);
    });

    try {
      const snap = await getDocs(collection(db, 'push_subscriptions'));
      snap.forEach((d) => {
        const data = d.data() as StoredPushSubscription;
        if (data?.endpoint && data?.subscription?.keys?.p256dh && data?.subscription?.keys?.auth) {
          const id = data.id || d.id;
          pushSubscriptionsMirror.set(id, { ...data, id });
          if (targetRoles.includes(data.role)) {
            merged.set(id, { ...data, id });
          }
        }
      });
    } catch (err) {
      console.warn('Push subscriptions Firestore load notice:', err);
    }

    return Array.from(merged.values());
  }

  function broadcastNotificationToSse(notif: RoleNotificationPayload) {
    const dataStr = JSON.stringify(notif);
    sseClients.forEach((client) => {
      if (!client.role || notif.targetRoles.includes(client.role as 'ADMIN' | 'OFFICIAL' | 'PRINTER')) {
        try {
          client.res.write(`event: role_notification\ndata: ${dataStr}\n\n`);
        } catch {
          sseClients.delete(client);
        }
      }
    });
  }

  async function dispatchRoleNotification(notif: RoleNotificationPayload) {
    if (!notif.id) return { ok: false, pushSent: 0, pushFailed: 0 };
    if (dispatchedNotificationIds.has(notif.id)) {
      return { ok: true, deduplicated: true, pushSent: 0, pushFailed: 0 };
    }
    dispatchedNotificationIds.add(notif.id);
    if (dispatchedNotificationIds.size > 500) {
      const oldest = dispatchedNotificationIds.values().next().value;
      if (oldest) dispatchedNotificationIds.delete(oldest);
    }

    const cleanNotif = stripUndefined(notif as unknown as Record<string, unknown>) as unknown as RoleNotificationPayload;
    roleNotificationsMirror.set(cleanNotif.id, cleanNotif);

    // 1. Broadcast instantly to any live SSE listeners
    broadcastNotificationToSse(cleanNotif);

    // 2. Persist notification in Firestore for cross-device / offline sync
    setDoc(doc(db, 'role_notifications', cleanNotif.id), cleanNotif as unknown as Record<string, unknown>, {
      merge: true,
    }).catch((err) => {
      console.warn('Role notification Firestore write notice:', err);
    });

    // 3. Deliver real Web Push notifications (even when the phone/browser is closed)
    let pushSent = 0;
    let pushFailed = 0;
    try {
      await ensureVapidKeys();
      const [subs, logoInfo] = await Promise.all([
        loadPushSubscriptionsForRoles(cleanNotif.targetRoles),
        loadPoliceLogoFromServer(),
      ]);
      const iconUrl = `/api/branding/police-logo?v=${logoInfo.version}`;

      await Promise.all(
        subs.map(async (subRecord) => {
          const roleTitle = cleanNotif.roleTitles?.[subRecord.role] || cleanNotif.titleAm;
          const roleMessage = cleanNotif.roleMessages?.[subRecord.role] || cleanNotif.messageAm;
          const roleView = cleanNotif.roleViews?.[subRecord.role] || cleanNotif.targetView;

          const pushPayload = JSON.stringify({
            id: cleanNotif.id,
            title: roleTitle,
            body: roleMessage,
            icon: iconUrl,
            tag: `bgrs-${cleanNotif.id}-${subRecord.role}`,
            targetView: roleView,
            recordId: cleanNotif.recordId || '',
            soundType: cleanNotif.soundType,
            targetRole: subRecord.role,
            url: `/?view=${encodeURIComponent(roleView)}${cleanNotif.recordId ? `&recordId=${encodeURIComponent(cleanNotif.recordId)}` : ''}`,
          });

          try {
            await webPush.sendNotification(subRecord.subscription, pushPayload, {
              urgency: 'high',
              TTL: 86400,
            });
            pushSent += 1;
          } catch (err: unknown) {
            pushFailed += 1;
            const statusCode = (err as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              pushSubscriptionsMirror.delete(subRecord.id);
              deleteDoc(doc(db, 'push_subscriptions', subRecord.id)).catch(() => {});
            } else {
              console.warn(`WebPush delivery warning for ${subRecord.role}:`, statusCode || err);
            }
          }
        })
      );
    } catch (err) {
      console.warn('WebPush dispatch error:', err);
    }

    return { ok: true, pushSent, pushFailed };
  }

  // Warm up VAPID keys and Police Logo on boot
  void ensureVapidKeys();
  void loadPoliceLogoFromServer(true);

  // Dynamic Police Logo endpoints for Browser Favicon, PWA, and Push Notifications
  app.get(['/api/branding/police-logo', '/api/branding/police-logo.png'], async (_req: Request, res: Response) => {
    try {
      const logo = await loadPoliceLogoFromServer();
      res.setHeader('Content-Type', logo.contentType);
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.setHeader('X-Logo-Version', String(logo.version));
      res.send(logo.buffer);
    } catch (err) {
      console.warn('Error serving /api/branding/police-logo:', err);
      res.sendFile(path.resolve(__dirname, 'public/pwa-192x192.png'));
    }
  });

  app.post('/api/branding/police-logo', async (req: Request, res: Response) => {
    try {
      const rawValue = typeof req.body?.value === 'string' ? req.body.value : '';
      const rawIconPng = typeof req.body?.iconPng === 'string' ? req.body.iconPng : '';

      if (!rawValue && !rawIconPng) {
        res.status(400).json({ ok: false, error: 'Police logo data URL is required.' });
        return;
      }

      if (rawValue && (rawValue.length > 4 * 1024 * 1024 || !parseDataImageUrl(rawValue))) {
        res.status(400).json({ ok: false, error: 'Invalid police logo image format or size.' });
        return;
      }
      if (rawIconPng && (rawIconPng.length > 1024 * 1024 || !parseDataImageUrl(rawIconPng))) {
        res.status(400).json({ ok: false, error: 'Invalid iconPng format or size.' });
        return;
      }

      const now = Date.now();
      serverPoliceLogoMirror = {
        value: rawValue || serverPoliceLogoMirror?.value || '',
        iconPng: rawIconPng || undefined,
        version: now,
        fetchedAt: now,
      };

      const writes: Array<Promise<unknown>> = [];
      if (rawValue) {
        writes.push(
          setDoc(
            doc(db, 'system_config', 'asset_policeLogo'),
            { value: rawValue, updatedAt: new Date(now).toISOString() },
            { merge: true }
          ).catch(() => {})
        );
      }
      if (rawIconPng) {
        writes.push(
          setDoc(
            doc(db, 'system_config', 'asset_policeLogo_icon192'),
            { value: rawIconPng, updatedAt: new Date(now).toISOString() },
            { merge: true }
          ).catch(() => {})
        );
      }
      await Promise.all(writes);

      res.json({ ok: true, version: now, url: `/api/branding/police-logo?v=${now}` });
    } catch (err) {
      console.error('Error in POST /api/branding/police-logo:', err);
      res.status(500).json({ ok: false, error: 'Failed to update police logo.' });
    }
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'BGRS Police Firearms Registry & Depot Bridge',
      timestamp: new Date().toISOString(),
    });
  });

  // Web Push & Role Notification Endpoints
  app.get('/api/push/vapid-public-key', async (_req: Request, res: Response) => {
    try {
      const keys = await ensureVapidKeys();
      res.json({ ok: true, publicKey: keys.publicKey });
    } catch (err) {
      console.error('Error getting VAPID public key:', err);
      res.status(500).json({ ok: false, error: 'Failed to initialize Web Push keys.' });
    }
  });

  app.get('/api/push/stats', async (_req: Request, res: Response) => {
    try {
      const subs = await loadPushSubscriptionsForRoles(['ADMIN', 'OFFICIAL', 'PRINTER']);
      const counts = { ADMIN: 0, OFFICIAL: 0, PRINTER: 0 };
      subs.forEach((s) => {
        if (s.role in counts) counts[s.role] += 1;
      });
      res.json({ ok: true, counts });
    } catch (err) {
      console.error('Error getting push stats:', err);
      res.status(500).json({ ok: false, error: 'Failed to read push stats.' });
    }
  });

  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    try {
      const { subscription, role, username, fullName, deviceLabel } = req.body || {};
      const validRoles = ['ADMIN', 'OFFICIAL', 'PRINTER'];
      if (
        !subscription ||
        typeof subscription.endpoint !== 'string' ||
        !isValidPushEndpointUrl(subscription.endpoint) ||
        !subscription.keys ||
        typeof subscription.keys.p256dh !== 'string' ||
        typeof subscription.keys.auth !== 'string' ||
        !validRoles.includes(String(role))
      ) {
        res.status(400).json({ ok: false, error: 'Valid push subscription and role are required.' });
        return;
      }

      const subId = hashEndpoint(subscription.endpoint);
      const stored: StoredPushSubscription = {
        id: subId,
        endpoint: subscription.endpoint,
        subscription: {
          endpoint: subscription.endpoint,
          expirationTime: subscription.expirationTime ?? null,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
        },
        role: role as 'ADMIN' | 'OFFICIAL' | 'PRINTER',
        username: String(username || '').slice(0, 80),
        fullName: String(fullName || '').slice(0, 120),
        deviceLabel: String(deviceLabel || req.headers['user-agent'] || 'Device').slice(0, 160),
        updatedAt: new Date().toISOString(),
      };

      pushSubscriptionsMirror.set(subId, stored);
      try {
        await setDoc(doc(db, 'push_subscriptions', subId), stripUndefined(stored), { merge: true });
      } catch (fsErr) {
        console.warn('POST /api/push/subscribe Firestore write notice:', fsErr);
      }

      const roleSubs = await loadPushSubscriptionsForRoles([stored.role]);
      res.json({ ok: true, subscribed: true, id: subId, roleCount: roleSubs.length });
    } catch (err) {
      console.error('Error in POST /api/push/subscribe:', err);
      res.status(500).json({ ok: false, error: 'Failed to save push subscription.' });
    }
  });

  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    try {
      const endpoint = String(req.body?.endpoint || '').trim();
      if (!endpoint) {
        res.status(400).json({ ok: false, error: 'endpoint is required.' });
        return;
      }
      const subId = hashEndpoint(endpoint);
      pushSubscriptionsMirror.delete(subId);
      try {
        await deleteDoc(doc(db, 'push_subscriptions', subId));
      } catch {}
      res.json({ ok: true, unsubscribed: true });
    } catch (err) {
      console.error('Error in POST /api/push/unsubscribe:', err);
      res.status(500).json({ ok: false, error: 'Failed to remove push subscription.' });
    }
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    try {
      const { subscription, role, fullName } = req.body || {};
      const [keys, logoInfo] = await Promise.all([ensureVapidKeys(), loadPoliceLogoFromServer()]);
      const targetRole = ['ADMIN', 'OFFICIAL', 'PRINTER'].includes(String(role))
        ? String(role)
        : 'OFFICIAL';

      const testPayload = JSON.stringify({
        id: `test-${Date.now()}`,
        title: '🔔 የሙከራ የስልክ ኖትፊኬሽን (BGRS Police)',
        body: `${fullName ? fullName + ' — ' : ''}ሲስተሙ ባይከፈትም በስልክዎ ላይ በድምፅና በባነር መድረሱን ማረጋገጫ ነው፡፡`,
        icon: `/api/branding/police-logo?v=${logoInfo.version}`,
        tag: `bgrs-test-${Date.now()}`,
        targetView: targetRole === 'OFFICIAL' ? 'approvals' : targetRole === 'PRINTER' ? 'printQueue' : 'records',
        soundType: targetRole === 'OFFICIAL' ? 'pending_approval' : 'approved',
        targetRole,
        url: `/?view=${targetRole === 'OFFICIAL' ? 'approvals' : targetRole === 'PRINTER' ? 'printQueue' : 'records'}`,
      });

      let sent = 0;
      if (subscription?.endpoint && isValidPushEndpointUrl(subscription.endpoint) && subscription?.keys?.p256dh && subscription?.keys?.auth) {
        await webPush.sendNotification(subscription, testPayload, { urgency: 'high', TTL: 300 });
        sent = 1;
      } else {
        const subs = await loadPushSubscriptionsForRoles([targetRole]);
        for (const s of subs) {
          try {
            await webPush.sendNotification(s.subscription, testPayload, { urgency: 'high', TTL: 300 });
            sent += 1;
          } catch {}
        }
      }

      res.json({ ok: true, sent, publicKeyReady: Boolean(keys.publicKey) });
    } catch (err) {
      console.error('Error in POST /api/push/test:', err);
      res.status(500).json({ ok: false, error: 'Failed to send test notification.' });
    }
  });

  app.get('/api/notifications', async (req: Request, res: Response) => {
    try {
      const roleFilter = String(req.query.role || '').trim();
      const merged = new Map<string, RoleNotificationPayload>();
      roleNotificationsMirror.forEach((n, id) => merged.set(id, n));

      try {
        const snap = await getDocs(collection(db, 'role_notifications'));
        snap.forEach((d) => {
          const data = d.data() as RoleNotificationPayload;
          if (data?.id) {
            merged.set(data.id, data);
            roleNotificationsMirror.set(data.id, data);
          }
        });
      } catch {}

      let list = Array.from(merged.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      if (roleFilter) {
        list = list.filter((n) => Array.isArray(n.targetRoles) && n.targetRoles.includes(roleFilter as 'ADMIN' | 'OFFICIAL' | 'PRINTER'));
      }
      res.json({ ok: true, notifications: list.slice(0, 60) });
    } catch (err) {
      console.error('Error in GET /api/notifications:', err);
      res.status(500).json({ ok: false, error: 'Failed to load notifications.' });
    }
  });

  app.get('/api/notifications/stream', (req: Request, res: Response) => {
    const role = String(req.query.role || '').trim();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const client = { res, role };
    sseClients.add(client);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, role })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(client);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(client);
    });
  });

  app.post('/api/notifications/emit', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const validRoles = ['ADMIN', 'OFFICIAL', 'PRINTER'];
      const targetRoles = Array.isArray(body.targetRoles)
        ? body.targetRoles.filter((r: unknown) => validRoles.includes(String(r)))
        : [];
      if (!body.titleAm || !body.messageAm || targetRoles.length === 0) {
        res.status(400).json({ ok: false, error: 'targetRoles, titleAm, and messageAm are required.' });
        return;
      }

      const notif: RoleNotificationPayload = {
        id: String(body.id || `rnotif-${Date.now()}-${Math.floor(Math.random() * 1000)}`),
        targetRoles,
        roleTitles: body.roleTitles && typeof body.roleTitles === 'object' ? body.roleTitles : undefined,
        roleMessages: body.roleMessages && typeof body.roleMessages === 'object' ? body.roleMessages : undefined,
        roleViews: body.roleViews && typeof body.roleViews === 'object' ? body.roleViews : undefined,
        recordId: body.recordId ? String(body.recordId) : undefined,
        idCardNumber: body.idCardNumber ? String(body.idCardNumber) : undefined,
        fullName: body.fullName ? String(body.fullName) : undefined,
        serialNumber: body.serialNumber ? String(body.serialNumber) : undefined,
        firearmType: body.firearmType ? String(body.firearmType) : undefined,
        titleAm: String(body.titleAm),
        messageAm: String(body.messageAm),
        actorName: body.actorName ? String(body.actorName) : undefined,
        actorRole: body.actorRole ? String(body.actorRole) : undefined,
        targetView: String(body.targetView || 'dashboard'),
        soundType: ['pending_approval', 'approved', 'rejected'].includes(String(body.soundType))
          ? (body.soundType as 'pending_approval' | 'approved' | 'rejected')
          : 'pending_approval',
        createdAt: String(body.createdAt || new Date().toISOString()),
      };

      const result = await dispatchRoleNotification(notif);
      res.json({ ...result, ok: true, notification: notif });
    } catch (err) {
      console.error('Error in POST /api/notifications/emit:', err);
      res.status(500).json({ ok: false, error: 'Failed to emit role notification.' });
    }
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

  // Ensure service worker and manifest are served with explicit fresh headers
  app.get('/sw.js', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    const swPath = path.resolve(__dirname, isProduction ? 'dist/sw.js' : 'public/sw.js');
    if (fs.existsSync(swPath)) {
      res.sendFile(swPath);
    } else {
      res.sendFile(path.resolve(__dirname, 'public/sw.js'));
    }
  });

  app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    const mfPath = path.resolve(__dirname, isProduction ? 'dist/manifest.webmanifest' : 'public/manifest.webmanifest');
    if (fs.existsSync(mfPath)) {
      res.sendFile(mfPath);
    } else {
      res.sendFile(path.resolve(__dirname, 'public/manifest.webmanifest'));
    }
  });

  // Mount Vite middleware in development, or serve static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Serve a clean no-WebSocket @vite/client shim in dev preview mode (HMR is disabled)
    // so Vite CSS/module helpers work without opening failing WebSocket connections.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
import "/@vite/env";

const sheetsMap = new Map();
const linkSheetsMap = new Map();
let lastInsertedStyle;

export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]')
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}

export class ErrorOverlay {
  constructor() {}
}
`);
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
