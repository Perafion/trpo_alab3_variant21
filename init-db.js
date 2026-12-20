import { readFile } from 'node:fs/promises';
import { database } from './clinic/database.js';

if (!process.env.DATABASE_URL) throw new Error('Укажите DATABASE_URL');
const pool = database();
const client = await pool.connect();
try {
  await client.query('BEGIN');
  // Одновременно схему создаёт только один экземпляр сервера.
  await client.query("SELECT pg_advisory_xact_lock(hashtext('vet_clinic_init'))");
  const result = await client.query("SELECT to_regnamespace('clinic') AS schema");
  if (!result.rows[0].schema) {
    for (const file of ['02_schema', '03_seed']) {
      const sql = await readFile(new URL(`./sql/${file}.sql`, import.meta.url), 'utf8');
      await client.query(sql);
    }
    console.log('Схема и учебные данные созданы');
  }
  await client.query('SELECT id FROM clinic.accounts LIMIT 1');
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
