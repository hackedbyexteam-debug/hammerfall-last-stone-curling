// Granite stones, sweepers and the brush trail, drawn from directly above.
// A stone is a polished granite disc with a coloured handle; sweeping leaves a
// bright polished path and two brooms working ahead of the running stone.
import { SHEET, TEAMS } from './state.js';
import { roundRect } from './ice.js';

export function drawBrushTrail(g, stone) {
  if (!stone || stone.trail.length < 3) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  // The polished path: wide, bright, strongest where the brooms worked hardest.
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    stone.trail.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
    g.strokeStyle = pass ? 'rgba(255,255,255,0.55)' : 'rgba(150,205,240,0.40)';
    g.lineWidth = pass ? 30 : 52;
    g.stroke();
  }
  // Bristle streaks along the trail.
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
  for (let i = 4; i < stone.trail.length; i += 5) {
    const p = stone.trail[i], q = stone.trail[i - 4];
    const dx = p.x - q.x, dy = p.y - q.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    g.beginPath();
    g.moveTo(p.x + nx * 17, p.y + ny * 17); g.lineTo(p.x - nx * 17, p.y - ny * 17);
    g.stroke();
  }
  g.restore();
}

export function drawStone(g, s, highlighted) {
  const team = TEAMS[s.team], r = SHEET.stoneR;
  g.save();
  // Contact shadow, offset as if lit from the arena roof.
  g.fillStyle = 'rgba(18,44,70,0.34)';
  g.beginPath(); g.ellipse(s.x + 5, s.y + 8, r * 1.02, r * 0.88, 0, 0, 6.29); g.fill();
  // Granite body: radial polish, dark rim, speckled stone.
  const body = g.createRadialGradient(s.x - r * 0.38, s.y - r * 0.42, r * 0.12, s.x, s.y, r * 1.05);
  body.addColorStop(0, '#e8edf1'); body.addColorStop(0.45, '#aeb9c2');
  body.addColorStop(0.8, '#6d7a85'); body.addColorStop(1, '#46525c');
  g.fillStyle = body;
  g.beginPath(); g.arc(s.x, s.y, r, 0, 6.29); g.fill();
  g.save();
  g.beginPath(); g.arc(s.x, s.y, r - 1, 0, 6.29); g.clip();
  let seed = s.seed;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.29, d = rnd() * r * 0.92;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(30,42,54,0.30)';
    g.beginPath(); g.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 0.8 + rnd() * 1.7, 0, 6.29); g.fill();
  }
  g.restore();
  g.strokeStyle = 'rgba(24,36,48,0.65)'; g.lineWidth = 1.6;
  g.beginPath(); g.arc(s.x, s.y, r - 0.8, 0, 6.29); g.stroke();
  // Running band sheen.
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3;
  g.beginPath(); g.arc(s.x, s.y, r * 0.78, Math.PI * 0.9, Math.PI * 1.55); g.stroke();
  // Handle: coloured grip on two posts, turned by the stone's rotation.
  g.translate(s.x, s.y); g.rotate(s.angle);
  g.fillStyle = team.dark;
  roundRect(g, -r * 0.62, -4.5, 9, 9, 3); g.fill();
  roundRect(g, r * 0.62 - 9, -4.5, 9, 9, 3); g.fill();
  const grip = g.createLinearGradient(0, -8, 0, 8);
  grip.addColorStop(0, team.light); grip.addColorStop(0.5, team.handle); grip.addColorStop(1, team.dark);
  g.fillStyle = grip;
  roundRect(g, -r * 0.66, -7.5, r * 1.32, 15, 7.5); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  roundRect(g, -r * 0.58, -6, r * 1.16, 4.5, 2.2); g.fill();
  g.restore();
  if (highlighted) {
    g.save();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3;
    g.setLineDash([7, 6]);
    g.beginPath(); g.arc(s.x, s.y, r + 8, 0, 6.29); g.stroke();
    g.restore();
  }
}

export function drawSweepers(g, state) {
  const s = state.active;
  if (!s || !s.moving || !state.sweeping) return;
  const speed = Math.hypot(s.vx, s.vy) || 1;
  const fx = s.vx / speed, fy = s.vy / speed;         // forward
  const nx = -fy, ny = fx;                            // sideways
  const swing = Math.sin(state.time * 22) * 15;       // broom stroke
  for (const side of [-1, 1]) {
    const bx = s.x + fx * 40 + nx * side * 34 + fx * swing * side;
    const by = s.y + fy * 40 + ny * side * 34 + fy * swing * side;
    // Broom head with bristles, angled across the path.
    g.save(); g.translate(bx, by); g.rotate(Math.atan2(fy, fx) + side * 0.5);
    g.fillStyle = 'rgba(18,44,70,0.30)';
    g.beginPath(); g.ellipse(3, 6, 26, 9, 0, 0, 6.29); g.fill();
    const head = g.createLinearGradient(0, -8, 0, 8);
    head.addColorStop(0, '#f5d76e'); head.addColorStop(1, '#c9930a');
    g.fillStyle = head; roundRect(g, -20, -7, 40, 14, 6); g.fill();
    g.strokeStyle = 'rgba(120,80,0,0.65)'; g.lineWidth = 1.4;
    for (let i = -17; i <= 17; i += 5) { g.beginPath(); g.moveTo(i, 6); g.lineTo(i + 3, 13); g.stroke(); }
    g.restore();
    // Sweeper figure behind the broom: kit-coloured body, head, long shadow.
    const px = bx - fx * 44 + nx * side * 8, py = by - fy * 44 + ny * side * 8;
    const team = TEAMS[s.team];
    g.save(); g.translate(px, py); g.rotate(Math.atan2(fy, fx));
    g.fillStyle = 'rgba(18,44,70,0.32)';
    g.beginPath(); g.ellipse(7, 10, 30, 13, 0.4, 0, 6.29); g.fill();
    g.strokeStyle = '#8a6a42'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(8, side * 6); g.lineTo(40, side * 16); g.stroke();   // broom shaft
    const kit = g.createLinearGradient(-16, 0, 16, 0);
    kit.addColorStop(0, team.dark); kit.addColorStop(1, team.handle);
    g.fillStyle = kit;
    g.beginPath(); g.ellipse(0, 0, 22, 14, 0, 0, 6.29); g.fill();              // torso from above
    g.fillStyle = '#1c2733';
    g.beginPath(); g.ellipse(-17, -8, 11, 5.5, 0.5, 0, 6.29); g.fill();        // legs trailing
    g.beginPath(); g.ellipse(-17, 8, 11, 5.5, -0.5, 0, 6.29); g.fill();
    g.fillStyle = '#e8b98d';
    g.beginPath(); g.arc(15, 0, 8.5, 0, 6.29); g.fill();                        // head
    g.fillStyle = team.handle;
    g.beginPath(); g.arc(13.5, 0, 8.5, Math.PI * 0.55, Math.PI * 1.45); g.fill(); // cap
    g.restore();
  }
}

export function drawThrower(g, state) {
  if (state.phase !== 'aim' && state.phase !== 'charging') return;
  const team = TEAMS[state.turn];
  const x = SHEET.hackX - 6, y = SHEET.centreY;
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(18,44,70,0.32)';
  g.beginPath(); g.ellipse(8, 12, 34, 14, 0.35, 0, 6.29); g.fill();
  const kit = g.createLinearGradient(-18, 0, 20, 0);
  kit.addColorStop(0, team.dark); kit.addColorStop(1, team.handle);
  g.fillStyle = kit;
  g.beginPath(); g.ellipse(0, 0, 21, 13.5, 0, 0, 6.29); g.fill();
  g.fillStyle = '#1c2733';
  g.beginPath(); g.ellipse(-22, -9, 13, 6, 0.45, 0, 6.29); g.fill();
  g.beginPath(); g.ellipse(-22, 10, 13, 6, -0.45, 0, 6.29); g.fill();
  g.fillStyle = '#e8b98d';
  g.beginPath(); g.arc(17, 0, 9, 0, 6.29); g.fill();
  g.fillStyle = team.handle;
  g.beginPath(); g.arc(15.5, 0, 9, Math.PI * 0.55, Math.PI * 1.45); g.fill();
  g.restore();
  // The stone waiting in the hack.
  drawStone(g, { team: state.turn, x: SHEET.hackX + 26, y: SHEET.centreY, angle: 0.4, seed: 77 }, false);
}
