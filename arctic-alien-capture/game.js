'use strict';

// ══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ══════════════════════════════════════════════════════════════════════════════
const TERRAIN_SIZE   = 200;
const TERRAIN_SEGS   = 80;
const ALIEN_COUNT_A  = 5;   // Type-A: passive, flees player
const ALIEN_COUNT_B  = 5;   // Type-B: aggressive, chases player
const TOTAL_ALIENS   = ALIEN_COUNT_A + ALIEN_COUNT_B;
const CAPTURE_RANGE  = 15;  // metres
const PLAYER_SPEED   = 9;
const SPRINT_MUL     = 1.85;
const JUMP_VEL       = 11;
const GRAVITY        = -28;
const CAMERA_DIST    = 7.5;
const SNOW_COUNT     = 3500;

const SPD_WANDER = 2.8;
const SPD_FLEE   = 6.2;
const SPD_CHASE  = 5.0;
const FREEZE_SEC = 5.0;  // seconds alien stays frozen before thawing

// ══════════════════════════════════════════════════════════════════════════════
// RENDERER & SCENE
// ══════════════════════════════════════════════════════════════════════════════
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
document.getElementById('canvas-container').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x7aaacc, 0.013);
scene.background = new THREE.Color(0x5588aa);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ══════════════════════════════════════════════════════════════════════════════
// LIGHTING  — arctic low-sun + aurora fills
// ══════════════════════════════════════════════════════════════════════════════
scene.add(new THREE.AmbientLight(0x556688, 0.75));

const sun = new THREE.DirectionalLight(0xffeedd, 0.85);
sun.position.set(80, 55, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near   = 1;
sun.shadow.camera.far    = 400;
sun.shadow.camera.left   = sun.shadow.camera.bottom = -130;
sun.shadow.camera.right  = sun.shadow.camera.top    =  130;
scene.add(sun);

const aurora0 = new THREE.PointLight(0x00ff88, 0.5, 350);
aurora0.position.set(-60, 80, -80);
scene.add(aurora0);

const aurora1 = new THREE.PointLight(0x8844ff, 0.4, 350);
aurora1.position.set( 70, 90, -60);
scene.add(aurora1);

// ══════════════════════════════════════════════════════════════════════════════
// TERRAIN  — mathematically-defined snow hills, no external heightmap needed
// ══════════════════════════════════════════════════════════════════════════════
function terrainH(x, z) {
  const d = Math.hypot(x, z);
  if (d < 12) return 0;                       // flat spawn zone at centre
  let h = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 2.5
        + Math.sin(x * 0.04 + 0.5) * Math.sin(z * 0.06) * 4.0
        + Math.sin(x * 0.15) * Math.sin(z * 0.13) * 1.2;
  h = Math.max(0, h);
  if (d > 78) h += (d - 78) * 0.28;          // wall of mountains at edges
  return h;
}

const tGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGS, TERRAIN_SEGS);
tGeo.rotateX(-Math.PI / 2);
const tPos = tGeo.attributes.position;
for (let i = 0; i < tPos.count; i++) {
  tPos.setY(i, terrainH(tPos.getX(i), tPos.getZ(i)));
}
tGeo.computeVertexNormals();

const terrainMesh = new THREE.Mesh(tGeo, new THREE.MeshLambertMaterial({ color: 0xddeeff }));
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

// ══════════════════════════════════════════════════════════════════════════════
// ICE FORMATIONS  — procedural scenery (no textures required)
// ══════════════════════════════════════════════════════════════════════════════
const iceShades = [0xaaccdd, 0xbbddee, 0x99bbcc, 0xc8e4f0];
const iceGeoPool = [
  () => new THREE.DodecahedronGeometry(1, 0),
  () => new THREE.ConeGeometry(0.6, 2.0, 5),
  () => new THREE.OctahedronGeometry(1, 0),
];
for (let i = 0; i < 90; i++) {
  const ang  = Math.random() * Math.PI * 2;
  const dist = 16 + Math.random() * 74;
  const x = Math.cos(ang) * dist;
  const z = Math.sin(ang) * dist;
  const s = 0.4 + Math.random() * 2.8;
  const geo = iceGeoPool[Math.floor(Math.random() * iceGeoPool.length)]();
  geo.scale(s, s * (0.7 + Math.random() * 1.1), s);
  const mat = new THREE.MeshLambertMaterial({ color: iceShades[Math.floor(Math.random() * iceShades.length)] });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, terrainH(x, z) + s * 0.35, z);
  mesh.rotation.set(Math.random() * 0.25, Math.random() * Math.PI * 2, Math.random() * 0.25);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

// Frozen lake (flat blue circle at centre for visual grounding)
const lakeGeo = new THREE.CircleGeometry(10, 32);
lakeGeo.rotateX(-Math.PI / 2);
const lakeMesh = new THREE.Mesh(lakeGeo, new THREE.MeshLambertMaterial({ color: 0x99ccdd, transparent: true, opacity: 0.7 }));
lakeMesh.position.y = 0.02;
scene.add(lakeMesh);

// ══════════════════════════════════════════════════════════════════════════════
// SNOW PARTICLES
// ══════════════════════════════════════════════════════════════════════════════
const snowBuf = new Float32Array(SNOW_COUNT * 3);
const snowSpd = new Float32Array(SNOW_COUNT);
for (let i = 0; i < SNOW_COUNT; i++) {
  snowBuf[i * 3]     = (Math.random() - 0.5) * 120;
  snowBuf[i * 3 + 1] = Math.random() * 50;
  snowBuf[i * 3 + 2] = (Math.random() - 0.5) * 120;
  snowSpd[i] = 0.4 + Math.random() * 0.9;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowBuf, 3));
const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 0.13, transparent: true, opacity: 0.72, sizeAttenuation: true,
}));
scene.add(snowPts);

// ══════════════════════════════════════════════════════════════════════════════
// PLAYER
// ══════════════════════════════════════════════════════════════════════════════
const player = new THREE.Group();
scene.add(player);

// Suit body
const pBodyMat = new THREE.MeshLambertMaterial({ color: 0x142850 });
const pBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.2, 4, 8), pBodyMat);
pBody.position.y = 1.0;
pBody.castShadow = true;
player.add(pBody);

// Helmet
const pHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), new THREE.MeshLambertMaterial({ color: 0x1a3a70 }));
pHelmet.position.y = 2.15;
pHelmet.castShadow = true;
player.add(pHelmet);

// Visor (tinted glass)
const pVisor = new THREE.Mesh(
  new THREE.SphereGeometry(0.40, 10, 8, 0, Math.PI, 0.05, Math.PI * 0.55),
  new THREE.MeshLambertMaterial({ color: 0x66aaff, transparent: true, opacity: 0.35 })
);
pVisor.position.y = 2.15;
pVisor.rotation.x = 0.35;
player.add(pVisor);

// Backpack
const pPack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.22), new THREE.MeshLambertMaterial({ color: 0x0d1f40 }));
pPack.position.set(0, 1.1, 0.35);
player.add(pPack);

// Cryo-gun group — referenced for beam origin
const gunGrp = new THREE.Group();
const gunBarrel = new THREE.Mesh(
  new THREE.CylinderGeometry(0.045, 0.065, 0.95, 6),
  new THREE.MeshLambertMaterial({ color: 0x00bbee })
);
gunBarrel.rotation.z = Math.PI / 2;
gunBarrel.position.x = 0.48;
const gunBody = new THREE.Mesh(
  new THREE.BoxGeometry(0.18, 0.13, 0.28),
  new THREE.MeshLambertMaterial({ color: 0x1a3a70 })
);
gunBody.position.set(0.30, -0.04, 0);
const gunGlow = new THREE.Mesh(
  new THREE.SphereGeometry(0.055, 6, 6),
  new THREE.MeshBasicMaterial({ color: 0x00ffee })
);
gunGlow.position.set(0.93, 0, 0);
gunGrp.add(gunBarrel, gunBody, gunGlow);
gunGrp.position.set(0.55, 1.35, -0.2);
player.add(gunGrp);

// Player physics
const pVel = new THREE.Vector3();
let pOnGround = false;

// ══════════════════════════════════════════════════════════════════════════════
// CAMERA STATE
// ══════════════════════════════════════════════════════════════════════════════
let camYaw   = 0;
let camPitch = 0.42;

// ══════════════════════════════════════════════════════════════════════════════
// INPUT
// ══════════════════════════════════════════════════════════════════════════════
const keys = new Set();
let mouseDX = 0, mouseDY = 0;
let fireQueued   = false;
let pointerLocked = false;
let gameStarted   = false;

document.addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
});
document.addEventListener('keyup', e => keys.delete(e.code));

document.addEventListener('mousemove', e => {
  if (!pointerLocked) return;
  mouseDX += e.movementX;
  mouseDY += e.movementY;
});

document.addEventListener('mousedown', e => {
  if (e.button === 0 && pointerLocked) fireQueued = true;
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (pointerLocked && !gameStarted) {
    gameStarted = true;
    document.getElementById('startScreen').style.display = 'none';
  }
});

document.getElementById('startScreen').addEventListener('click', () => {
  renderer.domElement.requestPointerLock();
});

// ══════════════════════════════════════════════════════════════════════════════
// TEXTURE LOADER  — loads image or falls back to a painted canvas portrait
// ══════════════════════════════════════════════════════════════════════════════
function loadTex(url, fallbackColor, label) {
  return new Promise(resolve => {
    new THREE.TextureLoader().load(
      url,
      tex => {
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      () => {
        // Fallback: draw a simple coloured portrait placeholder
        const c   = document.createElement('canvas');
        c.width   = 256;
        c.height  = 256;
        const ctx = c.getContext('2d');

        // Background gradient
        const bg = ctx.createLinearGradient(0, 0, 0, 256);
        bg.addColorStop(0, '#0a1a3a');
        bg.addColorStop(1, '#050d1e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 256, 256);

        // Face silhouette
        ctx.fillStyle = fallbackColor;
        ctx.beginPath();
        ctx.ellipse(128, 105, 62, 75, 0, 0, Math.PI * 2);
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(104, 95, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(152, 95, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1155ff';
        ctx.beginPath(); ctx.arc(104, 95, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(152, 95, 6, 0, Math.PI * 2); ctx.fill();

        // Label
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 128, 200);
        ctx.font = '12px sans-serif';
        ctx.fillStyle = 'rgba(255,100,100,0.8)';
        ctx.fillText('Place alien_' + label.replace('TYPE-','').toLowerCase() + '.jpg', 128, 220);
        ctx.fillText('in /assets/ folder', 128, 236);

        resolve(new THREE.CanvasTexture(c));
      }
    );
  });
}

// ══════════════════════════════════════════════════════════════════════════════
// ALIEN FACTORY
// Alien head = BoxGeometry so one face (index 4 = +Z = "front") gets the
// face texture directly.  Rotation via atan2(dx,dz) keeps that face forward.
// ══════════════════════════════════════════════════════════════════════════════
const aliens = [];

function makeAlien(type, faceTex) {
  const isA       = type === 'A';
  const bodyColor = isA ? 0x2255bb : 0xbb4411;
  const glowColor = isA ? 0x44aaff : 0xff7722;

  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: bodyColor });

  // ── Torso ──
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.85, 4, 8), mat);
  torso.position.y = 0.82;
  torso.castShadow = true;
  g.add(torso);

  // ── Arms ──
  [-1, 1].forEach(s => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.55, 4, 6), mat);
    arm.position.set(s * 0.47, 0.88, 0);
    arm.rotation.z = s * 0.5;
    arm.castShadow = true;
    g.add(arm);
  });

  // ── Legs ──
  [-1, 1].forEach(s => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.48, 4, 6), mat);
    leg.position.set(s * 0.17, 0.24, 0);
    leg.castShadow = true;
    g.add(leg);
  });

  // ── Head (Box) — face texture mapped to +Z face (index 4) ──
  const HS = 0.60;  // head size
  // Material array: [+X, -X, +Y, -Y, +Z(FACE), -Z]
  const headMats = [
    new THREE.MeshLambertMaterial({ color: bodyColor }),  // right
    new THREE.MeshLambertMaterial({ color: bodyColor }),  // left
    new THREE.MeshLambertMaterial({ color: bodyColor }),  // top
    new THREE.MeshLambertMaterial({ color: bodyColor }),  // bottom
    new THREE.MeshLambertMaterial({ map: faceTex }),      // FRONT — image here
    new THREE.MeshLambertMaterial({ color: bodyColor }),  // back
  ];
  const head = new THREE.Mesh(new THREE.BoxGeometry(HS, HS, HS), headMats);
  head.position.y = 1.72;
  head.castShadow = true;
  g.add(head);

  // ── Eye glow (sit just in front of the head face) ──
  const eyeMat = new THREE.MeshBasicMaterial({ color: glowColor });
  [-0.13, 0.13].forEach(ox => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), eyeMat);
    eye.position.set(ox, 1.80, 0.33);
    g.add(eye);
  });

  // ── Antennae ──
  const antMat = new THREE.MeshLambertMaterial({ color: glowColor });
  [-0.14, 0.14].forEach(ox => {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 4), antMat);
    stick.position.set(ox, 2.08, 0);
    g.add(stick);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 4), new THREE.MeshBasicMaterial({ color: glowColor }));
    ball.position.set(ox, 2.29, 0);
    g.add(ball);
  });

  // ── Orbit ring (spins, gives alien a sci-fi look) ──
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.032, 6, 24),
    new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.55 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  g.add(ring);

  // ── Freeze shell (wireframe sphere, hidden until frozen) ──
  const freeze = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 9, 9),
    new THREE.MeshBasicMaterial({ color: 0x88eeff, transparent: true, opacity: 0, wireframe: true })
  );
  freeze.position.y = 0.82;
  g.add(freeze);

  // ── Random spawn outside the centre spawn zone ──
  let sx = 0, sz = 0, attempts = 0;
  do {
    const ang = Math.random() * Math.PI * 2;
    const r   = 20 + Math.random() * 60;
    sx = Math.cos(ang) * r;
    sz = Math.sin(ang) * r;
  } while (Math.hypot(sx, sz) < 14 && ++attempts < 40);

  g.position.set(sx, terrainH(sx, sz), sz);
  scene.add(g);

  const alien = {
    group: g,
    head,
    ring,
    freeze,
    type,
    state: 'wander',   // wander | flee | chase | frozen | captured
    captured: false,
    wanderTarget: new THREE.Vector3(),
    wanderTimer:  0,
    freezeTimer:  0,
    bobOffset:    Math.random() * Math.PI * 2,
  };
  newWanderTarget(alien);
  aliens.push(alien);
}

function newWanderTarget(a) {
  const p   = a.group.position;
  const ang = Math.random() * Math.PI * 2;
  const r   = 10 + Math.random() * 22;
  a.wanderTarget.set(
    THREE.MathUtils.clamp(p.x + Math.cos(ang) * r, -82, 82),
    0,
    THREE.MathUtils.clamp(p.z + Math.sin(ang) * r, -82, 82)
  );
  a.wanderTimer = 4 + Math.random() * 6;
}

// ══════════════════════════════════════════════════════════════════════════════
// CAPTURE BEAM MECHANIC
// ══════════════════════════════════════════════════════════════════════════════
let beamMesh  = null;
let beamTimer = 0;
const raycaster = new THREE.Raycaster();

function fireCapture() {
  // Remove old beam line
  if (beamMesh) { scene.remove(beamMesh); beamMesh = null; }

  // Cast ray from screen centre
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

  // Collect all alien mesh objects as ray targets
  const targets = [];
  for (const a of aliens) {
    if (a.state !== 'captured') {
      a.group.traverse(o => { if (o.isMesh) targets.push(o); });
    }
  }

  const hits = raycaster.intersectObjects(targets, false);

  // Beam tip in world space (front of gun barrel)
  const gunTip = new THREE.Vector3();
  gunGlow.getWorldPosition(gunTip);

  const beamEnd = hits.length > 0
    ? hits[0].point.clone()
    : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, CAPTURE_RANGE + 3);

  // Render the cryo beam line
  beamMesh = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([gunTip, beamEnd]),
    new THREE.LineBasicMaterial({ color: 0x00ffcc })
  );
  scene.add(beamMesh);
  beamTimer = 0.22;

  // Screen flash
  const flash = document.getElementById('beamFlash');
  flash.style.opacity = '1';
  setTimeout(() => { flash.style.opacity = '0'; }, 75);

  if (!hits.length) return;

  // Identify which alien was hit
  let hitAlien = null;
  outer: for (const a of aliens) {
    if (a.state === 'captured') continue;
    const meshes = [];
    a.group.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) {
      if (m === hits[0].object) { hitAlien = a; break outer; }
    }
  }
  if (!hitAlien) return;

  // Range check
  const dist = player.position.distanceTo(hitAlien.group.position);
  if (dist > CAPTURE_RANGE) {
    showMsg('warn', `OUT OF RANGE  (${dist.toFixed(1)} m  /  max ${CAPTURE_RANGE} m)`);
    return;
  }

  if (hitAlien.state === 'frozen') {
    // Second hit while frozen → CAPTURE
    hitAlien.state    = 'captured';
    hitAlien.captured = true;
    scene.remove(hitAlien.group);

    if (hitAlien.type === 'A') {
      capturedA++;
      document.getElementById('invA').textContent = capturedA;
    } else {
      capturedB++;
      document.getElementById('invB').textContent = capturedB;
    }

    showMsg('cap', `CAPTURED!  Alien Type-${hitAlien.type} secured.`);
    updateHUD();
    checkWin();

  } else {
    // First hit → FREEZE
    hitAlien.state       = 'frozen';
    hitAlien.freezeTimer = FREEZE_SEC;
    showMsg('cap', `FROZEN!  Shoot again to capture.`);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// HUD & WIN
// ══════════════════════════════════════════════════════════════════════════════
let capturedA = 0, capturedB = 0;
let gameWon   = false;

function updateHUD() {
  const total    = TOTAL_ALIENS;
  const captured = capturedA + capturedB;
  document.getElementById('capturedCount').textContent  = captured;
  document.getElementById('targetCount').textContent    = total;
  document.getElementById('remainingCount').textContent = aliens.filter(a => !a.captured).length;
  document.getElementById('invA').textContent = capturedA;
  document.getElementById('invB').textContent = capturedB;
}

function checkWin() {
  if (capturedA + capturedB < TOTAL_ALIENS) return;
  gameWon = true;
  const ws = document.getElementById('winScreen');
  ws.style.display = 'flex';
  document.getElementById('finalScore').textContent =
    `Type-A: ${capturedA}   |   Type-B: ${capturedB}   |   Total: ${capturedA + capturedB}`;
  if (document.pointerLockElement) document.exitPointerLock();
}

function showMsg(type, text) {
  const el = document.getElementById(type === 'warn' ? 'warningMsg' : 'captureMsg');
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = '0'; }, type === 'warn' ? 2200 : 2600);
}

// ══════════════════════════════════════════════════════════════════════════════
// UPDATE — PLAYER
// ══════════════════════════════════════════════════════════════════════════════
function updatePlayer(dt) {
  // Mouse look (pointer lock deltas)
  if (pointerLocked) {
    camYaw   -= mouseDX * 0.0022;
    camPitch -= mouseDY * 0.0022;
    camPitch  = THREE.MathUtils.clamp(camPitch, -0.08, 1.35);
    mouseDX = mouseDY = 0;
  }

  // Movement directions relative to camera yaw
  // forward = camera look direction projected to XZ plane
  const fwd   = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  const right = new THREE.Vector3( Math.cos(camYaw), 0, -Math.sin(camYaw));
  const move  = new THREE.Vector3();

  if (keys.has('KeyW') || keys.has('ArrowUp'))    move.add(fwd);
  if (keys.has('KeyS') || keys.has('ArrowDown'))  move.sub(fwd);
  if (keys.has('KeyA') || keys.has('ArrowLeft'))  move.sub(right);
  if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);

  const spd = PLAYER_SPEED * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? SPRINT_MUL : 1.0);

  if (move.lengthSq() > 0) {
    move.normalize();
    pVel.x = move.x * spd;
    pVel.z = move.z * spd;
    // Face the direction of travel
    player.rotation.y = Math.atan2(move.x, move.z);
  } else {
    pVel.x *= 0.72;
    pVel.z *= 0.72;
  }

  // Jump
  if (keys.has('Space') && pOnGround) {
    pVel.y = JUMP_VEL;
    pOnGround = false;
  }

  // Gravity
  pVel.y += GRAVITY * dt;

  // Integrate position
  player.position.x += pVel.x * dt;
  player.position.y += pVel.y * dt;
  player.position.z += pVel.z * dt;

  // Terrain collision
  const gh = terrainH(player.position.x, player.position.z);
  if (player.position.y <= gh) {
    player.position.y = gh;
    pVel.y   = 0;
    pOnGround = true;
  } else {
    pOnGround = false;
  }

  // World bounds
  player.position.x = THREE.MathUtils.clamp(player.position.x, -88, 88);
  player.position.z = THREE.MathUtils.clamp(player.position.z, -88, 88);

  // Third-person camera orbit
  // Camera sits behind/above the player at (camYaw, camPitch) spherical coords
  const lookAt = player.position.clone();
  lookAt.y += 1.5;
  camera.position.set(
    lookAt.x + Math.sin(camYaw) * Math.cos(camPitch) * CAMERA_DIST,
    lookAt.y + Math.sin(camPitch) * CAMERA_DIST,
    lookAt.z + Math.cos(camYaw) * Math.cos(camPitch) * CAMERA_DIST
  );
  camera.lookAt(lookAt);
}

// ══════════════════════════════════════════════════════════════════════════════
// UPDATE — ALIENS
// ══════════════════════════════════════════════════════════════════════════════
function updateAliens(dt) {
  const pp  = player.position;
  const now = performance.now() * 0.001;

  // Build nearest-alien UI list
  const radarLines = [];

  for (const a of aliens) {
    if (a.state === 'captured') continue;

    const ap   = a.group.position;
    const dist = ap.distanceTo(pp);

    // Radar entry
    const label    = `Type-${a.type}`;
    const stateStr = a.state === 'frozen' ? ' [FROZEN]' : '';
    radarLines.push({ dist, str: `${label} — ${dist.toFixed(0)}m${stateStr}`, close: dist < 12 });

    // Ring spin
    a.ring.rotation.z += dt * 1.9;

    // ── FROZEN state ──
    if (a.state === 'frozen') {
      a.freezeTimer -= dt;
      a.freeze.material.opacity = 0.12 + Math.abs(Math.sin(now * 5)) * 0.28;
      if (a.freezeTimer <= 0) {
        a.state = 'wander';
        a.freeze.material.opacity = 0;
        showMsg('warn', `Alien Type-${a.type} THAWED — too slow!`);
      }
      continue;
    }
    // Freeze shell hidden when not frozen
    a.freeze.material.opacity = 0;

    // ── State decision ──
    if (a.type === 'A') {
      // Passive: flee when player within detection radius
      a.state = dist < 22 ? 'flee' : 'wander';
    } else {
      // Aggressive: chase when player within aggro radius
      a.state = dist < 28 ? 'chase' : 'wander';
    }

    // ── Movement ──
    const dir = new THREE.Vector3();

    if (a.state === 'flee') {
      // Run directly away from player
      dir.subVectors(ap, pp).setY(0).normalize();
      ap.addScaledVector(dir, SPD_FLEE * dt);

    } else if (a.state === 'chase') {
      // Run directly toward player
      dir.subVectors(pp, ap).setY(0).normalize();
      ap.addScaledVector(dir, SPD_CHASE * dt);
      // Contact warning
      if (dist < 1.6) showMsg('warn', '⚠ ALIEN CONTACT!');

    } else {
      // Wander to a random target
      a.wanderTimer -= dt;
      if (a.wanderTimer <= 0) newWanderTarget(a);
      dir.copy(a.wanderTarget).setY(ap.y).sub(ap);
      if (dir.lengthSq() > 0.25) {
        dir.setY(0).normalize();
        ap.addScaledVector(dir, SPD_WANDER * dt);
      } else {
        newWanderTarget(a);
      }
    }

    // Terrain follow
    ap.y = terrainH(ap.x, ap.z);
    ap.x = THREE.MathUtils.clamp(ap.x, -88, 88);
    ap.z = THREE.MathUtils.clamp(ap.z, -88, 88);

    // Face direction of travel
    if (dir.lengthSq() > 0.0001) {
      a.group.rotation.y = Math.atan2(dir.x, dir.z);
    }

    // Head bob
    a.head.position.y = 1.72 + Math.sin(now * 2.8 + a.bobOffset) * 0.065;
  }

  // Update radar UI (show 3 nearest)
  radarLines.sort((x, y) => x.dist - y.dist);
  const radarEl = document.getElementById('alienRadar');
  radarEl.innerHTML = radarLines.slice(0, 4).map(r =>
    `<div class="radar-entry${r.close ? ' close' : ''}">${r.str}</div>`
  ).join('');
}

// ══════════════════════════════════════════════════════════════════════════════
// UPDATE — SNOW
// ══════════════════════════════════════════════════════════════════════════════
function updateSnow(dt) {
  const pos = snowGeo.attributes.position;
  const cp  = camera.position;
  const t   = performance.now() * 0.001;

  for (let i = 0; i < SNOW_COUNT; i++) {
    // Fall
    pos.array[i * 3 + 1] -= snowSpd[i] * dt;
    // Lateral drift
    pos.array[i * 3]     += Math.sin(t * 0.25 + i * 0.55) * 0.009;

    // Respawn above camera when flake drops below view
    if (pos.array[i * 3 + 1] < cp.y - 14) {
      pos.array[i * 3]     = cp.x + (Math.random() - 0.5) * 110;
      pos.array[i * 3 + 1] = cp.y + 40;
      pos.array[i * 3 + 2] = cp.z + (Math.random() - 0.5) * 110;
    }
  }
  pos.needsUpdate = true;
}

// ══════════════════════════════════════════════════════════════════════════════
// UPDATE — AURORA LIGHTS
// ══════════════════════════════════════════════════════════════════════════════
function updateAurora(t) {
  aurora0.intensity = 0.40 + Math.sin(t * 0.38) * 0.22;
  aurora1.intensity = 0.28 + Math.cos(t * 0.27) * 0.16;
  aurora0.position.x = Math.sin(t * 0.07) * 75;
  aurora1.position.z = Math.cos(t * 0.11) * 70;
}

// ══════════════════════════════════════════════════════════════════════════════
// UPDATE — BEAM
// ══════════════════════════════════════════════════════════════════════════════
function updateBeam(dt) {
  if (!beamMesh) return;
  beamTimer -= dt;
  if (beamTimer <= 0) { scene.remove(beamMesh); beamMesh = null; }
}

// ══════════════════════════════════════════════════════════════════════════════
// GAME LOOP
// ══════════════════════════════════════════════════════════════════════════════
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t  = clock.getElapsedTime();

  if (gameStarted && !gameWon) {
    updatePlayer(dt);
    updateAliens(dt);
    updateSnow(dt);
    updateBeam(dt);
    updateAurora(t);

    if (fireQueued) {
      fireQueued = false;
      fireCapture();
    }
  }

  renderer.render(scene, camera);
}

// ══════════════════════════════════════════════════════════════════════════════
// INIT  — load textures then start game
// ══════════════════════════════════════════════════════════════════════════════
async function init() {
  // Load face textures from assets/ folder.
  // alien_a.jpg → Type-A (passive, blue tint)  = Image 1 (white-hair character)
  // alien_b.jpg → Type-B (hostile, orange tint) = Image 2 (blonde character)
  const [texA, texB] = await Promise.all([
    loadTex('assets/alien_a.jpg', '#3344aa', 'TYPE-A'),
    loadTex('assets/alien_b.jpg', '#aa4411', 'TYPE-B'),
  ]);

  for (let i = 0; i < ALIEN_COUNT_A; i++) makeAlien('A', texA);
  for (let i = 0; i < ALIEN_COUNT_B; i++) makeAlien('B', texB);

  updateHUD();
  animate();
}

init();
