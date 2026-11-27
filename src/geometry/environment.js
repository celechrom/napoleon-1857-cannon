import * as THREE from 'three/webgpu';
import { attachBlueprintTwin } from '../shaders/tslMaterials.js';

/**
 * Builds the proving ground terrain, range posts, procedural sky dome,
 * 3-point outdoor lighting rig (Layer 0), and Layer-1 cyanotype blueprint datum axes & grids.
 */
export function createEnvironment(scene, materials) {
  // ---------------------------------------------------------------------------
  // 1. Layer-0 Proving Ground & Procedural Sky Dome
  // ---------------------------------------------------------------------------
  const groundGeo = new THREE.PlaneGeometry(180, 180, 72, 72);
  groundGeo.rotateX(-Math.PI / 2);

  // Keep central battery & recoil pad [-6..+8, -4..+4] completely flat at Y = 0
  // and gently roll outer hills in the distance
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist > 8.5) {
      const t = Math.min(1, (dist - 8.5) / 28);
      const hill = (Math.sin(x * 0.09) * Math.cos(z * 0.11) * 0.65 + Math.sin(x * 0.22 + z * 0.15) * 0.25) * t;
      pos.setY(i, hill);
    }
  }
  groundGeo.computeVertexNormals();

  const ground = new THREE.Mesh(groundGeo, materials.provingGround);
  ground.layers.set(0);
  ground.receiveShadow = true;
  scene.add(ground);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), materials.skyDome);
  sky.layers.set(0);
  scene.add(sky);

  // Range distance wooden marker posts downrange (+X)
  const postGeo = new THREE.BoxGeometry(0.09, 0.95, 0.09);
  for (const [rx, rz] of [
    [18, -3.2],
    [40, -3.4],
    [75, -3.6]
  ]) {
    const post = new THREE.Mesh(postGeo, materials.rawOak);
    post.position.set(rx, 0.47, rz);
    scene.add(post);
    attachBlueprintTwin(post, {
      solidMat: materials.blueprintSolid,
      edgeMat: materials.blueprintEdgeSecondary,
      parent: scene,
      skipSolid: true
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Layer-0 Lighting Rig (Sun + Sky Hemisphere + Warm Ground Bounce + Rim)
  // ---------------------------------------------------------------------------
  const sunLight = new THREE.DirectionalLight(0xfff4df, 3.0);
  sunLight.position.set(8.5, 11.5, 9.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 36;
  sunLight.shadow.camera.left = -5.5;
  sunLight.shadow.camera.right = 5.5;
  sunLight.shadow.camera.top = 4.5;
  sunLight.shadow.camera.bottom = -4.5;
  sunLight.shadow.bias = -0.0005;
  sunLight.layers.set(0);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x61533f, 1.05);
  hemiLight.layers.set(0);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0xbcd6ff, 0.85);
  rimLight.position.set(-7, 4.5, -8);
  rimLight.layers.set(0);
  scene.add(rimLight);

  // ---------------------------------------------------------------------------
  // 3. Layer-1 Orthographic Cyanotype Blueprint Datum Axes & Drafting Grids
  // ---------------------------------------------------------------------------
  const blueprintGroup = new THREE.Group();
  blueprintGroup.name = 'blueprintDatumGroup';
  scene.add(blueprintGroup);

  // Side-elevation faint cyanotype grid on Z = -2.2 (behind cannon in +Z Side view)
  const sideGridPts = [];
  for (let x = -5.0; x <= 3.0; x += 0.5) {
    sideGridPts.push(x, -0.4, -2.2, x, 2.4, -2.2);
  }
  for (let y = 0; y <= 2.4; y += 0.5) {
    sideGridPts.push(-5.0, y, -2.2, 3.0, y, -2.2);
  }
  const sideGridGeo = new THREE.BufferGeometry();
  sideGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(sideGridPts, 3));
  const sideGrid = new THREE.LineSegments(sideGridGeo, materials.blueprintEdgeSecondary);
  sideGrid.layers.set(1);
  blueprintGroup.add(sideGrid);

  // Ground datum line (Y = 0) & Battery Zero vertical datum (X = 0)
  const datumPts = [
    -5.0, 0, 0, 3.2, 0, 0,      // ground line
    0, -0.25, 0, 0, 2.1, 0,     // battery zero X = 0
    -5.0, 0, -1.6, 3.2, 0, -1.6 // plan grid helper
  ];
  const datumGeo = new THREE.BufferGeometry();
  datumGeo.setAttribute('position', new THREE.Float32BufferAttribute(datumPts, 3));
  const datumLines = new THREE.LineSegments(datumGeo, materials.blueprintEdgeSecondary);
  datumLines.layers.set(1);
  blueprintGroup.add(datumLines);

  // Plan-view horizontal grid at Y = -0.05 (visible from top-down orthoPlanCam)
  const planGridPts = [];
  for (let x = -5.0; x <= 3.0; x += 0.5) {
    planGridPts.push(x, -0.05, -1.5, x, -0.05, 1.5);
  }
  for (let z = -1.5; z <= 1.5; z += 0.5) {
    planGridPts.push(-5.0, -0.05, z, 3.0, -0.05, z);
  }
  const planGridGeo = new THREE.BufferGeometry();
  planGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(planGridPts, 3));
  const planGrid = new THREE.LineSegments(planGridGeo, materials.blueprintEdgeSecondary);
  planGrid.layers.set(1);
  blueprintGroup.add(planGrid);

  return {
    ground,
    sky,
    sunLight,
    blueprintGroup
  };
}
