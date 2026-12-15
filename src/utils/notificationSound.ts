import { RoleNotificationSoundType } from '../types/index.ts';

const SOUND_PREF_KEY = 'bgrs_notification_sound_enabled_v1';

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockAttached = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function isSoundAlertEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setSoundAlertEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export async function unlockAlertAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function initGlobalAudioUnlock(): void {
  if (typeof window === 'undefined' || audioUnlockAttached) return;
  audioUnlockAttached = true;

  const unlockHandler = () => {
    void unlockAlertAudio();
  };

  window.addEventListener('pointerdown', unlockHandler, { passive: true });
  window.addEventListener('keydown', unlockHandler, { passive: true });
  window.addEventListener('touchstart', unlockHandler, { passive: true });
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.24,
  waveType: OscillatorType = 'triangle'
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = waveType;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export async function playRoleNotificationSound(type: RoleNotificationSoundType): Promise<void> {
  if (!isSoundAlertEnabled()) return;

  // Trigger mobile phone vibration when supported
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (type === 'pending_approval') {
        navigator.vibrate([240, 100, 240, 100, 360]);
      } else if (type === 'approved') {
        navigator.vibrate([180, 90, 260]);
      } else {
        navigator.vibrate([260, 120, 260]);
      }
    }
  } catch {}

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (type === 'pending_approval') {
      // Authoritative command chime repeated twice so Official hears clearly
      playTone(ctx, 880, 0.0, 0.16, 0.28, 'triangle');
      playTone(ctx, 1174.66, 0.15, 0.18, 0.28, 'triangle');
      playTone(ctx, 1318.51, 0.31, 0.28, 0.3, 'sine');

      playTone(ctx, 880, 0.72, 0.16, 0.26, 'triangle');
      playTone(ctx, 1174.66, 0.87, 0.18, 0.26, 'triangle');
      playTone(ctx, 1318.51, 1.03, 0.32, 0.28, 'sine');
    } else if (type === 'approved') {
      // Bright celebratory chime for Printer & Admin
      playTone(ctx, 659.25, 0.0, 0.14, 0.24, 'sine');
      playTone(ctx, 783.99, 0.13, 0.15, 0.25, 'sine');
      playTone(ctx, 1046.5, 0.27, 0.35, 0.28, 'triangle');
    } else {
      // Distinct warning tone for returned/rejected registration
      playTone(ctx, 523.25, 0.0, 0.18, 0.24, 'sawtooth');
      playTone(ctx, 392.0, 0.22, 0.32, 0.24, 'triangle');
    }
  } catch (err) {
    console.warn('Audio notification playback notice:', err);
  }
}
