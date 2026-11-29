// All canvas drawing: sky, terrain, pads, parts, joints, particles, HUD,
// toolbar, title screen and result banners. Canvas only — so screenshots
// capture the whole game, HUD and toolbar included.
import { PARTS, PART_ORDER } from './parts.js';
import { altitudeMetres, distanceMetres } from './world.js';
import { missionStatusText } from './levels.js';

export function toolbarLayout(W, H) {
  const bw = 100, bh = 62, gap = 6;
  const total = PART_ORDER.length * (bw + gap) + 2 * (bw + gap) - gap;
  let x = Math.max(8, (W - total) / 2);
  const y = H - bh - 10;
  const rects = [];
  for (const id of PART_ORDER) {
    rects.push({ id, kind: 'part', x, y, w: bw, h: bh, label: PARTS[id].name });
    x += bw + gap;
  }
  rects.push({ id: 'erase', kind: 'tool', x, y, w: bw, h: bh, label: 'Erase' }); x += bw + gap;
  rects.push({ id: 'launch', kind: 'tool', x, y, w: bw, h: bh, label: 'LAUNCH' });
  return rects;
}

export function missionButtonRect(W) {
  return { x: W - 178, y: 12, w: 166, h: 30 };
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

export function worldToScreen(cam, W, H, wx, wy) {
  return { x: (wx - cam.cx) * cam.zoom + W / 2, y: (wy - cam.cy) * cam.zoom + H * 0.58 };
}

export function drawScene(ctx, state, W, H) {
  const cam = state.camera;
  const alt = altitudeMetres(state.rocketTopY ?? 0);
  // Sky: dusk blue near the ground, deep space blue high up.
  const skyTop = alt > 400 ? '#050914' : alt > 150 ? '#0d1b3d' : '#1b2f5e';
  const skyBot = alt > 400 ? '#0d1b3d' : alt > 150 ? '#274b7a' : '#e8833a';
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(0.75, alt > 150 ? '#16294f' : '#7a5a8a');
  grad.addColorStop(1, skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars (fade in with altitude) and a low sun.
  const starAlpha = Math.min(1, alt / 250);
  if (starAlpha > 0.02) {
    ctx.fillStyle = '#ffffff';
    for (const s of state.stars) {
      const sx = ((s.x - cam.cx * 0.12 * cam.zoom) % W + W) % W;
      const sy = ((s.y - cam.cy * 0.05 * cam.zoom) % H + H) % H;
      ctx.globalAlpha = starAlpha * s.a;
      ctx.fillRect(sx, sy, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }
  const sun = worldToScreen(cam, W, H, 900, -700);
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath(); ctx.arc(sun.x, sun.y, 34 * cam.zoom + 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,217,122,0.25)';
  ctx.beginPath(); ctx.arc(sun.x, sun.y, 60 * cam.zoom + 22, 0, Math.PI * 2); ctx.fill();

  // Clouds at fixed world spots, high up so they never crowd the pad.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const c of state.clouds) {
    const p = worldToScreen(cam, W, H, c.x, c.y);
    const s = cam.zoom;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 70 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + 40 * s, p.y + 6 * s, 52 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - 42 * s, p.y + 7 * s, 48 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Terrain: rolling ground with a grassy top edge.
  ctx.beginPath();
  const top = worldToScreen(cam, W, H, -W, 0);
  ctx.moveTo(0, top.y + 4000);
  for (let sx = 0; sx <= W; sx += 8) {
    const wx = cam.cx + (sx - W / 2) / cam.zoom;
    const wy = state.terrain.groundHeight(wx);
    const p = worldToScreen(cam, W, H, wx, wy);
    ctx.lineTo(sx, p.y);
  }
  ctx.lineTo(W, top.y + 4000);
  ctx.closePath();
  const ggrad = ctx.createLinearGradient(0, H * 0.4, 0, H);
  ggrad.addColorStop(0, '#4a7c3a');
  ggrad.addColorStop(0.25, '#3d5a2e');
  ggrad.addColorStop(1, '#241a12');
  ctx.fillStyle = ggrad;
  ctx.fill();
  // Grass line.
  ctx.strokeStyle = '#6fae4e'; ctx.lineWidth = 4; ctx.beginPath();
  for (let sx = 0; sx <= W; sx += 8) {
    const wx = cam.cx + (sx - W / 2) / cam.zoom;
    const wy = state.terrain.groundHeight(wx);
    const p = worldToScreen(cam, W, H, wx, wy);
    if (sx === 0) ctx.moveTo(sx, p.y); else ctx.lineTo(sx, p.y);
  }
  ctx.stroke();

  // Landing pads: metal decks with chevrons, lights and labels.
  for (const pad of state.terrain.pads) {
    const p = worldToScreen(cam, W, H, pad.x, 0);
    const w = pad.w * cam.zoom;
    const h = 14 * cam.zoom + 6;
    ctx.fillStyle = '#3a4152';
    ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    ctx.fillStyle = '#f2c14e';
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(p.x + i * (w / 7) - 4, p.y - h + 2, 8, h - 4);
    }
    ctx.fillStyle = '#e8e4d8';
    ctx.font = `bold ${Math.max(11, 13 * cam.zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(pad.label, p.x, p.y - h - 8);
    // Pad edge lights.
    ctx.fillStyle = state.mode === 'landed' && state.landedPad === state.terrain.pads.indexOf(pad) ? '#4ade80' : '#ff5d5d';
    ctx.beginPath(); ctx.arc(p.x - w / 2 + 6, p.y - h - 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x + w / 2 - 6, p.y - h - 4, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Joints first (under parts): steel bolts between neighbours.
  ctx.strokeStyle = '#c8ccd6';
  ctx.lineWidth = 3;
  for (const c of state.world.constraints) {
    if (c.broken) continue;
    const pa = { x: c.a.x + c.ax, y: c.a.y + c.ay };
    const pb = { x: c.b.x + c.bx, y: c.b.y + c.by };
    const sa = worldToScreen(cam, W, H, pa.x, pa.y);
    const sb = worldToScreen(cam, W, H, pb.x, pb.y);
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath(); ctx.arc((sa.x + sb.x) / 2, (sa.y + sb.y) / 2, 3.5, 0, Math.PI * 2); ctx.fill();
  }

  // Bodies.
  for (const b of state.world.bodies) {
    if (b.dead || b.fixed) continue;
    drawPart(ctx, state, b, W, H);
  }

  state.particles.draw(ctx, (x, y) => worldToScreen(cam, W, H, x, y), cam.zoom);

  // Ghost preview of the part about to be placed.
  if (state.mode === 'build' && state.selectedPart && state.mouse.inCanvas) {
    const def = PARTS[state.selectedPart];
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(state.mouse.wx, state.mouse.wy, def.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(state.mouse.wx, state.mouse.wy, def.r + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawPart(ctx, state, b, W, H) {
  const cam = state.camera;
  const p = worldToScreen(cam, W, H, b.x, b.y);
  const r = b.r * cam.zoom;
  if (r < 1.5) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(b.angle);
  const def = PARTS[b.part] || { color: b.color, dark: '#555555' };
  const flameOn = b.part === 'engine' && state.throttle > 0 && state.fuel > 0 && (state.mode === 'fly');
  switch (b.part) {
    case 'capsule': {
      ctx.fillStyle = def.color;
      roundRect(ctx, -r * 0.9, -r, r * 1.8, r * 2, r * 0.5); ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.fillRect(-r * 0.9, -r * 0.25, r * 1.8, r * 0.18);
      ctx.fillStyle = '#7ec8e3';
      ctx.beginPath(); ctx.arc(0, -r * 0.15, r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2b2f38'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-r * 0.14, -r * 0.28, r * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'tank': {
      ctx.fillStyle = def.color;
      roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.3); ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.fillRect(-r, -r * 0.35, r * 2, r * 0.16);
      ctx.fillRect(-r, r * 0.2, r * 2, r * 0.16);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-r * 0.7, -r * 0.8, r * 0.3, r * 1.6);
      // Fuel level bar inside the tank.
      const f = Math.max(0, Math.min(1, (b.fuel || 0) / 120));
      ctx.fillStyle = '#ffd23d';
      ctx.fillRect(-r * 0.8, r * 0.8 - f * r * 1.6, r * 1.6, f * r * 1.6);
      break;
    }
    case 'engine': {
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.moveTo(-r * 0.8, -r); ctx.lineTo(r * 0.8, -r); ctx.lineTo(r * 1.1, r * 0.9); ctx.lineTo(-r * 1.1, r * 0.9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1c1f26';
      ctx.beginPath(); ctx.arc(0, r * 0.9, r * 0.75, 0, Math.PI); ctx.fill();
      if (flameOn) {
        const fl = r * (3.0 + Math.sin(state.time * 40 + b.id) * 0.6);
        const fgrad = ctx.createLinearGradient(0, r, 0, r + fl);
        fgrad.addColorStop(0, '#fff3b0'); fgrad.addColorStop(0.4, '#ffb13d'); fgrad.addColorStop(1, 'rgba(255,106,42,0)');
        ctx.fillStyle = fgrad;
        ctx.beginPath(); ctx.moveTo(-r * 0.85, r * 0.8); ctx.lineTo(r * 0.85, r * 0.8); ctx.lineTo(0, r + fl); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'fin': {
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r, r); ctx.lineTo(-r, r); ctx.closePath(); ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.4); ctx.lineTo(r * 0.55, r * 0.7); ctx.lineTo(-r * 0.55, r * 0.7); ctx.closePath(); ctx.fill();
      break;
    }
    case 'wheel': {
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8ccd6';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2b2f38'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); ctx.stroke();
      }
      break;
    }
    case 'strut': {
      ctx.fillStyle = def.color;
      roundRect(ctx, -r * 0.5, -r, r, r * 2, 3); ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.fillRect(-r * 0.5, -r * 0.3, r, r * 0.2);
      break;
    }
    case 'chute': {
      if (state.chuteDeployed && state.mode !== 'build') {
        ctx.strokeStyle = '#e8e4d8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.4); ctx.lineTo(-r * 2.2, -r * 3.4); ctx.moveTo(r * 0.6, -r * 0.4); ctx.lineTo(r * 2.2, -r * 3.4); ctx.stroke();
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.arc(0, -r * 3.4, r * 2.4, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff5d8f';
        ctx.beginPath(); ctx.arc(0, -r * 3.4, r * 2.4, Math.PI * 1.25, Math.PI * 1.75); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = def.color;
        roundRect(ctx, -r * 0.8, -r * 0.6, r * 1.6, r * 1.2, r * 0.4); ctx.fill();
        ctx.fillStyle = def.dark;
        ctx.fillRect(-r * 0.8, 0, r * 1.6, r * 0.2);
      }
      break;
    }
    case 'ball': {
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'crate': {
      ctx.fillStyle = def.color;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeStyle = def.dark; ctx.lineWidth = 3;
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.beginPath(); ctx.moveTo(-r, -r); ctx.lineTo(r, r); ctx.moveTo(r, -r); ctx.lineTo(-r, r); ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawHUD(ctx, state, W, H) {
  const mission = state.missions[state.missionIndex];
  const alt = altitudeMetres(state.rocketTopY ?? 0);
  const speed = Math.round(Math.hypot(state.rocketVel?.x || 0, state.rocketVel?.y || 0) / 10);
  // Top bar.
  ctx.fillStyle = 'rgba(8,12,28,0.78)';
  ctx.fillRect(0, 0, W, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ROCKETWORKS', 14, 33);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#ffd23d';
  ctx.fillText(`ALT ${alt} m`, 210, 32);
  ctx.fillStyle = '#7ec8e3';
  ctx.fillText(`SPD ${speed} m/s`, 330, 32);
  ctx.fillStyle = '#e8e4d8';
  ctx.fillText(`DIST ${distanceMetres(state.rocketCenterX || 0)} m`, 460, 32);
  // Fuel gauge.
  const fuelMax = Math.max(1, state.fuelMax || 240);
  ctx.fillStyle = '#2b2f38';
  roundRect(ctx, 590, 16, 180, 20, 10); ctx.fill();
  ctx.fillStyle = state.fuel > 40 ? '#4ade80' : '#ff5d5d';
  roundRect(ctx, 592, 18, Math.max(0, 176 * (state.fuel / fuelMax)), 16, 8); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`FUEL ${Math.round(state.fuel)}`, 592, 48);
  // Mission chip (right side, kept clear of the fuel gauge).
  ctx.fillStyle = '#f2a541';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`MISSION: ${mission.name} — ${missionStatusText(mission, state)}`, W - 14, 32);
  ctx.textAlign = 'left';
  // Stage / chute / throttle chips.
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#e8e4d8';
  const chips = [
    `STAGE ${state.stage + 1}`,
    state.chuteDeployed ? 'CHUTE OPEN' : 'CHUTE READY (P)',
    state.mode === 'fly' ? `THROTTLE ${Math.round(state.throttle * 100)}%` : state.mode.toUpperCase(),
    `PARTS ${state.world.bodies.filter((b) => !b.dead && !b.fixed).length}`,
  ];
  ctx.fillText(chips.join('   •   '), 14, 74);
  // Mission hint line.
  ctx.fillStyle = '#c8ccd6';
  ctx.font = '14px sans-serif';
  ctx.fillText(`${mission.reward} — ${mission.hint}`, 14, 96);
}

export function drawToolbar(ctx, state, W, H) {
  const rects = toolbarLayout(W, H);
  ctx.fillStyle = 'rgba(8,12,28,0.88)';
  ctx.fillRect(0, H - 96, W, 96);
  ctx.fillStyle = '#e8e4d8';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUILD TOOLBAR — click a part, then click near the rocket to place it (snaps + bolts on) • [Space] launch • [R] reset', 14, H - 82);
  for (const r of rects) {
    const selected = (r.kind === 'part' && state.selectedPart === r.id) ||
      (r.id === 'erase' && state.tool === 'erase');
    ctx.fillStyle = r.id === 'launch' ? '#4ade80' : selected ? '#f2a541' : '#2b3446';
    roundRect(ctx, r.x, r.y, r.w, r.h, 9); ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : '#4a5568';
    ctx.lineWidth = 2;
    roundRect(ctx, r.x, r.y, r.w, r.h, 9); ctx.stroke();
    if (r.kind === 'part') {
      const def = PARTS[r.id];
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.arc(r.x + 22, r.y + r.h / 2, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(r.label, r.x + 42, r.y + 27);
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`[${def.key}]`, r.x + 42, r.y + 46);
    } else {
      ctx.fillStyle = r.id === 'launch' ? '#0b1026' : '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2 + 5);
      ctx.textAlign = 'left';
    }
  }
}

export function drawTitle(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(5,8,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23d';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('ROCKETWORKS', W / 2, H * 0.30);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Build a rocket. Light it. Land it.', W / 2, H * 0.30 + 44);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#c8ccd6';
  ctx.fillText('A 2D physics sandbox — gravity, thrust, drag, joints that snap, staging and parachutes.', W / 2, H * 0.30 + 78);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('CLICK TO START BUILDING', W / 2, H * 0.30 + 132);
  ctx.fillStyle = '#e8e4d8';
  ctx.font = '16px sans-serif';
  ctx.fillText('1–9 pick a part • click to place • E erase • Space launch • W throttle • A/D steer • X stage • P parachute • R reset', W / 2, H * 0.30 + 168);
  ctx.fillText('Goal: reach the mission altitude, then land the capsule softly on the target pad.', W / 2, H * 0.30 + 196);
  ctx.textAlign = 'left';
}

export function drawBanner(ctx, state, W, H) {
  if (state.mode !== 'crashed' && state.mode !== 'landed') return;
  const crashed = state.mode === 'crashed';
  ctx.fillStyle = crashed ? 'rgba(120,10,10,0.55)' : 'rgba(6,60,20,0.55)';
  ctx.fillRect(0, H * 0.30, W, 120);
  ctx.textAlign = 'center';
  ctx.fillStyle = crashed ? '#ff8a7a' : '#4ade80';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(crashed ? 'CRASH!' : 'LANDED!', W / 2, H * 0.30 + 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    crashed
      ? `The craft broke apart at ${state.crashSpeed || 0} m/s impact — rebuild stronger, add struts, land slower.  [R] rebuild`
      : `Soft landing on PAD ${'ABCD'[state.landedPad] || '?'} — max altitude ${state.maxAlt} m.  [R] fly again`,
    W / 2, H * 0.30 + 98,
  );
  ctx.textAlign = 'left';
}
