// HAMMERFALL configuration: sheet geometry, teams, rivals and shot calls.
// World units are metres on a stylised sheet, hack on the left, house right.

export const SHEET = {
  length: 30,          // x: 0..44
  width: 12,          // y: -4.2..4.2
  hackX: 2.5,          // delivery point
  nearHogX: 7,
  farHogX: 20.5,       // a stone must fully cross this to stay in play
  teeX: 25,          // centre of the house (the button)
  backX: 27.2,         // back line: past it, out
  houseR: 1.95,        // outer (12-foot) ring
  rings: [1.95, 1.32, 0.72, 0.22],
  stoneR: 0.34,
};

export const TEAMS = {
  you:   { id: 'you',   name: 'YOU',  handle: '#f5a623', handleDark: '#b97a10', label: 'amber' },
  rival: { id: 'rival', name: 'VANE', handle: '#e63950', handleDark: '#a11f33', label: 'crimson' },
};

// The ladder: three skips with rising aim, nerve and sweeping judgement.
export const RIVALS = [
  {
    id: 'pip', name: 'Pip Alder', short: 'ALDER', title: 'Club-night skip',
    initials: 'PA', colour: '#2b6cb0', skill: 0.42, nerve: 0.35,
    blurb: 'Loves a guard, fears the take-out. Beat him to learn the ice.',
    taunt: 'Pip Alder: “Mind my guard, friend.”',
  },
  {
    id: 'sana', name: 'Sana Iqbal', short: 'IQBAL', title: 'Regional champion',
    initials: 'SI', colour: '#6b46c1', skill: 0.68, nerve: 0.62,
    blurb: 'Draws to the button under pressure and hits what she aims at.',
    taunt: 'Sana Iqbal: “The button is mine. Prove otherwise.”',
  },
  {
    id: 'vane', name: 'Mara “The Hammer” Vane', short: 'VANE', title: 'Defending champion',
    initials: 'MV', colour: '#c53030', skill: 0.9, nerve: 0.92,
    blurb: 'Ten years unbeaten on Sheet C. She plans three stones ahead.',
    taunt: 'Mara Vane: “Last stone wins. It always has.”',
  },
];

// Shot calls: suggested release speed (m/s) and curl strength (-1..1).
export const SHOT_CALLS = [
  { id: 'guard',  key: '1', name: 'GUARD',    speed: 4.35, curl: 0.55,
    desc: 'Park it in front of the house and make her come around.' },
  { id: 'draw',   key: '2', name: 'DRAW',     speed: 4.75, curl: 0.8,
    desc: 'Slide to the button. Sweep late to save the weight.' },
  { id: 'freeze', key: '3', name: 'FREEZE',   speed: 4.55, curl: 0.7,
    desc: 'Come to rest touching her stone. Almost impossible to move.' },
  { id: 'hit',    key: '4', name: 'TAKE-OUT', speed: 6.4,  curl: 0.35,
    desc: 'Firm weight, low curl. Remove her stone and roll clear.' },
];

export const PHYSICS = {
  friction: 0.5,        // m/s^2 of ice drag on a sliding stone
  curlAccel: 0.038,      // peak lateral acceleration from rotation
  restitution: 0.92,     // stone-on-stone bounciness
  sweepFrictionCut: 0.18, // sweeping cuts drag at full effort
  sweepCurlCut: 0.68,    // sweeping mostly straightens the line
  stopSpeed: 0.045,
  minSpeed: 3.0,
  maxSpeed: 8.4,
};

export const COMMENTARY = {
  drawGood: [
    'Buried on the button — that is shot stone and then some.',
    'A draw like a whisper. The house belongs to {team}.',
    'Right to the pin. The crowd felt that one land.',
  ],
  hitGood: [
    'Cracked it clean out of the house!',
    'Take-out made, shooter rolls safe. Textbook.',
    'Granite on granite — and hers is gone.',
  ],
  guardGood: [
    'Guard posted. Now the house has a locked door.',
    'That guard will bother her all end.',
  ],
  miss: [
    'Heavy all the way — through the house and gone.',
    'Light. It dies before the hog line and comes off.',
    'The curl bit late and dragged it wide.',
  ],
  steal: 'A steal! Scoring without the hammer changes everything.',
  blank: 'Blank end — hammer stays where it is. Patience, patience.',
};
