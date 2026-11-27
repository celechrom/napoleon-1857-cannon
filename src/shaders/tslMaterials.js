import * as THREE from 'three/webgpu';
import {
  MeshStandardNodeMaterial,
  MeshBasicNodeMaterial,
  LineBasicNodeMaterial,
  DoubleSide,
  FrontSide,
  BackSide
} from 'three/webgpu';
import {
  Fn,
  uniform,
  float,
  vec2,
  vec3,
  vec4,
  color,
  positionLocal,
  positionWorld,
  normalLocal,
  normalWorld,
  normalView,
  cameraPosition,
  uv,
  time,
  sin,
  cos,
  abs,
  pow,
  clamp,
  mix,
  smoothstep,
  step,
  dot,
  normalize,
  length,
  fract,
  floor,
  max,
  min,
  mx_noise_float,
  mx_fractal_noise_float,
  mx_worley_noise_float
} from 'three/tsl';

/**
 * Shared reactive TSL uniforms updated every frame from the simulation state.
 */
export const shaderUniforms = {
  uBarrelHeat: uniform(0.0),       // 0..1 thermal glow around chamber/breech
  uChamberPressure: uniform(0.0),  // 0..1 normalized instantaneous bore pressure
  uWaveFrontX: uniform(-0.55),     // -0.55..1.05 axial bore wave position (m)
  uFlashIntensity: uniform(0.0),   // 0..1 muzzle & vent flash intensity
  uCutaway: uniform(0.0),          // 0..1 cutaway state
  uRecoilX: uniform(0.0)           // carriage recoil displacement (m)
};

/**
 * Creates all 100% procedural Three.js WebGPU / TSL materials.
 * Zero external image textures, zero CanvasTexture, zero DataTexture.
 */
export function createProceduralMaterials() {
  // ---------------------------------------------------------------------------
  // 1. 1857 90/10 Gunmetal Bronze (cast bronze patina, turning rings, soot, heat)
  // ---------------------------------------------------------------------------
  const bronze = new MeshStandardNodeMaterial({
    metalness: 0.86,
    roughness: 0.34
  });

  const bronzeColorFn = Fn(() => {
    const p = positionLocal;
    const patinaNoise = mx_fractal_noise_float(p.mul(7.5)).mul(0.5).add(0.5);
    const fineGrain = mx_noise_float(p.mul(42.0)).mul(0.5).add(0.5);
    const turningRings = sin(p.x.mul(175.0)).mul(0.5).add(0.5);

    const warmBronze = color(0x9b8244);
    const agedPatina = color(0x4b4227);
    const highlightGold = color(0xc6a85c);

    // Base patina variation + fine machining streak modulation
    let col = mix(agedPatina, warmBronze, patinaNoise.mul(0.75).add(0.18));
    col = mix(col, highlightGold, turningRings.mul(0.16).add(fineGrain.mul(0.08)));

    // Muzzle carbon fouling toward x > 0.84
    const sootMask = smoothstep(0.84, 1.02, p.x);
    col = mix(col, color(0x1b1917), sootMask.mul(0.72));

    // Vent soot darkening around x = -0.49, y > 0.1
    const ventDist = length(p.sub(vec3(-0.49, 0.145, 0.0)));
    const ventSoot = smoothstep(0.14, 0.02, ventDist).mul(0.55);
    col = mix(col, color(0x1c1917), ventSoot);

    return col;
  });

  const bronzeRoughFn = Fn(() => {
    const p = positionLocal;
    const micro = mx_noise_float(p.mul(36.0)).mul(0.5).add(0.5);
    const soot = smoothstep(0.84, 1.02, p.x);
    return clamp(float(0.24).add(micro.mul(0.18)).add(soot.mul(0.38)), 0.18, 0.85);
  });

  const bronzeEmissiveFn = Fn(() => {
    const p = positionLocal;
    const viewDir = normalize(cameraPosition.sub(positionWorld));
    const fresnel = pow(float(1.0).sub(clamp(dot(normalize(normalWorld), viewDir), 0.0, 1.0)), 3.2);
    const skyTint = color(0x52462b).mul(fresnel).mul(0.22);

    // Chamber thermal glow focused near breech (-0.54 .. 0.15)
    const chamberMask = smoothstep(0.45, -0.48, p.x);
    const heatGlow = color(0xff5218).mul(shaderUniforms.uBarrelHeat).mul(chamberMask).mul(0.85);

    return skyTint.add(heatGlow);
  });

  bronze.colorNode = bronzeColorFn();
  bronze.roughnessNode = bronzeRoughFn();
  bronze.emissiveNode = bronzeEmissiveFn();

  // ---------------------------------------------------------------------------
  // 2. Machined Bronze Cutaway Cross-Section Face (bright brassy + hatching)
  // ---------------------------------------------------------------------------
  const bronzeCutFace = new MeshStandardNodeMaterial({
    metalness: 0.9,
    roughness: 0.25,
    side: DoubleSide
  });

  bronzeCutFace.colorNode = Fn(() => {
    const p = positionLocal;
    const hatch = smoothstep(0.45, 0.65, sin(p.x.add(p.y).add(p.z).mul(190.0)).mul(0.5).add(0.5));
    return mix(color(0xc9a34c), color(0xe2c472), hatch.mul(0.45).add(0.3));
  })();

  bronzeCutFace.emissiveNode = Fn(() => {
    const p = positionLocal;
    const wave = smoothstep(0.22, 0.0, abs(p.x.sub(shaderUniforms.uWaveFrontX)));
    const behindWave = smoothstep(shaderUniforms.uWaveFrontX.add(0.08), -0.55, p.x);
    const pressureGlow = color(0xff5c1a)
      .mul(shaderUniforms.uChamberPressure)
      .mul(behindWave.mul(0.6).add(wave.mul(0.9)))
      .mul(0.65);
    const heatGlow = color(0xd93814).mul(shaderUniforms.uBarrelHeat).mul(0.35);
    return pressureGlow.add(heatGlow);
  })();

  // ---------------------------------------------------------------------------
  // 3. Olive-Drab Painted White Oak Carriage Wood (with grain & dust)
  // ---------------------------------------------------------------------------
  const oakWood = new MeshStandardNodeMaterial({
    metalness: 0.05,
    roughness: 0.78
  });

  oakWood.colorNode = Fn(() => {
    const p = positionLocal;
    // Stretched 3D wood grain along carriage length (X)
    const grain = mx_fractal_noise_float(vec3(p.x.mul(2.5), p.y.mul(22.0), p.z.mul(22.0)))
      .mul(0.5)
      .add(0.5);
    const wearNoise = mx_fractal_noise_float(p.mul(5.0)).mul(0.5).add(0.5);

    const oliveDark = color(0x3b442e);
    const oliveLight = color(0x525d3f);
    const rawTimber = color(0x7c5b3a);

    let col = mix(oliveDark, oliveLight, grain);
    // Worn edges expose warm white oak underneath
    const wearMask = smoothstep(0.66, 0.88, wearNoise);
    col = mix(col, rawTimber, wearMask.mul(0.55));

    // Lower proving-ground dust near ground plane
    const dustMask = smoothstep(0.28, 0.0, positionWorld.y);
    col = mix(col, color(0x6d614e), dustMask.mul(0.42));

    return col;
  })();

  // ---------------------------------------------------------------------------
  // 4. Raw Seasoned White Oak (spokes, rammer staff, handspike, sabot)
  // ---------------------------------------------------------------------------
  const rawOak = new MeshStandardNodeMaterial({
    metalness: 0.04,
    roughness: 0.72
  });

  rawOak.colorNode = Fn(() => {
    const p = positionLocal;
    const grain = mx_fractal_noise_float(vec3(p.x.mul(3.0), p.y.mul(26.0), p.z.mul(26.0)))
      .mul(0.5)
      .add(0.5);
    return mix(color(0x6e4e2e), color(0xa57c4e), grain);
  })();

  // ---------------------------------------------------------------------------
  // 5. Forged Wrought Iron (hammered scale + subtle oxide warmth)
  // ---------------------------------------------------------------------------
  const wroughtIron = new MeshStandardNodeMaterial({
    metalness: 0.82,
    roughness: 0.52
  });

  wroughtIron.colorNode = Fn(() => {
    const p = positionLocal;
    const hammer = mx_worley_noise_float(p.mul(24.0));
    const rust = mx_fractal_noise_float(p.mul(9.0)).mul(0.5).add(0.5);
    const base = mix(color(0x1f2226), color(0x363a40), hammer.mul(0.7));
    return mix(base, color(0x4b3324), smoothstep(0.68, 0.92, rust).mul(0.45));
  })();

  wroughtIron.roughnessNode = Fn(() => {
    const hammer = mx_worley_noise_float(positionLocal.mul(24.0));
    return clamp(float(0.36).add(hammer.mul(0.32)), 0.3, 0.78);
  })();

  // ---------------------------------------------------------------------------
  // 6. Machined Brass & Copper Fittings
  // ---------------------------------------------------------------------------
  const brass = new MeshStandardNodeMaterial({
    metalness: 0.92,
    roughness: 0.24
  });
  brass.colorNode = Fn(() => {
    const n = mx_noise_float(positionLocal.mul(32.0)).mul(0.5).add(0.5);
    return mix(color(0xb59038), color(0xd8b860), n);
  })();

  const copper = new MeshStandardNodeMaterial({
    metalness: 0.9,
    roughness: 0.28
  });
  copper.colorNode = Fn(() => {
    const n = mx_noise_float(positionLocal.mul(28.0)).mul(0.5).add(0.5);
    return mix(color(0xa25432), color(0xcc774c), n);
  })();

  // ---------------------------------------------------------------------------
  // 7. Cast-Iron Cannonball & Tar Bucket
  // ---------------------------------------------------------------------------
  const castIronShot = new MeshStandardNodeMaterial({
    metalness: 0.78,
    roughness: 0.48
  });
  castIronShot.colorNode = Fn(() => {
    const pits = mx_worley_noise_float(positionLocal.mul(38.0));
    return mix(color(0x1d2024), color(0x3a3f46), pits);
  })();

  const tarBucketMat = new MeshStandardNodeMaterial({
    metalness: 0.15,
    roughness: 0.65
  });
  tarBucketMat.colorNode = Fn(() => {
    const n = mx_fractal_noise_float(positionLocal.mul(12.0)).mul(0.5).add(0.5);
    return mix(color(0x171412), color(0x302924), n);
  })();

  // ---------------------------------------------------------------------------
  // 8. Red Flannel Powder Cartridge Bag & Sheepskin Sponge & Rope
  // ---------------------------------------------------------------------------
  const powderBag = new MeshStandardNodeMaterial({
    metalness: 0.02,
    roughness: 0.9
  });
  powderBag.colorNode = Fn(() => {
    const p = positionLocal;
    const weave = sin(p.x.mul(260.0)).mul(sin(p.y.add(p.z).mul(260.0))).mul(0.5).add(0.5);
    const fold = mx_fractal_noise_float(p.mul(16.0)).mul(0.5).add(0.5);
    return mix(color(0x7c1d18), color(0xb4352a), weave.mul(0.35).add(fold.mul(0.65)));
  })();

  const spongeMat = new MeshStandardNodeMaterial({
    metalness: 0.0,
    roughness: 0.95
  });
  spongeMat.colorNode = Fn(() => {
    const n = mx_worley_noise_float(positionLocal.mul(40.0));
    return mix(color(0xb09e7b), color(0xdfd1b2), n);
  })();

  const ropeMat = new MeshStandardNodeMaterial({
    metalness: 0.02,
    roughness: 0.92
  });
  ropeMat.colorNode = Fn(() => {
    const twist = sin(positionLocal.x.mul(180.0).add(positionLocal.y.mul(120.0))).mul(0.5).add(0.5);
    return mix(color(0x88724e), color(0xb79f72), twist);
  })();

  // ---------------------------------------------------------------------------
  // 9. Proving Ground Earth, Grass & Recoil Wheel Tracks
  // ---------------------------------------------------------------------------
  const provingGround = new MeshStandardNodeMaterial({
    metalness: 0.0,
    roughness: 0.94
  });

  provingGround.colorNode = Fn(() => {
    const w = positionWorld;
    const macro = mx_fractal_noise_float(vec3(w.x.mul(0.18), 0.0, w.z.mul(0.18))).mul(0.5).add(0.5);
    const micro = mx_noise_float(vec3(w.x.mul(3.8), 0.0, w.z.mul(3.8))).mul(0.5).add(0.5);

    const earth = mix(color(0x524634), color(0x6e5d44), micro);
    const dryGrass = mix(color(0x4b5333), color(0x676f43), macro);
    let col = mix(earth, dryGrass, smoothstep(0.36, 0.72, macro));

    // Wheel recoil tracks at z ≈ ±0.76, x in [-2.8, 0.5]
    const trackL = smoothstep(0.11, 0.03, abs(w.z.add(0.76)));
    const trackR = smoothstep(0.11, 0.03, abs(w.z.sub(0.76)));
    const trackX = smoothstep(-3.0, -2.5, w.x).mul(smoothstep(0.65, 0.25, w.x));
    const wheelTracks = max(trackL, trackR).mul(trackX);

    // Trail spade furrow at z ≈ 0, x in [-3.4, -1.9]
    const furrowZ = smoothstep(0.12, 0.02, abs(w.z));
    const furrowX = smoothstep(-3.5, -3.0, w.x).mul(smoothstep(-1.7, -2.1, w.x));
    const furrow = furrowZ.mul(furrowX);

    col = mix(col, color(0x2e261c), clamp(wheelTracks.add(furrow).mul(0.68), 0.0, 0.8));

    // Distance atmospheric blend into warm haze
    const distFade = smoothstep(28.0, 82.0, length(vec2(w.x, w.z)));
    col = mix(col, color(0x9fb0b8), distFade.mul(0.85));

    return col;
  })();

  // ---------------------------------------------------------------------------
  // 10. Procedural Sky Dome (daylight gradient + sun disc + wispy clouds)
  // ---------------------------------------------------------------------------
  const skyDome = new MeshBasicNodeMaterial({
    side: BackSide,
    depthWrite: false
  });

  skyDome.colorNode = Fn(() => {
    const dir = normalize(positionLocal);
    const upAmt = clamp(dir.y, 0.0, 1.0);
    const horizon = color(0xc9d8de);
    const midSky = color(0x6b94b8);
    const zenith = color(0x2d5480);

    let sky = mix(horizon, midSky, smoothstep(0.0, 0.35, upAmt));
    sky = mix(sky, zenith, smoothstep(0.3, 0.92, upAmt));

    // Sun direction matching directional key light
    const sunDir = normalize(vec3(0.55, 0.58, 0.6));
    const sunCos = max(dot(dir, sunDir), 0.0);
    const sunHalo = pow(sunCos, 14.0).mul(0.45);
    const sunDisc = smoothstep(0.997, 0.9994, sunCos);
    sky = sky.add(color(0xfff0cf).mul(sunHalo)).add(color(0xfffbe8).mul(sunDisc.mul(1.2)));

    // Subtle procedural high-altitude clouds
    const cloudCoord = vec3(dir.x.mul(3.2).add(time.mul(0.004)), dir.y.mul(6.0), dir.z.mul(3.2));
    const cloud = mx_fractal_noise_float(cloudCoord).mul(0.5).add(0.5);
    const cloudBand = smoothstep(0.06, 0.38, upAmt).mul(smoothstep(0.54, 0.78, cloud));
    sky = mix(sky, color(0xeef3f6), cloudBand.mul(0.45));

    return sky;
  })();

  // ---------------------------------------------------------------------------
  // 11. Muzzle Flame & Bore Pressure Gas Core (TSL additive shaders)
  // ---------------------------------------------------------------------------
  const muzzleFlame = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: DoubleSide
  });

  muzzleFlame.colorNode = Fn(() => {
    const p = positionLocal;
    const n = mx_noise_float(vec3(p.x.mul(7.0).sub(time.mul(18.0)), p.y.mul(10.0), p.z.mul(10.0)))
      .mul(0.5)
      .add(0.5);
    const core = smoothstep(0.9, 0.05, p.x);
    const hot = mix(color(0xff4a0a), color(0xfff3b8), clamp(core.mul(0.8).add(n.mul(0.4)), 0.0, 1.0));
    return hot.mul(shaderUniforms.uFlashIntensity).mul(1.8);
  })();

  muzzleFlame.opacityNode = Fn(() => {
    const p = positionLocal;
    const n = mx_noise_float(vec3(p.x.mul(8.0).sub(time.mul(16.0)), p.y.mul(9.0), p.z.mul(9.0)))
      .mul(0.5)
      .add(0.5);
    const radialFade = smoothstep(0.5, 0.0, length(vec2(p.y, p.z)));
    const tipFade = smoothstep(1.0, 0.1, p.x);
    return clamp(radialFade.mul(tipFade).mul(n.mul(0.8).add(0.35)).mul(shaderUniforms.uFlashIntensity), 0.0, 1.0);
  })();

  const pressureCore = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: DoubleSide
  });

  pressureCore.colorNode = Fn(() => {
    const p = positionLocal; // x in [-0.52..1.02]
    const n = mx_noise_float(vec3(p.x.mul(12.0).sub(time.mul(24.0)), p.y.mul(18.0), p.z.mul(18.0)))
      .mul(0.5)
      .add(0.5);
    const wavePeak = smoothstep(0.28, 0.0, abs(p.x.sub(shaderUniforms.uWaveFrontX)));
    const insideWave = step(p.x, shaderUniforms.uWaveFrontX.add(0.05));
    const intensity = shaderUniforms.uChamberPressure.mul(insideWave).mul(float(0.6).add(wavePeak.mul(0.9)));
    const plasmaCol = mix(color(0xff4800), color(0xfff1a8), clamp(wavePeak.mul(0.75).add(n.mul(0.35)), 0.0, 1.0));
    return plasmaCol.mul(intensity).mul(1.9);
  })();

  pressureCore.opacityNode = Fn(() => {
    const p = positionLocal;
    const insideWave = step(p.x, shaderUniforms.uWaveFrontX.add(0.05));
    const breechFade = smoothstep(-0.56, -0.45, p.x);
    return clamp(insideWave.mul(breechFade).mul(shaderUniforms.uChamberPressure).mul(0.92), 0.0, 0.95);
  })();

  // ---------------------------------------------------------------------------
  // 12. Layer-1 Orthographic Blueprint Technical Drawing Materials
  // ---------------------------------------------------------------------------
  const blueprintSolid = new MeshBasicNodeMaterial({
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });

  blueprintSolid.colorNode = Fn(() => {
    const nView = normalize(normalView);
    const contour = pow(float(1.0).sub(clamp(abs(nView.z), 0.0, 1.0)), 2.2);
    const shade = clamp(nView.y.mul(0.35).add(0.5), 0.0, 1.0);
    const baseNavy = mix(color(0x071a30), color(0x0e2f52), shade);
    return mix(baseNavy, color(0x3ba8e8), contour.mul(0.52));
  })();

  const blueprintBarrelSolid = new MeshBasicNodeMaterial({
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });

  blueprintBarrelSolid.colorNode = Fn(() => {
    const p = positionLocal;
    const nView = normalize(normalView);
    const contour = pow(float(1.0).sub(clamp(abs(nView.z), 0.0, 1.0)), 2.2);
    const shade = clamp(nView.y.mul(0.35).add(0.5), 0.0, 1.0);
    let col = mix(color(0x081e38), color(0x11365e), shade);
    col = mix(col, color(0x4bc0ff), contour.mul(0.55));

    // Live interior chamber pressure & bore thermal gradient mapped onto blueprint tube
    const boreZone = step(-0.54, p.x).mul(step(p.x, 1.02));
    const behindFront = smoothstep(shaderUniforms.uWaveFrontX.add(0.08), shaderUniforms.uWaveFrontX.sub(0.35), p.x);
    const waveFront = smoothstep(0.18, 0.0, abs(p.x.sub(shaderUniforms.uWaveFrontX)));
    const pHeat = shaderUniforms.uChamberPressure.mul(boreZone).mul(behindFront.mul(0.65).add(waveFront.mul(1.0)));

    const pressureColor = mix(color(0xff5e1a), color(0xffe173), waveFront);
    col = mix(col, pressureColor, clamp(pHeat.mul(0.95), 0.0, 0.95));

    // Persistent residual barrel heat tint
    const chamberHeat = smoothstep(0.45, -0.5, p.x).mul(shaderUniforms.uBarrelHeat);
    col = mix(col, color(0xc93b24), clamp(chamberHeat.mul(0.55), 0.0, 0.55));

    return col;
  })();

  const blueprintEdgePrimary = new LineBasicNodeMaterial({
    color: 0xd4f0ff
  });

  const blueprintEdgeSecondary = new LineBasicNodeMaterial({
    color: 0x4b99cf,
    transparent: true,
    opacity: 0.72
  });

  const blueprintAccent = new LineBasicNodeMaterial({
    color: 0xff7c3d
  });

  const blueprintBoreOutline = new LineBasicNodeMaterial({
    color: 0x62cfff,
    transparent: true,
    opacity: 0.85
  });

  const blueprintShockwave = new LineBasicNodeMaterial({
    color: 0xff9a44,
    transparent: true,
    opacity: 0.85
  });

  return {
    bronze,
    bronzeCutFace,
    oakWood,
    rawOak,
    wroughtIron,
    brass,
    copper,
    castIronShot,
    tarBucketMat,
    powderBag,
    spongeMat,
    ropeMat,
    provingGround,
    skyDome,
    muzzleFlame,
    pressureCore,
    blueprintSolid,
    blueprintBarrelSolid,
    blueprintEdgePrimary,
    blueprintEdgeSecondary,
    blueprintAccent,
    blueprintBoreOutline,
    blueprintShockwave
  };
}

/**
 * Creates a procedural TSL smoke puff material with unique noise seed per particle.
 */
export function createSmokePuffMaterial(seedVal = 0) {
  const seed = uniform(seedVal);
  const opacity = uniform(0.0);

  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false
  });

  mat.positionNode = Fn(() => {
    const p = positionLocal;
    const n = mx_fractal_noise_float(p.mul(1.7).add(vec3(seed, time.mul(0.35), seed.mul(1.3))));
    return p.add(normalLocal.mul(n.mul(0.24)));
  })();

  mat.colorNode = Fn(() => {
    const n = mx_fractal_noise_float(positionLocal.mul(2.1).add(vec3(seed, 0.0, time.mul(0.2))))
      .mul(0.5)
      .add(0.5);
    const upLight = clamp(normalWorld.y.mul(0.45).add(0.55), 0.15, 1.0);
    const shadowSmoke = color(0x4b4f54);
    const litSmoke = color(0xdbe0e5);
    return mix(shadowSmoke, litSmoke, upLight.mul(0.75).add(n.mul(0.25)));
  })();

  mat.opacityNode = Fn(() => {
    const viewDir = normalize(cameraPosition.sub(positionWorld));
    const facing = clamp(abs(dot(normalize(normalWorld), viewDir)), 0.0, 1.0);
    const softEdge = pow(facing, 1.45);
    return clamp(softEdge.mul(opacity), 0.0, 0.85);
  })();

  return { mat, opacity, seed };
}

/**
 * Assigns a Layer-0 PBR mesh and spawns an exact-geometry Layer-1 blueprint twin
 * (solid cyanotype fill + EdgesGeometry technical linework) under the same parent.
 */
export function attachBlueprintTwin(
  pbrMesh,
  {
    solidMat,
    edgeMat,
    thresholdAngle = 22,
    parent = pbrMesh.parent,
    castShadow = true,
    receiveShadow = true,
    skipSolid = false
  }
) {
  pbrMesh.layers.set(0);
  pbrMesh.castShadow = castShadow;
  pbrMesh.receiveShadow = receiveShadow;

  const twins = [];
  const targetParent = parent || pbrMesh.parent;

  if (!skipSolid && solidMat) {
    const solid = new THREE.Mesh(pbrMesh.geometry, solidMat);
    solid.position.copy(pbrMesh.position);
    solid.rotation.copy(pbrMesh.rotation);
    solid.scale.copy(pbrMesh.scale);
    solid.layers.set(1);
    if (targetParent) targetParent.add(solid);
    twins.push(solid);
  }

  if (edgeMat) {
    const edgesGeo = new THREE.EdgesGeometry(pbrMesh.geometry, thresholdAngle);
    const lines = new THREE.LineSegments(edgesGeo, edgeMat);
    lines.position.copy(pbrMesh.position);
    lines.rotation.copy(pbrMesh.rotation);
    lines.scale.copy(pbrMesh.scale);
    lines.layers.set(1);
    if (targetParent) targetParent.add(lines);
    twins.push(lines);
  }

  return twins;
}
