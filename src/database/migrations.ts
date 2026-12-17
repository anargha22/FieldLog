import type * as SQLite from 'expo-sqlite';

export const DATABASE_VERSION = 2;

type DatabaseMigration = {
  version: number;
  migrate: (db: SQLite.SQLiteDatabase) => Promise<void>;
};

/**
 * Version 1 adopts the schema already used by the app. IF NOT EXISTS is
 * deliberate: databases created before user_version was introduced may
 * already contain visits and must retain every row and sync status.
 */
const migrations: readonly DatabaseMigration[] = [
  {
    version: 1,
    async migrate(db) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS visits (
          id TEXT PRIMARY KEY NOT NULL,
          shop_name TEXT NOT NULL,
          outcome TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          sync_status TEXT NOT NULL CHECK (sync_status IN ('pending', 'synced', 'failed'))
        );
        CREATE INDEX IF NOT EXISTS visits_created_at_idx ON visits(created_at);
        CREATE INDEX IF NOT EXISTS visits_sync_status_idx ON visits(sync_status);
      `);
    },
  },
  {
    version: 2,
    async migrate(db) {
      await db.execAsync('ALTER TABLE visits ADD COLUMN photo_uri TEXT;');
    },
  },
];

export async function migrateDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;

  if (version > DATABASE_VERSION) {
    throw new Error(`Database version ${version} is newer than supported version ${DATABASE_VERSION}.`);
  }

  while (version < DATABASE_VERSION) {
    const nextVersion = version + 1;
    const migration = migrations.find((item) => item.version === nextVersion);
    if (!migration) {
      throw new Error(`Missing database migration for version ${nextVersion}.`);
    }

    await db.withExclusiveTransactionAsync(async (transaction) => {
      await migration.migrate(transaction);
      await transaction.execAsync(`PRAGMA user_version = ${nextVersion}`);
    });
    version = nextVersion;
  }
}
