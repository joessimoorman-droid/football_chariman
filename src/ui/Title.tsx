import { useEffect, useState } from 'react';
import { deleteSave, listSaves, storageIsPersistent, type SaveMeta } from '../game/save';
import { textOn } from './common';

export function Title({ onNew, onLoad }: { onNew: (slot: number) => void; onLoad: (slot: number) => void }) {
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [persistent, setPersistent] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const refresh = () => listSaves().then(setSaves);
  useEffect(() => {
    refresh();
    storageIsPersistent().then(setPersistent);
  }, []);

  const freeSlot = [1, 2, 3].find((s) => !saves?.some((m) => m.slot === s));
  const sorted = [...(saves ?? [])].sort((a, b) => b.savedAt - a.savedAt);

  return (
    <div className="title-screen">
      <div className="title-hero">
        <div className="title-logo">FC</div>
        <h1>Football Chairman</h1>
        <p>Take a fifth-tier nobody club all the way to the Continental Champions Cup.</p>
      </div>

      {!persistent && <div className="notice bad">This browser is not letting the game save to the device, so progress will be lost when you close the page.</div>}

      {sorted.length > 0 && (
        <div className="stack">
          <h2 className="section-title">Your careers</h2>
          {sorted.map((m) => (
            <div key={m.slot} className="save-card" style={{ background: m.kit.primary, color: textOn(m.kit.primary), borderColor: m.kit.secondary }}>
              <button className="save-main" onClick={() => onLoad(m.slot)}>
                <div className="save-club">{m.clubName}</div>
                <div className="save-sub">
                  {m.leagueName} · Season {m.season}/{String(m.season + 1).slice(2)} · Week {m.week + 1}
                </div>
                <div className="save-sub">Chairman {m.chairmanName}</div>
              </button>
              {confirmDelete === m.slot ? (
                <div className="save-actions">
                  <button
                    className="btn small danger"
                    onClick={async () => {
                      await deleteSave(m.slot);
                      setConfirmDelete(null);
                      refresh();
                    }}
                  >
                    Delete
                  </button>
                  <button className="btn small ghost" onClick={() => setConfirmDelete(null)}>
                    Keep
                  </button>
                </div>
              ) : (
                <button className="icon-btn" aria-label="Delete save" onClick={() => setConfirmDelete(m.slot)} style={{ color: 'inherit' }}>
                  🗑
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="stack">
        {freeSlot !== undefined ? (
          <button className="btn primary big" onClick={() => onNew(freeSlot)}>
            New career
          </button>
        ) : (
          <div className="notice">All 3 save slots are in use. Delete one to start a new career.</div>
        )}
      </div>
      <p className="fineprint">Fictional clubs and players in real countries. Saves stay on this device.</p>
    </div>
  );
}
