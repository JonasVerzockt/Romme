/**
 * Short alerts for "your turn" and "time is running out": vibration and a tone.
 * Both can be switched off in the settings; missing browser support is ignored.
 */
export type AlertKind = 'turn' | 'timer';

/** Vibration patterns (ms on/off): turn = one short buzz, timer = three quick pulses. */
export const VIBRATION: Record<AlertKind, number[]> = {
  turn: [120],
  timer: [80, 60, 80, 60, 80],
};

/** Tones (Hz, ms): turn = rising two-note chime, timer = three high beeps. */
const TONES: Record<AlertKind, [number, number][]> = {
  turn: [
    [660, 120],
    [880, 160],
  ],
  timer: [
    [1040, 90],
    [0, 60],
    [1040, 90],
    [0, 60],
    [1040, 90],
  ],
};

let ctx: AudioContext | null = null;

const audioContextClass = () => (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;

/**
 * Browsers only let audio start after the user touched the page (Chrome autoplay policy):
 * a context created later, e.g. when the turn comes, stays "suspended" and silent. So the
 * context is created on the first tap or key press and kept; after that, alerts can sound.
 * Between alerts it is suspended again, so it does not hold the device's audio.
 */
function unlockOnFirstGesture(): void {
  if (typeof document === 'undefined') return;
  // The Android app plays alerts natively (RommeAlertPlugin): no Web Audio there, so it never
  // holds the device's audio focus.
  const native = () => (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
  const go = () => {
    if (native()) {
      document.removeEventListener('pointerdown', go, true);
      document.removeEventListener('keydown', go, true);
      return;
    }
    const AC = audioContextClass();
    if (!AC) return;
    try {
      ctx ??= new AC();
      void ctx.resume().then(() => (pending ? undefined : ctx?.suspend()));
    } catch {
      return;
    }
    document.removeEventListener('pointerdown', go, true);
    document.removeEventListener('keydown', go, true);
  };
  document.addEventListener('pointerdown', go, true);
  document.addEventListener('keydown', go, true);
}
unlockOnFirstGesture();

/** Alerts still sounding (the context is suspended again when the last one ended). */
let pending = 0;

function playTones(kind: AlertKind): void {
  const AC = audioContextClass();
  if (!AC) return;
  ctx ??= new AC();
  pending++;
  const total = TONES[kind].reduce((s, [, ms]) => s + ms, 0);
  void ctx.resume();
  setTimeout(() => {
    pending--;
    if (pending === 0) void ctx?.suspend();
  }, total + 150);
  let t = ctx.currentTime;
  for (const [hz, ms] of TONES[kind]) {
    const dur = ms / 1000;
    if (hz > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }
    t += dur;
  }
}

export function alert(kind: AlertKind, opts: { vibrate: boolean; sound: boolean }): void {
  try {
    if (opts.vibrate) globalThis.navigator?.vibrate?.(VIBRATION[kind]);
  } catch {
    /* not supported */
  }
  try {
    if (opts.sound) playTones(kind);
  } catch {
    /* no audio */
  }
}
