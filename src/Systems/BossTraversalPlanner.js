// Geometry-derived flight navigation. Coordinates are Arcade Body centers.
// Only hard solids block a thruster path; one-way descent is handled by the executor.
export default class BossTraversalPlanner {
  constructor(width, height, solids, bodyWidth, bodyHeight, platforms = []) {
    this.step = 32;
    this.cols = Math.ceil(width / this.step);
    this.rows = Math.ceil(height / this.step);
    this.width = width;
    this.height = height;
    this.solids = solids;
    this.platforms = platforms;
    this.halfW = bodyWidth / 2;
    this.halfH = bodyHeight / 2;
    this.free = new Uint8Array(this.cols * this.rows);
    for (let id = 0; id < this.free.length; id++) {
      const p = this.point(id);
      this.free[id] = this.clearAt(p.x, p.y, 8) ? 1 : 0;
    }
  }

  point(id) {
    return { x: (id % this.cols + 0.5) * this.step, y: (Math.floor(id / this.cols) + 0.5) * this.step };
  }

  clearAt(x, y, margin = 0) {
    const left = x - this.halfW - margin, right = x + this.halfW + margin;
    const top = y - this.halfH - margin, bottom = y + this.halfH + margin;
    if (left < 0 || right > this.width || top < 0 || bottom > this.height) return false;
    return !this.solids.some(([sx, sy, w, h]) => right > sx + 0.01 && left < sx + w - 0.01 && bottom > sy + 0.01 && top < sy + h - 0.01);
  }

  clearSegment(a, b, margin = 0) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x-a.x, b.y-a.y) / 8));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!this.clearAt(a.x+(b.x-a.x)*t, a.y+(b.y-a.y)*t, margin)) return false;
    }
    return true;
  }

  clearOfPlatforms(x, y) {
    return !this.platforms.some(([sx,sy,w,h]) => x+this.halfW > sx && x-this.halfW < sx+w && y+this.halfH > sy && y-this.halfH < sy+h);
  }

  nearest(p, requireLink = false, landing = false) {
    const cx = Math.floor(p.x / this.step), cy = Math.floor(p.y / this.step);
    let best = -1, distance = Infinity;
    for (let y = Math.max(0, cy-12); y <= Math.min(this.rows-1, cy+12); y++) {
      for (let x = Math.max(0, cx-12); x <= Math.min(this.cols-1, cx+12); x++) {
        const id = y*this.cols+x;
        if (!this.free[id]) continue;
        const q = this.point(id), d = Math.hypot(q.x-p.x, q.y-p.y);
        if (landing && !this.clearOfPlatforms(q.x,q.y)) continue;
        if (d < distance && (!requireLink || this.clearSegment(p,q))) { best = id; distance = d; }
      }
    }
    return best;
  }

  plan(start, target) {
    const startId = this.nearest(start, true), endId = this.nearest(target, false, true);
    if (startId < 0 || endId < 0) return { points: [], reason: "no-clear-endpoint" };
    const end = this.point(endId);
    const cost = new Float64Array(this.free.length).fill(Infinity);
    const parent = new Int32Array(this.free.length).fill(-1);
    const closed = new Uint8Array(this.free.length);
    const heap = [];
    const push = (id, score) => {
      let i = heap.length; heap.push({ id, score });
      while (i > 0) {
        const p = (i-1)>>1;
        if (heap[p].score <= score) break;
        [heap[p],heap[i]] = [heap[i],heap[p]]; i = p;
      }
    };
    const pop = () => {
      const first = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let i = 0;
        while (true) {
          let c = i*2+1;
          if (c >= heap.length) break;
          if (c+1 < heap.length && heap[c+1].score < heap[c].score) c++;
          if (heap[i].score <= heap[c].score) break;
          [heap[i],heap[c]] = [heap[c],heap[i]]; i = c;
        }
      }
      return first.id;
    };
    cost[startId] = 0; push(startId,0);
    let expanded = 0;
    while (heap.length) {
      const id = pop();
      if (closed[id]) continue;
      closed[id] = 1; expanded++;
      if (id === endId) {
        const raw = [];
        for (let cur = id; cur !== -1; cur = parent[cur]) raw.push(this.point(cur));
        raw.reverse();
        const points = [];
        let anchor = start;
        for (let i = 0; i < raw.length;) {
          let far = i;
          // Bound smoothing work; every accepted segment sweeps the full body.
          for (let j = i+1; j < Math.min(raw.length,i+32); j++) {
            if (!this.clearSegment(anchor, raw[j], 2)) break;
            far = j;
          }
          points.push(raw[far]); anchor = raw[far]; i = far+1;
        }
        return { points, expanded, reason: "route" };
      }
      const x = id % this.cols, y = Math.floor(id / this.cols);
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
        const nx=x+dx, ny=y+dy;
        if (nx<0 || ny<0 || nx>=this.cols || ny>=this.rows) continue;
        const next=ny*this.cols+nx;
        if (!this.free[next] || closed[next]) continue;
        if (dx && dy && (!this.free[y*this.cols+nx] || !this.free[ny*this.cols+x])) continue;
        const nextCost=cost[id]+Math.hypot(dx,dy)*this.step;
        if (nextCost >= cost[next]) continue;
        cost[next]=nextCost; parent[next]=id;
        const q=this.point(next);
        push(next,nextCost+Math.hypot(q.x-end.x,q.y-end.y));
      }
    }
    return { points: [], expanded, reason: "disconnected" };
  }
}
