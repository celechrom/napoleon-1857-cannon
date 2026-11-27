import * as THREE from 'three/webgpu';
import { computeInteriorSpec, sampleInteriorPressure } from '../simulation/ballistics.js';

const INK_PRIMARY = '#d7f2ff';
const INK_DIM = 'rgba(115, 198, 245, 0.58)';
const INK_GRID = 'rgba(72, 162, 224, 0.16)';
const INK_ACCENT = '#ff8a47';
const INK_GOLD = '#f4cb66';
const INK_GREEN = '#67e8a5';
const FONT_MONO = '600 10.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
const FONT_SMALL = '500 9.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';

function syncCanvasDPR(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function drawDimLine(ctx, x1, y1, x2, y2, label, color = INK_DIM, offset = 0) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * offset;
  const ny = (dx / len) * offset;

  const ax = x1 + nx;
  const ay = y1 + ny;
  const bx = x2 + nx;
  const by = y2 + ny;

  // Extension ticks
  if (Math.abs(offset) > 2) {
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(ax, ay);
    ctx.moveTo(x2, y2);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  // Arrowheads
  const ang = Math.atan2(by - ay, bx - ax);
  const head = 5;
  for (const [px, py, dir] of [
    [ax, ay, ang],
    [bx, by, ang + Math.PI]
  ]) {
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(dir + 0.38) * head, py + Math.sin(dir + 0.38) * head);
    ctx.lineTo(px + Math.cos(dir - 0.38) * head, py + Math.sin(dir - 0.38) * head);
    ctx.closePath();
    ctx.fill();
  }

  if (label) {
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, (ax + bx) * 0.5, (ay + by) * 0.5 - 3);
  }
  ctx.restore();
}

/**
 * Renders live projected orthographic technical drafting overlays for Plate A, Plate B, and Plate C.
 */
export function createBlueprintOverlayRenderer({
  sideCanvas,
  planCanvas,
  pressureCanvas,
  trajectoryCanvas,
  orthoCameras
}) {
  const tmpV = new THREE.Vector3();

  function drawPlateASide(sim) {
    const { ctx, w, h } = syncCanvasDPR(sideCanvas);
    ctx.clearRect(0, 0, w, h);

    const cam = orthoCameras.sideCam;
    const P = (wx, wy, wz = 0) => orthoCameras.worldToPx(tmpV.set(wx, wy, wz), cam, w, h);

    const rx = sim.recoilX;
    const elevRad = (sim.elevationDeg * Math.PI) / 180;
    const pitchRad = sim.carriagePitchRad;

    // World trunnion & muzzle coordinates (accounting for recoil & carriage hop)
    const trunX = rx + 0.06;
    const trunY = 1.03 + Math.sin(pitchRad) * 0.85;
    const totalElev = elevRad + pitchRad;
    const muzzleX = trunX + Math.cos(totalElev) * 1.016;
    const muzzleY = trunY + Math.sin(totalElev) * 1.016;
    const breechX = trunX - Math.cos(totalElev) * 0.66;
    const breechY = trunY - Math.sin(totalElev) * 0.66;

    const pTrun = P(trunX, trunY, 0);
    const pMuzzle = P(muzzleX, muzzleY, 0);
    const pBreech = P(breechX, breechY, 0);
    const pBatteryZero = P(0, 0, 0);
    const pAxleNow = P(rx, 0, 0);
    const pScrew = P(rx - 0.58, sim.screwTopY, 0);
    const pGroundLeft = P(-4.5, 0, 0);
    const pGroundRight = P(2.2, 0, 0);

    // 1. Ground datum & Battery Zero line
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 210, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pGroundLeft.x, pGroundLeft.y);
    ctx.lineTo(pGroundRight.x, pGroundRight.y);
    ctx.stroke();

    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pBatteryZero.x, pBatteryZero.y + 8);
    ctx.lineTo(pBatteryZero.x, pTrun.y - 60);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = INK_DIM;
    ctx.font = FONT_SMALL;
    ctx.fillText('BATTERY ZERO X=0', pBatteryZero.x + 4, pGroundRight.y + 11);

    // 2. Bore centerline ray & Horizontal trunnion datum
    ctx.save();
    ctx.strokeStyle = INK_DIM;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pTrun.x - 10, pTrun.y);
    ctx.lineTo(pTrun.x + 150, pTrun.y);
    ctx.stroke();

    ctx.strokeStyle = sim.chamberPressureMPa > 1 ? INK_ACCENT : INK_GOLD;
    ctx.setLineDash([8, 4, 2, 4]);
    ctx.beginPath();
    ctx.moveTo(pBreech.x, pBreech.y);
    const rayLen = 180;
    ctx.lineTo(
      pTrun.x + Math.cos(totalElev) * rayLen,
      pTrun.y - Math.sin(totalElev) * rayLen
    );
    ctx.stroke();
    ctx.restore();

    // 3. Live Elevation Protractor Arc at Trunnion
    ctx.save();
    const arcR = 54;
    ctx.strokeStyle = INK_GOLD;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pTrun.x, pTrun.y, arcR, Math.min(0, -totalElev), Math.max(0, -totalElev));
    ctx.stroke();

    ctx.fillStyle = INK_GOLD;
    ctx.font = FONT_MONO;
    ctx.fillText(
      `θ = ${sim.elevationDeg >= 0 ? '+' : ''}${sim.elevationDeg.toFixed(1)}°`,
      pTrun.x + arcR + 6,
      pTrun.y - Math.sin(totalElev) * 24 - 4
    );
    ctx.restore();

    // 4. Elevating Screw Stroke Dimension
    const screwMm = Math.round((sim.screwTopY - 0.6) * 1000);
    ctx.save();
    ctx.strokeStyle = INK_PRIMARY;
    ctx.fillStyle = INK_PRIMARY;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pScrew.x - 14, pScrew.y);
    ctx.lineTo(pScrew.x - 3, pScrew.y);
    ctx.stroke();
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'right';
    ctx.fillText(`SCREW ${screwMm} mm`, pScrew.x - 17, pScrew.y + 3);
    ctx.restore();

    // 5. Live Recoil Displacement Dimension
    if (Math.abs(rx) > 0.04) {
      drawDimLine(
        ctx,
        pBatteryZero.x,
        pBatteryZero.y + 18,
        pAxleNow.x,
        pAxleNow.y + 18,
        `RECOIL Δx = ${rx.toFixed(2)} m`,
        INK_ACCENT,
        0
      );
    }

    // 6. Live Chamber Pressure Callout & Muzzle Velocity Vector
    const pChamber = P(trunX - Math.cos(totalElev) * 0.44, trunY - Math.sin(totalElev) * 0.44, 0);
    ctx.save();
    const hot = sim.chamberPressureMPa > 1;
    ctx.strokeStyle = hot ? INK_ACCENT : INK_DIM;
    ctx.fillStyle = hot ? INK_ACCENT : INK_PRIMARY;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pChamber.x, pChamber.y);
    ctx.lineTo(pChamber.x - 24, pChamber.y - 34);
    ctx.lineTo(pChamber.x - 135, pChamber.y - 34);
    ctx.stroke();
    ctx.font = FONT_MONO;
    ctx.textAlign = 'left';
    const pText = hot
      ? `P = ${sim.chamberPressureMPa.toFixed(1)} MPa (${Math.round(sim.chamberPressurePSI)} PSI)`
      : `PEAK P = ${sim.trajectory.spec.peakPressureMPa.toFixed(1)} MPa`;
    ctx.fillText(pText, pChamber.x - 135, pChamber.y - 39);
    ctx.restore();

    // Muzzle velocity arrow
    ctx.save();
    const vLen = 36;
    const vx = Math.cos(totalElev) * vLen;
    const vy = -Math.sin(totalElev) * vLen;
    ctx.strokeStyle = INK_GREEN;
    ctx.fillStyle = INK_GREEN;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pMuzzle.x + 4, pMuzzle.y);
    ctx.lineTo(pMuzzle.x + 4 + vx, pMuzzle.y + vy);
    ctx.stroke();
    ctx.font = FONT_SMALL;
    ctx.fillText(`V₀ = ${Math.round(sim.trajectory.spec.muzzleVelocityMps)} m/s`, pMuzzle.x + 8, pMuzzle.y + vy - 6);
    ctx.restore();

    // 7. Wheel Diameter Dimension (when at rest or recoiling)
    const pWheelBot = P(rx, 0, 0);
    const pWheelTop = P(rx, 1.448, 0);
    drawDimLine(ctx, pWheelBot.x + 56, pWheelBot.y, pWheelTop.x + 56, pWheelTop.y, '57" (1.45 m)', INK_DIM, 0);
  }

  function drawPlateBPlanOrEnd(sim, mode) {
    const { ctx, w, h } = syncCanvasDPR(planCanvas);
    ctx.clearRect(0, 0, w, h);

    const cam =
      mode === 'FRONT'
        ? orthoCameras.frontCam
        : mode === 'BREECH'
          ? orthoCameras.breechCam
          : orthoCameras.planCam;
    const P = (wx, wy, wz) => orthoCameras.worldToPx(tmpV.set(wx, wy, wz), cam, w, h);
    const rx = sim.recoilX;

    if (mode === 'PLAN') {
      // Wheel track dimension (60" / 1.52 m)
      const pL = P(rx, 0.724, -0.76);
      const pR = P(rx, 0.724, 0.76);
      drawDimLine(ctx, pL.x + 34, pL.y, pR.x + 34, pR.y, '60" TRACK (1.52 m)', INK_DIM, 0);

      // Centerline & Recoil axis
      const pRear = P(-4.5, 0, 0);
      const pFront = P(2.0, 0, 0);
      ctx.save();
      ctx.strokeStyle = INK_DIM;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(pRear.x, pRear.y);
      ctx.lineTo(pFront.x, pFront.y);
      ctx.stroke();
      ctx.restore();

      // Recoil offset marker from X=0
      if (Math.abs(rx) > 0.04) {
        const p0 = P(0, 0, 0);
        const pNow = P(rx, 0, 0);
        drawDimLine(ctx, p0.x, p0.y - 48, pNow.x, pNow.y - 48, `Δx ${rx.toFixed(2)} m`, INK_ACCENT, 0);
      }
    } else {
      // FRONT or BREECH
      const pWheelL = P(rx, 0.724, -0.76);
      const pWheelR = P(rx, 0.724, 0.76);
      drawDimLine(ctx, pWheelL.x, pWheelL.y + 72, pWheelR.x, pWheelR.y + 72, 'WHEEL TRACK 1.52 m', INK_DIM, 0);

      const pBore = P(rx + 0.06, 1.03, 0);
      ctx.save();
      ctx.fillStyle = INK_PRIMARY;
      ctx.font = FONT_SMALL;
      ctx.fillText(
        mode === 'FRONT' ? 'BORE Ø 4.62" (117.3 mm)' : `VENT / BREECH (${sim.loadState})`,
        pBore.x + 28,
        pBore.y - 36
      );
      ctx.restore();
    }
  }

  function drawPlateCPressure(sim) {
    const { ctx, w, h } = syncCanvasDPR(pressureCanvas);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 42, r: 12, t: 24, b: 24 };
    const pw = Math.max(20, w - pad.l - pad.r);
    const ph = Math.max(20, h - pad.t - pad.b);

    // Header
    ctx.fillStyle = INK_PRIMARY;
    ctx.font = FONT_MONO;
    ctx.fillText('CHAMBER PRESSURE P(t)', pad.l, 14);

    // Grid
    ctx.strokeStyle = INK_GRID;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ph * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const x = pad.l + (pw * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = INK_DIM;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, pad.t + ph);
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.stroke();

    const spec = computeInteriorSpec(sim.chargeLb, sim.ammoType);
    const maxT = 0.016; // 16 ms window
    const maxP = 120;   // 120 MPa scale

    // Muzzle exit vertical marker
    const exitX = pad.l + (spec.tExitSec / maxT) * pw;
    ctx.save();
    ctx.strokeStyle = 'rgba(103, 232, 165, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(exitX, pad.t);
    ctx.lineTo(exitX, pad.t + ph);
    ctx.stroke();
    ctx.fillStyle = INK_GREEN;
    ctx.font = FONT_SMALL;
    ctx.fillText(`EXIT ${(spec.tExitSec * 1000).toFixed(1)}ms`, Math.min(w - 64, exitX + 3), pad.t + 11);
    ctx.restore();

    // Pressure curve
    ctx.save();
    ctx.strokeStyle = INK_ACCENT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const samples = 80;
    for (let i = 0; i <= samples; i++) {
      const t = (maxT * i) / samples;
      const s = sampleInteriorPressure(t, spec);
      const x = pad.l + (t / maxT) * pw;
      const y = pad.t + ph - Math.min(1, s.pressureMPa / maxP) * ph;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Shaded area under curve
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.lineTo(pad.l, pad.t + ph);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 138, 71, 0.14)';
    ctx.fill();
    ctx.restore();

    // Live firing cursor during interior burn
    if (sim.interiorActive) {
      const tClamped = Math.min(maxT, sim.interiorTimeSec);
      const cur = sampleInteriorPressure(tClamped, spec);
      const cx = pad.l + (tClamped / maxT) * pw;
      const cy = pad.t + ph - Math.min(1, cur.pressureMPa / maxP) * ph;
      ctx.save();
      ctx.strokeStyle = INK_GOLD;
      ctx.beginPath();
      ctx.moveTo(cx, pad.t);
      ctx.lineTo(cx, pad.t + ph);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Axis ticks & peak readout
    ctx.fillStyle = INK_DIM;
    ctx.font = FONT_SMALL;
    ctx.fillText('120', 8, pad.t + 8);
    ctx.fillText('60', 14, pad.t + ph * 0.5 + 3);
    ctx.fillText('0 MPa', 4, pad.t + ph);
    ctx.fillText('0', pad.l - 3, pad.t + ph + 12);
    ctx.fillText('8 ms', pad.l + pw * 0.5 - 10, pad.t + ph + 12);
    ctx.fillText('16 ms', pad.l + pw - 24, pad.t + ph + 12);

    ctx.fillStyle = INK_GOLD;
    ctx.textAlign = 'right';
    ctx.fillText(`PEAK ${spec.peakPressureMPa.toFixed(1)} MPa`, pad.l + pw, 14);
    ctx.textAlign = 'left';
  }

  function drawPlateCTrajectory(sim) {
    const { ctx, w, h } = syncCanvasDPR(trajectoryCanvas);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 42, r: 12, t: 24, b: 24 };
    const pw = Math.max(20, w - pad.l - pad.r);
    const ph = Math.max(20, h - pad.t - pad.b);

    ctx.fillStyle = INK_PRIMARY;
    ctx.font = FONT_MONO;
    ctx.fillText('BALLISTIC TRAJECTORY y(x)', pad.l, 14);

    // Grid
    ctx.strokeStyle = INK_GRID;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ph * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const x = pad.l + (pw * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = INK_DIM;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, pad.t + ph);
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.stroke();

    const traj = sim.trajectory;
    const maxX = Math.max(100, traj.rangeM * 1.15, traj.vacuumPoints[traj.vacuumPoints.length - 1]?.x || 100);
    const maxVacY = traj.vacuumPoints.reduce((m, p) => Math.max(m, p.y), 1);
    const maxY = Math.max(12, traj.apexY * 1.25, maxVacY * 1.15);

    const toPx = (x, y) => ({
      x: pad.l + (x / maxX) * pw,
      y: pad.t + ph - (Math.max(0, y) / maxY) * ph
    });

    // Vacuum parabola (dashed dim)
    ctx.save();
    ctx.strokeStyle = 'rgba(115, 198, 245, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    traj.vacuumPoints.forEach((p, idx) => {
      const pt = toPx(p.x, p.y);
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();

    // RK4 Air-drag trajectory
    ctx.save();
    ctx.strokeStyle = INK_GREEN;
    ctx.lineWidth = 2;
    ctx.beginPath();
    traj.points.forEach((p, idx) => {
      const pt = toPx(p.x, p.y);
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();

    // Apex marker
    const apexPt = toPx(traj.apexX, traj.apexY);
    ctx.fillStyle = INK_GOLD;
    ctx.beginPath();
    ctx.arc(apexPt.x, apexPt.y, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = FONT_SMALL;
    ctx.fillText(`APEX ${traj.apexY.toFixed(0)}m`, Math.min(w - 60, apexPt.x + 4), Math.max(pad.t + 10, apexPt.y - 4));

    // Live flying projectile marker synchronized with 3D shot
    if (sim.flightSample && !sim.flightSample.done) {
      const livePt = toPx(sim.flightSample.x, sim.flightSample.y);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK_ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(livePt.x, livePt.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Axis labels
    ctx.fillStyle = INK_DIM;
    ctx.font = FONT_SMALL;
    ctx.fillText(`${Math.round(maxY)}m`, 6, pad.t + 8);
    ctx.fillText('0m', 14, pad.t + ph);
    ctx.fillText('0', pad.l - 3, pad.t + ph + 12);
    ctx.fillText(`${Math.round(maxX * 0.5)}m`, pad.l + pw * 0.5 - 12, pad.t + ph + 12);
    ctx.fillText(`${Math.round(maxX)}m`, pad.l + pw - 28, pad.t + ph + 12);

    ctx.fillStyle = INK_GREEN;
    ctx.textAlign = 'right';
    ctx.fillText(`RNG ${Math.round(traj.rangeM)} m`, pad.l + pw, 14);
    ctx.textAlign = 'left';
  }

  function renderAll(sim, plateBMode) {
    drawPlateASide(sim);
    drawPlateBPlanOrEnd(sim, plateBMode);
    drawPlateCPressure(sim);
    drawPlateCTrajectory(sim);
  }

  return { renderAll };
}
