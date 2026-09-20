import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { Database } from './types';

let poolSingleton: Pool | undefined;

export function getPool(): Pool {
  if (!poolSingleton) {
    poolSingleton = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
    });
  }
  return poolSingleton;
}

export function createDb(): Kysely<Database> {
  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool: getPool() }),
  });
}

export type Db = Kysely<Database>;
