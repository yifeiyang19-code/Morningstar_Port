// Explicit debug-only initial-position fixture and evidence capture.
// Movement after setup is always the player's real input; no sample injection.
import { FLOORS } from '../full-port/FullPortLayout.js';
const ownedControls=new WeakMap();
export const getOwnedCunningPreviewControls=scene=>ownedControls.get(scene)??null;
export function installCunningPreviewControls(scene,options={}){
  const e=scene.encounter;
  if(!scene.ready||!e||scene.cunning?.e!==e||scene.sys?.isActive?.()===false){if(scene.cunningControls===true)delete scene.cunningControls;return null;}
  const owned=ownedControls.get(scene),existing=scene.cunningControls;
  if(existing&&existing!==true&&existing!==owned){owned?.destroy();return existing.e===e?existing:null;}
  if(owned?.e===e&&existing===owned)return owned;
  owned?.destroy();
  const doc=options.document??globalThis.document,win=options.window??globalThis.window;
  let destroyed=false;
  const live=()=>!destroyed&&ownedControls.get(scene)===api&&scene.cunningControls===api&&scene.ready&&scene.encounter===e&&scene.cunning?.e===e&&scene.sys?.isActive?.()!==false;
  const isolated=options.diagnosticSinglePloy??true;
  const host=doc.createElement('details');host.open=true;
  Object.assign(host.style,{position:'fixed',right:'10px',top:'130px',zIndex:10000,width:'280px',padding:'8px',background:'#061520ee',color:'#e5f4ff',font:'12px monospace'});
  host.innerHTML='<summary>Boss AI 诊断 · 阶段 II</summary><p>只布置初始演员，后续用真实 A/D、Dash、Q。'+(isolated?'隔离无关单招。':'保留原生单招，供真实威胁画像验收。')+'不改HP、技能或时钟。</p>';
  const output=doc.createElement('output');output.setAttribute('aria-label','Boss AI 实时状态');output.style.whiteSpace='pre-wrap';
  const inputs=[],samples=[];let recorder,chunks=[],videoSaved=null,scenario='herding',lastSample=-Infinity,captureSerial=0,pendingCapture=null;
  const hasPlayerInput=()=>inputs.some(i=>(i.key&&['a','d','q','f',' '].includes(i.key.toLowerCase()))||i.type==='native-panel-click');
  const beginCapture=(prefix,fixture)=>{
    if(recorder?.state==='recording'||scene.cunning?.snapshot().current||hasPlayerInput())throw Error('已有录像、布局或实际操作，请按R开始新的记录');
    inputs.length=0;samples.length=0;lastSample=-Infinity;captureSerial=0;videoSaved=null;
    scenario=prefix+'-'+Date.now();delete output.dataset.saved;delete output.dataset.lastSaved;
    host.dataset.fixture=JSON.stringify({...fixture,phase:'II',nativeFallback:!isolated,ordinarySingleAttacksEnabled:!isolated,coreInstalled:!!scene.cunning?.adapter.core?.playerProfile,profileSource:scene.cunning?.adapter.core?.playerProfile?'core-observed-events':'legacy-learning',dependency:win.__bossAiPreviewDependency??null,samplingClock:'central-ui'});
  };
  const game=scene.game;game.canvas.tabIndex=0;
  const save=async(name,blob)=>{const r=await fetch('/__boss_ai_artifact/'+encodeURIComponent(name),{method:'POST',body:blob});if(!r.ok)throw Error(await r.text());const result=await r.json();output.dataset.lastSaved=result.path;};
  const capture=()=>{if(pendingCapture)return pendingCapture;const current=pendingCapture=new Promise((resolve,reject)=>game.renderer.snapshot(frame=>{if(!(frame instanceof HTMLImageElement)){reject(Error('实机截帧未返回图像'));return;}fetch(frame.src).then(r=>r.blob()).then(resolve,reject);},'image/png'));current.then(()=>{pendingCapture=null;},()=>{pendingCapture=null;});return current;};
  const button=(text,fn)=>{const b=doc.createElement('button');b.textContent=text;b.onclick=()=>Promise.resolve().then(()=>{if(!live())throw Error('诊断绑定已关闭，请等待新一场');return fn();}).catch(error=>{host.dataset.error=error.stack;output.textContent=error.stack;});host.append(b);};
  button('布置首局起点（仅定位）',()=>{
    if(recorder?.state==='recording'||scene.cunning?.snapshot().current||hasPlayerInput())throw Error('已有录像、布局或实际操作，请按R开始新的初始位置夹具');
    scene.clearHeldKeys();game.loop.wake();scene.bossTraversal.cancelApproach('diagnostic-initial-position');scene.place(scene.player,1700,FLOORS.G);scene.place(scene.boss,1350,FLOORS.G-80);
    const traversal=scene.bossTraversal;
    if(traversal.blocked(scene.boss.body.center.x,scene.boss.body.center.y)){
      const candidates=[];for(let dx=-512;dx<=512;dx+=32)for(let dy=-128;dy<=128;dy+=32){const point={x:1350+dx,y:FLOORS.G-80+dy-scene.boss.body.height/2};const distance=1700-point.x;if(distance>300&&distance<800&&!traversal.blocked(point.x,point.y)&&traversal.visibleAt(point))candidates.push({...point,score:Math.hypot(dx,dy)});}candidates.sort((a,b)=>a.score-b.score);if(!candidates.length)throw Error('无无遮挡的初始Boss位置，拒绝夹具');scene.place(scene.boss,candidates[0].x,candidates[0].y+scene.boss.body.height/2);
    }
    // Keep the native traversal and attack preparation; only unrelated selection is isolated.
    beginCapture('herding',{playerX:1700,bossX:scene.boss.body.center.x,bossFeet:scene.boss.body.bottom,floor:FLOORS.G,initialPositionOnly:true});

  });
  button('记录当前原生起点（不定位）',()=>beginCapture('native-'+(scene.cunning?.adapter.region?.()??'unknown'),{playerX:scene.player.body.center.x,playerFeet:scene.player.body.bottom,bossX:scene.boss.body.center.x,bossFeet:scene.boss.body.bottom,worldAt:e.clock,hp:e.hp,initialPositionOnly:false,actorsUnchanged:true}));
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
    output.dataset.saved='saving';
    if(recorder?.state==='recording')recorder.stop();
    await save(scenario+'.json',new Blob([JSON.stringify({fixture:JSON.parse(host.dataset.fixture||'null'),inputs,samples,audit:e.audit},null,2)],{type:'application/json'}));
    await save(scenario+'-live.png',await capture());
    if(videoSaved)await videoSaved;
    output.dataset.saved='complete';
  });
  const textCapture=item=>{if(!live()||!host.dataset.fixture)return;const name=scenario+'-'+(++captureSerial)+'-'+item.id;capture().then(blob=>save(name+'.png',blob)).catch(error=>{host.dataset.error=error.message;});};
  scene.events.on('battle-text-shown',textCapture);
  const key=event=>{if(live())inputs.push({key:event.key,code:event.code,keyCode:event.keyCode,type:event.type,worldAt:e.clock,uiAt:performance.now()});};
  const pointer=event=>{if(!live())return;const label=event.target?.textContent?.trim();if(['左行','右行','停止左行','停止右行','下穿斜坡','停止下穿斜坡'].includes(label))inputs.push({type:'native-panel-click',control:label,worldAt:e.clock,uiAt:performance.now()});};
  doc.addEventListener('click',pointer,true);
  win.addEventListener('keydown',key);win.addEventListener('keyup',key);
  const tick=()=>{
    if(!live()){api.destroy();return;}
    const b=scene.player.body,snapshot=scene.cunning?.snapshot();
    const state={frame:game.loop.frame,fps:game.loop.actualFps,running:game.loop.running,fixtureError:host.dataset.error??null,inputCount:inputs.length,lastInput:inputs.at(-1),at:e.clock,x:b.center.x,feet:b.bottom,hp:e.hp,view:e.canBossAttack(),left:scene.cunning?.adapter.profile().left,right:scene.cunning?.adapter.profile().right,snapshot,
      pressure:e.pressure.action?{kind:e.pressure.action.kind,stage:e.pressure.action.stage}:null,jet:e.pressure.shaftJet.presentationState(),
      blink:scene.cunning?.adapter.blinkState?.()??null,blinkProfile:scene.cunning?.adapter.blinkBaitProfile?.()?.blink??null,magnetic:e.pressure.magnetic?.presentationState?.()??null,
      arsenal:e.pressure.arsenal?.action?{kind:e.pressure.arsenal.action.kind,stage:e.pressure.arsenal.action.stage,castId:e.pressure.arsenal.action.castId??e.pressure.arsenal.action.id??null}:null,
      native:{phase:e.energy.phase??null,uiAt:scene.clocks?.uiNow??null,worldScale:scene.clocks?.worldScale??null,worldPaused:scene.clocks?.worldPaused??null,inspection:!!scene.inspection,overview:!!scene.overviewOpen,region:scene.cunning?.adapter.region?.()??null,geometry:scene.cunning?.adapter.geometry?.()??null,nextAttack:e.nextAttack??null,nextScare:e.pressure.nextScare??null,meleeSafeUntil:e.pressure.meleeSafeUntil??null,stunUntil:e.stunUntil??null,parryGraceUntil:e.parryGraceUntil??null},
      text:scene.battleText?.queue?.snapshot?.()??null};
    const sampleAt=Number.isFinite(state.native.uiAt)?state.native.uiAt:performance.now();
    if(sampleAt-lastSample>=100){samples.push(state);lastSample=sampleAt;if(samples.length>3000)samples.shift();}
    output.dataset.state=JSON.stringify(state);
    output.textContent='世界 '+(e.clock/1000).toFixed(1)+'s · HP '+Math.round(e.hp)+'\n玩家 '+Math.round(b.center.x)+' Boss '+Math.round(scene.boss.body.center.x)+'\n画像 ←'+(state.left??0).toFixed(2)+' →'+(state.right??0).toFixed(2)+'\n'+(snapshot?.current?.stage??'等待')+' · 下一局 '+Math.ceil(Math.max(0,(snapshot?.nextAt??0)-e.clock)/1000)+'s\n'+JSON.stringify(snapshot?.history?.at(-1)??{});
  };
  host.append(output);doc.body.append(host);scene.events.on('postupdate',tick);
  const api={e,host,output,destroy(){
    if(destroyed)return;destroyed=true;
    if(recorder?.state==='recording')recorder.stop();
    doc.removeEventListener('click',pointer,true);scene.events.off('battle-text-shown',textCapture);
    win.removeEventListener('keydown',key);win.removeEventListener('keyup',key);scene.events.off('postupdate',tick);
    scene.events.off('shutdown',api.destroy);host.remove();
    if(ownedControls.get(scene)===api)ownedControls.delete(scene);
    if(scene.cunningControls===api)delete scene.cunningControls;
  }};
  ownedControls.set(scene,api);scene.cunningControls=api;scene.events.once('shutdown',api.destroy);return api;
}
