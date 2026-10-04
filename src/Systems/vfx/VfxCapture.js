/** Optional capture control; records actual canvas and mixed game audio, never drives gameplay. */
export default function installVfxCapture(s,vfx){
 if(!new URLSearchParams(location.search).has('vfxCapture'))return;
 const button=document.createElement('button');button.textContent='录制下一轮飞弹';s.panel.append(button);
 const status=document.createElement('output');status.setAttribute('aria-label','特效录制状态');s.panel.append(status);
 let recorder,stream,audio,chunks=[],armed=false,stopAt=null,peakSaved=false,flightSaved=false,warningSaved=false,record=null;
 const telemetry=document.createElement('output');telemetry.setAttribute('aria-label','飞弹距离');telemetry.style.display='block';s.panel.append(telemetry);
 const saved=document.createElement('div'),urls=[];s.panel.append(saved);
 const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');urls.push(url);a.href=url;a.download=name;a.textContent=name;a.style.cssText='display:block;color:#aee8ff';saved.append(a);a.click();};
 button.onclick=()=>{if(armed||recorder?.state==='recording')return;armed=true;status.textContent='等待自然触发飞弹';};
 const tick=()=>{
  const a=s.encounter.pressure.arsenal.action,p=s.player.body.center,b=s.boss.body.center;
  const separation=Math.hypot(p.x-b.x,p.y-b.y);
  telemetry.textContent=`距离 ${Math.round(separation)} · 时钟 ${Math.round(s.encounter.clock/1000)}s · ${a?.kind||s.encounter.pressure.skills.action?.kind||'等待'} · 飞行 ${Math.round(record?.maxTravel||0)} · 可出招 ${s.encounter.canBossAttack()} · 射线 ${s.encounter.pressure.clearLine(b,p)} · 下次 ${Math.round(s.encounter.nextAttack/1000)}`;
  if(armed&&a?.kind==='missiles'){
   armed=false;chunks=[];record={castId:a.castId,warningMs:a.warningMs,canvas:[s.scale.width,s.scale.height],zoom:s.cameras.main.zoom,startDistance:separation,maxDistance:separation,maxTravel:0,shots:0,samples:[],inputs:[],metricsBefore:{...vfx.metrics}};stream=s.game.canvas.captureStream(60);
   if(s.sound.context&&s.sound.masterVolumeNode){audio=s.sound.context.createMediaStreamDestination();s.sound.masterVolumeNode.connect(audio);for(const track of audio.stream.getAudioTracks())stream.addTrack(track);}
   recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:14000000});
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   recorder.onstop=()=>{save(new Blob(chunks,{type:'video/webm'}),'missile-fan-live.webm');stream.getTracks().forEach(t=>t.stop());if(audio)s.sound.masterVolumeNode.disconnect(audio);record.metricsAfter={...vfx.metrics};save(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}),'missile-fan-data.json');status.textContent='录制完成 '+JSON.stringify(vfx.metrics);};
   recorder.start();stopAt=null;peakSaved=false;flightSaved=false;warningSaved=false;status.textContent='正在录制真实战斗';
  }
  if(recorder?.state==='recording'){
   record.maxDistance=Math.max(record.maxDistance,separation);record.shots=Math.max(record.shots,a?.fired||0);
   for(const m of a?.missiles||[])record.maxTravel=Math.max(record.maxTravel,m.travel);
   if(!record.samples.length||vfx.now-record.samples.at(-1).at>=100)record.samples.push({at:vfx.now,clock:s.encounter.clock,player:[p.x,p.y],boss:[b.x,b.y],distance:separation,travel:record.maxTravel,shots:record.shots,zoom:s.cameras.main.zoom,controls:[...s.panel.querySelectorAll('[aria-pressed="true"]')].map(el=>el.textContent),projectiles:(a?.missiles||[]).filter(m=>!m.done).map(m=>({index:m.index,x:m.x,y:m.y,angle:m.angle,locked:m.locked}))});
   if(!warningSaved&&a?.stage==='warning'&&vfx.now-record.samples[0].at>=500){warningSaved=true;s.game.events.once('postrender',()=>s.game.canvas.toBlob(b=>save(b,'missile-fan-warning.png')));}
   if(!flightSaved&&record.shots>=8&&record.maxTravel>=400){flightSaved=true;s.game.events.once('postrender',()=>s.game.canvas.toBlob(b=>save(b,'missile-fan-flight.png')));}
   if(!peakSaved&&vfx.effects.some(f=>f.name==='explosion')){peakSaved=true;s.game.events.once('postrender',()=>s.game.canvas.toBlob(b=>save(b,'missile-fan-impact.png')));}
   if(a?.kind!=='missiles')stopAt??=vfx.now+1600;
   if(stopAt!==null&&vfx.now>=stopAt)recorder.stop();
  }
 };
 const logKey=e=>{if(recorder?.state==='recording')record.inputs.push({clock:s.encounter.clock,key:e.code,type:e.type});};
 s.input.keyboard.on('keydown',logKey);s.input.keyboard.on('keyup',logKey);
 s.events.on('postupdate',tick);s.events.once('shutdown',()=>{s.events.off('postupdate',tick);if(recorder?.state==='recording')recorder.stop();s.input.keyboard.off('keydown',logKey);s.input.keyboard.off('keyup',logKey);button.remove();status.remove();telemetry.remove();saved.remove();for(const url of urls)URL.revokeObjectURL(url);});
}
