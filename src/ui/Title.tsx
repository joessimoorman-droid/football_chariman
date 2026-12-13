import { useEffect, useRef, useState } from 'react';
import { deleteSave, importSave, listSaves, storageIsPersistent, type SaveMeta } from '../game/save';
import { downloadSlot } from './backup';
import { textOn } from './common';

export function Title({ onNew, onLoad }: { onNew: (slot: number) => void; onLoad: (slot: number) => void }) {
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [persistent, setPersistent] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // If the saves cannot be read, say so and offer nothing that could overwrite them.
  const refresh = () =>
    listSaves()
      .then((s) => {
        setSaves(s);
        setError(null);
      })
      .catch(() => setError('The saves on this device could not be read just now. Close the page fully and open it again. Nothing has been deleted.'));
  useEffect(() => {
    refresh();
    storageIsPersistent().then(setPersistent);
  }, []);

  const freeSlot = saves === null ? undefined : [1, 2, 3].find((s) => !saves.some((m) => m.slot === s));

  const restore = async (file: File) => {
    if (freeSlot === undefined) return;
    try {
      const meta = await importSave(await file.text(), freeSlot);
      setMessage(`Restored ${meta.clubName}, season ${meta.season}/${String(meta.season + 1).slice(2)}, week ${meta.week + 1}.`);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That backup could not be restored.');
    }
    refresh();
  };
  const sorted = [...(saves ?? [])].sort((a, b) => b.savedAt - a.savedAt);

  return (
    <div className="title-screen">
      <div className="title-hero">
        <div className="title-logo">FC</div>
        <h1>Football Chairman</h1>
        <p>Take a fifth-tier nobody club all the way to the Continental Champions Cup.</p>
      </div>

      {!persistent && (
        <div className="notice bad">This browser is not letting the game save to the device, so progress will be lost when you close the page.</div>
      )}

      {error && (
        <div className="notice bad">
          {error}{' '}
          <button className="btn small" onClick={refresh}>
            Try again
          </button>
        </div>
      )}
      {message && <div className="notice">{message}</div>}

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
                <div className="save-actions">
                  <button
                    className="icon-btn"
                    aria-label="Download backup"
                    title="Download backup"
                    style={{ color: 'inherit' }}
                    onClick={async () => {
                      if (!(await downloadSlot(m.slot).catch(() => false))) setError('That save could not be read for a backup.');
                    }}
                  >
                    ⤓
                  </button>
                  <button className="icon-btn" aria-label="Delete save" onClick={() => setConfirmDelete(m.slot)} style={{ color: 'inherit' }}>
                    🗑
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="stack">
        {saves === null ? null : freeSlot !== undefined ? (
          <>
            <button className="btn primary big" onClick={() => onNew(freeSlot)}>
              New career
            </button>
            <button className="btn ghost" onClick={() => fileInput.current?.click()}>
              Restore a backup file
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) restore(f);
              }}
            />
          </>
        ) : (
          <div className="notice">All 3 save slots are in use. Delete one to start a new career or restore a backup.</div>
        )}
      </div>
      <p className="fineprint">Fictional clubs and players in real countries. Saves stay on this device. Tap ⤓ on a career to keep a backup file.</p>
    </div>
  );
}
