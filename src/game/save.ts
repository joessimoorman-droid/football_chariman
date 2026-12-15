import { mergeProfiles, readProfile, type ChairmanProfile } from './profile';
import type { GameState } from './types';

// Saves live on the device in IndexedDB, with a few slots. If IndexedDB is not
// available at all (some private browsing modes), saves fall back to memory for
// the session and the UI warns the player.
//
// Mobile browsers (iOS Safari especially) can drop the IndexedDB connection
// while the page sits in the background. Every operation therefore reopens the
// database and retries once when the connection has gone away, and a failed
// save is reported to the caller instead of being swallowed.

const DB_NAME = 'football-chairman';
const STORE = 'saves';
export const SLOTS = [1, 2, 3];
export const BACKUP_FORMAT = 'football-chairman-save';
const PROFILE_KEY = 'profile';

export interface SaveMeta {
  slot: number;
  clubName: string;
  chairmanName: string;
  season: number;
  week: number;
  leagueName: string;
  savedAt: number;
  kit: { primary: string; secondary: string };
  careerId?: string;
  changes?: number;
}

/** What this device last agreed with the cloud copy of a career. */
export interface SyncRecord {
  careerId: string;
  /** Cloud revision this device last uploaded or downloaded. */
  rev: number;
  /** The career's change counter at that moment. */
  changes: number;
}

export function newCareerId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }
}

const memory = new Map<string, unknown>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let noIndexedDb = false;

function openOnce(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        noIndexedDb = true;
        return resolve(null);
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => {
        const db = req.result;
        // Forget a connection the browser closes so the next call reopens it.
        db.onclose = () => {
          if (dbPromise) dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const db = await openOnce();
      if (db || noIndexedDb) return db;
      await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
    }
    return null;
  })();
  const db = await dbPromise;
  // Do not remember a failure: a later call tries to open the database again.
  if (!db) dbPromise = null;
  return db;
}

/** Runs one IndexedDB transaction, reopening the database and retrying once if the connection was lost. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest | void, fallback: () => T): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const db = await openDb();
    if (!db) {
      if (noIndexedDb) return fallback();
      throw new Error('The browser would not open the save storage.');
    }
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve((req ? req.result : undefined) as T);
        tx.onerror = () => reject(tx.error ?? new Error('Save storage error'));
        tx.onabort = () => reject(tx.error ?? new Error('Save storage transaction aborted'));
      });
    } catch (e) {
      // A dead connection throws InvalidStateError or "UnknownError: Connection
      // to Indexed Database server lost". Reopen and try once more.
      dbPromise = null;
      try {
        db.close();
      } catch {
        /* already closed */
      }
      if (attempt >= 1) throw e;
    }
  }
}

function get<T>(key: string): Promise<T | undefined> {
  return run<T | undefined>('readonly', (s) => s.get(key), () => memory.get(key) as T | undefined);
}

export async function storageIsPersistent(): Promise<boolean> {
  return (await openDb()) !== null;
}

/** Asks the browser not to clear the saves when the device runs low on space. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}

function metaFor(state: GameState, leagueName: string): SaveMeta {
  const club = state.clubs[state.playerClubId];
  return {
    slot: state.slot,
    clubName: club.name,
    chairmanName: state.chairmanName,
    season: state.season,
    week: state.week,
    leagueName,
    savedAt: state.savedAt,
    kit: club.kit,
    careerId: state.careerId,
    changes: state.changes,
  };
}

export async function saveGame(state: GameState, leagueName: string, opts: { keepSavedAt?: boolean } = {}): Promise<void> {
  if (!opts.keepSavedAt) state.savedAt = Date.now();
  state.careerId ??= newCareerId();
  state.changes ??= 0;
  const meta = metaFor(state, leagueName);
  // Game, card and last slot go in one transaction so they never disagree.
  await run<void>(
    'readwrite',
    (s) => {
      s.put(state, `game-${state.slot}`);
      s.put(meta, `meta-${state.slot}`);
      s.put(state.slot, 'last-slot');
    },
    () => {
      memory.set(`game-${state.slot}`, structuredClone(state));
      memory.set(`meta-${state.slot}`, meta);
      memory.set('last-slot', state.slot);
    },
  );
}

export async function loadGame(slot: number): Promise<GameState | undefined> {
  return get<GameState>(`game-${slot}`);
}

export async function listSaves(): Promise<SaveMeta[]> {
  const metas = await Promise.all(SLOTS.map((s) => get<SaveMeta>(`meta-${s}`)));
  return metas.filter((m): m is SaveMeta => !!m);
}

export async function lastSlot(): Promise<number | undefined> {
  return get<number>('last-slot');
}

export async function deleteSave(slot: number): Promise<void> {
  await run<void>(
    'readwrite',
    (s) => {
      s.delete(`game-${slot}`);
      s.delete(`meta-${slot}`);
      s.delete(`sync-${slot}`);
    },
    () => {
      memory.delete(`game-${slot}`);
      memory.delete(`meta-${slot}`);
      memory.delete(`sync-${slot}`);
    },
  );
}

export async function getSyncRecord(slot: number): Promise<SyncRecord | undefined> {
  return get<SyncRecord>(`sync-${slot}`);
}

export async function setSyncRecord(slot: number, record: SyncRecord | null): Promise<void> {
  await run<void>(
    'readwrite',
    (s) => {
      if (record) s.put(record, `sync-${slot}`);
      else s.delete(`sync-${slot}`);
    },
    () => {
      if (record) memory.set(`sync-${slot}`, record);
      else memory.delete(`sync-${slot}`);
    },
  );
}

/** Stores a career that came from the cloud, keeping its own save time. */
export async function storeCloudCopy(game: GameState, slot: number, leagueName: string, rev: number): Promise<void> {
  game.slot = slot;
  await saveGame(game, leagueName, { keepSavedAt: true });
  await setSyncRecord(slot, { careerId: game.careerId!, rev, changes: game.changes ?? 0 });
}

/** The chairman profile: achievements across all careers on this device. Empty if there is none yet. */
export async function loadProfile(): Promise<ChairmanProfile> {
  return readProfile(await get<unknown>(PROFILE_KEY));
}

export async function saveProfile(profile: ChairmanProfile): Promise<void> {
  await run<void>(
    'readwrite',
    (s) => {
      s.put(profile, PROFILE_KEY);
    },
    () => {
      memory.set(PROFILE_KEY, structuredClone(profile));
    },
  );
}

/** A backup file the player can keep outside the browser. */
export async function exportSave(slot: number): Promise<{ fileName: string; text: string } | undefined> {
  const [game, meta] = await Promise.all([get<GameState>(`game-${slot}`), get<SaveMeta>(`meta-${slot}`)]);
  if (!game || !meta) return undefined;
  // The chairman profile rides along, so a restore on a wiped device brings the achievements back.
  const profile = await loadProfile().catch(() => undefined);
  const text = JSON.stringify({ format: BACKUP_FORMAT, version: 1, meta, game, profile });
  const safe = meta.clubName.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'club';
  return { fileName: `football-chairman-${safe}-season-${meta.season}-week-${meta.week + 1}.json`, text };
}

/** Reads a backup file into the given empty slot. Returns the restored card. */
export async function importSave(text: string, slot: number): Promise<SaveMeta> {
  let data: { format?: string; meta?: SaveMeta; game?: GameState; profile?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Football Chairman backup.');
  }
  if (data.format !== BACKUP_FORMAT || !data.game || !data.meta || !data.game.clubs || !data.game.players) {
    throw new Error('That file is not a Football Chairman backup.');
  }
  const game = data.game;
  game.slot = slot;
  // A second copy of a career already on this device becomes a career of its own.
  const others = await listSaves();
  if (!game.careerId || others.some((m) => m.slot !== slot && m.careerId === game.careerId)) game.careerId = newCareerId();
  await saveGame(game, data.meta.leagueName);
  if (data.profile) await saveProfile(mergeProfiles(await loadProfile(), readProfile(data.profile)));
  return metaFor(game, data.meta.leagueName);
}
