import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { createProceduralMaterials, shaderUniforms } from './shaders/tslMaterials.js';
import { createCannonBarrel } from './geometry/cannonBarrel.js';
import { createCannonCarriage } from './geometry/cannonCarriage.js';
import { createLoadingProps } from './geometry/loadingProps.js';
import { createEnvironment } from './geometry/environment.js';
import {
  AMMO_SPECS,
  computeTrajectory,
  sampleInteriorPressure
} from './simulation/ballistics.js';
import { createLoadCycleController } from './simulation/loadCycle.js';
import { createFiringEffects } from './simulation/effects.js';
import { createCannonAudio } from './simulation/audio.js';
import { createOrthoCameras } from './blueprint/orthoCameras.js';
import { createBlueprintOverlayRenderer } from './blueprint/blueprintOverlay.js';

async function init() {
  const canvas = document.getElementById('webgpu-canvas');
  const mainViewportEl = document.getElementById('viewport-main');
  const sideViewportEl = document.getElementById('viewport-ortho-side');
  const planViewportEl = document.getElementById('viewport-ortho-plan');

  // ---------------------------------------------------------------------------
  // 1. Initialize Three.js WebGPU Renderer
  // ---------------------------------------------------------------------------
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;

  await renderer.init();

  const backendBadge = document.getElementById('backend-badge');
  const isWebGPU = renderer.backend?.isWebGPUBackend === true;
  backendBadge.textContent = isWebGPU ? 'WEBGPU ACTIVE' : 'WEBGL2 FALLBACK';

  // ---------------------------------------------------------------------------
  // 2. Build Scene, Procedural TSL Materials, Cannon & Environment
  // ---------------------------------------------------------------------------
  const scene = new THREE.Scene();
  const materials = createProceduralMaterials();

  createEnvironment(scene, materials);

  const carriage = createCannonCarriage(materials);
  scene.add(carriage.carriageGroup);

  const barrel = createCannonBarrel(materials);
  carriage.carriageGroup.add(barrel.barrelPivot);

  const loadingProps = createLoadingProps(materials, barrel.barrelPivot);
  const effects = createFiringEffects(scene, barrel.barrelPivot, materials);
  const audio = createCannonAudio();

  // ---------------------------------------------------------------------------
  // 3. Cameras & OrbitControls (scoped to left main viewport)
  // ---------------------------------------------------------------------------
  const mainCam = new THREE.PerspectiveCamera(44, 1.3, 0.1, 450);
  mainCam.position.set(3.2, 1.95, 3.85);
  mainCam.layers.set(0);

  const controls = new OrbitControls(mainCam, mainViewportEl);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(-0.45, 0.85, 0);
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.minDistance = 1.1;
  controls.maxDistance = 18;

  const orthoCameras = createOrthoCameras();
  const overlayRenderer = createBlueprintOverlayRenderer({
    sideCanvas: document.getElementById('overlay-side'),
    planCanvas: document.getElementById('overlay-plan'),
    pressureCanvas: document.getElementById('canvas-pressure'),
    trajectoryCanvas: document.getElementById('canvas-trajectory'),
    orthoCameras
  });

  // ---------------------------------------------------------------------------
  // 4. Simulation State & Load Cycle Controller
  // ---------------------------------------------------------------------------
  const sim = {
    elevationDeg: 5.0,
    chargeLb: 2.5,
    ammoType: 'solid',
    windMps: 0.0,
    timeScale: 1.0,
    cutaway: false,
    plateBMode: 'PLAN',

    recoilX: 0,
    recoilVel: 0,
    carriagePitchRad: 0,
    carriagePitchVel: 0,
    bucketAngle: 0,
    bucketVel: 0,
    barrelHeat: 0,
    screwTopY: 0.884,

    interiorActive: false,
    interiorTimeSec: 0,
    interiorSpec: null,
    chamberPressureMPa: 0,
    chamberPressurePSI: 0,
    shotExited: false,

    trajectory: computeTrajectory({ elevationDeg: 5.0, chargeLb: 2.5, ammoType: 'solid', windMps: 0 }),
    flightSample: null,
    loadState: 'READY'
  };

  const loadStatusText = document.getElementById('load-status-text');
  const fireBtn = document.getElementById('btn-fire');

  const loadCtrl = createLoadCycleController({
    onPhaseChange: (nextState, label) => {
      sim.loadState = nextState;
      loadStatusText.textContent = label;
      fireBtn.disabled = nextState !== 'READY';
      if (nextState === 'RAMMING_CHARGE' || nextState === 'RAMMING_SHOT') {
        audio.playRammerThud();
      } else if (nextState === 'PRIMING') {
        audio.playPrimerClick();
      }
    },
    onPrimerState: (hasPrimer) => {
      barrel.setPrimerVisible(hasPrimer);
    }
  });

  function refreshBallisticsUI() {
    sim.trajectory = computeTrajectory({
      elevationDeg: sim.elevationDeg,
      chargeLb: sim.chargeLb,
      ammoType: sim.ammoType,
      windMps: sim.windMps
    });
    document.getElementById('tel-v0').textContent = `${Math.round(sim.trajectory.spec.muzzleVelocityMps)} m/s`;
    document.getElementById('tel-range').textContent = `${Math.round(sim.trajectory.rangeM)} m`;
    document.getElementById('tel-apex').textContent = `${sim.trajectory.apexY.toFixed(1)} m`;
    document.getElementById('tel-flight').textContent = `${sim.trajectory.flightTimeS.toFixed(1)} s`;
  }

  function fireCannon() {
    if (!loadCtrl.beginFiring()) return;

    // Reset battery if recoiled far back so each shot has clean room
    if (sim.recoilX < -1.2) {
      sim.recoilX = 0;
    }

    sim.interiorActive = true;
    sim.interiorTimeSec = 0;
    sim.interiorSpec = sim.trajectory.spec;
    sim.shotExited = false;
    sim.flightSample = null;
    effects.resetProjectile();

    audio.playPrimerClick();
    audio.playCannonBlast(sim.chargeLb);
  }

  // ---------------------------------------------------------------------------
  // 5. Wire UI Controls
  // ---------------------------------------------------------------------------
  const elevSlider = document.getElementById('elev-slider');
  const elevVal = document.getElementById('elev-val');
  elevSlider.addEventListener('input', () => {
    sim.elevationDeg = parseFloat(elevSlider.value);
    elevVal.textContent = `${sim.elevationDeg >= 0 ? '+' : ''}${sim.elevationDeg.toFixed(1)}°`;
    audio.playScrewTick();
    refreshBallisticsUI();
  });

  const chargeSlider = document.getElementById('charge-slider');
  const chargeVal = document.getElementById('charge-val');
  chargeSlider.addEventListener('input', () => {
    sim.chargeLb = parseFloat(chargeSlider.value);
    chargeVal.textContent = `${sim.chargeLb.toFixed(1)} lb`;
    refreshBallisticsUI();
  });

  document.querySelectorAll('[data-ammo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-ammo]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sim.ammoType = btn.dataset.ammo;
      document.getElementById('ammo-val').textContent = AMMO_SPECS[sim.ammoType].label.toUpperCase();
      refreshBallisticsUI();
    });
  });

  document.querySelectorAll('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-speed]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sim.timeScale = parseFloat(btn.dataset.speed);
    });
  });

  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const preset = btn.dataset.cam;
      if (preset === 'hero') {
        mainCam.position.set(3.2, 1.95, 3.85);
        controls.target.set(-0.45, 0.85, 0);
      } else if (preset === 'breech') {
        mainCam.position.set(-1.3, 1.35, 1.45);
        controls.target.set(-0.45, 0.85, 0);
      } else if (preset === 'muzzle') {
        mainCam.position.set(2.35, 1.38, 1.35);
        controls.target.set(0.6, 1.05, 0);
      } else if (preset === 'range') {
        mainCam.position.set(-4.8, 2.8, 3.4);
        controls.target.set(6.0, 0.9, 0);
      }
      controls.update();
    });
  });

  document.querySelectorAll('[data-plateb]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-plateb]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sim.plateBMode = btn.dataset.plateb;
      const lbl = document.getElementById('plate-b-label');
      lbl.textContent =
        sim.plateBMode === 'PLAN'
          ? 'FIG. 2 — ORTHOGRAPHIC PLAN VIEW'
          : sim.plateBMode === 'FRONT'
            ? 'FIG. 2 — FRONT MUZZLE ELEVATION'
            : 'FIG. 2 — BREECH & SCREW ELEVATION';
    });
  });

  const cutawayBtn = document.getElementById('btn-cutaway');
  cutawayBtn.addEventListener('click', () => {
    sim.cutaway = !sim.cutaway;
    barrel.setCutaway(sim.cutaway);
    shaderUniforms.uCutaway.value = sim.cutaway ? 1 : 0;
    cutawayBtn.classList.toggle('active', sim.cutaway);
  });

  fireBtn.addEventListener('click', fireCannon);
  document.getElementById('btn-drill').addEventListener('click', () => loadCtrl.startFullLoad());
  document.getElementById('btn-step').addEventListener('click', () => loadCtrl.advanceLoadStep());
  document.getElementById('btn-quick').addEventListener('click', () => loadCtrl.quickLoad());
  document.getElementById('btn-reset').addEventListener('click', () => {
    sim.recoilX = 0;
    sim.recoilVel = 0;
    sim.carriagePitchRad = 0;
    sim.carriagePitchVel = 0;
    if (loadCtrl.getState() === 'RECOILING' || loadCtrl.getState() === 'RECOVERING') {
      loadCtrl.enterEmpty();
    }
  });

  const muteBtn = document.getElementById('btn-mute');
  muteBtn.addEventListener('click', () => {
    const next = !audio.isMuted();
    audio.setMuted(next);
    muteBtn.textContent = next ? 'Audio Muted' : 'Audio On';
    muteBtn.classList.toggle('active', next);
  });

  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  refreshBallisticsUI();

  // ---------------------------------------------------------------------------
  // 6. Main Simulation & Multi-Viewport WebGPU Render Loop
  // ---------------------------------------------------------------------------
  let lastTime = performance.now();
  const heatReadout = document.getElementById('heat-readout');

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    const dt = rawDt * sim.timeScale;
    controls.update();

    // A. Load cycle & interior ballistic timing
    const { state, progress } = loadCtrl.update(dt);
    loadingProps.updateLoadVisuals(state, progress, sim.ammoType);

    if (sim.interiorActive) {
      // Scale ~8 ms interior burn to a visually legible ~0.22 s at 1.0x (and 2.2 s at 0.1x)
      const interiorRate = 0.036;
      sim.interiorTimeSec += dt * interiorRate;

      const sample = sampleInteriorPressure(sim.interiorTimeSec, sim.interiorSpec);
      sim.chamberPressureMPa = sample.pressureMPa;
      sim.chamberPressurePSI = sample.pressurePSI;

      shaderUniforms.uChamberPressure.value = sample.pressureNorm;
      shaderUniforms.uWaveFrontX.value = sample.waveFrontX;

      if (!sample.exited) {
        loadingProps.loadedShotGroup.position.set(sample.shotBoreX, 0, 0);
      } else if (!sim.shotExited) {
        sim.shotExited = true;
        loadingProps.loadedShotGroup.visible = false;
        // Trigger blast, smoke, projectile flight & momentum recoil!
        effects.triggerBlast(sim.trajectory);
        effects.launchProjectile(sim.trajectory);

        const chargeRatio = sim.chargeLb / 2.5;
        sim.recoilVel = -(2.6 + 0.9 * chargeRatio); // backward (-X) impulse
        sim.carriagePitchVel = 0.24 * chargeRatio; // brief muzzle hop
        sim.bucketVel = -3.8 * chargeRatio;
        sim.barrelHeat = Math.min(1, sim.barrelHeat + 0.32 * chargeRatio);
        loadCtrl.enterRecoiling();
      }

      if (sim.interiorTimeSec >= 0.018) {
        sim.interiorActive = false;
        sim.chamberPressureMPa = 0;
        sim.chamberPressurePSI = 0;
        shaderUniforms.uChamberPressure.value = 0;
      }
    }

    // B. Carriage Recoil, Wheel Rolling, Muzzle Jump & Bucket Pendulum
    if (Math.abs(sim.recoilVel) > 0.001) {
      sim.recoilX += sim.recoilVel * dt;
      // Trail spade & rolling deceleration (~2.6 m/s^2)
      const decel = 2.6 * dt;
      if (Math.abs(sim.recoilVel) <= decel) {
        sim.recoilVel = 0;
        if (loadCtrl.getState() === 'RECOILING') {
          loadCtrl.enterEmpty();
        }
      } else {
        sim.recoilVel -= Math.sign(sim.recoilVel) * decel;
      }
    }

    // Damped spring for carriage muzzle hop pitch (around axle)
    const pitchK = 52;
    const pitchDamp = 9.5;
    const pitchAcc = -pitchK * sim.carriagePitchRad - pitchDamp * sim.carriagePitchVel;
    sim.carriagePitchVel += pitchAcc * dt;
    sim.carriagePitchRad += sim.carriagePitchVel * dt;
    if (sim.carriagePitchRad < -0.004) {
      sim.carriagePitchRad = -0.004;
      sim.carriagePitchVel *= -0.2;
    }

    // Tar bucket pendulum under axle
    const bucketAcc = -18.0 * Math.sin(sim.bucketAngle) - 2.1 * sim.bucketVel;
    sim.bucketVel += bucketAcc * dt;
    sim.bucketAngle += sim.bucketVel * dt;

    // Barrel thermal cooling
    sim.barrelHeat = Math.max(0, sim.barrelHeat - dt * 0.015);
    shaderUniforms.uBarrelHeat.value = sim.barrelHeat;
    shaderUniforms.uRecoilX.value = sim.recoilX;

    // Apply kinematic transforms to 3D cannon
    carriage.carriageGroup.position.x = sim.recoilX;
    carriage.carriageGroup.rotation.z = sim.carriagePitchRad;
    carriage.wheels.setWheelRotation(-sim.recoilX / carriage.wheels.wheelRadius);
    carriage.bucketPivot.rotation.z = sim.bucketAngle;

    const elevRad = (sim.elevationDeg * Math.PI) / 180;
    barrel.barrelPivot.rotation.z = elevRad;
    sim.screwTopY = carriage.updateElevation(elevRad);

    // Update effects & live projectile flight
    const fxState = effects.update(dt, sim.windMps);
    sim.flightSample = fxState.flightSample;

    const tempC = Math.round(21 + sim.barrelHeat * 195);
    heatReadout.textContent = `TUBE ${tempC}°C | RECOIL ${sim.recoilX.toFixed(2)} m`;

    // C. Multi-Viewport WebGPU Render Pass (Main 3D + Plate A Ortho + Plate B Ortho)
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const mainRect = mainViewportEl.getBoundingClientRect();
    const sideRect = sideViewportEl.getBoundingClientRect();
    const planRect = planViewportEl.getBoundingClientRect();

    // Update camera aspects
    const mainAsp = Math.max(0.2, mainRect.width / Math.max(1, mainRect.height));
    if (Math.abs(mainCam.aspect - mainAsp) > 0.002) {
      mainCam.aspect = mainAsp;
      mainCam.updateProjectionMatrix();
    }
    orthoCameras.updateFrustums(
      sideRect.width / Math.max(1, sideRect.height),
      planRect.width / Math.max(1, planRect.height)
    );

    // Clear full canvas once to Prussian cyanotype navy
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, winW, winH);
    renderer.setClearColor(0x061629, 1);
    renderer.clear();

    renderer.setScissorTest(true);

    // 1) Main 3D Perspective Viewport (Layer 0)
    const mvx = Math.floor(mainRect.left);
    const mvy = Math.floor(winH - mainRect.bottom);
    const mvw = Math.max(1, Math.floor(mainRect.width));
    const mvh = Math.max(1, Math.floor(mainRect.height));
    renderer.setViewport(mvx, mvy, mvw, mvh);
    renderer.setScissor(mvx, mvy, mvw, mvh);
    renderer.render(scene, mainCam);

    // 2) Plate A: Orthographic Side Elevation (Layer 1)
    const svx = Math.floor(sideRect.left);
    const svy = Math.floor(winH - sideRect.bottom);
    const svw = Math.max(1, Math.floor(sideRect.width));
    const svh = Math.max(1, Math.floor(sideRect.height));
    renderer.setViewport(svx, svy, svw, svh);
    renderer.setScissor(svx, svy, svw, svh);
    renderer.clearDepth();
    renderer.render(scene, orthoCameras.sideCam);

    // 3) Plate B: Orthographic Plan / Front / Breech (Layer 1)
    const pvx = Math.floor(planRect.left);
    const pvy = Math.floor(winH - planRect.bottom);
    const pvw = Math.max(1, Math.floor(planRect.width));
    const pvh = Math.max(1, Math.floor(planRect.height));
    renderer.setViewport(pvx, pvy, pvw, pvh);
    renderer.setScissor(pvx, pvy, pvw, pvh);
    renderer.clearDepth();
    const plateBCam =
      sim.plateBMode === 'FRONT'
        ? orthoCameras.frontCam
        : sim.plateBMode === 'BREECH'
          ? orthoCameras.breechCam
          : orthoCameras.planCam;
    renderer.render(scene, plateBCam);

    renderer.setScissorTest(false);

    // D. Synchronized 2D Vector Technical Annotations & Graphs
    overlayRenderer.renderAll(sim, sim.plateBMode);
  });
}

init().catch((err) => {
  console.error('Initialization failed:', err);
  const badge = document.getElementById('backend-badge');
  if (badge) badge.textContent = 'RENDERER ERROR';
});
