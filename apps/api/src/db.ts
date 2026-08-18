import pg, { type PoolClient, type QueryResultRow } from 'pg';
const driver = process.env.PG_NATIVE === 'true' ? pg.native : pg;
if (!driver) throw new Error('PG_NATIVE=true nhưng pg-native/libpq chưa được cài đặt');
const { Pool } = driver;
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://vimes:vimes@localhost:5432/vimes',
});
export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await fn(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export async function rows<T extends QueryResultRow>(sql: string, values: unknown[] = []) {
  return (await pool.query<T>(sql, values)).rows;
}
