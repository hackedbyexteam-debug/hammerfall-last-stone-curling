// HAMMERFALL — Last Stone Curling. A full-screen HD 3D curling duel:
// End 8, you trail Mara Vane 6-7 and hold the hammer. Real sheet physics
// (friction, curl, collisions, sweeping), a strategic AI skip, ends and
// scoring. Everything is procedural: ice, granite, arena and crowd are
// generated in code; Three.js is vendored, nothing loads from a network.
import * as THREE from '../vendor/three.min.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let seed = Number(params.get('seed') || 7) >>> 0;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

// ---- sheet geometry (metres) -------------------------------------------
const HOUSE_R = 1.83, STONE_R = 0.145, SHEET_HALF = 2.375;
const HOG_Z = 6.4, BACK_Z = -2.6, HACK_Z = 22;
const FRICTION = 0.55;              // m/s^2 on pebbled ice
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05080d);
scene.fog = new THREE.Fog(0x05080d, 38, 95);
const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 220);
camera.position.set(0, 3.1, 37.5);

// Image-based light from a tiny procedural "arena" so the ice and granite
// pick up long stadium reflections instead of looking flat-shaded.
{
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x0a1018);
  const panel = (x, y, z, w, h, c, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  panel(0, 12, 0, 26, 10, 0xffffff, 7);          // overhead light bank
  panel(-14, 5, 0, 18, 5, 0xbfe0ff, 2.4);
  panel(14, 5, 0, 18, 5, 0xffe2b8, 2.0);
  panel(0, 4, -16, 22, 6, 0x9fd0ff, 2.8);
  panel(0, -4, 0, 30, 30, 0xdfeef8, 0.55);       // ice bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture;
}

scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x1a2430, 0.34));
const key = new THREE.SpotLight(0xffffff, 520, 90, 0.62, 0.45, 1.6);
key.position.set(6, 17, 16); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004;
key.target.position.set(0, 0, 6); scene.add(key, key.target);
const houseLight = new THREE.SpotLight(0xeaf4ff, 400, 70, 0.5, 0.5, 1.6);
houseLight.position.set(-5, 15, -8); houseLight.target.position.set(0, 0, 0);
houseLight.castShadow = true; houseLight.shadow.mapSize.set(1024, 1024);
houseLight.shadow.bias = -0.0004; scene.add(houseLight, houseLight.target);
const rim = new THREE.DirectionalLight(0x8fc8ff, 1.1);
rim.position.set(-8, 9, -14); scene.add(rim);

// ---- procedural textures ------------------------------------------------
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// The sheet: painted house under scratched, pebbled, flooded ice.
const SHEET_W = 5.6, SHEET_L = 47, SHEET_CZ = 12;   // z from -11.5 to 35.5
const iceTex = makeCanvas(1024, 4096, (g, W, H) => {
  const X = x => (x + SHEET_W / 2) / SHEET_W * W;
  const Z = z => (z + 11.5) / SHEET_L * H;
  const S = W / SHEET_W;                            // px per metre (x)
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#8fb2c9'); grad.addColorStop(0.5, '#c3dcee'); grad.addColorStop(1, '#87a9c0');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // flooded-ice tonal patches
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, y = rnd() * H, r = 60 + rnd() * 340;
    const p = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = rnd() > 0.5 ? '255,255,255' : '150,190,215';
    p.addColorStop(0, `rgba(${tone},${0.05 + rnd() * 0.08})`); p.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = p; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // house rings, painted under the ice
  const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(X(0), Z(0), r * S, r * H / SHEET_L, 0, 0, 7); g.fill(); };
  ring(HOUSE_R, '#0d4390'); ring(1.22, '#e8f2f8'); ring(0.61, '#a81524'); ring(0.15, '#f4f9fc');
  // lines
  g.fillStyle = 'rgba(30,80,140,.85)';
  g.fillRect(X(-SHEET_HALF), Z(HOG_Z) - 3, SHEET_HALF * 2 * S, 7);            // hog line
  g.fillRect(X(-SHEET_HALF), Z(23.6) - 3, SHEET_HALF * 2 * S, 7);             // far hog
  g.fillStyle = 'rgba(198,47,59,.8)';
  g.fillRect(X(-SHEET_HALF), Z(0) - 2, SHEET_HALF * 2 * S, 4);                // tee line
  g.fillRect(X(-SHEET_HALF), Z(-HOUSE_R) - 2, SHEET_HALF * 2 * S, 4);         // back line
  g.fillStyle = 'rgba(30,80,140,.55)';
  g.fillRect(X(0) - 2, 0, 4, H);                                              // centre line
  g.fillRect(X(-SHEET_HALF) - 3, 0, 6, H); g.fillRect(X(SHEET_HALF) - 3, 0, 6, H);
  // hacks
  g.fillStyle = '#26313c';
  for (const hx of [-0.16, 0.16]) g.fillRect(X(hx) - 14, Z(HACK_Z) - 26, 28, 52);
  // skate scratches, mostly along the sheet
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W, y = rnd() * H, len = 20 + rnd() * 190, a = (rnd() - 0.5) * 0.22;
    g.strokeStyle = rnd() > 0.42 ? `rgba(255,255,255,${0.05 + rnd() * 0.16})` : `rgba(120,160,190,${0.05 + rnd() * 0.12})`;
    g.lineWidth = rnd() > 0.9 ? 2 : 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * len, y + Math.cos(a) * len); g.stroke();
  }
  // pebble
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.20)' : 'rgba(140,175,200,.16)';
    g.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
  ring(HOUSE_R, 'rgba(13,67,144,.92)'); ring(1.22, 'rgba(232,242,248,.95)');
  ring(0.61, 'rgba(168,21,36,.95)'); ring(0.15, 'rgba(232,242,248,.98)');
  // broom-worn sheen in the house
  const sheen = g.createRadialGradient(X(0), Z(0), 0, X(0), Z(0), HOUSE_R * 1.5 * S);
  sheen.addColorStop(0, 'rgba(255,255,255,.20)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen; g.beginPath(); g.arc(X(0), Z(0), HOUSE_R * 1.5 * S, 0, 7); g.fill();
});
const ice = new THREE.Mesh(
  new THREE.PlaneGeometry(SHEET_W, SHEET_L),
  new THREE.MeshPhysicalMaterial({
    map: iceTex, roughness: 0.3, metalness: 0, clearcoat: 0.7,
    clearcoatRoughness: 0.3, envMapIntensity: 0.55,
  }));
ice.rotation.x = -Math.PI / 2; ice.position.z = SHEET_CZ;
ice.receiveShadow = true; scene.add(ice);

// dark arena floor around the sheet
const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 110),
  new THREE.MeshStandardMaterial({ color: 0x0b1119, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.03, 12);
floor.receiveShadow = true; scene.add(floor);

// granite for the stones
const graniteTex = makeCanvas(512, 256, (g, W, H) => {
  g.fillStyle = '#5a6068'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 15000; i++) {
    const v = 40 + rnd() * 180 | 0;
    g.fillStyle = rnd() > 0.86 ? `rgba(30,32,38,${0.4 + rnd() * 0.5})` : `rgba(${v},${v + 4},${v + 10},${0.35 + rnd() * 0.55})`;
    g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.4, 1 + rnd() * 2.4);
  }
  for (let i = 0; i < 90; i++) {                       // quartz veins
    g.strokeStyle = `rgba(220,228,235,${0.05 + rnd() * 0.12})`; g.lineWidth = 1;
    const x = rnd() * W, y = rnd() * H;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 130, y + (rnd() - 0.5) * 40); g.stroke();
  }
});
graniteTex.wrapS = graniteTex.wrapT = THREE.RepeatWrapping;

// advertising boards down both sides
const boardTex = makeCanvas(2048, 128, (g, W, H) => {
  g.fillStyle = '#0a1626'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e33'; g.fillRect(0, H - 10, W, 10);
  g.font = '900 62px system-ui,sans-serif'; g.textBaseline = 'middle';
  const words = [['HAMMERFALL', '#fff'], ['MARA VANE', '#ffc61a'], ['END 8', '#7fd4ff'], ['LAST STONE', '#fff']];
  let x = 36;
  for (let r = 0; r < 2; r++) for (const [t, c] of words) {
    g.fillStyle = c; g.fillText(t, x, H / 2 - 4); x += g.measureText(t).width + 90;
  }
});
boardTex.wrapS = THREE.RepeatWrapping; boardTex.repeat.x = 7;
for (const side of [-1, 1]) {
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 44),
    [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial(
      i === (side < 0 ? 0 : 1)
        ? { map: boardTex, roughness: 0.55 }
        : { color: 0x0a1626, roughness: 0.8 })));
  board.position.set(side * 3.35, 0.36, 12); board.castShadow = true;
  scene.add(board);
}

// tiered stands + crowd
{
  const standMat = new THREE.MeshStandardMaterial({ color: 0x111a26, roughness: 0.95 });
  const crowdPos = [], crowdCol = [];
  const palette = [0x9aa7b5, 0x5f7f9e, 0x8e4444, 0xb59a55, 0x42586e, 0xc9ced4, 0x2e3c4e, 0x7d6752]
    .map(c => new THREE.Color(c));
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 7; tier++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 52), standMat);
      step.position.set(side * (6.4 + tier * 1.45), 0.8 + tier * 0.78, 10);
      scene.add(step);
      for (let i = 0; i < 420; i++) {
        crowdPos.push(side * (6.4 + tier * 1.45) + (rnd() - 0.5) * 1.1,
          1.35 + tier * 0.78 + rnd() * 0.22, 8 + (rnd() - 0.5) * 42);
        const c = palette[rnd() * palette.length | 0];
        crowdCol.push(c.r, c.g, c.b);
      }
    }
  }
  for (let tier = 0; tier < 8; tier++) {               // far end behind house
    const step = new THREE.Mesh(new THREE.BoxGeometry(26, 0.55, 1.5), standMat);
    step.position.set(0, 0.9 + tier * 0.8, -9.5 - tier * 1.45); scene.add(step);
    for (let i = 0; i < 520; i++) {
      crowdPos.push((rnd() - 0.5) * 24, 1.45 + tier * 0.8 + rnd() * 0.22,
        -9.5 - tier * 1.45 + (rnd() - 0.5) * 1.1);
      const c = palette[rnd() * palette.length | 0];
      crowdCol.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(crowdPos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(crowdCol, 3));
  const dotTex = makeCanvas(64, 64, (g) => {
    const rg = g.createRadialGradient(32, 26, 4, 32, 32, 30);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.75, 'rgba(255,255,255,.95)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
  });
  const crowd = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.24, map: dotTex, vertexColors: true, sizeAttenuation: true,
    transparent: true, opacity: 0.82, depthWrite: false, alphaTest: 0.08,
  }));
  scene.add(crowd);
  // light rigs
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1a232f, roughness: 0.6, metalness: 0.6 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xf4faff });
  for (const z of [-6, 7, 20, 32]) {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(15, 0.32, 0.32), trussMat);
    truss.position.set(0, 13.5, z); scene.add(truss);
    for (let i = -3; i <= 3; i++) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.55), lampMat);
      lamp.position.set(i * 2, 13.28, z); lamp.rotation.x = 0.5; scene.add(lamp);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        color: 0xbfe2ff, transparent: true, opacity: 0.16, depthWrite: false,
      }));
      glow.scale.set(4.4, 2.2, 1); glow.position.set(i * 2, 13.1, z); scene.add(glow);
    }
  }
  // centre-hung score cube over the house
  const cubeTex = makeCanvas(512, 256, (g, W, H) => {
    g.fillStyle = '#060d18'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#e33'; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16);
    g.textAlign = 'center'; g.fillStyle = '#fff';
    g.font = '900 54px system-ui,sans-serif'; g.fillText('HAMMERFALL', W / 2, 86);
    g.font = '900 92px system-ui,sans-serif';
    g.fillStyle = '#ff5a5a'; g.fillText('6', W / 2 - 92, 196);
    g.fillStyle = '#8fb6d9'; g.fillText('—', W / 2, 196);
    g.fillStyle = '#ffc61a'; g.fillText('7', W / 2 + 92, 196);
  });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.8, 3.6),
    new THREE.MeshBasicMaterial({ map: cubeTex }));
  cube.position.set(0, 9.6, -6.5); scene.add(cube);
}

// ---- stones --------------------------------------------------------------
const stoneProfile = [
  [0.001, 0], [0.085, 0], [0.128, 0.012], [0.145, 0.045], [0.145, 0.075],
  [0.132, 0.105], [0.1, 0.122], [0.05, 0.13], [0.001, 0.132],
].map(p => new THREE.Vector2(p[0], p[1]));
const stoneGeo = new THREE.LatheGeometry(stoneProfile, 56);
const graniteMat = new THREE.MeshPhysicalMaterial({
  map: graniteTex, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.3,
  envMapIntensity: 0.85,
});
function makeStone(team) {
  const col = team === 'you' ? 0xd92323 : 0xf5b301;
  const grp = new THREE.Group();
  const body = new THREE.Mesh(stoneGeo, graniteMat);
  body.castShadow = true; body.receiveShadow = true; grp.add(body);
  const gripMat = new THREE.MeshPhysicalMaterial({
    color: col, roughness: 0.28, clearcoat: 0.8, envMapIntensity: 0.9,
  });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.09, 0.016, 40), gripMat);
  plate.position.y = 0.13; plate.castShadow = true; grp.add(plate);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.075, 14), gripMat);
    post.position.set(sx * 0.052, 0.172, 0); post.rotation.z = -sx * 0.18;
    post.castShadow = true; grp.add(post);
  }
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.085, 6, 16), gripMat);
  grip.rotation.z = Math.PI / 2; grip.position.y = 0.215; grip.castShadow = true; grp.add(grip);
  // soft contact shadow blob, sells the weight on glossy ice
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32),
    new THREE.MeshBasicMaterial({ color: 0x0a1826, transparent: true, opacity: 0.34, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004; grp.add(blob);
  scene.add(grp);
  return grp;
}

// ---- athletes (stylised, dark kit, team accent) --------------------------
function limb(r, len, mat) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 12), mat);
  m.castShadow = true; return m;
}
function makeAthlete(accent) {
  const kit = new THREE.MeshStandardMaterial({ color: 0x22344c, roughness: 0.72 });
  const acc = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a37e, roughness: 0.65 });
  const g = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.92; g.add(hips);
  const torso = limb(0.155, 0.42, kit); torso.position.y = 0.34; hips.add(torso);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.163, 0.163, 0.09, 20), acc);
  stripe.position.y = 0.42; hips.add(stripe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), skin);
  head.position.y = 0.78; head.castShadow = true; hips.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 12, 0, Math.PI * 2, 0, 1.25), acc);
  cap.position.y = 0.795; hips.add(cap);
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.21, 0.56, 0); armR.position.set(0.21, 0.56, 0);
  const aL = limb(0.05, 0.34, kit); aL.position.y = -0.22; armL.add(aL);
  const aR = limb(0.05, 0.34, kit); aR.position.y = -0.22; armR.add(aR);
  hips.add(armL, armR);
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.1, 0.02, 0); legR.position.set(0.1, 0.02, 0);
  const lL = limb(0.07, 0.62, kit); lL.position.y = -0.42; legL.add(lL);
  const lR = limb(0.07, 0.62, kit); lR.position.y = -0.42; legR.add(lR);
  hips.add(legL, legR);
  g.userData = { hips, armL, armR, legL, legR };
  scene.add(g);
  return g;
}
function makeBroom(accent) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.45, 10),
    new THREE.MeshStandardMaterial({ color: 0x2a3442, roughness: 0.45, metalness: 0.4 }));
  shaft.position.y = 0.72; shaft.castShadow = true; g.add(shaft);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.075),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.7 }));
  head.position.y = 0.03; head.castShadow = true; g.add(head);
  scene.add(g);
  return g;
}
const thrower = makeAthlete(0xd92323);
const sweepers = [makeAthlete(0xd92323), makeAthlete(0xd92323)];
const brooms = [makeBroom(0xd92323), makeBroom(0xd92323)];
const maraFigure = makeAthlete(0xf5b301);
const maraBroom = makeBroom(0xf5b301);

// ice spray while sweeping
const SPRAY_N = 420;
const sprayPos = new Float32Array(SPRAY_N * 3), sprayVel = new Float32Array(SPRAY_N * 3);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({
  color: 0xeaf6ff, size: 0.035, transparent: true, opacity: 0.85, depthWrite: false,
}));
spray.frustumCulled = false; scene.add(spray);
let sprayHead = 0;
function emitSpray(x, z, n, spread = 1) {
  for (let i = 0; i < n; i++) {
    const j = sprayHead = (sprayHead + 1) % SPRAY_N;
    sprayPos.set([x + (rnd() - 0.5) * 0.24, 0.02, z + (rnd() - 0.5) * 0.1], j * 3);
    sprayVel.set([(rnd() - 0.5) * 1.5 * spread, 0.7 + rnd() * 1.5, 0.8 + rnd() * 1.6], j * 3);
  }
}
// brush trail + stone scratch trail
function makeTrail(color, opacity) {
  const N = 260, pos = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
    color, transparent: true, opacity, depthWrite: false,
  }));
  line.frustumCulled = false; scene.add(line);
  return { line, pos, N, head: 0, count: 0,
    push(x, z) {
      this.pos.set([x, 0.012, z], this.head * 3);
      this.head = (this.head + 1) % this.N;
      this.count = Math.min(this.count + 1, this.N);
      const ordered = new Float32Array(this.N * 3);
      for (let i = 0; i < this.count; i++) {
        const src = (this.head - this.count + i + this.N * 2) % this.N;
        ordered.set(this.pos.subarray(src * 3, src * 3 + 3), i * 3);
      }
      this.line.geometry.setAttribute('position', new THREE.BufferAttribute(ordered, 3));
      this.line.geometry.setDrawRange(0, this.count);
    },
    clear() { this.count = 0; this.head = 0; this.line.geometry.setDrawRange(0, 0); } };
}
const brushTrail = makeTrail(0xffffff, 0.5);
const stoneTrail = makeTrail(0xbfe0f2, 0.4);

// aim guide: dotted predicted path
const aimGeo = new THREE.BufferGeometry();
aimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3));
const aimLine = new THREE.Points(aimGeo, new THREE.PointsMaterial({
  color: 0xff3b30, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false,
}));
aimLine.frustumCulled = false; scene.add(aimLine);
const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.21, 40),
  new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
aimRing.rotation.x = -Math.PI / 2; aimRing.position.y = 0.015; scene.add(aimRing);

// ---- audio (procedural, no files) ---------------------------------------
let audio = null, muted = false;
function ensureAudio() {
  if (audio || muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    const len = audio.sampleRate * 2, buf = audio.createBuffer(1, len, audio.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = audio.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    const gain = audio.createGain(); gain.gain.value = 0;
    src.connect(filt).connect(gain).connect(audio.destination); src.start();
    audio._rumble = gain; audio._filt = filt; audio._buf = buf;
  } catch { audio = null; }
}
function clack(strength = 1) {
  if (!audio || muted) return;
  const t = audio.currentTime;
  const src = audio.createBufferSource(); src.buffer = audio._buf;
  const f = audio.createBiquadFilter(); f.type = 'bandpass';
  f.frequency.value = 2400 + Math.random() * 900; f.Q.value = 9;
  const g = audio.createGain();
  g.gain.setValueAtTime(Math.min(0.7, 0.16 + strength * 0.3), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  src.connect(f).connect(g).connect(audio.destination);
  src.start(t, Math.random()); src.stop(t + 0.16);
}
function cheer(big = false) {
  if (!audio || muted) return;
  const t = audio.currentTime;
  const src = audio.createBufferSource(); src.buffer = audio._buf; src.loop = true;
  const f = audio.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
  const g = audio.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(big ? 0.22 : 0.1, t + 0.35);
  g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 3.2 : 1.6));
  src.connect(f).connect(g).connect(audio.destination);
  src.start(t); src.stop(t + 3.4);
}
document.getElementById('soundBtn').addEventListener('click', e => {
  muted = !muted;
  e.currentTarget.textContent = muted ? '🔇' : '🔊';
  if (audio?._rumble) audio._rumble.gain.value = 0;
});

// ---- game state ----------------------------------------------------------
const $ = id => document.getElementById(id);
const stones = [];   // {team, x, z, vx, vz, spin, mesh, live, thrown}
function addStone(team, x, z, thrown = true) {
  const s = { team, x, z, vx: 0, vz: 0, spin: 1, mesh: makeStone(team), live: true, thrown };
  s.mesh.position.set(x, 0, z); stones.push(s); return s;
}
let end = 8, scoreYou = 6, scoreMara = 7, hammerYou = true;
let queue = [], active = null, phase = 'aim';   // aim | charge | slide | ai | banner
let aimAngle = 0, spin = 1, power = 0, charging = false, chargeDir = 1;
let shotType = 'draw', sweeping = false, aiTimer = 0, bannerAction = null;
let camPos = new THREE.Vector3(0, 3.1, 37.5), camLook = new THREE.Vector3(0, 0.4, 8);

function setupEnd(scenario) {
  for (const s of stones) scene.remove(s.mesh);
  stones.length = 0; active = null; brushTrail.clear(); stoneTrail.clear();
  if (scenario) {
    // End 8, mid-end: Mara sits shot on the button behind her guard.
    addStone('mara', 0.14, -0.12); addStone('mara', -0.38, 2.7);
    addStone('you', 0.78, 0.58); addStone('mara', -0.92, 0.42);
    addStone('you', 0.34, 3.5);
    queue = ['you', 'mara', 'you', 'mara', 'you', 'mara', 'you'];
  } else {
    queue = [];
    const first = hammerYou ? 'mara' : 'you';
    for (let i = 0; i < 8; i++) queue.push(i % 2 ? (first === 'you' ? 'mara' : 'you') : first);
  }
  nextTurn();
}
function remaining(team) { return queue.filter(t => t === team).length + (active?.team === team ? 1 : 0); }
function refreshHud() {
  $('endLabel').textContent = 'END ' + end;
  $('scoreYou').textContent = scoreYou; $('scoreMara').textContent = scoreMara;
  $('hammer').style.opacity = hammerYou ? 1 : 0.25;
  for (const [el, team, col] of [[$('stonesYou'), 'you', '#e33'], [$('stonesMara'), 'mara', '#ffc61a']]) {
    el.innerHTML = '';
    for (let i = 0; i < remaining(team); i++) {
      const d = document.createElement('i');
      d.style.background = col;
      el.appendChild(d);
    }
  }
  $('turn').textContent = phase === 'banner' ? '' :
    (queue[0] === 'you' || active?.team === 'you') ? (hammerYou && queue.length <= 1 ? 'YOUR HAMMER' : 'YOUR STONE') : 'MARA VANE';
  $('turn').style.color = (queue[0] === 'you' || active?.team === 'you') ? '#ffe9a8' : '#ffd23e';
}
function nextTurn() {
  active = null; sweeping = false;
  if (!queue.length) return scoreEnd();
  const team = queue[0];
  if (team === 'you') {
    phase = 'aim'; power = 0; charging = false;
    active = addStone('you', 0, HACK_Z, false);
    suggestShot();
  } else {
    phase = 'ai'; aiTimer = 1.5;
    active = addStone('mara', 0, HACK_Z, false);
  }
  refreshHud();
}
// Aim/power suggestion for the chosen shot type.
function shotStone(team) {
  let best = null, bd = 1e9;
  for (const s of stones) {
    if (!s.live || !s.thrown || s === active) continue;
    const d = Math.hypot(s.x, s.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best && bd < HOUSE_R + STONE_R ? best : null;
}
function suggestShot() {
  const shot = shotStone('you');
  if (shotType === 'takeout' && shot && shot.team === 'mara') {
    aimAngle = Math.atan2(shot.x, HACK_Z - shot.z); spin = shot.x >= 0 ? -1 : 1;
  } else if (shotType === 'guard') {
    aimAngle = Math.atan2(-0.3, HACK_Z - 3.2); spin = 1;
  } else {
    aimAngle = Math.atan2(0.55, HACK_Z); spin = -1;   // draw around, curl in
  }
}
function deliver(team, angle, speed, sp) {
  const s = active; if (!s) return;
  s.thrown = true; s.spin = sp;
  s.vx = Math.sin(angle) * speed; s.vz = -Math.cos(angle) * speed;
  s.touched = false; phase = 'slide';
  brushTrail.clear(); stoneTrail.clear();
  refreshHud();
}
function aiThrow() {
  const shot = shotStone('mara');
  let angle, speed, sp = rnd() > 0.5 ? 1 : -1;
  if (shot && shot.team === 'you') {                       // take it out
    angle = Math.atan2(shot.x, HACK_Z - shot.z) + (rnd() - 0.5) * 0.006;
    speed = 7.6 + rnd() * 0.7; sp = shot.x >= 0 ? -1 : 1;
  } else if (shot && shot.team === 'mara' && rnd() > 0.45) { // guard her shot
    const gx = shot.x * 0.7 + (rnd() - 0.5) * 0.3;
    angle = Math.atan2(gx, HACK_Z - 3.4); speed = Math.sqrt(2 * FRICTION * (HACK_Z - 3.4)) * (0.99 + rnd() * 0.03);
  } else {                                                 // draw to the button
    const tx = (rnd() - 0.5) * 0.7;
    angle = Math.atan2(tx - sp * 0.55, HACK_Z) + (rnd() - 0.5) * 0.004;
    speed = Math.sqrt(2 * FRICTION * HACK_Z) * (0.995 + rnd() * 0.02);
  }
  deliver('mara', angle, speed, sp);
}
function scoreEnd() {
  phase = 'banner';
  const inHouse = stones.filter(s => s.live && Math.hypot(s.x, s.z) < HOUSE_R + STONE_R)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  let pts = 0, winner = null;
  if (inHouse.length) {
    winner = inHouse[0].team;
    const oppBest = inHouse.find(s => s.team !== winner);
    const limit = oppBest ? Math.hypot(oppBest.x, oppBest.z) : 1e9;
    pts = inHouse.filter(s => s.team === winner && Math.hypot(s.x, s.z) < limit).length;
  }
  if (winner === 'you') scoreYou += pts; else if (winner === 'mara') scoreMara += pts;
  if (winner) hammerYou = winner !== 'you';   // loser of the end takes hammer... winner gives it up
  refreshHud();
  const final = end >= 10 || (end >= 8 && Math.abs(scoreYou - scoreMara) > (10 - end) * 4 && end === 10);
  if (end >= 10) {
    const won = scoreYou > scoreMara;
    showBanner(won ? '🏆 YOU WIN' : scoreYou === scoreMara ? 'TIED GAME' : 'MARA TAKES IT',
      `FINAL · YOU ${scoreYou} — ${scoreMara} MARA VANE`, 'PLAY AGAIN', () => {
        end = 8; scoreYou = 6; scoreMara = 7; hammerYou = true; setupEnd(true);
      });
    cheer(won);
  } else {
    showBanner(!winner ? 'BLANK END' : winner === 'you' ? `YOU TAKE ${pts}` : `MARA TAKES ${pts}`,
      `END ${end} · YOU ${scoreYou} — ${scoreMara} MARA`, 'NEXT END', () => { end++; setupEnd(false); });
    if (winner === 'you') cheer(pts >= 2);
  }
}
function showBanner(title, sub, btn, action) {
  $('bannerTitle').textContent = title; $('bannerSub').textContent = sub;
  $('bannerBtn').textContent = btn; $('banner').style.display = 'flex';
  bannerAction = action; refreshHud();
}
$('bannerBtn').addEventListener('click', () => {
  $('banner').style.display = 'none';
  if (bannerAction) bannerAction();
});

// ---- physics -------------------------------------------------------------
function stepStone(s, dt) {
  const speed = Math.hypot(s.vx, s.vz);
  if (speed <= 0) return;
  const swept = sweeping && s === active && s.team === 'you';
  const fric = FRICTION * (swept ? 0.52 : 1);
  // curl grows as the stone slows
  const curl = s.spin * 0.085 * THREE.MathUtils.clamp(1.35 - speed / 4.5, 0.12, 1) * (swept ? 0.55 : 1);
  s.vx += curl * dt;
  const ns = Math.max(0, speed - fric * dt);
  if (ns === 0) { s.vx = s.vz = 0; return; }
  s.vx *= ns / speed; s.vz *= ns / speed;
  s.x += s.vx * dt; s.z += s.vz * dt;
}
function physics(dt) {
  const sub = 4, h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) if (s.live && s.thrown) stepStone(s, h);
    for (let i = 0; i < stones.length; i++) for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (!a.live || !b.live || !a.thrown || !b.thrown) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = STONE_R * 2;
      if (d > 0 && d < min) {
        const nx = dx / d, nz = dz / d, push = (min - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        const rvx = b.vx - a.vx, rvz = b.vz - a.vz, vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const e = 0.92, imp = -(1 + e) * vn / 2;
          a.vx -= imp * nx; a.vz -= imp * nz; b.vx += imp * nx; b.vz += imp * nz;
          a.touched = b.touched = true;
          if (Math.abs(vn) > 0.25) { clack(Math.abs(vn) / 3); emitSpray((a.x + b.x) / 2, (a.z + b.z) / 2, 14, 0.7); }
        }
      }
    }
  }
  for (const s of stones) {
    if (!s.live) continue;
    if (Math.abs(s.x) > SHEET_HALF + 0.1 || s.z < BACK_Z) { s.live = false; s.mesh.visible = false; }
  }
}
function allStopped() {
  return stones.every(s => !s.live || !s.thrown || (s.vx === 0 && s.vz === 0));
}
function finishSlide() {
  const s = active;
  if (s && s.live && !s.touched && s.z > HOG_Z) { s.live = false; s.mesh.visible = false; } // hogged
  queue.shift();
  if (audio?._rumble) audio._rumble.gain.value = 0;
  nextTurn();
}

// ---- input ---------------------------------------------------------------
let mouseX = innerWidth / 2;
addEventListener('pointermove', e => { mouseX = e.clientX; });
canvas.addEventListener('pointerdown', e => {
  ensureAudio(); if (audio?.state === 'suspended') audio.resume();
  if (phase === 'aim') { phase = 'charge'; charging = true; power = 0; chargeDir = 1; }
  else if (phase === 'slide') sweeping = true;
});
addEventListener('pointerup', () => {
  if (phase === 'charge' && charging) {
    charging = false;
    const base = shotType === 'guard' ? 4.15 : shotType === 'takeout' ? 5.5 : 4.25;
    deliver('you', aimAngle, base + power * 3.0, spin);
  }
  sweeping = false;
});
addEventListener('keydown', e => {
  ensureAudio();
  if (e.code === 'Space') { sweeping = true; e.preventDefault(); }
  if (e.code === 'KeyQ') spin = -1;
  if (e.code === 'KeyE') spin = 1;
  if (e.code === 'Digit1') setShot('draw');
  if (e.code === 'Digit2') setShot('guard');
  if (e.code === 'Digit3') setShot('takeout');
  if (e.code === 'ArrowLeft') aimAngle -= 0.0022;
  if (e.code === 'ArrowRight') aimAngle += 0.0022;
});
addEventListener('keyup', e => { if (e.code === 'Space') sweeping = false; });
function setShot(t) {
  shotType = t;
  document.querySelectorAll('#shots button').forEach(b => b.classList.toggle('on', b.dataset.shot === t));
  if (phase === 'aim') suggestShot();
}
document.querySelectorAll('#shots button').forEach(b =>
  b.addEventListener('click', () => { ensureAudio(); setShot(b.dataset.shot); }));

// ---- presentation --------------------------------------------------------
function predictedPath() {
  const pts = [];
  let x = 0, z = HACK_Z;
  const base = shotType === 'guard' ? 4.15 : shotType === 'takeout' ? 5.5 : 4.25;
  const speed0 = phase === 'charge' ? base + power * 3.0 : Math.sqrt(2 * FRICTION * (shotType === 'guard' ? HACK_Z - 3.2 : HACK_Z));
  let vx = Math.sin(aimAngle) * speed0, vz = -Math.cos(aimAngle) * speed0;
  const ghost = { x, z, vx, vz, spin };
  for (let i = 0; i < 900; i++) {
    const before = { ...ghost };
    stepStone(ghost, 1 / 60);
    if (i % 10 === 0) pts.push([ghost.x, ghost.z]);
    if (ghost.vx === 0 && ghost.vz === 0) break;
    if (Math.abs(ghost.x) > SHEET_HALF || ghost.z < BACK_Z) break;
    void before;
  }
  return pts;
}
function poseThrower(t) {
  const u = thrower.userData;
  const delivering = phase === 'aim' || phase === 'charge';
  thrower.visible = delivering || (phase === 'slide' && active?.team === 'you' && active.z > 17);
  if (!thrower.visible) return;
  const slide = phase === 'slide' ? THREE.MathUtils.clamp((HACK_Z - active.z) / 4, 0, 1) : 0;
  thrower.position.set(active ? active.x - 0.34 : -0.34, 0, (active ? active.z : HACK_Z) + 0.62 - slide * 0.2);
  thrower.rotation.y = Math.PI;
  u.hips.position.y = 0.58 + Math.sin(t * 1.6) * 0.012;
  u.hips.rotation.x = 0.85;
  u.legL.rotation.x = -1.85; u.legR.rotation.x = 0.55;      // lunge delivery
  u.armR.rotation.x = -1.5; u.armL.rotation.x = 0.7;        // stone hand forward
  u.armL.rotation.z = 0.5;
}
function poseSweepers(t) {
  const show = phase === 'slide' && active && active.live && Math.hypot(active.vx, active.vz) > 0.15;
  sweepers.forEach((sw, i) => {
    sw.visible = !!show; brooms[i].visible = !!show;
    if (!show) return;
    const side = i === 0 ? -1 : 1;
    const bob = Math.abs(Math.sin(t * 9 + i * 2.1)) * 0.07;
    sw.position.set(active.x + side * 0.52, bob, active.z - 0.55);
    sw.rotation.y = side * 0.3;
    const u = sw.userData;
    u.hips.position.y = 0.86; u.hips.rotation.x = -0.42;
    u.legL.rotation.x = Math.sin(t * 9 + i * 2.1) * 0.75;
    u.legR.rotation.x = -Math.sin(t * 9 + i * 2.1) * 0.75;
    const sweepPhase = sweeping ? Math.sin(t * 16 + i * 1.7) : Math.sin(t * 3 + i) * 0.3;
    u.armL.rotation.x = 0.95 + sweepPhase * 0.28;
    u.armR.rotation.x = 0.8 - sweepPhase * 0.28;
    const bx = active.x + side * 0.3 + sweepPhase * 0.13, bz = active.z - 0.42;
    brooms[i].position.set(bx, 0, bz);
    brooms[i].rotation.set(-0.55, 0, side * 0.14 + sweepPhase * 0.12);
    if (sweeping) {
      brushTrail.push(bx, bz);
      emitSpray(bx, bz, 3, 0.8);
    }
  });
  maraFigure.visible = phase === 'ai' || phase === 'banner';
  maraBroom.visible = maraFigure.visible;
  if (maraFigure.visible) {
    maraFigure.position.set(2.05, 0, 1.1); maraFigure.rotation.y = -0.7;
    const u = maraFigure.userData;
    u.hips.position.y = 0.92; u.hips.rotation.x = 0.14;
    u.armL.rotation.x = -0.5; u.armR.rotation.x = -0.35;
    u.legL.rotation.x = 0.08; u.legR.rotation.x = -0.08;
    maraBroom.position.set(1.82, 0, 0.9); maraBroom.rotation.set(0.25, 0, 0.35);
  }
}
function updateCamera(dt, t) {
  let targetPos, targetLook;
  if (SHOT === 'house' || phase === 'banner') {
    targetPos = new THREE.Vector3(4.6, 4.4, 7.5); targetLook = new THREE.Vector3(0, 0.1, 0.4);
  } else if (phase === 'slide' && active) {
    const z = active.z;
    if (z > 10) { targetPos = new THREE.Vector3(active.x * 0.72, 2.5, z + 6.8); targetLook = new THREE.Vector3(active.x, 0.15, z - 7); }
    else { targetPos = new THREE.Vector3(3.9, 3.4, 8.6); targetLook = new THREE.Vector3(active.x * 0.6, 0.1, Math.min(z, 1.5)); }
  } else if (phase === 'ai') {
    targetPos = new THREE.Vector3(2.6, 2.7, 28.5); targetLook = new THREE.Vector3(0, 0.3, 9);
  } else {
    targetPos = new THREE.Vector3(1.15 + aimAngle * 20, 2.65, 28.6);
    targetLook = new THREE.Vector3(aimAngle * 50, 0.15, 2);
  }
  const targetFov = (phase === 'aim' || phase === 'charge') ? 33 : 46;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * (SHOT ? 1 : 1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
  }
  const k = SHOT ? 1 : 1 - Math.exp(-dt * 2.6);
  camPos.lerp(targetPos, k); camLook.lerp(targetLook, k);
  camera.position.copy(camPos);
  camera.position.y += Math.sin(t * 0.7) * 0.015;      // broadcast breathing
  camera.lookAt(camLook);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// deterministic screenshot poses (real renders of the live scene)
function applyShot() {
  if (!SHOT) return;
  if (SHOT === 'follow') {
    phase = 'slide'; sweeping = true;
    active = stones.find(s => s.team === 'you' && s.thrown) || active;
    if (active) { active.x = 0.42; active.z = 12.5; active.vx = 0.05; active.vz = -2.6; active.mesh.position.set(active.x, 0, active.z); }
    for (let i = 0; i < 60; i++) { brushTrail.push(0.2 + Math.sin(i) * 0.14, 15.5 - i * 0.055); stoneTrail.push(0.42 - i * 0.001, 15.8 - i * 0.055); }
    emitSpray(0.3, 12.1, 160, 1.2);
    camPos.set(0.3, 2.5, 19.3); camLook.set(0.42, 0.15, 5.5);
  } else if (SHOT === 'house') {
    phase = 'banner'; camPos.set(4.6, 4.4, 7.5); camLook.set(0, 0.1, 0.4);
    $('turn').textContent = 'MARA SHOT · YOUR HAMMER';
  } else if (SHOT === 'score') {
    phase = 'banner'; camPos.set(4.6, 4.4, 7.5); camLook.set(0, 0.1, 0.4);
    showBanner('YOU TAKE 2', 'END 8 · YOU 8 — 7 MARA VANE', 'NEXT END', () => {});
    scoreYou = 8; refreshHud();
  } else { // aim = cover
    phase = 'aim'; aimAngle = Math.atan2(0.55, HACK_Z); spin = -1;
    camPos.set(1.15, 2.65, 28.6); camLook.set(0, 0.15, 2);
  }
  refreshHud();
}
setupEnd(true);
applyShot();

const clock = new THREE.Clock();
let slideRest = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (!SHOT) {
    if (phase === 'aim') {
      aimAngle = THREE.MathUtils.clamp((mouseX / innerWidth - 0.5) * 0.085, -0.05, 0.05)
        + (shotType === 'takeout' && shotStone('you') ? Math.atan2(shotStone('you').x, HACK_Z) * 0.55 : 0);
    }
    if (phase === 'charge' && charging) {
      power += chargeDir * dt * 0.85;
      if (power > 1) { power = 1; chargeDir = -1; }
      if (power < 0) { power = 0; chargeDir = 1; }
    }
    if (phase === 'ai') { aiTimer -= dt; if (aiTimer <= 0) aiThrow(); }
    if (phase === 'slide') {
      physics(dt);
      if (active?.live) stoneTrail.push(active.x, active.z);
      if (audio?._rumble && active) {
        const sp = Math.hypot(active.vx, active.vz);
        audio._rumble.gain.value = muted ? 0 : Math.min(0.16, sp * 0.022);
        audio._filt.frequency.value = 300 + sp * 130;
      }
      if (allStopped()) { slideRest += dt; if (slideRest > 0.85) { slideRest = 0; finishSlide(); } }
      else slideRest = 0;
    }
  }
  $('powerFill').style.height = (phase === 'charge' ? power * 100 : 0) + '%';
  // aim guide
  const showAim = phase === 'aim' || phase === 'charge';
  aimLine.visible = showAim; aimRing.visible = showAim;
  if (showAim) {
    const pts = predictedPath(), attr = aimLine.geometry.getAttribute('position');
    for (let i = 0; i < 90; i++) {
      const p = pts[Math.min(i, pts.length - 1)] || [0, HACK_Z];
      attr.setXYZ(i, p[0], 0.03, p[1]);
    }
    attr.needsUpdate = true;
    const endPt = pts[pts.length - 1] || [0, 0];
    aimRing.position.x = endPt[0]; aimRing.position.z = endPt[1];
    const pulse = 1 + Math.sin(t * 5) * 0.12; aimRing.scale.set(pulse, pulse, 1);
  }
  for (const s of stones) {
    s.mesh.position.set(s.x, 0, s.z);
    if (s.thrown && (s.vx || s.vz)) s.mesh.rotation.y += s.spin * dt * 1.4;
  }
  // spray particles
  for (let i = 0; i < SPRAY_N; i++) {
    if (sprayPos[i * 3 + 1] <= -1) continue;
    sprayVel[i * 3 + 1] -= 5.5 * dt;
    sprayPos[i * 3] += sprayVel[i * 3] * dt;
    sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
    sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
    if (sprayPos[i * 3 + 1] < 0) sprayPos[i * 3 + 1] = -2;
  }
  sprayGeo.getAttribute('position').needsUpdate = true;
  poseThrower(t); poseSweepers(t); updateCamera(dt, t);
  renderer.render(scene, camera);
}
frame();
