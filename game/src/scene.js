// Materials, body spawners, prebuilt structures, wheeled cart, wrecking ball, and star goal logic

export const MATERIALS = {
  wood: {
    name: 'wood',
    label: 'Wood',
    density: 1.0,
    friction: 0.58,
    restitution: 0.14,
    fill: '#c98a4b',
    stroke: '#6e4219',
    accent: '#e3b27d',
  },
  steel: {
    name: 'steel',
    label: 'Steel',
    density: 2.8,
    friction: 0.34,
    restitution: 0.12,
    fill: '#7d92a6',
    stroke: '#354352',
    accent: '#bfd0e0',
  },
  rubber: {
    name: 'rubber',
    label: 'Rubber',
    density: 0.9,
    friction: 0.85,
    restitution: 0.86,
    fill: '#e24e5d',
    stroke: '#751c27',
    accent: '#ff8f9a',
  },
  ice: {
    name: 'ice',
    label: 'Ice',
    density: 0.85,
    friction: 0.04,
    restitution: 0.1,
    fill: '#8be0f7',
    stroke: '#2b7f99',
    accent: '#dbf8ff',
  },
  tnt: {
    name: 'tnt',
    label: 'TNT',
    density: 1.15,
    friction: 0.62,
    restitution: 0.16,
    fill: '#d63929',
    stroke: '#59140d',
    accent: '#ffd166',
    isTNT: true,
  },
};

export const MATERIAL_ORDER = ['wood', 'steel', 'rubber', 'ice', 'tnt'];

export const STAR_MATERIAL = {
  name: 'gold',
  label: 'Star',
  density: 0.75,
  friction: 0.5,
  restitution: 0.32,
  fill: '#ffd43b',
  stroke: '#9a6200',
  accent: '#fff5b8',
};

export class SceneManager {
  constructor(world) {
    this.world = world;
    this.cartWheels = [];
    this.cartChassis = null;
    this.nextGroup = 10;
    this.stats = {
      starsTotal: 0,
      starsDown: 0,
      bodiesSpawned: 0,
      biggestBlast: 0,
      allStarsWon: false,
    };
  }

  resetStats() {
    this.stats.starsTotal = 0;
    this.stats.starsDown = 0;
    this.stats.bodiesSpawned = 0;
    this.stats.biggestBlast = 0;
    this.stats.allStarsWon = false;
  }

  countStars() {
    const stars = this.world.bodies.filter((b) => b.isStar);
    this.stats.starsTotal = stars.length;
    this.stats.starsDown = stars.filter((b) => b.starCollected).length;
    if (this.stats.starsTotal > 0 && this.stats.starsDown >= this.stats.starsTotal) {
      this.stats.allStarsWon = true;
    }
  }

  spawnBox(x, y, w = 44, h = 44, matKey = 'wood', angle = 0, opts = {}) {
    const mat = MATERIALS[matKey] || MATERIALS.wood;
    const b = this.world.addBody({
      shape: 'box',
      x,
      y,
      w,
      h,
      angle,
      material: mat,
      isTNT: !!mat.isTNT,
      ...opts,
    });
    if (!opts.isStatic && !opts.noCount) this.stats.bodiesSpawned++;
    return b;
  }

  spawnBall(x, y, r = 22, matKey = 'rubber', opts = {}) {
    const mat = MATERIALS[matKey] || MATERIALS.rubber;
    const b = this.world.addBody({
      shape: 'circle',
      x,
      y,
      r,
      material: mat,
      isTNT: !!mat.isTNT,
      ...opts,
    });
    if (!opts.isStatic && !opts.noCount) this.stats.bodiesSpawned++;
    return b;
  }

  spawnStar(x, y) {
    const b = this.world.addBody({
      shape: 'circle',
      x,
      y,
      r: 18,
      material: STAR_MATERIAL,
      isStar: true,
    });
    this.stats.starsTotal++;
    return b;
  }

  buildTower(cx = 860, levels = 6, withStar = true) {
    const floor = this.world.floorY;
    const colW = 24;
    const colH = 56;
    const span = 104;
    const beamW = 136;
    const beamH = 18;

    let y = floor;
    for (let i = 0; i < levels; i++) {
      const colY = y - colH * 0.5;
      this.spawnBox(cx - span * 0.5, colY, colW, colH, i % 2 === 0 ? 'wood' : 'steel', 0, { noCount: true });
      this.spawnBox(cx + span * 0.5, colY, colW, colH, i % 2 === 0 ? 'wood' : 'steel', 0, { noCount: true });
      if (i === 1) {
        this.spawnBox(cx, y - 20, 40, 40, 'tnt', 0, { noCount: true });
      } else if (i === 3) {
        this.spawnBox(cx, y - 18, 36, 36, 'wood', 0, { noCount: true });
      }
      const beamY = y - colH - beamH * 0.5;
      this.spawnBox(cx, beamY, beamW, beamH, 'wood', 0, { noCount: true });
      y = beamY - beamH * 0.5;
    }
    // Crown blocks
    this.spawnBox(cx - 26, y - 18, 36, 36, 'wood', 0, { noCount: true });
    this.spawnBox(cx + 26, y - 18, 36, 36, 'wood', 0, { noCount: true });
    this.spawnBox(cx, y - 45, 92, 18, 'steel', 0, { noCount: true });
    if (withStar) this.spawnStar(cx, y - 72);
  }

  buildPyramid(cx = 460, rows = 6, withStar = true) {
    const floor = this.world.floorY;
    const size = 38;
    const gap = 3;
    for (let r = 0; r < rows; r++) {
      const count = rows - r;
      const startX = cx - ((count - 1) * (size + gap)) * 0.5;
      const y = floor - size * 0.5 - r * size;
      for (let c = 0; c < count; c++) {
        const mat = r === 0 && c === Math.floor(count / 2) ? 'tnt' : (r % 2 === 0 ? 'wood' : 'ice');
        this.spawnBox(startX + c * (size + gap), y, size, size, mat, 0, { noCount: true });
      }
    }
    if (withStar) {
      this.spawnStar(cx, floor - rows * size - 20);
    }
  }

  buildBridge(cx = 640, withStar = true) {
    const floor = this.world.floorY;
    const pierH = 110;
    const span = 320;
    // Left and right piers (static supports + dynamic caps)
    this.spawnBox(cx - span * 0.5, floor - pierH * 0.5, 44, pierH, 'steel', 0, { isStatic: true, noCount: true });
    this.spawnBox(cx + span * 0.5, floor - pierH * 0.5, 44, pierH, 'steel', 0, { isStatic: true, noCount: true });

    // Bridge deck planks linked by joints
    const planks = 6;
    const plankW = 54;
    const plankH = 16;
    const startX = cx - ((planks - 1) * plankW) * 0.5;
    const deckY = floor - pierH - plankH * 0.5;
    let prev = null;
    for (let i = 0; i < planks; i++) {
      const px = startX + i * plankW;
      const p = this.spawnBox(px, deckY, plankW - 2, plankH, 'wood', 0, { noCount: true });
      if (i === 0) {
        this.world.addJoint({
          bodyB: p,
          worldA: { x: cx - span * 0.5, y: deckY },
          localB: { x: -plankW * 0.45, y: 0 },
          restLength: 2,
          stiffness: 0.96,
          color: '#6e7f91',
          thickness: 4,
        });
      }
      if (prev) {
        this.world.addJoint({
          bodyA: prev,
          bodyB: p,
          localA: { x: plankW * 0.45, y: 0 },
          localB: { x: -plankW * 0.45, y: 0 },
          restLength: 4,
          stiffness: 0.96,
          color: '#6e7f91',
          thickness: 4,
        });
      }
      if (i === planks - 1) {
        this.world.addJoint({
          bodyA: p,
          worldB: { x: cx + span * 0.5, y: deckY },
          localA: { x: plankW * 0.45, y: 0 },
          restLength: 2,
          stiffness: 0.96,
          color: '#6e7f91',
          thickness: 4,
        });
      }
      prev = p;
    }
    if (withStar) this.spawnStar(cx, deckY - 28);
  }

  buildCastle(cx = 920, withStars = true) {
    const floor = this.world.floorY;
    // Left bastion
    for (let i = 0; i < 3; i++) {
      this.spawnBox(cx - 120, floor - 24 - i * 48, 44, 48, 'steel', 0, { noCount: true });
    }
    this.spawnBox(cx - 120, floor - 158, 56, 20, 'wood', 0, { noCount: true });
    if (withStars) this.spawnStar(cx - 120, floor - 188);

    // Right bastion
    for (let i = 0; i < 3; i++) {
      this.spawnBox(cx + 120, floor - 24 - i * 48, 44, 48, 'steel', 0, { noCount: true });
    }
    this.spawnBox(cx + 120, floor - 158, 56, 20, 'wood', 0, { noCount: true });
    if (withStars) this.spawnStar(cx + 120, floor - 188);

    // Center keep
    this.spawnBox(cx - 46, floor - 36, 24, 72, 'wood', 0, { noCount: true });
    this.spawnBox(cx + 46, floor - 36, 24, 72, 'wood', 0, { noCount: true });
    this.spawnBox(cx, floor - 22, 42, 42, 'tnt', 0, { noCount: true });
    this.spawnBox(cx, floor - 82, 130, 20, 'wood', 0, { noCount: true });
    this.spawnBox(cx - 32, floor - 118, 22, 52, 'wood', 0, { noCount: true });
    this.spawnBox(cx + 32, floor - 118, 22, 52, 'wood', 0, { noCount: true });
    this.spawnBox(cx, floor - 154, 98, 20, 'steel', 0, { noCount: true });
    if (withStars) this.spawnStar(cx, floor - 184);
  }

  buildRampAndCart(x = 180) {
    const floor = this.world.floorY;
    // Static sloped ramp
    this.spawnBox(x - 30, floor - 38, 220, 20, 'steel', 0.24, { isStatic: true, noCount: true });
    this.buildCart(x - 65, floor - 105);
  }

  buildCart(x = 220, y = 580) {
    const group = this.nextGroup++;
    const chassis = this.spawnBox(x, y, 96, 22, 'steel', 0, { group, isCart: true, noCount: true });
    const cab = this.spawnBox(x - 12, y - 20, 42, 18, 'wood', 0, { group, isCart: true, noCount: true });
    // Weld cab to chassis via 2 rigid joints
    this.world.addJoint({
      bodyA: chassis, bodyB: cab,
      localA: { x: -24, y: -10 }, localB: { x: -12, y: 8 },
      restLength: 2, stiffness: 0.98, color: '#4c5c6b', thickness: 3,
    });
    this.world.addJoint({
      bodyA: chassis, bodyB: cab,
      localA: { x: 0, y: -10 }, localB: { x: 12, y: 8 },
      restLength: 2, stiffness: 0.98, color: '#4c5c6b', thickness: 3,
    });

    const wheelL = this.spawnBall(x - 32, y + 18, 17, 'rubber', { group, isWheel: true, noCount: true });
    const wheelR = this.spawnBall(x + 32, y + 18, 17, 'rubber', { group, isWheel: true, noCount: true });

    // Dual-anchor axle suspension per wheel keeps wheels aligned
    for (const [wx, wheel] of [[-32, wheelL], [32, wheelR]]) {
      this.world.addJoint({
        bodyA: chassis, bodyB: wheel,
        localA: { x: wx, y: 12 }, localB: { x: 0, y: 0 },
        restLength: 8, stiffness: 0.92, damping: 0.35, isAxle: true, color: '#cbd5e1', thickness: 3,
      });
      this.world.addJoint({
        bodyA: chassis, bodyB: wheel,
        localA: { x: wx - 16, y: 0 }, localB: { x: 0, y: 0 },
        restLength: Math.hypot(16, 20), stiffness: 0.85, damping: 0.25, isAxle: true, color: '#64748b', thickness: 2,
      });
    }

    this.cartChassis = chassis;
    this.cartWheels.push(wheelL, wheelR);
    return { chassis, wheelL, wheelR };
  }

  spawnWreckingBall(anchorX = 640, anchorY = 92, ballX = 410, ballY = 210) {
    const bracket = this.spawnBox(anchorX, anchorY, 44, 22, 'steel', 0, { isStatic: true, noCount: true });
    const ball = this.spawnBall(ballX, ballY, 32, 'steel', { noCount: true });
    // Extra mass for demolition punch
    ball.mass *= 1.8;
    ball.invMass = 1 / ball.mass;
    ball.inertia = 0.5 * ball.mass * ball.r * ball.r;
    ball.invInertia = 1 / ball.inertia;

    const len = Math.hypot(ballX - anchorX, ballY - anchorY);
    this.world.addJoint({
      bodyA: bracket,
      bodyB: ball,
      localA: { x: 0, y: 8 },
      localB: { x: 0, y: 0 },
      restLength: len,
      stiffness: 0.96,
      damping: 0.05,
      isRope: true,
      color: '#cbd5e1',
      thickness: 4,
    });
    return { bracket, ball };
  }

  resetDefaultScene() {
    this.world.clear();
    this.world.gravityX = 0;
    this.world.gravityY = 980;
    this.world.windX = 0;
    this.cartWheels = [];
    this.cartChassis = null;
    this.resetStats();

    // Left: ramp + cart
    this.buildRampAndCart(175);
    // Center: pyramid with 1 star
    this.buildPyramid(480, 5, true);
    // Right: tall tower with 2 stars
    this.buildTower(900, 6, true);
    this.spawnStar(900, this.world.floorY - 220);

    // Let structures settle gently for 12 frames so they start crisp and still
    for (let i = 0; i < 12; i++) {
      this.world.step(1 / 60);
    }
    this.countStars();
  }
}
