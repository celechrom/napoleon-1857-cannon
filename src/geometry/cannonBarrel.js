import * as THREE from 'three/webgpu';
import { attachBlueprintTwin } from '../shaders/tslMaterials.js';

/**
 * Historical Model 1857 12-Pounder Napoleon Smoothbore Bronze Barrel
 * Total tube length (excl. cascabel): 66" = 1.676 m
 * Bore diameter: 4.62" = 0.1173 m (bore radius = 0.05865 m)
 * Axis: +X forward (muzzle at x = +1.016), trunnion axis at (0, 0, 0).
 */
export function createCannonBarrel(materials) {
  const barrelPivot = new THREE.Group();
  barrelPivot.name = 'barrelPivot';
  // Mounted on carriage trunnion beds at (0.06, 1.03, 0)
  barrelPivot.position.set(0.06, 1.03, 0);

  // Outer profile: [x, radius] from cascabel tip (-0.82) to muzzle face (+1.016)
  const outerProfile = [
    [-0.820, 0.000],
    [-0.812, 0.030], // cascabel knob
    [-0.785, 0.044],
    [-0.752, 0.041],
    [-0.730, 0.024], // cascabel neck
    [-0.700, 0.036],
    [-0.675, 0.088], // breech plate curve
    [-0.660, 0.144], // base of breech
    [-0.642, 0.156], // base ring fillet
    [-0.625, 0.156], // base ring crest
    [-0.610, 0.148], // base ogee
    [-0.560, 0.146], // reinforce start
    [-0.220, 0.141], // first reinforce taper
    [-0.195, 0.138], // reinforce astragal transition
    [0.080,  0.128], // trunnion zone
    [0.100,  0.125], // chase astragal
    [0.835,  0.101], // long graceful chase taper
    [0.865,  0.105], // muzzle neck astragal
    [0.910,  0.102], // neck hollow
    [0.965,  0.130], // muzzle swell tulip
    [0.996,  0.126],
    [1.016,  0.110]  // muzzle face outer rim
  ];

  // Inner hollow bore: from muzzle face (+1.016) back to hemispherical chamber end (-0.525)
  const boreR = 0.05865;
  const innerProfile = [
    [1.016, boreR],
    [0.985, boreR],
    [-0.475, boreR],
    [-0.502, boreR * 0.86],
    [-0.520, boreR * 0.50],
    [-0.526, 0.000]
  ];

  // Combine into closed cross-section points for LatheGeometry (x -> Lathe y, r -> Lathe x)
  const lathePoints = [
    ...outerProfile.map(([x, r]) => new THREE.Vector2(r, x)),
    ...innerProfile.map(([x, r]) => new THREE.Vector2(r, x))
  ];

  // 3/4 main tube (phi 0 .. 1.5*PI): covers bottom and rear quadrants
  const mainBarrelGeo = new THREE.LatheGeometry(lathePoints, 48, 0, Math.PI * 1.5);
  const mainBarrelMesh = new THREE.Mesh(mainBarrelGeo, materials.bronze);
  mainBarrelMesh.rotation.z = -Math.PI / 2;
  barrelPivot.add(mainBarrelMesh);
  attachBlueprintTwin(mainBarrelMesh, {
    solidMat: materials.blueprintBarrelSolid,
    edgeMat: materials.blueprintEdgePrimary,
    thresholdAngle: 26,
    parent: barrelPivot
  });

  // 1/4 removable cutaway quadrant (phi 1.5*PI .. 2*PI): covers upper-front +Y/+Z quadrant
  const cutawayGeo = new THREE.LatheGeometry(lathePoints, 18, Math.PI * 1.5, Math.PI * 0.5);
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'barrelCutawayQuadrant';
  barrelPivot.add(cutawayGroup);

  const cutawayMesh = new THREE.Mesh(cutawayGeo, materials.bronze);
  cutawayMesh.rotation.z = -Math.PI / 2;
  cutawayGroup.add(cutawayMesh);
  attachBlueprintTwin(cutawayMesh, {
    solidMat: materials.blueprintBarrelSolid,
    edgeMat: materials.blueprintEdgePrimary,
    thresholdAngle: 26,
    parent: cutawayGroup
  });

  // Radial bronze cross-section faces visible when cutaway quadrant is removed
  const cutSectionGroup = new THREE.Group();
  cutSectionGroup.name = 'barrelCutSectionFaces';
  barrelPivot.add(cutSectionGroup);

  const wallShape = buildWallSectionShape(outerProfile, innerProfile);
  const wallGeo = new THREE.ShapeGeometry(wallShape, 12);

  // Horizontal cut face (y = 0, z > 0)
  const hFace = new THREE.Mesh(wallGeo, materials.bronzeCutFace);
  hFace.rotation.x = -Math.PI / 2;
  hFace.layers.set(0);
  cutSectionGroup.add(hFace);

  // Vertical cut face (z = 0, y > 0)
  const vFace = new THREE.Mesh(wallGeo, materials.bronzeCutFace);
  vFace.layers.set(0);
  cutSectionGroup.add(vFace);

  // Layer-1 always-visible internal bore dashed/accent profile lines for Plate A technical drawing
  const boreOutlineGeo = buildBoreOutlineGeometry(boreR);
  const boreOutlineLines = new THREE.LineSegments(boreOutlineGeo, materials.blueprintBoreOutline);
  boreOutlineLines.layers.set(1);
  barrelPivot.add(boreOutlineLines);

  // ---------------------------------------------------------------------------
  // Trunnions & Rimbases (Z = ±0.128 to ±0.248)
  // ---------------------------------------------------------------------------
  const trunnionR = 0.05865;
  const rimbaseR = 0.074;
  for (const side of [-1, 1]) {
    // Rimbase shoulder
    const rimGeo = new THREE.CylinderGeometry(rimbaseR, rimbaseR * 1.04, 0.032, 24);
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, materials.bronze);
    rim.position.set(0, 0, side * 0.132);
    barrelPivot.add(rim);
    attachBlueprintTwin(rim, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      thresholdAngle: 25,
      parent: barrelPivot
    });

    // Cylindrical trunnion journal
    const trunGeo = new THREE.CylinderGeometry(trunnionR, trunnionR, 0.11, 24);
    trunGeo.rotateX(Math.PI / 2);
    const trun = new THREE.Mesh(trunGeo, materials.bronze);
    trun.position.set(0, 0, side * 0.19);
    barrelPivot.add(trun);
    attachBlueprintTwin(trun, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      thresholdAngle: 25,
      parent: barrelPivot
    });
  }

  // ---------------------------------------------------------------------------
  // Copper Vent Bushing, Friction Primer & Brass Sights
  // ---------------------------------------------------------------------------
  const ventGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.045, 16);
  const ventMesh = new THREE.Mesh(ventGeo, materials.copper);
  ventMesh.position.set(-0.49, 0.145, 0);
  ventMesh.rotation.z = 0.16;
  barrelPivot.add(ventMesh);
  attachBlueprintTwin(ventMesh, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgeSecondary,
    thresholdAngle: 25,
    parent: barrelPivot
  });

  // Friction primer tube (visible when primed)
  const primerGroup = new THREE.Group();
  primerGroup.position.set(-0.495, 0.172, 0);
  primerGroup.rotation.z = 0.16;
  const primerTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.036, 10),
    materials.copper
  );
  const primerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.009, 0.0025, 8, 16),
    materials.brass
  );
  primerRing.position.set(0, 0.018, 0);
  primerGroup.add(primerTube, primerRing);
  barrelPivot.add(primerGroup);
  attachBlueprintTwin(primerTube, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintAccent,
    parent: primerGroup,
    castShadow: false
  });

  // Rear Pendulum Hausse Sight Base (Brass)
  const rearSightBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.056, 0.024),
    materials.brass
  );
  rearSightBase.position.set(-0.635, 0.172, 0);
  barrelPivot.add(rearSightBase);
  attachBlueprintTwin(rearSightBase, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: barrelPivot
  });

  // Front Muzzle Sight Blade
  const frontSight = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.026, 0.008),
    materials.brass
  );
  frontSight.position.set(0.968, 0.136, 0);
  barrelPivot.add(frontSight);
  attachBlueprintTwin(frontSight, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: barrelPivot
  });

  // ---------------------------------------------------------------------------
  // Internal Chamber Pressure Gas Core (Layer 0 + Layer 1 live pressure glow)
  // ---------------------------------------------------------------------------
  const pressureGeo = new THREE.CylinderGeometry(boreR * 0.88, boreR * 0.88, 1.52, 24, 1, false);
  pressureGeo.rotateZ(-Math.PI / 2);
  const pressureCoreMesh = new THREE.Mesh(pressureGeo, materials.pressureCore);
  pressureCoreMesh.position.set(0.245, 0, 0); // spans x = -0.515 .. +1.005
  pressureCoreMesh.layers.enable(1); // visible in BOTH 3D cutaway AND Plate A orthographic!
  barrelPivot.add(pressureCoreMesh);

  function setCutaway(enabled) {
    cutawayGroup.visible = !enabled;
    cutSectionGroup.visible = enabled;
  }

  function setPrimerVisible(visible) {
    primerGroup.visible = visible;
  }

  setCutaway(false);
  setPrimerVisible(true);

  return {
    barrelPivot,
    pressureCoreMesh,
    setCutaway,
    setPrimerVisible
  };
}

/**
 * Builds closed 2D cross-section polygon between outer barrel profile and inner bore.
 */
function buildWallSectionShape(outerProfile, innerProfile) {
  const shape = new THREE.Shape();
  shape.moveTo(outerProfile[0][0], outerProfile[0][1]);
  for (let i = 1; i < outerProfile.length; i++) {
    shape.lineTo(outerProfile[i][0], outerProfile[i][1]);
  }
  for (let i = 0; i < innerProfile.length; i++) {
    shape.lineTo(innerProfile[i][0], innerProfile[i][1]);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds crisp Layer-1 bore wall & chamber lines so Plate A always shows internal geometry.
 */
function buildBoreOutlineGeometry(boreR) {
  const pts = [];
  const segs = 16;
  const xStart = -0.475;
  const xEnd = 1.016;
  // Dashed top & bottom bore walls
  for (let i = 0; i < segs; i++) {
    const x0 = xStart + ((xEnd - xStart) * i) / segs;
    const x1 = xStart + ((xEnd - xStart) * (i + 0.58)) / segs;
    pts.push(x0, boreR, 0, x1, boreR, 0);
    pts.push(x0, -boreR, 0, x1, -boreR, 0);
  }
  // Hemispherical powder chamber end curve
  const arcSteps = 10;
  for (let i = 0; i < arcSteps; i++) {
    const a0 = -Math.PI / 2 + (Math.PI * i) / arcSteps;
    const a1 = -Math.PI / 2 + (Math.PI * (i + 1)) / arcSteps;
    pts.push(
      xStart - Math.cos(a0) * 0.051,
      Math.sin(a0) * boreR,
      0,
      xStart - Math.cos(a1) * 0.051,
      Math.sin(a1) * boreR,
      0
    );
  }
  // Vent shaft dashed centerline
  pts.push(-0.49, boreR, 0, -0.49, 0.17, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}
