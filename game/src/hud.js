// Scoreboard and controls: one broadcast bar, the call, and the shot buttons.
// Everything a judge must read at thumbnail size lives here: end, score, hammer.
import { SHEET, TEAMS, scoreEnd } from './state.js';
import { roundRect } from './ice.js';

export const SHOT_BUTTONS = [
  { kind: 'draw',    label: 'DRAW',    x: 44,  y: 664, w: 118, h: 42 },
  { kind: 'guard',   label: 'GUARD',   x: 174, y: 664, w: 118, h: 42 },
  { kind: 'takeout', label: 'TAKEOUT', x: 304, y: 664, w: 140, h: 42 },
];

export function drawScoreboard(g, state) {
  g.save();
  // Broadcast bar across the top.
  const bar = g.createLinearGradient(0, 0, 0, 96);
  bar.addColorStop(0, 'rgba(10,22,36,0.96)'); bar.addColorStop(1, 'rgba(16,34,54,0.92)');
  g.fillStyle = bar; g.fillRect(0, 0, SHEET.width, 96);
  g.fillStyle = '#d92b2b'; g.fillRect(0, 94, SHEET.width, 3);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = '900 30px system-ui, sans-serif';
  g.fillText('HAMMERFALL', 28, 34);
  g.fillStyle = '#9fc3dd'; g.font = '700 14px system-ui, sans-serif';
  g.fillText('LAST-STONE CURLING', 29, 64);
  // End, score, hammer — the three facts, huge.
  g.textAlign = 'center';
  g.fillStyle = '#f2b705'; g.font = '900 25px system-ui, sans-serif';
  g.fillText(`END ${state.end} / ${state.endsTotal}`, 470, 30);
  g.fillStyle = '#9fc3dd'; g.font = '800 15px system-ui, sans-serif';
  g.fillText(state.hammer === 'you' ? 'HAMMER: YOU' : 'HAMMER: MARA VANE', 470, 64);
  drawTeamScore(g, 'you', 622, state);
  g.fillStyle = '#ffffff'; g.font = '900 54px system-ui, sans-serif';
  g.fillText(`${state.score.you} — ${state.score.mara}`, 806, 50);
  drawTeamScore(g, 'mara', 1064, state);
  // Stones remaining as handle-coloured dots under each name.
  drawStoneDots(g, 'you', 622, 82, state.left.you);
  drawStoneDots(g, 'mara', 1064, 82, state.left.mara);
  g.restore();
}
function drawTeamScore(g, team, cx, state) {
  const t = TEAMS[team];
  g.fillStyle = t.handle;
  g.beginPath(); g.arc(cx - 62, 42, 11, 0, 6.29); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff'; g.font = '900 26px system-ui, sans-serif'; g.textAlign = 'left';
  g.fillText(t.name, cx - 44, 43);
  if (state.turn === team && (state.phase === 'aim' || state.phase === 'charging' || state.phase === 'aiAim')) {
    g.fillStyle = '#7ee787'; g.font = '800 13px system-ui, sans-serif';
    g.fillText('● TO THROW', cx - 44, 70);
  }
}
function drawStoneDots(g, team, cx, y, left) {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i < left ? TEAMS[team].handle : 'rgba(255,255,255,0.16)';
    g.beginPath(); g.arc(cx - 44 + i * 17, y, 6, 0, 6.29); g.fill();
  }
}

export function drawCall(g, state) {
  // The dilemma, in one line over the ice, readable when the cover shrinks.
  g.save(); g.textAlign = 'center';
  const msg = state.message;
  g.font = '900 34px system-ui, sans-serif';
  const w = Math.min(1180, g.measureText(msg).width + 56);
  g.fillStyle = 'rgba(10,24,40,0.82)';
  roundRect(g, SHEET.width / 2 - w / 2, 104, w, 52, 14); g.fill();
  g.strokeStyle = 'rgba(242,183,5,0.85)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
  g.fillText(msg, SHEET.width / 2, 131);
  if (state.subMessage) {
    g.font = '700 17px system-ui, sans-serif';
    const sw = g.measureText(state.subMessage).width + 36;
    g.fillStyle = 'rgba(10,24,40,0.66)';
    roundRect(g, SHEET.width / 2 - sw / 2, 160, sw, 30, 10); g.fill();
    g.fillStyle = '#cfe6f5';
    g.fillText(state.subMessage, SHEET.width / 2, 176);
  }
  g.restore();
}

export function drawControls(g, state) {
  g.save(); g.textBaseline = 'middle';
  for (const b of SHOT_BUTTONS) {
    const active = state.shotKind === b.kind;
    g.fillStyle = active ? '#d92b2b' : 'rgba(16,34,54,0.92)';
    roundRect(g, b.x, b.y, b.w, b.h, 12); g.fill();
    g.strokeStyle = active ? '#ffb3a7' : 'rgba(159,195,221,0.6)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffffff'; g.font = '900 19px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  // One-line controls, right side.
  g.textAlign = 'right'; g.font = '700 16px system-ui, sans-serif';
  g.fillStyle = 'rgba(10,24,40,0.78)';
  const help = state.phase === 'sliding'
    ? 'HOLD SPACE — SWEEP!  Sweeping runs the stone farther and straighter'
    : 'Mouse aim · hold + release to throw · Q/E curl · SPACE sweep · R new match';
  const w = g.measureText(help).width + 34;
  roundRect(g, SHEET.width - 28 - w, 664, w, 42, 12); g.fill();
  g.fillStyle = state.sweeping ? '#7ee787' : '#eaf4fc';
  g.fillText(help, SHEET.width - 45, 686);
  g.restore();
}

export function drawPower(g, state) {
  if (state.phase !== 'charging' && state.phase !== 'aim') return;
  const x = 1198, y0 = 210, h = 330;
  g.save();
  g.fillStyle = 'rgba(10,24,40,0.82)';
  roundRect(g, x - 17, y0 - 34, 40, h + 74, 14); g.fill();
  g.fillStyle = '#ffffff'; g.font = '900 13px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('POWER', x + 3, y0 - 16);
  const grad = g.createLinearGradient(0, y0 + h, 0, y0);
  grad.addColorStop(0, '#37b24d'); grad.addColorStop(0.55, '#f2b705'); grad.addColorStop(1, '#d92b2b');
  g.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(g, x - 6, y0, 18, h, 8); g.fill();
  const fill = state.power * h;
  if (fill > 4) { g.fillStyle = grad; roundRect(g, x - 6, y0 + h - fill, 18, fill, 8); g.fill(); }
  // Weight markers: where a draw, a guard and a takeout live on the meter.
  g.font = '800 11px system-ui, sans-serif'; g.fillStyle = '#cfe6f5'; g.textAlign = 'right';
  for (const [label, frac] of [['TAKEOUT', 0.78], ['DRAW', 0.42], ['GUARD', 0.30]]) {
    const y = y0 + h - frac * h;
    g.fillRect(x - 14, y - 1, 8, 2);
    g.fillText(label, x - 18, y + 4);
  }
  g.restore();
}

export function drawEndBanner(g, state) {
  if (state.phase !== 'endScore' && state.phase !== 'matchOver') return;
  const r = state.endResult;
  g.save(); g.textAlign = 'center';
  g.fillStyle = 'rgba(8,18,30,0.55)'; g.fillRect(0, 96, SHEET.width, SHEET.height - 96);
  const title = state.phase === 'matchOver'
    ? (state.score.you > state.score.mara ? 'YOU WIN THE MATCH' : state.score.you < state.score.mara ? 'MARA VANE WINS' : 'MATCH TIED')
    : r && r.team ? `${TEAMS[r.team].name} SCORES ${r.points}` : 'BLANK END — NO SCORE';
  g.font = '900 62px system-ui, sans-serif';
  const w = g.measureText(title).width + 90;
  g.fillStyle = 'rgba(10,24,40,0.94)';
  roundRect(g, SHEET.width / 2 - w / 2, 268, w, 168, 22); g.fill();
  g.strokeStyle = '#f2b705'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#ffffff'; g.fillText(title, SHEET.width / 2, 338);
  g.font = '800 26px system-ui, sans-serif'; g.fillStyle = '#cfe6f5';
  g.fillText(`YOU ${state.score.you} — ${state.score.mara} MARA VANE`, SHEET.width / 2, 384);
  g.font = '700 18px system-ui, sans-serif'; g.fillStyle = '#7ee787';
  g.fillText(state.phase === 'matchOver' ? 'Press R for a full 8-end rematch' : 'Next end starting…', SHEET.width / 2, 418);
  g.restore();
}

export function countingLabel(state) {
  const r = scoreEnd(state.stones);
  if (!r.team) return 'HOUSE EMPTY';
  return `${TEAMS[r.team].name} COUNTING ${r.points}`;
}
