import * as THREE from 'three';

export interface OldManJumpscareRig {
  group: THREE.Group;
  setActive: (active: boolean) => void;
  update: (activeElapsed: number) => void;
  dispose: () => void;
}

export function createOldManJumpscareRig(
  camera: THREE.PerspectiveCamera,
): OldManJumpscareRig {
  const group = new THREE.Group();
  group.position.set(0, -0.08, -0.48);
  group.visible = false;

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xa4acb8,
    roughness: 0.78,
    metalness: 0.04,
    emissive: 0x182230,
    emissiveIntensity: 0.35,
  });
  const hollowMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    roughness: 0.92,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d12,
    roughness: 0.95,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0xcbd3de,
    roughness: 0.88,
  });
  const vultureScleraMat = new THREE.MeshStandardMaterial({
    color: 0xdce8f5,
    roughness: 0.25,
    emissive: 0x6ea0cf,
    emissiveIntensity: 0.55,
  });
  const vultureIrisMat = new THREE.MeshBasicMaterial({
    color: 0x9ec5e8,
  });
  const pupilMat = new THREE.MeshBasicMaterial({
    color: 0x05080d,
  });

  // 1. Hunched coat torso & shoulders
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 0.44, 14),
    coatMat,
  );
  torso.position.set(0, -0.32, 0.02);
  torso.scale.set(1.25, 1, 0.72);
  group.add(torso);

  // 2. Upturned coat collar framing neck
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.11, 14, 1, true, Math.PI * 0.2, Math.PI * 1.6),
    coatMat,
  );
  collar.rotation.y = Math.PI;
  collar.position.set(0, -0.11, 0.01);
  group.add(collar);

  // 3. Gaunt elongated head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 18), skinMat);
  head.scale.set(0.84, 1.22, 0.94);
  head.position.set(0, 0.05, 0);
  group.add(head);

  // 4. Heavy brow ridge casting shadow over eye sockets
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.028, 0.052), skinMat);
  brow.position.set(0, 0.088, 0.085);
  brow.rotation.x = 0.22;
  group.add(brow);

  // 5. Gaunt cheekbone hollows
  [-0.058, 0.058].forEach((cx) => {
    const hollow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), hollowMat);
    hollow.scale.set(0.7, 1.15, 0.4);
    hollow.position.set(cx, 0.006, 0.08);
    group.add(hollow);
  });

  // 6. Crooked nose & grim parted mouth
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.068, 6), skinMat);
  nose.rotation.x = Math.PI * 0.36;
  nose.position.set(0, 0.034, 0.118);
  group.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.018, 0.024), hollowMat);
  mouth.position.set(0, -0.025, 0.095);
  group.add(mouth);

  // 7. Shadowed left eye socket (facing viewer's left: -X)
  const leftSocket = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), hollowMat);
  leftSocket.scale.set(1.1, 0.75, 0.6);
  leftSocket.position.set(-0.042, 0.066, 0.088);
  group.add(leftSocket);

  // 8. Piercing pale milky-blue Vulture Eye (facing viewer's right: +X)
  const rightSocket = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), hollowMat);
  rightSocket.scale.set(1.15, 0.88, 0.5);
  rightSocket.position.set(0.042, 0.066, 0.086);
  group.add(rightSocket);

  const vultureEye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 12), vultureScleraMat);
  vultureEye.position.set(0.042, 0.066, 0.098);
  group.add(vultureEye);

  const vultureIris = new THREE.Mesh(new THREE.CircleGeometry(0.011, 14), vultureIrisMat);
  vultureIris.position.set(0.042, 0.066, 0.117);
  group.add(vultureIris);

  const vulturePupil = new THREE.Mesh(new THREE.CircleGeometry(0.0038, 12), pupilMat);
  vulturePupil.position.set(0.042, 0.066, 0.118);
  group.add(vulturePupil);

  // 9. Wispy silver-white hair tufts at temples & crown
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 4; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.09, 6), hairMat);
      tuft.position.set(side * (0.085 + i * 0.006), 0.105 - i * 0.02, -0.01 + i * 0.012);
      tuft.rotation.z = side * (0.65 + i * 0.18);
      group.add(tuft);
    }
  });

  // 10. Harsh cold flash light solely for the 0.5s face-teleport jumpscare (no shadows)
  const flashLight = new THREE.PointLight(0xb8d4f5, 0, 1.8, 1.4);
  flashLight.position.set(0.05, 0.14, 0.28);
  flashLight.castShadow = false;
  group.add(flashLight);

  camera.add(group);

  const setActive = (active: boolean) => {
    group.visible = active;
    flashLight.intensity = active ? 4.4 : 0;
    if (active) {
      group.position.set(0, -0.07, -0.5);
      group.rotation.set(0.04, 0, 0);
    }
  };

  const update = (activeElapsed: number) => {
    if (!group.visible) return;
    const lunge = Math.min(1, activeElapsed / 0.16);
    const tremorX = Math.sin(activeElapsed * 68) * 0.009;
    const tremorY = Math.cos(activeElapsed * 54) * 0.008;
    group.position.set(tremorX, -0.075 + tremorY, THREE.MathUtils.lerp(-0.56, -0.43, lunge));
    group.rotation.z = Math.sin(activeElapsed * 44) * 0.055;
    flashLight.intensity = 3.8 + Math.sin(activeElapsed * 58) * 0.8;
  };

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
    skinMat.dispose();
    hollowMat.dispose();
    coatMat.dispose();
    hairMat.dispose();
    vultureScleraMat.dispose();
    vultureIrisMat.dispose();
    pupilMat.dispose();
  };

  return { group, setActive, update, dispose };
}
