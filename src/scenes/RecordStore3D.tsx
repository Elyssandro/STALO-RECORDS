import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Disc3,
  Eye,
  Grid2x2,
  Map as MapIcon,
  Play,
  Sliders,
  Sparkles,
  Tv,
  Volume2,
} from 'lucide-react';
import { staloAudioEngine } from '../audio/audioEngine';
import { findAlbumById, findTrackById, useStaloStore } from '../store/useStaloStore';
import type { Album, GraphicsQuality, StoreSectorId } from '../types/music';
import {
  attachStudioEnvironment,
  createPopArtFloorTexture,
  createPopArtPosterTexture,
  createPopArtSignTexture,
  detectWebGLSupport,
  scheduleAfterSoftwareDraw,
} from './threeUtils';
import { buildTurntable3D } from './turntableBuilder';

interface SectorWaypoint {
  id: StoreSectorId;
  label: string;
  shortLabel: string;
  pos: [number, number, number];
  yaw: number;
  pitch: number;
  mapX: number; // % on minimap
  mapY: number;
}

const SECTORS: SectorWaypoint[] = [
  {
    id: 'entrance',
    label: 'Entrada STALO',
    shortLabel: 'Entrada',
    pos: [0, 1.72, 7.2],
    yaw: 0,
    pitch: -0.05,
    mapX: 50,
    mapY: 86,
  },
  {
    id: 'monthly',
    label: 'Novidades & Atualizações Mensais',
    shortLabel: 'Mensais',
    pos: [0, 1.72, 3.8],
    yaw: 0,
    pitch: -0.16,
    mapX: 50,
    mapY: 64,
  },
  {
    id: 'genres',
    label: 'Acervo Principal & Groove',
    shortLabel: 'Acervo',
    pos: [-4.1, 1.72, 1.8],
    yaw: 0.42,
    pitch: -0.1,
    mapX: 24,
    mapY: 54,
  },
  {
    id: 'sertanejo',
    label: 'Estante Sertanejo Universitário',
    shortLabel: 'Sertanejo',
    pos: [-4.1, 1.72, -1.9],
    yaw: 0.72,
    pitch: -0.1,
    mapX: 24,
    mapY: 36,
  },
  {
    id: 'rare',
    label: 'Discos Raros',
    shortLabel: 'Raros',
    pos: [4.2, 1.72, 1.2],
    yaw: -0.45,
    pitch: -0.12,
    mapX: 76,
    mapY: 50,
  },
  {
    id: 'flashback',
    label: 'Estante Exclusiva Flashback',
    shortLabel: 'Flashback',
    pos: [3.9, 1.72, -2.5],
    yaw: -0.42,
    pitch: -0.1,
    mapX: 74,
    mapY: 28,
  },
  {
    id: 'counter',
    label: 'Balcão & Vitrola',
    shortLabel: 'Vitrola',
    pos: [0.3, 1.72, -2.1],
    yaw: 0.05,
    pitch: -0.22,
    mapX: 50,
    mapY: 25,
  },
  {
    id: 'listening',
    label: 'Sala de Audição',
    shortLabel: 'Audição',
    pos: [-4.5, 1.72, -4.1],
    yaw: 0.55,
    pitch: -0.12,
    mapX: 22,
    mapY: 18,
  },
];

interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const STORE_COLLIDERS: AABBCollider[] = [
  // Front monthly updates & releases podium
  { minX: -1.75, maxX: 1.75, minZ: 1.35, maxZ: 2.65 },
  // Left shelf aisle 1 (Acervo Principal & Groove)
  { minX: -7.5, maxX: -5.3, minZ: -0.1, maxZ: 3.1 },
  // Left shelf aisle 2 (Sertanejo Universitário)
  { minX: -7.5, maxX: -5.3, minZ: -3.5, maxZ: -0.5 },
  // Right shelf aisle 1 (Discos Raros)
  { minX: 5.3, maxX: 7.5, minZ: -0.2, maxZ: 3.1 },
  // Right shelf aisle 2 (Flashback)
  { minX: 5.3, maxX: 7.5, minZ: -4.9, maxZ: -1.9 },
  // Back counter & turntable desk
  { minX: -2.6, maxX: 2.6, minZ: -5.6, maxZ: -3.5 },
  // Listening lounge sofa
  { minX: -7.8, maxX: -4.9, minZ: -6.8, maxZ: -4.8 },
];

const STORE_BOUNDS = { minX: -8.6, maxX: 8.6, minZ: -6.8, maxZ: 8.2 };

function resolveCollisions(x: number, z: number, radius = 0.55): [number, number] {
  let nx = Math.max(STORE_BOUNDS.minX, Math.min(STORE_BOUNDS.maxX, x));
  let nz = Math.max(STORE_BOUNDS.minZ, Math.min(STORE_BOUNDS.maxZ, z));

  for (const box of STORE_COLLIDERS) {
    const closestX = Math.max(box.minX, Math.min(nx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(nz, box.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) || 0.0001;
      const push = radius - dist;
      nx += (dx / dist) * push;
      nz += (dz / dist) * push;
    }
  }
  return [nx, nz];
}

export const RecordStore3D: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const albums = useStaloStore((s) => s.albums);
  const activeSector = useStaloStore((s) => s.activeSector);
  const cameraPreset = useStaloStore((s) => s.cameraPreset);
  const preferences = useStaloStore((s) => s.preferences);
  const currentTrackId = useStaloStore((s) => s.currentTrackId);
  const playbackStatus = useStaloStore((s) => s.playbackStatus);

  const setActiveSector = useStaloStore((s) => s.setActiveSector);
  const setActiveView = useStaloStore((s) => s.setActiveView);
  const setCameraPreset = useStaloStore((s) => s.setCameraPreset);
  const setGraphicsQuality = useStaloStore((s) => s.setGraphicsQuality);
  const openInspector = useStaloStore((s) => s.openInspector);
  const playAlbum = useStaloStore((s) => s.playAlbum);
  const setWebglUnavailable = useStaloStore((s) => s.setWebglUnavailable);

  const [hoveredPrompt, setHoveredPrompt] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [playerMapPos, setPlayerMapPos] = useState({ x: 50, y: 86, yaw: 0 });
  const [contextLost, setContextLost] = useState(false);

  // Refs synced to the imperative Three.js loop without remounting the canvas
  const stateRef = useRef({
    albums,
    theme: preferences.theme,
    turntableColor: preferences.turntableColor,
    quality: preferences.graphicsQuality,
    cameraPreset,
    playbackStatus,
    currentTrackId,
    openInspector,
    setActiveView,
  });

  stateRef.current = {
    albums,
    theme: preferences.theme,
    turntableColor: preferences.turntableColor,
    quality: preferences.graphicsQuality,
    cameraPreset,
    playbackStatus,
    currentTrackId,
    openInspector,
    setActiveView,
  };

  // Navigation targets & joystick refs
  const navRef = useRef({
    pos: new THREE.Vector3(0, 1.72, 7.2),
    targetPos: null as THREE.Vector3 | null,
    yaw: 0,
    targetYaw: null as number | null,
    pitch: -0.05,
    targetPitch: null as number | null,
    joyX: 0,
    joyY: 0,
  });

  const teleportTo = (sectorId: StoreSectorId) => {
    const wp = SECTORS.find((s) => s.id === sectorId);
    if (!wp) return;
    setActiveSector(sectorId);
    navRef.current.targetPos = new THREE.Vector3(...wp.pos);
    navRef.current.targetYaw = wp.yaw;
    navRef.current.targetPitch = wp.pitch;
  };

  // Virtual joystick touch state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });

  const handleJoyMove = (clientX: number, clientY: number) => {
    const rect = joyBaseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy, active: true });
    navRef.current.joyX = dx / maxR;
    navRef.current.joyY = dy / maxR;
    navRef.current.targetPos = null;
  };

  const resetJoy = () => {
    setJoyKnob({ x: 0, y: 0, active: false });
    navRef.current.joyX = 0;
    navRef.current.joyY = 0;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const support = detectWebGLSupport();
    if (!support.available) {
      setWebglUnavailable(true);
      return;
    }

    const { isSoftwareGl } = support;
    const scene = new THREE.Scene();
    const isDark = stateRef.current.theme === 'dark';
    const bgHex = isDark ? 0x101116 : 0xeaf6fe;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 14, 34);

    const camera = new THREE.PerspectiveCamera(
      58,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      65
    );
    camera.rotation.order = 'YXZ';

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = !isSoftwareGl && stateRef.current.quality !== 'economic';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const envTex = attachStudioEnvironment(renderer, scene);

    // WebGL context safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Lighting Rig: Warm key + Cool sky/ground Hemisphere + Signature Baby-Blue & Pop-Pink Accents (<= 2 shadow casters)
    const hemiLight = new THREE.HemisphereLight(0xa2d9f7, isDark ? 0x1b1522 : 0xfff0f6, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff8eb, 1.45);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const pinkFillLight = new THREE.PointLight(0xff408f, 16, 18, 1.6);
    pinkFillLight.position.set(5.5, 4.3, -2.5);
    scene.add(pinkFillLight);

    const blueFillLight = new THREE.PointLight(0xa2d9f7, 16, 18, 1.6);
    blueFillLight.position.set(-5.5, 4.3, -2.5);
    scene.add(blueFillLight);

    const rareSpot = new THREE.PointLight(0xffe34d, 10, 9, 1.7);
    rareSpot.position.set(6.4, 3.6, 1.2);
    scene.add(rareSpot);

    const disposables: Array<{ dispose: () => void }> = [envTex];
    const CLICK_LAYER = 1;
    const interactiveMeshes: THREE.Object3D[] = [];
    const albumCards: Array<{
      mesh: THREE.Mesh;
      baseY: number;
      baseZ: number;
      albumId: string;
    }> = [];

    // Floor with Pop Art halftone tiles
    const floorTex = createPopArtFloorTexture(isDark, maxAniso);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.42,
      metalness: 0.05,
    });
    const floorGeo = new THREE.PlaneGeometry(20, 18);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    disposables.push(floorTex, floorMat, floorGeo);

    // Walls (Pop Art Gallery Interior — Crisp White / Deep Charcoal, zero wood tones)
    const wallMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x16171d : 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
    });
    const trimBlackMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      roughness: 0.45,
      metalness: 0.2,
    });
    const babyBlueMat = new THREE.MeshStandardMaterial({
      color: 0xa2d9f7,
      roughness: 0.35,
      metalness: 0.08,
    });
    const popPinkMat = new THREE.MeshStandardMaterial({
      color: 0xff408f,
      roughness: 0.32,
      metalness: 0.08,
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xffe34d,
      roughness: 0.3,
      metalness: 0.1,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.05,
    });

    disposables.push(wallMat, trimBlackMat, babyBlueMat, popPinkMat, yellowMat, whiteMat);

    const wallH = 5.4;
    const backWallGeo = new THREE.BoxGeometry(20, wallH, 0.3);
    const sideWallGeo = new THREE.BoxGeometry(0.3, wallH, 18);
    disposables.push(backWallGeo, sideWallGeo);

    const northWall = new THREE.Mesh(backWallGeo, wallMat);
    northWall.position.set(0, wallH / 2, -8.2);
    northWall.receiveShadow = true;
    scene.add(northWall);

    const southWall = new THREE.Mesh(backWallGeo, wallMat);
    southWall.position.set(0, wallH / 2, 9.2);
    scene.add(southWall);

    const westWall = new THREE.Mesh(sideWallGeo, wallMat);
    westWall.position.set(-9.8, wallH / 2, 0.5);
    westWall.receiveShadow = true;
    scene.add(westWall);

    const eastWall = new THREE.Mesh(sideWallGeo, wallMat);
    eastWall.position.set(9.8, wallH / 2, 0.5);
    eastWall.receiveShadow = true;
    scene.add(eastWall);

    // Bold black Pop Art gallery stripe trim along upper walls & baseboards
    const trimLongGeo = new THREE.BoxGeometry(19.6, 0.16, 0.08);
    const trimSideGeo = new THREE.BoxGeometry(0.08, 0.16, 17.4);
    disposables.push(trimLongGeo, trimSideGeo);

    [0.08, 4.9].forEach((ty) => {
      const tn = new THREE.Mesh(trimLongGeo, trimBlackMat);
      tn.position.set(0, ty, -8.02);
      scene.add(tn);

      const tw = new THREE.Mesh(trimSideGeo, trimBlackMat);
      tw.position.set(-9.62, ty, 0.5);
      scene.add(tw);

      const te = new THREE.Mesh(trimSideGeo, trimBlackMat);
      te.position.set(9.62, ty, 0.5);
      scene.add(te);
    });

    // Ceiling Light Bars (Baby-Blue and Pop-Pink suspended fixtures)
    const lightBarGeo = new THREE.BoxGeometry(5.2, 0.14, 0.28);
    disposables.push(lightBarGeo);
    const blueBarMat = new THREE.MeshStandardMaterial({
      color: 0xa2d9f7,
      emissive: new THREE.Color(0xa2d9f7),
      emissiveIntensity: 0.9,
    });
    const pinkBarMat = new THREE.MeshStandardMaterial({
      color: 0xff408f,
      emissive: new THREE.Color(0xff408f),
      emissiveIntensity: 0.9,
    });
    disposables.push(blueBarMat, pinkBarMat);

    [
      { x: -4.2, z: -2.2, mat: blueBarMat },
      { x: 4.2, z: -2.2, mat: pinkBarMat },
      { x: -4.2, z: 3.4, mat: pinkBarMat },
      { x: 4.2, z: 3.4, mat: blueBarMat },
    ].forEach((b) => {
      const bar = new THREE.Mesh(lightBarGeo, b.mat);
      bar.position.set(b.x, 4.95, b.z);
      scene.add(bar);
    });

    // Main STALO RECORDS Facade / Back Wall Banner Sign
    const mainSignTex = createPopArtSignTexture(
      'STALO RECORDS',
      'MUSIC IS ART!',
      '#A2D9F7',
      '#FF408F',
      '#111111',
      maxAniso
    );
    const mainSignMat = new THREE.MeshStandardMaterial({ map: mainSignTex, roughness: 0.35 });
    const mainSignGeo = new THREE.BoxGeometry(6.8, 2.05, 0.14);
    disposables.push(mainSignTex, mainSignMat, mainSignGeo);
    const mainSign = new THREE.Mesh(mainSignGeo, [
      trimBlackMat,
      trimBlackMat,
      trimBlackMat,
      trimBlackMat,
      mainSignMat,
      trimBlackMat,
    ]);
    mainSign.position.set(0, 3.35, -7.95);
    scene.add(mainSign);

    // Clickable STALO MTV Wall Screen Monitor (North-East Gallery Wall)
    const mtvTex = createPopArtSignTexture(
      'STALO MTV',
      'VIDEOCLIPES • CLIQUE PARA ASSISTIR',
      '#FF408F',
      '#FFE34D',
      '#111111',
      maxAniso
    );
    const mtvMat = new THREE.MeshStandardMaterial({
      map: mtvTex,
      roughness: 0.25,
      emissive: new THREE.Color(0xff408f),
      emissiveIntensity: 0.14,
    });
    const mtvGeo = new THREE.BoxGeometry(3.2, 1.85, 0.18);
    disposables.push(mtvTex, mtvMat, mtvGeo);
    const mtvMonitor = new THREE.Mesh(mtvGeo, [
      trimBlackMat,
      trimBlackMat,
      trimBlackMat,
      trimBlackMat,
      mtvMat,
      trimBlackMat,
    ]);
    mtvMonitor.position.set(5.8, 3.1, -7.92);
    mtvMonitor.layers.enable(CLICK_LAYER);
    mtvMonitor.userData = {
      type: 'open-stalo-mtv',
      label: 'Abrir STALO MTV — Canal de Videoclipes',
    };
    scene.add(mtvMonitor);
    interactiveMeshes.push(mtvMonitor);

    // Pop Art Wall Posters ("PLAY!", "WOW!", "GROOVE!")
    const posterSpecs = [
      { pos: [-9.58, 2.9, -2.5] as [number, number, number], rotY: Math.PI / 2, text: 'GROOVE!', sub: 'LISTENING ROOM', bg: '#A2D9F7', burst: '#FF408F' },
      { pos: [-9.58, 2.9, 3.6] as [number, number, number], rotY: Math.PI / 2, text: 'PLAY!', sub: '33 RPM STEREO', bg: '#FF408F', burst: '#FFE34D' },
      { pos: [9.58, 2.9, -2.5] as [number, number, number], rotY: -Math.PI / 2, text: 'WOW!', sub: 'EDIÇÕES RARAS', bg: '#FFE34D', burst: '#FF408F' },
      { pos: [9.58, 2.9, 3.6] as [number, number, number], rotY: -Math.PI / 2, text: 'POP ART', sub: 'VINYL GALLERY', bg: '#FFFFFF', burst: '#A2D9F7' },
    ];
    const posterGeo = new THREE.BoxGeometry(1.75, 2.2, 0.08);
    disposables.push(posterGeo);

    for (const p of posterSpecs) {
      const pTex = createPopArtPosterTexture(p.text, p.sub, p.bg, p.burst, maxAniso);
      const pMat = new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.42 });
      disposables.push(pTex, pMat);
      const poster = new THREE.Mesh(posterGeo, [
        trimBlackMat,
        trimBlackMat,
        trimBlackMat,
        trimBlackMat,
        pMat,
        trimBlackMat,
      ]);
      poster.position.set(...p.pos);
      poster.rotation.y = p.rotY;
      scene.add(poster);
    }

    // Entrance Pop Art Archway Facade & Welcome Rug (South Entrance)
    const rugGeo = new THREE.BoxGeometry(3.4, 0.025, 1.5);
    const pillarGeo = new THREE.BoxGeometry(0.42, 3.8, 0.42);
    const lintelGeo = new THREE.BoxGeometry(4.4, 0.55, 0.48);
    disposables.push(rugGeo, pillarGeo, lintelGeo);

    const rug = new THREE.Mesh(rugGeo, popPinkMat);
    rug.position.set(0, 0.015, 7.6);
    scene.add(rug);

    [-1.95, 1.95].forEach((px) => {
      const pillar = new THREE.Mesh(pillarGeo, babyBlueMat);
      pillar.position.set(px, 1.9, 8.75);
      pillar.castShadow = true;
      scene.add(pillar);
    });
    const lintel = new THREE.Mesh(lintelGeo, trimBlackMat);
    lintel.position.set(0, 3.95, 8.75);
    scene.add(lintel);

    const facadeTex = createPopArtSignTexture(
      'STALO RECORDS',
      'ENTRADA • MUSIC IS ART!',
      '#FF408F',
      '#FFFFFF',
      '#111111',
      maxAniso
    );
    const facadeMat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.35 });
    const facadeGeo = new THREE.BoxGeometry(4.2, 0.95, 0.14);
    disposables.push(facadeTex, facadeMat, facadeGeo);
    const facadeSign = new THREE.Mesh(facadeGeo, [
      trimBlackMat,
      trimBlackMat,
      trimBlackMat,
      trimBlackMat,
      facadeMat,
      facadeMat,
    ]);
    facadeSign.position.set(0, 4.68, 8.75);
    scene.add(facadeSign);

    // Helper: Composite Multi-Part Record Crate Shelf Unit (6+ parts, grounded at Y = 0)
    const buildRecordBin = (
      x: number,
      z: number,
      rotY: number,
      bodyMat: THREE.Material,
      signTitle: string,
      signSub: string,
      signBg: string
    ) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      group.rotation.y = rotY;

      // Steel legs
      const legGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
      disposables.push(legGeo);
      [
        [-1.35, -0.45],
        [1.35, -0.45],
        [-1.35, 0.45],
        [1.35, 0.45],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, trimBlackMat);
        leg.position.set(lx, 0.325, lz);
        leg.castShadow = true;
        group.add(leg);
      });

      // Lower shelf box
      const baseGeo = new THREE.BoxGeometry(2.95, 0.44, 1.06);
      disposables.push(baseGeo);
      const base = new THREE.Mesh(baseGeo, bodyMat);
      base.position.y = 0.85;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      // Black neo-brutalist upper rim
      const rimGeo = new THREE.BoxGeometry(3.02, 0.08, 1.12);
      disposables.push(rimGeo);
      const rim = new THREE.Mesh(rimGeo, trimBlackMat);
      rim.position.y = 1.09;
      group.add(rim);

      // Angled back header board with Genre Sign
      const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.85, 10);
      disposables.push(postGeo);
      [-1.1, 1.1].forEach((px) => {
        const post = new THREE.Mesh(postGeo, trimBlackMat);
        post.position.set(px, 1.5, -0.46);
        group.add(post);
      });

      const sTex = createPopArtSignTexture(signTitle, signSub, signBg, '#111111', '#FF408F', maxAniso);
      const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.36 });
      const sGeo = new THREE.BoxGeometry(2.5, 0.62, 0.08);
      disposables.push(sTex, sMat, sGeo);
      const signBoard = new THREE.Mesh(sGeo, [
        trimBlackMat,
        trimBlackMat,
        trimBlackMat,
        trimBlackMat,
        sMat,
        trimBlackMat,
      ]);
      signBoard.position.set(0, 1.98, -0.46);
      group.add(signBoard);

      scene.add(group);
      return group;
    };

    // Place 5 Featured Record Bins (including Monthly Updates, Sertanejo & Flashback)
    // 1. Center Front: Atualizações Mensais & Lançamentos
    buildRecordBin(0, 2.0, 0, babyBlueMat, 'ATUALIZAÇÕES', 'NOVIDADES MENSAIS', '#FFE34D');
    // 2. Left Front Aisle: Acervo Principal & Groove
    buildRecordBin(-6.4, 1.5, Math.PI / 2, whiteMat, 'ACERVO & POP', 'PRINCIPAL • SYNTH', '#A2D9F7');
    // 3. Left Back Aisle: Exclusive Sertanejo Universitário Shelf
    buildRecordBin(-6.4, -2.0, Math.PI / 2, popPinkMat, 'SERTANEJO', 'UNIVERSITÁRIO', '#FFE34D');
    // 4. Right Front Aisle: Discos Raros
    buildRecordBin(6.4, 1.4, -Math.PI / 2, yellowMat, 'DISCOS RAROS', 'EDIÇÕES LIMITADAS', '#FF408F');
    // 5. Right Back Aisle: Exclusive Flashback Shelf
    buildRecordBin(6.4, -3.4, -Math.PI / 2, babyBlueMat, 'FLASHBACK', 'CLÁSSICOS ETERNOS', '#FFE34D');

    // InstancedMesh for decorative vinyl sleeve spines filling the 5 crates
    const spineGeo = new THREE.BoxGeometry(0.032, 0.62, 0.62);
    const spineMat = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.06 });
    disposables.push(spineGeo, spineMat);
    const binLocations = [
      { x: 0, z: 2.0, rotY: 0 },
      { x: -6.4, z: 1.5, rotY: Math.PI / 2 },
      { x: -6.4, z: -2.0, rotY: Math.PI / 2 },
      { x: 6.4, z: 1.4, rotY: -Math.PI / 2 },
      { x: 6.4, z: -3.4, rotY: -Math.PI / 2 },
    ];
    const spineCount = binLocations.length * 36;
    const spineInst = new THREE.InstancedMesh(spineGeo, spineMat, spineCount);
    const dummy = new THREE.Object3D();
    const paletteColors = [
      new THREE.Color('#FF408F'),
      new THREE.Color('#A2D9F7'),
      new THREE.Color('#FFE34D'),
      new THREE.Color('#111111'),
      new THREE.Color('#FFFFFF'),
    ];
    let idx = 0;
    for (const bin of binLocations) {
      for (let i = 0; i < 36; i++) {
        const localX = -1.2 + (i % 18) * 0.14;
        const localZ = i < 18 ? -0.18 : 0.22;
        const cos = Math.cos(bin.rotY);
        const sin = Math.sin(bin.rotY);
        const wx = bin.x + localX * cos + localZ * sin;
        const wz = bin.z - localX * sin + localZ * cos;

        dummy.position.set(wx, 1.24, wz);
        dummy.rotation.set(0, bin.rotY + Math.PI / 2, (i % 3 - 1) * 0.05);
        dummy.scale.set(1, 0.92 + (i % 4) * 0.04, 1);
        dummy.updateMatrix();
        spineInst.setMatrixAt(idx, dummy.matrix);
        spineInst.setColorAt(idx, paletteColors[idx % paletteColors.length]);
        idx++;
      }
    }
    spineInst.instanceMatrix.needsUpdate = true;
    if (spineInst.instanceColor) spineInst.instanceColor.needsUpdate = true;
    spineInst.computeBoundingSphere();
    scene.add(spineInst);

    // Distribute Interactive Selectable Albums onto matching Pop Art shelves
    const sleeveGeo = new THREE.BoxGeometry(0.76, 0.76, 0.045);
    disposables.push(sleeveGeo);
    const texLoader = new THREE.TextureLoader();

    const albumSlots: Array<{
      pos: [number, number, number];
      rotY: number;
      preferredCategory?: 'monthly' | 'main' | 'sertanejo' | 'rare' | 'flashback';
    }> = [
      // Center Front Podium (Atualizações Mensais / Lançamentos)
      { pos: [-0.88, 1.54, 2.38], rotY: 0, preferredCategory: 'monthly' },
      { pos: [0.0, 1.54, 2.38], rotY: 0, preferredCategory: 'monthly' },
      { pos: [0.88, 1.54, 2.38], rotY: 0, preferredCategory: 'monthly' },
      // Left Front Shelf (Acervo Principal & Groove)
      { pos: [-5.92, 1.54, 0.65], rotY: Math.PI / 2, preferredCategory: 'main' },
      { pos: [-5.92, 1.54, 1.55], rotY: Math.PI / 2, preferredCategory: 'main' },
      { pos: [-5.92, 1.54, 2.45], rotY: Math.PI / 2, preferredCategory: 'main' },
      // Left Back Shelf (Sertanejo Universitário)
      { pos: [-5.92, 1.54, -2.75], rotY: Math.PI / 2, preferredCategory: 'sertanejo' },
      { pos: [-5.92, 1.54, -1.95], rotY: Math.PI / 2, preferredCategory: 'sertanejo' },
      { pos: [-5.92, 1.54, -1.15], rotY: Math.PI / 2, preferredCategory: 'sertanejo' },
      // Right Front Shelf (Discos Raros)
      { pos: [5.92, 1.54, 0.85], rotY: -Math.PI / 2, preferredCategory: 'rare' },
      { pos: [5.92, 1.54, 1.95], rotY: -Math.PI / 2, preferredCategory: 'rare' },
      // Right Back Shelf (Flashback)
      { pos: [5.92, 1.54, -4.15], rotY: -Math.PI / 2, preferredCategory: 'flashback' },
      { pos: [5.92, 1.54, -3.35], rotY: -Math.PI / 2, preferredCategory: 'flashback' },
      { pos: [5.92, 1.54, -2.55], rotY: -Math.PI / 2, preferredCategory: 'flashback' },
    ];

    const srcAlbums = stateRef.current.albums;
    const buckets: Record<string, Album[]> = {
      monthly: srcAlbums.filter((a) => a.isMonthlyUpdate || a.shelfCategory === 'Atualizações Mensais' || a.isNewRelease),
      main: srcAlbums.filter((a) => a.shelfCategory === 'Acervo Principal' || a.shelfCategory === 'Groove Brasileiro' || a.shelfCategory === 'Pop Art & Synth'),
      sertanejo: srcAlbums.filter((a) => a.shelfCategory === 'Sertanejo Universitário'),
      rare: srcAlbums.filter((a) => a.isRare),
      flashback: srcAlbums.filter((a) => a.shelfCategory === 'Flashback'),
    };
    const bucketCursor: Record<string, number> = { monthly: 0, main: 0, sertanejo: 0, rare: 0, flashback: 0 };

    albumSlots.forEach((slot, i) => {
      const cat = slot.preferredCategory || 'main';
      const list = buckets[cat];
      let album: Album | undefined;
      if (list && list.length > 0 && bucketCursor[cat] < list.length) {
        album = list[bucketCursor[cat]++];
      } else if (cat !== 'sertanejo' && cat !== 'flashback') {
        // Fill general shelves from visible catalog; leave exclusive Drive shelves clean until authorized
        album = srcAlbums[i % Math.max(1, srcAlbums.length)];
      }
      if (!album) return;
      const coverMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.04,
      });
      disposables.push(coverMat);

      texLoader.load(album.coverUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        coverMat.map = tex;
        coverMat.needsUpdate = true;
        disposables.push(tex);
      });

      const spineColMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(album.spineColor || '#111111'),
        roughness: 0.5,
      });
      disposables.push(spineColMat);

      const sleeveMesh = new THREE.Mesh(sleeveGeo, [
        spineColMat,
        spineColMat,
        spineColMat,
        spineColMat,
        coverMat,
        spineColMat,
      ]);
      sleeveMesh.position.set(...slot.pos);
      sleeveMesh.rotation.y = slot.rotY;
      sleeveMesh.rotation.x = -0.14;
      sleeveMesh.castShadow = true;
      sleeveMesh.layers.enable(CLICK_LAYER);
      sleeveMesh.userData = {
        type: 'album',
        albumId: album.id,
        label: `Retirar vinil: ${album.title} — ${album.artist}`,
      };
      scene.add(sleeveMesh);
      interactiveMeshes.push(sleeveMesh);
      albumCards.push({
        mesh: sleeveMesh,
        baseY: slot.pos[1],
        baseZ: slot.pos[2],
        albumId: album.id,
      });
    });

    // Back Service Counter + Live 3D Turntable + Dual Studio Monitor Speakers
    const counterGroup = new THREE.Group();
    counterGroup.position.set(0, 0, -4.5);
    scene.add(counterGroup);

    const counterBodyGeo = new THREE.BoxGeometry(4.8, 1.02, 1.55);
    const counterTopGeo = new THREE.BoxGeometry(5.0, 0.1, 1.72);
    const counterStripeGeo = new THREE.BoxGeometry(4.86, 0.18, 0.06);
    disposables.push(counterBodyGeo, counterTopGeo, counterStripeGeo);

    const counterBody = new THREE.Mesh(counterBodyGeo, whiteMat);
    counterBody.position.y = 0.51;
    counterBody.castShadow = true;
    counterBody.receiveShadow = true;
    counterGroup.add(counterBody);

    const counterTop = new THREE.Mesh(counterTopGeo, trimBlackMat);
    counterTop.position.y = 1.07;
    counterTop.castShadow = true;
    counterGroup.add(counterTop);

    const counterStripe = new THREE.Mesh(counterStripeGeo, popPinkMat);
    counterStripe.position.set(0, 0.62, 0.78);
    counterGroup.add(counterStripe);

    // Live 3D Turntable seated flush on top of the counter
    const turntableRig = buildTurntable3D(stateRef.current.turntableColor, maxAniso, CLICK_LAYER);
    turntableRig.root.position.set(0, 1.12, 0);
    turntableRig.root.scale.setScalar(0.56);
    counterGroup.add(turntableRig.root);

    // Clickable invisible proxy over counter turntable to open full 3D Turntable view
    const ttProxyGeo = new THREE.BoxGeometry(1.5, 0.55, 1.2);
    const ttProxyMat = new THREE.MeshBasicMaterial({ visible: false });
    disposables.push(ttProxyGeo, ttProxyMat);
    const ttProxy = new THREE.Mesh(ttProxyGeo, ttProxyMat);
    ttProxy.position.set(0, 1.38, 0);
    ttProxy.layers.enable(CLICK_LAYER);
    ttProxy.userData = {
      type: 'open-turntable',
      label: 'Abrir Vitrola 3D Interativa',
    };
    counterGroup.add(ttProxy);
    interactiveMeshes.push(ttProxy);

    // Dual Studio Speakers flanking the counter with bass-reactive woofers
    const speakerWoofers: THREE.Mesh[] = [];
    const spkCabinetGeo = new THREE.BoxGeometry(0.68, 1.25, 0.58);
    const wooferGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.06, 28);
    wooferGeo.rotateX(Math.PI / 2);
    const tweeterGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.05, 20);
    tweeterGeo.rotateX(Math.PI / 2);
    disposables.push(spkCabinetGeo, wooferGeo, tweeterGeo);

    [-2.95, 2.95].forEach((sx) => {
      const spkGroup = new THREE.Group();
      spkGroup.position.set(sx, 0, -4.5);

      const cab = new THREE.Mesh(spkCabinetGeo, trimBlackMat);
      cab.position.y = 0.625;
      cab.castShadow = true;
      spkGroup.add(cab);

      const frontFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 1.14, 0.04),
        sx < 0 ? babyBlueMat : popPinkMat
      );
      frontFrame.position.set(0, 0.625, 0.29);
      spkGroup.add(frontFrame);

      const woofer = new THREE.Mesh(wooferGeo, yellowMat);
      woofer.position.set(0, 0.44, 0.32);
      spkGroup.add(woofer);
      speakerWoofers.push(woofer);

      const tweeter = new THREE.Mesh(tweeterGeo, whiteMat);
      tweeter.position.set(0, 0.92, 0.32);
      spkGroup.add(tweeter);

      scene.add(spkGroup);
    });

    // Listening Room Lounge Area (North-West Corner — Composite Sofa + Coffee Table + Portal Trigger)
    const loungeGroup = new THREE.Group();
    loungeGroup.position.set(-6.3, 0, -5.8);
    loungeGroup.rotation.y = 0.45;
    scene.add(loungeGroup);

    const sofaBaseGeo = new THREE.BoxGeometry(2.6, 0.46, 1.05);
    const sofaBackGeo = new THREE.BoxGeometry(2.6, 0.72, 0.28);
    const sofaArmGeo = new THREE.BoxGeometry(0.26, 0.62, 1.05);
    disposables.push(sofaBaseGeo, sofaBackGeo, sofaArmGeo);

    const sofaBase = new THREE.Mesh(sofaBaseGeo, popPinkMat);
    sofaBase.position.y = 0.32;
    sofaBase.castShadow = true;
    loungeGroup.add(sofaBase);

    const sofaBack = new THREE.Mesh(sofaBackGeo, popPinkMat);
    sofaBack.position.set(0, 0.72, -0.39);
    sofaBack.castShadow = true;
    loungeGroup.add(sofaBack);

    [-1.2, 1.2].forEach((ax) => {
      const arm = new THREE.Mesh(sofaArmGeo, babyBlueMat);
      arm.position.set(ax, 0.48, 0);
      loungeGroup.add(arm);
    });

    // Coffee table + Pop Art Armchair in the Listening Lounge
    const tableTopGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.07, 28);
    const tableLegGeo = new THREE.CylinderGeometry(0.08, 0.14, 0.36, 16);
    const chairSeatGeo = new THREE.BoxGeometry(0.92, 0.42, 0.88);
    const chairBackGeo = new THREE.BoxGeometry(0.92, 0.62, 0.22);
    disposables.push(tableTopGeo, tableLegGeo, chairSeatGeo, chairBackGeo);

    const coffeeTop = new THREE.Mesh(tableTopGeo, yellowMat);
    coffeeTop.position.set(0, 0.4, 1.25);
    coffeeTop.castShadow = true;
    loungeGroup.add(coffeeTop);

    const coffeeLeg = new THREE.Mesh(tableLegGeo, trimBlackMat);
    coffeeLeg.position.set(0, 0.18, 1.25);
    loungeGroup.add(coffeeLeg);

    const armchair = new THREE.Group();
    armchair.position.set(1.9, 0, 0.9);
    armchair.rotation.y = -0.7;
    const acSeat = new THREE.Mesh(chairSeatGeo, babyBlueMat);
    acSeat.position.y = 0.28;
    acSeat.castShadow = true;
    armchair.add(acSeat);
    const acBack = new THREE.Mesh(chairBackGeo, babyBlueMat);
    acBack.position.set(0, 0.66, -0.34);
    acBack.castShadow = true;
    armchair.add(acBack);
    loungeGroup.add(armchair);

    // Clickable Lounge Portal to open dedicated STALO LISTENING ROOM
    const loungeProxyGeo = new THREE.BoxGeometry(2.8, 1.4, 1.4);
    const loungeProxy = new THREE.Mesh(loungeProxyGeo, ttProxyMat);
    loungeProxy.position.set(0, 0.7, 0);
    loungeProxy.layers.enable(CLICK_LAYER);
    loungeProxy.userData = {
      type: 'open-listening-room',
      label: 'Entrar na STALO LISTENING ROOM',
    };
    loungeGroup.add(loungeProxy);
    interactiveMeshes.push(loungeProxy);
    disposables.push(loungeProxyGeo);

    // Input Handling: Keyboard (WASD + Arrows), Mouse Look & Raycast Click
    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      keys[e.code] = true;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code
        )
      ) {
        navRef.current.targetPos = null;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(CLICK_LAYER);
    const pointerNdc = new THREE.Vector2();
    let hoveredMesh: THREE.Object3D | null = null;
    let isDragging = false;
    let dragMoved = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastHoverTime = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragMoved = 0;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        dragMoved += Math.abs(dx) + Math.abs(dy);
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        navRef.current.targetYaw = null;
        navRef.current.targetPitch = null;
        navRef.current.yaw -= dx * 0.0042;
        navRef.current.pitch = Math.max(-0.55, Math.min(0.45, navRef.current.pitch - dy * 0.0032));
        return;
      }

      const now = performance.now();
      if (now - lastHoverTime < 45) return;
      lastHoverTime = now;

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);

      if (hits.length > 0) {
        hoveredMesh = hits[0].object;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredPrompt((hoveredMesh.userData.label as string) || null);
      } else if (hoveredMesh) {
        hoveredMesh = null;
        renderer.domElement.style.cursor = 'grab';
        setHoveredPrompt(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = isDragging && dragMoved < 8;
      isDragging = false;
      if (!wasClick) return;

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length === 0) return;

      const obj = hits[0].object;
      if (obj.userData.type === 'album' && obj.userData.albumId) {
        // Smooth camera approach toward selected record + open Vinyl Inspector
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        const dir = navRef.current.pos.clone().sub(wp);
        dir.y = 0;
        if (dir.lengthSq() > 0.01) dir.normalize();
        else dir.set(0, 0, 1);
        const [tx, tz] = resolveCollisions(wp.x + dir.x * 1.9, wp.z + dir.z * 1.9);
        navRef.current.targetPos = new THREE.Vector3(tx, 1.72, tz);
        navRef.current.targetYaw = Math.atan2(tx - wp.x, tz - wp.z);
        navRef.current.targetPitch = -0.1;
        stateRef.current.openInspector(obj.userData.albumId as string);
      } else if (obj.userData.type === 'open-turntable') {
        stateRef.current.setActiveView('turntable');
      } else if (obj.userData.type === 'open-listening-room') {
        stateRef.current.setActiveView('listening-room');
      } else if (obj.userData.type === 'open-stalo-mtv') {
        stateRef.current.setActiveView('stalo-mtv');
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Resize Observer
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Track synced properties to avoid redundant GPU updates
    let lastTurntableColor = stateRef.current.turntableColor;
    let lastTrackId: string | null = null;
    let lastQuality: GraphicsQuality = stateRef.current.quality;
    let lastMapBroadcast = 0;

    // Pre-allocated vectors for zero GC inside render loop
    const _forward = new THREE.Vector3();
    const _right = new THREE.Vector3();
    const _overviewPos = new THREE.Vector3(0, 10.6, 11.4);
    const _overviewLook = new THREE.Vector3(0, 0.8, -1.2);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const {
        cameraPreset: preset,
        turntableColor: ttCol,
        quality,
        currentTrackId: curTrackId,
        albums: curAlbums,
        playbackStatus: pbStatus,
      } = stateRef.current;

      // Sync graphics quality dynamically
      if (quality !== lastQuality) {
        lastQuality = quality;
        const dprMap: Record<GraphicsQuality, number> = {
          economic: 0.85,
          balanced: 1.25,
          high: 1.75,
          ultra: 2.0,
        };
        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, dprMap[quality]));
        renderer.shadowMap.enabled = !isSoftwareGl && quality !== 'economic';
      }

      // Sync turntable color & cover label
      if (ttCol !== lastTurntableColor) {
        lastTurntableColor = ttCol;
        turntableRig.setColor(ttCol);
      }

      if (curTrackId !== lastTrackId) {
        lastTrackId = curTrackId;
        const track = findTrackById(curAlbums, curTrackId);
        const album = track ? findAlbumById(curAlbums, track.albumId) : undefined;
        turntableRig.setCoverTexture(
          album?.coverUrl || track?.coverUrl || null,
          track?.title || 'STALO RECORDS',
          track?.artist || 'MUSIC IS ART!'
        );
      }

      // Movement in First-Person mode
      const nav = navRef.current;
      const moveForward = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) - nav.joyY;
      const moveStrafe = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) + nav.joyX;

      if (preset === 'first-person') {
        if (Math.abs(moveForward) > 0.04 || Math.abs(moveStrafe) > 0.04) {
          const speed = 4.6 * delta;
          _forward.set(-Math.sin(nav.yaw), 0, -Math.cos(nav.yaw));
          _right.set(Math.cos(nav.yaw), 0, -Math.sin(nav.yaw));

          const nextX = nav.pos.x + (_forward.x * moveForward + _right.x * moveStrafe) * speed;
          const nextZ = nav.pos.z + (_forward.z * moveForward + _right.z * moveStrafe) * speed;
          const [rx, rz] = resolveCollisions(nextX, nextZ);
          nav.pos.x = rx;
          nav.pos.z = rz;
        } else if (nav.targetPos) {
          nav.pos.x = THREE.MathUtils.damp(nav.pos.x, nav.targetPos.x, 5.2, delta);
          nav.pos.z = THREE.MathUtils.damp(nav.pos.z, nav.targetPos.z, 5.2, delta);
          if (nav.pos.distanceTo(nav.targetPos) < 0.06) {
            nav.targetPos = null;
          }
        }

        if (nav.targetYaw !== null) {
          const diff = Math.atan2(Math.sin(nav.targetYaw - nav.yaw), Math.cos(nav.targetYaw - nav.yaw));
          nav.yaw += diff * (1 - Math.exp(-5.5 * delta));
          if (Math.abs(diff) < 0.02) nav.targetYaw = null;
        }
        if (nav.targetPitch !== null) {
          nav.pitch = THREE.MathUtils.damp(nav.pitch, nav.targetPitch, 5.5, delta);
          if (Math.abs(nav.pitch - nav.targetPitch) < 0.01) nav.targetPitch = null;
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, nav.pos.x, 8, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, nav.pos.y, 8, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, nav.pos.z, 8, delta);
        camera.rotation.y = nav.yaw;
        camera.rotation.x = nav.pitch;
      } else {
        // Overview Mode (elevated isometric-like gallery camera)
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _overviewPos.x + Math.sin(nav.yaw) * 4, 4.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _overviewPos.y, 4.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _overviewPos.z, 4.5, delta);
        camera.lookAt(_overviewLook);
      }

      // Hover lift animation on album sleeves
      for (const card of albumCards) {
        const isHovered = hoveredMesh === card.mesh;
        const targetY = card.baseY + (isHovered ? 0.14 : 0);
        card.mesh.position.y = THREE.MathUtils.damp(card.mesh.position.y, targetY, 10, delta);
      }

      // Live audio reactivity on store turntable & studio monitor woofers
      const spectrum = staloAudioEngine.getSpectrumFrame();
      const snap = staloAudioEngine.getSnapshot();
      const progressRatio = snap.duration > 0 ? snap.currentTime / snap.duration : 0;
      turntableRig.update(delta, pbStatus, progressRatio, spectrum.bass);

      const wooferScale = 1 + spectrum.bass * 0.14;
      for (const woofer of speakerWoofers) {
        woofer.scale.set(wooferScale, 1, wooferScale);
      }

      // Broadcast player position to minimap at ~8Hz
      const nowMs = performance.now();
      if (nowMs - lastMapBroadcast > 125) {
        lastMapBroadcast = nowMs;
        const mx = ((nav.pos.x - STORE_BOUNDS.minX) / (STORE_BOUNDS.maxX - STORE_BOUNDS.minX)) * 84 + 8;
        const my = ((nav.pos.z - STORE_BOUNDS.minZ) / (STORE_BOUNDS.maxZ - STORE_BOUNDS.minZ)) * 80 + 10;
        setPlayerMapPos({ x: mx, y: my, yaw: nav.yaw });
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        scheduleAfterSoftwareDraw(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      turntableRig.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [preferences.theme, albums.length, setWebglUnavailable]);

  return (
    <div className="relative h-[calc(100dvh-64px-76px)] md:h-[calc(100dvh-64px-84px)] w-full overflow-hidden bg-[#EAF6FE] dark:bg-[#101116]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="h-full w-full" aria-label="Ambiente 3D interativo da discoteca STALO RECORDS" />

      {/* WebGL Context Lost Recovery Banner */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#111111]/85 p-6">
          <div className="max-w-md bg-white dark:bg-[#18181C] p-6 pop-border pop-shadow text-center">
            <h2 className="font-display text-2xl font-extrabold text-[#111111] dark:text-white">
              Contexto 3D pausado
            </h2>
            <p className="mt-2 text-sm text-[#4A5568] dark:text-zinc-300">
              Seu navegador suspendeu a aceleração WebGL. Você pode alternar para o Modo 2D sem interromper sua música.
            </p>
            <button
              onClick={() => setActiveView('catalog2d')}
              className="mt-4 px-5 py-2.5 bg-[#FF408F] text-white font-bold pop-border pop-shadow-sm pop-press whitespace-nowrap"
            >
              Abrir Modo 2D
            </button>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Sector Prompt & Hover Action Tooltip (never blocks center) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-3 bg-white dark:bg-[#18181C] px-3.5 py-2 pop-border pop-shadow-sm">
          <Compass className="h-4 w-4 text-[#FF408F] shrink-0" />
          <div className="text-xs font-bold tracking-tight text-[#111111] dark:text-white whitespace-nowrap">
            {SECTORS.find((s) => s.id === activeSector)?.label || 'Loja 3D STALO'}
          </div>
          <span className="text-[#111111]/30 dark:text-white/30" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-xs text-[#4A5568] dark:text-zinc-400 whitespace-nowrap">
            WASD ou arraste para explorar · Clique nos discos
          </span>
        </div>

        {hoveredPrompt && (
          <div className="inline-flex items-center gap-2 bg-[#FFE34D] text-[#111111] px-3 py-1.5 text-xs font-extrabold pop-border pop-shadow-sm max-w-xs truncate">
            <Disc3 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{hoveredPrompt}</span>
          </div>
        )}
      </div>

      {/* Mobile Virtual Joystick (Bottom-Left on touch/small screens) */}
      <div className="md:hidden absolute bottom-24 left-4 z-20">
        <div
          ref={joyBaseRef}
          onTouchStart={(e) => {
            if (e.touches[0]) handleJoyMove(e.touches[0].clientX, e.touches[0].clientY);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) handleJoyMove(e.touches[0].clientX, e.touches[0].clientY);
          }}
          onTouchEnd={resetJoy}
          onTouchCancel={resetJoy}
          className="relative h-24 w-24 rounded-full bg-white/90 dark:bg-[#18181C]/90 pop-border pop-shadow-sm touch-none flex items-center justify-center"
          aria-label="Joystick virtual para caminhar na loja 3D"
        >
          <div className="text-[10px] font-bold text-[#111111]/40 dark:text-white/40 select-none">
            ANDAR
          </div>
          <div
            style={{
              transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
            }}
            className="absolute h-10 w-10 rounded-full bg-[#FF408F] pop-border pointer-events-none"
          />
        </div>
      </div>

      {/* Internal Store Minimap Popover (only when user opens Map from dock) */}
      {showMap && !dockCollapsed && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 w-[300px] sm:w-[360px] bg-white dark:bg-[#18181C] p-4 pop-border pop-shadow">
          <div className="flex items-center justify-between mb-2.5">
            <span className="font-display text-sm font-extrabold text-[#111111] dark:text-white">
              Mapa Interno — STALO RECORDS
            </span>
            <button
              onClick={() => setShowMap(false)}
              className="text-xs font-bold text-[#FF408F] hover:underline whitespace-nowrap"
            >
              Fechar
            </button>
          </div>
          <div className="relative h-44 w-full bg-[#EAF6FE] dark:bg-[#111218] halftone-dots pop-border overflow-hidden">
            {/* Shelves layout sketch */}
            <div className="absolute left-[38%] top-[56%] w-[24%] h-[12%] bg-[#A2D9F7] border-2 border-[#111111]" />
            <div className="absolute left-[10%] top-[34%] w-[12%] h-[28%] bg-[#FF408F] border-2 border-[#111111]" />
            <div className="absolute right-[10%] top-[34%] w-[12%] h-[28%] bg-[#FFE34D] border-2 border-[#111111]" />
            <div className="absolute left-[34%] top-[14%] w-[32%] h-[12%] bg-[#111111] border-2 border-[#FF408F]" />

            {/* Clickable sector waypoints */}
            {SECTORS.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  teleportTo(s.id);
                  setShowMap(false);
                }}
                style={{ left: `${s.mapX}%`, top: `${s.mapY}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-bold border-2 border-[#111111] transition-transform hover:scale-105 whitespace-nowrap ${
                  activeSector === s.id
                    ? 'bg-[#FFE34D] text-[#111111]'
                    : 'bg-white text-[#111111] hover:bg-[#A2D9F7]'
                }`}
              >
                {s.shortLabel}
              </button>
            ))}

            {/* Live player marker */}
            <div
              style={{
                left: `${playerMapPos.x}%`,
                top: `${playerMapPos.y}%`,
                transform: `translate(-50%, -50%) rotate(${-playerMapPos.yaw}rad)`,
              }}
              className="pointer-events-none absolute h-4 w-4 rounded-full bg-[#FF408F] border-2 border-[#111111] flex items-start justify-center"
            >
              <div className="h-1.5 w-1 bg-[#FFE34D] -mt-1" />
            </div>
          </div>
        </div>
      )}

      {/* Graphics Quality Menu Popover */}
      {showQualityMenu && !dockCollapsed && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 w-[280px] bg-white dark:bg-[#18181C] p-3.5 pop-border pop-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-display text-xs font-extrabold text-[#111111] dark:text-white">
              Qualidade Gráfica 3D
            </span>
            <button
              onClick={() => setShowQualityMenu(false)}
              className="text-xs font-bold text-[#FF408F]"
            >
              OK
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'economic', label: 'Econômica' },
                { id: 'balanced', label: 'Equilibrada' },
                { id: 'high', label: 'Alta' },
                { id: 'ultra', label: 'Ultra' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setGraphicsQuality(opt.id);
                  setShowQualityMenu(false);
                }}
                className={`px-3 py-2 text-xs font-bold pop-border whitespace-nowrap ${
                  preferences.graphicsQuality === opt.id
                    ? 'bg-[#A2D9F7] text-[#111111]'
                    : 'bg-white dark:bg-[#24242A] text-[#111111] dark:text-white hover:bg-[#FFE34D] hover:text-[#111111]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Center Occlusion, No backdrop-filter) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[95vw]">
        <button
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1.5 inline-flex items-center gap-1.5 bg-white dark:bg-[#18181C] px-3 py-1 text-[11px] font-bold text-[#111111] dark:text-white pop-border pop-shadow-sm whitespace-nowrap"
          title="Recolher ou expandir controles (tecla H)"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {dockCollapsed ? 'Mostrar Controles 3D' : 'Ocultar Controles'}
        </button>

        {!dockCollapsed && (
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[94vw] bg-white dark:bg-[#18181C] p-2 pop-border pop-shadow">
            {/* Quick Sector Teleports */}
            <div className="flex items-center gap-1 pr-2 border-r-2 border-[#111111]/15 dark:border-white/15">
              {SECTORS.map((sector) => (
                <button
                  key={sector.id}
                  onClick={() => teleportTo(sector.id)}
                  className={`px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 border-2 ${
                    activeSector === sector.id
                      ? 'bg-[#A2D9F7] text-[#111111] border-[#111111]'
                      : 'bg-transparent border-transparent text-[#111111] dark:text-zinc-200 hover:border-[#111111] dark:hover:border-white'
                  }`}
                >
                  {sector.shortLabel}
                </button>
              ))}
            </div>

            {/* Camera & Environment Actions */}
            <div className="flex items-center gap-1.5 pl-1 shrink-0">
              <button
                onClick={() =>
                  setCameraPreset(cameraPreset === 'first-person' ? 'overview' : 'first-person')
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[#F6FAFD] dark:bg-[#24242A] text-[#111111] dark:text-white pop-border hover:bg-[#FFE34D] hover:text-[#111111] whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5" />
                {cameraPreset === 'first-person' ? 'Visão Geral' : '1ª Pessoa'}
              </button>

              <button
                onClick={() => {
                  setShowMap((m) => !m);
                  setShowQualityMenu(false);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold pop-border whitespace-nowrap shrink-0 ${
                  showMap
                    ? 'bg-[#FFE34D] text-[#111111]'
                    : 'bg-[#F6FAFD] dark:bg-[#24242A] text-[#111111] dark:text-white hover:bg-[#A2D9F7] hover:text-[#111111]'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Mapa
              </button>

              <button
                onClick={() => {
                  setShowQualityMenu((q) => !q);
                  setShowMap(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[#F6FAFD] dark:bg-[#24242A] text-[#111111] dark:text-white pop-border hover:bg-[#A2D9F7] hover:text-[#111111] whitespace-nowrap shrink-0"
                title="Qualidade gráfica 3D"
              >
                <Sliders className="h-3.5 w-3.5" />
                3D
              </button>

              {playbackStatus === 'idle' && albums[0] && (
                <button
                  onClick={() => void playAlbum(albums[0].id, 0)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-extrabold bg-[#FFE34D] text-[#111111] pop-border hover:brightness-105 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Tocar Demo
                </button>
              )}

              <button
                onClick={() => setActiveView('turntable')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[#FF408F] text-white pop-border hover:brightness-105 whitespace-nowrap shrink-0"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Vitrola
              </button>

              <button
                onClick={() => setActiveView('listening-room')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[#111111] text-[#FFE34D] pop-border hover:bg-[#24242A] whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sala Audição
              </button>

              <button
                onClick={() => setActiveView('stalo-mtv')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-[#FFE34D] text-[#111111] pop-border hover:brightness-105 whitespace-nowrap shrink-0"
              >
                <Tv className="h-3.5 w-3.5" />
                STALO MTV
              </button>

              <button
                onClick={() => setActiveView('catalog2d')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[#A2D9F7] text-[#111111] pop-border hover:bg-[#FFE34D] whitespace-nowrap shrink-0"
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                Modo 2D
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
