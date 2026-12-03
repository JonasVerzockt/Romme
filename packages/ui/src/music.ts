/**
 * Waiting and background music (3.5.5).
 * - Waiting music: the built-in track, only in the lobby, the search and a table's waiting room.
 * - Background music: all tracks, downloaded from the own server when switched on (Cache API),
 *   deleted again when switched off; then music plays everywhere.
 * Random order, ~3 s crossfade, half as loud as the alert tones, ducked while an alert sounds.
 */

export interface MusicTrack {
  file: string;
  title: string;
  artist: string;
  album: string;
  page: string;
  duration: number;
  bytes: number;
}

export interface MusicManifest {
  license: string;
  licenseUrl: string;
  tracks: MusicTrack[];
}

/** Built into the app (apps/web/public/music). */
export const BUILTIN_TRACK: MusicTrack = {
  file: 'pamela-yuen--in-good-hands.mp3',
  title: 'In Good Hands',
  artist: 'Pamela Yuen',
  album: 'Indie Chillout',
  page: 'https://freemusicarchive.org/music/pamela-yuen/indie-chillout/in-good-hands/',
  duration: 0,
  bytes: 0,
};
const BUILTIN_URL = './music/' + BUILTIN_TRACK.file;
export const MUSIC_LICENSE = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' };

// Not "romme-…": the service worker deletes those caches on every app update.
const CACHE = 'music-romme-v1';
const MANIFEST_KEY = 'https://romme.music/manifest.json';
const keyOf = (file: string) => 'https://romme.music/' + encodeURIComponent(file);

/** Alert tones peak at 0.25; music runs at half of that. */
const VOLUME = 0.125;
const DUCKED = 0.04;
const FADE_MS = 3000;

export type MusicScene = 'lobby' | 'other';

const hasCache = () => typeof caches !== 'undefined';

/** The downloaded manifest, or null if background music is not on this device. */
export async function storedManifest(): Promise<MusicManifest | null> {
  if (!hasCache()) return null;
  const r = await (await caches.open(CACHE)).match(MANIFEST_KEY);
  return r ? ((await r.json()) as MusicManifest) : null;
}

/** Fetches the list of tracks of a server (null if the server has no music). */
export async function fetchManifest(serverUrl: string): Promise<MusicManifest | null> {
  try {
    const r = await fetch(serverUrl.replace(/\/$/, '') + '/music/manifest.json');
    if (!r.ok) return null;
    const m = (await r.json()) as MusicManifest;
    return Array.isArray(m.tracks) ? m : null;
  } catch {
    return null;
  }
}

/** Downloads every track into the device cache; progress 0…1. Throws on failure (nothing half kept). */
export async function downloadMusic(serverUrl: string, manifest: MusicManifest, onProgress: (p: number) => void): Promise<void> {
  if (!hasCache()) throw new Error('no_cache');
  const cache = await caches.open(CACHE);
  const base = serverUrl.replace(/\/$/, '') + '/music/';
  const total = manifest.tracks.reduce((s, t) => s + t.bytes, 0) || 1;
  let done = 0;
  try {
    for (const t of manifest.tracks) {
      if (!(await cache.match(keyOf(t.file)))) {
        const r = await fetch(base + encodeURIComponent(t.file));
        if (!r.ok) throw new Error('download_failed');
        await cache.put(keyOf(t.file), new Response(await r.blob(), { headers: { 'content-type': 'audio/mpeg' } }));
      }
      done += t.bytes;
      onProgress(done / total);
    }
    await cache.put(MANIFEST_KEY, new Response(JSON.stringify(manifest), { headers: { 'content-type': 'application/json' } }));
  } catch (e) {
    await deleteMusic();
    throw e;
  }
}

export async function deleteMusic(): Promise<void> {
  if (hasCache()) await caches.delete(CACHE);
}

/** Plays the music for the current scene and settings. One instance for the app. */
export class MusicPlayer {
  private waiting = false;
  private background = false;
  private scene: MusicScene = 'other';
  private tracks: MusicTrack[] = [];
  private current: { el: HTMLAudioElement; url: string | null; ends: number | null } | null = null;
  private queue: MusicTrack[] = [];
  private mode: 'off' | 'waiting' | 'background' = 'off';
  private duckUntil = 0;
  private fades = new Set<ReturnType<typeof setInterval>>();
  private unlockArmed = false;
  private hidden = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
        if (this.hidden) this.current?.el.pause();
        else void this.current?.el.play().catch(() => this.armUnlock());
      });
    }
  }

  configure(opts: { waiting: boolean; background: boolean; tracks: MusicTrack[] }): void {
    this.waiting = opts.waiting;
    this.background = opts.background && opts.tracks.length > 0;
    this.tracks = opts.tracks;
    this.update();
  }

  setScene(scene: MusicScene): void {
    this.scene = scene;
    this.update();
  }

  /** Lowers the music while an alert tone plays. */
  duck(ms = 1500): void {
    this.duckUntil = Date.now() + ms;
    if (this.current) this.current.el.volume = DUCKED;
    setTimeout(() => {
      if (Date.now() >= this.duckUntil && this.current) this.current.el.volume = VOLUME;
    }, ms + 20);
  }

  private wanted(): 'off' | 'waiting' | 'background' {
    if (this.background) return 'background';
    if (this.waiting && this.scene === 'lobby') return 'waiting';
    return 'off';
  }

  private update(): void {
    const want = this.wanted();
    if (want === this.mode) return;
    this.mode = want;
    this.queue = [];
    if (want === 'off') this.fadeOutCurrent();
    else void this.next();
  }

  private shuffled(): MusicTrack[] {
    const all = [BUILTIN_TRACK, ...this.tracks.filter((t) => t.file !== BUILTIN_TRACK.file)];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
    return all;
  }

  private async source(t: MusicTrack): Promise<{ src: string; url: string | null }> {
    if (t.file === BUILTIN_TRACK.file) return { src: BUILTIN_URL, url: null };
    const r = hasCache() ? await (await caches.open(CACHE)).match(keyOf(t.file)) : undefined;
    if (!r) return { src: BUILTIN_URL, url: null };
    const url = URL.createObjectURL(await r.blob());
    return { src: url, url };
  }

  /** Starts the next track with a crossfade over the current one. */
  private async next(): Promise<void> {
    const mode = this.mode;
    if (mode === 'off') return;
    let track: MusicTrack;
    if (mode === 'waiting') track = BUILTIN_TRACK;
    else {
      if (this.queue.length === 0) this.queue = this.shuffled();
      track = this.queue.shift()!;
    }
    const { src, url } = await this.source(track);
    if (this.mode !== mode) {
      if (url) URL.revokeObjectURL(url);
      return;
    }
    const el = new Audio(src);
    el.volume = 0;
    el.preload = 'auto';
    const entry = { el, url, ends: null as number | null };
    // Start the crossfade ~3 s before the end.
    el.addEventListener('timeupdate', () => {
      if (entry !== this.current || !isFinite(el.duration)) return;
      if (el.duration - el.currentTime <= FADE_MS / 1000 && entry.ends === null) {
        entry.ends = Date.now();
        void this.next();
      }
    });
    el.addEventListener('ended', () => {
      if (entry === this.current && entry.ends === null) void this.next();
    });
    this.fadeOutCurrent();
    this.current = entry;
    if (!this.hidden) await el.play().catch(() => this.armUnlock());
    this.fade(el, 0, Date.now() < this.duckUntil ? DUCKED : VOLUME);
  }

  private fadeOutCurrent(): void {
    const old = this.current;
    if (!old) return;
    this.current = null;
    this.fade(old.el, old.el.volume, 0, () => {
      old.el.pause();
      old.el.removeAttribute('src');
      if (old.url) URL.revokeObjectURL(old.url);
    });
  }

  private fade(el: HTMLAudioElement, from: number, to: number, done?: () => void): void {
    const start = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / FADE_MS);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) {
        clearInterval(id);
        this.fades.delete(id);
        done?.();
      }
    }, 100);
    this.fades.add(id);
  }

  /** Browsers start audio only after a tap: try again on the next one. */
  private armUnlock(): void {
    if (this.unlockArmed || typeof document === 'undefined') return;
    this.unlockArmed = true;
    const go = () => {
      this.unlockArmed = false;
      document.removeEventListener('pointerdown', go);
      if (!this.hidden) void this.current?.el.play().catch(() => this.armUnlock());
    };
    document.addEventListener('pointerdown', go);
  }
}

export const music = new MusicPlayer();
