// HAMMERFALL rival brain: the skip searches real candidate shots on the
// same physics the player uses, then throws the best one she can see —
// with human error scaled by her skill. She draws, guards, freezes and
// takes out because the position says so, not from a script.

import { SHEET } from './config.js';
import {
  simulateShot, evaluatePosition, countingScore, distanceToButton, inHouse,
} from './physics.js';

// Candidate aim lines: offsets at the house end of the sheet, in metres.
function candidateAims(stones, team) {
  const aims = [];
  const rival = team === 'you' ? 'rival' : 'you';
  // Draws around the button and the four-foot.
  for (const y of [-1.1, -0.7, -0.35, 0, 0.35, 0.7, 1.1]) aims.push({ aimY: y, kind: 'draw' });
  // Guards on the centre line and the wings.
  for (const y of [-0.9, -0.45, 0, 0.45, 0.9]) aims.push({ aimY: y, kind: 'guard' });
  // Take-outs and freezes aimed at every rival stone in or near the house.
  for (const s of stones) {
    if (s.out || s.team !== rival) continue;
    if (s.x < SHEET.farHogX) continue;
    // Aim line passes through the target stone: scale its offset back.
    const aimY = s.y * ((SHEET.teeX - SHEET.hackX) / (s.x - SHEET.hackX));
    aims.push({ aimY, kind: 'hit', target: s });
    aims.push({ aimY: aimY + 0.22, kind: 'hit', target: s });
    aims.push({ aimY: aimY - 0.22, kind: 'hit', target: s });
  }
  return aims;
}

const SPEEDS = {
  guard: [4.18, 4.35, 4.5],
  draw: [4.55, 4.68, 4.8, 4.95],
  hit: [5.5, 6.0, 6.6, 7.4],
};
const CURLS = [-0.85, -0.45, 0.45, 0.85];

// Choose a shot for `team`. `rival` carries skill (aim accuracy) and
// nerve (how greedily she chases points when behind late).
export function chooseAiShot(state, rival) {
  const team = 'rival';
  const stones = state.stones;
  const count = countingScore(stones);
  const lateEnd = state.end >= state.totalEnds - 1;
  const behind = state.score.rival < state.score.you;
  const greed = lateEnd && behind ? 1 + rival.nerve * 0.9 : 1;

  let best = null;
  for (const cand of candidateAims(stones, team)) {
    for (const speed of SPEEDS[cand.kind]) {
      for (const curl of CURLS) {
        // A hit with big curl rarely arrives; skip the hopeless lines.
        if (cand.kind === 'hit' && Math.abs(curl) > 0.5) continue;
        const sim = simulateShot(stones, team, cand.aimY, speed, curl, 0.55);
        let value = evaluatePosition(sim.stones, team);
        const after = countingScore(sim.stones);
        if (after.team === team) value += (after.points - 1) * 4 * greed;
        // Prefer the shot she called: a small style bonus keeps her
        // guards guards and her hits honest instead of flukes.
        if (cand.kind === 'hit' && cand.target && sim.stones.find((s) => s.id === cand.target.id)?.out) value += 2.2;
        if (cand.kind === 'draw' && !sim.delivered.out && inHouse(sim.delivered)) value += 0.8;
        if (cand.kind === 'guard' && count.team === team) value += 0.7;
        if (sim.delivered.out) value -= 1.6;
        if (!best || value > best.value) {
          best = { ...cand, speed, curl, value, sweep: cand.kind === 'hit' ? 0.25 : 0.7 };
        }
      }
    }
  }

  // Human error: weaker skips miss their line and weight by more.
  const err = 1 - rival.skill;
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  best.aimY += gauss() * 0.55 * err;
  best.speed *= 1 + gauss() * 0.055 * err;
  best.curl = Math.max(-1, Math.min(1, best.curl + gauss() * 0.3 * err));
  best.callName = describeCall(best, count);
  return best;
}

function describeCall(shot, count) {
  if (shot.kind === 'hit') return 'calls the take-out';
  if (shot.kind === 'guard') return count.team === 'rival' ? 'posts a guard' : 'plays the guard';
  return 'draws to the house';
}

// One-line read of the house for commentary and the shot panel.
export function houseRead(stones) {
  const count = countingScore(stones);
  if (!count.team) return 'House is empty — first stone in counts.';
  const who = count.team === 'you' ? 'You are' : 'She is';
  const d = distanceToButton(count.shot);
  const where = d < 0.35 ? 'buried on the button' : d < 0.9 ? 'in the four-foot' : 'on the edge of the house';
  return `${who} counting ${count.points}, shot stone ${where}.`;
}
