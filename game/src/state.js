// Match state for Hammerfall: an 8-end curling match that opens on the decider.
// End 8, you trail Mara Vane 6-7 and hold the hammer: the last stone is yours.
export const SHEET = {
  width: 1280, height: 720,
  iceLeft: 56, iceRight: 1224, iceTop: 128, iceBottom: 648,
  hackX: 168, centreY: 388,
  houseX: 1006, houseY: 388, houseR: 152,
  hogNearX: 330, hogFarX: 806, backX: 1172, teeX: 1006,
  stoneR: 21,
};
export const TEAMS = {
  you:  { key: 'you',  name: 'YOU',       handle: '#d92b2b', dark: '#8f1414', light: '#ff7a6b' },
  mara: { key: 'mara', name: 'MARA VANE', handle: '#f2b705', dark: '#9a7200', light: '#ffd94d' },
};
let nextStoneId = 1;
export function makeStone(team, x, y, moving = false) {
  return { id: nextStoneId++, team, x, y, vx: 0, vy: 0, spin: 1, angle: Math.random() * 6.28,
           moving, thrown: true, trail: [], seed: Math.random() * 1000 };
}
export function deciderStones() {
  // The house as the last stone arrives: Mara's yellow sits on the button (shot stone),
  // your reds lie second and third, a yellow guard covers the centre line.
  return [
    makeStone('mara', 1018, 374),            // shot stone, on the button
    makeStone('you',   958, 430),            // your counter, lower left of the house
    makeStone('you',  1072, 420),            // your second counter, right ring
    makeStone('mara',  946, 330),            // Mara's second, upper left ring
    makeStone('mara',  838, 306),            // her guard, high — the takeout line stays open
    makeStone('you',   884, 486),            // your guard, low
    makeStone('mara', 1108, 322),            // Mara's back stone
    makeStone('you',   770, 300),            // your stone short of the house
  ];
}
export function newMatchState(scenario = true) {
  return {
    phase: 'aim',            // aim | charging | sliding | aiAim | endScore | matchOver
    scenario,
    end: scenario ? 8 : 1, endsTotal: 8,
    score: scenario ? { you: 6, mara: 7 } : { you: 0, mara: 0 },
    hammer: 'you',
    stones: scenario ? deciderStones() : [],
    // stones left to throw this end, per team (the decider: only your hammer remains)
    left: scenario ? { you: 1, mara: 0 } : { you: 8, mara: 8 },
    turn: 'you',
    aimX: 1018, aimY: 374, power: 0, chargeDir: 1, curl: 1,
    active: null, sweeping: false, sweepHeat: 0,
    message: scenario ? 'LAST STONE — TAKE OUT THE YELLOW SHOT STONE' : 'END 1 — YOUR STONE',
    subMessage: scenario ? 'Score 2 to win the match · score 1 to tie · blank and Mara takes it'
                         : 'Draw, guard or take out — closest stone to the button scores',
    lastShot: '', endResult: null, timer: 0, shake: 0, flash: 0,
    shotKind: 'takeout', paused: false, time: 0,
  };
}
export function stonesInHouse(stones) {
  return stones.filter(s => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY) <= SHEET.houseR + SHEET.stoneR * 0.55);
}
export function scoreEnd(stones) {
  const inHouse = stonesInHouse(stones)
    .map(s => ({ s, d: Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY) }))
    .sort((a, b) => a.d - b.d);
  if (!inHouse.length) return { team: null, points: 0, shot: null, counters: [] };
  const team = inHouse[0].s.team;
  let points = 0; const counters = [];
  for (const e of inHouse) { if (e.s.team !== team) break; points++; counters.push(e.s); }
  return { team, points, shot: inHouse[0].s, counters };
}
export function shotStone(stones) {
  const r = scoreEnd(stones);
  return r.shot;
}
export function otherTeam(team) { return team === 'you' ? 'mara' : 'you'; }
