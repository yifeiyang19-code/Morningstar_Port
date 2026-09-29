/** Review-only original-pixel poses inside FullPortScene; never replaces combat animation. */
export const poseReviewEnabled=()=>new URLSearchParams(location.search).has('scavengerPoses');
export function preloadPoseReview(s){if(!poseReviewEnabled())return;for(const name of ['neutral','lower','raise','fire'])s.load.image('scavenger-pose-'+name,`assets/vfx/mech/blue/scavenger-call/${name}.png`);}
export default function installPoseReview(s){
 if(!poseReviewEnabled())return;
 const names=['neutral','lower','raise','fire'],labels=['原始待机','01 压低 · 双脚支撑','02 举臂 · 发射口朝天','03 发射 · 后坐 / 开口'];
 const p=s.player.body,ground=p.bottom,x=p.center.x;
 const sprites=names.map((name,i)=>s.add.image(x+(i-1.5)*660,ground,'scavenger-pose-'+name).setOrigin(.5,112/128).setScale(25/6).setDepth(695));
 const texts=sprites.map((o,i)=>s.add.text(o.x,ground-370,labels[i],{fontFamily:'sans-serif',fontSize:'32px',color:'#d5f1ff',backgroundColor:'#102332'}).setOrigin(.5,1).setDepth(696));
 const note=s.add.text(x,ground-510,'清道夫 · 阶段 1 关键姿势审阅（非战斗演示）\n原像素 ×2 画布像素 / Boss 25/6 / 镜头 0.48',{fontFamily:'sans-serif',fontSize:'34px',align:'center',color:'#eefaff',backgroundColor:'#102332'}).setOrigin(.5,1).setDepth(696);
 const button=document.createElement('button');button.textContent='导出清道夫三姿势';s.panel.append(button);
 const urls=[];button.onclick=()=>s.game.events.once('postrender',()=>s.game.canvas.toBlob(blob=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);urls.push(a.href);a.download='scavenger-keyposes-live.png';a.textContent=a.download;s.panel.append(a);a.click();}));
 const tick=()=>{const show=s.inspection;const p=s.player.body;for(let i=0;i<sprites.length;i++){sprites[i].setPosition(p.center.x+(i-1.5)*660,p.bottom);texts[i].setPosition(sprites[i].x,p.bottom-370);}note.setPosition(p.center.x,p.bottom-510);for(const o of [...sprites,...texts,note])o.setVisible(show);if(show)s.boss.setVisible(false);};
 s.events.on('postupdate',tick);s.events.once('shutdown',()=>{s.events.off('postupdate',tick);button.remove();urls.forEach(URL.revokeObjectURL);});
}
