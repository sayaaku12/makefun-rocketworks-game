// Mouse + keyboard input: part picking, placement with snap, erase,
// launch, throttle, steering, staging, parachute, pause and reset.
// The game object hands this class callbacks; it owns no game logic.
import { PART_ORDER } from './parts.js';
import { toolbarLayout, missionButtonRect } from './render.js';

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, inCanvas: false, down: false };
    canvas.addEventListener('mousemove', (e) => this.onMove(e));
    canvas.addEventListener('mousedown', (e) => this.onDown(e));
    canvas.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('mouseleave', () => { this.mouse.inCanvas = false; });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
  }

  canvasPos(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  onMove(e) {
    const p = this.canvasPos(e);
    this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.inCanvas = true;
    this.game.updateMouseWorld(p.x, p.y);
  }

  onDown(e) {
    const p = this.canvasPos(e);
    this.mouse.down = true;
    this.game.audio.ensure();
    if (this.game.mode === 'title') { this.game.startBuild(); return; }
    const W = this.canvas.width / this.game.dpr;
    const H = this.canvas.height / this.game.dpr;
    // Toolbar clicks.
    for (const r of toolbarLayout(W, H)) {
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
        this.game.toolbarClick(r);
        return;
      }
    }
    // Mission cycle button (top right).
    const mb = missionButtonRect(W);
    if (p.x >= mb.x && p.x <= mb.x + mb.w && p.y >= mb.y && p.y <= mb.y + mb.h) {
      this.game.nextMission();
      return;
    }
    if (p.y > H - 96) return; // inside the toolbar strip, ignore
    this.game.canvasClick(p.x, p.y);
  }

  onKey(e, down) {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (down && !e.repeat) {
      if (k === ' ') { this.game.toggleLaunch(); return; }
      if (k === 'r') { this.game.reset(); return; }
      if (k === 'p') { this.game.deployChute(); return; }
      if (k === 'x') { this.game.stage(); return; }
      if (k === 'e') { this.game.setTool('erase'); return; }
      if (k === 'm') { this.game.nextMission(); return; }
      if (k === 'escape') { this.game.togglePause(); return; }
      const idx = PART_ORDER.findIndex((id) => {
        const order = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
        return order[PART_ORDER.indexOf(id)] === k;
      });
      if (idx >= 0) this.game.selectPart(PART_ORDER[idx]);
    }
    if (down) this.keys.add(k); else this.keys.delete(k);
  }

  get throttleKey() { return this.keys.has('w') || this.keys.has('arrowup'); }
  get steerLeft() { return this.keys.has('a') || this.keys.has('arrowleft'); }
  get steerRight() { return this.keys.has('d') || this.keys.has('arrowright'); }
}
