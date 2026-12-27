import { randomBytes } from 'node:crypto';
import { poolFor } from './database.mjs';

// A separate schema per suite keeps concurrent tests away from application tables.
export async function testDatabase(t) {
  if (!process.env.TEST_DATABASE_URL) throw new Error('Cần TEST_DATABASE_URL cho PostgreSQL thử nghiệm');
  const url = new URL(process.env.TEST_DATABASE_URL);
  const schema = 'test_' + randomBytes(12).toString('hex');
  const admin = poolFor(url.href);
  try {
    await admin.query('CREATE SCHEMA ' + schema);
  } finally { await admin.end(); }
  url.searchParams.set('options','-c search_path=' + schema);
  const pool = poolFor(url.href);
  const close = async () => {
    try { await pool.query('DROP SCHEMA ' + schema + ' CASCADE'); }
    finally { await pool.end(); }
  };
  t?.after(close);
  return {url:url.href,pool,close};
}
