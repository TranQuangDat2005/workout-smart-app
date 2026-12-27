import { transaction } from './database.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('./postgres/', import.meta.url));
const naming = /^(\d{4})_[a-z0-9_]+\.sql$/;

export function listMigrations(folder = directory) {
  const names = readdirSync(folder);
  // A mistyped name would silently skip a migration, so fail loudly instead.
  for (const name of names) {
    if (name.endsWith('.sql') && !naming.test(name)) {
      throw new Error(`Tên migration không hợp lệ: ${name}. Dạng đúng: 0001_ten_migration.sql`);
    }
  }
  return names.filter(name => naming.test(name)).sort()
    .map(name => ({name, version: Number(name.slice(0, 4)), sql: readFileSync(join(folder, name), 'utf8')}));
}

// Serialize concurrent starts. DDL and migration history commit together.
export async function applyMigrations(pool, migrations = listMigrations()) {
  migrations.forEach(({version}, index) => {
    if (version !== index + 1) throw new Error('Migration phải được đánh số liên tiếp từ 0001');
  });
  return transaction(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(510244, 1)');
    await db.query('CREATE TABLE IF NOT EXISTS workout_migrations(version INTEGER PRIMARY KEY, name TEXT NOT NULL)');
    const {rows} = await db.query('SELECT version, name FROM workout_migrations ORDER BY version');
    if (rows.length > migrations.length) throw new Error('Database đã được migration bởi phiên bản máy chủ mới hơn');
    rows.forEach(({version,name}, i) => {
      if (version !== i+1 || name !== migrations[i].name) throw new Error('Lịch sử migration không khớp');
    });
    for (const {version,name,sql} of migrations.slice(rows.length)) {
      try {
        await db.query(sql);
        await db.query('INSERT INTO workout_migrations VALUES ($1,$2)', [version,name]);
      } catch (cause) {
        throw new Error('Migration ' + name + ' thất bại', {cause});
      }
    }
    return rows.length;
  });
}
