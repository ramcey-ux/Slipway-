/* eslint-disable no-console */
import * as path from 'path';
import { promises as fs } from 'fs';
import { Migrator, FileMigrationProvider, NO_MIGRATIONS } from 'kysely';
import 'dotenv/config';
import { createDb } from './kysely';

async function main() {
  const direction = process.argv[2];
  if (direction !== 'up' && direction !== 'down') {
    console.error('Usage: migrate.ts <up|down>');
    process.exit(1);
  }

  const db = createDb();
  const migrator = new Migrator({
    db,
    provider: new FileMigrationProvider({
      fs,
      path,
      migrationFolder: path.join(__dirname, 'migrations'),
    }),
  });

  let error: unknown;
  let results;

  if (direction === 'up') {
    ({ error, results } = await migrator.migrateToLatest());
  } else {
    // Step down exactly one migration.
    const all = await migrator.getMigrations();
    const executed = all.filter((m) => m.executedAt);
    if (executed.length === 0) {
      console.log('[migrate] nothing to roll back');
      await db.destroy();
      return;
    }
    const target = executed.length >= 2 ? executed[executed.length - 2].name : NO_MIGRATIONS;
    ({ error, results } = await migrator.migrateTo(target));
  }

  results?.forEach((it) => {
    if (it.status === 'Success') {
      console.log(`[migrate] "${it.migrationName}" ${direction} succeeded`);
    } else if (it.status === 'Error') {
      console.error(`[migrate] "${it.migrationName}" ${direction} FAILED`);
    }
  });

  if (error) {
    console.error('[migrate] failed', error);
    await db.destroy();
    process.exit(1);
  }

  await db.destroy();
}

main();
