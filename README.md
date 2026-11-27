# Model 1857 12-Pounder Napoleon Field Cannon

A 100% procedural 3D **Model 1857 12-Pounder Napoleon Smoothbore Field Cannon** built with **Three.js WebGPU (`three/webgpu`)** and **TSL (`three/tsl`)**, featuring live synchronized orthographic technical blueprint drawings. Zero Blender, zero external 3D assets, and zero image/HDR textures.

**Live Demo:** https://celechrom.github.io/napoleon-1857-cannon/

## Features

- **100% Procedural Geometry**:
  - 66-inch bronze tube (`LatheGeometry`) with removable upper-front cutaway quadrant revealing the hollow bore, powder cartridge, and projectile.
  - No. 1 white-oak field carriage with twin cheeks, wrought-iron trunnion caps, axletree, lunette ring, swinging tar bucket, and mechanically linked helical elevating screw.
  - Pair of 57-inch 14-spoke dished artillery wheels coupled to recoil travel.
  - Bore-aligned loading props (red flannel powder bag, 12-lb shot/case/canister on wooden sabot, and combined sponge/rammer staff).
- **100% Procedural TSL Shaders (`three/tsl`)**:
  - Gunmetal bronze patina, turning rings, muzzle soot, and real-time chamber thermal glow.
  - Olive-drab painted white oak with worn timber grain and ground dust, hammered wrought iron, machined brass/copper, proving ground recoil tracks, and atmospheric sky dome.
  - Volumetric muzzle flash, bore pressure gas core, and 42-puff black-powder smoke plume.
- **Live Orthographic Technical Blueprints**:
  - **Plate A**: Live WebGPU orthographic side elevation with bore thermal/pressure heatmap and projected drafting dimensions (elevation protractor arc, screw stroke, recoil displacement, chamber pressure, muzzle velocity).
  - **Plate B**: Live orthographic Plan / Front Muzzle / Breech views.
  - **Plate C**: Real-time interior chamber pressure $P(t)$ curve and RK4 aerodynamic-drag ballistic trajectory $y(x)$ plot synchronized with the flying 3D shot.
- **Interactive Controls & Procedural Web Audio**:
  - Elevation (`-5°` to `+15°`), powder charge (`1.0` to `2.5 lb`), ammunition (`Solid`, `Case`, `Canister`), slow-motion (`1.0x`, `0.25x`, `0.1x`), barrel cutaway, and full/step/quick load drill with synthesized Web Audio sound effects.

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
