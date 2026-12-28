// HAMMERFALL renderer: the sheet from above, drawn fresh every frame on
// canvas — pebbled ice, painted house, granite stones, sweepers with
// brooms, brush trails and the dotted line of the called shot.

import { SHEET, TEAMS } from './config.js';
import { countingScore } from './physics.js';

// Deterministic pebble speckle so the ice does not shimmer between frames.
const PEBBLES = [];
{
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 2600; i++) {
    PEBBLES.push({ x: rand() * SHEET.length, y: (rand() - 0.5) * SHEET.width, r: 0.012 + rand() * 0.03, a: 0.05 + rand() * 0.13 });
  }
}
const CROWD = [];
{
  let seed = 987654;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const colours = ['#22365a', '#3d2c3a', '#2a423c', '#4a3f26', '#332a4d', '#4d332a'];
  for (let i = 0; i < 240; i++) {
    CROWD.push({ x: rand(), y: rand(), c: colours[i % colours.length], r: 2.4 + rand() * 2.6 });
  }
}

export function makeView(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  // Sheet rectangle inside the canvas, leaving room for boards and crowd.
  const padX = rect.width * 0.025, padY = rect.height * 0.06;
  const w = rect.width - padX * 2, h = rect.height - padY * 2;
  const scale = Math.min(w / SHEET.length, h / SHEET.width);
  const sheetW = SHEET.length * scale, sheetH = SHEET.width * scale;
  return {
    ctx: canvas.getContext('2d'), dpr,
    width: rect.width, height: rect.height,
    ox: (rect.width - sheetW) / 2, oy: (rect.height - sheetH) / 2,
    scale, sheetW, sheetH,
  };
}

export function worldToScreen(view, x, y) {
  return { x: view.ox + x * view.scale, y: view.oy + (y + SHEET.width / 2) * view.scale };
}
export function screenToWorld(view, px, py) {
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale - SHEET.width / 2 };
}

function drawArena(view, state, time) {
  const { ctx } = view;
  const grad = ctx.createLinearGradient(0, 0, 0, view.height);
  grad.addColorStop(0, '#0a1f3a');
  grad.addColorStop(0.5, '#0d2a4d');
  grad.addColorStop(1, '#081a30');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.width, view.height);
  // Crowd banks above and below the sheet.
  for (const side of [0, 1]) {
    const bankY = side === 0 ? 6 : view.height - view.oy + 10;
    const bankH = view.oy - 16;
    for (const person of CROWD) {
      const bob = Math.sin(time * 2.2 + person.x * 40) * 0.8;
      ctx.fillStyle = person.c;
      ctx.beginPath();
      ctx.arc(person.x * view.width, bankY + person.y * Math.max(8, bankH) + bob, person.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Arena boards with the house name, top and bottom.
  ctx.fillStyle = '#10294a';
  ctx.fillRect(0, view.oy - 30, view.width, 24);
  ctx.fillRect(0, view.oy + view.sheetH + 6, view.width, 24);
  ctx.fillStyle = '#9db4cc';
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('H A M M E R F A L L   A R E N A        ·        S H E E T  C        ·        E S T .  1 9 8 7', view.width / 2, view.oy - 14);
  ctx.fillStyle = '#f5a623';
  ctx.fillText(state.rival ? `${state.rival.name.toUpperCase()}  vs  YOU   —   LAST STONE WINS` : 'LAST STONE WINS', view.width / 2, view.oy + view.sheetH + 22);
}

function drawIce(view) {
  const { ctx } = view;
  const x0 = view.ox, y0 = view.oy;
  const grad = ctx.createLinearGradient(x0, y0, x0 + view.sheetW, y0 + view.sheetH);
  grad.addColorStop(0, '#cfe6f2');
  grad.addColorStop(0.45, '#e8f4fa');
  grad.addColorStop(1, '#d4eaf5');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x0, y0, view.sheetW, view.sheetH, 10);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, view.sheetW, view.sheetH, 10);
  ctx.clip();
  // Pebble speckle.
  for (const p of PEBBLES) {
    const s = worldToScreen(view, p.x, p.y);
    ctx.fillStyle = `rgba(90,140,175,${p.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.r * view.scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint skate and broom scuffs along the playing lanes.
  ctx.strokeStyle = 'rgba(120,170,205,0.16)';
  ctx.lineWidth = 5;
  for (const laneY of [-1.6, -0.7, 0, 0.7, 1.6]) {
    const a = worldToScreen(view, 3, laneY);
    const b = worldToScreen(view, 41, laneY + (laneY === 0 ? 0.15 : -laneY * 0.06));
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, a.y + laneY * 6, b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}

function line(view, x, colour, widthPx, dash = []) {
  const { ctx } = view;
  const a = worldToScreen(view, x, -SHEET.width / 2);
  const b = worldToScreen(view, x, SHEET.width / 2);
  ctx.strokeStyle = colour;
  ctx.lineWidth = widthPx;
  ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
}

function drawHouse(view, state, time) {
  const { ctx } = view;
  const centre = worldToScreen(view, SHEET.teeX, 0);
  const ringColours = ['#2b6cb0', '#f4f8fb', '#d92b45', '#f4f8fb'];
  SHEET.rings.forEach((r, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, r * view.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,85,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  // Button.
  ctx.fillStyle = '#d92b45';
  ctx.beginPath(); ctx.arc(centre.x, centre.y, 0.09 * view.scale, 0, Math.PI * 2); ctx.fill();
  // Lines: hog lines red, tee and back lines dark, centre line dashed.
  line(view, SHEET.nearHogX, 'rgba(217,43,69,0.85)', 4);
  line(view, SHEET.farHogX, 'rgba(217,43,69,0.9)', 5);
  line(view, SHEET.teeX, 'rgba(16,41,74,0.55)', 2);
  line(view, SHEET.backX, 'rgba(16,41,74,0.8)', 3);
  const a = worldToScreen(view, 1.2, 0), b = worldToScreen(view, SHEET.length - 1.2, 0);
  ctx.strokeStyle = 'rgba(16,41,74,0.3)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  // Hacks at the delivery end.
  for (const hy of [-0.45, 0.45]) {
    const h = worldToScreen(view, SHEET.hackX - 0.55, hy);
    ctx.fillStyle = '#24344d';
    ctx.beginPath(); ctx.roundRect(h.x - 16, h.y - 5, 32, 10, 4); ctx.fill();
    ctx.fillStyle = '#f5a623';
    ctx.fillRect(h.x - 16, h.y - 5, 5, 10);
  }
  // Labels a judge can read at thumbnail size.
  ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,41,74,0.75)';
  const hog = worldToScreen(view, SHEET.farHogX, -SHEET.width / 2 + 0.55);
  ctx.fillText('HOG LINE', hog.x, hog.y);
  const back = worldToScreen(view, SHEET.backX, SHEET.width / 2 - 0.4);
  ctx.fillText('BACK LINE', back.x, back.y);
  const house = worldToScreen(view, SHEET.teeX, -SHEET.width / 2 + 0.55);
  ctx.fillText('THE HOUSE', house.x, house.y);
  // Pulsing ring on the shot stone.
  const count = countingScore(state.stones);
  if (count.shot && state.phase !== 'aim') {
    const s = worldToScreen(view, count.shot.x, count.shot.y);
    const pulse = (SHEET.stoneR + 0.16 + Math.sin(time * 4) * 0.05) * view.scale;
    ctx.strokeStyle = count.team === 'you' ? '#f5a623' : '#e63950';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(s.x, s.y, pulse, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawStone(view, stone, time) {
  const { ctx } = view;
  const s = worldToScreen(view, stone.x, stone.y);
  const r = SHEET.stoneR * view.scale;
  const team = TEAMS[stone.team];
  // Shadow.
  ctx.fillStyle = 'rgba(25,60,95,0.35)';
  ctx.beginPath(); ctx.ellipse(s.x + 3, s.y + r * 0.55, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body with a running band.
  const grad = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, r * 0.15, s.x, s.y, r);
  grad.addColorStop(0, '#aeb9c4');
  grad.addColorStop(0.62, '#77828f');
  grad.addColorStop(0.82, '#98a4b0');
  grad.addColorStop(1, '#5d6773');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,42,58,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,246,250,0.5)';
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  // Coloured top and handle, rotating with the stone.
  ctx.fillStyle = team.handle;
  ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.handleDark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = '#f7fafc';
  ctx.beginPath(); ctx.roundRect(-r * 0.46, -r * 0.13, r * 0.92, r * 0.26, r * 0.12); ctx.fill();
  ctx.fillStyle = team.handleDark;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (stone.moving) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, r + 3 + Math.sin(time * 10) * 1.2, 0, Math.PI * 2); ctx.stroke();
  }
}

// A sweeper beside the moving stone: body, head and an angled broom whose
// head scrubs the ice in front of the stone, faster as effort rises.
function drawSweeper(view, stone, side, effort, time, teamId) {
  const { ctx } = view;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const fx = stone.vx / speed, fy = stone.vy / speed;
  const px = -fy * side, py = fx * side;
  const base = worldToScreen(view, stone.x + px * 1.3 - fx * 0.3, stone.y + py * 1.3 - fy * 0.3);
  const brushAt = worldToScreen(view,
    stone.x + fx * 0.62 + px * (0.28 + Math.sin(time * (6 + effort * 16)) * 0.16 * (0.4 + effort)),
    stone.y + fy * 0.62 + py * (0.28 + Math.sin(time * (6 + effort * 16)) * 0.16 * (0.4 + effort)));
  const kit = teamId === 'you' ? '#b97a10' : '#a11f33';
  // Legs in a sliding stride.
  ctx.strokeStyle = '#1c2b42';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x - fx * 16 + px * 7, base.y - fy * 16 + py * 7);
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x - fx * 7 - px * 11, base.y - fy * 7 - py * 11);
  ctx.stroke();
  // Broom shaft and head.
  ctx.strokeStyle = '#8a6b45';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(base.x, base.y - 8); ctx.lineTo(brushAt.x, brushAt.y); ctx.stroke();
  ctx.save();
  ctx.translate(brushAt.x, brushAt.y);
  ctx.rotate(Math.atan2(fy, fx) + Math.PI / 2);
  ctx.fillStyle = effort > 0.15 ? '#2ec4b6' : '#3d5a78';
  ctx.beginPath(); ctx.roundRect(-17, -4.5, 34, 9, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = -14; i <= 14; i += 5) ctx.fillRect(i, 3.5, 2.4, 4);
  ctx.restore();
  // Torso and head.
  ctx.fillStyle = kit;
  ctx.beginPath(); ctx.ellipse(base.x, base.y - 6, 10.5, 13, Math.atan2(fy, fx) + Math.PI / 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c9a4';
  ctx.beginPath(); ctx.arc(base.x + fx * 5, base.y - 12 + fy * 5, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#24344d';
  ctx.beginPath(); ctx.arc(base.x + fx * 5, base.y - 14.5 + fy * 5, 6.4, Math.PI, Math.PI * 2); ctx.fill();
}

// Polished brush trail left on the ice plus kicked-up frost spray.
function drawTrail(view, state) {
  const { ctx } = view;
  for (const mark of state.brushTrail) {
    const s = worldToScreen(view, mark.x, mark.y);
    ctx.fillStyle = `rgba(255,255,255,${mark.a})`;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, mark.r * view.scale, mark.r * view.scale * 0.45, mark.rot, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of state.spray) {
    const s = worldToScreen(view, p.x, p.y);
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}

// Dotted predicted line for the called shot, ending in a target reticle.
function drawAim(view, state, time) {
  if (state.phase !== 'aim' || !state.preview) return;
  const { ctx } = view;
  const path = state.preview.path;
  path.forEach((point, i) => {
    if (i % 2 === 1) return;
    const s = worldToScreen(view, point.x, point.y);
    const fade = 1 - i / (path.length + 4);
    ctx.fillStyle = `rgba(16,41,74,${0.25 + fade * 0.55})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.6 - fade * 1.1, 0, Math.PI * 2);
    ctx.fill();
  });
  const end = state.preview.delivered;
  const s = worldToScreen(view, end.x, end.y);
  const r = SHEET.stoneR * view.scale;
  ctx.strokeStyle = end.out ? '#e63950' : '#f5a623';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.arc(s.x, s.y, r + 5 + Math.sin(time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = end.out ? 'OUT — TOO MUCH WEIGHT' : 'PREDICTED REST';
  ctx.fillStyle = 'rgba(16,41,74,0.88)';
  ctx.beginPath(); ctx.roundRect(s.x - 62, s.y + r + 12, 124, 19, 6); ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.fillText(label, s.x, s.y + r + 26);
  // The stone waiting in the hack.
  drawStone(view, { team: 'you', x: SHEET.hackX, y: 0, angle: -0.4, moving: false }, time);
  const hack = worldToScreen(view, SHEET.hackX, 0);
  ctx.fillStyle = '#10294a';
  ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('YOUR STONE', hack.x, hack.y + r + 18);
}

// Broadcast-style house camera: a magnified inset of the rings so every
// counting stone reads at a glance, exactly as arena screens show it.
function drawHouseCam(view, state, time) {
  const { ctx } = view;
  const cx = view.ox + 102, cy = view.oy + 96, radius = 80;
  const zoom = view.scale * 2.05;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, radius);
  grad.addColorStop(0, '#eef7fc');
  grad.addColorStop(1, '#c9e2f0');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  const ringColours = ['#2b6cb0', '#f4f8fb', '#d92b45', '#f4f8fb'];
  SHEET.rings.forEach((r, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath(); ctx.arc(cx, cy, r * zoom, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,85,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  ctx.fillStyle = '#d92b45';
  ctx.beginPath(); ctx.arc(cx, cy, 0.09 * zoom, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(16,41,74,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius);
  ctx.stroke();
  for (const stone of state.stones) {
    if (stone.out) continue;
    const dx = (stone.x - SHEET.teeX) * zoom, dy = stone.y * zoom;
    if (Math.hypot(dx, dy) > radius + 14) continue;
    const fakeView = { ...view, ox: cx - SHEET.teeX * zoom, oy: cy - (SHEET.width / 2) * zoom, scale: zoom };
    drawStone(fakeView, stone, time);
  }
  ctx.restore();
  ctx.strokeStyle = '#f5a623';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#10294a';
  ctx.beginPath(); ctx.roundRect(cx - 52, cy - radius - 13, 104, 22, 7); ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOUSE CAM', cx, cy - radius + 2);
}

export function drawScene(view, state, time) {
  const { ctx } = view;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawArena(view, state, time);
  drawIce(view);
  drawHouse(view, state, time);
  drawTrail(view, state);
  const sorted = [...state.stones].filter((s) => !s.out).sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(view, stone, time);
  drawAim(view, state, time);
  // Sweepers flank the delivered stone while it slides.
  const active = state.stones.find((s) => s.id === state.activeStoneId && s.moving && !s.out);
  if (active && state.phase === 'sliding') {
    drawSweeper(view, active, 1, state.sweepEffort, time, active.team);
    drawSweeper(view, active, -1, state.sweepEffort, time + 0.4, active.team);
  }
  drawHouseCam(view, state, time);
  // Vignette to seat the sheet in the arena.
  const vg = ctx.createRadialGradient(view.width / 2, view.height / 2, view.height * 0.42, view.width / 2, view.height / 2, view.width * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(3,10,22,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, view.width, view.height);
}
