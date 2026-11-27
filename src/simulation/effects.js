import * as THREE from 'three/webgpu';
import { createSmokePuffMaterial, shaderUniforms } from '../shaders/tslMaterials.js';
import { sampleTrajectoryAtTime } from './ballistics.js';

/**
 * Manages procedural TSL firing VFX:
 * - Layered muzzle blast flame cones & vent ignition jet + transient PointLight
 * - 44-particle TSL volumetric black-powder smoke plume + vent smoke
 * - Live flying 3D projectile (with canister spread) & luminous trajectory tracer
 * - Layer-1 expanding wireframe shockwave rings in orthographic blueprint plates
 */
export function createFiringEffects(scene, barrelPivot, materials) {
  // ---------------------------------------------------------------------------
  // 1. Muzzle Flame Cones & Vent Ignition Jet (attached to barrelPivot)
  // ---------------------------------------------------------------------------
  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.set(1.02, 0, 0);
  muzzleFlashGroup.visible = false;
  barrelPivot.add(muzzleFlashGroup);

  const outerFlameGeo = new THREE.ConeGeometry(0.28, 1.35, 18, 1, true);
  outerFlameGeo.rotateZ(-Math.PI / 2);
  outerFlameGeo.translate(0.62, 0, 0);
  const outerFlame = new THREE.Mesh(outerFlameGeo, materials.muzzleFlame);
  outerFlame.layers.set(0);
  muzzleFlashGroup.add(outerFlame);

  const innerFlameGeo = new THREE.ConeGeometry(0.16, 0.85, 14, 1, true);
  innerFlameGeo.rotateZ(-Math.PI / 2);
  innerFlameGeo.translate(0.38, 0, 0);
  const innerFlame = new THREE.Mesh(innerFlameGeo, materials.muzzleFlame);
  innerFlame.layers.set(0);
  muzzleFlashGroup.add(innerFlame);

  // Vent flame jet at breech vent (-0.49, 0.16, 0)
  const ventFlameGeo = new THREE.ConeGeometry(0.055, 0.36, 12, 1, true);
  ventFlameGeo.translate(0, 0.18, 0);
  const ventFlame = new THREE.Mesh(ventFlameGeo, materials.muzzleFlame);
  ventFlame.position.set(-0.49, 0.16, 0);
  ventFlame.rotation.z = 0.16;
  ventFlame.visible = false;
  ventFlame.layers.set(0);
  barrelPivot.add(ventFlame);

  // Dynamic orange muzzle PointLight illuminating carriage & ground
  const flashLight = new THREE.PointLight(0xff8c32, 0, 14, 1.6);
  flashLight.position.set(1.25, 0.05, 0);
  flashLight.layers.set(0);
  barrelPivot.add(flashLight);

  // ---------------------------------------------------------------------------
  // 2. Procedural TSL Black-Powder Smoke Plume Pool
  // ---------------------------------------------------------------------------
  const smokeGeo = new THREE.IcosahedronGeometry(0.24, 2);
  const smokePool = [];
  for (let i = 0; i < 42; i++) {
    const { mat, opacity } = createSmokePuffMaterial(i * 1.37);
    const mesh = new THREE.Mesh(smokeGeo, mat);
    mesh.visible = false;
    mesh.layers.set(0);
    scene.add(mesh);
    smokePool.push({
      mesh,
      opacityUniform: opacity,
      vel: new THREE.Vector3(),
      age: 0,
      life: 1,
      startScale: 1,
      endScale: 3,
      active: false
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Flying 3D Projectile + Canister Pellets + Tracer Trail
  // ---------------------------------------------------------------------------
  const shotMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 16, 12),
    materials.castIronShot
  );
  shotMesh.visible = false;
  shotMesh.layers.set(0);
  shotMesh.castShadow = true;
  scene.add(shotMesh);

  // Tracer tail behind flying shot
  const trailPts = new Float32Array(28 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPts, 3));
  const trailLine = new THREE.Line(
    trailGeo,
    new THREE.LineBasicNodeMaterial({ color: 0xffaa44, transparent: true, opacity: 0.78 })
  );
  trailLine.visible = false;
  trailLine.layers.set(0);
  scene.add(trailLine);

  // ---------------------------------------------------------------------------
  // 4. Layer-1 Blueprint Blast Shockwave Rings (Plates A & B)
  // ---------------------------------------------------------------------------
  const shockwaves = [];
  for (let i = 0; i < 3; i++) {
    const ringGeo = new THREE.RingGeometry(0.14, 0.16, 32);
    ringGeo.rotateY(Math.PI / 2);
    const ringEdges = new THREE.EdgesGeometry(ringGeo, 1);
    const ring = new THREE.LineSegments(ringEdges, materials.blueprintShockwave);
    ring.visible = false;
    ring.layers.set(1);
    scene.add(ring);
    shockwaves.push({ mesh: ring, age: 0, delay: i * 0.07, active: false });
  }

  // Active flight & flash timers
  let flashTimer = 0;
  let activeTrajectory = null;
  let flightTime = 0;
  let flying = false;
  const muzzleWorldPos = new THREE.Vector3();
  const muzzleWorldDir = new THREE.Vector3();
  const ventWorldPos = new THREE.Vector3();
  const trailHistory = [];

  function triggerBlast(trajectory) {
    flashTimer = 0.24;
    muzzleFlashGroup.visible = true;
    ventFlame.visible = true;

    barrelPivot.updateWorldMatrix(true, false);
    muzzleWorldPos.set(1.06, 0, 0).applyMatrix4(barrelPivot.matrixWorld);
    muzzleWorldDir.set(1, 0, 0).transformDirection(barrelPivot.matrixWorld).normalize();
    ventWorldPos.set(-0.49, 0.18, 0).applyMatrix4(barrelPivot.matrixWorld);

    // Spawn 34 muzzle smoke puffs + 8 breech vent puffs
    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      p.active = true;
      p.age = 0;
      if (i < 34) {
        const speed = 5.5 + Math.random() * 11.5;
        const spread = 0.42;
        p.mesh.position.copy(muzzleWorldPos).addScaledVector(muzzleWorldDir, Math.random() * 0.45);
        p.vel
          .copy(muzzleWorldDir)
          .multiplyScalar(speed)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 2.2,
              (Math.random() - 0.25) * spread * speed,
              (Math.random() - 0.5) * spread * speed
            )
          );
        p.life = 2.6 + Math.random() * 2.4;
        p.startScale = 0.45 + Math.random() * 0.4;
        p.endScale = 3.2 + Math.random() * 2.6;
      } else {
        p.mesh.position.copy(ventWorldPos);
        p.vel.set((Math.random() - 0.5) * 0.8, 2.4 + Math.random() * 1.8, (Math.random() - 0.5) * 0.8);
        p.life = 1.4 + Math.random() * 1.1;
        p.startScale = 0.18;
        p.endScale = 1.15;
      }
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
    }

    // Activate Layer-1 Blueprint shockwaves at muzzle
    shockwaves.forEach((sw, idx) => {
      sw.active = true;
      sw.age = -sw.delay;
      sw.mesh.position.copy(muzzleWorldPos);
      sw.mesh.rotation.copy(barrelPivot.rotation);
      sw.mesh.scale.setScalar(0.5);
      sw.mesh.visible = idx === 0;
    });

    activeTrajectory = trajectory;
    flightTime = 0;
    flying = false;
    trailHistory.length = 0;
  }

  function launchProjectile(trajectory) {
    activeTrajectory = trajectory;
    flightTime = 0;
    flying = true;
    shotMesh.visible = true;
    trailLine.visible = true;
    trailHistory.length = 0;
  }

  function update(dt, windMps = 0) {
    // 1. Muzzle flash decay
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      const norm = flashTimer / 0.24;
      const flicker = 0.82 + Math.sin(performance.now() * 0.08) * 0.18;
      shaderUniforms.uFlashIntensity.value = norm * flicker;
      flashLight.intensity = norm * 42 * flicker;
      const s = 0.65 + (1 - norm) * 0.85;
      muzzleFlashGroup.scale.set(s * 1.15, s, s);
      if (flashTimer <= 0) {
        muzzleFlashGroup.visible = false;
        ventFlame.visible = false;
        flashLight.intensity = 0;
        shaderUniforms.uFlashIntensity.value = 0;
      }
    }

    // 2. Smoke plume simulation (drag + buoyancy + wind)
    for (const p of smokePool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const u = p.age / p.life;
      // Exponential air braking on blast gas
      const drag = Math.exp(-dt * 2.7);
      p.vel.multiplyScalar(drag);
      p.vel.y += dt * 0.55; // warm powder smoke buoyancy
      p.vel.x += (windMps * 0.18 - p.vel.x * 0.05) * dt;

      p.mesh.position.addScaledVector(p.vel, dt);
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(u, 0.55));
      p.mesh.scale.setScalar(sc);
      p.opacityUniform.value = Math.sin(Math.min(1, u * 4) * (Math.PI / 2)) * (1 - u) * 0.72;
    }

    // 3. Flying 3D projectile along RK4 trajectory
    let flightSample = null;
    if (flying && activeTrajectory) {
      flightTime += dt;
      flightSample = sampleTrajectoryAtTime(activeTrajectory, flightTime);
      shotMesh.position.set(flightSample.x, Math.max(0.05, flightSample.y), 0);

      trailHistory.unshift(shotMesh.position.clone());
      if (trailHistory.length > 28) trailHistory.pop();
      for (let i = 0; i < 28; i++) {
        const pt = trailHistory[Math.min(i, trailHistory.length - 1)] || shotMesh.position;
        trailPts[i * 3] = pt.x;
        trailPts[i * 3 + 1] = pt.y;
        trailPts[i * 3 + 2] = pt.z;
      }
      trailGeo.attributes.position.needsUpdate = true;

      if (flightSample.done) {
        flying = false;
        // Leave shot briefly resting at impact or hide after settling
      }
    }

    // 4. Layer-1 Blueprint shockwaves
    for (const sw of shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age < 0) continue;
      if (sw.age > 0.55) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      sw.mesh.visible = true;
      const u = sw.age / 0.55;
      sw.mesh.scale.setScalar(0.8 + u * 6.5);
      sw.mesh.position.addScaledVector(muzzleWorldDir, dt * 3.8);
    }

    return {
      isFlying: flying,
      flightTime,
      flightSample
    };
  }

  function resetProjectile() {
    flying = false;
    shotMesh.visible = false;
    trailLine.visible = false;
    flightTime = 0;
  }

  return {
    triggerBlast,
    launchProjectile,
    update,
    resetProjectile,
    getFlightTime: () => flightTime,
    isFlying: () => flying
  };
}
