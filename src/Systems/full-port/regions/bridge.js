
export function buildBridge(ctx){
 const {d,deck,nextId}=ctx;
 // BROKEN BRIDGE: C3 screen stays open pending its separate bridge rebuild.
 // Removed span and recovery ledges are absent from physics, navigation and art.
 for(const [x,end,y] of [[160,3232,128],[3232,5184,128],[5510,8470,320],[12960,17140,480],[17500,21140,288],[21500,25596,128],[25956,29376,128],[29376,32448,128]]){
   const r=deck('Broken bridge main',x,y,end-x,80);r.breakable=true;
   const truss={id:nextId(),kind:'trussRun',x,y:y+86,w:end-x,h:210,layer:8};
   d.art.push(truss);
   // Immutable texture roots survive core-owned collision/art splitting.
   const spanKey=x===3232?'cargo-hover-west':x===5510?'cargo-hover-east':null;
   if(spanKey){
     const meta={bridgeSpanKey:spanKey,bridgeRootId:r.id,bridgeStartX:x,bridgeEndX:end,
       bridgeDeckY:y,bridgeStyle:'cargo-hover',bridgeOriginalStartState:x===5510?'blast':'joined',
       bridgeOriginalEndState:x===3232?'blast':'joined'};
     Object.assign(r,meta);Object.assign(d.art.find(o=>o.id===r.id),meta);Object.assign(truss,meta);
   }
   // Formal bridge art keeps its immutable root phase through cuts and repairs.
   const formalKey=({12960:'bridge-formal-sp03',17500:'bridge-formal-sp04',21500:'bridge-formal-sp05',25956:'bridge-formal-sp06'})[x];
   if(formalKey){
     const meta={bridgeSpanKey:formalKey,bridgeRootId:r.id,bridgeStartX:x,bridgeEndX:end,
       bridgeDeckY:y,bridgeStyle:'hover-formal',bridgeOriginalStartState:x===12960?'tear':'native',
       bridgeOriginalEndState:end===29376?'joined':'native'};
     Object.assign(r,meta);Object.assign(d.art.find(o=>o.id===r.id),meta);Object.assign(truss,meta);
   }
   // Only hide this bridge-owned legacy truss; the tower landing stays intact.
   if(x===29376)truss.bridgeRoofLegacyOnly=true;
 }
 // 2026-10-01: Cargo gap recovery platform removed by user; retain later object IDs.
 nextId();
 for(const [x,y,w] of [[13500,1392,1260],[14590,1136,1280],[16400,1040,1900],[20700,512,1900],[24900,512,1900]])deck('Bridge recovery catwalk',x,y,w,40);
}
