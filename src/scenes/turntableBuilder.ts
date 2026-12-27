import * as THREE from 'three';
import type { PlaybackStatus, TurntableColor } from '../types/music';
import { createDefaultVinylLabelTexture, createVinylSurfaceTexture } from './threeUtils';

export const TURNTABLE_COLOR_MAP: Record<
  TurntableColor,
  { hex: string; trim: string; label: string }
> = {
  'baby-blue': { hex: '#A2D9F7', trim: '#111111', label: 'Azul-bebê' },
  'pop-pink': { hex: '#FF408F', trim: '#111111', label: 'Rosa Pop' },
  'electric-yellow': { hex: '#FFE34D', trim: '#111111', label: 'Amarelo Elétrico' },
  white: { hex: '#FFFFFF', trim: '#111111', label: 'Branco' },
  'vinyl-black': { hex: '#18181C', trim: '#A2D9F7', label: 'Preto Vinil' },
};

export interface Turntable3DRig {
  root: THREE.Group;
  plinthMaterial: THREE.MeshPhysicalMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  platterGroup: THREE.Group;
  vinylGroup: THREE.Group;
  labelMesh: THREE.Mesh;
  tonearmPivot: THREE.Group;
  playLedMaterial: THREE.MeshStandardMaterial;
  strobeLedMaterial: THREE.MeshStandardMaterial;
  interactiveMeshes: THREE.Object3D[];
  currentSpinSpeed: number;
  currentArmAngle: number;
  currentArmDrop: number;
  currentCoverAngle: number;
  setColor: (color: TurntableColor) => void;
  setCoverTexture: (coverUrl: string | null, title: string, artist: string) => void;
  update: (
    delta: number,
    status: PlaybackStatus,
    progressRatio: number,
    bassEnergy: number,
    options?: { pitchRate?: number; dustCoverOpen?: boolean }
  ) => void;
  dispose: () => void;
}

/**
 * Builds a composite 12-part procedural 3D Turntable (bottom-center pivot at Y = 0).
 * Supports 5 Pop Art colors, real-time vinyl spin & tonearm kinematics, and interactive deck buttons.
 */
export function buildTurntable3D(
  initialColor: TurntableColor,
  maxAnisotropy: number,
  clickableLayer = 1
): Turntable3DRig {
  const root = new THREE.Group();
  const interactiveMeshes: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const colorSpec = TURNTABLE_COLOR_MAP[initialColor];

  // Materials with clear roughness/metalness contrast
  const plinthMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorSpec.hex),
    roughness: 0.24,
    metalness: 0.08,
    clearcoat: 0.75,
    clearcoatRoughness: 0.16,
  });

  const trimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorSpec.trim),
    roughness: 0.45,
    metalness: 0.25,
  });

  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaf0,
    roughness: 0.22,
    metalness: 0.88,
  });

  const darkRubberMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.85,
    metalness: 0.05,
  });

  const pinkAccentMat = new THREE.MeshStandardMaterial({
    color: 0xff408f,
    roughness: 0.3,
    metalness: 0.12,
  });

  const yellowAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffe34d,
    roughness: 0.28,
    metalness: 0.15,
  });

  const playLedMaterial = new THREE.MeshStandardMaterial({
    color: 0x111111,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
    roughness: 0.2,
  });

  const strobeLedMaterial = new THREE.MeshStandardMaterial({
    color: 0xff408f,
    emissive: new THREE.Color(0xff408f),
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  disposables.push(
    plinthMaterial,
    trimMaterial,
    brushedMetalMat,
    darkRubberMat,
    pinkAccentMat,
    yellowAccentMat,
    playLedMaterial,
    strobeLedMaterial
  );

  // 1. Four Rubber Isolation Feet (flush on Y = 0)
  const footGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.07, 20);
  disposables.push(footGeo);
  const footPositions: Array<[number, number]> = [
    [-0.95, -0.72],
    [0.95, -0.72],
    [-0.95, 0.72],
    [0.95, 0.72],
  ];
  for (const [fx, fz] of footPositions) {
    const foot = new THREE.Mesh(footGeo, darkRubberMat);
    foot.position.set(fx, 0.035, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    root.add(foot);
  }

  // 2. Main Beveled Plinth Body (ExtrudeGeometry with smooth bevel)
  const plinthShape = new THREE.Shape();
  const pw = 1.18;
  const pd = 0.9;
  const r = 0.08;
  plinthShape.moveTo(-pw + r, -pd);
  plinthShape.lineTo(pw - r, -pd);
  plinthShape.quadraticCurveTo(pw, -pd, pw, -pd + r);
  plinthShape.lineTo(pw, pd - r);
  plinthShape.quadraticCurveTo(pw, pd, pw - r, pd);
  plinthShape.lineTo(-pw + r, pd);
  plinthShape.quadraticCurveTo(-pw, pd, -pw, pd - r);
  plinthShape.lineTo(-pw, -pd + r);
  plinthShape.quadraticCurveTo(-pw, -pd, -pw + r, -pd);

  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
    depth: 0.19,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  plinthGeo.rotateX(-Math.PI / 2);
  disposables.push(plinthGeo);

  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMaterial);
  plinthMesh.position.y = 0.075;
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  root.add(plinthMesh);

  // 3. Bold Pop Art Outline Trim Strip around plinth base
  const trimGeo = new THREE.BoxGeometry(2.41, 0.045, 1.85);
  disposables.push(trimGeo);
  const trimMesh = new THREE.Mesh(trimGeo, trimMaterial);
  trimMesh.position.y = 0.095;
  trimMesh.castShadow = true;
  root.add(trimMesh);

  // 4. Aluminum Platter + Strobe Rim
  const platterGroup = new THREE.Group();
  platterGroup.position.set(-0.24, 0.305, 0.02);
  root.add(platterGroup);

  const platterGeo = new THREE.CylinderGeometry(0.74, 0.77, 0.065, 64);
  disposables.push(platterGeo);
  const platterMesh = new THREE.Mesh(platterGeo, brushedMetalMat);
  platterMesh.castShadow = true;
  platterMesh.receiveShadow = true;
  platterGroup.add(platterMesh);

  const matRingGeo = new THREE.CylinderGeometry(0.71, 0.71, 0.015, 64);
  disposables.push(matRingGeo);
  const matRing = new THREE.Mesh(matRingGeo, darkRubberMat);
  matRing.position.y = 0.038;
  platterGroup.add(matRing);

  // 5. Spinning Vinyl Record Group (disc + cover label + spindle)
  const vinylGroup = new THREE.Group();
  vinylGroup.position.y = 0.052;
  platterGroup.add(vinylGroup);

  const vinylTex = createVinylSurfaceTexture(maxAnisotropy);
  const vinylMat = new THREE.MeshPhysicalMaterial({
    map: vinylTex,
    color: 0x151518,
    roughness: 0.16,
    metalness: 0.12,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });
  const vinylGeo = new THREE.CylinderGeometry(0.705, 0.705, 0.014, 64);
  disposables.push(vinylTex, vinylMat, vinylGeo);

  const vinylMesh = new THREE.Mesh(vinylGeo, vinylMat);
  vinylMesh.castShadow = true;
  vinylMesh.receiveShadow = true;
  vinylGroup.add(vinylMesh);

  // Center Album Label
  let currentLabelTex: THREE.Texture = createDefaultVinylLabelTexture(
    'STALO RECORDS',
    'MUSIC IS ART!',
    maxAnisotropy
  );
  const labelMat = new THREE.MeshStandardMaterial({
    map: currentLabelTex,
    roughness: 0.42,
    metalness: 0.02,
  });
  const labelGeo = new THREE.CylinderGeometry(0.245, 0.245, 0.017, 48);
  disposables.push(labelMat, labelGeo);

  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.y = 0.002;
  vinylGroup.add(labelMesh);

  // Chrome Center Spindle
  const spindleGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.085, 16);
  disposables.push(spindleGeo);
  const spindleMesh = new THREE.Mesh(spindleGeo, brushedMetalMat);
  spindleMesh.position.y = 0.036;
  vinylGroup.add(spindleMesh);

  // 6. Tonearm Gimbal Base + Articulated S-Curve Tonearm + Headshell
  const gimbalBaseGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.08, 32);
  disposables.push(gimbalBaseGeo);
  const gimbalBase = new THREE.Mesh(gimbalBaseGeo, darkRubberMat);
  gimbalBase.position.set(0.76, 0.31, -0.46);
  gimbalBase.castShadow = true;
  root.add(gimbalBase);

  const gimbalRingGeo = new THREE.TorusGeometry(0.12, 0.022, 14, 32);
  disposables.push(gimbalRingGeo);
  const gimbalRing = new THREE.Mesh(gimbalRingGeo, brushedMetalMat);
  gimbalRing.position.set(0.76, 0.39, -0.46);
  root.add(gimbalRing);

  const tonearmPivot = new THREE.Group();
  tonearmPivot.position.set(0.76, 0.41, -0.46);
  root.add(tonearmPivot);

  // S-Curved metallic tonearm tube
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.22),
    new THREE.Vector3(0, 0, 0.18),
    new THREE.Vector3(-0.04, 0, 0.56),
    new THREE.Vector3(-0.18, -0.01, 0.88),
    new THREE.Vector3(-0.27, -0.025, 1.02),
  ]);
  const armTubeGeo = new THREE.TubeGeometry(armCurve, 32, 0.016, 12, false);
  disposables.push(armTubeGeo);
  const armTube = new THREE.Mesh(armTubeGeo, brushedMetalMat);
  armTube.castShadow = true;
  tonearmPivot.add(armTube);

  // Counterweight cylinder
  const counterweightGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.12, 20);
  counterweightGeo.rotateX(Math.PI / 2);
  disposables.push(counterweightGeo);
  const counterweight = new THREE.Mesh(counterweightGeo, darkRubberMat);
  counterweight.position.set(0, 0, -0.18);
  tonearmPivot.add(counterweight);

  // Headshell + Stylus Cartridge
  const headshellGeo = new THREE.BoxGeometry(0.075, 0.042, 0.16);
  disposables.push(headshellGeo);
  const headshell = new THREE.Mesh(headshellGeo, pinkAccentMat);
  headshell.position.set(-0.295, -0.032, 1.08);
  headshell.rotation.y = -0.34;
  headshell.castShadow = true;
  tonearmPivot.add(headshell);

  const stylusGeo = new THREE.ConeGeometry(0.015, 0.048, 8);
  stylusGeo.rotateX(Math.PI);
  disposables.push(stylusGeo);
  const stylus = new THREE.Mesh(stylusGeo, yellowAccentMat);
  stylus.position.set(-0.31, -0.068, 1.11);
  tonearmPivot.add(stylus);

  // 7. Physical Interactive Controls on Plinth Front & Right
  // Start / Stop Big Square Pop Art Button
  const playBtnGeo = new THREE.BoxGeometry(0.24, 0.055, 0.18);
  disposables.push(playBtnGeo);
  const playBtn = new THREE.Mesh(playBtnGeo, pinkAccentMat);
  playBtn.position.set(-0.92, 0.305, 0.68);
  playBtn.castShadow = true;
  playBtn.layers.enable(clickableLayer);
  playBtn.userData = { action: 'toggle-play', label: 'Play / Pause na Vitrola' };
  root.add(playBtn);
  interactiveMeshes.push(playBtn);

  // LED Strip next to Start/Stop
  const playLedGeo = new THREE.BoxGeometry(0.16, 0.02, 0.035);
  disposables.push(playLedGeo);
  const playLed = new THREE.Mesh(playLedGeo, playLedMaterial);
  playLed.position.set(-0.92, 0.338, 0.56);
  root.add(playLed);

  // Previous Track Button
  const smallBtnGeo = new THREE.CylinderGeometry(0.058, 0.062, 0.05, 24);
  disposables.push(smallBtnGeo);

  const prevBtn = new THREE.Mesh(smallBtnGeo, yellowAccentMat);
  prevBtn.position.set(-0.58, 0.302, 0.72);
  prevBtn.castShadow = true;
  prevBtn.layers.enable(clickableLayer);
  prevBtn.userData = { action: 'prev-track', label: 'Faixa Anterior' };
  root.add(prevBtn);
  interactiveMeshes.push(prevBtn);

  // Next Track Button
  const nextBtn = new THREE.Mesh(smallBtnGeo, yellowAccentMat);
  nextBtn.position.set(-0.4, 0.302, 0.72);
  nextBtn.castShadow = true;
  nextBtn.layers.enable(clickableLayer);
  nextBtn.userData = { action: 'next-track', label: 'Próxima Faixa' };
  root.add(nextBtn);
  interactiveMeshes.push(nextBtn);

  // Pitch Fader Track & Knob
  const faderSlotGeo = new THREE.BoxGeometry(0.06, 0.02, 0.66);
  disposables.push(faderSlotGeo);
  const faderSlot = new THREE.Mesh(faderSlotGeo, darkRubberMat);
  faderSlot.position.set(0.96, 0.292, 0.34);
  root.add(faderSlot);

  const faderKnobGeo = new THREE.BoxGeometry(0.11, 0.065, 0.14);
  disposables.push(faderKnobGeo);
  const faderKnob = new THREE.Mesh(faderKnobGeo, brushedMetalMat);
  faderKnob.position.set(0.96, 0.328, 0.34);
  faderKnob.castShadow = true;
  root.add(faderKnob);

  // Strobe Lamp Tower
  const strobeTowerGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.1, 16);
  disposables.push(strobeTowerGeo);
  const strobeTower = new THREE.Mesh(strobeTowerGeo, darkRubberMat);
  strobeTower.position.set(-0.98, 0.33, 0.36);
  root.add(strobeTower);

  const strobeDotGeo = new THREE.SphereGeometry(0.022, 12, 12);
  disposables.push(strobeDotGeo);
  const strobeDot = new THREE.Mesh(strobeDotGeo, strobeLedMaterial);
  strobeDot.position.set(-0.95, 0.355, 0.35);
  root.add(strobeDot);

  // 8. Hinged Clear Acrylic Dust Cover (pivots along rear edge)
  const dustCoverPivot = new THREE.Group();
  dustCoverPivot.position.set(0, 0.29, -0.9);
  root.add(dustCoverPivot);

  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.02,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    clearcoat: 1.0,
  });
  const coverTopGeo = new THREE.BoxGeometry(2.34, 0.025, 1.78);
  const coverFrontGeo = new THREE.BoxGeometry(2.34, 0.26, 0.025);
  const coverSideGeo = new THREE.BoxGeometry(0.025, 0.26, 1.78);
  const hingeGeo = new THREE.BoxGeometry(0.16, 0.08, 0.06);
  disposables.push(acrylicMat, coverTopGeo, coverFrontGeo, coverSideGeo, hingeGeo);

  const coverTop = new THREE.Mesh(coverTopGeo, acrylicMat);
  coverTop.position.set(0, 0.27, 0.89);
  coverTop.renderOrder = 2;
  dustCoverPivot.add(coverTop);

  const coverFront = new THREE.Mesh(coverFrontGeo, acrylicMat);
  coverFront.position.set(0, 0.14, 1.77);
  coverFront.renderOrder = 2;
  dustCoverPivot.add(coverFront);

  const coverLeft = new THREE.Mesh(coverSideGeo, acrylicMat);
  coverLeft.position.set(-1.16, 0.14, 0.89);
  coverLeft.renderOrder = 2;
  dustCoverPivot.add(coverLeft);

  const coverRight = new THREE.Mesh(coverSideGeo, acrylicMat);
  coverRight.position.set(1.16, 0.14, 0.89);
  coverRight.renderOrder = 2;
  dustCoverPivot.add(coverRight);

  [-0.78, 0.78].forEach((hx) => {
    const hinge = new THREE.Mesh(hingeGeo, brushedMetalMat);
    hinge.position.set(hx, 0.03, 0);
    dustCoverPivot.add(hinge);
  });

  dustCoverPivot.rotation.x = -0.88; // Open by default so vinyl & tonearm shine unobstructed

  // Texture loader for live album cover on vinyl center label
  const textureLoader = new THREE.TextureLoader();

  const rig: Turntable3DRig = {
    root,
    plinthMaterial,
    trimMaterial,
    platterGroup,
    vinylGroup,
    labelMesh,
    tonearmPivot,
    playLedMaterial,
    strobeLedMaterial,
    interactiveMeshes,
    currentSpinSpeed: 0,
    currentArmAngle: 0.06,
    currentArmDrop: 0.1,
    currentCoverAngle: -0.88,

    setColor(color: TurntableColor) {
      const spec = TURNTABLE_COLOR_MAP[color];
      plinthMaterial.color.set(spec.hex);
      trimMaterial.color.set(spec.trim);
    },

    setCoverTexture(coverUrl: string | null, title: string, artist: string) {
      if (!coverUrl) {
        const fallback = createDefaultVinylLabelTexture(title || 'STALO RECORDS', artist || 'MUSIC IS ART!', maxAnisotropy);
        labelMat.map = fallback;
        labelMat.needsUpdate = true;
        if (currentLabelTex !== fallback) currentLabelTex.dispose();
        currentLabelTex = fallback;
        return;
      }

      textureLoader.load(
        coverUrl,
        (loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.anisotropy = maxAnisotropy;
          const old = currentLabelTex;
          currentLabelTex = loaded;
          labelMat.map = loaded;
          labelMat.needsUpdate = true;
          if (old && old !== loaded) old.dispose();
        },
        undefined,
        () => {
          const fallback = createDefaultVinylLabelTexture(title, artist, maxAnisotropy);
          labelMat.map = fallback;
          labelMat.needsUpdate = true;
          currentLabelTex = fallback;
        }
      );
    },

    update(
      delta: number,
      status: PlaybackStatus,
      progressRatio: number,
      bassEnergy: number,
      options?: { pitchRate?: number; dustCoverOpen?: boolean }
    ) {
      const pitchRate = options?.pitchRate ?? 1;
      const dustCoverOpen = options?.dustCoverOpen ?? true;
      const isPlaying = status === 'playing';
      const isActiveOnPlatter = status === 'playing' || status === 'paused' || status === 'loading';

      // Spin strictly matches real playback state & pitch speed (33 1/3 RPM = 3.49 rad/s)
      const targetSpeed = isPlaying ? 3.49 * pitchRate : status === 'loading' ? 0.9 : 0;
      rig.currentSpinSpeed = THREE.MathUtils.damp(rig.currentSpinSpeed, targetSpeed, 5.5, delta);
      platterGroup.rotation.y -= rig.currentSpinSpeed * delta;

      // Pitch fader knob glides smoothly along the physical rail
      const pitchOffset = ((pitchRate - 1) / 0.08) * 0.24;
      faderKnob.position.z = THREE.MathUtils.damp(faderKnob.position.z, 0.34 + pitchOffset, 10, delta);

      // Hinged acrylic dust cover opens/closes smoothly
      const targetCoverAngle = dustCoverOpen ? -0.88 : 0;
      rig.currentCoverAngle = THREE.MathUtils.damp(rig.currentCoverAngle, targetCoverAngle, 6, delta);
      dustCoverPivot.rotation.x = rig.currentCoverAngle;

      // Tonearm swings cleanly from arm-rest (0.06 rad) across vinyl groove (-0.34 to -0.62 rad)
      const clampedProg = Math.max(0, Math.min(1, progressRatio));
      const targetArmAngle = isActiveOnPlatter ? -0.34 - clampedProg * 0.28 : 0.06;
      const targetArmDrop = isPlaying ? 0 : 0.09;

      rig.currentArmAngle = THREE.MathUtils.damp(rig.currentArmAngle, targetArmAngle, 4.8, delta);
      rig.currentArmDrop = THREE.MathUtils.damp(rig.currentArmDrop, targetArmDrop, 6.5, delta);

      tonearmPivot.rotation.y = rig.currentArmAngle;
      tonearmPivot.rotation.x = -rig.currentArmDrop;

      // LEDs respond to real state & real bass energy
      if (isPlaying) {
        playLedMaterial.emissive.set('#FFE34D');
        playLedMaterial.emissiveIntensity = 1.2 + bassEnergy * 1.4;
        strobeLedMaterial.emissiveIntensity = 0.9 + bassEnergy * 1.1;
      } else if (status === 'error') {
        playLedMaterial.emissive.set('#FF408F');
        playLedMaterial.emissiveIntensity = 1.5;
        strobeLedMaterial.emissiveIntensity = 0.2;
      } else {
        playLedMaterial.emissive.set('#111111');
        playLedMaterial.emissiveIntensity = 0;
        strobeLedMaterial.emissiveIntensity = 0.25;
      }
    },

    dispose() {
      currentLabelTex.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };

  return rig;
}
