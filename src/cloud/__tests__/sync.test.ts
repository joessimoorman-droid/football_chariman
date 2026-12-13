import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startSeason } from '../../game/engine';
import { deleteSave, getSyncRecord, listSaves, loadGame, saveGame, SLOTS } from '../../game/save';
import type { GameState } from '../../game/types';
import { createWorld, PRESETS } from '../../game/worldgen';
import { gunzip, gzip, join, split } from '../codec';
import { decide, downloadCareer, furtherAlong, keepCloud, keepLocal, syncAll, uploadCareer } from '../sync';
import type { CloudBackend, CloudMeta } from '../types';

/** An in-memory stand-in for Firestore with the same compare-and-set upload. */
function fakeCloud() {
  const careers = new Map<string, { meta: CloudMeta; parts: Uint8Array[] }>();
  const backend: CloudBackend = {
    onUser: () => () => undefined,
    signIn: async () => undefined,
    signOut: async () => undefined,
    list: async () => [...careers.values()].map((c) => structuredClone(c.meta)),
    download: async (id) => {
      const c = careers.get(id);
      if (!c) throw new Error('missing');
      return structuredClone(c);
    },
    upload: async (meta, parts, expected) => {
      const current = careers.get(meta.careerId)?.meta;
      if (expected !== 'force' && current && current.rev !== expected) return { ok: false, cloud: structuredClone(current) };
      const rev = (current?.rev ?? 0) + 1;
      careers.set(meta.careerId, { meta: { ...meta, rev, parts: parts.length, uploadedAt: Date.now() }, parts });
      return { ok: true, rev };
    },
    remove: async (id) => {
      careers.delete(id);
    },
  };
  return { backend, careers };
}

let base: GameState;
beforeAll(() => {
  base = createWorld({
    seed: 7, slot: 1, nation: 'ENG', clubName: 'Cloud FC', town: 'Sky',
    kit: { primary: '#123456', secondary: '#ffffff' }, badge: { shape: 'shield', icon: '★' },
    chairmanName: 'Sam', difficulty: 'Normal', sliders: PRESETS.Balanced,
  });
  startSeason(base);
});

beforeEach(async () => {
  for (const s of SLOTS) await deleteSave(s);
});

function fresh(slot = 1): GameState {
  const g = structuredClone(base);
  g.slot = slot;
  delete g.careerId;
  g.changes = 1;
  return g;
}

/** Plays on the game the way the app does: one more change, then a local save. */
async function play(g: GameState, weeks = 1) {
  g.week += weeks;
  g.changes = (g.changes ?? 0) + 1;
  await saveGame(g, 'League');
}

/** What another device does: changes a copy of the career and uploads it after the last revision it saw. */
async function playElsewhere(backend: CloudBackend, careers: ReturnType<typeof fakeCloud>['careers'], careerId: string, weeks: number) {
  const { parts, meta } = careers.get(careerId)!;
  const other = JSON.parse(await gunzip(join(parts))) as GameState;
  other.week += weeks;
  other.changes = (other.changes ?? 0) + 5;
  other.savedAt = Date.now() + 1000;
  const result = await backend.upload(
    { careerId, savedAt: other.savedAt, changes: other.changes, clubName: 'Cloud FC', chairmanName: 'Sam', season: other.season, week: other.week, leagueName: 'League', kit: meta.kit, device: 'iPhone' },
    split(await gzip(JSON.stringify(other))),
    meta.rev,
  );
  expect(result.ok).toBe(true);
}

describe('decide', () => {
  const local = { careerId: 'a', changes: 5, savedAt: 100 };
  const cloud = { careerId: 'a', rev: 3, changes: 5, savedAt: 100 } as CloudMeta;
  it('uploads when the cloud has no copy', () => expect(decide(local, undefined, undefined)).toBe('upload'));
  it('does nothing when neither side changed', () => expect(decide(local, { careerId: 'a', rev: 3, changes: 5 }, cloud)).toBe('inSync'));
  it('uploads when only this device changed', () => expect(decide({ ...local, changes: 9 }, { careerId: 'a', rev: 3, changes: 5 }, cloud)).toBe('upload'));
  it('downloads when only the cloud changed', () => expect(decide(local, { careerId: 'a', rev: 2, changes: 5 }, cloud)).toBe('download'));
  it('asks when both changed', () => expect(decide({ ...local, changes: 9 }, { careerId: 'a', rev: 2, changes: 5 }, cloud)).toBe('conflict'));
  it('asks about a never-synced copy that differs', () => expect(decide({ ...local, changes: 4 }, undefined, cloud)).toBe('conflict'));
  it('accepts a never-synced copy that is identical', () => expect(decide(local, undefined, cloud)).toBe('inSync'));
  it('recommends the version further on', () => {
    expect(furtherAlong({ season: 2027, week: 1, savedAt: 1 }, { season: 2026, week: 30, savedAt: 9 })).toBe('local');
    expect(furtherAlong({ season: 2026, week: 3, savedAt: 9 }, { season: 2026, week: 4, savedAt: 1 })).toBe('cloud');
  });
});

describe('codec', () => {
  it('splits, joins and unzips a save', async () => {
    const text = JSON.stringify(base);
    const zipped = await gzip(text);
    expect(zipped.length).toBeLessThan(text.length / 3);
    const parts = split(zipped, 50_000);
    expect(parts.length).toBeGreaterThan(1);
    expect(await gunzip(join(parts))).toBe(text);
  });
});

describe('cloud sync', () => {
  it('uploads a new career, then sees it as in sync', async () => {
    const { backend, careers } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    const first = await syncAll(backend);
    expect(first.slots[1].state).toBe('uploaded');
    expect(careers.get(g.careerId!)!.meta.rev).toBe(1);
    const second = await syncAll(backend);
    expect(second.slots[1].state).toBe('synced');
    expect(careers.get(g.careerId!)!.meta.rev).toBe(1);
  });

  it('gives an old save without an id one, keeping its save time', async () => {
    const { backend } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    const savedAt = g.savedAt;
    // Pretend this save predates cloud saves.
    const old = (await loadGame(1))!;
    delete old.careerId;
    delete old.changes;
    await saveGame(old, 'League', { keepSavedAt: true });
    const s = await syncAll(backend);
    expect(s.slots[1].state).toBe('uploaded');
    const meta = (await listSaves())[0];
    expect(meta.careerId).toBeTruthy();
    expect(meta.savedAt).toBe(savedAt);
  });

  it('uploads progress made on this device after each week', async () => {
    const { backend, careers } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    expect((await uploadCareer(backend, g, 'League')).ok).toBe(true);
    await play(g);
    const r = await uploadCareer(backend, g, 'League');
    expect(r).toEqual({ ok: true, rev: 2 });
    expect(careers.get(g.careerId!)!.meta.week).toBe(g.week);
    expect(await getSyncRecord(1)).toEqual({ careerId: g.careerId, rev: 2, changes: g.changes });
  });

  it('takes the newer cloud copy when this device has not changed', async () => {
    const { backend, careers } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    await syncAll(backend);
    await playElsewhere(backend, careers, g.careerId!, 3);
    const s = await syncAll(backend);
    expect(s.slots[1].state).toBe('downloaded');
    const local = (await loadGame(1))!;
    expect(local.week).toBe(g.week + 3);
    expect(local.slot).toBe(1);
    expect((await syncAll(backend)).slots[1].state).toBe('synced');
  });

  it('asks when both devices played, and never uploads over the other copy', async () => {
    const { backend, careers } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    await syncAll(backend);
    await playElsewhere(backend, careers, g.careerId!, 3);
    await play(g, 1);
    // A weekly upload from the open game is refused.
    const r = await uploadCareer(backend, g, 'League');
    expect(r.ok).toBe(false);
    expect(careers.get(g.careerId!)!.meta.week).toBe(base.week + 3);
    const s = await syncAll(backend);
    expect(s.slots[1].state).toBe('conflict');
  });

  it('keeps this device when chosen', async () => {
    const { backend, careers } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    await syncAll(backend);
    await playElsewhere(backend, careers, g.careerId!, 3);
    await play(g, 1);
    await keepLocal(backend, 1);
    expect(careers.get(g.careerId!)!.meta.week).toBe(base.week + 1);
    expect((await syncAll(backend)).slots[1].state).toBe('synced');
  });

  it('keeps the cloud copy when chosen', async () => {
    const { backend, careers } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    await syncAll(backend);
    await playElsewhere(backend, careers, g.careerId!, 3);
    await play(g, 1);
    const got = await keepCloud(backend, 1, g.careerId!);
    expect(got.week).toBe(base.week + 3);
    expect((await loadGame(1))!.week).toBe(base.week + 3);
    expect((await syncAll(backend)).slots[1].state).toBe('synced');
  });

  it('lists careers that are only in the cloud and downloads one into a free slot', async () => {
    const { backend } = fakeCloud();
    const g = fresh();
    await saveGame(g, 'League');
    await syncAll(backend);
    await deleteSave(1);
    const s = await syncAll(backend);
    expect(s.cloudOnly.map((c) => c.careerId)).toEqual([g.careerId]);
    await downloadCareer(backend, g.careerId!, 2);
    const metas = await listSaves();
    expect(metas.map((m) => m.slot)).toEqual([2]);
    expect(metas[0].careerId).toBe(g.careerId);
    const again = await syncAll(backend);
    expect(again.slots[2].state).toBe('synced');
    expect(again.cloudOnly).toEqual([]);
  });
});
