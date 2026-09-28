// Exterior edges of the union of live rectangles, including one-way deck surfaces.
// Directed edges keep terrain on their right; reversing direction follows the same contour leftward.
export default class TerrainCurrentPath {
  constructor(rects,dir=1) {
    this.rects=rects;this.edges=[];this.outgoing=new Map();
    const xs=[...new Set(rects.flatMap(r=>[r[0],r[0]+r[2]]))].sort((a,b)=>a-b);
    const ys=[...new Set(rects.flatMap(r=>[r[1],r[1]+r[3]]))].sort((a,b)=>a-b),seen=new Set();
    const add=(x1,y1,x2,y2,nx,ny)=>{
      if(this.inside((x1+x2)/2-nx*0.5,(y1+y2)/2-ny*0.5))return;
      if(dir<0)[x1,y1,x2,y2]=[x2,y2,x1,y1];
      const key=`${x1},${y1},${x2},${y2}`;if(seen.has(key))return;seen.add(key);
      const length=Math.hypot(x2-x1,y2-y1),edge={x1,y1,x2,y2,nx,ny,length,dx:(x2-x1)/length,dy:(y2-y1)/length};
      this.edges.push(edge);const start=`${x1},${y1}`;if(!this.outgoing.has(start))this.outgoing.set(start,[]);this.outgoing.get(start).push(edge);
    };
    for(const [x,y,w,h] of rects){
      const xx=xs.filter(v=>v>=x&&v<=x+w),yy=ys.filter(v=>v>=y&&v<=y+h);
      for(let i=1;i<xx.length;i++){add(xx[i-1],y,xx[i],y,0,1);add(xx[i],y+h,xx[i-1],y+h,0,-1);}
      for(let i=1;i<yy.length;i++){add(x+w,yy[i-1],x+w,yy[i],-1,0);add(x,yy[i],x,yy[i-1],1,0);}
    }
  }
  inside(x,y){return this.rects.some(([rx,ry,w,h])=>x>rx&&x<rx+w&&y>ry&&y<ry+h);}
  startBelow(x,y) {
    const edge=this.edges.filter(e=>e.ny===1&&Math.min(e.x1,e.x2)<=x&&Math.max(e.x1,e.x2)>=x&&e.y1>=y-8&&e.y1<y+440).sort((a,b)=>a.y1-b.y1)[0];
    return edge?{edge,offset:Math.abs(x-edge.x1),x,y:edge.y1-10,corners:0}:null;
  }
  advance(cursor,distance){
    for(let i=0;i<40&&distance>0;i++){
      const edge=cursor.edge,step=Math.min(distance,edge.length-cursor.offset);cursor.offset+=step;distance-=step;
      cursor.x=edge.x1+edge.dx*cursor.offset-edge.nx*10;cursor.y=edge.y1+edge.dy*cursor.offset-edge.ny*10;
      if(cursor.offset>=edge.length-0.001){
        const next=(this.outgoing.get(`${edge.x2},${edge.y2}`)||[]).slice().sort((a,b)=>(b.dx*edge.dx+b.dy*edge.dy)-(a.dx*edge.dx+a.dy*edge.dy))[0];
        if(!next)return false;if(next.dx!==edge.dx||next.dy!==edge.dy)cursor.corners++;
        cursor.edge=next;cursor.offset=0;
      }
    }
    const edge=cursor.edge;
    cursor.x=edge.x1+edge.dx*cursor.offset-edge.nx*10;cursor.y=edge.y1+edge.dy*cursor.offset-edge.ny*10;
    return true;
  }
}
