import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { inflateRawSync } from 'node:zlib';
import { EventEmitter } from 'node:events';
import { LICENSED_AUDIO, resolveLicensedAudioKey } from '../src/Systems/audio/LicensedAudioCatalog.js';
import { NEXT_LICENSED_AUDIO } from '../src/Systems/audio/LicensedAudioNextCatalog.js';
import { AUDIO_MANIFEST, loadDeadPortSfx } from '../src/AudioKeys.js';
import UnifiedAudioSystem from '../src/Systems/audio/UnifiedAudioSystem.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => fs.readFileSync(path.resolve(root, file));
const json = file => JSON.parse(read(file).toString('utf8'));
const gitRead = (ref, file) => execFileSync('git', ['show', `${ref}:${file}`], {
  cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
});
const mainBaseline = JSON.parse(gitRead('516af26', 'assets/audio/audio-analysis.json'));
const firstAnalysis = JSON.parse(gitRead('2e94cf8', 'assets/audio/cc0-analysis.json'));
const firstCatalogSource = gitRead('2e94cf8', 'src/Systems/audio/LicensedAudioCatalog.js');
const firstCatalogLiteral = firstCatalogSource.match(/Object\.freeze\((\[[\s\S]*?\])\.map/);
assert(firstCatalogLiteral, 'fixed first-slice catalog literal is readable');
const firstCatalog = JSON.parse(firstCatalogLiteral[1]);
assert.equal(mainBaseline.files.length, 40, 'fixed main media baseline remains the original 40');
assert.equal(firstAnalysis.files.length, 6, 'fixed 2e94cf8 baseline remains the original six CC0 media');
assert.equal(firstCatalog.length, 6, 'fixed first-slice license baseline remains six entries');
const oldAnalysis = json('assets/audio/audio-analysis.json');
assert.equal(oldAnalysis.files.length, 40, 'original source report keeps its own 40-file scope');
for (const row of [...mainBaseline.files, ...firstAnalysis.files]) {
  assert.equal(sha(read(row.file)), row.sha256, `protected original media SHA: ${row.file}`);
}
for (const row of mainBaseline.files) {
  assert.equal(oldAnalysis.files.find(item => item.file === row.file)?.sha256, row.sha256,
    `original analysis cannot re-baseline changed media: ${row.file}`);
}
for (const row of firstCatalog) {
  const current = LICENSED_AUDIO.find(item => item.key === row.key);
  assert(current, `first-slice catalog retained: ${row.key}`);
  for (const field of ['file', 'sha256', 'licenseFile', 'licenseSha256', 'sourceZipSha256']) {
    assert.equal(current[field], row[field], `first-slice ${field} stays fixed: ${row.key}`);
  }
  assert.equal(sha(read(row.licenseFile)), row.licenseSha256, `protected first-slice license SHA: ${row.key}`);
}

const expectedKeys = ['cc0_phantom_release', 'cc0_phantom_pass', 'cc0_rush_stop',
  'cc0_structure_metal', 'cc0_energy_launch', 'cc0_missile_explosion',
  'cc0_steam_erupt', 'cc0_steam_sustain', 'cc0_rain_far', 'cc0_rain_near',
  'cc0_ocean_waves', 'cc0_structure_sheet'];
assert.deepEqual(NEXT_LICENSED_AUDIO.map(item => item.key).sort(), [...expectedKeys].sort(),
  'next-slice catalog contains the authorized twelve originals');
const provenance = json('artifacts/audio/cc0-next-source-review/provenance.json');
const sources = [...provenance.skills, ...provenance.environment];
assert.deepEqual(sources.map(item => item.key).sort(), [...expectedKeys].sort(), 'twelve primary-source provenance entries');
assert.equal(new Set(sources.map(item => item.file)).size, 12, 'twelve distinct original media files');
assert.equal(new Set(LICENSED_AUDIO.map(item => item.key)).size, LICENSED_AUDIO.length, 'combined catalog key uniqueness');
assert.deepEqual(LICENSED_AUDIO.map(item => item.key).sort(),
  [...firstCatalog, ...NEXT_LICENSED_AUDIO].map(item => item.key).sort(), 'combined catalog includes both complete slices');
assert.equal(new Set(AUDIO_MANIFEST.map(item => item.key)).size, AUDIO_MANIFEST.length, 'no preload key collisions');
const loaded = [];
loadDeadPortSfx({ load: { audio: (key, file) => loaded.push({ key, file }) } });
const licenseRegister = read('assets/audio/LICENSES.md').toString('utf8');
const encodeFileUrl = file => file.split('/').map(encodeURIComponent).join('/');

// Read only the selected member. Central-directory sizes also handle ZIPs whose
// local headers use data descriptors. No extraction or media processing occurs.
function zipMember(bytes, member) {
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65557); at--) {
    if (bytes.readUInt32LE(at) === 0x06054b50 && at + 22 + bytes.readUInt16LE(at + 20) === bytes.length) {
      end = at; break;
    }
  }
  assert(end >= 0, `ZIP end directory: ${member}`);
  assert.equal(bytes.readUInt16LE(end + 4), 0, 'single-disk ZIP');
  assert.equal(bytes.readUInt16LE(end + 6), 0, 'single-disk ZIP directory');
  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  for (let index = 0; index < count; index++) {
    assert.equal(bytes.readUInt32LE(at), 0x02014b50, 'ZIP central member signature');
    const flags = bytes.readUInt16LE(at + 8), method = bytes.readUInt16LE(at + 10);
    const compressed = bytes.readUInt32LE(at + 20), size = bytes.readUInt32LE(at + 24);
    const nameSize = bytes.readUInt16LE(at + 28), extraSize = bytes.readUInt16LE(at + 30);
    const commentSize = bytes.readUInt16LE(at + 32), local = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + nameSize).toString('utf8');
    if (name === member) {
      assert.equal(flags & 1, 0, 'selected ZIP member is not encrypted');
      assert.equal(bytes.readUInt32LE(local), 0x04034b50, 'ZIP local member signature');
      const dataAt = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      const encoded = bytes.subarray(dataAt, dataAt + compressed);
      assert.equal(encoded.length, compressed, 'complete ZIP member bytes');
      assert([0, 8].includes(method), `supported original ZIP compression: ${method}`);
      const decoded = method === 0 ? encoded : inflateRawSync(encoded);
      assert.equal(decoded.length, size, `original ZIP member size: ${member}`);
      return decoded;
    }
    at += 46 + nameSize + extraSize + commentSize;
  }
  assert.fail(`original ZIP member absent: ${member}`);
}

function officialUrl(value, label) {
  const url = new URL(value);
  assert.equal(url.protocol, 'https:', `${label} uses HTTPS`);
  assert.equal(url.username, ''); assert.equal(url.password, '');
  assert(['kenney.nl', 'opengameart.org', 'lasonotheque.org'].includes(url.hostname.replace(/^www\./, '')),
    `${label} has primary publisher/author host`);
  return url;
}
function assertAuthorPage(html, item, source) {
  const canonical = [...html.matchAll(/<link\b[^>]*>/gi)].find(match => /\brel=['"]canonical['"]/i.test(match[0]));
  assert(canonical, `${item.key} saved author-page canonical`);
  const href = canonical[0].match(/\bhref=['"]([^'"]+)['"]/i)?.[1];
  assert.equal(href, item.sourcePage, `${item.key} saved page belongs to the declared original`);
  assert(html.includes(source.author), `${item.key} author evidence`);
  if (new URL(item.sourcePage).hostname === 'opengameart.org') {
    const licenseBlock = html.match(/field-name-field-art-licenses[\s\S]*?(?=<div class="field field-name-)/)?.[0];
    assert(licenseBlock, `${item.key} actual license field rather than unrelated collections`);
    assert.match(licenseBlock, /https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\//);
    assert.match(licenseBlock, /class=['"]license-name['"]>CC0<\/div>/);
  } else {
    assert.match(html, /CC0 \(domaine public\)\s*:\s*Gratuit et Libre de droits/,
      `${item.key} author's explicit CC0 declaration`);
  }
  const sourceUrl = new URL(item.sourceFileUrl).href;
  const links = [...html.matchAll(/(?:href|contentUrl)\s*(?:=|:)\s*['"]([^'"]+)['"]/gi)]
    .map(match => { try { return new URL(match[1].replaceAll('&amp;', '&'), item.sourcePage).href; } catch { return ''; } });
  assert(links.includes(sourceUrl) || html.includes(item.sourceFileUrl), `${item.key} declared original download appears on the author page`);
}

let archiveCount = 0, directCount = 0;
for (const item of NEXT_LICENSED_AUDIO) {
  const source = sources.find(row => row.key === item.key);
  const combined = LICENSED_AUDIO.find(row => row.key === item.key);
  assert.deepEqual(combined, item, `${item.key} combined catalog entry`);
  for (const field of ['key', 'file', 'category', 'bus', 'sourcePage', 'sourceFileUrl',
    'originalPath', 'sha256', 'licenseFile', 'licenseSha256', 'role']) {
    assert.equal(typeof item[field], 'string', `${item.key} required ${field}`); assert(item[field].length > 0);
  }
  for (const field of ['file', 'bus', 'sourcePage', 'originalPath', 'sha256', 'licenseFile', 'licenseSha256', 'role']) {
    assert.equal(item[field], source[field], `${item.key} source evidence ${field}`);
  }
  assert.equal(item.sourceFileUrl, source.sourceUrl, `${item.key} actual author download URL`);
  assert.equal(item.provisional, true, 'unreviewed sound role remains provisional');
  assert.equal(source.provisional, true);
  assert.equal(item.license, 'CC0 1.0'); assert.equal(source.license, 'CC0 1.0');
  assert.equal(source.commercialAllowed, true); assert.equal(source.attributionRequired, false);
  assert(['sfx', 'ambience'].includes(item.bus), `${item.key} next-batch bus`);
  for (const field of ['sha256', 'licenseSha256']) assert.match(item[field], /^[0-9a-f]{64}$/i);
  const page = officialUrl(item.sourcePage, item.key), download = officialUrl(item.sourceFileUrl, item.key);
  assert.equal(download.hostname, page.hostname, `${item.key} download uses the same primary publisher`);
  const media = read(item.file), licenseBytes = read(item.licenseFile);
  assert.equal(sha(media), item.sha256, `${item.key} imported media SHA`);
  assert.equal(media.length, item.bytes, `${item.key} catalog bytes`);
  assert.equal(media.length, source.bytes, `${item.key} provenance bytes`);
  assert(media.length < 50 * 1024 * 1024, `${item.key} below the source-size disclosure threshold`);
  assert.equal(sha(licenseBytes), item.licenseSha256, `${item.key} unmodified license evidence SHA`);
  const sourceFile = source.sourceFile || source.archiveFile;
  assert(sourceFile, `${item.key} original download retained`);
  const original = read(sourceFile), archiveSha = source.archiveSha256;
  if (archiveSha) {
    archiveCount++;
    assert.equal(item.sourceZipUrl, source.sourceUrl, `${item.key} archive URL`);
    assert.equal(item.sourceZipSha256, archiveSha, `${item.key} archive SHA contract`);
    assert.match(item.sourceZipSha256, /^[0-9a-f]{64}$/i);
    assert.equal(sha(original), archiveSha, `${item.key} original downloaded archive SHA`);
    assert(zipMember(original, item.originalPath).equals(media), `${item.key} exact original ZIP member; no transcoding, cropping or gain change`);
    if (page.hostname === 'kenney.nl') {
      assert(zipMember(original, 'License.txt').equals(licenseBytes), `${item.key} original package license bytes`);
      const license = licenseBytes.toString('utf8');
      assert.match(license, /Kenney/i); assert.match(license, /Creative Commons Zero, CC0/);
      assert.match(license, /creativecommons\.org\/publicdomain\/zero\/1\.0/);
      assert.match(license, /commercial projects/i);
    }
  } else {
    directCount++;
    assert.equal(source.sourceType, 'media');
    assert.equal(item.sourceZipUrl, null, `${item.key} direct source has no invented archive URL`);
    assert.equal(item.sourceZipSha256, null, `${item.key} direct source has no invented archive SHA`);
    assert.equal(sha(original), source.sourceSha256, `${item.key} original direct download SHA`);
    assert(original.equals(media), `${item.key} exact original direct bytes; no media editing`);
  }
  if (page.hostname !== 'kenney.nl') {
    const savedPage = path.join(path.dirname(sourceFile), 'AUTHOR-LICENSE.html');
    assert(read(savedPage).equals(licenseBytes), `${item.key} delivered evidence equals originally saved author page`);
    assertAuthorPage(licenseBytes.toString('utf8'), item, source);
  }
  assert(licenseRegister.includes(item.file), `${item.key} registered media`);
  assert(licenseRegister.includes(item.sourcePage), `${item.key} registered primary source`);
  assert(licenseRegister.includes(item.licenseFile), `${item.key} registered local license evidence`);
  const encoded = encodeFileUrl(item.file), preload = AUDIO_MANIFEST.find(row => row.key === item.key);
  assert(preload, `${item.key} preload entry`);
  assert.equal(preload.path, item.file, `${item.key} manifest retains the exact original path`);
  assert(loaded.some(row => row.key === item.key && row.file === encoded), `${item.key} actual preload call`);
  assert.equal(decodeURIComponent(encoded), item.file, `${item.key} original filename preserved`);
  assert.equal(new URL(encoded, 'http://localhost/').hash, '', `${item.key} filename cannot become a URL fragment`);
  if (item.file.includes('#')) assert(encoded.includes('%23') && !encoded.includes('#'), `${item.key} literal hash is encoded`);
}
assert.equal(archiveCount, 10, 'ten exact original archive members');
assert.equal(directCount, 2, 'two exact original direct downloads');

// Measurement is a mandatory later gate: an old six-file or null-metric report
// cannot pass the next-batch check while browser decoding is still pending.
const analysis = json('assets/audio/cc0-analysis.json');
assert.deepEqual(analysis.files.map(row => row.file).sort(), LICENSED_AUDIO.map(row => row.file).sort(),
  'all eighteen licensed originals require decoded measurement coverage exactly once');
const measuredByKey = new Map();
for (const item of LICENSED_AUDIO) {
  const measured = analysis.files.find(row => row.file === item.file);
  assert.equal(measured.sha256, item.sha256, `${item.key} measured exact original source`);
  assert.equal(measured.bytes, read(item.file).length);
  assert.equal(measured.sampleRateHz, 48000, `${item.key} decoded measurement rate`);
  assert(measured.decodedDurationSeconds > 0, `${item.key} real decoded duration`);
  for (const metric of ['samplePeakDbfs', 'estimatedTruePeakDbtp', 'integratedLufs']) {
    assert(Number.isFinite(measured[metric]), `${item.key} measured ${metric}; pending/null cannot pass`);
  }
  assert(measured.estimatedTruePeakDbtp >= measured.samplePeakDbfs - 0.01);
  measuredByKey.set(item.key, measured);
}

class Voice extends EventEmitter {
  constructor(key, config) { super(); this.key = key; Object.assign(this, config); }
  play() { this.isPlaying = true; return true; }
  setVolume(value) { this.volume = value; }
  setPan(value) { this.pan = value; }
  setRate(value) { this.rate = value; }
  pause() { this.isPlaying = false; }
  resume() { this.isPlaying = true; }
  stop() { this.isPlaying = false; }
  destroy() { this.emit('destroy'); }
}

// The existing missile caller chooses its category. Only that exact category
// selects the provisional physical source; a shared legacy key elsewhere stays intact.
const missileAliases = {
  destruction_fire_clean: 'cc0_energy_launch',
  player_dash_clean: 'cc0_phantom_pass',
  menacing_dash_clean: 'cc0_phantom_pass',
  drone_bomb_explosion_clean: 'cc0_missile_explosion'
};
function missileFixture(physicalOnly) {
  const checked = [], added = [], keys = new Set(Object.values(missileAliases));
  if (!physicalOnly) for (const key of Object.keys(missileAliases)) keys.add(key);
  const scene = { events: new EventEmitter(),
    clocks: { uiDelta: 0, worldDelta: 0, worldScale: 0.2, worldPaused: false },
    cache: { audio: { exists(key) { checked.push(key); return keys.has(key); } } },
    sound: { add(key, config) { added.push(key); return new Voice(key, config); } } };
  const mixer = new UnifiedAudioSystem(scene);
  const step = uiMs => {
    scene.clocks.uiDelta = uiMs; scene.clocks.worldDelta = uiMs * 0.2;
    scene.events.emit('update', uiMs, uiMs);
  };
  return { scene, mixer, checked, added, step };
}
for (const [logical, asset] of Object.entries(missileAliases)) {
  const category = `missile-${logical}`;
  assert.equal(resolveLicensedAudioKey(logical, undefined, { category }), asset);
  for (const wrong of [undefined, logical, `${category}-extra`, 'missile-unknown-key']) {
    assert.equal(resolveLicensedAudioKey(logical, undefined, { category: wrong }), logical,
      `${logical} substitution requires its exact missile category`);
  }
  const { scene, mixer, checked, added, step } = missileFixture(true);
  const options = { category, volume: 0.41, rate: 1.17, detune: -275, seek: 0.02,
    maxConcurrent: 1, cooldownMs: 100 };
  const voice = mixer.playKey(logical, options);
  assert(voice, `${logical} plays with only its physical cache entry available`);
  const track = mixer.tracks.get(voice);
  assert.equal(track.key, logical); assert.equal(track.assetKey, asset); assert.equal(voice.key, asset);
  assert.equal(track.category, category); assert.equal(track.bus, 'sfx'); assert.equal(track.clockDomain, 'world');
  assert.equal(track.baseVolume, options.volume); assert.equal(track.baseRate, options.rate);
  assert.equal(track.baseDetune, options.detune); assert.equal(voice.detune, options.detune);
  assert(Math.abs(voice.rate - options.rate * 0.2) < 1e-12, `${logical} original rate retains world scaling`);
  assert.deepEqual(checked, [asset], `${logical} cache queried using physical key only`);
  assert.deepEqual(added, [asset], `${logical} creates exactly one physical voice`);
  assert.equal(mixer.playKey(logical, { ...options, cooldownMs: 0 }), null, `${logical} existing category cap retained`);
  assert.equal(mixer.playKey(asset, { category, cooldownMs: 0, maxConcurrent: 1 }), null,
    `${logical} physical alias cannot bypass the category cap`);
  assert.equal(added.length, 1, `${logical} rejected duplicate never creates a backend voice`);
  mixer.stopSound(voice);
  step(495);
  assert.equal(mixer.playKey(logical, options), null, `${logical} cooldown uses 99 world ms, not 495 UI ms`);
  step(5);
  const restarted = mixer.playKey(logical, options);
  assert(restarted, `${logical} cooldown releases at 100 world ms`);
  assert(mixer.cooldowns.has(`world:${category}`));
  assert(!mixer.cooldowns.has(`world:${asset}`), `${logical} physical filename never replaces cooldown identity`);
  mixer.destroy();
  assert.equal(mixer.tracks.size, 0); assert.equal(scene.events.listenerCount('update'), 0);

  const plain = missileFixture(false);
  for (const wrong of [undefined, logical, `${category}-extra`, 'missile-unknown-key']) {
    const original = plain.mixer.playKey(logical, { category: wrong, cooldownMs: 0, rate: 1.17, detune: -275 });
    assert(original, `${logical} original non-missile call plays`);
    const originalTrack = plain.mixer.tracks.get(original);
    assert.equal(originalTrack.key, logical); assert.equal(originalTrack.assetKey, logical);
    assert.equal(originalTrack.bus, 'sfx'); assert.equal(original.detune, -275);
    assert(Math.abs(original.rate - 1.17 * 0.2) < 1e-12);
    plain.mixer.stopSound(original);
  }
  const explicit = plain.mixer.playKey(logical, { category, bus: 'warning', cooldownMs: 0 });
  assert.equal(plain.mixer.tracks.get(explicit).assetKey, asset);
  assert.equal(plain.mixer.tracks.get(explicit).bus, 'warning', `${logical} explicit bus survives physical substitution`);
  plain.mixer.destroy();
}
const sharedPhysical = missileFixture(true);
for (const logical of ['player_dash_clean', 'menacing_dash_clean']) {
  assert(sharedPhysical.mixer.playKey(logical, { category: `missile-${logical}`, maxConcurrent: 1, cooldownMs: 0 }),
    'two distinct logical missile categories may share a source without merging their limits');
}
assert.equal(sharedPhysical.mixer.tracks.size, 2);
sharedPhysical.mixer.destroy();

const keys = new Set(NEXT_LICENSED_AUDIO.map(item => item.key)), added = [];
const scene = { events: new EventEmitter(), cache: { audio: { exists: key => keys.has(key) } },
  sound: { add(key, config) { added.push(key); return new Voice(key, config); } } };
const mixer = new UnifiedAudioSystem(scene);
assert.equal(mixer.headroom, 0.8, 'real default mixer gain ceiling');
for (const item of NEXT_LICENSED_AUDIO) {
  const voice = mixer.playKey(item.key, { category: item.category, volume: 1, cooldownMs: 0 });
  assert(voice, `${item.key} next-batch physical source plays`);
  const track = mixer.tracks.get(voice);
  assert.equal(track.assetKey, item.key); assert.equal(track.bus, item.bus);
  assert.equal(track.category, item.category); assert.equal(track.clockDomain, 'world');
}
assert.deepEqual(added.sort(), [...expectedKeys].sort(), 'gain fixture uses all twelve actual new keys');
const gainSum = [...mixer.tracks.values()].reduce((sum, row) => sum + row.outputVolume, 0);
assert(Math.abs(gainSum - mixer.headroom) < 1e-12, 'twelve default voices saturate the actual gain-sum ceiling');
const allMeasured = [...oldAnalysis.files, ...analysis.files];
assert.equal(allMeasured.length, mainBaseline.files.length + LICENSED_AUDIO.length, 'all-source measured model scope');
const peakValues = allMeasured.flatMap(row => ['samplePeakDbfs', 'estimatedTruePeakDbtp'].map(metric => {
  assert(Number.isFinite(row[metric]), `${row.file} finite all-source ${metric}`);
  return { file: row.file, metric, db: row[metric] };
}));
const peak = peakValues.reduce((best, row) => row.db > best.db ? row : best);
const maxAmplitude = 10 ** (peak.db / 20), allSourceBound = mixer.headroom * maxAmplitude;
const batchBound = [...mixer.tracks.values()].reduce((sum, track) => {
  const measured = measuredByKey.get(track.assetKey);
  const amplitude = 10 ** (Math.max(measured.samplePeakDbfs, measured.estimatedTruePeakDbtp) / 20);
  assert.equal(track.sound.volume, track.outputVolume, `${track.key} actual backend gain matches mixer`);
  return sum + track.outputVolume * amplitude;
}, 0);
assert(batchBound > 0 && batchBound <= allSourceBound + 1e-12, 'source-weighted next-batch gains satisfy the all-source scalar model');
assert(batchBound < 1, 'actual default next-batch scalar gain-sum estimate remains below full scale');
assert(allSourceBound < 1, 'all-source default scalar gain-sum estimate remains below full scale');
mixer.destroy();
assert.equal(mixer.tracks.size, 0); assert.equal(scene.events.listenerCount('update'), 0);

console.log('PASS CC0 next slice: twelve media/license/source hashes, ten exact ZIP members and two direct originals; primary-author CC0 evidence; safe encoded preloads; fixed main 40 and 2e94cf8 first six intact; all eighteen decoded measurements; exact missile-category physical bridge with logical buses, rate/detune, cooldown and caps retained.');
console.log(`PASS next-batch scalar gain-sum model: actual default gain sum ${gainSum.toFixed(6)}, source-weighted estimate ${batchBound.toFixed(6)} < 1; all-source ${allMeasured.length}-file estimate ${allSourceBound.toFixed(6)} < 1 (${(-20 * Math.log10(allSourceBound)).toFixed(3)} dB model margin; max ${peak.metric} ${peak.db.toFixed(3)} dB, ${peak.file}). 不含未测 StereoPanner 通道合成、重采样或后处理；不保证最终输出峰值。`);
console.log('NOTE: source identity and scalar model checks do not approve timbre, proposed roles, loop seams, subjective listening or recorded gameplay output.');
