/**
 * Cloud saves (DESIGN §16, 3.27.0): a copy of the save on the game's server (`cloud/worker.ts`), to get it back on
 * another phone. No account: the phone makes a recovery code, and the save is filed under its SHA-256. Each upload
 * says which version it follows, so a phone that's behind another is told rather than writing over it. Off until
 * the player turns it on. Plain TypeScript, tested in Node; `components/Cloud.tsx` shows it.
 */
import type { KeyValueStore } from './persist.ts';

/** Kept on the phone: the code, and what was last sent. */
export const CLOUD_KEY = 'the-guild:cloud';
/** How often the save goes up while the game is open (and whenever it's put away). */
export const SYNC_EVERY_MS = 2 * 60_000;

/** Crockford's letters: no I, L, O or U to misread. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 16;

/** A new recovery code: 16 characters, 80 bits, in fours ("7QK2-M0TH-RA1L-9XVB"). */
export function makeCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(CODE_LENGTH);
  const chars = [...bytes].map((b) => ALPHABET[b & 31]!);
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join('')).join('-');
}

/** A code as someone typed it, read kindly (any case, spaces, O for 0, I or L for 1); undefined if it can't be one. */
export function normalizeCode(text: string): string | undefined {
  const plain = text
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');
  if (plain.length !== CODE_LENGTH || [...plain].some((c) => !ALPHABET.includes(c))) return undefined;
  return [0, 4, 8, 12].map((i) => plain.slice(i, i + 4)).join('-');
}

/** What the server files the save under: the code's SHA-256, so the code never leaves the phone. */
export async function codeId(code: string): Promise<string> {
  const data = new TextEncoder().encode(`the-depot:${code}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A quick fingerprint of a save, to tell whether it changed since it last went up. */
export function saveHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(16)}:${text.length}`;
}

// ---------------------------------------------------------------- the server

export type Got = { ok: true; body: string; etag: string; savedAt: number } | { ok: false; missing: boolean };
export type Put = { ok: true; etag: string; savedAt: number } | { ok: false; behind?: { etag: string | null; savedAt: number | null } };
export interface CloudApi {
  get(id: string): Promise<Got>;
  /** `etag` is the version this follows; none for the first. */
  put(id: string, body: string, etag: string | undefined): Promise<Put>;
  copies(id: string): Promise<{ day: string; savedAt: number }[] | null>;
  copy(id: string, day: string): Promise<Got>;
  remove(id: string): Promise<boolean>;
}

export function cloudApi(base: string, fetchFn: typeof fetch = (...a) => fetch(...a)): CloudApi {
  const at = (id: string, rest = ''): string => `${base.replace(/\/$/, '')}/v1/saves/${id}${rest}`;
  const read = async (url: string): Promise<Got> => {
    try {
      const r = await fetchFn(url);
      if (r.status === 404) return { ok: false, missing: true };
      if (!r.ok) return { ok: false, missing: false };
      return { ok: true, body: await r.text(), etag: r.headers.get('ETag') ?? '', savedAt: Number(r.headers.get('X-Saved-At') ?? 0) };
    } catch {
      return { ok: false, missing: false };
    }
  };
  return {
    get: (id) => read(at(id)),
    copy: (id, day) => read(at(id, `/copies/${day}`)),
    async put(id, body, etag) {
      try {
        const r = await fetchFn(at(id), { method: 'PUT', body, headers: { 'Content-Type': 'application/json', ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }) } });
        if (r.ok) return { ok: true, ...((await r.json()) as { etag: string; savedAt: number }) };
        if (r.status === 412) return { ok: false, behind: (await r.json()) as { etag: string | null; savedAt: number | null } };
        return { ok: false };
      } catch {
        return { ok: false };
      }
    },
    async copies(id) {
      try {
        const r = await fetchFn(at(id, '/copies'));
        return r.ok ? ((await r.json()) as { day: string; savedAt: number }[]) : null;
      } catch {
        return null;
      }
    },
    async remove(id) {
      try {
        return (await fetchFn(at(id), { method: 'DELETE' })).ok;
      } catch {
        return false;
      }
    },
  };
}

// ---------------------------------------------------------------- keeping it in step

/** What the phone keeps: the code, the version it last knew, and what it last sent and when. */
export interface CloudLink {
  code: string;
  etag?: string;
  sent?: string;
  at?: number;
}

export type CloudStatus =
  | { kind: 'off' }
  /** On, and the latest is up (`at`: when it last went up). */
  | { kind: 'saved'; at: number }
  /** On, and not up yet, or it couldn't be reached last time. */
  | { kind: 'waiting'; at?: number; offline: boolean }
  /** Another phone saved here since this one last did: the player chooses. */
  | { kind: 'behind'; theirs: number | null; at?: number };

export interface CloudSync {
  status(): CloudStatus;
  link(): CloudLink | null;
  subscribe(listener: () => void): () => void;
  /** Send the save if it changed (or `force`). Does nothing while off, or while another phone's version waits on a choice. */
  sync(force?: boolean): Promise<CloudStatus>;
  /** Start: a new code, and the first copy goes up. */
  turnOn(): Promise<CloudStatus>;
  /** Stop on this phone; `erase` also deletes what the server keeps. */
  turnOff(erase: boolean): Promise<boolean>;
  /** The save kept under a code, to look at before loading it. */
  fetch(code: string): Promise<Got>;
  /** A day's copies kept online. */
  copies(): Promise<{ day: string; savedAt: number }[] | null>;
  copy(day: string): Promise<Got>;
  /** This phone now plays the save it loaded from `code` (version `etag`), and keeps it up there from here on. */
  adopt(code: string, etag: string, savedAt: number): void;
  /** Another phone's version is there: write this phone's over it. */
  keepMine(): Promise<CloudStatus>;
}

export function createCloudSync(opts: { kv: KeyValueStore; api: CloudApi; save: () => string | null; now: () => number }): CloudSync {
  const { kv, api } = opts;
  const listeners = new Set<() => void>();
  let link: CloudLink | null = null;
  try {
    const raw = kv.getItem(CLOUD_KEY);
    if (raw) link = JSON.parse(raw) as CloudLink;
  } catch {
    link = null;
  }
  let status: CloudStatus = link ? (link.at ? { kind: 'saved', at: link.at } : { kind: 'waiting', offline: false }) : { kind: 'off' };
  let busy: Promise<CloudStatus> | null = null;

  const keep = (next: CloudLink | null): void => {
    link = next;
    try {
      if (next) kv.setItem(CLOUD_KEY, JSON.stringify(next));
      else kv.removeItem(CLOUD_KEY);
    } catch {
      // Not kept: it asks again next time the game opens.
    }
  };
  const set = (s: CloudStatus): CloudStatus => {
    status = s;
    for (const l of listeners) l();
    return s;
  };
  const send = async (etag: string | undefined): Promise<CloudStatus> => {
    const text = opts.save();
    if (!link || text === null) return status;
    const id = await codeId(link.code);
    const r = await api.put(id, text, etag);
    if (r.ok) {
      keep({ ...link, etag: r.etag, sent: saveHash(text), at: r.savedAt });
      return set({ kind: 'saved', at: r.savedAt });
    }
    if (r.behind) return set({ kind: 'behind', theirs: r.behind.savedAt, ...(link.at ? { at: link.at } : {}) });
    return set({ kind: 'waiting', offline: true, ...(link.at ? { at: link.at } : {}) });
  };
  const once = (fn: () => Promise<CloudStatus>): Promise<CloudStatus> => {
    if (busy) return busy;
    busy = fn().finally(() => {
      busy = null;
    });
    return busy;
  };

  return {
    status: () => status,
    link: () => link,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sync: (force = false) =>
      once(async () => {
        if (!link || status.kind === 'behind') return status;
        const text = opts.save();
        if (text === null) return status;
        if (!force && link.sent === saveHash(text) && status.kind === 'saved') return status;
        return send(link.etag);
      }),
    turnOn: () =>
      once(async () => {
        keep({ code: makeCode() });
        set({ kind: 'waiting', offline: false });
        return send(undefined);
      }),
    async turnOff(erase) {
      const was = link;
      if (erase && was) {
        const gone = await api.remove(await codeId(was.code));
        if (!gone) return false;
      }
      keep(null);
      set({ kind: 'off' });
      return true;
    },
    fetch: async (code) => api.get(await codeId(code)),
    copies: async () => (link ? api.copies(await codeId(link.code)) : null),
    copy: async (day) => (link ? api.copy(await codeId(link.code), day) : { ok: false, missing: true }),
    adopt(code, etag, savedAt) {
      // What's loaded is what's up there; the next change goes up after it.
      keep({ code, etag, at: savedAt });
      set({ kind: 'saved', at: savedAt });
    },
    keepMine: () =>
      once(async () => {
        if (!link) return status;
        const there = await api.get(await codeId(link.code));
        if (!there.ok) return set({ kind: 'waiting', offline: !there.missing, ...(link.at ? { at: link.at } : {}) });
        return send(there.etag);
      }),
  };
}

/** How the status reads in Settings: a few words, with when. */
export function statusLine(status: CloudStatus, now: number, clock: (ms: number) => string): string {
  const ago = (at: number): string => {
    const min = Math.round((now - at) / 60_000);
    if (min < 1) return 'just now';
    if (min < 60) return `${min} min ago`;
    return clock(at);
  };
  switch (status.kind) {
    case 'off':
      return 'Off';
    case 'saved':
      return `Saved online ${ago(status.at)}`;
    case 'waiting':
      return status.offline ? (status.at ? `Offline. Last saved online ${ago(status.at)}` : 'Offline. Not saved online yet') : 'Saving…';
    case 'behind':
      return status.theirs ? `Another phone saved here ${ago(status.theirs)}` : 'Another phone saved here';
  }
}

/** A save found under a code, before it's loaded: whose, how far along, how fresh. */
export function cloudPreview(found: { guildName: string; survivors: unknown[]; day: number }, savedAt: number, now: number, clock: (ms: number) => string): string {
  const people = found.survivors.length === 1 ? '1 person' : `${found.survivors.length} people`;
  return `${found.guildName}: ${people}, day ${found.day}. ${statusLine({ kind: 'saved', at: savedAt }, now, clock).replace('Saved online', 'Saved')}.`;
}
