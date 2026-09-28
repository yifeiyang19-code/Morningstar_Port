import ArenaBuilder from "./ArenaBuilder.js";

// Explicit object layers: no legacy tiles, implicit ladders, or fallback geometry.
export default class ReworkArenaBuilder extends ArenaBuilder {
  createTiledMapOrAdapter() {
    const map = this.scene.make.tilemap({ key: "rework_map" });
    const read = (name) => {
      const layer = map.getObjectLayer(name);
      if (!layer) throw new Error(`Rework map missing ${name}`);
      return layer.objects.map((o) => {
        if (!(o.width > 0 && o.height > 0) || o.rotation || o.polygon || o.ellipse) {
          throw new Error(`Rework collision must be an unrotated rectangle: ${o.name}`);
        }
        return [o.x, o.y, o.width, o.height];
      });
    };
    this.solidRects = read("COLLISION_SOLID");
    this.platformRects = read("COLLISION_ONEWAY");
    if (!this.solidRects.length) throw new Error("Rework map has no solid ground");
    this.allRects = [...this.solidRects, ...this.platformRects];
    this.tiledMapActive = true;
    return map;
  }

  readSpawn(name) {
    const object = this.scene.map.getObjectLayer("MARKERS")?.objects.find((o) => o.name === name);
    if (!object?.point) throw new Error(`Rework map missing point marker ${name}`);
    return { x: object.x, y: object.y, isPoint: true };
  }

  createParallaxBackground() {}
  processOneWayPlatform(actor, platform) {
    if (actor === this.scene.boss && this.scene.bossTraversal?.canDrop) return false;
    return super.processOneWayPlatform(actor, platform);
  }
  createLadderZones() {
    for (const o of this.readObjectLayer("LADDERS")) {
      this.createZone(o.name, o.x, o.y, o.width, o.height);
    }
  }
  isSolidAtWorld(x, y) {
    return this.allRects.some(([rx, ry, w, h]) => x >= rx && x <= rx + w && y >= ry && y <= ry + h);
  }

  createStaticArenaLayer() {
    const scene = this.scene;
    const g = scene.add.graphics().setDepth(-100);
    if(scene.reworkPhase==='P7')return g;
    for (const o of this.readObjectLayer("REGIONS")) {
      g.fillStyle(o.name === "UNDERPORT" ? 0x162a2c : 0x182632, 0.8).fillRect(o.x, o.y, o.width, o.height);
    }
    for (const o of this.readObjectLayer("REFERENCE")) {
      g.fillStyle(0x293d4a, 0.45).fillRect(o.x, o.y, o.width, o.height);
      g.lineStyle(4, 0x496171, 0.6).strokeRect(o.x, o.y, o.width, o.height);
      if (o.type === "truss") {
        for (let x = o.x; x < o.x + o.width; x += 128) {
          g.lineBetween(x, o.y, Math.min(x + 128, o.x + o.width), o.y + o.height);
        }
      }
    }
    g.lineStyle(1, 0x263949, 0.6);
    for (let x = 0; x <= scene.map.widthInPixels; x += 64) {
      g.lineBetween(x, 0, x, scene.map.heightInPixels);
    }
    for (let y = 0; y <= scene.map.heightInPixels; y += 64) {
      g.lineBetween(0, y, scene.map.widthInPixels, y);
    }
    for (const [rects, color] of [[this.solidRects, 0x526879], [this.platformRects, 0xd4ae59]]) {
      for (const [x, y, w, h] of rects) {
        g.fillStyle(color, 1).fillRect(x, y, w, h);
        g.lineStyle(3, color === 0xd4ae59 ? 0xffe3a3 : 0xa5c5d7).lineBetween(x, y, x + w, y);
      }
    }
    for (const o of scene.map.getObjectLayer("MARKERS").objects) {
      if (o.type === "label") scene.add.text(o.x, o.y, o.name, {
        fontFamily: "monospace", fontSize: "18px", color: "#c7dce8"
      });
    }
    for (const o of this.readObjectLayer("LADDERS")) {
      const x = o.x + o.width / 2;
      g.lineStyle(3, 0x60a4ad, 0.8);
      g.lineBetween(x - 24, o.y, x - 24, o.y + o.height);
      g.lineBetween(x + 24, o.y, x + 24, o.y + o.height);
      for (let y = o.y; y < o.y + o.height; y += 32) g.lineBetween(x-24, y, x+24, y);
    }
    for (const o of this.readObjectLayer("DYNAMIC")) {
      if(o.type.startsWith("p3_")||o.type.startsWith('p4_'))continue;
      g.lineStyle(3, 0xb890b8, 0.8).strokeRect(o.x, o.y, o.width, o.height);
      scene.add.text(o.x, o.y - 30, `${o.name}\nRESERVED / INACTIVE`, {
        fontFamily: "monospace", fontSize: "16px", color: "#c6a9c9"
      }).setDepth(-50);
    }
    return g;
  }
}
