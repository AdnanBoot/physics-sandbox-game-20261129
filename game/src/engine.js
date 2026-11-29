// TOPPLEWORKS rigid-body 2D physics engine (circles, OBBs, SAT, sequential impulses, joints, spatial hash, sleeping)

export class PhysicsWorld {
  constructor(width = 1280, height = 720, floorY = 684) {
    this.width = width;
    this.height = height;
    this.floorY = floorY;
    this.gravityX = 0;
    this.gravityY = 980;
    this.windX = 0;
    this.bodies = [];
    this.joints = [];
    this.nextId = 1;
    this.onImpact = null;
    this.cellSize = 84;
    this.substeps = 2;
    this.iterations = 12;
    this.time = 0;
  }

  clear() {
    this.bodies = [];
    this.joints = [];
    this.nextId = 1;
    this.time = 0;
  }

  addBody(opts) {
    const isStatic = !!opts.isStatic;
    const shape = opts.shape || 'box';
    const mat = opts.material || { density: 1.0, friction: 0.55, restitution: 0.2, name: 'wood' };
    const w = opts.w || 40;
    const h = opts.h || 40;
    const r = opts.r || 20;

    let area = shape === 'circle' ? Math.PI * r * r : w * h;
    let mass = isStatic ? 0 : Math.max(0.2, area * mat.density * 0.0025);
    let inertia = 0;
    if (!isStatic) {
      inertia = shape === 'circle' ? 0.5 * mass * r * r : (mass * (w * w + h * h)) / 12;
    }

    const body = {
      id: this.nextId++,
      shape,
      x: opts.x || 0,
      y: opts.y || 0,
      angle: opts.angle || 0,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      omega: opts.omega || 0,
      w,
      h,
      hw: w * 0.5,
      hh: h * 0.5,
      r,
      mass,
      invMass: isStatic ? 0 : 1 / mass,
      inertia,
      invInertia: isStatic || opts.fixedRotation ? 0 : 1 / inertia,
      material: mat,
      isStatic,
      fixedRotation: !!opts.fixedRotation,
      group: opts.group || 0,
      isStar: !!opts.isStar,
      isTNT: !!opts.isTNT,
      isWheel: !!opts.isWheel,
      isCart: !!opts.isCart,
      exploded: false,
      starCollected: false,
      sleeping: false,
      sleepTimer: 0,
      hitFlash: 0,
      trail: [],
      seed: opts.seed ?? ((this.nextId * 2654435761) >>> 0),
    };
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    const idx = this.bodies.indexOf(body);
    if (idx !== -1) this.bodies.splice(idx, 1);
    this.joints = this.joints.filter((j) => j.bodyA !== body && j.bodyB !== body);
    // Wake neighbors
    for (const b of this.bodies) {
      if (!b.isStatic) {
        const dx = b.x - body.x;
        const dy = b.y - body.y;
        if (dx * dx + dy * dy < 220 * 220) this.wakeBody(b);
      }
    }
  }

  addJoint(opts) {
    const joint = {
      id: this.nextId++,
      bodyA: opts.bodyA || null,
      bodyB: opts.bodyB || null,
      localA: opts.localA || { x: 0, y: 0 },
      localB: opts.localB || { x: 0, y: 0 },
      worldA: opts.worldA || { x: 0, y: 0 },
      worldB: opts.worldB || { x: 0, y: 0 },
      restLength: opts.restLength ?? 100,
      stiffness: opts.stiffness ?? 0.92,
      damping: opts.damping ?? 0.15,
      isRope: !!opts.isRope,
      isAxle: !!opts.isAxle,
      color: opts.color || '#d6c3a5',
      thickness: opts.thickness || 3,
    };
    if (joint.bodyA) this.wakeBody(joint.bodyA);
    if (joint.bodyB) this.wakeBody(joint.bodyB);
    this.joints.push(joint);
    return joint;
  }

  wakeBody(b) {
    if (!b || b.isStatic) return;
    b.sleeping = false;
    b.sleepTimer = 0;
  }

  wakeAll() {
    for (const b of this.bodies) this.wakeBody(b);
  }

  localToWorld(body, local) {
    if (!body) return { x: local.x, y: local.y };
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    return {
      x: body.x + local.x * c - local.y * s,
      y: body.y + local.x * s + local.y * c,
    };
  }

  worldToLocal(body, wx, wy) {
    const dx = wx - body.x;
    const dy = wy - body.y;
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    return {
      x: dx * c + dy * s,
      y: -dx * s + dy * c,
    };
  }

  queryPoint(wx, wy) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (b.shape === 'circle') {
        const dx = wx - b.x;
        const dy = wy - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) return b;
      } else {
        const lp = this.worldToLocal(b, wx, wy);
        if (Math.abs(lp.x) <= b.hw && Math.abs(lp.y) <= b.hh) return b;
      }
    }
    return null;
  }

  applyExplosion(cx, cy, radius, strength) {
    const impacted = [];
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const dx = b.x - cx;
      const dy = b.y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq > radius * radius) continue;
      const dist = Math.sqrt(distSq) || 1;
      const falloff = 1 - dist / radius;
      const nx = dx / dist;
      const ny = dy / dist;
      const imp = strength * falloff * falloff;
      this.wakeBody(b);
      b.vx += nx * imp * b.invMass * 0.85;
      b.vy += (ny * imp - imp * 0.25) * b.invMass * 0.85;
      b.omega += ((nx * 0.4 - ny * 0.2) * imp * b.invInertia) * 14;
      b.hitFlash = 1;
      impacted.push({ body: b, dist, falloff });
    }
    return impacted;
  }

  step(dt) {
    const subDt = dt / this.substeps;
    this.time += dt;
    for (let s = 0; s < this.substeps; s++) {
      this._substep(subDt);
    }
    // Update trails & hit flash once per frame
    for (const b of this.bodies) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
      if (b.isStatic || b.sleeping) {
        if (b.trail.length > 0) b.trail.length = 0;
        continue;
      }
      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq > 260 * 260) {
        b.trail.push({ x: b.x, y: b.y, angle: b.angle });
        if (b.trail.length > 6) b.trail.shift();
      } else if (b.trail.length > 0) {
        b.trail.shift();
      }
    }
  }

  _substep(dt) {
    // 1. Integrate forces
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.vx += (this.gravityX + this.windX * b.invMass * 18) * dt;
      b.vy += this.gravityY * dt;
      // Gentle air damping
      b.vx *= 0.9992;
      b.vy *= 0.9992;
      b.omega *= 0.996;
    }

    // 2. Broadphase spatial hash + narrowphase contacts
    const contacts = this._collectContacts();

    // 3. Solve constraints & contacts
    for (let it = 0; it < this.iterations; it++) {
      const reportImpact = it === 0;
      this._solveJoints(dt);
      this._solveContacts(contacts, dt, reportImpact);
      this._solveBounds(dt, reportImpact);
    }

    // 4. Integrate positions & update sleep
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.omega * dt;

      // Clamp inside bounds softly to avoid tunneling
      const margin = b.shape === 'circle' ? b.r : Math.min(b.hw, b.hh);
      if (b.x < margin * 0.2) { b.x = margin * 0.2; if (b.vx < 0) b.vx = 0; }
      if (b.x > this.width - margin * 0.2) { b.x = this.width - margin * 0.2; if (b.vx > 0) b.vx = 0; }
      if (b.y > this.floorY - margin * 0.2) { b.y = this.floorY - margin * 0.2; if (b.vy > 0) b.vy = 0; }
      if (b.y < margin * 0.2) { b.y = margin * 0.2; if (b.vy < 0) b.vy = 0; }

      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq < 18 * 18 && b.omega * b.omega < 0.12 * 0.12) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.65) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.omega = 0;
        }
      } else {
        b.sleepTimer = 0;
      }
    }
  }

  _getAABB(b) {
    if (b.shape === 'circle') {
      return { minX: b.x - b.r, minY: b.y - b.r, maxX: b.x + b.r, maxY: b.y + b.r };
    }
    const c = Math.abs(Math.cos(b.angle));
    const s = Math.abs(Math.sin(b.angle));
    const ex = b.hw * c + b.hh * s;
    const ey = b.hw * s + b.hh * c;
    return { minX: b.x - ex, minY: b.y - ey, maxX: b.x + ex, maxY: b.y + ey };
  }

  _collectContacts() {
    const n = this.bodies.length;
    const aabbs = new Array(n);
    const grid = new Map();
    const cs = this.cellSize;

    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      const box = this._getAABB(b);
      aabbs[i] = box;
      const x0 = Math.floor(box.minX / cs);
      const x1 = Math.floor(box.maxX / cs);
      const y0 = Math.floor(box.minY / cs);
      const y1 = Math.floor(box.maxY / cs);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const key = (gx + 512) * 2048 + (gy + 512);
          let list = grid.get(key);
          if (!list) {
            list = [];
            grid.set(key, list);
          }
          list.push(i);
        }
      }
    }

    const seen = new Set();
    const manifolds = [];

    for (const list of grid.values()) {
      const len = list.length;
      if (len < 2) continue;
      for (let a = 0; a < len; a++) {
        const i = list[a];
        const bA = this.bodies[i];
        const boxA = aabbs[i];
        for (let b = a + 1; b < len; b++) {
          const j = list[b];
          const pairKey = i < j ? i * 4096 + j : j * 4096 + i;
          if (seen.has(pairKey)) continue;
          seen.add(pairKey);

          const bB = this.bodies[j];
          if ((bA.isStatic || bA.sleeping) && (bB.isStatic || bB.sleeping)) continue;
          if (bA.group !== 0 && bA.group === bB.group) continue;

          const boxB = aabbs[j];
          if (boxA.maxX < boxB.minX || boxA.minX > boxB.maxX || boxA.maxY < boxB.minY || boxA.minY > boxB.maxY) {
            continue;
          }

          const m = this._narrowphase(bA, bB);
          if (m) manifolds.push(m);
        }
      }
    }
    return manifolds;
  }

  _narrowphase(A, B) {
    if (A.shape === 'circle' && B.shape === 'circle') {
      return this._circleCircle(A, B);
    }
    if (A.shape === 'box' && B.shape === 'box') {
      return this._boxBox(A, B);
    }
    if (A.shape === 'box' && B.shape === 'circle') {
      return this._boxCircle(A, B);
    }
    return this._boxCircle(B, A);
  }

  _circleCircle(A, B) {
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const rSum = A.r + B.r;
    const dSq = dx * dx + dy * dy;
    if (dSq >= rSum * rSum) return null;
    const d = Math.sqrt(dSq);
    const nx = d > 1e-5 ? dx / d : 0;
    const ny = d > 1e-5 ? dy / d : -1;
    const pen = rSum - d;
    return {
      A,
      B,
      nx,
      ny,
      contacts: [{ x: A.x + nx * A.r, y: A.y + ny * A.r, pen, jn: 0, jt: 0 }],
    };
  }

  _boxCircle(box, circ) {
    const lp = this.worldToLocal(box, circ.x, circ.y);
    let cx = Math.max(-box.hw, Math.min(box.hw, lp.x));
    let cy = Math.max(-box.hh, Math.min(box.hh, lp.y));
    let inside = false;
    if (lp.x === cx && lp.y === cy) {
      inside = true;
      const dx = box.hw - Math.abs(lp.x);
      const dy = box.hh - Math.abs(lp.y);
      if (dx < dy) cx = lp.x > 0 ? box.hw : -box.hw;
      else cy = lp.y > 0 ? box.hh : -box.hh;
    }

    const dx = lp.x - cx;
    const dy = lp.y - cy;
    const dSq = dx * dx + dy * dy;
    if (!inside && dSq >= circ.r * circ.r) return null;

    const d = Math.sqrt(dSq) || 1;
    let lnx = dx / d;
    let lny = dy / d;
    if (inside) {
      lnx = -lnx;
      lny = -lny;
    }
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    const nx = lnx * c - lny * s;
    const ny = lnx * s + lny * c;
    const wp = this.localToWorld(box, { x: cx, y: cy });
    const pen = inside ? circ.r + d : circ.r - d;
    return {
      A: box,
      B: circ,
      nx,
      ny,
      contacts: [{ x: wp.x, y: wp.y, pen, jn: 0, jt: 0 }],
    };
  }

  _getBoxAxes(b) {
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    return [
      { x: c, y: s },
      { x: -s, y: c },
    ];
  }

  _getBoxVerts(b) {
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const ux = c * b.hw, uy = s * b.hw;
    const vx = -s * b.hh, vy = c * b.hh;
    return [
      { x: b.x - ux - vx, y: b.y - uy - vy },
      { x: b.x + ux - vx, y: b.y + uy - vy },
      { x: b.x + ux + vx, y: b.y + uy + vy },
      { x: b.x - ux + vx, y: b.y - uy + vy },
    ];
  }

  _boxBox(A, B) {
    const axesA = this._getBoxAxes(A);
    const axesB = this._getBoxAxes(B);
    const dx = B.x - A.x;
    const dy = B.y - A.y;

    let minPen = Infinity;
    let bestAxis = null;
    let bestIndex = -1;

    const testAxis = (axis, idx) => {
      const pA = Math.abs(axis.x * axesA[0].x + axis.y * axesA[0].y) * A.hw +
                 Math.abs(axis.x * axesA[1].x + axis.y * axesA[1].y) * A.hh;
      const pB = Math.abs(axis.x * axesB[0].x + axis.y * axesB[0].y) * B.hw +
                 Math.abs(axis.x * axesB[1].x + axis.y * axesB[1].y) * B.hh;
      const dist = Math.abs(dx * axis.x + dy * axis.y);
      const pen = pA + pB - dist;
      if (pen <= 0) return false;
      if (pen < minPen) {
        minPen = pen;
        bestAxis = axis;
        bestIndex = idx;
      }
      return true;
    };

    if (!testAxis(axesA[0], 0)) return null;
    if (!testAxis(axesA[1], 1)) return null;
    if (!testAxis(axesB[0], 2)) return null;
    if (!testAxis(axesB[1], 3)) return null;

    let nx = bestAxis.x;
    let ny = bestAxis.y;
    if (dx * nx + dy * ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    // Reference vs incident body
    let refBody = A, incBody = B;
    let refNormal = { x: nx, y: ny };
    if (bestIndex >= 2) {
      refBody = B;
      incBody = A;
      refNormal = { x: -nx, y: -ny };
    }

    const refAxes = this._getBoxAxes(refBody);
    const refVerts = this._getBoxVerts(refBody);
    const incVerts = this._getBoxVerts(incBody);

    // Find reference face
    const d0 = refAxes[0].x * refNormal.x + refAxes[0].y * refNormal.y;
    const d1 = refAxes[1].x * refNormal.x + refAxes[1].y * refNormal.y;
    let r1, r2, sideNormal;
    if (Math.abs(d0) > Math.abs(d1)) {
      if (d0 > 0) { r1 = refVerts[1]; r2 = refVerts[2]; }
      else { r1 = refVerts[3]; r2 = refVerts[0]; }
      sideNormal = refAxes[1];
    } else {
      if (d1 > 0) { r1 = refVerts[2]; r2 = refVerts[3]; }
      else { r1 = refVerts[0]; r2 = refVerts[1]; }
      sideNormal = refAxes[0];
    }

    // Find incident face (most anti-parallel to refNormal)
    let bestDot = Infinity;
    let incIdx = 0;
    for (let i = 0; i < 4; i++) {
      const p1 = incVerts[i];
      const p2 = incVerts[(i + 1) % 4];
      const ex = p2.x - p1.x;
      const ey = p2.y - p1.y;
      const len = Math.hypot(ex, ey) || 1;
      // Outward normal of edge (p1->p2) for CCW verts
      const enx = ey / len;
      const eny = -ex / len;
      const dot = enx * refNormal.x + eny * refNormal.y;
      if (dot < bestDot) {
        bestDot = dot;
        incIdx = i;
      }
    }

    let clipPts = [incVerts[incIdx], incVerts[(incIdx + 1) % 4]];

    // Clip against both side planes of reference face
    const clipSegment = (pts, planeN, planeOffset) => {
      const out = [];
      const dist0 = pts[0].x * planeN.x + pts[0].y * planeN.y - planeOffset;
      const dist1 = pts[1].x * planeN.x + pts[1].y * planeN.y - planeOffset;
      if (dist0 <= 0) out.push(pts[0]);
      if (dist1 <= 0) out.push(pts[1]);
      if (dist0 * dist1 < 0) {
        const t = dist0 / (dist0 - dist1);
        out.push({
          x: pts[0].x + t * (pts[1].x - pts[0].x),
          y: pts[0].y + t * (pts[1].y - pts[0].y),
        });
      }
      return out;
    };

    const off1 = r1.x * sideNormal.x + r1.y * sideNormal.y;
    const off2 = r2.x * sideNormal.x + r2.y * sideNormal.y;
    const minOff = Math.min(off1, off2);
    const maxOff = Math.max(off1, off2);

    clipPts = clipSegment(clipPts, sideNormal, maxOff);
    if (clipPts.length < 2) return null;
    clipPts = clipSegment(clipPts, { x: -sideNormal.x, y: -sideNormal.y }, -minOff);
    if (clipPts.length < 2) return null;

    const refPlaneOff = r1.x * refNormal.x + r1.y * refNormal.y;
    const contacts = [];
    for (const p of clipPts) {
      const sep = p.x * refNormal.x + p.y * refNormal.y - refPlaneOff;
      if (sep <= 0.5) {
        contacts.push({ x: p.x, y: p.y, pen: Math.max(0, -sep), jn: 0, jt: 0 });
      }
    }
    if (contacts.length === 0) return null;

    return { A, B, nx, ny, contacts };
  }

  _solveContacts(manifolds, dt, reportImpact) {
    const slop = 0.08;
    const percent = 0.35;

    for (const m of manifolds) {
      const { A, B, nx, ny, contacts } = m;
      const tx = -ny;
      const ty = nx;
      const mu = Math.sqrt(A.material.friction * B.material.friction);
      const rest = Math.max(A.material.restitution, B.material.restitution);
      const cCount = contacts.length;

      for (const c of contacts) {
        const rAx = c.x - A.x;
        const rAy = c.y - A.y;
        const rBx = c.x - B.x;
        const rBy = c.y - B.y;

        const vAx = A.vx - A.omega * rAy;
        const vAy = A.vy + A.omega * rAx;
        const vBx = B.vx - B.omega * rBy;
        const vBy = B.vy + B.omega * rBx;

        const rvx = vBx - vAx;
        const rvy = vBy - vAy;
        const vn = rvx * nx + rvy * ny;

        const rACrossN = rAx * ny - rAy * nx;
        const rBCrossN = rBx * ny - rBy * nx;
        const kN = A.invMass + B.invMass + rACrossN * rACrossN * A.invInertia + rBCrossN * rBCrossN * B.invInertia;
        if (kN <= 1e-9) continue;

        const bounce = vn < -65 ? -rest * vn : 0;
        const bias = (percent / dt) * Math.max(0, c.pen - slop);
        let dJn = (-vn + bounce + bias) / kN;
        const oldJn = c.jn;
        c.jn = Math.max(0, oldJn + dJn);
        dJn = c.jn - oldJn;

        if (dJn > 0) {
          if (A.sleeping && (dJn > 18 || -vn > 35)) this.wakeBody(A);
          if (B.sleeping && (dJn > 18 || -vn > 35)) this.wakeBody(B);

          if (reportImpact && this.onImpact && -vn > 95) {
            this.onImpact(A, B, -vn * (1 / (A.invMass + B.invMass)), c);
          }
        }

        const pnx = dJn * nx;
        const pny = dJn * ny;
        if (!A.isStatic && !A.sleeping) {
          A.vx -= pnx * A.invMass;
          A.vy -= pny * A.invMass;
          A.omega -= (rAx * pny - rAy * pnx) * A.invInertia;
        }
        if (!B.isStatic && !B.sleeping) {
          B.vx += pnx * B.invMass;
          B.vy += pny * B.invMass;
          B.omega += (rBx * pny - rBy * pnx) * B.invInertia;
        }

        // Friction
        const vAx2 = A.vx - A.omega * rAy;
        const vAy2 = A.vy + A.omega * rAx;
        const vBx2 = B.vx - B.omega * rBy;
        const vBy2 = B.vy + B.omega * rBx;
        const vt = (vBx2 - vAx2) * tx + (vBy2 - vAy2) * ty;

        const rACrossT = rAx * ty - rAy * tx;
        const rBCrossT = rBx * ty - rBy * tx;
        const kT = A.invMass + B.invMass + rACrossT * rACrossT * A.invInertia + rBCrossT * rBCrossT * B.invInertia;
        if (kT <= 1e-9) continue;

        let dJt = -vt / kT;
        const maxJt = mu * c.jn;
        const oldJt = c.jt;
        c.jt = Math.max(-maxJt, Math.min(maxJt, oldJt + dJt));
        dJt = c.jt - oldJt;

        const ptx = dJt * tx;
        const pty = dJt * ty;
        if (!A.isStatic && !A.sleeping) {
          A.vx -= ptx * A.invMass;
          A.vy -= pty * A.invMass;
          A.omega -= (rAx * pty - rAy * ptx) * A.invInertia;
        }
        if (!B.isStatic && !B.sleeping) {
          B.vx += ptx * B.invMass;
          B.vy += pty * B.invMass;
          B.omega += (rBx * pty - rBy * ptx) * B.invInertia;
        }
      }
    }
  }

  _solveBounds(dt, reportImpact) {
    const floorMat = { friction: 0.65, restitution: 0.15 };
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      const mu = Math.sqrt(b.material.friction * floorMat.friction);
      const rest = Math.max(b.material.restitution, floorMat.restitution);

      if (b.shape === 'circle') {
        this._collideWall(b, b.x, b.y + b.r - this.floorY, 0, -1, mu, rest, dt, reportImpact);
        this._collideWall(b, b.x, -(b.y - b.r), 0, 1, mu, rest, dt, reportImpact);
        this._collideWall(b, b.x, -(b.x - b.r), 1, 0, mu, rest, dt, reportImpact);
        this._collideWall(b, b.x, b.x + b.r - this.width, -1, 0, mu, rest, dt, reportImpact);
      } else {
        const verts = this._getBoxVerts(b);
        for (const v of verts) {
          if (v.y > this.floorY) this._collideWallPoint(b, v.x, v.y, v.y - this.floorY, 0, -1, mu, rest, dt, reportImpact);
          if (v.y < 0) this._collideWallPoint(b, v.x, v.y, -v.y, 0, 1, mu, rest, dt, reportImpact);
          if (v.x < 0) this._collideWallPoint(b, v.x, v.y, -v.x, 1, 0, mu, rest, dt, reportImpact);
          if (v.x > this.width) this._collideWallPoint(b, v.x, v.y, v.x - this.width, -1, 0, mu, rest, dt, reportImpact);
        }
      }
    }
  }

  _collideWall(b, px, pen, nx, ny, mu, rest, dt, reportImpact) {
    if (pen <= 0) return;
    const cx = px - nx * b.r;
    const cy = b.y - ny * b.r;
    this._collideWallPoint(b, cx, cy, pen, nx, ny, mu, rest, dt, reportImpact);
  }

  _collideWallPoint(b, cx, cy, pen, nx, ny, mu, rest, dt, reportImpact) {
    const rx = cx - b.x;
    const ry = cy - b.y;
    const vx = b.vx - b.omega * ry;
    const vy = b.vy + b.omega * rx;
    const vn = vx * nx + vy * ny;
    const rCrossN = rx * ny - ry * nx;
    const kN = b.invMass + rCrossN * rCrossN * b.invInertia;
    if (kN <= 1e-9) return;

    const bounce = vn < -65 ? -rest * vn : 0;
    const bias = (0.38 / dt) * Math.max(0, pen - 0.06);
    const jn = Math.max(0, (-vn + bounce + bias) / kN);

    if (reportImpact && this.onImpact && -vn > 110 && jn > 0) {
      this.onImpact(b, null, -vn * b.mass, { x: cx, y: cy });
    }

    b.vx += jn * nx * b.invMass;
    b.vy += jn * ny * b.invMass;
    b.omega += (rx * jn * ny - ry * jn * nx) * b.invInertia;

    // Friction
    const tx = -ny, ty = nx;
    const vx2 = b.vx - b.omega * ry;
    const vy2 = b.vy + b.omega * rx;
    const vt = vx2 * tx + vy2 * ty;
    const rCrossT = rx * ty - ry * tx;
    const kT = b.invMass + rCrossT * rCrossT * b.invInertia;
    if (kT <= 1e-9) return;
    let jt = -vt / kT;
    const maxJt = mu * jn;
    jt = Math.max(-maxJt, Math.min(maxJt, jt));
    b.vx += jt * tx * b.invMass;
    b.vy += jt * ty * b.invMass;
    b.omega += (rx * jt * ty - ry * jt * tx) * b.invInertia;
  }

  _solveJoints(dt) {
    for (const j of this.joints) {
      const pA = j.bodyA ? this.localToWorld(j.bodyA, j.localA) : j.worldA;
      const pB = j.bodyB ? this.localToWorld(j.bodyB, j.localB) : j.worldB;
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const dist = Math.hypot(dx, dy) || 1e-5;
      if (j.isRope && dist <= j.restLength) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const err = dist - j.restLength;

      const invMA = j.bodyA ? j.bodyA.invMass : 0;
      const invMB = j.bodyB ? j.bodyB.invMass : 0;
      const invIA = j.bodyA ? j.bodyA.invInertia : 0;
      const invIB = j.bodyB ? j.bodyB.invInertia : 0;

      const rAx = j.bodyA ? pA.x - j.bodyA.x : 0;
      const rAy = j.bodyA ? pA.y - j.bodyA.y : 0;
      const rBx = j.bodyB ? pB.x - j.bodyB.x : 0;
      const rBy = j.bodyB ? pB.y - j.bodyB.y : 0;

      const vAx = j.bodyA ? j.bodyA.vx - j.bodyA.omega * rAy : 0;
      const vAy = j.bodyA ? j.bodyA.vy + j.bodyA.omega * rAx : 0;
      const vBx = j.bodyB ? j.bodyB.vx - j.bodyB.omega * rBy : 0;
      const vBy = j.bodyB ? j.bodyB.vy + j.bodyB.omega * rBx : 0;

      const relV = (vBx - vAx) * nx + (vBy - vAy) * ny;
      const rACrossN = rAx * ny - rAy * nx;
      const rBCrossN = rBx * ny - rBy * nx;
      const k = invMA + invMB + rACrossN * rACrossN * invIA + rBCrossN * rBCrossN * invIB;
      if (k <= 1e-9) continue;

      const bias = (j.stiffness * 0.45 / dt) * err;
      const impulse = -(relV * (1 - j.damping * 0.2) + bias) / k;

      const px = impulse * nx;
      const py = impulse * ny;

      if (j.bodyA && !j.bodyA.isStatic) {
        this.wakeBody(j.bodyA);
        j.bodyA.vx -= px * invMA;
        j.bodyA.vy -= py * invMA;
        j.bodyA.omega -= (rAx * py - rAy * px) * invIA;
      }
      if (j.bodyB && !j.bodyB.isStatic) {
        this.wakeBody(j.bodyB);
        j.bodyB.vx += px * invMB;
        j.bodyB.vy += py * invMB;
        j.bodyB.omega += (rBx * py - rBy * px) * invIB;
      }
    }
  }
}
