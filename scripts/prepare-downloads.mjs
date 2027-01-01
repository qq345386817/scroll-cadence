import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const release = JSON.parse(await readFile(new URL('release.json', root), 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function prepareAsset(label, relativePath, expectedSha256, artifactURL, pattern) {
  assert.match(relativePath, pattern, `Invalid ${label} path: ${relativePath}`);
  assert.match(expectedSha256, /^[a-f0-9]{64}$/, `Invalid ${label} SHA-256`);
  const source = new URL(artifactURL);
  assert.equal(source.origin, 'https://github.com');
  assert(source.pathname.startsWith('/qq345386817/scroll-cadence/releases/download/'));
  const target = new URL(relativePath.slice(1), root);

  let existing;
  try { existing = await readFile(target); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (existing) {
    assert.equal(hash(existing), expectedSha256, `Local ${label} differs from release.json; inspect it before replacing`);
    console.log(`Local ${label} matches the published release checksum.`);
    return;
  }

  const response = await fetch(source, { signal: AbortSignal.timeout(120_000) });
  assert(response.ok, `${label} release download returned HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert(size <= 25 * 1024 * 1024, `${label} exceeds the Cloudflare Pages 25 MB asset limit`);
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  assert.equal(hash(bytes), expectedSha256, `Downloaded ${label} checksum mismatch; deployment must stop`);
  await mkdir(new URL('downloads/', root), { recursive: true });
  await writeFile(target, bytes, { flag: 'wx' });
  console.log(`Downloaded and verified release ${label} (${bytes.length} bytes).`);
}

function verifyExternalR2(label, urlString, expectedSha256) {
  const url = new URL(urlString);
  assert.equal(url.origin, 'https://dl.scroll-cadence.luopeike.com', `Unexpected ${label} R2 origin: ${url.origin}`);
  assert.match(expectedSha256, /^[a-f0-9]{64}$/, `Invalid ${label} SHA-256`);
  console.log(`${label} is served directly from Cloudflare R2 (${url.href}).`);
}

if (release.macOS?.dmg) {
  if (release.macOS.dmg.startsWith('https://')) {
    verifyExternalR2('DMG', release.macOS.dmg, release.macOS.sha256);
  } else {
    await prepareAsset('DMG', release.macOS.dmg, release.macOS.sha256, release.macOS.artifactURL, /^\/downloads\/[A-Za-z0-9._-]+\.dmg$/);
  }
}
if (release.android?.apk) {
  if (release.android.apk.startsWith('https://')) {
    verifyExternalR2('APK', release.android.apk, release.android.sha256);
  } else {
    await prepareAsset('APK', release.android.apk, release.android.sha256, release.android.artifactURL, /^\/downloads\/[A-Za-z0-9._-]+\.apk$/);
  }
}
if (release.windows?.exe) {
  if (release.windows.exe.startsWith('https://')) {
    verifyExternalR2('EXE', release.windows.exe, release.windows.sha256);
  } else {
    await prepareAsset('EXE', release.windows.exe, release.windows.sha256, release.windows.artifactURL, /^\/downloads\/[A-Za-z0-9._-]+\.exe$/);
  }
}
