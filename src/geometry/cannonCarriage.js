import * as THREE from 'three/webgpu';
import { attachBlueprintTwin } from '../shaders/tslMaterials.js';
import { createCannonWheels } from './cannonWheels.js';

/**
 * Builds the Model 1857 No. 1 White-Oak Field Gun Carriage:
 * - Contoured white-oak stock (trail) resting at Y = 0 on the trail shoe
 * - Twin cheek plates with iron garnish straps & bolts
 * - Forged iron trunnion plates, hinged cap squares, eye-pins & keys
 * - Axletree body & forged iron spindle arms
 * - Mechanically linked helical Elevating Screw + 4-arm turnstile handles
 * - Swinging tar bucket under axle + lunette ring + stowed handspike & prolonge
 */
export function createCannonCarriage(materials) {
  const carriageGroup = new THREE.Group();
  carriageGroup.name = 'carriageGroup';

  // ---------------------------------------------------------------------------
  // 1. White-Oak Stock (Trail) — Extruded authentic side profile
  // ---------------------------------------------------------------------------
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.26, 0.72);
  stockShape.lineTo(0.26, 0.85);
  stockShape.lineTo(-0.56, 0.67);
  stockShape.lineTo(-1.82, 0.34);
  stockShape.lineTo(-2.34, 0.16);
  stockShape.quadraticCurveTo(-2.48, 0.11, -2.47, 0.03);
  stockShape.lineTo(-2.39, 0.008);
  stockShape.lineTo(-2.05, 0.06);
  stockShape.lineTo(-0.62, 0.45);
  stockShape.lineTo(0.18, 0.67);
  stockShape.closePath();

  const stockGeo = new THREE.ExtrudeGeometry(stockShape, {
    depth: 0.25,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  stockGeo.translate(0, 0, -0.125);

  const stockMesh = new THREE.Mesh(stockGeo, materials.oakWood);
  carriageGroup.add(stockMesh);
  attachBlueprintTwin(stockMesh, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    thresholdAngle: 24,
    parent: carriageGroup
  });

  // ---------------------------------------------------------------------------
  // 2. Twin Contoured Oak Cheeks + Iron Garnish Plates + Trunnion Beds
  // ---------------------------------------------------------------------------
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(-0.76, 0.68);
  cheekShape.lineTo(0.28, 0.82);
  cheekShape.lineTo(0.32, 0.99);
  cheekShape.lineTo(0.145, 1.055);
  // Semicircular trunnion cradle dip around (0.06, 1.03)
  cheekShape.absarc(0.06, 1.03, 0.062, 0.15, Math.PI - 0.15, true);
  cheekShape.lineTo(-0.08, 1.05);
  cheekShape.lineTo(-0.42, 0.93);
  cheekShape.lineTo(-0.76, 0.78);
  cheekShape.closePath();

  const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
    depth: 0.088,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2
  });

  for (const side of [-1, 1]) {
    const zCenter = side * 0.182;
    const cheek = new THREE.Mesh(cheekGeo, materials.oakWood);
    cheek.position.z = zCenter - 0.044;
    carriageGroup.add(cheek);
    attachBlueprintTwin(cheek, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      thresholdAngle: 24,
      parent: carriageGroup
    });

    // Iron trunnion plate & hinged cap square over the trunnion
    const capSquare = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.015, 10, 20, Math.PI),
      materials.wroughtIron
    );
    capSquare.position.set(0.06, 1.03, zCenter);
    carriageGroup.add(capSquare);
    attachBlueprintTwin(capSquare, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      thresholdAngle: 28,
      parent: carriageGroup
    });

    // Cap-square retaining bolts / eye-pins
    for (const dx of [-0.074, 0.074]) {
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.16, 10),
        materials.wroughtIron
      );
      pin.position.set(0.06 + dx, 0.99, zCenter);
      carriageGroup.add(pin);
      attachBlueprintTwin(pin, {
        solidMat: materials.blueprintSolid,
        edgeMat: materials.blueprintEdgeSecondary,
        parent: carriageGroup
      });
    }

    // Iron garnish strap along cheek top edge
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.022, 0.094),
      materials.wroughtIron
    );
    strap.position.set(-0.36, 0.91, zCenter);
    strap.rotation.z = 0.27;
    carriageGroup.add(strap);
    attachBlueprintTwin(strap, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgeSecondary,
      parent: carriageGroup
    });

    // Cheek hex bolts
    for (const [bx, by] of [
      [-0.64, 0.77],
      [-0.36, 0.85],
      [-0.12, 0.92],
      [0.21, 0.93]
    ]) {
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.013, 0.112, 6),
        materials.wroughtIron
      );
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bx, by, zCenter);
      carriageGroup.add(bolt);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Axletree Body (Oak) & Forged Iron Axle Bar + Spindle Arms
  // ---------------------------------------------------------------------------
  const axleBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.18, 1.18),
    materials.oakWood
  );
  axleBody.position.set(0, 0.724, 0);
  carriageGroup.add(axleBody);
  attachBlueprintTwin(axleBody, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: carriageGroup
  });

  const axleIronBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 1.88, 18),
    materials.wroughtIron
  );
  axleIronBar.rotation.x = Math.PI / 2;
  axleIronBar.position.set(0, 0.724, 0);
  carriageGroup.add(axleIronBar);
  attachBlueprintTwin(axleIronBar, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgeSecondary,
    parent: carriageGroup
  });

  // Under-strap U-bolts holding axle to cheeks
  for (const zSign of [-1, 1]) {
    const axleStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.21, 0.045),
      materials.wroughtIron
    );
    axleStrap.position.set(0, 0.735, zSign * 0.22);
    carriageGroup.add(axleStrap);
    attachBlueprintTwin(axleStrap, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgeSecondary,
      parent: carriageGroup
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Trail Plate, Lunette Ring, Pointing Rings & Stowed Handspike
  // ---------------------------------------------------------------------------
  const lunetteGeo = new THREE.TorusGeometry(0.068, 0.018, 12, 24);
  lunetteGeo.rotateX(Math.PI / 2);
  const lunette = new THREE.Mesh(lunetteGeo, materials.wroughtIron);
  lunette.position.set(-2.51, 0.055, 0);
  lunette.rotation.z = 0.16;
  carriageGroup.add(lunette);
  attachBlueprintTwin(lunette, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: carriageGroup
  });

  const trailShoe = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.038, 0.27),
    materials.wroughtIron
  );
  trailShoe.position.set(-2.26, 0.028, 0);
  trailShoe.rotation.z = -0.22;
  carriageGroup.add(trailShoe);
  attachBlueprintTwin(trailShoe, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: carriageGroup
  });

  // Pointing rings & handspike socket
  for (const px of [-2.05, -2.35]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.008, 8, 18),
      materials.wroughtIron
    );
    ring.position.set(px, 0.17 + (px + 2.05) * 0.28, 0.145);
    carriageGroup.add(ring);
  }

  // Stowed wooden traversing handspike on right side of stock
  const handspike = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.028, 1.35, 12),
    materials.rawOak
  );
  handspike.rotation.z = Math.PI / 2 - 0.28;
  handspike.position.set(-1.62, 0.34, 0.155);
  carriageGroup.add(handspike);
  attachBlueprintTwin(handspike, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgeSecondary,
    parent: carriageGroup
  });

  // Coiled hemp prolonge rope mounted near mid-stock
  const prolonge = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.024, 10, 26),
    materials.ropeMat
  );
  prolonge.position.set(-1.35, 0.44, 0.15);
  prolonge.rotation.y = 0.05;
  carriageGroup.add(prolonge);
  attachBlueprintTwin(prolonge, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgeSecondary,
    parent: carriageGroup
  });

  // ---------------------------------------------------------------------------
  // 5. Mechanically Linked Elevating Screw & Brass Nut Box
  // ---------------------------------------------------------------------------
  const nutBox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.074, 0.12, 16),
    materials.brass
  );
  nutBox.position.set(-0.58, 0.59, 0);
  carriageGroup.add(nutBox);
  attachBlueprintTwin(nutBox, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: carriageGroup
  });

  const elevatingScrewGroup = new THREE.Group();
  elevatingScrewGroup.name = 'elevatingScrewGroup';
  elevatingScrewGroup.position.set(-0.58, 0.884, 0); // top cap meets breech underside at 0 deg
  carriageGroup.add(elevatingScrewGroup);

  // Main screw shaft (extends downward from cap at y=0 to y=-0.38)
  const screwShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.38, 16),
    materials.wroughtIron
  );
  screwShaft.position.y = -0.19;
  elevatingScrewGroup.add(screwShaft);
  attachBlueprintTwin(screwShaft, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: elevatingScrewGroup
  });

  // Procedural helical screw thread using TubeGeometry along helical curve
  const helixPts = [];
  const turns = 11;
  const steps = turns * 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const y = -0.055 - t * 0.31;
    helixPts.push(new THREE.Vector3(Math.cos(ang) * 0.026, y, Math.sin(ang) * 0.026));
  }
  const helixCurve = new THREE.CatmullRomCurve3(helixPts);
  const threadGeo = new THREE.TubeGeometry(helixCurve, 130, 0.0055, 6, false);
  const threadMesh = new THREE.Mesh(threadGeo, materials.wroughtIron);
  elevatingScrewGroup.add(threadMesh);

  // Rounded breech-contact head cap
  const capHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.036, 0.036, 20),
    materials.wroughtIron
  );
  capHead.position.y = -0.018;
  elevatingScrewGroup.add(capHead);
  attachBlueprintTwin(capHead, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: elevatingScrewGroup
  });

  // 4-arm forged turnstile handles at y = -0.052
  for (let i = 0; i < 4; i++) {
    const armAngle = (i * Math.PI) / 2;
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.011, 0.17, 10),
      materials.wroughtIron
    );
    arm.rotation.z = Math.PI / 2;
    arm.position.set(Math.cos(armAngle) * 0.09, -0.052, Math.sin(armAngle) * 0.09);
    arm.rotation.y = -armAngle;
    elevatingScrewGroup.add(arm);
    attachBlueprintTwin(arm, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgePrimary,
      parent: elevatingScrewGroup
    });

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), materials.brass);
    knob.position.set(Math.cos(armAngle) * 0.175, -0.052, Math.sin(armAngle) * 0.175);
    elevatingScrewGroup.add(knob);
  }

  // ---------------------------------------------------------------------------
  // 6. Swinging Tar Bucket under Axle (Pendulum Physics on Recoil)
  // ---------------------------------------------------------------------------
  const bucketPivot = new THREE.Group();
  bucketPivot.name = 'tarBucketPivot';
  bucketPivot.position.set(-0.18, 0.66, 0);
  carriageGroup.add(bucketPivot);

  const bail = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.007, 8, 18, Math.PI),
    materials.wroughtIron
  );
  bail.position.y = -0.08;
  bucketPivot.add(bail);

  const bucketBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.072, 0.22, 18),
    materials.tarBucketMat
  );
  bucketBody.position.y = -0.19;
  bucketPivot.add(bucketBody);
  attachBlueprintTwin(bucketBody, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgeSecondary,
    parent: bucketPivot
  });

  // ---------------------------------------------------------------------------
  // 7. Attach 14-Spoke Artillery Wheels
  // ---------------------------------------------------------------------------
  const wheels = createCannonWheels(materials);
  carriageGroup.add(wheels.wheelLeft, wheels.wheelRight);

  /**
   * Keeps the elevating screw head continuously flush with the barrel breech underside
   * and spins the turnstile proportionally to screw travel.
   */
  function updateElevation(elevationRad) {
    // Breech underside at barrel local (-0.64, -0.146, 0), pivot at y = 1.03
    const breechUndersideY = 1.03 - 0.64 * Math.sin(elevationRad) - 0.146 * Math.cos(elevationRad);
    elevatingScrewGroup.position.y = breechUndersideY;
    elevatingScrewGroup.rotation.y = elevationRad * 24.0;
    return breechUndersideY;
  }

  return {
    carriageGroup,
    elevatingScrewGroup,
    bucketPivot,
    wheels,
    updateElevation
  };
}
