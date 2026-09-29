/** Screen-space status; the pale trailing segment makes continuous loss visible. */
export default class FullPortEnergyView {
 constructor(e){
  this.e=e;const s=e.scene;this.trail=1;this.lastPhase='primary';
  this.root=s.add.container(s.scale.width/2,20).setScrollFactor(0).setDepth(8000);
  this.bar=s.add.graphics();this.label=s.add.text(-260,0,'',{fontFamily:'Microsoft YaHei,sans-serif',fontSize:'20px',color:'#e1f6ff'});
  this.detail=s.add.text(-260,58,'',{fontFamily:'Microsoft YaHei,sans-serif',fontSize:'16px',color:'#c7d9e2'});
  this.root.add([this.bar,this.label,this.detail]);this.update(0);
  this.scan=s.add.sprite(0,0,'pathbreaker_energy',0).setTint(0x7cd9ff).setScale(4).setDepth(52).setVisible(false);
 }
 update(dt){
  const e=this.e,m=e.energy,phase=m.phase,emergency=phase==='berserk',value=emergency?m.emergencyRemaining/60000:m.remaining;
  if(phase!==this.lastPhase){this.trail=value;this.lastPhase=phase;}
  const target=phase==='primary'?Math.min(1,value+2500/m.primaryMs*m.drainMultiplier):value;
  this.trail=Math.max(value,this.trail+(target-this.trail)*Math.min(1,dt/700));
  const g=this.bar,w=520;g.clear().fillStyle(0x071722,.94).fillRect(-274,-10,548,104).fillStyle(0x263a48).fillRect(-260,31,w,18);
  g.fillStyle(0xffe7bb,.8).fillRect(-260,31,w*this.trail,18).fillStyle(emergency?0xff6328:0x61cfdf).fillRect(-260,31,w*value,18);
  if(e.energy.canAttack&&!e.scene.inspection){const pulse=(e.clock%900)/900,x=-260+w*value;g.fillStyle(0xffe7bb,1-pulse).fillRect(x+18*pulse,31+14*pulse,3,6);}
  const title={primary:'BOSS 主能源',transition:'主能源耗尽 · 应急启动',berserk:'狂暴 · 应急储能',scan:'扫描 Morningstar',retreat:'修复需求确认 · 撤离',victory:'Boss 已撤离'}[phase];
  this.label.setText(`${title}${phase==='primary'?'  '+(value*100).toFixed(2)+'%':emergency?'  '+Math.ceil(m.emergencyRemaining/1000)+'s':''}`);
  this.detail.setText(phase==='primary'?`流失 ×${m.drainMultiplier.toFixed(3)} · 环境命中 ${m.environmentHits}${e.debugEnergy?' · 调试主能源 60s':''}${e.scene.inspection?' · 已暂停':''}`:emergency?'坚持生还 · 炮台 / 发动机仍可用':phase==='scan'?`扫描 ${Math.min(100,Math.floor(m.phaseElapsed/70))}% · 需要修复`:phase==='retreat'?'修复优先 · 正在离开港口':'');
  if(this.scan){const b=e.scene.boss.body;this.scan.setVisible(phase==='scan').setPosition(b.center.x,b.center.y).setFrame(Math.floor(e.clock/100)%6).setAlpha(.45+.2*Math.sin(e.clock/150));}
 }
}
