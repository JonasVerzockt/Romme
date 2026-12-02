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

function playTones(kind: AlertKind): void {
  const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === 'suspended') void ctx.resume();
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
