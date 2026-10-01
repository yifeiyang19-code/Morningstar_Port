
export function buildBridge(ctx){
 const {d,deck,nextId}=ctx;
 // BROKEN BRIDGE: C3 screen stays open pending its separate bridge rebuild.
 // Removed span and recovery ledges are absent from physics, navigation and art.
 for(const [x,end,y] of [[160,3232,128],[3232,5184,128],[5510,8470,320],[12960,17140,480],[17500,21140,288],[21500,25596,128],[25956,29376,128],[29376,32448,128]]){
   const r=deck('Broken bridge main',x,y,end-x,80);r.breakable=true;
   d.art.push({id:nextId(),kind:'trussRun',x,y:y+86,w:end-x,h:210,layer:8});
 }
 // 2026-10-01: Cargo gap recovery platform removed by user; retain later object IDs.
 nextId();
 for(const [x,y,w] of [[13500,1392,1260],[14590,1136,1280],[16400,1040,1900],[20700,512,1900],[24900,512,1900]])deck('Bridge recovery catwalk',x,y,w,40);
}
