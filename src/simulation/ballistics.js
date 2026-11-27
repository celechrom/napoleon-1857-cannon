/**
 * Interior & Exterior Ballistics + Carriage Recoil Dynamics for Model 1857 12-Pounder Napoleon
 */

export const AMMO_SPECS = {
  solid: {
    id: 'solid',
    label: '12-lb Solid Shot',
    massKg: 5.58,
    diameterM: 0.1148,
    cd: 0.47,
    dragScale: 1.0
  },
  case: {
    id: 'case',
    label: 'Spherical Case',
    massKg: 5.10,
    diameterM: 0.1148,
    cd: 0.49,
    dragScale: 1.04
  },
  canister: {
    id: 'canister',
    label: 'Canister (27 Balls)',
    massKg: 6.71,
    diameterM: 0.1152,
    cd: 0.85,
    dragScale: 2.8 // rapid dispersion / deceleration
  }
};

export const CANNON_CONSTANTS = {
  boreDiameterM: 0.1173, // 4.62 in
  boreTravelM: 1.48,     // from seated shot (-0.25) to muzzle (+1.016) + gas expansion
  chamberStartX: -0.42,
  shotStartX: -0.25,
  muzzleX: 1.016,
  trunnionHeightM: 1.03,
  trunnionOffsetX: 0.06,
  gunAndCarriageMassKg: 1065 // ~1227 lb tube + ~1128 lb No. 1 carriage
};

/**
 * Computes interior ballistic profile parameters (peak pressure, burn timing, muzzle velocity)
 * for given powder charge (1.0 - 2.5 lb) and ammo type.
 */
export function computeInteriorSpec(chargeLb, ammoType) {
  const ammo = AMMO_SPECS[ammoType] || AMMO_SPECS.solid;
  const chargeRatio = Math.max(0.35, chargeLb / 2.5);

  // Peak chamber pressure ~102 MPa (14,800 PSI) at 2.5 lb solid shot
  const massFactor = Math.pow(ammo.massKg / 5.58, 0.42);
  const peakPressureMPa = 102.4 * Math.pow(chargeRatio, 1.28) * massFactor;
  const peakPressurePSI = peakPressureMPa * 145.038;

  // Muzzle velocity ~453 m/s (1,486 fps) at 2.5 lb 12-lb solid shot
  const muzzleVelocityMps = 453 * Math.sqrt(chargeRatio) * Math.sqrt(5.58 / ammo.massKg);

  // Time to peak pressure (~2.4 ms) and muzzle exit (~7.4 - 9.2 ms)
  const tPeakSec = 0.0024 * (1.15 - 0.15 * chargeRatio);
  const tExitSec = 0.0078 * (453 / muzzleVelocityMps);

  return {
    peakPressureMPa,
    peakPressurePSI,
    muzzleVelocityMps,
    tPeakSec,
    tExitSec,
    ammo
  };
}

/**
 * Evaluates normalized chamber pressure, MPa, shot axial position inside bore,
 * and gas wave front at interior time `tSec` (0 .. 0.018 s).
 */
export function sampleInteriorPressure(tSec, spec) {
  const { peakPressureMPa, muzzleVelocityMps, tPeakSec, tExitSec } = spec;
  if (tSec <= 0) {
    return {
      pressureMPa: 0,
      pressurePSI: 0,
      pressureNorm: 0,
      shotBoreX: CANNON_CONSTANTS.shotStartX,
      waveFrontX: -0.52,
      velocityMps: 0,
      exited: false
    };
  }

  let pressureMPa = 0;
  if (tSec <= tPeakSec) {
    // Rapid black-powder deflagration rise
    const u = tSec / tPeakSec;
    pressureMPa = peakPressureMPa * Math.pow(Math.sin((u * Math.PI) / 2), 1.6);
  } else if (tSec <= tExitSec) {
    // Adiabatic expansion behind accelerating projectile
    const u = (tSec - tPeakSec) / (tExitSec - tPeakSec);
    pressureMPa = peakPressureMPa * Math.pow(1 - 0.68 * u, 1.35);
  } else {
    // Rapid muzzle blowdown & exponential decay after uncorking
    const u = (tSec - tExitSec) / 0.0045;
    const exitPressure = peakPressureMPa * Math.pow(0.32, 1.35);
    pressureMPa = exitPressure * Math.exp(-u * 2.2);
  }

  const progress = Math.min(1, tSec / tExitSec);
  // Acceleration integral curve (smoothly reaches 1 at tExitSec)
  const travelProgress = Math.pow(progress, 1.55);
  const shotBoreX =
    CANNON_CONSTANTS.shotStartX +
    travelProgress * (CANNON_CONSTANTS.muzzleX - CANNON_CONSTANTS.shotStartX);
  const velocityMps = muzzleVelocityMps * Math.pow(progress, 0.68);
  const exited = tSec >= tExitSec;

  const waveFrontX = exited
    ? Math.min(1.06, CANNON_CONSTANTS.muzzleX + (tSec - tExitSec) * 18)
    : shotBoreX;

  return {
    pressureMPa,
    pressurePSI: pressureMPa * 145.038,
    pressureNorm: Math.min(1, pressureMPa / 110),
    shotBoreX,
    waveFrontX,
    velocityMps,
    exited
  };
}

/**
 * Computes exterior RK4 ballistic trajectory with quadratic aerodynamic drag + wind,
 * plus vacuum comparison curve, apex, max range, flight time, and impact speed.
 */
export function computeTrajectory({ elevationDeg, chargeLb, ammoType, windMps = 0 }) {
  const spec = computeInteriorSpec(chargeLb, ammoType);
  const elevRad = (elevationDeg * Math.PI) / 180;
  const v0 = spec.muzzleVelocityMps;

  // World muzzle position when barrel is at battery zero
  const muzzleWorldX =
    CANNON_CONSTANTS.trunnionOffsetX + CANNON_CONSTANTS.muzzleX * Math.cos(elevRad);
  const muzzleWorldY = Math.max(
    0.15,
    CANNON_CONSTANTS.trunnionHeightM + CANNON_CONSTANTS.muzzleX * Math.sin(elevRad)
  );

  const area = Math.PI * Math.pow(spec.ammo.diameterM * 0.5, 2);
  const rho = 1.225;
  const kDrag = (0.5 * rho * spec.ammo.cd * area * spec.ammo.dragScale) / spec.ammo.massKg;
  const g = 9.80665;

  const accel = (vx, vy) => {
    const relVx = vx - windMps;
    const speed = Math.hypot(relVx, vy);
    return {
      ax: -kDrag * speed * relVx,
      ay: -g - kDrag * speed * vy
    };
  };

  let x = muzzleWorldX;
  let y = muzzleWorldY;
  let vx = v0 * Math.cos(elevRad);
  let vy = v0 * Math.sin(elevRad);
  let t = 0;

  const dt = 0.02;
  const points = [{ x, y, vx, vy, t }];
  let apexY = y;
  let apexX = x;

  for (let step = 0; step < 2400; step++) {
    const a1 = accel(vx, vy);
    const vx2 = vx + 0.5 * dt * a1.ax;
    const vy2 = vy + 0.5 * dt * a1.ay;
    const a2 = accel(vx2, vy2);

    const vx3 = vx + 0.5 * dt * a2.ax;
    const vy3 = vy + 0.5 * dt * a2.ay;
    const a3 = accel(vx3, vy3);

    const vx4 = vx + dt * a3.ax;
    const vy4 = vy + dt * a3.ay;
    const a4 = accel(vx4, vy4);

    const nextX = x + (dt / 6) * (vx + 2 * vx2 + 2 * vx3 + vx4);
    const nextY = y + (dt / 6) * (vy + 2 * vy2 + 2 * vy3 + vy4);
    const nextVx = vx + (dt / 6) * (a1.ax + 2 * a2.ax + 2 * a3.ax + a4.ax);
    const nextVy = vy + (dt / 6) * (a1.ay + 2 * a2.ay + 2 * a3.ay + a4.ay);
    const nextT = t + dt;

    if (nextY > apexY) {
      apexY = nextY;
      apexX = nextX;
    }

    if (nextY <= 0 && step > 0) {
      // Linearly interpolate exact ground impact
      const frac = y / (y - nextY);
      const hitX = x + (nextX - x) * frac;
      const hitT = t + dt * frac;
      const hitVx = vx + (nextVx - vx) * frac;
      const hitVy = vy + (nextVy - vy) * frac;
      points.push({ x: hitX, y: 0, vx: hitVx, vy: hitVy, t: hitT });
      break;
    }

    x = nextX;
    y = nextY;
    vx = nextVx;
    vy = nextVy;
    t = nextT;
    points.push({ x, y, vx, vy, t });
  }

  const last = points[points.length - 1];

  // Vacuum reference parabola (sampled at matching X range for direct comparison)
  const vacuumPoints = [];
  const vx0 = v0 * Math.cos(elevRad);
  const vy0 = v0 * Math.sin(elevRad);
  const vacMaxT = (vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * g * muzzleWorldY))) / g;
  const vacSamples = 48;
  for (let i = 0; i <= vacSamples; i++) {
    const vt = (vacMaxT * i) / vacSamples;
    const px = muzzleWorldX + vx0 * vt;
    const py = Math.max(0, muzzleWorldY + vy0 * vt - 0.5 * g * vt * vt);
    vacuumPoints.push({ x: px, y: py });
  }

  return {
    spec,
    muzzleWorldX,
    muzzleWorldY,
    points,
    vacuumPoints,
    rangeM: last.x,
    flightTimeS: last.t,
    apexY,
    apexX,
    impactSpeedMps: Math.hypot(last.vx, last.vy)
  };
}

/**
 * Samples position and velocity along a precomputed trajectory at flight time `t`.
 */
export function sampleTrajectoryAtTime(trajectory, t) {
  const pts = trajectory.points;
  if (!pts.length) return { x: 0, y: 0, vx: 0, vy: 0, done: true };
  if (t <= 0) return { ...pts[0], done: false };
  const last = pts[pts.length - 1];
  if (t >= last.t) return { ...last, done: true };

  // Binary search or direct index estimate (uniform 0.02s step)
  const idx = Math.min(pts.length - 2, Math.floor(t / 0.02));
  const a = pts[idx];
  const b = pts[idx + 1];
  const span = Math.max(1e-6, b.t - a.t);
  const u = Math.max(0, Math.min(1, (t - a.t) / span));
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    vx: a.vx + (b.vx - a.vx) * u,
    vy: a.vy + (b.vy - a.vy) * u,
    done: false
  };
}
