// Isolated Release API fixture. No credentials or external network are used.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { publish, releaseFiles } from './publish-platform.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const original = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-release-test-'));
const tag = 'v' + JSON.parse(fs.readFileSync('package.json')).version;
const files = releaseFiles(tag);
const commit = 'b'.repeat(40);
let release;
let failDuringUpload;
let seq = 0;
const previous = globalThis.fetch;
globalThis.fetch = async (url, request) => {
  const { pathname, searchParams } = new URL(url);
  const route = pathname.replace('/repos/fixtures/study', '');
  const { method, body } = request;
  if (route === '/commits/' + tag) return Response.json({ sha: commit });
  if (route === '/releases' && method === 'GET') return Response.json(release ? [release] : []);
  if (route === '/releases' && method === 'POST') {
    assert(!release);
    release = { ...JSON.parse(body), id: 12, html_url: 'fixture', assets: [] };
    assert(release.draft);
    return Response.json(release);
  }
  if (route === '/releases/12/assets' && method === 'POST') {
    const name = searchParams.get('name');
    assert(!release.assets.some(f => f.name === name), 'must not replace existing binaries');
    if (name === failDuringUpload) return new Response(null, { status: 502 });
    const bytes = Buffer.from(await body.arrayBuffer());
    const asset = { id: ++seq, name, size: bytes.length, state: 'uploaded',
      digest: 'sha256:' + hash(bytes), text: bytes.toString() };
    release.assets.push(asset);
    return Response.json(asset);
  }
  if (route.startsWith('/releases/assets/')) {
    const file = release.assets.find(f => f.id === Number(route.split('/').pop()));
    assert(file.name.startsWith('SHA256SUMS.txt'));
    if (method === 'DELETE') {
      release.assets = release.assets.filter(f => f !== file);
      return new Response(null, { status: 204 });
    }
    assert.equal(method, 'PATCH');
    Object.assign(file, JSON.parse(body));
    return Response.json(file);
  }
  assert.equal(route, '/releases/12');
  if (method === 'PATCH') Object.assign(release, JSON.parse(body));
  return Response.json(release);
};

async function run(platform) {
  process.env.PLATFORM = platform;
  const sums = [...files[platform], ...files.extension].map(name => {
    const data = name + seq;
    fs.writeFileSync('release-artifacts/' + name, data);
    return hash(data) + '  ' + name + '\n';
  });
  fs.writeFileSync('release-artifacts/SHA256SUMS.txt', sums.join(''));
  await publish();
  const manifest = release.assets.find(f => f.name === 'SHA256SUMS.txt');
  const expected = release.assets.filter(f => f !== manifest)
    .map(f => hash(f.text) + '  ' + f.name + '\n').sort();
  assert.deepEqual(manifest.text.match(/.+\n/g).sort(), expected);
  assert.equal(release.draft, false);
  for (const file of [...files.extension, files['win-x64'][0], files['mac-arm64'][0]]) {
    assert.equal(release.body.includes('/' + file + ')'), release.assets.some(f => f.name === file));
  }
}
try {
  execFileSync(process.execPath, ['scripts/extract-release-notes.mjs', '--tag', tag,
    '--repo', 'fixtures/study', '--out', path.join(temp,'release-notes.md'),
    '--title-out', path.join(temp,'release-title.txt')]);
  process.chdir(temp);
  fs.mkdirSync('release-artifacts');
  Object.assign(process.env, { TAG: tag, GH_TOKEN: 'fixture', COMMIT: commit, GITHUB_REPOSITORY: 'fixtures/study' });
  for (const [first, second] of [['win-x64','mac-arm64'], ['mac-arm64','win-x64']]) {
    release = undefined;
    failDuringUpload = files[first][1];
    await assert.rejects(run(first), /502/);
    assert(release.draft);
    failDuringUpload = undefined;
    await run(first);
    const before = release.assets.filter(f => !f.name.endsWith('.txt'));
    failDuringUpload = files[second][1];
    await assert.rejects(run(second), /502/);
    assert.equal(release.draft, false);
    assert(!release.body.includes('/' + files[second][0] + ')'));
    assert(release.assets.find(f => f.name === 'SHA256SUMS.txt').text.includes(files[second][0]));
    failDuringUpload = undefined;
    await run(second);
    const result = structuredClone(release.assets);
    await run(first);
    assert.equal(result.length, 7);
    assert.deepEqual(release.assets, result);
    assert(before.every(file => release.assets.includes(file)));
  }
  console.log('PASS: either platform first, failed upload, partial retry, shared digest manifest and idempotence');
} finally {
  globalThis.fetch = previous;
  process.chdir(original);
  fs.rmSync(temp, { recursive: true, force: true });
}
