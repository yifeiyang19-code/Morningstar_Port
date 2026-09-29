const EPS=.001;
const key=p=>`${Math.round(p.x*1000)},${Math.round(p.y*1000)}`;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const inside=(p,r)=>p.x>r[0]+EPS&&p.x<r[0]+r[2]-EPS&&p.y>r[1]+EPS&&p.y<r[1]+r[3]-EPS;
/** Exposed collision outline, not art bounds. Recomputed when live geometry changes. */
export function surfaceContour(scene,field){
 const rects=scene.arena.allRects,ramps=(scene.layout?.stairs||[]).filter(r=>!r.requiresB||scene.facilities?.returnUnlocked);
 if(field.rect&&!rects.includes(field.rect)||field.ramp&&!ramps.includes(field.ramp))return null;
 const x=field.rect?field.rect[0]+field.offset:field.x;
 const origin={x,y:field.rect?field.rect[1]:field.ramp?field.ramp.y1+(field.ramp.y2-field.ramp.y1)*(x-field.ramp.x1)/(field.ramp.x2-field.ramp.x1):field.y};
 if(!Number.isFinite(origin.x)||!Number.isFinite(origin.y))return null;
 const near=rects.filter(r=>r[0]<=x+901&&r[0]+r[2]>=x-901&&r[1]<=origin.y+901&&r[1]+r[3]>=origin.y-901);
 const raw=[];
 for(const r of near){const [a,b,w,h]=r;for(const [x1,y1,x2,y2,nx,ny] of [[a,b,a+w,b,0,-1],[a+w,b,a+w,b+h,1,0],[a+w,b+h,a,b+h,0,1],[a,b+h,a,b,-1,0]])raw.push({a:{x:x1,y:y1},b:{x:x2,y:y2},nx,ny,rect:r});}
 for(const r of ramps){if(Math.max(r.x1,r.x2)<x-901||Math.min(r.x1,r.x2)>x+901||Math.max(r.y1,r.y2)<origin.y-901||Math.min(r.y1,r.y2)>origin.y+901)continue;const a=r.x1<r.x2?{x:r.x1,y:r.y1}:{x:r.x2,y:r.y2},b=r.x1<r.x2?{x:r.x2,y:r.y2}:{x:r.x1,y:r.y1},len=Math.hypot(b.x-a.x,b.y-a.y);raw.push({a,b,nx:(b.y-a.y)/len,ny:-(b.x-a.x)/len,ramp:r});}
 const fingerprint=raw.map(e=>[e.a.x,e.a.y,e.b.x,e.b.y]).flat().join(',')+'@'+key(origin);
 if(field._contourKey===fingerprint)return field._contour;
 const edges=[],seen=new Set(),nodes=new Map();
 const add=e=>{const ka=key(e.a),kb=key(e.b),id=[ka,kb].sort().join('|');if(ka===kb||seen.has(id))return;seen.add(id);e.id=edges.length;e.length=Math.hypot(e.b.x-e.a.x,e.b.y-e.a.y);edges.push(e);for(const [k,p]of[[ka,e.a],[kb,e.b]]){if(!nodes.has(k))nodes.set(k,{p,edges:[]});nodes.get(k).edges.push(e);}};
 for(const e of raw){const d={x:e.b.x-e.a.x,y:e.b.y-e.a.y},dd=d.x*d.x+d.y*d.y,ts=[0,1];
  const split=p=>{const t=((p.x-e.a.x)*d.x+(p.y-e.a.y)*d.y)/dd;if(t>1e-9&&t<1-1e-9&&Math.abs(cross({x:p.x-e.a.x,y:p.y-e.a.y},d))<EPS*Math.sqrt(dd))ts.push(t);};split(origin);
  for(const f of raw){const v={x:f.b.x-f.a.x,y:f.b.y-f.a.y},q={x:f.a.x-e.a.x,y:f.a.y-e.a.y},den=cross(d,v);if(Math.abs(den)<EPS){split(f.a);split(f.b);continue;}const t=cross(q,v)/den,u=cross(q,d)/den;if(t>1e-9&&t<1-1e-9&&u>=-EPS&&u<=1+EPS)ts.push(t);}
  ts.sort((a,b)=>a-b);for(let i=1;i<ts.length;i++){if((ts[i]-ts[i-1])*Math.sqrt(dd)<EPS)continue;const a=lerp(e.a,e.b,ts[i-1]),b=lerp(e.a,e.b,ts[i]),mid=lerp(a,b,.5),outside={x:mid.x+e.nx*.05,y:mid.y+e.ny*.05};if(near.some(r=>inside(outside,r)))continue;if(e.ramp&&near.some(r=>inside(mid,r)))continue;add({...e,a,b});}
 }
 const start=nodes.get(key(origin));if(!start)return null;
 const other=(e,k)=>key(e.a)===k?e.b:e.a;
 const choices=start.edges.map(e=>({e,p:other(e,key(origin))})).sort((a,b)=>(a.p.x-origin.x)-(b.p.x-origin.x));
 if(!choices.length)return null;
 function walk(first,budget,side){let at=origin,e=first,dist=0;const segments=[],visited=new Set();while(e&&dist<budget-EPS&&!visited.has(e.id)){visited.add(e.id);const to=other(e,key(at)),len=Math.hypot(to.x-at.x,to.y-at.y),take=Math.min(len,budget-dist),end=lerp(at,to,take/len);segments.push({x1:at.x,y1:at.y,x2:end.x,y2:end.y,nx:e.nx,ny:e.ny,side,from:dist,to:dist+take,length:take});dist+=take;if(take<len-EPS)return {segments,length:dist};if(key(to)===key(origin))return {segments,length:dist,loop:true};const dx=to.x-at.x,dy=to.y-at.y;const next=(nodes.get(key(to))?.edges||[]).filter(n=>n!==e&&!visited.has(n.id)).sort((a,b)=>{const pa=other(a,key(to)),pb=other(b,key(to));return ((pb.x-to.x)*dx+(pb.y-to.y)*dy)/b.length-((pa.x-to.x)*dx+(pa.y-to.y)*dy)/a.length;});at=to;e=next[0];}return {segments,length:dist};}
 let leftEdge=choices[0].p.x<origin.x-EPS?choices[0].e:null,rightEdge=choices.at(-1).p.x>origin.x+EPS?choices.at(-1).e:null;
 // Landing exactly on a box corner still turns down its exposed side.
 if(choices.length>1){leftEdge??=choices.find(c=>c.e!==rightEdge)?.e;rightEdge??=choices.find(c=>c.e!==leftEdge)?.e;}
 const circuit=walk(leftEdge||rightEdge,901,'left'),budget=circuit.loop?Math.min(450,circuit.length/2):450;
 const left=walk(leftEdge,budget,'left'),right=walk(rightEdge,budget,'right');
 const result={origin,segments:[...left.segments,...right.segments],leftLength:left.length,rightLength:right.length,length:left.length+right.length};field._contourKey=fingerprint;field._contour=result;return result;
}
/** Contact is against the exposed side of each segment, including walls/undersides. */
export function contourContact(contour,body,front=450){
 if(!contour)return false;
 return contour.segments.some(s=>{if(front<=s.from)return false;const t=Math.min(1,(front-s.from)/s.length),x2=s.x1+(s.x2-s.x1)*t,y2=s.y1+(s.y2-s.y1)*t;
  const left=body.left??body.x,right=body.right,top=body.top??body.y,bottom=body.bottom,cx=(left+right)/2,cy=(top+bottom)/2;
  if((cx-(s.x1+x2)/2)*s.nx+(cy-(s.y1+y2)/2)*s.ny<-2)return false;
  let lo=0,hi=1;for(const [a,d,min,max]of[[s.x1,x2-s.x1,left-12,right+12],[s.y1,y2-s.y1,top-12,bottom+12]]){if(Math.abs(d)<EPS){if(a<min||a>max)return false;}else{const p=(min-a)/d,q=(max-a)/d;lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));if(lo>hi)return false;}}return true;
 });
}
