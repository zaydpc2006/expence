import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageRoot = join(projectRoot, 'node_modules', 'llama.rn');
const pkg = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
const { artifacts } = JSON.parse(readFileSync(join(packageRoot, 'install', 'native-artifacts.json'), 'utf8'));
const android = artifacts.find((artifact) => artifact.name === 'android-jni-libs');
if (!android) throw new Error('llama.rn Android artifact is missing from its package manifest.');

const marker = join(packageRoot, android.markerPath);
if (existsSync(marker) && readFileSync(marker, 'utf8').trim() === android.sha256) {
  console.log('llama.rn Android native libraries are already installed.');
  process.exit(0);
}

const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository.url;
const base = repository.replace(/^git\+/, '').replace(/\.git$/, '').replace(/\/$/, '');
const archiveName = android.assetName;
const url = `${base}/releases/download/v${pkg.version}/${archiveName}`;
const temp = join(tmpdir(), `aznovo-${archiveName}`);

try {
  console.log(`Downloading Android native libraries for llama.rn ${pkg.version}…`);
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Download failed (HTTP ${response.status}).`);
  await pipeline(response.body, createWriteStream(temp));
  const checksum = createHash('sha256').update(readFileSync(temp)).digest('hex');
  if (checksum !== android.sha256) throw new Error(`llama.rn checksum mismatch: ${checksum}`);
  const result = spawnSync('tar', ['-xzf', temp, '-C', packageRoot], { stdio: 'inherit' });
  if (result.error || result.status !== 0) throw new Error(`Could not unpack llama.rn libraries: ${result.error?.message ?? result.status}`);
  const target = join(packageRoot, android.relativePath);
  if (!existsSync(target)) throw new Error('llama.rn archive did not contain its Android JNI libraries.');
  mkdirSync(dirname(marker), { recursive: true });
  writeFileSync(marker, `${android.sha256}\n`);
  console.log('llama.rn Android native libraries are ready.');
} finally {
  rmSync(temp, { force: true });
}
