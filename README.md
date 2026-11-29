# TOPPLEWORKS

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/AdnanBoot/physics-sandbox-game-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/AdnanBoot/physics-sandbox-game-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

Built for the [make.fun "Make the best physics sandbox game" bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

TOPPLEWORKS is a 2D rigid-body physics sandbox powered by a custom from-scratch Canvas 2D engine (SAT collision detection, sequential impulse solver, Coulomb friction, restitution, sleeping bodies, spatial-hash broadphase, and distance/rope/axle joints) with procedural workshop visuals and a WebAudio synth.

## How to Play

Knock all **3 golden stars** down to the workshop floor to trigger the victory banner and confetti!

### Controls
- **1–8**: Select tool
  1. **Box** — spawn a crate of the selected material
  2. **Ball** — spawn a sphere of the selected material
  3. **Beam** — click and drag to size and angle a plank
  4. **Grab** — spring-grab any dynamic body and fling it (shows throw trajectory)
  5. **Bomb** — detonate an explosion with radial impulse, shockwave, particles, and scorch mark
  6. **Rain** — hold to shower random shapes
  7. **Rope** — click two points/bodies to link with a spring rope
  8. **Erase** — click or drag to remove bodies
- **Q** (or material swatches): Cycle material — **Wood**, **Steel**, **Rubber**, **Ice**, **TNT** (detonates on hard impact or chain-reacts in blasts)
- **A / D** or **← / →**: Drive the wheeled cart
- **Space**: Pause / Resume
- **G**: Flip gravity
- **M**: Mute / Unmute sound
- **R**: Reset scene
- **Toolbar Presets**: Spawn a **Wrecking Ball**, **Tower**, **Pyramid**, **Bridge**, **Castle**, **Ramp+Cart**, or toggle **Slow-Mo**

## Local Play

```bash
node serve.ts
```

Then open `http://localhost:8080` in a desktop browser.

## License

MIT — see [LICENSE](LICENSE).
