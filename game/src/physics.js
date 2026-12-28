// HAMMERFALL stone physics: sliding, curl, sweeping and collisions.
// Pure functions over plain stone objects so the AI and the aim preview
// can simulate exactly the same ice the player throws on.

import { SHEET, PHYSICS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    angle: Math.random() * Math.PI * 2, spin: 0,
    moving: false, out: false, thrown: false, crossedHog: false,
    trail: [],
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function stoneSpeed(s) {
  return Math.hypot(s.vx, s.vy);
}

export function distanceToButton(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return distanceToButton(s) <= SHEET.houseR + SHEET.stoneR;
}

export function inFreeGuardZone(s) {
  return s.x > SHEET.farHogX && s.x < SHEET.teeX - SHEET.houseR && Math.abs(s.y) < SHEET.houseR;
}

// Advance every moving stone by dt seconds. `sweep` is 0..1 effort applied
// to the one stone being swept (the delivered stone), cutting its drag and
// straightening its curl — the whole tactical point of the broom.
export function stepStones(stones, dt, sweep = 0, sweptId = null) {
  const events = [];
  for (const s of stones) {
    if (!s.moving || s.out) continue;
    const speed = stoneSpeed(s);
    if (speed <= 0) { s.moving = false; continue; }
    const swept = s.id === sweptId ? sweep : 0;
    const drag = PHYSICS.friction * (1 - PHYSICS.sweepFrictionCut * swept);
    // Curl grows as the stone slows: rotation grips the pebble late.
    const curlFactor = Math.min(1, 2.6 / (speed + 0.6));
    const curl = PHYSICS.curlAccel * s.spin * curlFactor * (1 - PHYSICS.sweepCurlCut * swept);
    const px = -s.vy / speed, py = s.vx / speed; // left-hand perpendicular
    s.vx += px * curl * dt;
    s.vy += py * curl * dt;
    const newSpeed = Math.max(0, speed - drag * dt);
    const scale = speed > 0 ? newSpeed / speed : 0;
    s.vx *= scale; s.vy *= scale;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 0.9;
    if (s.x - SHEET.stoneR > SHEET.farHogX) s.crossedHog = true;
    // A stone that leaves the sheet is out at once, however fast it flies.
    if (s.x - SHEET.stoneR > SHEET.backX + 1.6 || Math.abs(s.y) > SHEET.width / 2 + 0.4 || s.x < 0) {
      s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
      events.push({ type: 'rest', stone: s });
      continue;
    }
    if (newSpeed < PHYSICS.stopSpeed) {
      s.vx = 0; s.vy = 0; s.moving = false;
      events.push({ type: 'rest', stone: s });
    }
  }
  resolveCollisions(stones, events);
  return events;
}

// Elastic stone-on-stone collisions with a whisper of energy loss.
export function resolveCollisions(stones, events = []) {
  const minDist = SHEET.stoneR * 2;
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * (1 + PHYSICS.restitution) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
      b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
      events.push({ type: 'clack', a, b, strength: Math.min(1, rel / 4) });
    }
  }
  return events;
}

// Remove stones that left play: past the back line, off the side, or a
// delivered stone that stopped short of the far hog line (hogged).
export function settleStones(stones, deliveredId = null) {
  const removed = [];
  for (const s of stones) {
    if (s.out || s.moving) continue;
    const pastBack = s.x - SHEET.stoneR > SHEET.backX;
    const offSide = Math.abs(s.y) > SHEET.width / 2 - 0.05;
    const hogged = s.id === deliveredId && !s.crossedHog && !s.touchedStone;
    if (pastBack || offSide || hogged) {
      s.out = true;
      removed.push({ stone: s, reason: pastBack ? 'back' : offSide ? 'side' : 'hog' });
    }
  }
  return removed;
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.out);
}

// Who is counting right now, and for how many? Only the team with the
// closest stone scores, one point per stone inside the rival's best.
export function countingScore(stones) {
  const live = stones.filter((s) => !s.out && inHouse(s));
  if (!live.length) return { team: null, points: 0, shot: null };
  const sorted = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const shot = sorted[0];
  let points = 0;
  for (const s of sorted) {
    if (s.team !== shot.team) break;
    points++;
  }
  return { team: shot.team, points, shot };
}

// Simulate one delivery to rest on cloned stones. Used by the AI's shot
// search and by the player's dotted aim preview (path points returned).
export function simulateShot(stones, team, aimY, speed, curl, sweepPlan = 0) {
  const sim = cloneStones(stones.filter((s) => !s.out));
  const stone = makeStone(team, SHEET.hackX, 0);
  const dx = SHEET.teeX - SHEET.hackX;
  const dy = aimY;
  const len = Math.hypot(dx, dy);
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.spin = curl;
  stone.moving = true;
  stone.thrown = true;
  sim.push(stone);
  const path = [{ x: stone.x, y: stone.y }];
  const dt = 1 / 60;
  let t = 0;
  while (anyMoving(sim) && t < 16) {
    // A simple sweep plan: sweep the back half of the journey.
    const sweep = sweepPlan > 0 && stone.x > SHEET.farHogX - 6 ? sweepPlan : 0;
    const events = stepStones(sim, dt, sweep, stone.id);
    for (const e of events) {
      if (e.type === 'clack' && (e.a === stone || e.b === stone)) stone.touchedStone = true;
    }
    t += dt;
    if (path.length === 0 || Math.hypot(stone.x - path[path.length - 1].x, stone.y - path[path.length - 1].y) > 0.55) {
      path.push({ x: stone.x, y: stone.y });
    }
  }
  settleStones(sim, stone.id);
  return { stones: sim, delivered: stone, path };
}

// Position evaluation from one team's point of view, for AI shot search.
// Rewards counting stones, guards in front of our counters, and stones
// buried behind cover; punishes leaving the rival a simple hit.
export function evaluatePosition(stones, team) {
  const rival = team === 'you' ? 'rival' : 'you';
  const count = countingScore(stones);
  let score = 0;
  if (count.team === team) score += count.points * 10;
  if (count.team === rival) score -= count.points * 10;
  for (const s of stones) {
    if (s.out) continue;
    const d = distanceToButton(s);
    if (inHouse(s)) {
      const value = Math.max(0, 3.2 - d * 1.5);
      score += s.team === team ? value : -value;
      // Buried behind a friendly guard is worth extra.
      const covered = stones.some((g) => !g.out && g.team === s.team &&
        g.x < s.x - 0.8 && g.x > SHEET.farHogX && Math.abs(g.y - s.y) < 0.55);
      if (covered) score += s.team === team ? 1.1 : -1.1;
    } else if (inFreeGuardZone(s)) {
      const guardValue = Math.max(0, 1.15 - Math.abs(s.y) * 0.35);
      score += s.team === team ? guardValue : -guardValue;
    }
  }
  return score;
}
