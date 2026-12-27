import pg from 'pg';

export function poolFor(connectionString) {
  if (!/^postgres(ql)?:\/\//.test(connectionString ?? '')) {
    throw new Error('Cần cấu hình DATABASE_URL cho PostgreSQL. Xem docs/web-multi-user.md.');
  }
  const pool = new pg.Pool({connectionString, max: 8, connectionTimeoutMillis: 10000});
  pool.on('error', error => console.error('PostgreSQL idle connection error', error.code));
  return pool;
}

export async function transaction(pool, run) {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); }
    catch { broken = true; }
    throw error;
  } finally {
    client.release(broken);
  }
}
