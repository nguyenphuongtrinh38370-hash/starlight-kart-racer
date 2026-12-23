// Pickup boxes and oil slicks on the track.
import { CONFIG, ITEM_BOX_SAMPLES } from './config.js';
import { pointAt } from './track.js';
import * as audio from './audio.js';

export class Items {
  constructor() {
    this.boxes = ITEM_BOX_SAMPLES.map((sample, i) => ({
      sample,
      lat: (i % 2 === 0 ? -20 : 20),
      active: true,
      respawnT: 0,
    }));
    this.slicks = []; // {x, y, t}
  }

  reset() {
    this.boxes.forEach((b) => { b.active = true; b.respawnT = 0; });
    this.slicks = [];
  }

  update(dt, karts) {
    for (const b of this.boxes) {
      if (!b.active) {
        b.respawnT -= dt;
        if (b.respawnT <= 0) b.active = true;
        continue;
      }
      const [bx, by] = pointAt(b.sample, b.lat);
      for (const k of karts) {
        if (k.finished) continue;
        const dx = k.x - bx, dy = k.y - by;
        if (dx * dx + dy * dy < 34 * 34) {
          if (k.giveItem()) {
            b.active = false;
            b.respawnT = CONFIG.itemRespawn;
            if (k.isPlayer) audio.pickup();
          }
          break;
        }
      }
    }
    for (const s of this.slicks) s.t -= dt;
    this.slicks = this.slicks.filter((s) => s.t > 0);
    // Slick hits.
    for (const s of this.slicks) {
      for (const k of karts) {
        if (k.finished || k.spinT > 0 || k.starT > 0) continue;
        const dx = k.x - s.x, dy = k.y - s.y;
        if (dx * dx + dy * dy < 26 * 26) {
          k.spinT = CONFIG.spinTime;
          s.t = 0;
          if (k.isPlayer) audio.spinSfx();
        }
      }
    }
  }

  dropSlick(kart) {
    const bx = kart.x - Math.cos(kart.angle) * 30;
    const by = kart.y - Math.sin(kart.angle) * 30;
    this.slicks.push({ x: bx, y: by, t: 9 });
    if (kart.isPlayer) audio.pickup();
  }

  draw(ctx, now) {
    for (const b of this.boxes) {
      if (!b.active) continue;
      const [bx, by] = pointAt(b.sample, b.lat);
      const bob = Math.sin(now / 300 + b.sample) * 3;
      ctx.save();
      ctx.translate(bx, by + bob);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(0, 12 - bob, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7e57c2';
      ctx.strokeStyle = '#ede7f6';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.rect(-13, -13, 26, 26); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }
    for (const s of this.slicks) {
      ctx.save();
      ctx.fillStyle = 'rgba(33,20,10,.85)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 16, 11, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(120,80,200,.5)';
      ctx.beginPath(); ctx.ellipse(s.x - 3, s.y - 2, 7, 4, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
}
