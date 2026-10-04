const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const audioDir = path.join(root, 'assets/audio');
const licensedOnly = process.argv.includes('--cc0');
const files = licensedOnly ? [] : fs.readdirSync(audioDir).filter(n => /\.(wav|mp3)$/i.test(n)).sort().map(n => 'assets/audio/' + n);
if (!licensedOnly) files.push('assets/vfx/anchor-guard-break/metal-break.wav');
const types = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = http.createServer((req,res) => {
  if (req.url === '/') { res.setHeader('Content-Type','text/html'); res.end('<!doctype html><title>Audio analysis</title>'); return; }
  const target = path.resolve(root, '.' + decodeURIComponent(req.url));
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type',types[path.extname(target)] || 'application/octet-stream'); fs.createReadStream(target).pipe(res);
});
(async()=>{
 if (licensedOnly) {
  const { LICENSED_AUDIO } = await import(require('node:url').pathToFileURL(path.join(root,'src/Systems/audio/LicensedAudioCatalog.js')));
  files.push(...LICENSED_AUDIO.map(item => item.file));
 }
 await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
 const port = server.address().port;
 const browser = await chromium.launch({ channel:'msedge',headless:true });
 const results = [];
 try {
  const page = await browser.newPage(); await page.goto('http://127.0.0.1:' + port + '/');
  for (const file of files) {
   const result = await page.evaluate(async file => {
    const bytes = await (await fetch('/' + file.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
    const byteLength = bytes.byteLength; const ctx = new AudioContext({sampleRate:48000});
    const buffer = await ctx.decodeAudioData(bytes); const rate = buffer.sampleRate;
    const signals = Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
    const n = buffer.length, duration = buffer.duration, db = v => v > 0 ? 20*Math.log10(v) : null;
    let peak=0,sum=0,rails=0,maxAdjacent=0,startPeak=0,endPeak=0,edge=Math.min(n,Math.round(rate*.005));
    for(const s of signals) for(let i=0;i<n;i++) {const a=Math.abs(s[i]);peak=Math.max(peak,a);sum+=s[i]*s[i]; if(a>=1)rails++; if(i)maxAdjacent=Math.max(maxAdjacent,Math.abs(s[i]-s[i-1])); if(i<edge)startPeak=Math.max(startPeak,a);if(i>=n-edge)endPeak=Math.max(endPeak,a);}
    // K-weighting follows BS.1770 De Man stages at the browser's fixed 48 kHz rate.
    const kStages = [
      {b:[1.53512485958697,-2.69169618940638,1.19839281085285],a:[1,-1.69065929318241,.73248077421585]},
      {b:[1,-2,1],a:[1,-1.99004745483398,.99007225036621]}
    ];
    const biquad=(s,f)=>{const out=new Float64Array(n);let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<n;i++){const x=s[i],y=f.b[0]*x+f.b[1]*x1+f.b[2]*x2-f.a[1]*y1-f.a[2]*y2;out[i]=y;x2=x1;x1=x;y2=y1;y1=y;}return out;};
    const filtered=signals.map(s=>kStages.reduce((x,f)=>biquad(x,f),s));
    const prefix=new Float64Array(n+1);for(let i=0;i<n;i++){let e=0;for(const s of filtered)e+=s[i]*s[i];prefix[i+1]=prefix[i]+e;}
    const block=Math.round(rate*.4),hop=Math.round(rate*.1),energy=[];
    if(n<block)energy.push(prefix[n]/block); else for(let at=0;at+block<=n;at+=hop)energy.push((prefix[at+block]-prefix[at])/block);
    const toLufs=e=> e>0 ? -.691+10*Math.log10(e) : -Infinity;
    const absolute=energy.filter(e=>toLufs(e)>-70);const absMean=absolute.reduce((a,b)=>a+b,0)/(absolute.length||1);const gate=toLufs(absMean)-10;
    const relative=absolute.filter(e=>toLufs(e)>gate);const integrated=toLufs(relative.reduce((a,b)=>a+b,0)/(relative.length||1));
    let maxShort=-Infinity;const short=Math.round(rate*3);if(n>=short)for(let at=0;at+short<=n;at+=hop)maxShort=Math.max(maxShort,toLufs((prefix[at+short]-prefix[at])/short));
    // 4x windowed-sinc intersample reconstruction; estimate, not a certified dBTP meter.
    const taps=24, half=taps/2,weights=[.25,.5,.75].map(frac=>Array.from({length:taps},(_,j)=>{const d=j-(half-1)-frac;const sinc=Math.abs(d)<1e-12?1:Math.sin(Math.PI*d)/(Math.PI*d);const window=.42+.5*Math.cos(Math.PI*d/half)+.08*Math.cos(2*Math.PI*d/half);return sinc*window;}));
    weights.forEach(w=>{const norm=w.reduce((a,b)=>a+b,0);for(let i=0;i<w.length;i++)w[i]/=norm;});
    let reconstructed=peak;
    for(const s of signals)for(let i=0;i<n;i++)for(const w of weights){let val=0;for(let j=0;j<taps;j++){const at=i+j-(half-1);if(at>=0&&at<n)val+=s[at]*w[j];}reconstructed=Math.max(reconstructed,Math.abs(val));}
    let tempo = null;
    if(/\.mp3$/.test(file)) {
      // Energy-onset autocorrelation deliberately reports alternatives and half/double-time ambiguity.
      const ehop=Math.round(rate*.01), env=[];for(let at=0;at+ehop<n;at+=ehop){let e=0;for(let i=at;i<at+ehop;i++)e+=signals[0][i]**2;env.push(Math.sqrt(e/ehop));}
      const onset=env.map((x,i)=>Math.max(0,x-(env[Math.max(0,i-1)]||x)));const mean=onset.reduce((a,b)=>a+b,0)/onset.length;
      const ac=[];for(let lag=33;lag<=100;lag++){let val=0,norm1=0,norm2=0;for(let i=lag;i<onset.length;i++){const a=onset[i]-mean,b=onset[i-lag]-mean;val+=a*b;norm1+=a*a;norm2+=b*b;}ac.push({bpm:Math.round(6000/lag*10)/10,correlation:Math.round(val/Math.sqrt(norm1*norm2||1)*1000)/1000,lag});}
      tempo={method:'10ms RMS positive-onset autocorrelation; no manual beat confirmation',candidates:ac.filter((a,i)=>a.correlation>=(ac[i-1]?.correlation??-Infinity)&&a.correlation>=(ac[i+1]?.correlation??-Infinity)).sort((a,b)=>b.correlation-a.correlation).slice(0,4).map(({bpm,correlation})=>({bpm,correlation})),confidence:'low; repeated subdivisions and half/double-time ambiguity; not a synchronization grid',key:null,keyStatus:'not reliably measured; no isolated melodic stems or manual pitch confirmation'};
    }
    await ctx.close();
    return {file,bytes:byteLength,channels:signals.length,sampleRateHz:rate,decodedDurationSeconds:Math.round(duration*1000)/1000,samplePeakDbfs:db(peak),estimatedTruePeakDbtp:db(reconstructed),rmsDbfs:db(Math.sqrt(sum/(n*signals.length))),integratedLufs:Number.isFinite(integrated)?integrated:null,maxShortTermLufs:Number.isFinite(maxShort)?maxShort:null,fullScaleOrOverSamples:rails,start5msPeakDbfs:db(startPeak),end5msPeakDbfs:db(endPeak),largestAdjacentStep:maxAdjacent,tempo,key:null,keyStatus:'待人工或专业分析确认'};
   },file);
   for(const k of ['samplePeakDbfs','estimatedTruePeakDbtp','rmsDbfs','integratedLufs','maxShortTermLufs','start5msPeakDbfs','end5msPeakDbfs','largestAdjacentStep'])if(result[k]!==null)result[k]=Math.round(result[k]*1000)/1000;
   result.sha256=require('crypto').createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
   results.push(result); console.log(file + ' LUFS ' + result.integratedLufs + ' peak ' + result.samplePeakDbfs + ' estimated TP ' + result.estimatedTruePeakDbtp);
  }
 } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
 const analysis={schemaVersion:1,date:licensedOnly?new Date().toISOString().slice(0,10):'2026-10-01',scope:licensedOnly?'Original CC0 source files; decoded/resampled to 48kHz for measurement only. No media modified.':'Existing audio files; decoded/resampled to 48kHz by Microsoft Edge WebAudio. No media modified.',measurement:{loudness:'BS.1770 K-weight coefficients at 48kHz, 400ms blocks/100ms hop, -70LUFS absolute and -10LU relative gates; files under 400ms zero-pad the energy window.',truePeak:'4x 24-tap Blackman-windowed sinc reconstruction estimate; not a certified meter.',rms:'Unweighted channel-and-time mean square of entire decoded file; silence included.',disclaimer:'Source-file metrics do not prove the combined gameplay output is clipping-free or perceptually approved. The direction draft provides priorities and -6dB ducking but no absolute LUFS bands.'},files:results};
 fs.writeFileSync(path.join(audioDir,licensedOnly?'cc0-analysis.json':'audio-analysis.json'),JSON.stringify(analysis,null,2)+'\n');
 console.log('Analyzed ' + results.length + ' audio files');
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

