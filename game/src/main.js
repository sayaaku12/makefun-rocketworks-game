// ROCKETWORKS — game glue: state machine, fixed-timestep loop, camera,
// launch / staging / parachute / landing / crash rules, HUD state.
// The physics itself lives in physics.js; parts in parts.js.
import { PhysicsWorld, STEP, makeConstraint } from './physics.js';
import { PARTS, PART_ORDER, buildDefaultRocket, spawnPart, boltToNeighbours, rocketCenter, rocketFuel } from './parts.js';
import { makeTerrain, altitudeMetres } from './world.js';
import { MISSIONS, checkMission } from './levels.js';
import { Particles } from './particles.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { drawScene, drawHUD, drawToolbar, drawTitle, drawBanner } from './render.js';
import { applyShot } from './shots.js';
import { makeRng, rngRange } from './rng.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '7', 10) || 7;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.seed = SEED;
    this.audio = new AudioEngine();
    this.input = new Input(canvas, this);
    this.state = this.freshState();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.acc = 0;
    this.paused = false;
    // Debug / play-test handle.
    window.__ROCKETWORKS = this;
    if (SHOT) {
      applyShot(this, SHOT, SEED);
    } else {
      this.resetToBuild();
      this.state.mode = 'title';
    }
    this.updateCamera(true);
    requestAnimationFrame((t) => this.loop(t));
  }

  freshState() {
    const rng = makeRng(this.seed);
    const stars = [];
    for (let i = 0; i < 130; i++) stars.push({ x: rng() * 2000, y: rng() * 900, s: 1 + rng() * 2, a: 0.3 + rng() * 0.7 });
    const clouds = [];
    for (let i = 0; i < 10; i++) clouds.push({ x: -1200 + i * 420 + rngRange(rng, -80, 80), y: -420 - rng() * 800 });
    return {
      rng, stars, clouds,
      world: null, terrain: null, particles: new Particles(rng),
      parts: [], mode: 'title', missionIndex: 1,
      missions: MISSIONS,
      selectedPart: 'tank', tool: 'build',
      throttle: 0, fuel: 0, fuelMax: 240, stage: 0, chuteDeployed: false,
      maxAlt: 0, landedPad: -1, landedSoft: false, crashSpeed: 0,
      camera: { cx: 0, cy: -140, zoom: 1 },
      mouse: { x: 0, y: 0, wx: 0, wy: 0, inCanvas: false },
      rocketTopY: 0, rocketVel: { x: 0, y: 0 }, rocketCenterX: 0,
      time: 0, frozen: false, restTime: 0, lastImpact: 0,
    };
  }

  get state() { return this._state; }
  set state(v) { this._state = v; }
  get mode() { return this.state.mode; }
  get world() { return this.state.world; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
  }

  resetToBuild() {
    const s = this.state;
    s.terrain = makeTerrain(this.seed);
    s.world = new PhysicsWorld(this.seed);
    s.world.groundHeight = (x) => s.terrain.groundHeight(x);
    s.world.onImpact = (body, speed) => this.onImpact(body, speed);
    s.world.onBreak = () => { this.audio.clunk(); };
    s.particles = new Particles(makeRng(this.seed + 99));
    s.parts = buildDefaultRocket(s.world, 0, 0);
    s.mode = 'build';
    s.throttle = 0;
    s.fuel = rocketFuel(s.parts);
    s.fuelMax = Math.max(1, s.fuel);
    s.stage = 0;
    s.chuteDeployed = false;
    s.maxAlt = 0;
    s.rocketTopY = 0;
    s.rocketVel = { x: 0, y: 0 };
    s.rocketCenterX = 0;
    s.landedPad = -1;
    s.landedSoft = false;
    s.crashSpeed = 0;
    s.restTime = 0;
    s.lastImpact = 0;
    s.time = 0;
    this.audio.stopEngine();
  }

  startBuild() { if (this.state.mode === 'title') { this.state.mode = 'build'; this.audio.ensure(); this.audio.blip(660, 0.08, 0.15); } }
  reset() { this.resetToBuild(); this.updateCamera(true); }
  togglePause() { this.paused = !this.paused; }

  selectPart(id) { this.state.selectedPart = id; this.state.tool = 'build'; }
  setTool(t) { this.state.tool = t; }
  nextMission() {
    const s = this.state;
    s.missionIndex = (s.missionIndex + 1) % s.missions.length;
    this.audio.blip(520, 0.07, 0.12);
  }

  toolbarClick(r) {
    if (r.id === 'launch') { this.toggleLaunch(); return; }
    if (r.id === 'erase') { this.setTool('erase'); return; }
    this.selectPart(r.id);
  }

  updateMouseWorld(sx, sy) {
    const s = this.state;
    const W = this.canvas.width / this.dpr, H = this.canvas.height / this.dpr;
    const cam = s.camera;
    s.mouse.x = sx; s.mouse.y = sy;
    s.mouse.wx = cam.cx + (sx - W / 2) / cam.zoom;
    s.mouse.wy = cam.cy + (sy - H * 0.58) / cam.zoom;
    s.mouse.inCanvas = true;
  }

  canvasClick(sx, sy) {
    const s = this.state;
    this.updateMouseWorld(sx, sy);
    if (s.mode !== 'build') return;
    const wx = s.mouse.wx, wy = s.mouse.wy;
    if (s.tool === 'erase') {
      let best = null, bestD = 60;
      for (const b of s.world.bodies) {
        if (b.dead || b.fixed) continue;
        const d = Math.hypot(b.x - wx, b.y - wy);
        if (d < bestD) { best = b; bestD = d; }
      }
      if (best) {
        s.world.removeBody(best);
        s.parts = s.parts.filter((b) => b !== best);
        s.fuel = rocketFuel(s.parts);
        s.fuelMax = Math.max(1, s.fuel);
        this.audio.blip(220, 0.08, 0.15);
      }
      return;
    }
    // Snap placement to a 12 px grid, keep parts above ground.
    const def = PARTS[s.selectedPart];
    const gx = Math.round(wx / 12) * 12;
    let gy = Math.round(wy / 12) * 12;
    gy = Math.min(gy, s.terrain.groundHeight(gx) - def.r - 2);
    const body = spawnPart(s.world, s.selectedPart, gx, gy, s.stage);
    boltToNeighbours(s.world, body, def.r * 2 + 26);
    if (s.selectedPart !== 'ball' && s.selectedPart !== 'crate') s.parts.push(body);
    s.fuel = rocketFuel(s.parts);
    s.fuelMax = Math.max(1, s.fuel);
    this.audio.blip(740, 0.06, 0.12);
  }

  toggleLaunch() {
    const s = this.state;
    if (s.mode === 'title') { this.startBuild(); return; }
    if (s.mode === 'build') { this.launch(); return; }
    if (s.mode === 'fly') { s.throttle = 0; }
  }

  launch() {
    const s = this.state;
    if (!s.parts.some((b) => b.part === 'engine' && !b.dead)) {
      s.mode = 'build';
      return; // no engine, no launch — player must add one
    }
    s.mode = 'fly';
    s.maxAlt = 0;
    this.audio.ensure();
    this.audio.blip(880, 0.12, 0.18);
  }

  stage() {
    const s = this.state;
    if (s.mode !== 'fly' || s.stage >= 1) return;
    s.stage = 1;
    // Detach every joint between a stage-0 part and a stage-1 part.
    for (const c of [...s.world.constraints]) {
      const sa = c.a.stage ?? 0, sb = c.b.stage ?? 0;
      if (sa !== sb) {
        c.broken = true;
        const lower = sa === 1 ? c.a : c.b;
        lower.vy += 60;
        lower.vx += (s.rng() - 0.5) * 40;
        s.particles.smoke(lower.x, lower.y, 8, 20);
      }
    }
    s.world.constraints = s.world.constraints.filter((c) => !c.broken);
    this.audio.clunk();
  }

  // Every body still bolted to the capsule through unbroken joints (BFS
  // over the constraint graph). Used so the parachute brakes the whole
  // assembly, not just the capsule.
  capsuleAssembly() {
    const s = this.state;
    const capsule = s.parts.find((b) => b.part === 'capsule' && !b.dead);
    const set = new Set();
    if (!capsule) return set;
    set.add(capsule);
    let grew = true;
    while (grew) {
      grew = false;
      for (const c of s.world.constraints) {
        if (c.broken) continue;
        if (set.has(c.a) && !set.has(c.b)) { set.add(c.b); grew = true; }
        if (set.has(c.b) && !set.has(c.a)) { set.add(c.a); grew = true; }
      }
    }
    return set;
  }

  deployChute() {    const s = this.state;
    if (s.mode !== 'fly' || s.chuteDeployed) return;
    if (!s.parts.some((b) => b.part === 'chute' && !b.dead)) return;
    s.chuteDeployed = true;
    this.audio.blip(980, 0.1, 0.15);
  }

  onImpact(body, speed) {
    const s = this.state;
    s.lastImpact = speed;
    if (s.mode !== 'fly') return;
    // Only the crew capsule (or a stage-0 part still attached to it) can end
    // the flight: jettisoned stage debris thudding into the dirt is not a crash.
    const isCrewPart = body.part === 'capsule' || (body.stage ?? 0) === 0;
    if (speed > 300 && isCrewPart) {
      // Hard crash: snap joints near the impact, explode, end the flight.
      s.crashSpeed = Math.round(speed / 10);
      for (const c of [...s.world.constraints]) {
        if (Math.hypot(c.a.x - body.x, c.a.y - body.y) < 160 && s.rng() < 0.7) c.broken = true;
      }
      s.world.constraints = s.world.constraints.filter((c) => !c.broken);
      s.particles.explosion(body.x, body.y - 10);
      s.mode = 'crashed';
      this.audio.explosion();
      this.audio.stopEngine();
    } else if (speed > 120) {
      s.particles.smoke(body.x, body.y, 6, 24);
      this.audio.thud();
    }
  }

  physicsStep(dt) {
    const s = this.state;
    s.time += dt;
    const flying = s.mode === 'fly';
    const wantThrottle = flying && (this.input.throttleKey || s.throttle > 0);
    // Throttle follows the W key in flight; shot staging sets s.throttle directly.
    if (flying) s.throttle = this.input.throttleKey ? 1 : (SHOT ? s.throttle : 0);
    const engines = s.parts.filter((b) => b.part === 'engine' && !b.dead);
    const burn = engines.length * 26 * s.throttle * dt;
    if (burn > 0 && s.fuel > 0) {
      // Drain fuel from tanks, top tank first.
      let left = burn;
      for (const t of s.parts.filter((b) => b.part === 'tank' && !b.dead)) {
        const take = Math.min(t.fuel, left);
        t.fuel -= take; left -= take;
        if (left <= 0) break;
      }
      s.fuel = rocketFuel(s.parts);
    }
    const thrusting = flying && s.throttle > 0 && s.fuel > 0;
    const steer = flying ? (this.input.steerRight ? 1 : 0) - (this.input.steerLeft ? 1 : 0) : 0;
    // Thrust is a force on the whole craft: divide total engine thrust by the
    // live craft mass so a heavy stack still lifts, and apply the same
    // acceleration to every part so the joints carry no strain from thrust.
    const liveParts = s.parts.filter((b) => !b.dead);
    const totalMass = Math.max(1, liveParts.reduce((a, b) => a + b.mass, 0));
    const totalThrust = engines.reduce((a, e) => a + e.thrust, 0) * s.throttle;
    const thrustAcc = thrusting ? totalThrust / totalMass : 0;
    const thrustDir = engines.length ? { x: Math.sin(engines[0].angle), y: -Math.cos(engines[0].angle) } : { x: 0, y: -1 };
    // Open parachute: heavy drag on the whole assembly still bolted to the
    // capsule, so the chute slows the craft without tearing its joints.
    const chuteSet = s.chuteDeployed ? this.capsuleAssembly() : null;
    const forces = (b, d) => {
      if (thrusting && liveParts.includes(b)) {
        b.vx += thrustDir.x * thrustAcc * d;
        b.vy += thrustDir.y * thrustAcc * d;
      }
      if (b.part === 'engine' && thrusting) {
        // Steering: tilt the whole stack via the engine.
        b.av += steer * 1.6 * d;
      }
      if (b.part === 'capsule' && steer !== 0) b.av += steer * 0.5 * d;
      // Fins steady the craft: damp spin while airborne.
      if (b.part === 'fin' && flying) b.av *= (1 - 0.8 * d);
      if (chuteSet && chuteSet.has(b)) {
        b.dragK = 0.0045;
        if (b.vy > 140) b.vy = 140; // terminal descent ~14 m/s: quick but survivable
      }
    };
    s.world.step(dt, forces);
    // Exhaust particles from each firing engine.
    if (thrusting) {
      for (const e of engines) {
        const nx = e.x - Math.sin(e.angle) * (e.r + 4);
        const ny = e.y + Math.cos(e.angle) * (e.r + 4);
        s.particles.flame(nx, ny, 2);
        if (s.rng() < 0.5) s.particles.smoke(nx, ny + 14, 1, 8);
      }
    }
    this.audio.setEngine(thrusting, s.throttle);
    // Track flight state: altitude, velocity, landing.
    const live = s.parts.filter((b) => !b.dead);
    if (live.length) {
      const c = rocketCenter(live);
      s.rocketCenterX = c.x;
      s.rocketTopY = Math.min(...live.map((b) => b.y - b.r));
      s.rocketVel = { x: live.reduce((a, b) => a + b.vx, 0) / live.length, y: live.reduce((a, b) => a + b.vy, 0) / live.length };
      const alt = altitudeMetres(s.rocketTopY);
      if (flying && alt > s.maxAlt) s.maxAlt = alt;
      // Landing: craft at rest on the ground.
      const capsule = live.find((b) => b.part === 'capsule');
      if (flying && capsule) {
        const speed = Math.hypot(s.rocketVel.x, s.rocketVel.y);
        const gy = s.terrain.groundHeight(capsule.x);
        const onGround = capsule.y + capsule.r >= gy - 2;
        if (onGround && speed < 32) {
          s.restTime += dt;
          if (s.restTime > 0.8) {
            const padIdx = s.terrain.pads.findIndex((p) => Math.abs(capsule.x - p.x) < p.w / 2);
            s.landedPad = padIdx;
            s.landedSoft = s.lastImpact < 200; // under the 300 px/s crash line
            s.mode = 'landed';
            this.audio.stopEngine();
            if (padIdx >= 0 && s.landedSoft) {
              s.particles.confetti(capsule.x, capsule.y - 100);
              this.audio.success();
            } else {
              this.audio.thud();
            }
          }
        } else {
          s.restTime = 0;
        }
      }
    }
    s.particles.update(dt);
  }

  updateCamera(snap) {
    const s = this.state;
    const W = this.canvas.width / this.dpr, H = this.canvas.height / this.dpr;
    let tx, ty, tz;
    if (s.mode === 'build' || s.mode === 'title') {
      tx = 0; ty = -150; tz = Math.min(1, W / 1250);
    } else {
      const c = rocketCenter(s.parts.filter((b) => !b.dead));
      const altPx = Math.max(0, -c.y);
      tz = Math.max(0.34, Math.min(1, 950 / (altPx + 750)));
      tx = c.x;
      ty = c.y - 60 / tz;
    }
    if (snap) {
      s.camera.cx = tx; s.camera.cy = ty; s.camera.zoom = tz;
    } else {
      const k = 0.06;
      s.camera.cx += (tx - s.camera.cx) * k;
      s.camera.cy += (ty - s.camera.cy) * k;
      s.camera.zoom += (tz - s.camera.zoom) * k;
    }
  }

  loop(t) {
    requestAnimationFrame((nt) => this.loop(nt));
    const dtMs = Math.min(100, t - this.last);
    this.last = t;
    const s = this.state;
    if (!s.frozen && !this.paused) {
      this.acc += dtMs / 1000;
      let n = 0;
      // Physics only runs once the craft is flying (or tumbling after a
      // crash/landing). In build/title mode parts hold still where placed,
      // so the stack never sags or snaps its joints before launch.
      if (s.mode === 'fly' || s.mode === 'crashed' || s.mode === 'landed') {
        while (this.acc >= STEP && n < 5) {
          this.physicsStep(STEP);
          this.acc -= STEP;
          n++;
        }
        if (n === 5) this.acc = 0;
      } else {
        this.acc = 0;
        s.particles.update(Math.min(0.05, dtMs / 1000));
      }
      this.updateCamera(false);
    }
    const W = this.canvas.width / this.dpr, H = this.canvas.height / this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    drawScene(this.ctx, s, W, H);
    drawHUD(this.ctx, s, W, H);
    drawToolbar(this.ctx, s, W, H);
    if (s.mode === 'title') drawTitle(this.ctx, s, W, H);
    if (s.mode === 'crashed' || s.mode === 'landed') drawBanner(this.ctx, s, W, H);
    // Pause chip.
    if (this.paused) {
      this.ctx.fillStyle = 'rgba(5,8,20,0.6)';
      this.ctx.fillRect(0, 0, W, H);
      this.ctx.fillStyle = '#ffffff';
      this.ctx.font = 'bold 44px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText('PAUSED — Esc to resume', W / 2, H / 2);
      this.ctx.textAlign = 'left';
    }
    // Mission-complete toast.
    const m = checkMission(s.missions[s.missionIndex], s);
    if (m.done && s.mode === 'landed') {
      this.ctx.fillStyle = '#ffd23d';
      this.ctx.font = 'bold 22px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(`★ MISSION COMPLETE: ${s.missions[s.missionIndex].name} ★`, W / 2, H * 0.30 + 132);
      this.ctx.textAlign = 'left';
    }
  }
}

const canvas = document.getElementById('game');
new Game(canvas);
