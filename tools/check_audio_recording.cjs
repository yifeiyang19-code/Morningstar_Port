const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module'),assert=require('node:assert/strict');
const bundle=path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json'),{chromium}=createRequire(bundle)('playwright');
const recording=process.argv[2]||'audio-core-live.webm';assert.equal(recording,path.basename(recording),'recording argument is a local basename');
const prefix=recording==='audio-core-live.webm'?'recording':path.parse(recording).name;
(async()=>{const browser=await chromium.launch({headless:true,channel:'msedge'});try {
 const page=await browser.newPage(); await page.goto('http://127.0.0.1:8010/tools/audio-audition.html');
 const result=await page.evaluate(async fileName=>{
  const video=document.createElement('video');video.src='../artifacts/audio/'+fileName;video.muted=true;document.body.append(video);
  await new Promise((ok,no)=>{video.onloadeddata=ok;video.onerror=no;});
  video.currentTime=Number.isFinite(video.duration)?Math.min(10,Math.max(.1,video.duration/2)):1;await new Promise(ok=>video.onseeked=ok);
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;const ctx=canvas.getContext('2d');ctx.drawImage(video,0,0);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;let nonblack=0;for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]>30)nonblack++;
  const context=new AudioContext();const buffer=await context.decodeAudioData(await(await fetch('../artifacts/audio/'+fileName)).arrayBuffer());
  let peak=0,sum=0,n=0;for(let ch=0;ch<buffer.numberOfChannels;ch++)for(const s of buffer.getChannelData(ch)){peak=Math.max(peak,Math.abs(s));sum+=s*s;n++;}
  await context.close();return {width:video.videoWidth,height:video.videoHeight,nonBlackFraction:nonblack/(canvas.width*canvas.height),audioChannels:buffer.numberOfChannels,audioDurationSeconds:buffer.duration,samplePeakDbfs:20*Math.log10(peak||1e-12),rmsDbfs:10*Math.log10(sum/n||1e-24),png:canvas.toDataURL('image/png').split(',')[1]};
 },recording);
 assert.equal(result.width,1920);assert.equal(result.height,1080);assert(result.nonBlackFraction>.05,'real rendered game, no black frame');assert(result.audioChannels>0);assert(result.samplePeakDbfs<0);
 const out=path.resolve(__dirname,'../artifacts/audio');fs.writeFileSync(path.join(out,prefix+'-frame.png'),Buffer.from(result.png,'base64'));delete result.png;
 fs.writeFileSync(path.join(out,prefix+'-check.json'),JSON.stringify(result,null,2));console.log(result);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
