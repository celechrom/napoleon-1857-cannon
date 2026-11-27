import * as THREE from 'three/webgpu';

/**
 * Manages Layer-1 Orthographic Technical Cameras for:
 * - Plate A: Side Elevation / Bore Section (+Z looking toward Z=0)
 * - Plate B: Plan View (top-down), Front Muzzle View (+X), or Breech View (-X)
 */
export function createOrthoCameras() {
  const sideCam = new THREE.OrthographicCamera(-3, 3, 1.5, -1.5, 0.1, 40);
  sideCam.position.set(-1.35, 0.85, 14);
  sideCam.up.set(0, 1, 0);
  sideCam.lookAt(-1.35, 0.85, 0);
  sideCam.layers.set(1);

  const planCam = new THREE.OrthographicCamera(-3, 3, 1.5, -1.5, 0.1, 40);
  planCam.position.set(-1.35, 14, 0);
  planCam.up.set(0, 0, -1); // +X right, -Z up so X aligns horizontally with Side Elevation
  planCam.lookAt(-1.35, 0, 0);
  planCam.layers.set(1);

  const frontCam = new THREE.OrthographicCamera(-1.8, 1.8, 1.2, -1.2, 0.1, 40);
  frontCam.position.set(14, 0.82, 0);
  frontCam.up.set(0, 1, 0);
  frontCam.lookAt(0, 0.82, 0);
  frontCam.layers.set(1);

  const breechCam = new THREE.OrthographicCamera(-1.8, 1.8, 1.2, -1.2, 0.1, 40);
  breechCam.position.set(-14, 0.82, 0);
  breechCam.up.set(0, 1, 0);
  breechCam.lookAt(0, 0.82, 0);
  breechCam.layers.set(1);

  /**
   * Updates orthographic frustums to fit aspect ratios without stretching,
   * guaranteeing full coverage across full recoil stroke [-4.5 .. +1.4].
   */
  function updateFrustums(sideAspect, planAspect) {
    // Side Elevation: fit minimum width 6.1 m & minimum height 2.55 m
    const sAsp = Math.max(0.5, sideAspect);
    const sideHalfH = Math.max(1.28, 3.05 / sAsp);
    const sideHalfW = sideHalfH * sAsp;
    sideCam.left = -sideHalfW;
    sideCam.right = sideHalfW;
    sideCam.top = sideHalfH;
    sideCam.bottom = -sideHalfH;
    sideCam.updateProjectionMatrix();

    // Plan View: match X span (~6.1 m) and cover Z in [-1.15 .. +1.15]
    const pAsp = Math.max(0.5, planAspect);
    const planHalfH = Math.max(1.18, 3.05 / pAsp);
    const planHalfW = planHalfH * pAsp;
    planCam.left = -planHalfW;
    planCam.right = planHalfW;
    planCam.top = planHalfH;
    planCam.bottom = -planHalfH;
    planCam.updateProjectionMatrix();

    // Front & Breech Views: fit 2.4 m height & 60" wheel track
    const endHalfH = Math.max(1.1, 1.45 / pAsp);
    const endHalfW = endHalfH * pAsp;
    for (const c of [frontCam, breechCam]) {
      c.left = -endHalfW;
      c.right = endHalfW;
      c.top = endHalfH;
      c.bottom = -endHalfH;
      c.updateProjectionMatrix();
    }
  }

  /**
   * Projects a 3D world point to 2D canvas pixel coordinates (top-left origin).
   */
  function worldToPx(worldVec, cam, width, height) {
    const p = worldVec.clone().project(cam);
    return {
      x: (p.x * 0.5 + 0.5) * width,
      y: (1 - (p.y * 0.5 + 0.5)) * height
    };
  }

  return {
    sideCam,
    planCam,
    frontCam,
    breechCam,
    updateFrustums,
    worldToPx
  };
}
