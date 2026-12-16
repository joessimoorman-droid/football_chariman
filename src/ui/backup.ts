import { playerGroup } from '../game/engine';
import { BACKUP_FORMAT, exportSave } from '../game/save';
import type { GameState } from '../game/types';
import { currentProfile } from './profileStore';

function deliver(fileName: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads the career that is open right now, even if the browser storage is failing. */
export function downloadBackup(g: GameState): void {
  const club = g.clubs[g.playerClubId];
  const meta = {
    slot: g.slot,
    clubName: club.name,
    chairmanName: g.chairmanName,
    season: g.season,
    week: g.week,
    leagueName: playerGroup(g).name,
    savedAt: Date.now(),
    kit: club.kit,
  };
  const safe = club.name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'club';
  deliver(`football-chairman-${safe}-season-${g.season}-week-${g.week + 1}.json`, JSON.stringify({ format: BACKUP_FORMAT, version: 1, meta, game: g, profile: currentProfile() }));
}

/** Downloads a stored save slot as a backup file. */
export async function downloadSlot(slot: number): Promise<boolean> {
  const file = await exportSave(slot);
  if (!file) return false;
  deliver(file.fileName, file.text);
  return true;
}
