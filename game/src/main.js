// Hammerfall: the last-stone curling decider, then a full 8-end rematch.
// Aim with the mouse, hold and release to throw, Q/E set the curl, and hold
// SPACE while your stone runs to sweep it farther and straighter.
import { SHEET, TEAMS, newMatchState, scoreEnd, shotStone, otherTeam, makeStone } from './state.js';
import { throwStone, stepPhysics, predictPath, speedForDistance } from './physics.js';
import { planMaraShot, describeShot } from './ai.js';
import { paintSheet, roundRect } from './ice.js';
import { drawBrushTrail, drawStone, drawSweepers, drawThrower } from './stones.js';
import { drawScoreboard, drawCall, drawControls, drawPower, drawEndBanner, countingLabel, SHOT_BUTTONS } from './hud.js';
import { ensureAudio, setSlideLevel, stoneClack, crowdSwell, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sheetImage = paintSheet();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
let state = newMatchState(true);
let mouse = { x: 1018, y: 374, down: false };
let keys = new Set();

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize); resize();

function toSheet(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / SHEET.width, rect.height / SHEET.height);
  const ox = (rect.width - SHEET.width * scale) / 2;
  const oy = (rect.height - SHEET.height * scale) / 2;
  return { x: (event.clientX - rect.left - ox) / scale, y: (event.clientY - rect.top - oy) / scale };
}

function applyShotPreset(kind) {
  state.shotKind = kind;
  const shot = shotStone(state.stones);
  if (kind === 'takeout' && shot && shot.team === 'mara') { state.aimX = shot.x; state.aimY = shot.y; }
  else if (kind === 'guard') { state.aimX = SHEET.hogFarX + 30; state.aimY = SHEET.centreY; }
  else { state.aimX = SHEET.houseX - 8; state.aimY = SHEET.houseY + 44; }
  mouse.x = state.aimX; mouse.y = state.aimY;
}

canvas.addEventListener('pointermove', (event) => {
  const p = toSheet(event); mouse.x = p.x; mouse.y = p.y;
  if (state.phase === 'aim' && state.turn === 'you') { state.aimX = p.x; state.aimY = p.y; }
});
canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  const p = toSheet(event); mouse.down = true;
  for (const b of SHOT_BUTTONS) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { applyShotPreset(b.kind); return; }
  }
  if (state.phase === 'aim' && state.turn === 'you') {
    state.phase = 'charging'; state.power = 0.08; state.chargeDir = 1;
    state.aimX = p.x; state.aimY = p.y;
  }
});
addEventListener('pointerup', () => {
  mouse.down = false;
  if (state.phase === 'charging') releaseThrow();
});
addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.code === 'Space') { event.preventDefault(); ensureAudio(); }
  if (event.code === 'KeyQ') state.curl = -1;
  if (event.code === 'KeyE') state.curl = 1;
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'KeyR') startRematch();
  if (event.code === 'Digit1') applyShotPreset('draw');
  if (event.code === 'Digit2') applyShotPreset('guard');
  if (event.code === 'Digit3') applyShotPreset('takeout');
});
addEventListener('keyup', (event) => keys.delete(event.code));

function releaseThrow() {
  const speed = 235 + state.power * 430;      // 235 guard weight .. 665 full takeout
  const before = scoreEnd(state.stones);
  const stone = throwStone(state, 'you', state.aimX, state.aimY, speed, state.curl);
  state.left.you--;
  state.phase = 'sliding';
  state.beforeShot = before;
  state.thrownKind = state.shotKind;
  state.message = state.shotKind === 'takeout' ? 'TAKEOUT AWAY — SWEEP IT HOME!' :
                  state.shotKind === 'guard' ? 'GUARD SLIDING — SWEEP TO PLACE IT' : 'DRAW AWAY — SWEEP IT TO THE BUTTON';
  state.subMessage = 'Hold SPACE to sweep: farther and straighter';
  statusEl.textContent = `You threw a ${state.shotKind} at power ${Math.round(state.power * 100)} percent`;
  return stone;
}

function maraThrows() {
  const plan = planMaraShot(state);
  state.beforeShot = scoreEnd(state.stones);
  state.thrownKind = plan.kind;
  throwStone(state, 'mara', plan.aimX, plan.aimY, plan.speed, plan.curl);
  state.left.mara--;
  state.phase = 'sliding';
  state.message = plan.call;
  state.subMessage = countingLabel(state) + ' · watch her line';
}

function settleShot() {
  const after = scoreEnd(state.stones);
  state.lastShot = describeShot(state.turn, state.thrownKind || 'draw', state.beforeShot || after, after);
  state.active = null; state.sweeping = false; state.sweepHeat = 0;
  setSlideLevel(0, false);
  if (after.team === 'you') crowdSwell(after.points >= 2);
  const next = otherTeam(state.turn);
  if (state.left[next] > 0) {
    state.turn = next;
    beginTurn();
  } else if (state.left[state.turn] > 0) {
    beginTurn();                       // hammer team throws last, twice in a row if needed
  } else {
    finishEnd(after);
  }
}

function beginTurn() {
  if (state.turn === 'mara') {
    state.phase = 'aiAim'; state.timer = 1.15;
    state.message = 'MARA VANE TO THROW';
    state.subMessage = countingLabel(state);
  } else {
    state.phase = 'aim'; state.power = 0;
    const last = state.left.you === 1 && state.left.mara === 0;
    state.message = last ? 'LAST STONE — TAKE OUT THE YELLOW SHOT STONE' : 'YOUR STONE';
    state.subMessage = countingLabel(state) + ' · aim, hold, release';
    applyShotPreset(state.shotKind);
  }
}

function finishEnd(result) {
  state.endResult = result;
  if (result.team) {
    state.score[result.team] += result.points;
    state.hammer = otherTeam(result.team);   // the team that did not score gets hammer
  }
  const matchDone = state.end >= state.endsTotal;
  state.phase = matchDone ? 'matchOver' : 'endScore';
  state.timer = matchDone ? 9999 : 3.4;
  state.message = result.team ? `${TEAMS[result.team].name} SCORES ${result.points}` : 'BLANK END';
  state.subMessage = `YOU ${state.score.you} — ${state.score.mara} MARA VANE`;
  crowdSwell(matchDone || result.points >= 2);
  statusEl.textContent = state.message + '. ' + state.subMessage;
}

function nextEnd() {
  state.end++;
  state.stones = [];
  state.left = { you: 8, mara: 8 };
  state.turn = otherTeam(state.hammer);      // hammer team throws last
  state.scenario = false;
  state.message = `END ${state.end} — ${state.hammer === 'you' ? 'YOU HOLD THE HAMMER' : 'MARA HOLDS THE HAMMER'}`;
  beginTurn();
}
function startRematch() {
  state = newMatchState(false);
  state.turn = otherTeam(state.hammer);
  state.message = 'END 1 — YOU HOLD THE HAMMER';
  beginTurn();
}

function update(dt) {
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 26);
  if (state.phase === 'charging') {
    state.power += state.chargeDir * dt * 0.85;
    if (state.power >= 1) { state.power = 1; state.chargeDir = -1; }
    if (state.power <= 0.05) { state.power = 0.05; state.chargeDir = 1; }
  }
  if (state.phase === 'aiAim') {
    state.timer -= dt;
    if (state.timer <= 0) maraThrows();
  }
  if (state.phase === 'sliding') {
    state.sweeping = keys.has('Space') && state.turn === 'you';
    const moving = stepPhysics(state, dt, (strength) => stoneClack(strength));
    const speed = state.active ? Math.hypot(state.active.vx, state.active.vy) : 0;
    setSlideLevel(speed, state.sweeping);
    if (!moving) settleShot();
  }
  if (state.phase === 'endScore') {
    state.timer -= dt;
    if (state.timer <= 0) nextEnd();
  }
}

function drawAim(g) {
  if (state.phase !== 'aim' && state.phase !== 'charging') return;
  const speed = state.phase === 'charging' ? 235 + state.power * 430
    : speedForDistance(Math.hypot(state.aimX - SHEET.hackX, state.aimY - SHEET.centreY), 60);
  const pts = predictPath(state.aimX, state.aimY, speed, state.curl);
  g.save();
  g.fillStyle = 'rgba(217,43,43,0.9)';
  pts.forEach((p, i) => {
    if (i % 2) return;
    g.beginPath(); g.arc(p.x, p.y, 4.2, 0, 6.29); g.fill();
  });
  const end = pts[pts.length - 1];
  g.strokeStyle = '#d92b2b'; g.lineWidth = 3.5;
  g.beginPath(); g.arc(end.x, end.y, SHEET.stoneR + 3, 0, 6.29); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
  g.beginPath(); g.arc(state.aimX, state.aimY, 13, 0, 6.29); g.stroke();
  g.beginPath();
  g.moveTo(state.aimX - 20, state.aimY); g.lineTo(state.aimX + 20, state.aimY);
  g.moveTo(state.aimX, state.aimY - 20); g.lineTo(state.aimX, state.aimY + 20);
  g.stroke();
  // Curl indicator beside the hack.
  g.fillStyle = 'rgba(10,24,40,0.85)';
  roundRect(g, 92, 486, 196, 38, 11); g.fill();
  g.fillStyle = '#ffffff'; g.font = '800 16px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText(state.curl > 0 ? 'CURL: RIGHT  (Q/E)' : 'CURL: LEFT  (Q/E)', 190, 510);
  g.restore();
}

function draw() {
  const scale = Math.min(canvas.width / SHEET.width, canvas.height / SHEET.height);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#0b1622'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(scale, 0, 0, scale,
    (canvas.width - SHEET.width * scale) / 2 + (Math.random() - 0.5) * state.shake,
    (canvas.height - SHEET.height * scale) / 2 + (Math.random() - 0.5) * state.shake);
  g.drawImage(sheetImage, 0, 0);
  if (state.active) drawBrushTrail(g, state.active);
  drawAim(g);
  const shot = shotStone(state.stones);
  const sorted = [...state.stones].sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(g, s, s === shot);
  drawSweepers(g, state);
  drawThrower(g, state);
  drawScoreboard(g, state);
  drawCall(g, state);
  drawControls(g, state);
  drawPower(g, state);
  drawEndBanner(g, state);
}

// Screenshot states: real game states, posed mid-action for the cover sheet.
function poseShot(mode) {
  state = newMatchState(true);
  if (mode === 'cover' || mode === 'sweep') {
    // Your hammer stone is running, brooms down, closing on Mara's shot stone.
    state.phase = 'sliding'; state.turn = 'you'; state.left = { you: 0, mara: 0 };
    const stone = makeStone('you', mode === 'cover' ? 706 : 540, mode === 'cover' ? 404 : 368, true);
    stone.vx = mode === 'cover' ? 352 : 300; stone.vy = mode === 'cover' ? -30 : 16;
    stone.angle = 0.7; stone.moving = true;
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      stone.trail.push({
        x: SHEET.hackX + 26 + (stone.x - SHEET.hackX - 26) * t,
        y: SHEET.centreY + (stone.y - SHEET.centreY) * t + Math.sin(t * 3.4) * 13 * (1 - t),
        heat: 0.9,
      });
    }
    state.stones.push(stone);
    state.active = stone; state.sweeping = true; state.sweepHeat = 0.95; state.time = 3.2;
    state.message = mode === 'cover' ? 'LAST STONE — TAKE OUT MARA\'S SHOT STONE!' : 'SWEEP! RUN IT FARTHER AND STRAIGHTER';
    state.subMessage = mode === 'cover' ? 'End 8 · down 6–7 · your hammer · score 2 to win' : 'Brooms polish the ice ahead of the stone';
  } else if (mode === 'aim') {
    state.phase = 'aim'; state.power = 0.72;
    state.aimX = 1018; state.aimY = 374; mouse.x = 1018; mouse.y = 374;
    state.message = 'YOUR HAMMER — MARA\'S YELLOW IS SHOT STONE';
    state.subMessage = 'Aim the takeout · hold to charge · release to throw';
  } else if (mode === 'score') {
    // After the takeout: yellow gone, your two reds count.
    state.stones = state.stones.filter(s => !(s.team === 'mara' && s.x > 1000 && s.y < 390));
    state.stones.push(makeStone('you', 992, 396));
    state.score = { you: 8, mara: 7 }; state.left = { you: 0, mara: 0 };
    state.endResult = { team: 'you', points: 2 };
    state.phase = 'matchOver';
    state.message = 'YOU SCORE 2 — MATCH WON 8–7';
    state.subMessage = 'The hammer takeout removed the shot stone';
  }
  state.paused = true;
}
if (shotMode) poseShot(shotMode);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!state.paused) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__hammerfall = { get state() { return state; }, applyShotPreset, releaseThrow, startRematch };
