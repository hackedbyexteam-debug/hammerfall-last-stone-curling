// Mara Vane's brain: she reads the house and picks draw, guard or takeout,
// then throws with a human-sized error so a good player can out-play her.
import { SHEET, scoreEnd, shotStone } from './state.js';
import { speedForDistance } from './physics.js';

export function planMaraShot(state) {
  const shot = shotStone(state.stones);
  const result = scoreEnd(state.stones);
  const lastStone = state.left.mara === 1;
  const rnd = (spread) => (Math.random() * 2 - 1) * spread;
  // Your stone is shot and reachable: she takes it out, harder with her last stone.
  if (shot && shot.team === 'you' && shot.x > SHEET.hogFarX - 60) {
    return {
      kind: 'takeout', aimX: shot.x + rnd(7), aimY: shot.y + rnd(7),
      speed: speedForDistance(shot.x - SHEET.hackX, lastStone ? 215 : 185) + rnd(14),
      curl: Math.random() < 0.5 ? 1 : -1,
      call: 'MARA CALLS THE TAKEOUT',
    };
  }
  // She is shot with stones to come: protect it with a centre guard.
  if (shot && shot.team === 'mara' && !lastStone && Math.random() < 0.62) {
    const gx = SHEET.hogFarX + 26, gy = SHEET.centreY + rnd(46);
    return {
      kind: 'guard', aimX: gx, aimY: gy,
      speed: speedForDistance(gx - SHEET.hackX, 6) + rnd(9),
      curl: gy > SHEET.centreY ? -1 : 1,
      call: 'MARA LAYS A GUARD',
    };
  }
  // Otherwise draw to the button, offset to the open side of the house.
  const openSide = result.counters.length && result.team === 'mara' ? 62 : 26;
  const tx = SHEET.houseX + rnd(34), ty = SHEET.houseY + (Math.random() < 0.5 ? -1 : 1) * openSide * Math.random();
  return {
    kind: 'draw', aimX: tx, aimY: ty,
    speed: speedForDistance(tx - SHEET.hackX, 4) + rnd(11),
    curl: ty > SHEET.centreY ? -1 : 1,
    call: lastStone ? 'MARA DRAWS FOR THE WIN' : 'MARA DRAWS TO THE BUTTON',
  };
}
export function describeShot(team, kind, before, after) {
  const who = team === 'you' ? 'YOUR' : "MARA'S";
  if (after.team === team && after.points > before.points && before.team === team)
    return `${who} ${kind.toUpperCase()} — NOW COUNTING ${after.points}`;
  if (after.team === team && before.team !== team)
    return `${who} ${kind.toUpperCase()} TAKES SHOT STONE`;
  if (after.team && after.team !== team)
    return `${who} ${kind.toUpperCase()} — ${after.team === 'you' ? 'YOU' : 'MARA'} STILL SHOT`;
  return `${who} ${kind.toUpperCase()} — HOUSE EMPTY`;
}
