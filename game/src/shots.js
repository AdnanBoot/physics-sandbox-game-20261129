// Deterministic ?shot= scene staging for screenshots and automated verification

import { MATERIAL_ORDER } from './scene.js';

export function runShotScene({
  shotName,
  seed,
  world,
  scene,
  fx,
  uiState,
  stepSimulation,
  triggerBlast,
  setTool,
  setMaterial,
}) {
  fx.seed(seed || 1);
  fx.muted = true;
  world.clear();
  scene.cartWheels = [];
  scene.cartChassis = null;
  scene.resetStats();

  const fixed = 1 / 60;

  if (shotName === 'cover') {
    setTool('grab');
    setMaterial('wood');
    scene.buildRampAndCart(165);
    scene.buildPyramid(440, 5, true);
    scene.buildTower(855, 7, true);
    scene.spawnStar(855, world.floorY - 255);

    // Let structures settle cleanly first
    for (let i = 0; i < 16; i++) stepSimulation(fixed);

    // Launch wrecking ball from upper-left into the tower + drive cart
    const { ball } = scene.spawnWreckingBall(720, 92, 560, 235);
    ball.vx = 540;
    for (let i = 0; i < 36; i++) {
      for (const w of scene.cartWheels) {
        world.wakeBody(w);
        w.omega = 15;
      }
      stepSimulation(fixed);
    }
  } else if (shotName === 'build') {
    setTool('beam');
    setMaterial('steel');
    scene.buildBridge(430, true);
    scene.buildCart(430, world.floorY - 155);
    scene.buildCastle(910, true);
    // Remove extra star so total is 3 (1 on bridge? castle has 3, let's keep 3 total)
    const stars = world.bodies.filter((b) => b.isStar);
    if (stars.length > 3) world.removeBody(stars[0]);
    scene.countStars();
    for (let i = 0; i < 24; i++) stepSimulation(fixed);
  } else if (shotName === 'blast') {
    setTool('bomb');
    setMaterial('tnt');
    scene.buildPyramid(430, 5, true);
    scene.buildTower(840, 6, true);
    // Extra TNT crates for dramatic chain blast
    scene.spawnBox(780, world.floorY - 24, 42, 42, 'tnt');
    scene.spawnBox(840, world.floorY - 70, 42, 42, 'tnt');
    scene.spawnBox(900, world.floorY - 24, 42, 42, 'tnt');
    for (let i = 0; i < 14; i++) stepSimulation(fixed);

    triggerBlast(830, world.floorY - 40, 230, 1950);
    for (let i = 0; i < 11; i++) stepSimulation(fixed);
    // Fresh secondary blast on frame for visible ring + flash
    fx.spawnExplosion(865, world.floorY - 125, 205);
  } else if (shotName === 'rain') {
    setTool('grab');
    setMaterial('rubber');
    // Place 3 stars that land on floor so ALL STARS DOWN banner + confetti appear
    scene.spawnStar(240, world.floorY - 22);
    scene.spawnStar(640, world.floorY - 22);
    scene.spawnStar(1040, world.floorY - 22);

    // Rain 44 mixed shapes
    for (let i = 0; i < 44; i++) {
      const rx = 240 + fx.rand() * 800;
      const ry = 130 + (i % 6) * 45 + fx.rand() * 25;
      const mat = MATERIAL_ORDER[i % 4];
      if (i % 3 === 0) {
        scene.spawnBall(rx, ry, 16 + fx.rand() * 10, mat);
      } else {
        scene.spawnBox(rx, ry, 30 + fx.rand() * 20, 26 + fx.rand() * 18, mat, fx.rand() * Math.PI);
      }
    }
    for (let i = 0; i < 65; i++) stepSimulation(fixed);

    // Grab an upper body and show throw trajectory
    const dynamicBodies = world.bodies.filter((b) => !b.isStatic && !b.isStar && b.y < 520);
    const target = dynamicBodies[0] || world.bodies.find((b) => !b.isStatic && !b.isStar);
    if (target) {
      uiState.grabBody = target;
      uiState.grabLocal = { x: 0, y: 0 };
      uiState.mouse.x = Math.min(1160, target.x + 120);
      uiState.mouse.y = Math.max(150, target.y - 110);
    }
  } else {
    scene.resetDefaultScene();
  }
}
