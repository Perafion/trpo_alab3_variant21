import pg from 'pg';

export function database(connectionString = process.env.DATABASE_URL) {
  return new pg.Pool({ connectionString, options: '-c search_path=clinic -c timezone=Europe/Minsk' });
}

export async function transaction(pool, action) {
  const client = await pool.connect();
  const db = {
    async all(sql, values) {
      return (await client.query(sql, values)).rows;
    },
    async one(sql, values) {
      const rows = await this.all(sql, values);
      return rows[0];
    },
  };
  try {
    await client.query('BEGIN');
    const result = await action(db);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
