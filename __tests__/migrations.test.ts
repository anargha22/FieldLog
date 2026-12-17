import type * as SQLite from 'expo-sqlite';
import { DATABASE_VERSION, migrateDatabase } from '../src/database/migrations';

type StoredVisit = { id: string; shopName: string; outcome: string; note: string; createdAt: string; syncStatus: string; photoUri?: string | null };
type State = { userVersion: number; hasVisitsTable: boolean; hasPhotoUriColumn: boolean; indexes: Map<string, string>; visits: StoredVisit[] };

function makeDatabase(initial: Partial<State> = {}, failMigration = false) {
  let state: State = {
    userVersion: 0,
    hasVisitsTable: false,
    hasPhotoUriColumn: false,
    indexes: new Map(),
    visits: [],
    ...initial,
  };
  const transactions: string[] = [];

  const createConnection = (working: State) => ({
    execAsync: jest.fn(async (sql: string) => {
      if (sql.includes('CREATE TABLE IF NOT EXISTS visits')) working.hasVisitsTable = true;
      if (sql.includes('ALTER TABLE visits ADD COLUMN photo_uri TEXT')) {
        working.hasPhotoUriColumn = true;
        working.visits = working.visits.map((visit) => ({ ...visit, photoUri: null }));
      }
      for (const match of sql.matchAll(/CREATE INDEX IF NOT EXISTS (\w+) ON visits\((\w+)\)/g)) {
        if (!working.indexes.has(match[1])) working.indexes.set(match[1], match[2]);
      }
      const versionMatch = sql.match(/PRAGMA user_version = (\d+)/);
      if (versionMatch) working.userVersion = Number(versionMatch[1]);
      if (failMigration && sql.includes('CREATE TABLE IF NOT EXISTS visits')) {
        throw new Error('simulated migration failure');
      }
    }),
    getFirstAsync: jest.fn(async () => ({ user_version: working.userVersion })),
  });

  const root = createConnection(state);
  const db = {
    ...root,
    withExclusiveTransactionAsync: jest.fn(async (task: (transaction: SQLite.SQLiteDatabase) => Promise<void>) => {
      transactions.push('begin');
      const working = structuredClone(state);
      try {
        await task(createConnection(working) as unknown as SQLite.SQLiteDatabase);
        state = working;
        transactions.push('commit');
      } catch (error) {
        transactions.push('rollback');
        throw error;
      }
    }),
  } as unknown as SQLite.SQLiteDatabase;

  return {
    db,
    transactions,
    get state() { return state; },
  };
}

describe('database migrations', () => {
  it('creates the initial visits schema and records the application version', async () => {
    const fake = makeDatabase();
    await migrateDatabase(fake.db);
    expect(fake.state.hasVisitsTable).toBe(true);
    expect(fake.state.hasPhotoUriColumn).toBe(true);
    expect(fake.state.indexes).toEqual(new Map([
      ['visits_created_at_idx', 'created_at'],
      ['visits_sync_status_idx', 'sync_status'],
    ]));
    expect(fake.state.userVersion).toBe(DATABASE_VERSION);
    expect(fake.transactions).toEqual(['begin', 'commit', 'begin', 'commit']);
  });

  it('upgrades an existing unversioned database without changing visits or sync statuses', async () => {
    const existingVisits: StoredVisit[] = [
      { id: 'pending-id', shopName: 'Corner Shop', outcome: 'Successful Visit', note: 'Visit note', createdAt: '2026-12-17T10:00:00.000Z', syncStatus: 'pending' },
      { id: 'failed-id', shopName: 'Greenway', outcome: 'Follow-up Required', note: '', createdAt: '2026-12-17T11:00:00.000Z', syncStatus: 'failed' },
      { id: 'synced-id', shopName: 'Market', outcome: 'Order Collected', note: 'Two cartons', createdAt: '2026-12-17T12:00:00.000Z', syncStatus: 'synced' },
    ];
    const existingIndexes = new Map([
      ['visits_created_at_idx', 'created_at'],
      ['visits_sync_status_idx', 'sync_status'],
    ]);
    const fake = makeDatabase({ hasVisitsTable: true, indexes: existingIndexes, visits: existingVisits });
    await migrateDatabase(fake.db);
    expect(fake.state.visits).toEqual(existingVisits.map((visit) => ({ ...visit, photoUri: null })));
    expect(fake.state.indexes).toEqual(existingIndexes);
    expect(fake.state.userVersion).toBe(DATABASE_VERSION);
    expect(fake.state.hasVisitsTable).toBe(true);
  });

  it('does not update the version or leave partial schema changes when a migration fails', async () => {
    const fake = makeDatabase({}, true);
    await expect(migrateDatabase(fake.db)).rejects.toThrow('simulated migration failure');
    expect(fake.state.userVersion).toBe(0);
    expect(fake.state.hasVisitsTable).toBe(false);
    expect(fake.transactions).toEqual(['begin', 'rollback']);
  });

  it('does not rerun migrations for a database already at the current version', async () => {
    const fake = makeDatabase({ userVersion: DATABASE_VERSION, hasVisitsTable: true });
    await migrateDatabase(fake.db);
    expect(fake.db.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  });
});
