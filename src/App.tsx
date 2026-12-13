import { useCallback, useEffect, useRef, useState } from 'react';
import { migrate, playerGroup, startSeason } from './game/engine';
import { listSaves, loadGame, requestPersistentStorage, saveGame, SLOTS } from './game/save';
import type { GameState } from './game/types';
import { createWorld, type NewGameOptions } from './game/worldgen';
import { GameShell } from './ui/GameShell';
import { Setup } from './ui/Setup';
import { Title } from './ui/Title';

type Screen = { name: 'title' } | { name: 'setup'; slot: number } | { name: 'loading'; text: string } | { name: 'game' };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'title' });
  const game = useRef<GameState | null>(null);
  const [, setTick] = useState(0);
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  const [saveError, setSaveError] = useState<string | null>(null);

  // Saves after every change. A failure is shown to the player, never swallowed.
  const persist = useCallback(() => {
    const g = game.current;
    if (!g) return saving.current;
    saving.current = saving.current
      .then(() => saveGame(g, playerGroup(g).name))
      .then(() => {
        setSaveError(null);
        return true;
      })
      .catch((e) => {
        console.error('Save failed', e);
        setSaveError(e instanceof Error ? e.message : String(e));
        return false;
      });
    return saving.current;
  }, []);

  useEffect(() => {
    requestPersistentStorage();
    // Save once more when the page is hidden or closed.
    const onHide = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [persist]);

  const update = useCallback(() => {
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
      game.current = g;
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
    game.current = migrate(g);
    setScreen({ name: 'game' });
  };

  if (screen.name === 'title') return <Title onNew={(slot) => setScreen({ name: 'setup', slot })} onLoad={load} />;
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
      onExit={async () => {
        const ok = await persist();
        if (!ok) return;
        game.current = null;
        setScreen({ name: 'title' });
      }}
    />
  );
}
