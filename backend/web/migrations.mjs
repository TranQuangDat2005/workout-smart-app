import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('./migrations/', import.meta.url));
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

// Each pending migration runs in its own transaction together with the version
// stamp, so a failed one leaves no partial change and the next start retries it.
export function applyMigrations(db, migrations) {
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) throw new Error('Migration phải được đánh số liên tiếp từ 0001');
  });
  const applied = db.prepare('PRAGMA user_version').get().user_version;
  if (applied > migrations.length) throw new Error('Database đã được migration bởi phiên bản máy chủ mới hơn');
  for (const {name, sql, version} of migrations.slice(applied)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw new Error(`Migration ${name} thất bại`, {cause: error});
    }
  }
  return applied;
}
