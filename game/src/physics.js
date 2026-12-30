// Stone physics: sliding friction, curl from rotation, sweeping, and collisions.
// Speeds are px/s on the 1280x720 sheet. A draw to the button needs ~310 px/s;
// a firm takeout is 470+ px/s and still carries through the house.
import { SHEET } from './state.js';

export const FRICTION = 58;          // px/s^2 on unswept pebbled ice
export const SWEPT_FRICTION = 31;    // sweeping polishes the path: the stone runs farther
export const CURL_ACCEL = 15;        // lateral px/s^2 at full speed, scaled by spin
export const RESTITUTION = 0.92;     // granite on granite: lively, near-elastic

export function throwStone(state, team, aimX, aimY, speed, curl) {
  const dx = aimX - SHEET.hackX, dy = aimY - SHEET.centreY;
  const len = Math.hypot(dx, dy) || 1;
  const stone = {
    id: 1000 + Math.floor(Math.random() * 8999), team,
    x: SHEET.hackX + 26, y: SHEET.centreY,
    vx: dx / len * speed, vy: dy / len * speed,
    spin: curl, angle: 0, moving: true, thrown: true, trail: [], seed: Math.random() * 1000,
  };
  state.stones.push(stone);
  state.active = stone;
  return stone;
}

export function stepPhysics(state, dt, onHit) {
  const sweeping = state.sweeping && state.active && state.active.moving;
  state.sweepHeat = Math.max(0, Math.min(1, state.sweepHeat + (sweeping ? dt * 3.2 : -dt * 1.6)));
  let anyMoving = false;
  for (const s of state.stones) {
    if (!s.moving) continue;
    anyMoving = true;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > 0.01) {
      const isActive = s === state.active;
      const friction = isActive ? FRICTION - (FRICTION - SWEPT_FRICTION) * state.sweepHeat : FRICTION;
      // Curl: rotation drags the stone sideways, stronger as it slows; sweeping straightens it.
      const curlScale = isActive ? (1 - 0.72 * state.sweepHeat) : 1;
      const curl = CURL_ACCEL * s.spin * curlScale * Math.min(1, 190 / Math.max(speed, 60));
      const px = -s.vy / speed, py = s.vx / speed;   // perpendicular to travel
      s.vx += px * curl * dt;
      s.vy += py * curl * dt;
      const ns = Math.max(0, speed - friction * dt);
      s.vx *= ns / speed; s.vy *= ns / speed;
      s.angle += s.spin * dt * (0.35 + speed / 260);
      if (isActive && speed > 40) {
        s.trail.push({ x: s.x, y: s.y, heat: state.sweepHeat });
        if (s.trail.length > 340) s.trail.shift();
      }
      if (ns < 4) { s.vx = 0; s.vy = 0; s.moving = false; }
    } else { s.moving = false; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // Side boards: a stone that leaves the sheet is out of play.
    if (s.y < SHEET.iceTop + SHEET.stoneR || s.y > SHEET.iceBottom - SHEET.stoneR ||
        s.x > SHEET.iceRight - 6 || s.x < SHEET.iceLeft + 6) {
      s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
    }
  }
  // Collisions: equal masses, exchange the normal component with restitution.
  const live = state.stones.filter(s => !s.out);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy), min = SHEET.stoneR * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (min - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        const impulse = -(1 + RESTITUTION) / 2 * along;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = Math.hypot(a.vx, a.vy) > 4;
        b.moving = Math.hypot(b.vx, b.vy) > 4;
        b.spin = a.spin;    // the struck stone picks up the rotation
        if (onHit) onHit(Math.min(1, -along / 420), b);
        state.shake = Math.min(7, -along / 55);
      }
    }
  }
  state.stones = state.stones.filter(s => !s.out);
  return anyMoving || state.stones.some(s => s.moving);
}

// Predict the aim line the player sees: same friction and curl, no collisions.
export function predictPath(aimX, aimY, speed, curl) {
  const dx = aimX - SHEET.hackX, dy = aimY - SHEET.centreY;
  const len = Math.hypot(dx, dy) || 1;
  let x = SHEET.hackX + 26, y = SHEET.centreY;
  let vx = dx / len * speed, vy = dy / len * speed;
  const pts = [{ x, y }];
  const dt = 1 / 30;
  for (let i = 0; i < 260; i++) {
    const sp = Math.hypot(vx, vy);
    if (sp < 5) break;
    const curlA = CURL_ACCEL * curl * Math.min(1, 190 / Math.max(sp, 60));
    vx += -vy / sp * curlA * dt;
    vy += vx / sp * curlA * dt;
    const ns = Math.max(0, sp - FRICTION * dt);
    vx *= ns / sp; vy *= ns / sp;
    x += vx * dt; y += vy * dt;
    if (i % 3 === 0) pts.push({ x, y });
    if (x > SHEET.iceRight || y < SHEET.iceTop || y > SHEET.iceBottom) break;
  }
  pts.push({ x, y });
  return pts;
}
export function speedForDistance(distance, extra = 0) {
  return Math.sqrt(2 * FRICTION * Math.max(0, distance)) + extra;
}
