// One job per platform. The workflow serializes only the writes to the same tag.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openAsBlob } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sums = 'SHA256SUMS.txt';
const pending = sums + '.pending';
const digest = data => 'sha256:' + createHash('sha256').update(data).digest('hex');

export function releaseFiles(tag) {
  const prefix = 'QingHe-StudyOS-' + tag.slice(1);
  return {
    'win-x64': ['-portable.exe', '-nsis.exe', '.zip'].map(ext => prefix + '-win-x64' + ext),
    'mac-arm64': ['.dmg', '.zip'].map(ext => prefix + '-mac-arm64' + ext),
    extension: ['QingHe-StudyOS-browser-extension-' + tag + '.zip'],
  };
}

export function describe(tag, assets, template) {
  const groups = releaseFiles(tag);
  const available = new Map();
  for (const asset of assets) {
    if ([sums, pending].includes(asset.name)) continue;
    if (asset.state === 'starter' && !asset.size) continue;
    if (!Object.values(groups).flat().includes(asset.name) || asset.state !== 'uploaded' ||
        !asset.size || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
      throw new Error('Unexpected or incomplete release file: ' + asset.name);
    }
    available.set(asset.name, asset.digest.slice(7));
  }
  const complete = platform => groups[platform].every(f => available.has(f));
  const status = platform => complete(platform) ? '已发布' : '尚未发布';
  const manifest = [...available.keys()].sort().map(f => available.get(f) + '  ' + f + '\n').join('');
  const body = template.split('\n').filter(line => {
    if (line.includes('-win-x64')) return complete('win-x64');
    if (line.includes('-mac-arm64')) return complete('mac-arm64');
    return true;
  }).join('\n');
  return {
    manifest,
    notes: '> Windows x64 ' + status('win-x64') + ' · macOS Apple Silicon ' + status('mac-arm64') + '\n\n' + body,
  };
}

export async function publish() {
  const { GH_TOKEN, GITHUB_REPOSITORY, TAG, PLATFORM, COMMIT } = process.env;
  if (!GH_TOKEN || !/^v\d+\.\d+\.\d+$/.test(TAG) || !['win-x64', 'mac-arm64'].includes(PLATFORM) ||
      !/^[a-f0-9]{40}$/.test(COMMIT) || !/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPOSITORY)) {
    throw new Error('Missing or invalid release context');
  }
  const read = name => readFileSync(name, 'utf8');
  const title = read('release-title.txt').trim();
  const template = read('release-notes.md');
  const files = releaseFiles(TAG);
  const local = new Map(read('release-artifacts/' + sums).trim().split('\n').map(line => {
    const [hash, name] = line.split('  ');
    return [name, 'sha256:' + hash];
  }));
  const expected = [...files[PLATFORM], ...files.extension];
  if (!title.includes(TAG) || !template.includes('快速下载与安装包选型说明') ||
      local.size !== expected.length || !expected.every(f => /^sha256:[a-f0-9]{64}$/.test(local.get(f)))) {
    throw new Error('Release notes or local artifacts incomplete');
  }
  async function api(path, method = 'GET', data) {
    const upload = data instanceof Blob;
    const host = upload ? 'uploads.github.com' : 'api.github.com';
    const response = await fetch('https://' + host + '/repos/' + GITHUB_REPOSITORY + path, {
      method, redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + GH_TOKEN,
        'Content-Type': upload ? 'application/octet-stream' : 'application/json',
      },
      body: upload ? data : JSON.stringify(data),
      signal: AbortSignal.timeout(300_000),
    });
    if (!response.ok) throw new Error(method + ' ' + path + ' returned ' + response.status);
    return response.status === 204 ? undefined : response.json();
  }
  if ((await api('/commits/' + TAG)).sha !== COMMIT) throw new Error('Release tag moved');
  let release;
  for (let page = 1; !release; page++) {
    const releases = await api('/releases?per_page=100&page=' + page);
    release = releases.find(item => item.tag_name === TAG);
    if (releases.length < 100) break;
  }
  if (!release) release = await api('/releases', 'POST', {
    tag_name: TAG, target_commitish: COMMIT, name: title, draft: true, generate_release_notes: false,
  });
  if (release.immutable || release.prerelease) throw new Error('Cannot amend this release');
  const path = '/releases/' + release.id;
  const upload = async (name, blob, hash) => {
    const file = await api(path + '/assets?name=' + encodeURIComponent(name), 'POST', blob);
    if (file.state !== 'uploaded' || file.digest !== hash || file.size !== blob.size) {
      throw new Error('Upload verification failed for ' + name);
    }
    return file;
  };
  const remove = file => api('/releases/assets/' + file.id, 'DELETE');
  let uploadError;
  try {
    for (const name of expected) {
      const existing = release.assets.find(f => f.name === name);
      // Do not overwrite any completed binary when the other platform finishes or retries.
      if (existing?.state === 'uploaded') continue;
      if (existing?.state === 'starter' && !existing.size) await remove(existing);
      await upload(name, await openAsBlob('release-artifacts/' + name), local.get(name));
    }
  } catch (error) {
    if (release.draft) throw error;
    // The other platform is already public. Cover partial uploads in its manifest too.
    uploadError = error;
  }
  const { assets } = await api(path);
  if (!uploadError && !expected.every(name => assets.some(file => file.name === name && file.state === 'uploaded'))) {
    throw new Error('Missing upload');
  }
  const { notes, manifest } = describe(TAG, assets, template);
  const old = assets.find(file => file.name === sums);
  let staged = assets.find(file => file.name === pending);
  if (staged && staged.digest !== digest(manifest)) {
    await remove(staged);
    staged = undefined;
  }
  if (old?.digest !== digest(manifest)) {
    staged ??= await upload(pending, new Blob([manifest]), digest(manifest));
    if (old) await remove(old);
    await api('/releases/assets/' + staged.id, 'PATCH', { name: sums });
  } else if (staged) await remove(staged);

  const confirmed = await api(path);
  if (!confirmed.assets.some(f => f.name === sums && f.digest === digest(manifest)) ||
      describe(TAG, confirmed.assets, template).manifest !== manifest) throw new Error('Asset list changed');
  const published = await api(path, 'PATCH', {
    name: title, body: notes, draft: false, prerelease: false, make_latest: 'legacy',
  });
  if (published.draft || published.tag_name !== TAG) throw new Error('Release did not publish');
  if (uploadError) throw uploadError;
  console.log(published.html_url, notes.split('\n')[0], manifest);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await publish();
