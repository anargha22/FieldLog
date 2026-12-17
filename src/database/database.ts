import * as SQLite from 'expo-sqlite';
import { migrateDatabase } from './migrations';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('field-visits.db')
      .then(async (db) => {
        await db.execAsync('PRAGMA journal_mode = WAL;');
        await migrateDatabase(db);
        return db;
      })
      .catch((error: unknown) => {
        // Permit a later repository call to retry initialization after a
        // transient open or migration error.
        databasePromise = undefined;
        throw error;
      });
  }
  return databasePromise;
}
