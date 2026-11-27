import * as THREE from 'three/webgpu';
import { attachBlueprintTwin } from '../shaders/tslMaterials.js';

/**
 * Builds a pair of authentic 1857 US Artillery No. 1 Wheels:
 * 57" diameter (R = 0.724 m), 14 dished white-oak spokes, turned nave with 4 iron bands,
 * wooden felloe ring with splice plates, and shrunk-fit wrought-iron tire.
 */
export function createCannonWheels(materials) {
  const wheelRadius = 0.724;
  const wheelTrackHalf = 0.76; // ~60" track width

  const wheelLeft = buildSingleWheel(materials, -1, wheelRadius);
  wheelLeft.position.set(0, wheelRadius, -wheelTrackHalf);

  const wheelRight = buildSingleWheel(materials, 1, wheelRadius);
  wheelRight.position.set(0, wheelRadius, wheelTrackHalf);

  function setWheelRotation(angleRad) {
    // Rolling backward (-X) rotates clockwise when viewed from +Z -> positive Z rotation
    wheelLeft.rotation.z = angleRad;
    wheelRight.rotation.z = angleRad;
  }

  return {
    wheelLeft,
    wheelRight,
    wheelRadius,
    wheelTrackHalf,
    setWheelRotation
  };
}

function buildSingleWheel(materials, sideSign, R) {
  const wheelGroup = new THREE.Group();
  wheelGroup.name = sideSign < 0 ? 'wheelLeft' : 'wheelRight';

  // 1. Turned White Oak Nave (Hub) via LatheGeometry
  const navePoints = [
    new THREE.Vector2(0.044, -0.17),
    new THREE.Vector2(0.088, -0.17),
    new THREE.Vector2(0.096, -0.11),
    new THREE.Vector2(0.132, -0.04),
    new THREE.Vector2(0.136, 0.0),
    new THREE.Vector2(0.130, 0.04),
    new THREE.Vector2(0.094, 0.11),
    new THREE.Vector2(0.084, 0.17),
    new THREE.Vector2(0.044, 0.17)
  ];
  const naveGeo = new THREE.LatheGeometry(navePoints, 28);
  naveGeo.rotateX(Math.PI / 2);
  const naveMesh = new THREE.Mesh(naveGeo, materials.oakWood);
  wheelGroup.add(naveMesh);
  attachBlueprintTwin(naveMesh, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    thresholdAngle: 26,
    parent: wheelGroup
  });

  // Brass axle box core
  const boxGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.35, 20);
  boxGeo.rotateX(Math.PI / 2);
  const boxMesh = new THREE.Mesh(boxGeo, materials.brass);
  wheelGroup.add(boxMesh);
  attachBlueprintTwin(boxMesh, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgeSecondary,
    parent: wheelGroup
  });

  // 4 Wrought-Iron Nave Bands
  const bandPositions = [-0.155, -0.095, 0.095, 0.155];
  const bandRadii = [0.092, 0.105, 0.104, 0.088];
  bandPositions.forEach((zOff, idx) => {
    const bandGeo = new THREE.CylinderGeometry(bandRadii[idx], bandRadii[idx], 0.022, 24, 1, false);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, materials.wroughtIron);
    band.position.z = zOff * sideSign;
    wheelGroup.add(band);
    attachBlueprintTwin(band, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      thresholdAngle: 30,
      parent: wheelGroup
    });
  });

  // 2. 14 Tapered Dished White-Oak Spokes (~2.2 deg outward dish)
  const spokeCount = 14;
  const felloeInnerR = R - 0.082;
  const spokeLen = felloeInnerR - 0.108;
  const dishRad = sideSign * 0.038;

  // Shared tapered spoke geometry (oval-ish octagonal cross section)
  const spokeGeo = new THREE.CylinderGeometry(0.020, 0.026, spokeLen, 10);
  spokeGeo.scale(1.0, 1.0, 0.68);
  spokeGeo.translate(0, spokeLen * 0.5 + 0.105, 0);

  for (let i = 0; i < spokeCount; i++) {
    const theta = (i / spokeCount) * Math.PI * 2;
    const spokePivot = new THREE.Group();
    spokePivot.rotation.z = theta;

    const spokeMesh = new THREE.Mesh(spokeGeo, materials.rawOak);
    spokeMesh.rotation.x = -dishRad;
    spokePivot.add(spokeMesh);

    attachBlueprintTwin(spokeMesh, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      thresholdAngle: 32,
      parent: spokePivot
    });

    wheelGroup.add(spokePivot);
  }

  // 3. Wooden Felloe Rim (hollow extruded circular band)
  const dishOffsetZ = sideSign * 0.024;
  const tireThickness = 0.016;
  const felloeOuterR = R - tireThickness;
  const felloeShape = new THREE.Shape();
  felloeShape.absarc(0, 0, felloeOuterR, 0, Math.PI * 2, false);
  const felloeHole = new THREE.Path();
  felloeHole.absarc(0, 0, felloeInnerR, 0, Math.PI * 2, true);
  felloeShape.holes.push(felloeHole);

  const felloeGeo = new THREE.ExtrudeGeometry(felloeShape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 48
  });
  felloeGeo.translate(0, 0, -0.036);

  const felloeMesh = new THREE.Mesh(felloeGeo, materials.oakWood);
  felloeMesh.position.z = dishOffsetZ;
  wheelGroup.add(felloeMesh);
  attachBlueprintTwin(felloeMesh, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    thresholdAngle: 28,
    parent: wheelGroup
  });

  // 4. Shrunk-Fit Wrought-Iron Tire
  const tireShape = new THREE.Shape();
  tireShape.absarc(0, 0, R, 0, Math.PI * 2, false);
  const tireHole = new THREE.Path();
  tireHole.absarc(0, 0, felloeOuterR - 0.001, 0, Math.PI * 2, true);
  tireShape.holes.push(tireHole);

  const tireGeo = new THREE.ExtrudeGeometry(tireShape, {
    depth: 0.078,
    bevelEnabled: false,
    curveSegments: 52
  });
  tireGeo.translate(0, 0, -0.039);

  const tireMesh = new THREE.Mesh(tireGeo, materials.wroughtIron);
  tireMesh.position.z = dishOffsetZ;
  wheelGroup.add(tireMesh);
  attachBlueprintTwin(tireMesh, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    thresholdAngle: 28,
    parent: wheelGroup
  });

  // 7 Felloe splice plates + 14 tire bolt heads
  const boltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8);
  const plateGeo = new THREE.BoxGeometry(0.014, 0.068, 0.082);
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + Math.PI / 14;
    const bx = Math.cos(ang) * (R - 0.002);
    const by = Math.sin(ang) * (R - 0.002);
    const bolt = new THREE.Mesh(boltGeo, materials.wroughtIron);
    bolt.position.set(bx, by, dishOffsetZ);
    bolt.rotation.z = ang - Math.PI / 2;
    wheelGroup.add(bolt);

    if (i % 2 === 0) {
      const pAng = (i / 14) * Math.PI * 2;
      const px = Math.cos(pAng) * ((felloeInnerR + felloeOuterR) * 0.5);
      const py = Math.sin(pAng) * ((felloeInnerR + felloeOuterR) * 0.5);
      const plate = new THREE.Mesh(plateGeo, materials.wroughtIron);
      plate.position.set(px, py, dishOffsetZ);
      plate.rotation.z = pAng;
      wheelGroup.add(plate);
      attachBlueprintTwin(plate, {
        solidMat: materials.blueprintSolid,
        edgeMat: materials.blueprintEdgeSecondary,
        parent: wheelGroup
      });
    }
  }

  return wheelGroup;
}
