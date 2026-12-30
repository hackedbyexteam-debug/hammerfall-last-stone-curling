// The sheet seen from above: pebbled ice, painted house, boards and crowd.
// Painted once to an offscreen canvas; the gloss and brush trails draw live.
import { SHEET } from './state.js';

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function paintSheet() {
  const c = document.createElement('canvas');
  c.width = SHEET.width; c.height = SHEET.height;
  const g = c.getContext('2d');
  const rnd = seededRandom(20261231);
  // Arena darkness around the sheet, so the bright ice carries the frame.
  const arena = g.createLinearGradient(0, 0, 0, SHEET.height);
  arena.addColorStop(0, '#101d2c'); arena.addColorStop(0.5, '#16283c'); arena.addColorStop(1, '#0c1624');
  g.fillStyle = arena; g.fillRect(0, 0, SHEET.width, SHEET.height);
  paintCrowd(g, rnd, 0, 104);
  paintCrowd(g, rnd, 652, SHEET.height);
  // Ice slab with a lit centre and cooler edges.
  const ice = g.createRadialGradient(680, 388, 120, 680, 388, 880);
  ice.addColorStop(0, '#f4fbff'); ice.addColorStop(0.55, '#e3f1f9'); ice.addColorStop(1, '#c9e2f0');
  g.fillStyle = ice;
  g.fillRect(SHEET.iceLeft, SHEET.iceTop, SHEET.iceRight - SHEET.iceLeft, SHEET.iceBottom - SHEET.iceTop);
  paintHouse(g, SHEET.houseX, SHEET.houseY, SHEET.houseR);
  paintHouse(g, 268, SHEET.centreY, 92, 0.16);       // the far house, faint under the ice
  paintLines(g);
  paintPebble(g, rnd);
  paintScratches(g, rnd);
  paintBoards(g);
  // Overhead light pools: two soft ellipses that make the surface read as real ice.
  for (const [lx, ly] of [[420, 330], [900, 440]]) {
    const pool = g.createRadialGradient(lx, ly, 10, lx, ly, 340);
    pool.addColorStop(0, 'rgba(255,255,255,0.34)'); pool.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = pool; g.fillRect(SHEET.iceLeft, SHEET.iceTop, SHEET.iceRight - SHEET.iceLeft, SHEET.iceBottom - SHEET.iceTop);
  }
  return c;
}

function paintCrowd(g, rnd, y0, y1) {
  const palette = ['#d8e2ec', '#8fb3cc', '#e8c87a', '#c96a5e', '#7fae8e', '#b9c9d8', '#5d7d99'];
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * SHEET.width, y = y0 + rnd() * (y1 - y0);
    g.fillStyle = palette[(rnd() * palette.length) | 0];
    g.globalAlpha = 0.16 + rnd() * 0.5;
    g.beginPath(); g.arc(x, y, 1.6 + rnd() * 2.6, 0, 6.29); g.fill();
  }
  g.globalAlpha = 1;
}

function paintHouse(g, cx, cy, r, alpha = 1) {
  const rings = [
    [r, '#2f7fc4'], [r * 0.66, '#f7fcff'], [r * 0.36, '#d92b2b'], [r * 0.145, '#f7fcff'],
  ];
  g.save(); g.globalAlpha = alpha;
  for (const [rr, colour] of rings) {
    g.fillStyle = colour;
    g.beginPath(); g.arc(cx, cy, rr, 0, 6.29); g.fill();
  }
  // Painted-ring edge shading, as if frozen under a clear top layer.
  g.strokeStyle = 'rgba(20,60,100,0.28)'; g.lineWidth = 2;
  for (const [rr] of rings) { g.beginPath(); g.arc(cx, cy, rr - 1, 0, 6.29); g.stroke(); }
  g.restore();
}

function paintLines(g) {
  g.save();
  g.strokeStyle = 'rgba(38,92,140,0.55)'; g.lineWidth = 3;
  line(g, SHEET.iceLeft + 8, SHEET.centreY, SHEET.iceRight - 8, SHEET.centreY);      // centre line
  g.strokeStyle = 'rgba(217,43,43,0.75)'; g.lineWidth = 5;
  line(g, SHEET.hogFarX, SHEET.iceTop + 6, SHEET.hogFarX, SHEET.iceBottom - 6);      // far hog line
  line(g, SHEET.hogNearX, SHEET.iceTop + 6, SHEET.hogNearX, SHEET.iceBottom - 6);    // near hog line
  g.strokeStyle = 'rgba(38,92,140,0.8)'; g.lineWidth = 4;
  line(g, SHEET.teeX, SHEET.iceTop + 6, SHEET.teeX, SHEET.iceBottom - 6);            // tee line
  line(g, SHEET.backX, SHEET.iceTop + 6, SHEET.backX, SHEET.iceBottom - 6);          // back line
  // The hack: two rubber footholds the thrower pushes from.
  g.fillStyle = '#22303f';
  roundRect(g, SHEET.hackX - 34, SHEET.centreY - 30, 26, 22, 5); g.fill();
  roundRect(g, SHEET.hackX - 34, SHEET.centreY + 8, 26, 22, 5); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.font = '700 15px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('HOG LINE', SHEET.hogFarX, SHEET.iceTop + 24);
  g.restore();
}

function paintPebble(g, rnd) {
  // Thousands of frozen droplets: the texture that makes stones curl.
  for (let i = 0; i < 9000; i++) {
    const x = SHEET.iceLeft + rnd() * (SHEET.iceRight - SHEET.iceLeft);
    const y = SHEET.iceTop + rnd() * (SHEET.iceBottom - SHEET.iceTop);
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,210,0.34)';
    g.beginPath(); g.arc(x, y, 0.7 + rnd() * 1.5, 0, 6.29); g.fill();
  }
}
function paintScratches(g, rnd) {
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < 130; i++) {
    const x = SHEET.iceLeft + rnd() * 1050, y = SHEET.iceTop + 20 + rnd() * 480;
    const len = 24 + rnd() * 130, drift = (rnd() - 0.5) * 22;
    g.strokeStyle = `rgba(255,255,255,${0.10 + rnd() * 0.22})`;
    g.lineWidth = 0.8 + rnd() * 1.4;
    line(g, x, y, x + len, y + drift);
  }
  g.restore();
}
function paintBoards(g) {
  // Dasher boards with the match written on them, top and bottom of the sheet.
  for (const y of [SHEET.iceTop - 26, SHEET.iceBottom]) {
    const grad = g.createLinearGradient(0, y, 0, y + 26);
    grad.addColorStop(0, '#1d3550'); grad.addColorStop(1, '#122238');
    g.fillStyle = grad; g.fillRect(0, y, SHEET.width, 26);
    g.fillStyle = '#d92b2b'; g.fillRect(0, y === SHEET.iceTop - 26 ? y + 23 : y, SHEET.width, 3);
    g.font = '800 16px system-ui, sans-serif'; g.textAlign = 'left';
    const words = ['HAMMERFALL', 'END 8', 'MARA VANE', 'LAST STONE', 'YOU 6 — 7 MARA'];
    let x = 26;
    for (let i = 0; x < SHEET.width - 120; i++) {
      g.fillStyle = i % 2 ? '#f2b705' : '#eaf4fc';
      g.fillText(words[i % words.length], x, y + 18);
      x += g.measureText(words[i % words.length]).width + 54;
    }
  }
}
export function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
