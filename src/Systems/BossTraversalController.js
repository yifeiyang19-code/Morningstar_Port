import BossTraversalPlanner from "./BossTraversalPlanner.js";

export default class BossTraversalController {
  constructor(scene) {
    this.scene = scene;
    this.actor = scene.boss;
    this.speed = 220;
    this.path = [];
    this.mode = "observe";
    this.canDrop = false;
    this.clock = 0;
    this.nextObserve = 0;
    this.armUntil = 0;
    this.descending = false;
    this.events = [];
    this.stats = { replans: 0, blocked: 0, maxSpeed: 0, solidOverlaps: 0 };
    // Preserve the existing 2.25 scale and 117x175.5 idle body during locomotion.
    scene.bossMetadata.options.applyHitbox = false;
    scene.bossMetadata.options.applyRegistration = false;
    this.actor.setImmovable(false);
    this.actor.body.allowGravity = false;
    this.planner = new BossTraversalPlanner(scene.map.widthInPixels,scene.map.heightInPixels,scene.arena.solidRects,this.actor.body.width,this.actor.body.height,scene.arena.platformRects);
    this.cue = scene.add.text(0,0,"",{fontFamily:"monospace",fontSize:"18px",color:"#ffd5a3",backgroundColor:"#17212b"}).setOrigin(0.5,1).setDepth(5100);
    this.fx = scene.add.graphics().setDepth(29);
  }

  log(kind, data = {}) {
    this.events.push({ time: Math.round(this.clock), kind, x: Math.round(this.actor.body.center.x), y: Math.round(this.actor.body.center.y), ...data });
    if (this.events.length > 1200) this.events.shift();
  }

  hasGroundSupport() {
    const body = this.actor.body;
    // Navigation centers keep up to one grid cell plus clearance above a floor.
    // Require support under the center, so walking cannot continue over a gap.
    const clearance = this.planner.step + 8;
    return [...this.scene.arena.solidRects, ...this.scene.arena.platformRects].some(([x,y,w]) =>
      body.center.x >= x && body.center.x <= x+w &&
      y-body.bottom >= -2 && y-body.bottom <= clearance);
  }

  update(delta) {
    this.clock += Math.min(delta,100);
    const body = this.actor.body, start = { x:body.center.x, y:body.center.y };
    this.stats.maxSpeed = Math.max(this.stats.maxSpeed,Math.hypot(body.velocity.x,body.velocity.y));
    if (!this.planner.clearAt(start.x,start.y,-0.5)) this.stats.solidOverlaps++;
    if (this.clock >= this.nextObserve) {
      this.nextObserve = this.clock+600;
      const p = this.scene.player.body.center;
      const target = { x:p.x, y:p.y };
      if (!this.goal || Math.hypot(target.x-this.goal.x,target.y-this.goal.y)>96 || (!this.path.length && this.mode!=="near")) {
        const began = performance.now();
        const result = this.planner.plan(start,target);
        this.lastPlanMs = performance.now()-began;
        this.path = result.points;
        this.goal = target;
        this.stats.replans++;
        this.log("plan",{ reason:result.reason, points:this.path.length, ms:Number(this.lastPlanMs.toFixed(2)) });
        if (!this.path.length) { this.mode="blocked"; this.stats.blocked++; }
        else if (this.mode==="observe" || this.mode==="blocked" || this.mode==="near") {
          this.armUntil=this.clock+350; this.mode="prepare";
        }
      }
    }
    while (this.path.length && Math.hypot(this.path[0].x-start.x,this.path[0].y-start.y)<6) this.path.shift();
    const player = this.scene.player.body.center;
    const near = Math.hypot(player.x-start.x,player.y-start.y)<145
      && this.planner.clearOfPlatforms(start.x,start.y)
      && this.planner.clearSegment(start, {x:player.x,y:Math.min(player.y,start.y)});
    if (near) {
      this.path=[]; this.mode="near"; this.canDrop=false; body.setVelocity(0,0);
    } else if (this.clock < this.armUntil) {
      body.setVelocity(0,0); this.mode="prepare";
    } else if (this.path.length) {
      const next=this.path[0], dx=next.x-start.x, dy=next.y-start.y;
      // Even a sub-tile downward correction can cross a one-way surface.
      // Use a small epsilon here, not the visual rise/descend label threshold.
      const distance=Math.hypot(dx,dy), down=dy>0.25;
      if (down && !this.descending) {
        this.descending=true; this.armUntil=this.clock+300;
        this.mode="prepare"; body.setVelocity(0,0); this.log("descent-warning");
      } else {
        if (dy < -0.25) this.descending=false;
        this.canDrop=down || (this.descending && dy>=-0.25);
        this.mode=dy < -12 ? "rise" : down ? "descend" : "pursue";
        // Velocity-only execution. No position resets, tweens or offscreen catch-up.
        const speed=Math.min(this.speed,distance/Math.max(delta/1000,1/120));
        const horizon=Math.min(0.1,distance/Math.max(speed,1));
        const probe={x:start.x+dx/distance*speed*horizon,y:start.y+dy/distance*speed*horizon};
        if (!this.planner.clearSegment(start,probe)) {
          this.path=[]; this.mode="blocked"; this.stats.blocked++; body.setVelocity(0,0); this.log("blocked-sweep");
        } else {
          body.setVelocity(dx/distance*speed,dy/distance*speed);
          if (Math.abs(dx)>8) this.actor.setFlipX(dx<0);
        }
      }
    } else {
      body.setVelocity(0,0);
      if (this.mode!=="blocked") this.mode="observe";
    }
    const moving = body.velocity.length()>5;
    const walking = moving && Math.abs(body.velocity.x)>5 && Math.abs(body.velocity.y)<35 && this.hasGroundSupport();
    this.locomotion = walking ? "walk" : moving ? "flight" : "idle";
    this.actor.play(walking ? "boss_walk_anim" : moving ? "blue_fly_up_anim" : "blue_idle_anim",true);
    this.cue.setPosition(body.center.x,body.top-16).setText(this.mode==="prepare" ? "PREPARE" : this.mode==="blocked" ? "ROUTE BLOCKED" : walking ? "WALK / PURSUE" : this.mode.toUpperCase());
    this.fx.clear();
    if (moving && !walking) {
      this.fx.fillStyle(0x79deff,0.65).fillTriangle(body.center.x-15,body.bottom,body.center.x+15,body.bottom,body.center.x,body.bottom+32);
    }
  }
}
