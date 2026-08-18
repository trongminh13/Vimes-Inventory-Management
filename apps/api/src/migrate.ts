import fs from 'node:fs';
import path from 'node:path';
import { pool } from './db.js';
export async function migrate() {
  const c = await pool.connect();
  try {
    await c.query('SELECT pg_advisory_lock(8467331)');
    await c.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now())'
    );
    const local = path.resolve('sql'),
      dir = fs.existsSync(local) ? local : path.resolve('apps/api/sql');
    for (const name of fs
      .readdirSync(dir)
      .filter((x) => x.endsWith('.sql'))
      .sort()) {
      const done = await c.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name]);
      if (done.rowCount) continue;
      await c.query('BEGIN');
      try {
        await c.query(fs.readFileSync(path.join(dir, name), 'utf8'));
        await c.query('INSERT INTO schema_migrations(name) VALUES($1)', [name]);
        await c.query('COMMIT');
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      }
    }
  } finally {
    await c.query('SELECT pg_advisory_unlock(8467331)');
    c.release();
  }
}
