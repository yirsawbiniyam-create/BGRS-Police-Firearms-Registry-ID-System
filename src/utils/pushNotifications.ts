import { AuthUser, RoleNotificationSoundType } from '../types/index.ts';
import { playRoleNotificationSound, unlockAlertAudio } from './notificationSound.ts';

export type PushSupportState = 'unsupported' | 'default' | 'granted' | 'denied';

let registeredSwPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!registeredSwPromise) {
    registeredSwPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(async (reg) => {
        try {
          await navigator.serviceWorker.ready;
        } catch {}
        return reg;
      })
      .catch((err) => {
        console.warn('Service worker registration notice:', err);
        registeredSwPromise = null;
        return null;
      });
  }
  return registeredSwPromise;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getBrowserNotificationPermission(): PushSupportState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  try {
    const reg = await registerNotificationServiceWorker();
    if (!reg || !('pushManager' in reg)) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function syncExistingPushSubscriptionRole(user: AuthUser): Promise<boolean> {
  try {
    if (getBrowserNotificationPermission() !== 'granted') return false;
    const sub = await getActivePushSubscription();
    if (!sub) return false;
    const resp = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        role: user.role,
        username: user.username,
        fullName: user.fullName,
        deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser',
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function enablePhonePushNotifications(
  user: AuthUser,
  logoUrl?: string
): Promise<{ ok: boolean; permission: PushSupportState; message: string }> {
  await unlockAlertAudio();

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      message: 'ይህ ብራውዘር የስልክ ኖትፊኬሽን አይደግፍም፤ እባክዎ Chrome ወይም Safari (Add to Home Screen) ይጠቀሙ፡፡',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      message:
        permission === 'denied'
          ? 'የስልክ ኖትፊኬሽን ፈቃድ ተከልክሏል፤ እባክዎ ከብራውዘሩ Settings -> Notifications ውስጥ "Allow" ያድርጉት፡፡'
          : 'ኖትፊኬሽን ለማግኘት እባክዎ "Allow" የሚለውን ይፍቀዱ፡፡',
    };
  }

  const reg = await registerNotificationServiceWorker();
  if (!reg || !('pushManager' in reg)) {
    return {
      ok: true,
      permission: 'granted',
      message: 'የብራውዘር እና የድምፅ ኖትፊኬሽን ነቅቷል! (ለተዘጋ ስልክ Push ለማግኘት አፑን Home Screen ላይ ይጫኑ)',
    };
  }

  try {
    const keyResp = await fetch('/api/push/vapid-public-key');
    const keyData = await keyResp.json();
    if (!keyResp.ok || !keyData?.publicKey) {
      throw new Error('Missing VAPID public key');
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const applicationServerKey = urlBase64ToUint8Array(String(keyData.publicKey));
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }

    const subResp = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        role: user.role,
        username: user.username,
        fullName: user.fullName,
        deviceLabel: navigator.userAgent,
      }),
    });

    if (!subResp.ok) {
      throw new Error('Failed to register push subscription on server');
    }

    await playRoleNotificationSound(user.role === 'OFFICIAL' ? 'pending_approval' : 'approved');

    try {
      await reg.showNotification('🔔 የስልክ እና የድምፅ ኖትፊኬሽን ነቅቷል!', {
        body: `${user.fullName} — ከአሁን በኋላ ሲስተሙ ባይከፈትም አዲስ መልዕክት ሲደርስ በድምፅና በስልክዎ ላይ ይታያል፡፡`,
        icon: logoUrl || '/api/branding/police-logo',
        badge: '/pwa-192x192.png',
        tag: 'bgrs-push-enabled',
        silent: false,
        vibrate: [180, 80, 180],
      } as NotificationOptions);
    } catch {}

    return {
      ok: true,
      permission: 'granted',
      message: 'የስልክ እና የድምፅ ኖትፊኬሽን በተሳካ ሁኔታ ነቅቷል! ሲስተሙ ባይከፈትም መልዕክት ይደርስዎታል፡፡',
    };
  } catch (err) {
    console.warn('Push subscription setup notice:', err);
    await playRoleNotificationSound('approved');
    return {
      ok: false,
      permission,
      message: 'የድምፅ ኖትፊኬሽን ነቅቷል፤ ነገር ግን የPush ሰርቨር ምዝገባው ላይ ችግር አጋጥሟል (iPhone ከሆነ መጀመሪያ ወደ Home Screen ያክሉ)፡፡',
    };
  }
}

export async function disablePhonePushNotifications(): Promise<void> {
  try {
    const sub = await getActivePushSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
    }
  } catch (err) {
    console.warn('Push unsubscribe notice:', err);
  }
}

export async function sendTestPhoneNotification(
  user: AuthUser,
  logoUrl?: string
): Promise<{ ok: boolean; sent: number }> {
  await unlockAlertAudio();
  const soundType: RoleNotificationSoundType = user.role === 'OFFICIAL' ? 'pending_approval' : 'approved';
  await playRoleNotificationSound(soundType);

  try {
    const sub = await getActivePushSubscription();
    const resp = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub ? sub.toJSON() : undefined,
        role: user.role,
        fullName: user.fullName,
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      if ((data?.sent || 0) > 0) {
        return { ok: true, sent: data.sent };
      }
    }
  } catch {}

  await showLocalSystemNotification({
    title: '🔔 የሙከራ የስልክ ኖትፊኬሽን (BGRS Police)',
    body: `${user.fullName} — የድምፅና የስልክ ኖትፊኬሽን በትክክል እየሰራ ነው፡፡`,
    tag: `bgrs-local-test-${Date.now()}`,
    targetView: user.role === 'OFFICIAL' ? 'approvals' : user.role === 'PRINTER' ? 'printQueue' : 'records',
    icon: logoUrl,
  });
  return { ok: true, sent: 1 };
}

export async function showLocalSystemNotification(params: {
  title: string;
  body: string;
  tag: string;
  targetView?: string;
  recordId?: string;
  icon?: string;
}): Promise<void> {
  if (getBrowserNotificationPermission() !== 'granted') return;

  const url = params.targetView
    ? `/?view=${encodeURIComponent(params.targetView)}${params.recordId ? `&recordId=${encodeURIComponent(params.recordId)}` : ''}`
    : '/';
  const resolvedIcon = params.icon || '/api/branding/police-logo';

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(params.title, {
        body: params.body,
        icon: resolvedIcon,
        badge: '/pwa-192x192.png',
        tag: params.tag,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [240, 100, 240, 100, 340],
        data: {
          url,
          targetView: params.targetView,
          recordId: params.recordId,
        },
      } as NotificationOptions);
      return;
    }
  } catch {}

  try {
    new Notification(params.title, {
      body: params.body,
      icon: resolvedIcon,
      tag: params.tag,
    });
  } catch {}
}
