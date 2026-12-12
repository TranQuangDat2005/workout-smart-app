import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { customerFiles, verifyDirectory } from './commercial-release.mjs';

const version = '2.4.0';

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'workoutsmart-commercial-test-'));
  for (const name of customerFiles(version)) {
    if (name === 'SHA256SUMS.txt') continue;
    let content = `${name}\n`;
    if (name === 'RELEASE-NOTES.md') content = `# WorkoutSmartApp ${version}\nAuthenticode: \`NotSigned\`\n`;
    if (name === 'DEPENDENCY-INVENTORY.json') {
      content = `${JSON.stringify({ product: 'WorkoutSmartApp', version, dependencyCount: 1 })}\n`;
    }
    writeFileSync(join(directory, name), content);
  }
  const manifest = customerFiles(version)
    .filter((name) => name !== 'SHA256SUMS.txt')
    .map((name) => {
      const content = readFileSync(join(directory, name));
      return `${createHash('sha256').update(content).digest('hex').toUpperCase()}  ${name}`;
    })
    .join('\n');
  writeFileSync(join(directory, 'SHA256SUMS.txt'), `${manifest}\n`);
  return directory;
}

test('accepts an exact allowlisted customer directory with matching hashes', () => {
  const directory = fixture();
  try {
    assert.deepEqual(verifyDirectory(directory, version), { files: 9, dependencyCount: 1 });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rejects an extra secret-like file', () => {
  const directory = fixture();
  try {
    writeFileSync(join(directory, '.env'), 'SECRET=value');
    assert.throws(() => verifyDirectory(directory, version), /Allowlist mismatch/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rejects tampering after manifest creation', () => {
  const directory = fixture();
  try {
    writeFileSync(join(directory, 'PRIVACY.md'), 'tampered');
    assert.throws(() => verifyDirectory(directory, version), /Hash mismatch/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
