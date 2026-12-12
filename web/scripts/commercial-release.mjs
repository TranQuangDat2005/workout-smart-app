import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CUSTOMER_FILES = [
  'DEPENDENCY-INVENTORY.json',
  'EULA.txt',
  'INSTALL-BACKUP-SUPPORT.md',
  'PRIVACY.md',
  'RELEASE-NOTES.md',
  'SAFETY-DISCLAIMER.md',
  'SHA256SUMS.txt',
  'THIRD-PARTY-NOTICES.md',
];

export function customerFiles(version) {
  return [...CUSTOMER_FILES, `WorkoutSmartApp_${version}_x64-setup.exe`].sort();
}

export function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex').toUpperCase();
}

function normalizeLicense(value) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (value && typeof value.type === 'string') return value.type.trim();
  if (Array.isArray(value)) {
    const licenses = value.map(normalizeLicense).filter(Boolean);
    if (licenses.length > 0) return [...new Set(licenses)].join(' OR ');
  }
  return null;
}

function directLicenseFiles(packageDirectory) {
  if (!existsSync(packageDirectory)) return [];
  return readdirSync(packageDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^(licen[cs]e|copying|notice)(\..*)?$/i.test(entry.name))
    .map((entry) => join(packageDirectory, entry.name))
    .filter((path) => statSync(path).size <= 512 * 1024)
    .sort();
}

function npmNameFromPath(packagePath) {
  const segments = packagePath.replaceAll('\\', '/').split('/node_modules/').filter(Boolean);
  return segments.at(-1) ?? packagePath;
}

function npmInventory(webRoot, packageLock) {
  return Object.entries(packageLock.packages)
    .filter(([packagePath]) => packagePath.startsWith('node_modules/'))
    .map(([packagePath, metadata]) => {
      const directory = join(webRoot, packagePath);
      let packageJson = {};
      const packageJsonPath = join(directory, 'package.json');
      if (existsSync(packageJsonPath)) {
        packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
      }
      return {
        ecosystem: 'npm',
        name: metadata.name ?? packageJson.name ?? npmNameFromPath(packagePath),
        version: metadata.version ?? packageJson.version ?? 'UNKNOWN',
        license:
          normalizeLicense(metadata.license) ??
          normalizeLicense(packageJson.license) ??
          normalizeLicense(packageJson.licenses) ??
          'UNKNOWN',
        development: metadata.dev === true,
        source: metadata.resolved ?? null,
        integrity: metadata.integrity ?? null,
        directory,
      };
    });
}

function cargoInventory(srcTauri, cargoExecutable) {
  const metadata = JSON.parse(
    execFileSync(
      cargoExecutable,
      [
        'metadata',
        '--format-version',
        '1',
        '--locked',
        '--offline',
        '--filter-platform',
        'x86_64-pc-windows-msvc',
      ],
      {
      cwd: srcTauri,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      },
    ),
  );
  return metadata.packages
    .filter((item) => item.name !== 'workoutsmart-desktop')
    .map((item) => ({
      ecosystem: 'cargo',
      name: item.name,
      version: item.version,
      license: normalizeLicense(item.license) ?? (item.license_file ? 'LicenseRef-File' : 'UNKNOWN'),
      development: false,
      source: item.source ?? null,
      integrity: null,
      directory: dirname(item.manifest_path),
    }));
}

function publicRecord(item) {
  return {
    ecosystem: item.ecosystem,
    name: item.name,
    version: item.version,
    license: item.license,
    development: item.development,
    source: item.source,
    integrity: item.integrity,
  };
}

function packageKey(item) {
  return `${item.ecosystem}:${item.name}@${item.version}`;
}

export function generateInventory({ webRoot, outputDirectory, cargoExecutable, version }) {
  const packageLock = JSON.parse(readFileSync(join(webRoot, 'package-lock.json'), 'utf8'));
  if (packageLock.version !== version || packageLock.packages?.['']?.version !== version) {
    throw new Error(`package-lock version không khớp ${version}`);
  }
  const srcTauri = join(webRoot, 'src-tauri');
  const dependencies = [
    ...npmInventory(webRoot, packageLock),
    ...cargoInventory(srcTauri, cargoExecutable),
  ].sort((left, right) => packageKey(left).localeCompare(packageKey(right), 'en'));
  const unknown = dependencies.filter((item) => item.license === 'UNKNOWN');
  if (unknown.length > 0) {
    throw new Error(`Thiếu license metadata: ${unknown.map(packageKey).join(', ')}`);
  }

  mkdirSync(outputDirectory, { recursive: true });
  const inventory = {
    schemaVersion: 1,
    product: 'WorkoutSmartApp',
    version,
    generatedFrom: ['web/package-lock.json', 'web/src-tauri/Cargo.lock', 'cargo metadata --locked'],
    dependencyCount: dependencies.length,
    dependencies: dependencies.map(publicRecord),
  };
  writeFileSync(
    join(outputDirectory, 'DEPENDENCY-INVENTORY.json'),
    `${JSON.stringify(inventory, null, 2)}\n`,
    'utf8',
  );

  const texts = new Map();
  const packages = [];
  for (const dependency of dependencies) {
    const hashes = [];
    for (const licensePath of directLicenseFiles(dependency.directory)) {
      const content = readFileSync(licensePath, 'utf8').replaceAll('\r\n', '\n').trim();
      if (!content) continue;
      const hash = createHash('sha256').update(content).digest('hex');
      if (!texts.has(hash)) texts.set(hash, { name: basename(licensePath), content });
      hashes.push(hash);
    }
    packages.push({ ...publicRecord(dependency), licenseTextHashes: [...new Set(hashes)].sort() });
  }

  const lines = [
    '# Third-party notices — WorkoutSmartApp',
    '',
    `Generated from locked dependency metadata for version ${version}.`,
    'License expressions and bundled notices remain the property of their respective owners.',
    '',
    '## Dependency index',
    '',
    '| Ecosystem | Package | Version | License | Scope | License texts |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const item of packages) {
    lines.push(
      `| ${item.ecosystem} | ${item.name.replaceAll('|', '\\|')} | ${item.version} | ${item.license.replaceAll('|', '\\|')} | ${item.development ? 'development' : 'distribution'} | ${item.licenseTextHashes.map((hash) => hash.slice(0, 12)).join(', ') || 'metadata only'} |`,
    );
  }
  lines.push('', '## Collected license and notice texts', '');
  for (const [hash, item] of [...texts.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    lines.push(`### ${item.name} — SHA-256 ${hash.toUpperCase()}`, '', '```text', item.content, '```', '');
  }
  writeFileSync(join(outputDirectory, 'THIRD-PARTY-NOTICES.md'), `${lines.join('\n')}\n`, 'utf8');
  return inventory;
}

function parseManifest(path) {
  const records = new Map();
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/).filter(Boolean)) {
    const match = /^([A-F0-9]{64})  ([^\\/:]+)$/.exec(line);
    if (!match) throw new Error(`Manifest line không hợp lệ: ${line}`);
    if (records.has(match[2])) throw new Error(`Manifest duplicate: ${match[2]}`);
    records.set(match[2], match[1]);
  }
  return records;
}

export function verifyDirectory(directory, version) {
  const expected = customerFiles(version);
  const entries = readdirSync(directory, { withFileTypes: true });
  if (entries.some((entry) => !entry.isFile())) throw new Error('Customer bundle chỉ được chứa file ở root');
  const actual = entries.map((entry) => entry.name).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Allowlist mismatch. Expected ${expected.join(', ')}; got ${actual.join(', ')}`);
  }
  for (const name of actual) {
    if (name.includes('..') || /[\\/:\x00-\x1F]/.test(name)) throw new Error(`Tên file không canonical: ${name}`);
  }
  const manifest = parseManifest(join(directory, 'SHA256SUMS.txt'));
  const hashedFiles = actual.filter((name) => name !== 'SHA256SUMS.txt');
  if (JSON.stringify([...manifest.keys()].sort()) !== JSON.stringify(hashedFiles)) {
    throw new Error('Manifest không phủ đúng allowlist');
  }
  for (const name of hashedFiles) {
    const actualHash = sha256(join(directory, name));
    if (manifest.get(name) !== actualHash) throw new Error(`Hash mismatch: ${name}`);
  }
  const releaseNotes = readFileSync(join(directory, 'RELEASE-NOTES.md'), 'utf8');
  if (!releaseNotes.includes(version) || !releaseNotes.includes('Authenticode: `NotSigned`')) {
    throw new Error('Release note thiếu version hoặc trạng thái Authenticode chính xác');
  }
  const inventory = JSON.parse(readFileSync(join(directory, 'DEPENDENCY-INVENTORY.json'), 'utf8'));
  if (inventory.product !== 'WorkoutSmartApp' || inventory.version !== version) {
    throw new Error('Dependency inventory sai product/version');
  }
  return { files: actual.length, dependencyCount: inventory.dependencyCount };
}

function usage() {
  throw new Error('Usage: commercial-release.mjs inventory <webRoot> <outDir> <version> <cargo> | verify <dir> <version>');
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'inventory' && args.length === 4) {
    const result = generateInventory({
      webRoot: resolve(args[0]),
      outputDirectory: resolve(args[1]),
      version: args[2],
      cargoExecutable: resolve(args[3]),
    });
    console.log(`Generated ${result.dependencyCount} dependency records.`);
  } else if (command === 'verify' && args.length === 2) {
    const result = verifyDirectory(resolve(args[0]), args[1]);
    console.log(`Verified ${result.files} files and ${result.dependencyCount} dependencies.`);
  } else {
    usage();
  }
}
