import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1')),'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'assets/audio/audio-analysis.json'),'utf8'));
const licenses=fs.readFileSync(path.join(root,'assets/audio/LICENSES.md'),'utf8');
const audio=fs.readdirSync(path.join(root,'assets/audio')).filter(n=>/\.(wav|mp3)$/i.test(n)).map(n=>'assets/audio/'+n);
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/audio/sfx_manifest_v4.json'),'utf8'));
assert.equal(data.files.length,audio.length+1,'39 assets/audio files plus inherited VFX file analyzed');
for(const file of audio)assert.ok(data.files.some(f=>f.file===file),'analysis covers '+file);
for(const f of data.files){
 const bytes=fs.readFileSync(path.join(root,f.file));assert.equal(f.bytes,bytes.length,'byte size '+f.file);assert.equal(f.sha256,crypto.createHash('sha256').update(bytes).digest('hex'),'media unchanged '+f.file);
 assert.ok(licenses.includes('`'+f.file+'`'),'license row '+f.file);assert.ok(f.integratedLufs==null||Number.isFinite(f.integratedLufs));assert.ok(f.sampleRateHz===48000);assert.ok(f.decodedDurationSeconds>0);assert.ok(f.estimatedTruePeakDbtp>=f.samplePeakDbfs-.01);
}
for(const cue of manifest)assert.ok(data.files.some(f=>f.file===cue.file),'manifest covered '+cue.file);
assert.ok(licenses.includes('待用户确认'),'unknown sources are explicitly marked');
const page=fs.readFileSync(path.join(root,'tools/audio-audition.html'),'utf8');
for(const bus of ['music','sfx','ambience','ui','warning'])assert.ok(page.includes(bus));
assert.ok(page.includes('audio-analysis.json')&&page.includes('sfx_manifest_v4.json'));
assert.ok(page.includes('10**(-6/20)'),'audition ducking is exactly -6dB');
console.log('PASS: '+data.files.length+' existing media hashes intact; measurements/license rows complete; manifest and audition buses covered.');
console.log('NOTE: license status, final gameplay output and subjective listening remain unverified.');
