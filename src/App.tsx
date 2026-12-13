import { useCallback, useEffect, useRef, useState } from 'react';
import { migrate, playerGroup, startSeason } from './game/engine';
import { loadGame, saveGame } from './game/save';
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
  const saving = useRef<Promise<void>>(Promise.resolve());

  const persist = useCallback(() => {
    const g = game.current;
    if (!g) return;
    saving.current = saving.current.then(() => saveGame(g, playerGroup(g).name)).catch((e) => console.error('Save failed', e));
  }, []);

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
    setTimeout(() => {
      const g = createWorld(opts);
      startSeason(g);
      game.current = g;
      persist();
      setScreen({ name: 'game' });
    }, 50);
  };

  const load = async (slot: number) => {
    setScreen({ name: 'loading', text: 'Loading your career…' });
    const g = await loadGame(slot);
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
      onExit={async () => {
        persist();
        await saving.current;
        game.current = null;
        setScreen({ name: 'title' });
      }}
    />
  );
}
