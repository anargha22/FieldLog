import { getDatabase } from './database';
import type { NewVisit, Visit, SyncStatus } from '../types/visit';

type VisitRow = {
  id: string;
  shop_name: string;
  outcome: Visit['outcome'];
  note: string;
  created_at: string;
  sync_status: SyncStatus;
  photo_uri: string | null;
};

const mapRow = (row: VisitRow): Visit => ({
  id: row.id,
  shopName: row.shop_name,
  outcome: row.outcome,
  note: row.note,
  createdAt: row.created_at,
  syncStatus: row.sync_status,
  photoUri: row.photo_uri,
});

export const visitRepository = {
  async create(input: NewVisit): Promise<Visit> {
    const visit: Visit = { ...input, photoUri: input.photoUri ?? null, id: makeId(), createdAt: new Date().toISOString(), syncStatus: 'pending' };
    const db = await getDatabase();
    await db.runAsync(
      'INSERT INTO visits (id, shop_name, outcome, note, created_at, sync_status, photo_uri) VALUES (?, ?, ?, ?, ?, ?, ?)',
      visit.id, visit.shopName, visit.outcome, visit.note, visit.createdAt, visit.syncStatus, visit.photoUri,
    );
    return visit;
  },

  async listToday(now = new Date()): Promise<Visit[]> {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
    const db = await getDatabase();
    const rows = await db.getAllAsync<VisitRow>(
      'SELECT * FROM visits WHERE created_at >= ? AND created_at < ? ORDER BY created_at DESC', start, end,
    );
    return rows.map(mapRow);
  },

  async listNeedingSync(): Promise<Visit[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<VisitRow>(
      "SELECT * FROM visits WHERE sync_status IN ('pending', 'failed') ORDER BY created_at ASC",
    );
    return rows.map(mapRow);
  },

  async setStatus(id: string, status: SyncStatus): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE visits SET sync_status = ? WHERE id = ?', status, id);
  },
};

function makeId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `visit-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
