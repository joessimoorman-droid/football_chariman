import { useCallback, useEffect, useRef, useState } from 'react';
import { useCloud } from '../cloud/context';
import { progress, when } from '../cloud/format';
import { downloadCareer, furtherAlong, keepCloud, keepLocal, syncAll, type SyncSummary } from '../cloud/sync';
import type { CloudMeta } from '../cloud/types';
import { deleteSave, importSave, listSaves, storageIsPersistent, type SaveMeta } from '../game/save';
import { downloadSlot } from './backup';
import { textOn } from './common';
import { GameVersion } from './GameVersion';
import { AchievementsButton } from './Achievements';
import { refreshProfile } from './profileStore';

export function Title({ onNew, onLoad, cloudBusy }: { onNew: (slot: number) => void; onLoad: (slot: number) => void; cloudBusy: Promise<unknown> }) {
  const cloud = useCloud();
  const [sync, setSync] = useState<SyncSummary | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [confirmCloudDelete, setConfirmCloudDelete] = useState<string | null>(null);
  const syncDone = useRef<Promise<unknown>>(Promise.resolve());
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

  const backend = cloud.backend;
  const runSync = useCallback(() => {
    if (!backend) {
      setSync(null);
      return Promise.resolve();
    }
    setSyncing(true);
    const run = (async () => {
      // Let an upload from the career just closed finish first.
      await cloudBusy.catch(() => undefined);
      try {
        setSync(await syncAll(backend));
      } catch (e) {
        setError(`Cloud saves: ${e instanceof Error ? e.message : String(e)} Your careers on this device are fine.`);
      }
      setSyncing(false);
      await refresh();
    })();
    syncDone.current = run;
    return run;
  }, [backend, cloudBusy]);
  useEffect(() => {
    runSync();
  }, [runSync]);

  const open = async (slot: number) => {
    await syncDone.current;
    if (sync?.slots[slot]?.state === 'conflict') setChoosing(slot);
    else onLoad(slot);
  };

  const settle = async (work: () => Promise<unknown>) => {
    setChoosing(null);
    setSyncing(true);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    await runSync();
  };
  const freeSlot = saves === null ? undefined : [1, 2, 3].find((s) => !saves.some((m) => m.slot === s));

  const restore = async (file: File) => {
    if (freeSlot === undefined) return;
    try {
      const meta = await importSave(await file.text(), freeSlot);
      setMessage(`Restored ${meta.clubName}, season ${meta.season}/${String(meta.season + 1).slice(2)}, week ${meta.week + 1}.`);
      setError(null);
      // The backup may have brought achievements with it.
      refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That backup could not be restored.');
    }
    refresh();
  };
  const sorted = [...(saves ?? [])].sort((a, b) => b.savedAt - a.savedAt);
  const choosingMeta = choosing === null ? undefined : sorted.find((m) => m.slot === choosing);
  const choosingSync = choosing === null ? undefined : sync?.slots[choosing];
  const cloudOnly = (sync?.cloudOnly ?? []).filter((c) => !sorted.some((m) => m.careerId === c.careerId));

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

      {cloud.available && (
        <div className="account-bar">
          {!cloud.ready ? (
            <span className="muted">Checking cloud saves…</span>
          ) : cloud.user ? (
            <>
              <span>
                ☁ Cloud saves on for <b>{cloud.user.name}</b>
                {syncing ? ' · syncing…' : ''}
              </span>
              <button className="btn small ghost" onClick={cloud.signOut}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <span>Sign in to keep your careers in the cloud and play them on any device.</span>
              <button className="btn small" onClick={cloud.signIn} disabled={cloud.signingIn}>
                {cloud.signingIn ? 'Signing in…' : 'Sign in with Google'}
              </button>
            </>
          )}
        </div>
      )}
      {cloud.error && <div className="notice bad">{cloud.error}</div>}

      {choosingMeta && choosingSync?.state === 'conflict' && backend && (
        <Choose
          local={choosingMeta}
          cloud={choosingSync.cloud}
          onLocal={() => settle(() => keepLocal(backend, choosingMeta.slot))}
          onCloud={() => settle(() => keepCloud(backend, choosingMeta.slot, choosingSync.cloud.careerId))}
          onCancel={() => setChoosing(null)}
        />
      )}

      {sorted.length > 0 && (
        <div className="stack">
          <h2 className="section-title">Your careers</h2>
          {sorted.map((m) => (
            <div key={m.slot} className="save-card" style={{ background: m.kit.primary, color: textOn(m.kit.primary), borderColor: m.kit.secondary }}>
              <button className="save-main" onClick={() => open(m.slot)}>
                <div className="save-club">{m.clubName}</div>
                <div className="save-sub">
                  {m.leagueName} · Season {m.season}/{String(m.season + 1).slice(2)} · Week {m.week + 1}
                </div>
                <div className="save-sub">Chairman {m.chairmanName}</div>
                {backend && <CloudTag s={sync?.slots[m.slot]} syncing={syncing} />}
              </button>
              {confirmDelete === m.slot ? (
                <div className="save-actions">
                  {backend && <span className="save-sub">Stays in the cloud</span>}
                  <button
                    className="btn small danger"
                    onClick={async () => {
                      await deleteSave(m.slot);
                      setConfirmDelete(null);
                      if (backend) runSync();
                      else refresh();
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

      {backend && cloudOnly.length > 0 && (
        <div className="stack">
          <h2 className="section-title">In the cloud, not on this device</h2>
          {cloudOnly.map((c) => (
            <div key={c.careerId} className="save-card cloud-only" style={{ background: c.kit.primary, color: textOn(c.kit.primary), borderColor: c.kit.secondary }}>
              <div className="save-main">
                <div className="save-club">{c.clubName}</div>
                <div className="save-sub">
                  {c.leagueName} · {progress(c.season, c.week)}
                </div>
                <div className="save-sub">
                  Saved {when(c.savedAt)} on {c.device}
                </div>
              </div>
              {confirmCloudDelete === c.careerId ? (
                <div className="save-actions">
                  <button className="btn small danger" onClick={() => settle(() => backend.remove(c.careerId))}>
                    Delete for good
                  </button>
                  <button className="btn small ghost" onClick={() => setConfirmCloudDelete(null)}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="save-actions">
                  <button
                    className="btn small"
                    disabled={freeSlot === undefined || syncing}
                    onClick={() => settle(() => downloadCareer(backend, c.careerId, freeSlot!))}
                  >
                    Download
                  </button>
                  <button className="icon-btn" aria-label="Delete from the cloud" onClick={() => setConfirmCloudDelete(c.careerId)} style={{ color: 'inherit' }}>
                    🗑
                  </button>
                </div>
              )}
            </div>
          ))}
          {freeSlot === undefined && <div className="notice">Delete a career on this device to make room for one from the cloud.</div>}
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
        <AchievementsButton />
      </div>
      <p className="fineprint">
        Fictional clubs and players in real countries.{' '}
        {backend ? 'Careers are saved on this device and uploaded to the cloud after each week.' : 'Saves stay on this device.'} Tap ⤓ on a career to keep a
        backup file.
      </p>
      <p className="fineprint">
        Names data from{' '}
        <a href="https://onomaverse.com/datasets" target="_blank" rel="noreferrer">
          Onomaverse
        </a>
        , licensed{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
        .
      </p>
      <GameVersion />
    </div>
  );
}

function CloudTag({ s, syncing }: { s: SyncSummary['slots'][number] | undefined; syncing: boolean }) {
  if (!s) return syncing ? <span className="cloud-tag">☁ Checking…</span> : <span className="cloud-tag">☁ Not uploaded yet</span>;
  if (s.state === 'conflict') return <span className="cloud-tag warn">⚠ Two versions: tap to choose</span>;
  if (s.state === 'error') return <span className="cloud-tag warn">☁ {s.error}</span>;
  if (s.state === 'downloaded') return <span className="cloud-tag">☁ Updated from the cloud</span>;
  return <span className="cloud-tag">☁ In the cloud</span>;
}

function Choose({ local, cloud, onLocal, onCloud, onCancel }: { local: SaveMeta; cloud: CloudMeta; onLocal: () => void; onCloud: () => void; onCancel: () => void }) {
  const better = furtherAlong(local, cloud);
  return (
    <div className="notice bad stack-tight">
      <strong>{local.clubName} was played on this device and on your {cloud.device}.</strong>
      <span>Choose which version to keep. The other one is replaced.</span>
      <span>
        <b>This device:</b> {progress(local.season, local.week)}, saved {when(local.savedAt)}
        {better === 'local' ? ' (further on)' : ''}
      </span>
      <span>
        <b>Cloud:</b> {progress(cloud.season, cloud.week)}, saved {when(cloud.savedAt)}
        {better === 'cloud' ? ' (further on)' : ''}
      </span>
      <div className="row-actions">
        <button className={`btn small ${better === 'local' ? '' : 'ghost'}`} onClick={onLocal}>
          Keep this device's
        </button>
        <button className={`btn small ${better === 'cloud' ? '' : 'ghost'}`} onClick={onCloud}>
          Use the cloud one
        </button>
        <button className="btn small ghost" onClick={onCancel}>
          Not now
        </button>
      </div>
    </div>
  );
}
