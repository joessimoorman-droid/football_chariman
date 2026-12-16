import { useCallback, useEffect, useRef, useState } from 'react';
import { migrate, playerGroup, startSeason } from './game/engine';
import { useCloud } from './cloud/context';
import { keepCloud, uploadCareer } from './cloud/sync';
import type { CloudStatus } from './cloud/types';
import { getSyncRecord, listSaves, loadGame, requestPersistentStorage, saveGame, SLOTS } from './game/save';
import type { GameState } from './game/types';
import { createWorld, type NewGameOptions } from './game/worldgen';
import { GameShell } from './ui/GameShell';
import { Setup } from './ui/Setup';
import { Title } from './ui/Title';
import { absorb, refreshProfile } from './ui/profileStore';

const RETRY_MS = 60_000;
const weekKey = (g: GameState) => `${g.season}:${g.week}:${g.phase}`;

type Screen = { name: 'title' } | { name: 'setup'; slot: number } | { name: 'loading'; text: string } | { name: 'game' };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'title' });
  const game = useRef<GameState | null>(null);
  const [, setTick] = useState(0);
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  const [saveError, setSaveError] = useState<string | null>(null);
  const cloud = useCloud();
  const backend = useRef(cloud.backend);
  backend.current = cloud.backend;
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>({ state: 'off' });
  const cloudSync = useRef({ key: null as string | null, changes: -1, failedAt: 0, conflict: false, busy: false, again: false });

  // Uploads the open career to the cloud. Runs one upload at a time, and stops
  // when another device has changed the same career until the player chooses.
  const upload = useCallback(async (): Promise<void> => {
    const g = game.current;
    const b = backend.current;
    const sync = cloudSync.current;
    if (!g || !b || sync.conflict) return;
    if (sync.busy) {
      sync.again = true;
      return;
    }
    sync.busy = true;
    setCloudStatus({ state: 'uploading' });
    try {
      const key = weekKey(g);
      const changes = g.changes ?? 0;
      const result = await uploadCareer(b, g, playerGroup(g).name);
      if (game.current !== g) return;
      if (result.ok) {
        sync.key = key;
        sync.changes = changes;
        sync.failedAt = 0;
        setCloudStatus({ state: 'synced' });
      } else {
        sync.conflict = true;
        setCloudStatus({ state: 'conflict', cloud: result.cloud });
      }
    } catch (e) {
      sync.failedAt = Date.now();
      setCloudStatus({ state: 'offline', message: e instanceof Error ? e.message : String(e) });
    } finally {
      sync.busy = false;
    }
    if (sync.again) {
      sync.again = false;
      if (game.current === g && (g.changes ?? 0) !== sync.changes) await upload();
    }
  }, []);
  const uploadDone = useRef<Promise<void>>(Promise.resolve());

  /** Uploads after each new week, and retries a failed upload now and then. */
  const maybeUpload = useCallback(
    (force: boolean) => {
      const g = game.current;
      const sync = cloudSync.current;
      if (!g || !backend.current || sync.conflict) return;
      const changed = (g.changes ?? 0) !== sync.changes;
      if (!changed) return;
      const retryDue = sync.failedAt > 0 && Date.now() - sync.failedAt > RETRY_MS;
      if (force || weekKey(g) !== sync.key || retryDue) {
        const run = upload();
        uploadDone.current = Promise.all([uploadDone.current, run]).then(() => undefined);
      }
    },
    [upload],
  );

  // Saves after every change. A failure is shown to the player, never swallowed.
  const persist = useCallback(() => {
    const g = game.current;
    if (!g) return saving.current;
    saving.current = saving.current
      .then(() => saveGame(g, playerGroup(g).name))
      .then(() => {
        setSaveError(null);
        if (game.current === g) maybeUpload(false);
        return true;
      })
      .catch((e) => {
        console.error('Save failed', e);
        setSaveError(e instanceof Error ? e.message : String(e));
        return false;
      });
    return saving.current;
  }, [maybeUpload]);

  useEffect(() => {
    requestPersistentStorage();
    refreshProfile();
    // Save once more when the page is hidden or closed.
    const onHide = () => {
      if (document.visibilityState === 'hidden') persist().then((ok) => ok && maybeUpload(true));
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [persist, maybeUpload]);

  // Signing in or out while a career is open.
  useEffect(() => {
    if (!cloud.backend) setCloudStatus({ state: 'off' });
    else if (game.current) {
      setCloudStatus({ state: 'idle' });
      maybeUpload(true);
    }
  }, [cloud.backend, maybeUpload]);

  /** Resets the upload tracking for a career that has just been opened. */
  const openCareer = async (g: GameState, uploadNow: boolean) => {
    const record = await getSyncRecord(g.slot).catch(() => undefined);
    cloudSync.current = {
      key: uploadNow ? null : weekKey(g),
      changes: record && record.careerId === g.careerId ? record.changes : -1,
      failedAt: 0,
      conflict: false,
      busy: false,
      again: false,
    };
    setCloudStatus({ state: backend.current ? (record && record.careerId === g.careerId ? 'synced' : 'idle') : 'off' });
    game.current = g;
    // What this career earned before now (on another device, say) joins the profile without a banner.
    absorb(g, false);
  };

  const update = useCallback(() => {
    const g = game.current;
    if (g) {
      g.changes = (g.changes ?? 0) + 1;
      // Achievements are checked after every change, and new ones get a banner.
      absorb(g, true);
    }
    setTick((t) => t + 1);
    persist();
  }, [persist]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen.name]);

  const start = (opts: NewGameOptions) => {
    setScreen({ name: 'loading', text: 'Building your world…' });
    // Let the loading screen paint before the heavy generation work.
    setTimeout(async () => {
      // Never start a new career on top of an existing save.
      let slot = opts.slot;
      try {
        const taken = new Set((await listSaves()).map((m) => m.slot));
        if (taken.has(slot)) {
          const free = SLOTS.find((s) => !taken.has(s));
          if (free === undefined) {
            setScreen({ name: 'title' });
            return;
          }
          slot = free;
        }
      } catch {
        setScreen({ name: 'title' });
        return;
      }
      const g = createWorld({ ...opts, slot });
      startSeason(g);
      g.changes = 1;
      await openCareer(g, true);
      persist();
      setScreen({ name: 'game' });
    }, 50);
  };

  const load = async (slot: number) => {
    setScreen({ name: 'loading', text: 'Loading your career…' });
    const g = await loadGame(slot).catch(() => undefined);
    if (!g) {
      setScreen({ name: 'title' });
      return;
    }
    await openCareer(migrate(g), false);
    setScreen({ name: 'game' });
  };

  if (screen.name === 'title') return <Title onNew={(slot) => setScreen({ name: 'setup', slot })} onLoad={load} cloudBusy={uploadDone.current} />;
  if (screen.name === 'setup') return <Setup slot={screen.slot} onCancel={() => setScreen({ name: 'title' })} onStart={start} />;
  if (screen.name === 'loading' || !game.current)
    return (
      <div className="loading">
        <div className="spinner" />
        <p>{screen.name === 'loading' ? screen.text : ''}</p>
      </div>
    );
  return (
    <GameShell
      g={game.current}
      update={update}
      saveError={saveError}
      retrySave={persist}
      cloudStatus={cloudStatus}
      onKeepThisDevice={async () => {
        const g = game.current;
        const b = backend.current;
        if (!g || !b) return;
        setCloudStatus({ state: 'uploading' });
        try {
          await uploadCareer(b, g, playerGroup(g).name, true);
          cloudSync.current.conflict = false;
          cloudSync.current.key = weekKey(g);
          cloudSync.current.changes = g.changes ?? 0;
          setCloudStatus({ state: 'synced' });
        } catch (e) {
          setCloudStatus({ state: 'offline', message: e instanceof Error ? e.message : String(e) });
          cloudSync.current.conflict = false;
        }
      }}
      onUseCloud={async () => {
        const g = game.current;
        const b = backend.current;
        if (!g || !b || !g.careerId) return;
        setScreen({ name: 'loading', text: 'Loading the cloud version…' });
        try {
          await saving.current;
          const cloudGame = await keepCloud(b, g.slot, g.careerId);
          await openCareer(migrate(cloudGame), false);
          cloudSync.current.changes = cloudGame.changes ?? 0;
          setCloudStatus({ state: 'synced' });
        } catch (e) {
          setCloudStatus({ state: 'offline', message: e instanceof Error ? e.message : String(e) });
        }
        setScreen({ name: 'game' });
      }}
      onExit={async () => {
        const ok = await persist();
        if (!ok) return;
        maybeUpload(true);
        game.current = null;
        setScreen({ name: 'title' });
      }}
    />
  );
}
