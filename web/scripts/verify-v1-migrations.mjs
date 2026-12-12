import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(webRoot, '..');
const baselinePath = join(repositoryRoot, 'specs', '029-v1-import', 'v1-migration-sha256.txt');
const migrationsRoot = join(repositoryRoot, 'backend', 'src', 'main', 'resources', 'db', 'migration');
const baselineText = await readFile(baselinePath, 'utf8');
const expected = new Map(
  baselineText.split(/\r?\n/)
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const match = line.match(/^([a-f0-9]{64})  (V\d+__[^/\\]+\.sql)$/);
      if (!match) throw new Error(`Baseline migration không hợp lệ: ${line}`);
      return [match[2], match[1]];
    }),
);
const actualFiles = (await readdir(migrationsRoot))
  .filter(name => /^V\d+__.+\.sql$/.test(name))
  .sort();

if (expected.size !== 19 || actualFiles.length !== 19) {
  throw new Error(`Cần đúng 19 Flyway migrations; baseline=${expected.size}, actual=${actualFiles.length}`);
}
for (const name of actualFiles) {
  const expectedHash = expected.get(name);
  if (!expectedHash) throw new Error(`Migration ngoài baseline: ${name}`);
  const hash = createHash('sha256').update(await readFile(join(migrationsRoot, name))).digest('hex');
  if (hash !== expectedHash) throw new Error(`Migration đã thay đổi: ${name}`);
}
for (const name of expected.keys()) {
  if (!actualFiles.includes(name)) throw new Error(`Thiếu migration baseline: ${name}`);
}

process.stdout.write('V1 migration baseline verified: 19/19 SHA-256 match.\n');
