// Deterministic particle effects: smoke, fire, sparks, debris puffs and
// confetti. All randomness comes from the injected seeded rng.
import { rngRange } from './rng.js';

export class Particles {
  constructor(rng) {
    this.rng = rng;
    this.list = [];
  }

  spawn(x, y, vx, vy, life, size, color, kind) {
    this.list.push({ x, y, vx, vy, life, maxLife: life, size, color, kind: kind || 'dot' });
  }

  smoke(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      this.spawn(
        x + rngRange(this.rng, -spread, spread), y + rngRange(this.rng, -6, 6),
        rngRange(this.rng, -22, 22), rngRange(this.rng, -38, -8),
        rngRange(this.rng, 0.9, 1.9), rngRange(this.rng, 7, 16), '#cfd3dc', 'smoke',
      );
    }
  }

  flame(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.spawn(
        x + rngRange(this.rng, -9, 9), y + rngRange(this.rng, 0, 10),
        rngRange(this.rng, -14, 14), rngRange(this.rng, 90, 210),
        rngRange(this.rng, 0.18, 0.42), rngRange(this.rng, 5, 13),
        this.rng() < 0.5 ? '#ffb13d' : '#ff6a2a', 'flame',
      );
    }
  }

  explosion(x, y) {
    for (let i = 0; i < 64; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 60 + this.rng() * 360;
      this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        rngRange(this.rng, 0.5, 1.3), rngRange(this.rng, 6, 16),
        this.rng() < 0.4 ? '#ffd23d' : this.rng() < 0.5 ? '#ff6a2a' : '#3a3f4a', 'flame');
    }
    this.smoke(x, y, 26, 30);
    for (let i = 0; i < 16; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 140 + this.rng() * 380;
      this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 60,
        rngRange(this.rng, 0.5, 1.2), rngRange(this.rng, 2, 4), '#ffe9a8', 'spark');
    }
  }

  confetti(x, y) {
    const colors = ['#ff5d8f', '#ffd23d', '#4ade80', '#38bdf8', '#c084fc'];
    for (let i = 0; i < 60; i++) {
      this.spawn(x + rngRange(this.rng, -80, 80), y + rngRange(this.rng, -20, 20),
        rngRange(this.rng, -40, 40), rngRange(this.rng, -140, -30),
        rngRange(this.rng, 1.2, 2.4), rngRange(this.rng, 3, 6),
        colors[i % colors.length], 'confetti');
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') { p.vy -= 26 * dt; p.vx *= (1 - 0.6 * dt); p.size += 14 * dt; }
      if (p.kind === 'flame') { p.vy *= (1 - 2.2 * dt); }
      if (p.kind === 'spark') { p.vy += 300 * dt; }
      if (p.kind === 'confetti') { p.vy += 120 * dt; p.vx = Math.sin(p.life * 9 + p.x * 0.05) * 30; }
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  // Draw in screen space: toScreen maps world -> screen, zoom scales sizes.
  draw(ctx, toScreen, zoom) {
    const z = zoom || 1;
    const map = toScreen || ((x, y) => ({ x, y }));
    for (const p of this.list) {
      const t = p.life / p.maxLife;
      const sp = map(p.x, p.y);
      ctx.globalAlpha = Math.max(0, Math.min(1, t * 1.4));
      ctx.fillStyle = p.color;
      if (p.kind === 'smoke') {
        ctx.beginPath(); ctx.arc(sp.x, sp.y, p.size * z, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.fillRect(sp.x - (p.size * z) / 2, sp.y - (p.size * z) / 2, p.size * z, p.size * z * 0.6);
      } else {
        ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(1, p.size * t * z), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
