/** Optional capture control; records actual canvas and mixed game audio, never drives gameplay. */
export default function installVfxCapture(s,vfx){
 if(!new URLSearchParams(location.search).has('vfxCapture'))return;
 const button=document.createElement('button');button.textContent='录制下一轮飞弹';s.panel.append(button);
 const status=document.createElement('output');status.setAttribute('aria-label','特效录制状态');s.panel.append(status);
 let recorder,stream,audio,chunks=[],armed=false,stopAt=null,peakSaved=false;
 const save=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
 button.onclick=()=>{if(armed||recorder?.state==='recording')return;armed=true;status.textContent='等待自然触发飞弹';};
 const tick=()=>{
  const a=s.encounter.pressure.arsenal.action;
  if(armed&&a?.kind==='missiles'){
   armed=false;chunks=[];stream=s.game.canvas.captureStream(60);
   if(s.sound.context&&s.sound.masterVolumeNode){audio=s.sound.context.createMediaStreamDestination();s.sound.masterVolumeNode.connect(audio);for(const track of audio.stream.getAudioTracks())stream.addTrack(track);}
   recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:14000000});
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   recorder.onstop=()=>{save(new Blob(chunks,{type:'video/webm'}),'missile-live.webm');stream.getTracks().forEach(t=>t.stop());if(audio)s.sound.masterVolumeNode.disconnect(audio);status.textContent='录制完成 '+JSON.stringify(vfx.metrics);};
   recorder.start();stopAt=null;peakSaved=false;status.textContent='正在录制真实战斗';
  }
  if(recorder?.state==='recording'){
   if(!peakSaved&&vfx.effects.some(f=>f.name==='explosion')){peakSaved=true;s.game.events.once('postrender',()=>s.game.canvas.toBlob(b=>save(b,'missile-impact.png')));}
   if(a?.kind!=='missiles')stopAt??=vfx.now+1600;
   if(stopAt!==null&&vfx.now>=stopAt)recorder.stop();
  }
 };
 s.events.on('postupdate',tick);s.events.once('shutdown',()=>{s.events.off('postupdate',tick);if(recorder?.state==='recording')recorder.stop();button.remove();status.remove();});
}
