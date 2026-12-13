import type { SaveMeta } from '../game/save';

/** The card for a career stored in the cloud. The game itself is stored in parts beside it. */
export interface CloudMeta {
  careerId: string;
  /** Goes up by one on every upload. */
  rev: number;
  /** When the career was last saved on the device that uploaded it. */
  savedAt: number;
  changes: number;
  clubName: string;
  chairmanName: string;
  season: number;
  week: number;
  leagueName: string;
  kit: SaveMeta['kit'];
  /** A rough name for the device that uploaded it, such as "iPhone". */
  device: string;
  uploadedAt: number;
  parts: number;
}

export interface CloudUser {
  uid: string;
  name: string;
}

export type UploadResult = { ok: true; rev: number } | { ok: false; cloud: CloudMeta };

export interface CloudBackend {
  /** Calls back with the signed-in player, or null, now and on every change. */
  onUser(cb: (user: CloudUser | null) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  list(): Promise<CloudMeta[]>;
  download(careerId: string): Promise<{ meta: CloudMeta; parts: Uint8Array[] }>;
  /**
   * Uploads a career if the cloud copy is still at expectedRev (0 means no cloud
   * copy yet). 'force' replaces whatever is there. On a mismatch nothing is
   * written and the cloud card comes back.
   */
  upload(meta: Omit<CloudMeta, 'rev' | 'parts' | 'uploadedAt'>, parts: Uint8Array[], expectedRev: number | 'force'): Promise<UploadResult>;
  remove(careerId: string): Promise<void>;
}

/** How the open career stands with the cloud. */
export type CloudStatus =
  | { state: 'off' | 'idle' | 'uploading' | 'synced' }
  | { state: 'offline'; message: string }
  | { state: 'conflict'; cloud: CloudMeta };
