// Explicit debug-only initial-position fixture and evidence capture.
// Movement after setup is always the player's real input; no sample injection.
import { FLOORS } from '../full-port/FullPortLayout.js';
export function installCunningPreviewControls(scene,options={}){
  const isolated=options.diagnosticSinglePloy??true;
  const host=document.createElement('details');host.open=true;
  Object.assign(host.style,{position:'fixed',right:'10px',top:'130px',zIndex:10000,width:'280px',padding:'8px',background:'#061520ee',color:'#e5f4ff',font:'12px monospace'});
  host.innerHTML='<summary>Boss AI 诊断 · 阶段 II</summary><p>只布置初始演员，后续用真实 A/D、Dash、Q。'+(isolated?'隔离无关单招。':'保留原生单招，供真实威胁画像验收。')+'不改HP、技能或时钟。</p>';
  const output=document.createElement('output');output.setAttribute('aria-label','Boss AI 实时状态');output.style.whiteSpace='pre-wrap';
  const inputs=[],samples=[];let recorder,chunks=[],videoSaved=null,scenario='herding',lastSample=-Infinity,captureSerial=0,pendingCapture=null;
  const e=scene.encounter,game=scene.game;game.canvas.tabIndex=0;
  const save=async(name,blob)=>{const r=await fetch('/__boss_ai_artifact/'+encodeURIComponent(name),{method:'POST',body:blob});if(!r.ok)throw Error(await r.text());const result=await r.json();output.dataset.lastSaved=result.path;};
  const capture=()=>{if(pendingCapture)return pendingCapture;const current=pendingCapture=new Promise((resolve,reject)=>game.renderer.snapshot(frame=>{if(!(frame instanceof HTMLImageElement)){reject(Error('实机截帧未返回图像'));return;}fetch(frame.src).then(r=>r.blob()).then(resolve,reject);},'image/png'));current.then(()=>{pendingCapture=null;},()=>{pendingCapture=null;});return current;};
  const button=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=()=>Promise.resolve().then(fn).catch(error=>{host.dataset.error=error.stack;output.textContent=error.stack;});host.append(b);};
  button('布置首局起点（仅定位）',()=>{
    if(scene.cunning?.snapshot().current||inputs.some(i=>(i.key&&['a','d','q','f',' '].includes(i.key.toLowerCase()))||i.type==='native-panel-click'))throw Error('已有实际操作，请按R开始新的初始位置夹具');
    scene.clearHeldKeys();game.loop.wake();scene.bossTraversal.cancelApproach('diagnostic-initial-position');scene.place(scene.player,1700,FLOORS.G);scene.place(scene.boss,1350,FLOORS.G-80);
    const traversal=scene.bossTraversal;
    if(traversal.blocked(scene.boss.body.center.x,scene.boss.body.center.y)){
      const candidates=[];for(let dx=-512;dx<=512;dx+=32)for(let dy=-128;dy<=128;dy+=32){const point={x:1350+dx,y:FLOORS.G-80+dy-scene.boss.body.height/2};const distance=1700-point.x;if(distance>300&&distance<800&&!traversal.blocked(point.x,point.y)&&traversal.visibleAt(point))candidates.push({...point,score:Math.hypot(dx,dy)});}candidates.sort((a,b)=>a.score-b.score);if(!candidates.length)throw Error('无无遮挡的初始Boss位置，拒绝夹具');scene.place(scene.boss,candidates[0].x,candidates[0].y+scene.boss.body.height/2);
    }
    // Keep the native traversal and attack preparation; only unrelated selection is isolated.
    inputs.length=0;samples.length=0;scenario='herding-'+Date.now();
    host.dataset.fixture=JSON.stringify({playerX:1700,bossX:scene.boss.body.center.x,bossFeet:scene.boss.body.bottom,floor:FLOORS.G,phase:'II',nativeFallback:!isolated,ordinarySingleAttacksEnabled:!isolated,coreInstalled:!!scene.cunning?.adapter.core?.playerProfile,profileSource:scene.cunning?.adapter.core?.playerProfile?'core-observed-events':'legacy-learning',dependency:window.__bossAiPreviewDependency??null,initialPositionOnly:true});
  });
  button('开始实机录像',()=>{
    if(recorder?.state==='recording')throw Error('录像已在进行');
    chunks=[];const stream=game.canvas.captureStream(30);
    const mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3000000});
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    videoSaved=new Promise((resolve,reject)=>{recorder.onstop=()=>save(scenario+'.webm',new Blob(chunks,{type:mime})).then(resolve,reject).finally(()=>stream.getTracks().forEach(t=>t.stop()));});
    recorder.start(1000);
  });
  button('停止录像并保存证据',async()=>{
    if(recorder?.state==='recording')recorder.stop();
    await save(scenario+'.json',new Blob([JSON.stringify({fixture:JSON.parse(host.dataset.fixture||'null'),inputs,samples,audit:e.audit},null,2)],{type:'application/json'}));
    await save(scenario+'-live.png',await capture());
    if(videoSaved)await videoSaved;
    output.dataset.saved='complete';
  });
  const textCapture=item=>{if(!host.dataset.fixture)return;const name=scenario+'-'+(++captureSerial)+'-'+item.id;capture().then(blob=>save(name+'.png',blob)).catch(error=>{host.dataset.error=error.message;});};
  scene.events.on('battle-text-shown',textCapture);
  const key=event=>inputs.push({key:event.key,code:event.code,keyCode:event.keyCode,type:event.type,worldAt:e.clock,uiAt:performance.now()});
  const pointer=event=>{const label=event.target?.textContent?.trim();if(['左行','右行','停止左行','停止右行','下穿斜坡','停止下穿斜坡'].includes(label))inputs.push({type:'native-panel-click',control:label,worldAt:e.clock,uiAt:performance.now()});};
  document.addEventListener('click',pointer,true);
  window.addEventListener('keydown',key);window.addEventListener('keyup',key);
  const tick=()=>{
    const b=scene.player.body,snapshot=scene.cunning?.snapshot();
    const state={frame:game.loop.frame,fps:game.loop.actualFps,running:game.loop.running,fixtureError:host.dataset.error??null,inputCount:inputs.length,lastInput:inputs.at(-1),at:e.clock,x:b.center.x,feet:b.bottom,hp:e.hp,view:e.canBossAttack(),left:scene.cunning?.adapter.profile().left,right:scene.cunning?.adapter.profile().right,snapshot,
      pressure:e.pressure.action?{kind:e.pressure.action.kind,stage:e.pressure.action.stage}:null,jet:e.pressure.shaftJet.presentationState(),
      text:scene.battleText?.queue?.snapshot?.()??null};
    if(e.clock-lastSample>=100){samples.push(state);lastSample=e.clock;if(samples.length>3000)samples.shift();}
    output.dataset.state=JSON.stringify(state);
    output.textContent='世界 '+(e.clock/1000).toFixed(1)+'s · HP '+Math.round(e.hp)+'\n玩家 '+Math.round(b.center.x)+' Boss '+Math.round(scene.boss.body.center.x)+'\n画像 ←'+(state.left??0).toFixed(2)+' →'+(state.right??0).toFixed(2)+'\n'+(snapshot?.current?.stage??'等待')+' · 下一局 '+Math.ceil(Math.max(0,(snapshot?.nextAt??0)-e.clock)/1000)+'s\n'+JSON.stringify(snapshot?.history?.at(-1)??{});
  };
  host.append(output);document.body.append(host);scene.events.on('postupdate',tick);
  scene.events.once('shutdown',()=>{if(recorder?.state==='recording')recorder.stop();document.removeEventListener('click',pointer,true);scene.events.off('battle-text-shown',textCapture);window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);scene.events.off('postupdate',tick);host.remove();});
}
