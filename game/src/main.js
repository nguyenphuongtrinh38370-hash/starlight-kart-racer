// Starlight Kart Racer — boot, loop, rendering, HUD, screens.
// Original top-down kart racer: 4 karts, 3 laps, pickup items, AI rivals.
import { CONFIG, RACERS } from './config.js';
import { POINTS, SAMPLES, nearestSample, tangentAt, pointAt } from './track.js';
import { Kart, ITEM_TYPES } from './kart.js';
import { Items } from './items.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

// ---- deterministic trackside decoration (trees, flowers, stars on the grass)
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const decorations = (() => {
  const rnd = mulberry(20261223);
  const trees = [], flowers = [];
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 1280, y = rnd() * 720;
    const near = nearestSample(x, y, Math.floor((x / 1280) * SAMPLES));
    if (near.dist < 95) continue;
    if (rnd() < 0.28) trees.push([x, y, 10 + rnd() * 9]);
    else if (rnd() < 0.5) flowers.push([x, y, rnd() < 0.5 ? '#ff8a80' : '#fff176']);
  }
  return { trees: trees.slice(0, 46), flowers: flowers.slice(0, 130) };
})();

class Game {
  constructor() {
    this.state = 'menu'; // menu | countdown | racing | paused | results
    this.karts = [];
    this.items = new Items();
    this.raceTime = 0;
    this.countdownT = 0;
    this.lastCount = 4;
    this.resultsShown = false;
    this.finishGraceT = 0;
    this.input = { up: false, down: false, left: false, right: false };
    this.last = performance.now();
    this.toastT = 0;
    this.bindInput();
    $('startBtn').addEventListener('click', () => this.startRace());
    $('againBtn').addEventListener('click', () => this.startRace());
    requestAnimationFrame((t) => this.loop(t));
  }

  get player() { return this.karts.find((k) => k.isPlayer); }

  bindInput() {
    const keys = {};
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      keys[e.key.toLowerCase()] = true;
      this.syncInput(keys);
      if (e.key === ' ' || e.code === 'Space') {
        if (this.state === 'racing') this.player?.useItem(this);
      }
      if (e.key === 'p' || e.key === 'P') {
        if (this.state === 'racing') this.pause();
        else if (this.state === 'paused') this.resume();
      }
      if (e.key === 'm' || e.key === 'M') {
        const m = audio.toggleMute();
        this.toast(m ? 'SOUND OFF' : 'SOUND ON');
      }
      if (e.key === 'r' || e.key === 'R') {
        if (this.state === 'racing' || this.state === 'paused' || this.state === 'results') this.startRace();
      }
      if (e.key === 'Enter') {
        if (this.state === 'menu' || this.state === 'results') this.startRace();
      }
    });
    window.addEventListener('keyup', (e) => {
      keys[e.key.toLowerCase()] = false;
      this.syncInput(keys);
    });
    // Mouse: clicking the canvas during a race uses the item too.
    canvas.addEventListener('click', () => {
      if (this.state === 'racing') this.player?.useItem(this);
    });
  }

  syncInput(keys) {
    this.input.up = !!(keys['arrowup'] || keys['w']);
    this.input.down = !!(keys['arrowdown'] || keys['s']);
    this.input.left = !!(keys['arrowleft'] || keys['a']);
    this.input.right = !!(keys['arrowright'] || keys['d']);
  }

  startRace() {
    audio.ensureAudio();
    this.karts = RACERS.map((def, i) => new Kart(def, i));
    this.items.reset();
    this.raceTime = 0;
    this.resultsShown = false;
    this.finishGraceT = 0;
    this.state = 'countdown';
    this.countdownT = CONFIG.countdownMs / 1000;
    this.lastCount = 4;
    $('menu').classList.add('hidden');
    $('results').classList.add('hidden');
    $('paused').classList.add('hidden');
    $('hud').classList.remove('hidden');
    this.updateHud();
    audio.startEngine();
  }

  pause() {
    this.state = 'paused';
    $('paused').classList.remove('hidden');
    audio.setEngine(0);
  }
  resume() {
    this.state = 'racing';
    $('paused').classList.add('hidden');
  }

  toast(msg, secs = 1.6) {
    const el = $('toast');
    el.textContent = msg;
    el.style.opacity = '1';
    this.toastT = secs;
  }

  dropSlick(kart) { this.items.dropSlick(kart); }

  onFinish(kart) {
    if (kart.isPlayer) {
      const pos = this.positionOf(kart);
      this.toast(pos === 1 ? 'FINISH! YOU WIN!' : `FINISH! ${ordinal(pos)} PLACE`);
      audio.winSfx();
    }
  }

  positionOf(kart) {
    const ranked = [...this.karts].sort((a, b) => rankKey(b) - rankKey(a));
    return ranked.indexOf(kart) + 1;
  }

  loop(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.render(t);
    requestAnimationFrame((tt) => this.loop(tt));
  }

  update(dt) {
    if (this.state === 'countdown') {
      this.countdownT -= dt;
      const n = Math.ceil(this.countdownT);
      if (n !== this.lastCount && n >= 1 && n <= 3) {
        this.lastCount = n;
        $('countdown').textContent = String(n);
        audio.beep(false);
      }
      if (this.countdownT <= 0) {
        $('countdown').textContent = 'GO!';
        audio.beep(true);
        setTimeout(() => { if (this.state === 'racing') $('countdown').textContent = ''; }, 700);
        this.state = 'racing';
        for (const k of this.karts) k.lapStart = 0;
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.raceTime += dt;
    for (const k of this.karts) {
      k.raceTime = this.raceTime;
      k.update(dt, this.input, this);
    }
    // Kart-to-kart bumps.
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        this.karts[i].collide(this.karts[j]);
      }
    }
    this.items.update(dt, this.karts);
    const p = this.player;
    if (p) audio.setEngine(Math.min(1, Math.abs(p.speed) / CONFIG.maxSpeed));
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) $('toast').style.opacity = '0';
    }
    // Results: once the player finishes, wait for the field (max 8s).
    if (p?.finished && !this.resultsShown) {
      const allDone = this.karts.every((k) => k.finished);
      if (allDone || this.raceTime - p.finishTime > 8) this.showResults();
    }
    this.updateHud();
  }

  updateHud() {
    const p = this.player;
    if (!p) return;
    $('lap').textContent = p.finished
      ? `LAP ${CONFIG.laps}/${CONFIG.laps} ✓`
      : `LAP ${p.lapCount()}/${CONFIG.laps}`;
    const pos = this.positionOf(p);
    $('pos').textContent = `${ordinal(pos)} / ${this.karts.length}`;
    $('pos').style.color = pos === 1 ? '#ffe082' : '#fff';
    $('clock').textContent = fmtTime(this.raceTime);
    $('best').textContent = p.bestLap ? `BEST LAP ${fmtTime(p.bestLap)}` : 'BEST LAP —';
    $('speed').textContent = `${Math.round(Math.abs(p.speed) * 0.32)} km/h`;
    if (p.item) {
      const it = ITEM_TYPES[p.item];
      $('itemicon').textContent = it.icon;
      $('itemname').textContent = it.name;
      $('itemslot').style.borderColor = it.color;
    } else {
      $('itemicon').textContent = '—';
      $('itemname').textContent = 'NO ITEM';
      $('itemslot').style.borderColor = '#ffe082';
    }
    this.drawMinimap();
  }

  showResults() {
    this.resultsShown = true;
    this.state = 'results';
    audio.stopEngine();
    audio.setEngine(0);
    const ranked = [...this.karts].sort((a, b) => rankKey(b) - rankKey(a));
    const p = this.player;
    const pos = ranked.indexOf(p) + 1;
    $('resTitle').textContent = pos === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(pos).toUpperCase()}`;
    $('resSub').textContent = p.finishTime
      ? `Your time ${fmtTime(p.finishTime)} · Best lap ${p.bestLap ? fmtTime(p.bestLap) : '—'}`
      : 'Race over';
    $('resTable').innerHTML = ranked.map((k, i) => {
      const time = k.finishTime ? fmtTime(k.finishTime) : `Lap ${k.lapCount()}/${CONFIG.laps}`;
      return `<tr><td>${ordinal(i + 1)}</td><td style="color:${k.color}">● ${k.name}${k.isPlayer ? ' (YOU)' : ''}</td><td class="${k.isPlayer ? 'me' : ''}">${time}</td></tr>`;
    }).join('');
    $('results').classList.remove('hidden');
    $('countdown').textContent = '';
  }

  // ---- rendering ----
  render(now) {
    // Grass.
    ctx.fillStyle = '#3a9e4b';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = 'rgba(255,255,255,.04)';
    for (let i = 0; i < 40; i++) {
      ctx.fillRect((i * 173) % 1280, (i * 97) % 720, 60, 60);
    }
    for (const [x, y, c] of decorations.flowers) {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
    this.drawRoad();
    this.drawStartLine();
    for (const [x, y, r] of decorations.trees) this.drawTree(x, y, r);
    this.items.draw(ctx, now);
    // Karts, back-to-front by y so nearer karts overlap correctly.
    if (this.state !== 'menu') {
      for (const k of [...this.karts].sort((a, b) => a.y - b.y)) k.draw(ctx);
    } else {
      // Menu backdrop: karts parked on the starting grid.
      if (!this.karts.length) this.karts = RACERS.map((def, i) => new Kart(def, i));
      for (const k of this.karts) k.draw(ctx);
    }
  }

  drawRoad() {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(POINTS[0][0], POINTS[0][1]);
    for (let i = 1; i < SAMPLES; i++) ctx.lineTo(POINTS[i][0], POINTS[i][1]);
    ctx.closePath();
    ctx.strokeStyle = '#f5f5f5';
    ctx.lineWidth = CONFIG.roadHalfWidth * 2 + 6;
    ctx.stroke();
    ctx.strokeStyle = '#454e5c';
    ctx.lineWidth = CONFIG.roadHalfWidth * 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawStartLine() {
    // Checkered band across the road at sample 0.
    const a = tangentAt(0);
    const [cx, cy] = POINTS[0];
    const px = Math.cos(a), py = Math.sin(a);
    const nx = -py, ny = px;
    const half = CONFIG.roadHalfWidth;
    const sq = 11.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(-half + col * sq, -6 + row * 6, sq, 6);
      }
    }
    ctx.restore();
  }

  drawTree(x, y, r) {
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath(); ctx.ellipse(x + 3, y + 4, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e7d32';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e9e44';
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.62, 0, Math.PI * 2); ctx.fill();
  }

  drawMinimap() {
    const mm = $('minimap').getContext('2d');
    mm.clearRect(0, 0, 180, 102);
    mm.strokeStyle = 'rgba(255,255,255,.85)';
    mm.lineWidth = 4;
    mm.beginPath();
    for (let i = 0; i <= SAMPLES; i += 8) {
      const p = POINTS[i % SAMPLES];
      const x = (p[0] / 1280) * 180, y = (p[1] / 720) * 102;
      if (i === 0) mm.moveTo(x, y); else mm.lineTo(x, y);
    }
    mm.closePath();
    mm.stroke();
    for (const k of this.karts) {
      mm.fillStyle = k.color;
      mm.beginPath();
      mm.arc((k.x / 1280) * 180, (k.y / 720) * 102, k.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      mm.fill();
    }
  }
}

function rankKey(k) {
  // Finished karts rank by finish time (earlier = better); the rest by progress.
  return k.finished ? 1e9 - (k.finishTime || 0) : k.progress;
}
function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}
function fmtTime(t) {
  if (t == null) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

const game = new Game();

// Test hook for the automated playtest only (drives the player near the
// finish line so a full 3-lap race can be verified quickly). Not used by the
// game itself; the race is fully playable by keyboard alone.
window.__starlight = {
  game,
  state: () => game.state,
  player: () => game.player,
  karts: () => game.karts,
  autopilot: (on) => { game.autopilot = !!on; return game.autopilot; },
  skipToFinalLap: () => {
    const p = game.player;
    if (!p || game.state !== 'racing') return false;
    p.progress = CONFIG.laps * SAMPLES - 60;
    p.sample = SAMPLES - 60;
    p.lap = CONFIG.laps;
    const [x, y] = pointAt(SAMPLES - 60, 0);
    p.x = x; p.y = y;
    p.angle = tangentAt(SAMPLES - 60);
    p.speed = 260;
    // Keep the progress tracker in sync, or the first frame's wrapped
    // delta would subtract ~400 samples from progress.
    p._prevSample = SAMPLES - 60;
    return true;
  },
  giveItem: (type) => {
    const p = game.player;
    if (!p) return false;
    p.item = type;
    return true;
  },
  // World position of the first active ? box, for the playtest's real
  // drive-over check (the player is placed on it; items.update picks it up).
  firstBoxPos: () => {
    const b = game.items.boxes.find((x) => x.active);
    if (!b) return null;
    return pointAt(b.sample, b.lat);
  },
  placePlayer: (x, y) => {
    const p = game.player;
    if (!p) return false;
    p.x = x; p.y = y; p.speed = 0;
    return true;
  },
  // Put the player back on the racing line at `sample`, facing the tangent.
  resetOnTrack: (sample) => {
    const p = game.player;
    if (!p || game.state !== 'racing') return false;
    const [x, y] = pointAt(sample, 0);
    p.x = x; p.y = y;
    p.angle = tangentAt(sample);
    p.speed = 0;
    p.sample = sample;
    p._prevSample = sample;
    p.spinT = 0;
    return true;
  },
};
