// Canvas 2D renderer: workshop blueprint backdrop, procedural material textures, FX, joints, and HUD accents

export function renderWorld(ctx, world, fx, uiState, stats) {
  const W = world.width;
  const H = world.height;
  const floorY = world.floorY;

  ctx.save();
  ctx.translate(fx.shakeX, fx.shakeY);

  // 1. Blueprint workshop sky gradient
  const bg = ctx.createLinearGradient(0, 0, 0, floorY);
  bg.addColorStop(0, '#132238');
  bg.addColorStop(0.6, '#1a2f4b');
  bg.addColorStop(1, '#233c5c');
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // Blueprint grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(130, 185, 255, 0.07)';
  ctx.beginPath();
  for (let x = 0; x <= W; x += 32) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, floorY);
  }
  for (let y = 0; y <= floorY; y += 32) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(130, 185, 255, 0.14)';
  ctx.beginPath();
  for (let x = 0; x <= W; x += 128) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, floorY);
  }
  for (let y = 0; y <= floorY; y += 128) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();

  // Gravity direction subtle watermark arrow
  if (world.gravityY < 0) {
    ctx.fillStyle = 'rgba(130, 210, 255, 0.09)';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲ INVERTED GRAVITY ▲', W * 0.5, 130);
  }

  // 2. Scorch decals
  for (const s of fx.scorches) {
    const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, s.r);
    g.addColorStop(0, `rgba(15, 12, 10, ${s.alpha})`);
    g.addColorStop(0.6, `rgba(40, 28, 18, ${s.alpha * 0.5})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Workshop floor
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, H);
  floorGrad.addColorStop(0, '#3a4654');
  floorGrad.addColorStop(1, '#202730');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(-20, floorY, W + 40, H - floorY + 20);

  // Hazard trim along floor top
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, floorY, W, 7);
  ctx.clip();
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, floorY, W, 7);
  ctx.fillStyle = '#1e293b';
  for (let x = -16; x < W + 16; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    ctx.lineTo(x + 12, floorY);
    ctx.lineTo(x + 4, floorY + 7);
    ctx.lineTo(x - 8, floorY + 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 4. Motion trails
  for (const b of world.bodies) {
    if (!b.trail || b.trail.length < 2) continue;
    for (let i = 0; i < b.trail.length; i++) {
      const t = b.trail[i];
      const alpha = ((i + 1) / b.trail.length) * 0.22;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = b.material.accent;
      if (b.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-b.hw * 0.9, -b.hh * 0.9, b.w * 0.9, b.h * 0.9);
      }
      ctx.restore();
    }
  }

  // 5. Soft drop shadows
  ctx.fillStyle = 'rgba(7, 12, 22, 0.34)';
  for (const b of world.bodies) {
    ctx.save();
    ctx.translate(b.x + 5, b.y + 7);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-b.hw, -b.hh, b.w, b.h);
    }
    ctx.restore();
  }

  // 6. Joints (behind bodies or between)
  for (const j of world.joints) {
    const pA = j.bodyA ? world.localToWorld(j.bodyA, j.localA) : j.worldA;
    const pB = j.bodyB ? world.localToWorld(j.bodyB, j.localB) : j.worldB;
    ctx.save();
    ctx.strokeStyle = j.color || '#cbd5e1';
    ctx.lineWidth = j.thickness || 3;
    ctx.lineCap = 'round';
    if (j.isRope) {
      ctx.setLineDash([7, 4]);
    }
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(pA.x, pA.y, 3.2, 0, Math.PI * 2);
    ctx.arc(pB.x, pB.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. Bodies
  for (const b of world.bodies) {
    drawBody(ctx, b, world.time);
  }

  // 8. Tool interactive previews
  if (uiState) {
    if (uiState.plankStart && uiState.mouse) {
      const s = uiState.plankStart;
      const m = uiState.mouse;
      const dx = m.x - s.x;
      const dy = m.y - s.y;
      const len = Math.max(30, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate((s.x + m.x) * 0.5, (s.y + m.y) * 0.5);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillRect(-len * 0.5, -10, len, 20);
      ctx.strokeRect(-len * 0.5, -10, len, 20);
      ctx.restore();
    }

    if (uiState.ropeAnchor) {
      const pA = uiState.ropeAnchor.body
        ? world.localToWorld(uiState.ropeAnchor.body, uiState.ropeAnchor.local)
        : uiState.ropeAnchor.world;
      const m = uiState.mouse || pA;
      ctx.save();
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.restore();
    }

    if (uiState.grabBody && uiState.mouse) {
      const b = uiState.grabBody;
      const wp = world.localToWorld(b, uiState.grabLocal);
      const m = uiState.mouse;
      // Spring line
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 5, 0, Math.PI * 2);
      ctx.arc(m.x, m.y, 5, 0, Math.PI * 2);
      ctx.fill();

      // Predicted throw trajectory arc from current velocity or pull vector
      const vx = (m.x - wp.x) * 8 + b.vx * 0.35;
      const vy = (m.y - wp.y) * 8 + b.vy * 0.35;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      for (let i = 1; i <= 10; i++) {
        const t = i * 0.055;
        const px = b.x + vx * t;
        const py = b.y + vy * t + 0.5 * world.gravityY * t * t;
        if (py > floorY) break;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2, 5.5 - i * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 9. Explosion flashes & shockwave rings
  for (const f of fx.flashes) {
    const a = f.life / f.maxLife;
    const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r);
    g.addColorStop(0, `rgba(255, 255, 235, ${a})`);
    g.addColorStop(0.45, `rgba(255, 175, 45, ${a * 0.85})`);
    g.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const r of fx.rings) {
    const a = r.life / r.maxLife;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 220, 120, ${a * 0.9})`;
    ctx.lineWidth = 4 + a * 6;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 10. Particles
  for (const p of fx.particles) {
    const a = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 11. Confetti
  for (const c of fx.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
    ctx.restore();
  }

  // 12. All-stars victory banner
  if (stats && stats.allStarsWon) {
    ctx.save();
    const bw = 460;
    const bh = 68;
    const bx = (W - bw) * 0.5;
    const by = 82;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 3;
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd43b';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ ALL STARS DOWN! ★', W * 0.5, by + 26);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(`Bodies: ${stats.bodiesSpawned}  |  Biggest Blast: ${Math.round(stats.biggestBlast)}  |  Press R to Reset`, W * 0.5, by + 50);
    ctx.restore();
  }

  ctx.restore();
}

function drawBody(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);

  if (b.isStar) {
    drawStarBody(ctx, b, time);
    ctx.restore();
    return;
  }

  const mat = b.material;
  if (b.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.hitFlash > 0.2 ? '#fff4d6' : mat.fill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = mat.stroke;
    ctx.stroke();

    if (b.isWheel) {
      // Tire tread & hubcap
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.55, 0);
      ctx.lineTo(b.r * 0.55, 0);
      ctx.moveTo(0, -b.r * 0.55);
      ctx.lineTo(0, b.r * 0.55);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else if (mat.name === 'steel') {
      const g = ctx.createLinearGradient(-b.r, -b.r, b.r, b.r);
      g.addColorStop(0, 'rgba(255,255,255,0.35)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.25)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, b.r - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (mat.name === 'rubber') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.68, -Math.PI * 0.8, -Math.PI * 0.25);
      ctx.stroke();
    } else if (mat.name === 'ice') {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.45, -b.r * 0.2);
      ctx.lineTo(b.r * 0.2, -b.r * 0.55);
      ctx.stroke();
    } else {
      // Wood ring
      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.7, 0);
      ctx.lineTo(b.r * 0.7, 0);
      ctx.stroke();
    }
  } else {
    // Box
    ctx.fillStyle = b.hitFlash > 0.2 ? '#fff4d6' : mat.fill;
    ctx.fillRect(-b.hw, -b.hh, b.w, b.h);

    if (b.isStatic) {
      // Static girder look
      ctx.fillStyle = '#334155';
      ctx.fillRect(-b.hw, -b.hh, b.w, b.h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(-b.hw, -b.hh, b.w, b.h);
    } else if (mat.name === 'wood') {
      ctx.strokeStyle = 'rgba(110, 66, 25, 0.35)';
      ctx.lineWidth = 1.3;
      const lines = Math.max(2, Math.floor(b.h / 11));
      for (let i = 1; i < lines; i++) {
        const y = -b.hh + (b.h * i) / lines;
        ctx.beginPath();
        ctx.moveTo(-b.hw + 3, y);
        ctx.lineTo(b.hw - 3, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(-b.hw, -b.hh, b.w, 3);
    } else if (mat.name === 'steel') {
      const g = ctx.createLinearGradient(-b.hw, -b.hh, b.hw, b.hh);
      g.addColorStop(0, 'rgba(255,255,255,0.28)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.2)');
      ctx.fillStyle = g;
      ctx.fillRect(-b.hw, -b.hh, b.w, b.h);
      // Corner rivets
      if (b.w >= 24 && b.h >= 24) {
        ctx.fillStyle = '#dce6f2';
        for (const rx of [-b.hw + 5, b.hw - 5]) {
          for (const ry of [-b.hh + 5, b.hh - 5]) {
            ctx.beginPath();
            ctx.arc(rx, ry, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else if (mat.name === 'ice') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(-b.hw + 3, -b.hh + 3);
      ctx.lineTo(-b.hw + b.w * 0.45, -b.hh + 3);
      ctx.lineTo(-b.hw + 3, -b.hh + b.h * 0.45);
      ctx.closePath();
      ctx.fill();
    } else if (mat.name === 'rubber') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-b.hw + 3, -b.hh + 3, b.w - 6, 5);
    } else if (mat.name === 'tnt') {
      // TNT crate band + label
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-b.hw + 2, -9, b.w - 4, 18);
      ctx.fillStyle = '#991b1b';
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 1);
    }

    ctx.lineWidth = 2;
    ctx.strokeStyle = b.isStatic ? '#94a3b8' : mat.stroke;
    ctx.strokeRect(-b.hw, -b.hh, b.w, b.h);
  }

  ctx.restore();
}

function drawStarBody(ctx, b, time) {
  const pulse = 1 + Math.sin(time * 5 + b.id) * 0.08;
  const r = b.r * pulse;

  // Glow
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.7);
  glow.addColorStop(0, b.starCollected ? 'rgba(148, 163, 184, 0.35)' : 'rgba(255, 224, 102, 0.65)');
  glow.addColorStop(1, 'rgba(255, 212, 59, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
  ctx.fill();

  // 5-point star
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.46;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = b.starCollected ? '#94a3b8' : '#ffd43b';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = b.starCollected ? '#475569' : '#b45309';
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
