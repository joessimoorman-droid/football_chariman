import { getSyncRecord, listSaves, loadGame, saveGame, setSyncRecord, storeCloudCopy, type SaveMeta, type SyncRecord } from '../game/save';
import type { GameState } from '../game/types';
import { deviceName, gunzip, gzip, join, split } from './codec';
import type { CloudBackend, CloudMeta, UploadResult } from './types';

export type SyncAction = 'inSync' | 'upload' | 'download' | 'conflict';

/**
 * Works out what to do with one career, given this device's copy, what this
 * device last agreed with the cloud, and the cloud copy.
 *
 * Only one side changed: that side is newer, so it wins without asking.
 * Both changed since they last agreed: it is unclear which to keep, so ask.
 */
export function decide(local: { changes: number; savedAt: number; careerId: string }, record: SyncRecord | undefined, cloud: CloudMeta | undefined): SyncAction {
  if (!cloud) return 'upload';
  if (!record || record.careerId !== local.careerId) {
    // Never synced from this device, for example a restored backup file.
    return cloud.changes === local.changes && cloud.savedAt === local.savedAt ? 'inSync' : 'conflict';
  }
  const localChanged = local.changes !== record.changes;
  const cloudChanged = cloud.rev !== record.rev;
  if (!cloudChanged) return localChanged ? 'upload' : 'inSync';
  if (!localChanged) return 'download';
  return 'conflict';
}

/** Which version looks further on, to recommend in a conflict. */
export function furtherAlong(local: { season: number; week: number; savedAt: number }, cloud: { season: number; week: number; savedAt: number }): 'local' | 'cloud' {
  if (local.season !== cloud.season) return local.season > cloud.season ? 'local' : 'cloud';
  if (local.week !== cloud.week) return local.week > cloud.week ? 'local' : 'cloud';
  return local.savedAt >= cloud.savedAt ? 'local' : 'cloud';
}

/** Uploads the career as it is right now. The game is copied before anything async happens. */
export async function uploadCareer(backend: CloudBackend, game: GameState, leagueName: string, force = false): Promise<UploadResult> {
  game.careerId ??= (await ensureSaved(game, leagueName)).careerId;
  const careerId = game.careerId!;
  const slot = game.slot;
  const changes = game.changes ?? 0;
  const club = game.clubs[game.playerClubId];
  const meta = {
    careerId,
    savedAt: game.savedAt,
    changes,
    clubName: club.name,
    chairmanName: game.chairmanName,
    season: game.season,
    week: game.week,
    leagueName,
    kit: club.kit,
    device: deviceName(),
  };
  const text = JSON.stringify(game);
  const record = await getSyncRecord(slot);
  const expected = force ? 'force' : record?.careerId === careerId ? record.rev : 0;
  const parts = split(await gzip(text));
  const result = await backend.upload(meta, parts, expected);
  if (result.ok) {
    // Only record the upload if this slot still holds the same career.
    const now = await listSaves();
    if (now.some((m) => m.slot === slot && m.careerId === careerId)) await setSyncRecord(slot, { careerId, rev: result.rev, changes });
  }
  return result;
}

async function ensureSaved(game: GameState, leagueName: string): Promise<GameState> {
  await saveGame(game, leagueName, { keepSavedAt: true });
  return game;
}

/** Downloads a career from the cloud into a slot on this device, replacing what is there. */
export async function downloadCareer(backend: CloudBackend, careerId: string, slot: number): Promise<GameState> {
  const { meta, parts } = await backend.download(careerId);
  const game = JSON.parse(await gunzip(join(parts))) as GameState;
  if (!game || !game.clubs || !game.players || game.careerId !== careerId) throw new Error('The cloud copy of that career could not be read.');
  await storeCloudCopy(game, slot, meta.leagueName, meta.rev);
  return game;
}

export type SlotSync =
  | { state: 'synced' | 'uploaded' | 'downloaded'; cloud?: CloudMeta }
  | { state: 'conflict'; cloud: CloudMeta }
  | { state: 'error'; error: string };

export interface SyncSummary {
  /** By local slot. */
  slots: Record<number, SlotSync>;
  /** Careers in the cloud that are not on this device. */
  cloudOnly: CloudMeta[];
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Old saves have no career id yet. Give them one without changing their save time. */
async function careerIdFor(meta: SaveMeta): Promise<{ careerId: string; changes: number }> {
  if (meta.careerId && meta.changes !== undefined) return { careerId: meta.careerId, changes: meta.changes };
  const game = await loadGame(meta.slot);
  if (!game) throw new Error('That save could not be read.');
  await saveGame(game, meta.leagueName, { keepSavedAt: true });
  return { careerId: game.careerId!, changes: game.changes ?? 0 };
}

/** Brings every career on this device and in the cloud up to date, asking only about real conflicts. */
export async function syncAll(backend: CloudBackend): Promise<SyncSummary> {
  const cloud = await backend.list();
  const byId = new Map(cloud.map((c) => [c.careerId, c]));
  const slots: Record<number, SlotSync> = {};
  const seen = new Set<string>();
  for (const meta of await listSaves()) {
    try {
      const { careerId, changes } = await careerIdFor(meta);
      seen.add(careerId);
      const c = byId.get(careerId);
      const record = await getSyncRecord(meta.slot);
      const action = decide({ careerId, changes, savedAt: meta.savedAt }, record, c);
      if (action === 'inSync') {
        if (!record || record.rev !== c!.rev || record.careerId !== careerId) await setSyncRecord(meta.slot, { careerId, rev: c!.rev, changes });
        slots[meta.slot] = { state: 'synced', cloud: c };
      } else if (action === 'upload') {
        const game = await loadGame(meta.slot);
        if (!game) throw new Error('That save could not be read.');
        const result = await uploadCareer(backend, game, meta.leagueName);
        slots[meta.slot] = result.ok ? { state: 'uploaded' } : { state: 'conflict', cloud: result.cloud };
      } else if (action === 'download') {
        await downloadCareer(backend, careerId, meta.slot);
        slots[meta.slot] = { state: 'downloaded', cloud: c };
      } else {
        slots[meta.slot] = { state: 'conflict', cloud: c! };
      }
    } catch (e) {
      slots[meta.slot] = { state: 'error', error: message(e) };
    }
  }
  return { slots, cloudOnly: cloud.filter((c) => !seen.has(c.careerId)).sort((a, b) => b.uploadedAt - a.uploadedAt) };
}

/** Settles a conflict by keeping this device's version and replacing the cloud copy. */
export async function keepLocal(backend: CloudBackend, slot: number): Promise<void> {
  const game = await loadGame(slot);
  const meta = (await listSaves()).find((m) => m.slot === slot);
  if (!game || !meta) throw new Error('That save could not be read.');
  await uploadCareer(backend, game, meta.leagueName, true);
}

/** Settles a conflict by replacing this device's version with the cloud copy. */
export async function keepCloud(backend: CloudBackend, slot: number, careerId: string): Promise<GameState> {
  return downloadCareer(backend, careerId, slot);
}
