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

export interface SaveMeta {
  slot: number;
  clubName: string;
  chairmanName: string;
  season: number;
  week: number;
  leagueName: string;
  savedAt: number;
  kit: { primary: string; secondary: string };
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
  };
}

export async function saveGame(state: GameState, leagueName: string): Promise<void> {
  state.savedAt = Date.now();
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
    },
    () => {
      memory.delete(`game-${slot}`);
      memory.delete(`meta-${slot}`);
    },
  );
}

/** A backup file the player can keep outside the browser. */
export async function exportSave(slot: number): Promise<{ fileName: string; text: string } | undefined> {
  const [game, meta] = await Promise.all([get<GameState>(`game-${slot}`), get<SaveMeta>(`meta-${slot}`)]);
  if (!game || !meta) return undefined;
  const text = JSON.stringify({ format: BACKUP_FORMAT, version: 1, meta, game });
  const safe = meta.clubName.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'club';
  return { fileName: `football-chairman-${safe}-season-${meta.season}-week-${meta.week + 1}.json`, text };
}

/** Reads a backup file into the given empty slot. Returns the restored card. */
export async function importSave(text: string, slot: number): Promise<SaveMeta> {
  let data: { format?: string; meta?: SaveMeta; game?: GameState };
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
  await saveGame(game, data.meta.leagueName);
  return metaFor(game, data.meta.leagueName);
}
