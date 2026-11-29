// Visual effects (particles, shockwaves, scorch marks, confetti, screen shake) and WebAudio synth

export class FXManager {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.flashes = [];
    this.scorches = [];
    this.confetti = [];
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.muted = false;
    this.audioCtx = null;
    this.rngState = 1337;
  }

  seed(s) {
    this.rngState = (s >>> 0) || 1;
  }

  rand() {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  clear() {
    this.particles = [];
    this.rings = [];
    this.flashes = [];
    this.scorches = [];
    this.confetti = [];
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  unlockAudio() {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  playImpact(impulse) {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const vol = Math.min(0.28, Math.max(0.02, impulse / 1800));
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120 + this.rand() * 50, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playSpawn() {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.07);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playBoom() {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.1));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 0.32);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playWinJingle() {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.audioCtx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  spawnDust(x, y, count = 6, color = '#d6c5a9') {
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2;
      const spd = 30 + this.rand() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 25,
        r: 2.5 + this.rand() * 4.5,
        life: 0.35 + this.rand() * 0.3,
        maxLife: 0.65,
        color,
        gravity: 160,
      });
    }
  }

  spawnExplosion(x, y, radius = 190) {
    this.rings.push({ x, y, r: 12, maxR: radius, life: 0.38, maxLife: 0.38 });
    this.flashes.push({ x, y, r: radius * 0.65, life: 0.16, maxLife: 0.16 });
    this.scorches.push({ x, y, r: 28 + this.rand() * 24, alpha: 0.45 });
    if (this.scorches.length > 24) this.scorches.shift();

    // Sparks + smoke
    const colors = ['#fff3b0', '#ff9f1c', '#ff5400', '#3d342c'];
    for (let i = 0; i < 34; i++) {
      const a = this.rand() * Math.PI * 2;
      const spd = 90 + this.rand() * 380;
      const isSmoke = i > 22;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd * (isSmoke ? 0.45 : 1),
        vy: Math.sin(a) * spd * (isSmoke ? 0.45 : 1) - 40,
        r: isSmoke ? 10 + this.rand() * 12 : 3 + this.rand() * 5,
        life: isSmoke ? 0.6 + this.rand() * 0.4 : 0.35 + this.rand() * 0.3,
        maxLife: 0.9,
        color: colors[i % colors.length],
        gravity: isSmoke ? -40 : 280,
      });
    }

    this.shakeTime = 0.28;
    this.shakeMag = Math.max(this.shakeMag, 12);
    this.playBoom();
  }

  spawnConfetti(width = 1280) {
    const palette = ['#ffd43b', '#ff6b6b', '#4dabf7', '#51cf66', '#f06595', '#ffa94d'];
    for (let i = 0; i < 90; i++) {
      this.confetti.push({
        x: this.rand() * width,
        y: -20 - this.rand() * 180,
        vx: (this.rand() - 0.5) * 180,
        vy: 120 + this.rand() * 220,
        rot: this.rand() * Math.PI * 2,
        vrot: (this.rand() - 0.5) * 10,
        w: 7 + this.rand() * 6,
        h: 4 + this.rand() * 4,
        color: palette[i % palette.length],
        life: 3.5 + this.rand() * 1.5,
      });
    }
    this.playWinJingle();
  }

  step(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
      else r.r = r.maxR * (1 - (r.life / r.maxLife) ** 2);
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) this.flashes.splice(i, 1);
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.vx += Math.sin(c.life * 6 + i) * 60 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / 0.28;
      this.shakeX = (this.rand() * 2 - 1) * this.shakeMag * decay;
      this.shakeY = (this.rand() * 2 - 1) * this.shakeMag * decay;
      if (this.shakeTime === 0) this.shakeMag = 0;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }
}
