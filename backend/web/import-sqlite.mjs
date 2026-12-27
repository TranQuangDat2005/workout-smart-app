import { DatabaseSync } from 'node:sqlite';
import { poolFor, transaction } from './database.mjs';
import { applyMigrations } from './migrations.mjs';

export async function importSqlite(filename, url) {
  if (!filename) throw new Error('Cần đường dẫn tới bản sao accounts.sqlite');
  const pool = poolFor(url);
  const source = new DatabaseSync(filename, { readOnly: true });
  try {
    source.exec('BEGIN');
    if (source.prepare('PRAGMA user_version').get().user_version > 2) {
      throw new Error('Phiên bản SQLite chưa được hỗ trợ');
    }
    await applyMigrations(pool);
    return await transaction(pool, async client => {
      await client.query('LOCK TABLE account, session, assistant_usage IN ACCESS EXCLUSIVE MODE');
      if ((await client.query('SELECT 1 FROM account LIMIT 1')).rowCount) {
        throw new Error('Chỉ nhập vào database trống');
      }
      let maxId = 0;
      let count = 0;
      for (const row of source.prepare('SELECT id,email,salt,hash,version,documents FROM account').iterate()) {
        await client.query('INSERT INTO account(id,email,salt,hash,version,documents) VALUES($1,$2,$3,$4,$5,$6)',
          [row.id,row.email,row.salt,row.hash,row.version,row.documents]);
        maxId = Math.max(maxId,row.id);
        count++;
      }
      for (const row of source.prepare('SELECT token,owner,expires FROM session WHERE expires>?').iterate(Date.now())) {
        await client.query('INSERT INTO session(token,owner,expires) VALUES($1,$2,$3)',[row.token,row.owner,row.expires]);
      }
      if (source.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='assistant_usage'").get()) {
        for (const row of source.prepare('SELECT day,owner,count FROM assistant_usage').iterate()) {
          await client.query('INSERT INTO assistant_usage(day,owner,count) VALUES($1,$2,$3)',[row.day,row.owner,row.count]);
        }
      }
      await client.query('ALTER TABLE account ALTER COLUMN id RESTART WITH ' + (maxId + 1));
      return count;
    });
  } finally {
    source.close();
    await pool.end();
  }
}

if (import.meta.main) {
  try {
    const count = await importSqlite(process.argv[2],process.env.DATABASE_URL);
    console.log('Số tài khoản đã nhập:',count);
  } catch (error) {
    console.error('Nhập thất bại.', error.code ?? error.message);
    process.exitCode = 1;
  }
}
