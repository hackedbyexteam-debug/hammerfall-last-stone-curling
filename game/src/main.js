// HAMMERFALL match controller: ends, hammer, turns, sweeping input,
// commentary, the ladder, and deterministic screenshot staging.
// Beat Mara “The Hammer” Vane over 8 ends: last stone wins.

import { SHEET, TEAMS, RIVALS, SHOT_CALLS, PHYSICS, COMMENTARY } from './config.js';
import {
  makeStone, stepStones, settleStones, anyMoving, countingScore,
  simulateShot, distanceToButton, inHouse, inFreeGuardZone, stoneSpeed,
} from './physics.js';
import { chooseAiShot, houseRead } from './ai.js';
import { makeView, drawScene, screenToWorld } from './render.js';
import * as sound from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('rink');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const state = {
  phase: 'aim',           // aim | sliding | ai-think | end-over | match-over
  rival: RIVALS[2],
  rivalIndex: 2,
  end: 1, totalEnds: 8,
  score: { you: 0, rival: 0 },
  endScores: [],          // {you, rival} per finished end
  hammer: 'you',
  stones: [],
  thrown: { you: 0, rival: 0 },
  turn: 'you',
  aimY: -0.55, speed: 4.75, curl: 0.8, call: SHOT_CALLS[1],
  preview: null,
  activeStoneId: null,
  sweepEffort: 0, sweepHeld: false, sweepMash: 0, aiSweep: 0,
  brushTrail: [], spray: [],
  paused: false, speedMul: 1,
  stats: { draws: 0, drawsMade: 0, hits: 0, hitsMade: 0 },
  snapshotBeforeShot: null,
  lastCallout: '',
};
let view = makeView(canvas);
let aiTimer = null;
let unlocked = Number(localStorage.getItem('hammerfall-unlocked') || 0);
let beaten = JSON.parse(localStorage.getItem('hammerfall-beaten') || '[]');

/* ---------------- match flow ---------------- */

function startMatch(rivalIndex, totalEnds) {
  state.rivalIndex = rivalIndex;
  state.rival = RIVALS[rivalIndex];
  state.totalEnds = totalEnds;
  state.end = 1;
  state.score = { you: 0, rival: 0 };
  state.endScores = [];
  state.hammer = 'rival'; // the champion starts with last stone: earn it back
  state.stats = { draws: 0, drawsMade: 0, hits: 0, hitsMade: 0 };
  $('rival-name').textContent = state.rival.short;
  $('pips-rival-name').textContent = state.rival.short;
  $('mission-line').textContent =
    `Last stone. ${totalEnds} ends. Beat ${state.rival.name}.`;
  log(`<b>${state.rival.name}</b> — ${state.rival.title}. ${state.rival.blurb}`, '');
  log(state.rival.taunt, 'bad');
  startEnd();
  hideOverlay();
  buildLadder();
}

function startEnd() {
  state.stones = [];
  state.thrown = { you: 0, rival: 0 };
  state.brushTrail = [];
  state.spray = [];
  // The team without the hammer throws first.
  state.turn = state.hammer === 'you' ? 'rival' : 'you';
  setPhase(state.turn === 'you' ? 'aim' : 'ai-think');
  announce(`END ${state.end}`,
    state.hammer === 'you' ? 'You hold the hammer — last stone is yours'
      : `${state.rival.short} holds the hammer — steal if you can`);
  refreshUi();
  if (state.turn === 'rival') scheduleAi();
}

function stonesThrownTotal() {
  return state.thrown.you + state.thrown.rival;
}

function setPhase(phase) {
  state.phase = phase;
  refreshUi();
}

function deliver(team, aimY, speed, curl, callId) {
  state.snapshotBeforeShot = state.stones.map((s) => ({ ...s, trail: [] }));
  const stone = makeStone(team, SHEET.hackX, 0);
  const dx = SHEET.teeX - SHEET.hackX;
  const len = Math.hypot(dx, aimY);
  stone.vx = (dx / len) * speed;
  stone.vy = (aimY / len) * speed;
  stone.spin = curl;
  stone.moving = true;
  stone.thrown = true;
  stone.callId = callId || 'draw';
  state.stones.push(stone);
  state.thrown[team]++;
  state.activeStoneId = stone.id;
  state.sweepEffort = 0;
  state.sweepMash = 0;
  setPhase('sliding');
  sound.startRumble();
  return stone;
}

function scheduleAi() {
  clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    if (state.phase !== 'ai-think' || state.paused) { scheduleAi(); return; }
    const shot = chooseAiShot(state, state.rival);
    state.aiSweep = shot.sweep;
    log(`<b>${state.rival.short}</b> ${shot.callName}.`, 'bad');
    deliver('rival', shot.aimY, shot.speed, shot.curl, shot.kind);
  }, 1150 / state.speedMul);
}

// After every stone rests: apply removals and the free-guard rule, call
// the result, then hand the turn over or score the end.
function finishShot() {
  const delivered = state.stones.find((s) => s.id === state.activeStoneId);
  sound.stopRumble();
  const removed = settleStones(state.stones, state.activeStoneId);
  applyFreeGuardRule(delivered);
  const finalRemoved = settleStones(state.stones, null);
  narrateShot(delivered, [...removed, ...finalRemoved]);
  state.activeStoneId = null;
  state.sweepEffort = 0;

  if (stonesThrownTotal() >= 16) { scoreEnd(); return; }
  state.turn = state.turn === 'you' ? 'rival' : 'you';
  if (state.turn === 'you') {
    setPhase('aim');
    updatePreview();
  } else {
    setPhase('ai-think');
    scheduleAi();
  }
  refreshUi();
}

// First four stones of an end: an opponent guard in the free-guard zone
// cannot be removed. If it was, restore it and remove the shooter.
function applyFreeGuardRule(delivered) {
  if (!delivered || stonesThrownTotal() > 4 || !state.snapshotBeforeShot) return;
  const before = new Map(state.snapshotBeforeShot.map((s) => [s.id, s]));
  for (const s of state.stones) {
    const was = before.get(s.id);
    if (!was || s.team === delivered.team) continue;
    const removedFromPlay = s.out || s.x - SHEET.stoneR > SHEET.backX || Math.abs(s.y) > SHEET.width / 2 - 0.05;
    if (inFreeGuardZone(was) && removedFromPlay) {
      Object.assign(s, { ...was, trail: s.trail });
      delivered.out = true;
      log('Free-guard rule: the guard is restored, the shooter comes off.', '');
      announce('FREE GUARD', 'Guards are protected for the first four stones');
    }
  }
}

function narrateShot(delivered, removed) {
  if (!delivered) return;
  const mine = delivered.team === 'you';
  const who = mine ? 'You' : state.rival.short;
  const count = countingScore(state.stones);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].replace('{team}', who);
  if (delivered.out) {
    const reason = removed.find((r) => r.stone.id === delivered.id)?.reason;
    log(reason === 'hog'
      ? `<b>${who}</b> hogged it — never crossed the far hog line.`
      : `<b>${who}</b>: ${pick(COMMENTARY.miss)}`, mine ? 'bad' : 'good');
    if (mine && delivered.callId === 'draw') state.stats.draws++;
    return;
  }
  if (delivered.callId === 'hit') {
    const cleared = removed.some((r) => r.stone.team !== delivered.team);
    if (mine) { state.stats.hits++; if (cleared) state.stats.hitsMade++; }
    log(`<b>${who}</b>: ${cleared ? pick(COMMENTARY.hitGood) : 'the hit slides by — no damage done.'}`,
      cleared === mine ? 'good' : 'bad');
    if (cleared) { sound.crowdSwell(false); announce('TAKE-OUT!', mine ? 'Her stone is gone' : 'Your stone is gone'); }
    return;
  }
  if (delivered.callId === 'guard' && inFreeGuardZone(delivered)) {
    log(`<b>${who}</b>: ${pick(COMMENTARY.guardGood)}`, mine ? 'good' : 'bad');
    return;
  }
  if (mine && delivered.callId === 'draw') {
    state.stats.draws++;
    if (inHouse(delivered)) state.stats.drawsMade++;
  }
  if (count.shot && count.shot.id === delivered.id && distanceToButton(delivered) < 0.6) {
    log(`<b>${who}</b>: ${pick(COMMENTARY.drawGood)}`, mine ? 'good' : 'bad');
    sound.crowdSwell(false);
    announce(mine ? 'ON THE BUTTON!' : 'SHE IS ON THE BUTTON',
      mine ? 'Shot stone, buried deep' : 'You will have to move that one');
  } else {
    log(`<b>${who}</b> ${delivered.callId === 'freeze'
      ? (mine ? 'freeze against it' : 'freezes against it')
      : (mine ? 'draw in' : 'draws in')}. ${houseRead(state.stones)}`,
      mine ? 'good' : '');
  }
}

function scoreEnd() {
  const count = countingScore(state.stones);
  const result = { you: 0, rival: 0 };
  if (count.team) result[count.team] = count.points;
  state.score.you += result.you;
  state.score.rival += result.rival;
  state.endScores.push(result);
  const blank = !count.team;
  const steal = count.team && count.team !== state.hammer;
  // Scoring team gives up the hammer; a blank end keeps it.
  if (!blank) state.hammer = count.team === 'you' ? 'rival' : 'you';
  setPhase('end-over');
  sound.crowdSwell(true);
  const headline = blank ? 'BLANK END'
    : `${count.team === 'you' ? 'YOU SCORE' : state.rival.short + ' SCORES'} ${count.points}`;
  log(`<b>End ${state.end}:</b> ${blank ? COMMENTARY.blank : steal ? COMMENTARY.steal : `${count.points} point${count.points > 1 ? 's' : ''} on the board.`}`,
    count.team === 'you' ? 'good' : count.team ? 'bad' : '');
  refreshUi();

  const matchDone = state.end >= state.totalEnds && state.score.you !== state.score.rival;
  if (matchDone) { setTimeout(finishMatch, 1400); return; }
  showOverlay(`
    <div class="card-kicker">END ${state.end} OF ${state.totalEnds}${steal ? ' · STEAL' : ''}</div>
    <h2>${headline}</h2>
    <div class="big-score"><span class="a">${state.score.you}</span> — <span class="b">${state.score.rival}</span></div>
    <p>${blank ? 'No score. The hammer stays put.'
      : state.hammer === 'you' ? 'You take the hammer into the next end.'
      : `${state.rival.short} takes the hammer into the next end.`}
      ${state.end >= state.totalEnds ? ' Tied match — extra end, winner takes all.' : ''}</p>
    ${endTableHtml()}
    <button class="primary-btn" id="ov-next" style="width:100%">NEXT END</button>`);
  $('ov-next').addEventListener('click', () => {
    state.end++;
    if (state.end > state.totalEnds) state.totalEnds = state.end; // extra end
    hideOverlay();
    startEnd();
  });
}

function finishMatch() {
  setPhase('match-over');
  const won = state.score.you > state.score.rival;
  if (won && !beaten.includes(state.rival.id)) {
    beaten.push(state.rival.id);
    unlocked = Math.max(unlocked, Math.min(RIVALS.length - 1, state.rivalIndex + 1));
    localStorage.setItem('hammerfall-beaten', JSON.stringify(beaten));
    localStorage.setItem('hammerfall-unlocked', String(unlocked));
  }
  sound.crowdSwell(true);
  const champion = won && state.rivalIndex === RIVALS.length - 1;
  showOverlay(`
    <div class="card-kicker">${champion ? 'HAMMERFALL CHAMPION' : won ? 'MATCH WON' : 'MATCH LOST'}</div>
    <h2>${champion ? 'The hammer is yours.' : won ? `${state.rival.short} is beaten.` : `${state.rival.short} keeps Sheet C.`}</h2>
    <div class="big-score"><span class="a">${state.score.you}</span> — <span class="b">${state.score.rival}</span></div>
    <p>${champion
      ? 'Mara Vane shakes your hand at the hack. Ten years unbeaten — until the last stone of the last end.'
      : won ? 'The ladder opens upward. The next skip watched every stone.'
      : 'She planned three stones ahead and the hammer did the rest. Run it back.'}</p>
    ${endTableHtml()}
    <div style="display:flex;gap:10px">
      <button class="primary-btn" id="ov-rematch" style="flex:1">REMATCH</button>
      ${won && state.rivalIndex < RIVALS.length - 1
        ? '<button class="primary-btn" id="ov-next-rival" style="flex:1">NEXT SKIP</button>' : ''}
    </div>`);
  $('ov-rematch').addEventListener('click', () => startMatch(state.rivalIndex, $('quick-match').checked ? 4 : 8));
  const nextBtn = $('ov-next-rival');
  if (nextBtn) nextBtn.addEventListener('click', () =>
    startMatch(state.rivalIndex + 1, $('quick-match').checked ? 4 : 8));
  buildLadder();
  refreshUi();
}

function endTableHtml() {
  const heads = state.endScores.map((_, i) => `<th>${i + 1}</th>`).join('');
  const row = (team) => state.endScores.map((e) => `<td>${e[team] || '·'}</td>`).join('');
  return `<table class="end-table"><tr><th></th>${heads}<th>TOTAL</th></tr>
    <tr><th>YOU</th>${row('you')}<td class="total">${state.score.you}</td></tr>
    <tr><th>${state.rival.short}</th>${row('rival')}<td class="total">${state.score.rival}</td></tr></table>`;
}

/* ---------------- UI ---------------- */

function log(html, cls) {
  const list = $('log');
  const item = document.createElement('li');
  if (cls) item.className = cls;
  item.innerHTML = html;
  list.prepend(item);
  while (list.children.length > 7) list.lastChild.remove();
  $('status').textContent = item.textContent;
}

let calloutTimer = null;
function announce(title, sub) {
  if (shotMode) return;
  const el = $('callout');
  el.innerHTML = `${title}<small>${sub || ''}</small>`;
  el.hidden = false;
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => { el.hidden = true; }, 2100);
}

function showOverlay(html) {
  const el = $('overlay');
  el.innerHTML = `<div class="overlay-card">${html}</div>`;
  el.hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; }

function weightLabel(speed) {
  if (speed < 4.5) return 'GUARD';
  if (speed < 5.2) return 'DRAW';
  if (speed < 6.0) return 'HIT & ROLL';
  if (speed < 7.3) return 'TAKE-OUT';
  return 'PEEL';
}

function refreshUi() {
  $('score-you').textContent = state.score.you;
  $('score-rival').textContent = state.score.rival;
  $('end-value').innerHTML = `${state.end}<span class="end-of">/${state.totalEnds}</span>`;
  $('hammer-you').classList.toggle('on', state.hammer === 'you');
  $('hammer-rival').classList.toggle('on', state.hammer === 'rival');
  const stoneNo = Math.min(16, stonesThrownTotal() + (state.phase === 'sliding' ? 0 : 1));
  $('phase-kicker').textContent =
    `END ${state.end} · STONE ${stoneNo} OF 16 · ${state.hammer === 'you' ? 'YOUR HAMMER' : state.rival.short + ' HAMMER'}`;
  const phaseText = {
    aim: ['Call your shot', 'Aim at the house, set the weight, then deliver. Sweep hard to carry the stone farther and hold its line.'],
    sliding: [state.turn === 'you' ? 'SWEEP! SWEEP!' : `${state.rival.short} is sweeping`,
      state.turn === 'you'
        ? 'Hold the mouse and scrub, mash S, or hold the SWEEP button. Brushing cuts friction and straightens the curl.'
        : 'Her sweepers are on it — watch the line hold.'],
    'ai-think': [`${state.rival.short} is reading the house`, houseRead(state.stones)],
    'end-over': ['End complete', houseRead(state.stones)],
    'match-over': ['Match complete', 'The final stone has spoken.'],
  }[state.phase];
  $('phase-title').textContent = phaseText[0];
  $('phase-text').textContent = phaseText[1];
  $('end-state').textContent =
    state.phase === 'aim' ? 'Your stone'
    : state.phase === 'sliding' ? (state.turn === 'you' ? 'Sweep it home' : 'Her stone sliding')
    : state.phase === 'ai-think' ? `${state.rival.short} to throw`
    : 'End scored';
  $('ticker-text').textContent = houseRead(state.stones);
  $('btn-deliver').disabled = state.phase !== 'aim';
  $('btn-sweep').disabled = !(state.phase === 'sliding' && state.turn === 'you');
  buildPips();
  refreshMeters();
  refreshStats();
}

function buildPips() {
  for (const team of ['you', 'rival']) {
    const wrap = $(team === 'you' ? 'pips-you' : 'pips-rival');
    wrap.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const pip = document.createElement('div');
      pip.className = `pip ${team}` +
        (i < state.thrown[team] ? ' thrown' : '') +
        (state.turn === team && i === state.thrown[team] && state.phase !== 'end-over' ? ' next' : '');
      wrap.appendChild(pip);
    }
  }
}

function refreshMeters() {
  const pct = (state.speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed) * 100;
  $('weight-fill').style.width = `${pct}%`;
  $('weight-readout').textContent = `${weightLabel(state.speed)} · ${state.speed.toFixed(1)}`;
  $('curl-dot').style.left = `${50 + state.curl * 44}%`;
  $('curl-readout').textContent =
    Math.abs(state.curl) < 0.12 ? 'STRAIGHT' : state.curl > 0 ? 'IN-TURN →' : '← OUT-TURN';
  $('sweep-fill').style.width = `${state.sweepEffort * 100}%`;
  $('sweep-readout').textContent =
    state.phase === 'sliding' && state.turn === 'you'
      ? (state.sweepEffort > 0.55 ? 'HARD! HARD!' : state.sweepEffort > 0.12 ? 'SWEEPING' : 'SWEEP IT!')
      : 'READY';
  $('btn-sweep').classList.toggle('sweeping', state.sweepEffort > 0.12);
}

function refreshStats() {
  const count = countingScore(state.stones);
  $('stat-counting').textContent = count.team
    ? `${count.team === 'you' ? 'YOU' : state.rival.short} × ${count.points}` : '—';
  $('stat-shot').textContent = count.shot
    ? `${count.shot.team === 'you' ? 'Amber' : 'Crimson'} · ${distanceToButton(count.shot).toFixed(2)} m` : '—';
  $('stat-draws').textContent = state.stats.draws
    ? `${Math.round(state.stats.drawsMade / state.stats.draws * 100)}%` : '0%';
  $('stat-hits').textContent = `${state.stats.hitsMade}/${state.stats.hits}`;
}

function buildShotGrid() {
  const grid = $('shot-grid');
  grid.innerHTML = '';
  for (const call of SHOT_CALLS) {
    const btn = document.createElement('button');
    btn.className = 'shot-btn' + (state.call.id === call.id ? ' active' : '');
    btn.innerHTML = `<span class="shot-key">${call.key}</span>
      <span class="shot-name">${call.name}</span>
      <span class="shot-desc">${call.desc}</span>`;
    btn.addEventListener('click', () => selectCall(call));
    grid.appendChild(btn);
  }
}

function selectCall(call) {
  state.call = call;
  state.speed = call.speed;
  state.curl = call.curl * (state.curl < 0 ? -1 : 1);
  buildShotGrid();
  updatePreview();
  refreshMeters();
  sound.blip(520);
}

function buildLadder() {
  const list = $('ladder-list');
  list.innerHTML = '';
  RIVALS.forEach((rival, i) => {
    const btn = document.createElement('button');
    btn.className = 'rival-card' + (i === state.rivalIndex ? ' current' : '');
    btn.disabled = i > unlocked && !shotMode;
    btn.innerHTML = `
      <span class="rival-face" style="background:${rival.colour}">${rival.initials}</span>
      <span class="rival-meta">
        <span class="r-name">${rival.name}</span>
        <span class="r-sub" style="display:block">${rival.title} — ${rival.blurb}</span>
      </span>
      <span class="rival-badge ${beaten.includes(rival.id) ? 'won' : ''}">
        ${beaten.includes(rival.id) ? 'BEATEN' : i > unlocked && !shotMode ? 'LOCKED' : 'PLAY'}</span>`;
    btn.addEventListener('click', () =>
      startMatch(i, $('quick-match').checked ? 4 : 8));
    list.appendChild(btn);
  });
}

function updatePreview() {
  if (state.phase !== 'aim') { state.preview = null; return; }
  state.preview = simulateShot(state.stones, 'you', state.aimY, state.speed, state.curl, 0);
}

/* ---------------- input ---------------- */

let lastMouse = null;
canvas.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = event.clientX - rect.left, py = event.clientY - rect.top;
  if (state.phase === 'aim') {
    const world = screenToWorld(view, px, py);
    // Aim line from the hack through the cursor, read at the house.
    const t = (SHEET.teeX - SHEET.hackX) / Math.max(4, world.x - SHEET.hackX);
    state.aimY = Math.max(-3.4, Math.min(3.4, world.y * Math.min(1.6, t)));
    updatePreview();
  }
  if (state.phase === 'sliding' && state.turn === 'you' && lastMouse) {
    const scrub = Math.hypot(px - lastMouse.x, py - lastMouse.y);
    if (event.buttons > 0) state.sweepMash = Math.min(1, state.sweepMash + scrub / 260);
  }
  lastMouse = { x: px, y: py };
});
canvas.addEventListener('mousedown', () => {
  if (state.phase === 'sliding' && state.turn === 'you') state.sweepHeld = true;
});
window.addEventListener('mouseup', () => { state.sweepHeld = false; });
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  if (state.phase !== 'aim') return;
  state.speed = clampSpeed(state.speed - Math.sign(event.deltaY) * 0.14);
  updatePreview(); refreshMeters();
}, { passive: false });

function clampSpeed(v) {
  return Math.max(PHYSICS.minSpeed, Math.min(PHYSICS.maxSpeed, v));
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'enter') {
    event.preventDefault();
    if (state.phase === 'aim') playerDeliver();
  } else if (key === 's') {
    state.sweepMash = Math.min(1, state.sweepMash + 0.34);
    state.sweepHeld = true;
  } else if (key === 'a' || key === 'arrowleft') {
    state.curl = Math.max(-1, state.curl - 0.12); updatePreview(); refreshMeters();
  } else if (key === 'd' || key === 'arrowright') {
    state.curl = Math.min(1, state.curl + 0.12); updatePreview(); refreshMeters();
  } else if (key === 'arrowup') {
    state.speed = clampSpeed(state.speed + 0.14); updatePreview(); refreshMeters();
  } else if (key === 'arrowdown') {
    state.speed = clampSpeed(state.speed - 0.14); updatePreview(); refreshMeters();
  } else if (['1', '2', '3', '4'].includes(key)) {
    selectCall(SHOT_CALLS[Number(key) - 1]);
  } else if (key === 'p') {
    togglePause();
  } else if (key === 'm') {
    toggleSound();
  }
});
window.addEventListener('keyup', (event) => {
  if (event.key.toLowerCase() === 's') state.sweepHeld = false;
});

function playerDeliver() {
  if (state.phase !== 'aim' || state.paused) return;
  log(`<b>You</b> call the ${state.call.name.toLowerCase()} — ${weightLabel(state.speed).toLowerCase()} weight.`, '');
  deliver('you', state.aimY, state.speed, state.curl, state.call.id);
}

$('btn-deliver').addEventListener('click', playerDeliver);
const sweepBtn = $('btn-sweep');
sweepBtn.addEventListener('mousedown', () => { state.sweepHeld = true; });
sweepBtn.addEventListener('mouseup', () => { state.sweepHeld = false; });
sweepBtn.addEventListener('mouseleave', () => { state.sweepHeld = false; });
$('btn-new').addEventListener('click', () =>
  startMatch(state.rivalIndex, $('quick-match').checked ? 4 : 8));
$('btn-speed').addEventListener('click', () => {
  state.speedMul = state.speedMul === 1 ? 2 : state.speedMul === 2 ? 3 : 1;
  $('btn-speed').textContent = `${state.speedMul}×`;
});
function toggleSound() {
  sound.setMuted(!sound.isMuted());
  $('btn-sound').classList.toggle('off', sound.isMuted());
  $('btn-sound').textContent = sound.isMuted() ? 'MUTED' : 'SOUND';
}
$('btn-sound').addEventListener('click', toggleSound);
function togglePause() {
  state.paused = !state.paused;
  $('btn-pause').textContent = state.paused ? 'RESUME' : 'PAUSE';
  if (state.paused) announce('PAUSED', 'Press P to resume');
}
$('btn-pause').addEventListener('click', togglePause);
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.tab-page').forEach((page) =>
      page.classList.toggle('active', page.id === `page-${tab.dataset.tab}`));
    sound.blip(600);
  });
});
window.addEventListener('resize', () => { view = makeView(canvas); });

/* ---------------- main loop ---------------- */

let lastTime = performance.now();
let swishClock = 0;
function frame(now) {
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.paused && !shotMode) {
    const dt = rawDt * state.speedMul;
    if (state.phase === 'sliding') {
      // Sweep effort: held button/mouse plus mashing, decaying naturally.
      state.sweepMash = Math.max(0, state.sweepMash - rawDt * 1.5);
      const target = state.turn === 'you'
        ? Math.min(1, (state.sweepHeld ? 0.72 : 0) + state.sweepMash)
        : state.aiSweep;
      state.sweepEffort += (target - state.sweepEffort) * Math.min(1, rawDt * 9);
      const active = state.stones.find((s) => s.id === state.activeStoneId);
      const steps = 3;
      for (let i = 0; i < steps; i++) {
        const events = stepStones(state.stones, dt / steps, state.sweepEffort, state.activeStoneId);
        for (const e of events) {
          if (e.type === 'clack') {
            sound.clack(e.strength);
            if (active && (e.a === active || e.b === active)) active.touchedStone = true;
            spawnSpray((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, 7);
          }
        }
      }
      if (active && active.moving) {
        sound.updateRumble(stoneSpeed(active));
        if (state.sweepEffort > 0.12) {
          // Polished brush trail in front of the stone.
          const speed = stoneSpeed(active) || 1;
          state.brushTrail.push({
            x: active.x + (active.vx / speed) * 0.62,
            y: active.y + (active.vy / speed) * 0.62,
            r: 0.34 + state.sweepEffort * 0.3, a: 0.34, rot: Math.atan2(active.vy, active.vx),
          });
          if (state.brushTrail.length > 340) state.brushTrail.splice(0, 40);
          spawnSpray(active.x, active.y, 2);
          swishClock -= rawDt;
          if (swishClock <= 0) { sound.sweepSwish(state.sweepEffort); swishClock = 0.24; }
        }
        refreshMeters();
      }
      if (!anyMoving(state.stones)) finishShot();
    }
    for (const mark of state.brushTrail) mark.a *= (1 - rawDt * 0.12);
    state.brushTrail = state.brushTrail.filter((m) => m.a > 0.03);
    for (const p of state.spray) { p.x += p.vx * rawDt; p.y += p.vy * rawDt; p.a -= rawDt * 1.7; }
    state.spray = state.spray.filter((p) => p.a > 0);
  }
  drawScene(view, state, now / 1000);
  requestAnimationFrame(frame);
}

function spawnSpray(x, y, count) {
  for (let i = 0; i < count; i++) {
    state.spray.push({
      x, y,
      vx: (Math.random() - 0.5) * 1.6, vy: (Math.random() - 0.5) * 1.6,
      r: 1.4 + Math.random() * 2.4, a: 0.75,
    });
  }
}

/* ---------------- screenshot staging ----------------
   ?shot=cover|sweep|score|ladder builds a real mid-match position with
   the game's own stones so screenshots show the duel, not a menu. */

function placeStone(team, x, y, angle) {
  const stone = makeStone(team, x, y);
  stone.thrown = true;
  stone.crossedHog = true;
  stone.angle = angle;
  state.stones.push(stone);
  state.thrown[team]++;
  return stone;
}

function stageShot(name) {
  state.rival = RIVALS[2];
  state.rivalIndex = 2;
  $('rival-name').textContent = 'VANE';
  $('pips-rival-name').textContent = 'VANE';
  if (name === 'cover' || name === 'sweep') {
    // End 8, down 6–7, hammer yours, one stone left to win it.
    state.end = 8; state.totalEnds = 8;
    state.score = { you: 6, rival: 7 };
    state.endScores = [
      { you: 0, rival: 2 }, { you: 2, rival: 0 }, { you: 0, rival: 1 },
      { you: 1, rival: 0 }, { you: 0, rival: 2 }, { you: 2, rival: 0 },
      { you: 1, rival: 2 },
    ];
    state.hammer = 'you';
    placeStone('rival', 22.6, 0.95, 0.7);   // wing guard, take-out line stays open
    placeStone('you', 24.65, 0.52, 2.1);     // your counter, four-foot
    placeStone('rival', 25.12, -0.34, 1.2);  // her shot stone
    placeStone('you', 25.85, 0.95, 4.0);
    placeStone('rival', 26.1, -1.15, 2.8);
    placeStone('you', 23.75, -1.5, 0.3);
    placeStone('rival', 26.75, 0.35, 5.1);
    placeStone('you', 23.3, 1.35, 1.7);
    state.thrown = { you: 7, rival: 8 };
    state.turn = 'you';
    state.aimY = -0.34; state.speed = 6.4; state.curl = 0.35;
    state.call = SHOT_CALLS[3];
    $('mission-line').textContent = 'END 8 · DOWN 6–7 · YOUR HAMMER — take out her shot stone to win the title.';
    log('<b>End 8:</b> Vane sits shot stone. Your hammer decides the championship.', 'bad');
    log('<b>You</b> call the take-out — hit it and roll to count two.', 'good');
    if (name === 'sweep') {
      const stone = placeStone('you', 21.4, -0.28, 0.9);
      stone.moving = true; stone.vx = 3.1; stone.vy = -0.12; stone.spin = 0.35;
      state.activeStoneId = stone.id;
      state.thrown.you = 8;
      state.sweepEffort = 0.92;
      state.phase = 'sliding';
      for (let i = 0; i < 46; i++) {
        const t = i / 46;
        state.brushTrail.push({
          x: 13.5 + t * 7.6, y: -0.72 + t * 0.46 + Math.sin(t * 22) * 0.13,
          r: 0.5, a: 0.16 + t * 0.3, rot: 0.05,
        });
      }
      for (let i = 0; i < 26; i++) {
        state.spray.push({
          x: 21.7 + Math.random() * 0.9, y: -0.28 + (Math.random() - 0.5) * 1.1,
          vx: 0, vy: 0, r: 1.6 + Math.random() * 2.6, a: 0.8,
        });
      }
    } else {
      state.phase = 'aim';
      updatePreview();
    }
  } else if (name === 'score') {
    state.end = 6; state.totalEnds = 8;
    state.score = { you: 5, rival: 4 };
    state.endScores = [
      { you: 0, rival: 2 }, { you: 2, rival: 0 }, { you: 1, rival: 0 },
      { you: 0, rival: 2 }, { you: 2, rival: 0 },
    ];
    state.hammer = 'rival';
    placeStone('you', 24.95, 0.18, 1.1);
    placeStone('you', 25.35, -0.62, 2.9);
    placeStone('rival', 25.95, 0.8, 0.4);
    placeStone('rival', 22.7, -0.4, 3.3);
    placeStone('you', 23.8, 1.25, 5.0);
    state.thrown = { you: 8, rival: 8 };
    state.phase = 'end-over';
    showOverlay(`
      <div class="card-kicker">END 5 OF 8 · STEAL</div>
      <h2>YOU SCORE 2</h2>
      <div class="big-score"><span class="a">5</span> — <span class="b">4</span></div>
      <p>Stolen against the hammer. Vane takes last stone into end 6 — and she is annoyed.</p>
      ${endTableHtml()}
      <button class="primary-btn" style="width:100%">NEXT END</button>`);
    log('<b>End 5:</b> A steal! Scoring without the hammer changes everything.', 'good');
  } else if (name === 'ladder') {
    beaten = ['pip', 'sana'];
    unlocked = 2;
    state.end = 1; state.score = { you: 0, rival: 0 };
    state.hammer = 'rival';
    state.phase = 'aim';
    placeStone('rival', 22.5, 0.3, 1.4);
    placeStone('you', 24.8, -0.45, 2.6);
    placeStone('rival', 25.2, 0.55, 0.2);
    state.thrown = { you: 3, rival: 3 };
    document.querySelector('[data-tab="ladder"]').click();
    log('<b>Final:</b> Mara “The Hammer” Vane, ten years unbeaten on Sheet C.', 'bad');
  }
  buildShotGrid();
  buildLadder();
  refreshUi();
  refreshMeters();
}

/* ---------------- boot ---------------- */

buildShotGrid();
if (shotMode) {
  stageShot(shotMode);
} else {
  startMatch(2, 8);
  updatePreview();
}
view = makeView(canvas);
requestAnimationFrame(frame);
