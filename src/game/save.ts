import type { GameState } from './types';

// Saves live on the device in IndexedDB, with a few slots. If IndexedDB is not
// available (some private browsing modes), saves fall back to memory for the
// session and the UI warns the player.

const DB_NAME = 'football-chairman';
const STORE = 'saves';
export const SLOTS = [1, 2, 3];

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

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function put(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory.set(key, structuredClone(value));
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function get<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return memory.get(key) as T | undefined;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function del(key: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory.delete(key);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function storageIsPersistent(): Promise<boolean> {
  return (await openDb()) !== null;
}

export async function saveGame(state: GameState, leagueName: string): Promise<void> {
  state.savedAt = Date.now();
  const club = state.clubs[state.playerClubId];
  const meta: SaveMeta = {
    slot: state.slot,
    clubName: club.name,
    chairmanName: state.chairmanName,
    season: state.season,
    week: state.week,
    leagueName,
    savedAt: state.savedAt,
    kit: club.kit,
  };
  await put(`game-${state.slot}`, state);
  await put(`meta-${state.slot}`, meta);
  await put('last-slot', state.slot);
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
  await del(`game-${slot}`);
  await del(`meta-${slot}`);
}
