// Karts: player physics + AI drivers. One kart = a position, a heading, a
// speed, and a progress value along the track (see track.js).
import { CONFIG } from './config.js';
import { POINTS, SAMPLES, nearestSample, forwardDelta, tangentAt, pointAt } from './track.js';
import * as audio from './audio.js';

export const ITEM_TYPES = {
  boost: { icon: '🚀', name: 'BOOST', color: '#ff7043' },
  star:  { icon: '⭐', name: 'STAR',  color: '#ffd54f' },
  slick: { icon: '🛢️', name: 'SLICK', color: '#8d6e63' },
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Kart {
  constructor(def, gridSlot) {
    this.name = def.name;
    this.color = def.color;
    this.dark = def.dark;
    this.isPlayer = !!def.isPlayer;
    this.skill = def.skill;
    // Grid: behind the start line (sample 0), staggered left/right.
    const back = 36 + gridSlot * 44;
    const lat = (gridSlot % 2 === 0 ? -22 : 22);
    const [x, y] = pointAt(-back, lat);
    this.x = x; this.y = y;
    this.angle = tangentAt(0);
    this.speed = 0;
    this.sample = SAMPLES - back;
    this.progress = -back;       // samples travelled past the start line
    this.lap = 1;
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lapStart = 0;           // race time when the current lap began
    this.item = null;
    this.boostT = 0;
    this.starT = 0;
    this.spinT = 0;
    this.offroad = false;
    this.steerVis = 0;           // for drawing the front wheels / tilt
  }

  get raceTime() { return this._raceTime || 0; }
  set raceTime(v) { this._raceTime = v; }

  lapCount() {
    // Grid slots sit behind the line (progress < 0); never show lap 0.
    return Math.max(1, Math.min(CONFIG.laps, Math.floor(this.progress / SAMPLES) + 1));
  }

  giveItem() {
    if (this.item) return false;
    const r = Math.random();
    this.item = r < 0.45 ? 'boost' : r < 0.75 ? 'star' : 'slick';
    return true;
  }

  useItem(game) {
    if (!this.item || this.spinT > 0) return false;
    const type = this.item;
    this.item = null;
    if (type === 'boost') {
      this.boostT = CONFIG.boostTime;
      audio.boostSfx();
    } else if (type === 'star') {
      this.starT = CONFIG.starTime;
      audio.starSfx();
    } else if (type === 'slick') {
      game.dropSlick(this);
    }
    return true;
  }

  /** One physics step. `input` = {up, down, left, right} for the player. */
  update(dt, input, game) {
    if (this.finished) { this.speed = Math.max(0, this.speed - 200 * dt); }
    else if (this.isPlayer && !game.autopilot) this.drivePlayer(dt, input);
    else this.driveAI(dt, game);

    if (this.spinT > 0) {
      this.spinT -= dt;
      this.angle += 9 * dt; // spin out
      this.speed = Math.max(0, this.speed - 260 * dt);
    }

    // Move.
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;

    // Track position + off-road check. When the kart is deep off-road (lost
    // in the infield), freeze the sample and progress entirely: the
    // nearest-sample window would otherwise latch onto the far side of the
    // loop and read progress backwards. The window re-syncs (40 samples per
    // frame) once the kart gets back near the road.
    const near = nearestSample(this.x, this.y, this.sample);
    this.offroad = near.dist > CONFIG.roadHalfWidth + 6;
    if (!this.finished && near.dist <= CONFIG.roadHalfWidth + 30) {
      this.sample = near.index;
      const d = forwardDelta(this._prevSample ?? this.sample, this.sample);
      this._prevSample = this.sample;
      if (Math.abs(d) < SAMPLES / 4) this.progress += d;
      const lap = this.lapCount();
      if (lap > this.lap && this.lapStart != null) {
        const lapTime = this.raceTime - this.lapStart;
        if (lapTime > 5 && (this.bestLap === null || lapTime < this.bestLap)) this.bestLap = lapTime;
        this.lapStart = this.raceTime;
      }
      this.lap = lap;
      if (this.progress >= CONFIG.laps * SAMPLES) {
        this.finished = true;
        this.finishTime = this.raceTime;
        game.onFinish(this);
      }
    }
    if (this.boostT > 0) this.boostT -= dt;
    if (this.starT > 0) this.starT -= dt;
  }

  drivePlayer(dt, input) {
    if (this.spinT > 0) return;
    const max = this.maxSpeedNow();
    if (input.up) this.speed += CONFIG.accel * dt;
    if (input.down) this.speed -= CONFIG.brake * dt;
    if (!input.up && !input.down) this.speed -= Math.sign(this.speed) * CONFIG.drag * 160 * dt;
    this.speed = clamp(this.speed, -90, max);
    if (Math.abs(this.speed) < 4 && !input.up) this.speed = 0;
    const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const grip = clamp(Math.abs(this.speed) / 120, 0, 1);
    this.angle += steer * CONFIG.steerRate * grip * dt * (this.speed < 0 ? -1 : 1);
    this.steerVis = steer;
  }

  driveAI(dt, game) {
    if (this.spinT > 0) return;
    // Chase a point a little ahead on the racing line, with a per-driver
    // lateral offset so the AI karts don't stack on one line.
    const look = 26 + Math.abs(this.speed) * 0.09;
    const targetIdx = (this.sample + Math.round(look)) % SAMPLES;
    const lat = this._aiLat ?? (this._aiLat = (Math.random() * 36 - 18));
    const [tx, ty] = pointAt(targetIdx, lat);
    const want = Math.atan2(ty - this.y, tx - this.x);
    const diff = angDiff(this.angle, want);
    const steer = clamp(diff * 2.2, -1, 1);
    const grip = clamp(Math.abs(this.speed) / 120, 0, 1);
    this.angle += steer * CONFIG.steerRate * grip * dt;
    this.steerVis = steer;
    // Rubber-band: a touch faster when behind the player, slower when ahead.
    // Capped so an AI never out-runs the player on a straight and rams them
    // off the road from behind.
    const player = game.player;
    let target = CONFIG.maxSpeed * this.skill;
    if (player && !player.finished) {
      const gap = player.progress - this.progress;
      target += clamp(gap * 0.05, -20, 18);
    }
    const max = Math.min(this.maxSpeedNow(), target);
    this.speed += CONFIG.accel * 0.9 * dt;
    if (this.speed > max) this.speed = Math.max(max, this.speed - 300 * dt);
    // AI uses its item when it has one and the road ahead is straight-ish.
    if (this.item && Math.random() < dt * 0.5) this.useItem(game);
  }

  maxSpeedNow() {
    let m = this.offroad ? CONFIG.offroadMaxSpeed : CONFIG.maxSpeed;
    if (this.boostT > 0 || this.starT > 0) m = CONFIG.boostSpeed;
    return m;
  }

  /** Resolve a bump with another kart: push apart, small speed exchange. */
  collide(other) {
    const dx = other.x - this.x, dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = CONFIG.kartRadius * 2;
    if (d === 0 || d >= min) return;
    const push = (min - d) / 2;
    const nx = dx / d, ny = dy / d;
    this.x -= nx * push; this.y -= ny * push;
    other.x += nx * push; other.y += ny * push;
    // A star kart spins the other one out.
    if (this.starT > 0 && other.starT <= 0 && other.spinT <= 0) { other.spinT = CONFIG.spinTime; audio.spinSfx(); }
    if (other.starT > 0 && this.starT <= 0 && this.spinT <= 0) { this.spinT = CONFIG.spinTime; audio.spinSfx(); }
    if (Math.abs(this.speed - other.speed) > 60) audio.bumpSfx();
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    const w = 34, h = 22;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(2, 3, w / 2 + 2, h / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
    // Star glow.
    if (this.starT > 0) {
      ctx.fillStyle = 'rgba(255,213,79,.45)';
      ctx.beginPath(); ctx.arc(0, 0, 26 + Math.sin(Date.now() / 90) * 3, 0, Math.PI * 2); ctx.fill();
    }
    // Body.
    ctx.fillStyle = this.color;
    roundRect(ctx, -w / 2, -h / 2, w, h, 7); ctx.fill();
    ctx.fillStyle = this.dark;
    roundRect(ctx, -w / 2, -h / 2, w, 9, 7); ctx.fill();
    // Seat + driver helmet.
    ctx.fillStyle = '#263238';
    roundRect(ctx, -6, -8, 12, 16, 4); ctx.fill();
    ctx.fillStyle = this.isPlayer ? '#fff' : '#eceff1';
    ctx.beginPath(); ctx.arc(2, 0, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = this.color;
    ctx.beginPath(); ctx.arc(2, 0, 6.5, -0.6, 0.6); ctx.fill();
    // Nose stripe + number.
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillRect(w / 2 - 6, -3, 4, 6);
    if (this.isPlayer) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', -w / 2 - 2, -h / 2 - 4);
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
