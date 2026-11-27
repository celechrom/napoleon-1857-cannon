import * as THREE from 'three/webgpu';
import { attachBlueprintTwin } from '../shaders/tslMaterials.js';

/**
 * Procedural loading drill props attached directly inside `barrelPivot`
 * so they track any barrel elevation angle automatically:
 * - Red flannel 2.5 lb black powder cartridge bag
 * - 12-lb cast-iron solid/case/canister projectile on wooden sabot
 * - Double-ended oak rammer & sheepskin sponge staff
 */
export function createLoadingProps(materials, barrelPivot) {
  // ---------------------------------------------------------------------------
  // 1. Red Flannel Powder Bag (seated at x = -0.425 when loaded)
  // ---------------------------------------------------------------------------
  const powderBagGroup = new THREE.Group();
  powderBagGroup.name = 'powderBagGroup';
  barrelPivot.add(powderBagGroup);

  const bagBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.049, 0.052, 0.165, 18),
    materials.powderBag
  );
  bagBody.rotation.z = -Math.PI / 2;
  powderBagGroup.add(bagBody);
  attachBlueprintTwin(bagBody, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintAccent,
    parent: powderBagGroup,
    castShadow: false
  });

  const bagTie = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.006, 8, 14),
    materials.ropeMat
  );
  bagTie.rotation.y = Math.PI / 2;
  bagTie.position.x = 0.082;
  powderBagGroup.add(bagTie);

  // ---------------------------------------------------------------------------
  // 2. Loaded Projectile (12-lb sphere + wooden sabot + brass fuse / canister)
  // ---------------------------------------------------------------------------
  const loadedShotGroup = new THREE.Group();
  loadedShotGroup.name = 'loadedShotGroup';
  barrelPivot.add(loadedShotGroup);

  // Wooden sabot
  const sabot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0555, 0.0555, 0.036, 18),
    materials.rawOak
  );
  sabot.rotation.z = -Math.PI / 2;
  sabot.position.x = -0.042;
  loadedShotGroup.add(sabot);

  // Cast-iron 12-lb sphere (4.52" / r = 0.057 m)
  const sphereShot = new THREE.Mesh(
    new THREE.SphereGeometry(0.0555, 22, 18),
    materials.castIronShot
  );
  loadedShotGroup.add(sphereShot);
  attachBlueprintTwin(sphereShot, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintAccent,
    thresholdAngle: 20,
    parent: loadedShotGroup,
    castShadow: false
  });

  // Brass Bormann fuse plug (shown on Spherical Case Shot)
  const fusePlug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.012, 12),
    materials.brass
  );
  fusePlug.rotation.z = -Math.PI / 2;
  fusePlug.position.x = 0.052;
  loadedShotGroup.add(fusePlug);

  // Tin canister body (shown for Canister ammo)
  const canisterShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.14, 18),
    materials.wroughtIron
  );
  canisterShell.rotation.z = -Math.PI / 2;
  loadedShotGroup.add(canisterShell);

  // ---------------------------------------------------------------------------
  // 3. Combined Sponge & Rammer Staff (2.15 m oak staff)
  // ---------------------------------------------------------------------------
  const rammerGroup = new THREE.Group();
  rammerGroup.name = 'rammerGroup';
  barrelPivot.add(rammerGroup);

  const staff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 2.05, 12),
    materials.rawOak
  );
  staff.rotation.z = -Math.PI / 2;
  staff.position.x = 1.05;
  rammerGroup.add(staff);
  attachBlueprintTwin(staff, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: rammerGroup,
    castShadow: false
  });

  const rammerHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.050, 0.11, 16),
    materials.rawOak
  );
  rammerHead.rotation.z = -Math.PI / 2;
  rammerHead.position.x = 0.0; // tip enters bore first
  rammerGroup.add(rammerHead);
  attachBlueprintTwin(rammerHead, {
    solidMat: materials.blueprintSolid,
    edgeMat: materials.blueprintEdgePrimary,
    parent: rammerGroup,
    castShadow: false
  });

  const spongeHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, 0.14, 18),
    materials.spongeMat
  );
  spongeHead.rotation.z = -Math.PI / 2;
  spongeHead.position.x = 2.08;
  rammerGroup.add(spongeHead);

  function setAmmoAppearance(ammoType) {
    const isCanister = ammoType === 'canister';
    sphereShot.visible = !isCanister;
    sabot.visible = !isCanister;
    fusePlug.visible = ammoType === 'case';
    canisterShell.visible = isCanister;
  }

  /**
   * Updates visible props & bore positions based on current load state and phase progress [0..1].
   */
  function updateLoadVisuals(state, progress, ammoType) {
    setAmmoAppearance(ammoType);

    // Default tucked states
    powderBagGroup.visible = false;
    loadedShotGroup.visible = false;
    rammerGroup.visible = false;
    rammerGroup.rotation.x = 0;

    if (state === 'SPONGING') {
      rammerGroup.visible = true;
      // Rotate staff 180° around Y so sponge end enters bore? Simpler: flip X direction locally
      const stroke = Math.sin(progress * Math.PI); // 0 -> 1 -> 0
      // Move tip from muzzle (+1.12) down to chamber (-0.42) and back out
      const tipX = 1.18 - stroke * 1.58;
      rammerGroup.position.set(tipX, 0, 0);
      // Spin staff while sponging
      rammerGroup.rotation.x = progress * Math.PI * 6;
    } else if (state === 'RAMMING_CHARGE') {
      powderBagGroup.visible = true;
      rammerGroup.visible = true;
      // Push powder bag from muzzle (+1.02) to breech (-0.42) then pull rammer out
      const pushPhase = Math.min(1, progress / 0.55);
      const retractPhase = Math.max(0, (progress - 0.55) / 0.45);
      const bagX = THREE.MathUtils.lerp(1.02, -0.42, pushPhase);
      powderBagGroup.position.set(bagX, 0, 0);
      const ramX = pushPhase < 1 ? bagX + 0.14 : THREE.MathUtils.lerp(-0.28, 1.35, retractPhase);
      rammerGroup.position.set(ramX, 0, 0);
    } else if (state === 'RAMMING_SHOT') {
      powderBagGroup.visible = true;
      powderBagGroup.position.set(-0.42, 0, 0);
      loadedShotGroup.visible = true;
      rammerGroup.visible = true;
      const pushPhase = Math.min(1, progress / 0.55);
      const retractPhase = Math.max(0, (progress - 0.55) / 0.45);
      const shotX = THREE.MathUtils.lerp(1.02, -0.25, pushPhase);
      loadedShotGroup.position.set(shotX, 0, 0);
      const ramX = pushPhase < 1 ? shotX + 0.11 : THREE.MathUtils.lerp(-0.14, 1.35, retractPhase);
      rammerGroup.position.set(ramX, 0, 0);
    } else if (state === 'PRIMING' || state === 'READY') {
      powderBagGroup.visible = true;
      powderBagGroup.position.set(-0.42, 0, 0);
      loadedShotGroup.visible = true;
      loadedShotGroup.position.set(-0.25, 0, 0);
    } else if (state === 'FIRING') {
      // Shot travels down bore driven by interior ballistics
      loadedShotGroup.visible = true;
      // position set externally by main loop from sampleInteriorPressure().shotBoreX
    }
  }

  return {
    powderBagGroup,
    loadedShotGroup,
    rammerGroup,
    updateLoadVisuals
  };
}
