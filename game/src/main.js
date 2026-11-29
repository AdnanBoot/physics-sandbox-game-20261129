import { PhysicsWorld } from './engine.js';
import { SceneManager, MATERIAL_ORDER } from './scene.js';
import { FXManager } from './fx.js';
import { renderWorld } from './render.js';
import { runShotScene } from './shots.js';

const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');

const world = new PhysicsWorld(1280, 720, 684);
const scene = new SceneManager(world);
const fx = new FXManager();

const uiState = {
  tool: 'box',
  material: 'wood',
  paused: false,
  slowMo: false,
  mouse: { x: 640, y: 360, down: false },
  plankStart: null,
  grabBody: null,
  grabLocal: { x: 0, y: 0 },
  ropeAnchor: null,
  rainTimer: 0,
  keys: new Set(),
  pendingBlasts: [],
};

// Expose for deterministic shot staging & testing
window.__TOPPLEWORKS__ = { world, scene, fx, uiState };

function triggerBlast(x, y, radius = 210, strength = 1550) {
  fx.spawnExplosion(x, y, radius);
  const impacted = world.applyExplosion(x, y, radius, strength);
  if (strength > scene.stats.biggestBlast) {
    scene.stats.biggestBlast = strength;
  }
  for (const item of impacted) {
    const b = item.body;
    if (b.isTNT && !b.exploded && item.dist < radius * 0.9) {
      b.exploded = true;
      uiState.pendingBlasts.push({
        delay: 0.06 + (item.dist / radius) * 0.08,
        x: b.x,
        y: b.y,
        body: b,
      });
    }
  }
}

world.onImpact = (A, B, impulse, contact) => {
  if (impulse > 160 && fx.particles.length < 240) {
    fx.spawnDust(contact.x, contact.y, Math.min(6, Math.floor(impulse / 180)), '#d6c5a9');
    fx.playImpact(impulse);
  }
  if (impulse > 310) {
    for (const b of [A, B]) {
      if (b && b.isTNT && !b.exploded) {
        b.exploded = true;
        uiState.pendingBlasts.push({ delay: 0.02, x: b.x, y: b.y, body: b });
      }
    }
  }
};

function stepSimulation(dt) {
  // Cart drive controls
  const driveDir = (uiState.keys.has('KeyD') || uiState.keys.has('ArrowRight') ? 1 : 0) -
                   (uiState.keys.has('KeyA') || uiState.keys.has('ArrowLeft') ? 1 : 0);
  if (driveDir !== 0) {
    for (const w of scene.cartWheels) {
      if (world.bodies.includes(w)) {
        world.wakeBody(w);
        w.omega += driveDir * 24 * dt;
        w.omega = Math.max(-22, Math.min(22, w.omega));
      }
    }
  }

  // Spring grab
  if (uiState.grabBody) {
    const b = uiState.grabBody;
    if (!world.bodies.includes(b)) {
      uiState.grabBody = null;
    } else {
      world.wakeBody(b);
      const wp = world.localToWorld(b, uiState.grabLocal);
      const dx = uiState.mouse.x - wp.x;
      const dy = uiState.mouse.y - wp.y;
      const force = 18;
      b.vx = b.vx * 0.85 + dx * force;
      b.vy = b.vy * 0.85 + dy * force;
      const rx = wp.x - b.x;
      const ry = wp.y - b.y;
      b.omega = b.omega * 0.85 + (rx * dy - ry * dx) * 0.004;
    }
  }

  // Shape rain while holding mouse
  if (uiState.tool === 'rain' && uiState.mouse.down && !uiState.paused) {
    uiState.rainTimer -= dt;
    if (uiState.rainTimer <= 0) {
      uiState.rainTimer = 0.065;
      const rx = uiState.mouse.x + (fx.rand() - 0.5) * 140;
      const ry = Math.max(85, uiState.mouse.y + (fx.rand() - 0.5) * 30);
      const mat = MATERIAL_ORDER[Math.floor(fx.rand() * 4)]; // wood, steel, rubber, ice
      if (fx.rand() < 0.45) {
        scene.spawnBall(rx, ry, 13 + fx.rand() * 10, mat);
      } else {
        scene.spawnBox(rx, ry, 24 + fx.rand() * 18, 22 + fx.rand() * 18, mat, fx.rand() * Math.PI);
      }
      fx.playSpawn();
    }
  }

  // Pending TNT chain blasts
  for (let i = uiState.pendingBlasts.length - 1; i >= 0; i--) {
    const pb = uiState.pendingBlasts[i];
    pb.delay -= dt;
    if (pb.delay <= 0) {
      uiState.pendingBlasts.splice(i, 1);
      const bx = pb.body && world.bodies.includes(pb.body) ? pb.body.x : pb.x;
      const by = pb.body && world.bodies.includes(pb.body) ? pb.body.y : pb.y;
      if (pb.body && world.bodies.includes(pb.body)) world.removeBody(pb.body);
      triggerBlast(bx, by, 225, 1750);
    }
  }

  world.step(dt);
  fx.step(dt);

  // Check star floor goal
  let newlyCollected = false;
  for (const b of world.bodies) {
    if (b.isStar && !b.starCollected) {
      if (b.y >= world.floorY - b.r - 8) {
        b.starCollected = true;
        newlyCollected = true;
        fx.spawnDust(b.x, b.y, 12, '#ffd43b');
      }
    }
  }
  if (newlyCollected) {
    const wasWon = scene.stats.allStarsWon;
    scene.countStars();
    if (!wasWon && scene.stats.allStarsWon) {
      fx.spawnConfetti(world.width);
    }
  }
}

function updateHUD() {
  document.getElementById('hud-stars').textContent = `${scene.stats.starsDown}/${scene.stats.starsTotal}`;
  document.getElementById('hud-bodies').textContent = String(world.bodies.length);
  const score = scene.stats.starsDown * 500 + scene.stats.bodiesSpawned * 10 + Math.round(scene.stats.biggestBlast * 0.1);
  document.getElementById('hud-score').textContent = String(score);
}

function setTool(tool) {
  uiState.tool = tool;
  uiState.plankStart = null;
  uiState.ropeAnchor = null;
  uiState.grabBody = null;
  document.querySelectorAll('.tb-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
}

function setMaterial(mat) {
  uiState.material = mat;
  document.querySelectorAll('.mat-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mat === mat);
  });
}

function toCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * world.width,
    y: ((e.clientY - rect.top) / rect.height) * world.height,
  };
}

// Mouse / Pointer events
canvas.addEventListener('pointerdown', (e) => {
  fx.unlockAudio();
  document.getElementById('start-overlay').classList.add('hidden');
  const pos = toCanvasCoords(e);
  uiState.mouse.x = pos.x;
  uiState.mouse.y = pos.y;
  uiState.mouse.down = true;

  if (uiState.tool === 'box') {
    scene.spawnBox(pos.x, pos.y, 44, 44, uiState.material);
    fx.playSpawn();
  } else if (uiState.tool === 'ball') {
    scene.spawnBall(pos.x, pos.y, 22, uiState.material);
    fx.playSpawn();
  } else if (uiState.tool === 'beam') {
    uiState.plankStart = { x: pos.x, y: pos.y };
  } else if (uiState.tool === 'grab') {
    const b = world.queryPoint(pos.x, pos.y);
    if (b && !b.isStatic) {
      uiState.grabBody = b;
      uiState.grabLocal = world.worldToLocal(b, pos.x, pos.y);
      world.wakeBody(b);
    }
  } else if (uiState.tool === 'bomb') {
    triggerBlast(pos.x, pos.y, 220, 1650);
  } else if (uiState.tool === 'rope') {
    const b = world.queryPoint(pos.x, pos.y);
    if (!uiState.ropeAnchor) {
      uiState.ropeAnchor = b
        ? { body: b, local: world.worldToLocal(b, pos.x, pos.y) }
        : { body: null, world: { x: pos.x, y: pos.y } };
    } else {
      const a = uiState.ropeAnchor;
      const pA = a.body ? world.localToWorld(a.body, a.local) : a.world;
      const len = Math.max(24, Math.hypot(pos.x - pA.x, pos.y - pA.y));
      if (b && b !== a.body) {
        world.addJoint({
          bodyA: a.body,
          bodyB: b,
          worldA: a.world,
          localA: a.local,
          localB: world.worldToLocal(b, pos.x, pos.y),
          restLength: len,
          stiffness: 0.9,
          isRope: true,
          color: '#fbbf24',
          thickness: 3,
        });
      } else if (!b && a.body) {
        world.addJoint({
          bodyA: a.body,
          bodyB: null,
          localA: a.local,
          worldB: { x: pos.x, y: pos.y },
          restLength: len,
          stiffness: 0.9,
          isRope: true,
          color: '#fbbf24',
          thickness: 3,
        });
      }
      uiState.ropeAnchor = null;
      fx.playSpawn();
    }
  } else if (uiState.tool === 'erase') {
    const b = world.queryPoint(pos.x, pos.y);
    if (b) {
      world.removeBody(b);
      scene.countStars();
      fx.spawnDust(pos.x, pos.y, 6, '#94a3b8');
    }
  }
});

window.addEventListener('pointermove', (e) => {
  const pos = toCanvasCoords(e);
  uiState.mouse.x = pos.x;
  uiState.mouse.y = pos.y;
  if (uiState.tool === 'erase' && uiState.mouse.down) {
    const b = world.queryPoint(pos.x, pos.y);
    if (b) {
      world.removeBody(b);
      scene.countStars();
    }
  }
});

window.addEventListener('pointerup', (e) => {
  uiState.mouse.down = false;
  if (uiState.tool === 'beam' && uiState.plankStart) {
    const pos = toCanvasCoords(e);
    const s = uiState.plankStart;
    const dx = pos.x - s.x;
    const dy = pos.y - s.y;
    const len = Math.max(36, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    scene.spawnBox((s.x + pos.x) * 0.5, (s.y + pos.y) * 0.5, len, 20, uiState.material, ang);
    uiState.plankStart = null;
    fx.playSpawn();
  }
  uiState.grabBody = null;
});

// Toolbar button handlers
document.getElementById('tool-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tool]');
  if (!btn) return;
  fx.unlockAudio();
  document.getElementById('start-overlay').classList.add('hidden');
  setTool(btn.dataset.tool);
});

document.getElementById('mat-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mat]');
  if (!btn) return;
  fx.unlockAudio();
  setMaterial(btn.dataset.mat);
});

function handleAction(action) {
  fx.unlockAudio();
  document.getElementById('start-overlay').classList.add('hidden');
  if (action === 'wrecking') {
    scene.spawnWreckingBall(640, 92, 390, 210);
    fx.playSpawn();
  } else if (action === 'tower') {
    scene.buildTower(900, 6, false);
    fx.playSpawn();
  } else if (action === 'pyramid') {
    scene.buildPyramid(480, 5, false);
    fx.playSpawn();
  } else if (action === 'bridge') {
    scene.buildBridge(640, false);
    fx.playSpawn();
  } else if (action === 'castle') {
    scene.buildCastle(900, false);
    fx.playSpawn();
  } else if (action === 'cart') {
    scene.buildRampAndCart(175);
    fx.playSpawn();
  } else if (action === 'pause') {
    uiState.paused = !uiState.paused;
    document.getElementById('btn-pause').classList.toggle('active', uiState.paused);
  } else if (action === 'slowmo') {
    uiState.slowMo = !uiState.slowMo;
    document.getElementById('btn-slowmo').classList.toggle('active', uiState.slowMo);
  } else if (action === 'gravity') {
    world.gravityY = -world.gravityY;
    world.wakeAll();
    document.getElementById('btn-gravity').textContent = world.gravityY >= 0 ? 'Grav ▼' : 'Grav ▲';
  } else if (action === 'mute') {
    fx.muted = !fx.muted;
    const btn = document.getElementById('btn-mute');
    btn.textContent = fx.muted ? 'Muted' : 'Sound';
    btn.classList.toggle('active', fx.muted);
  } else if (action === 'reset') {
    uiState.pendingBlasts = [];
    fx.clear();
    scene.resetDefaultScene();
  } else if (action === 'clear') {
    uiState.pendingBlasts = [];
    fx.clear();
    world.clear();
    scene.cartWheels = [];
    scene.cartChassis = null;
    scene.resetStats();
  }
}

document.getElementById('build-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (btn) handleAction(btn.dataset.action);
});

document.getElementById('ctrl-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (btn) handleAction(btn.dataset.action);
});

document.getElementById('btn-start').addEventListener('click', () => {
  fx.unlockAudio();
  document.getElementById('start-overlay').classList.add('hidden');
});

// Keyboard hotkeys
const toolKeys = ['box', 'ball', 'beam', 'grab', 'bomb', 'rain', 'rope', 'erase'];
window.addEventListener('keydown', (e) => {
  uiState.keys.add(e.code);
  if (e.key >= '1' && e.key <= '8') {
    setTool(toolKeys[Number(e.key) - 1]);
    document.getElementById('start-overlay').classList.add('hidden');
  } else if (e.code === 'KeyQ') {
    const idx = (MATERIAL_ORDER.indexOf(uiState.material) + 1) % MATERIAL_ORDER.length;
    setMaterial(MATERIAL_ORDER[idx]);
  } else if (e.code === 'KeyR') {
    handleAction('reset');
  } else if (e.code === 'Space') {
    e.preventDefault();
    handleAction('pause');
  } else if (e.code === 'KeyG') {
    handleAction('gravity');
  } else if (e.code === 'KeyM') {
    handleAction('mute');
  }
});

window.addEventListener('keyup', (e) => {
  uiState.keys.delete(e.code);
});

// Boot: check for ?shot= deterministic staging, otherwise run interactive loop
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 1);

if (shotName) {
  document.getElementById('start-overlay').classList.add('hidden');
  runShotScene({
    shotName,
    seed: shotSeed,
    world,
    scene,
    fx,
    uiState,
    stepSimulation,
    triggerBlast,
    setTool,
    setMaterial,
  });
  updateHUD();
  renderWorld(ctx, world, fx, uiState, scene.stats);
} else {
  scene.resetDefaultScene();
  updateHUD();
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const rawDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!uiState.paused) {
      const scale = uiState.slowMo ? 0.3 : 1.0;
      acc += rawDt * scale;
      const fixed = 1 / 60;
      while (acc >= fixed) {
        stepSimulation(fixed);
        acc -= fixed;
      }
    }
    updateHUD();
    renderWorld(ctx, world, fx, uiState, scene.stats);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
