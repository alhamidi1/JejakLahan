'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealPlot } from '@/lib/data/seed';
import {
  getStatusLabelByLang,
  getStatusStyle,
  isStatusBlocked,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import type { PlotStatus, ScreenResult } from '@/lib/rules/types';
import styles from './HeroGlobe3D.module.css';

interface GlobePreset {
  id: string;
  labelEn: string;
  labelId: string;
  lat: number;
  lon: number;
  zoomZ: number;
  plotId?: string;
  titleEn: string;
  titleId: string;
  subtitleEn: string;
  subtitleId: string;
  kind: 'global' | 'eu' | 'plot';
}

const GLOBE_PRESETS: GlobePreset[] = [
  {
    id: 'global',
    labelEn: 'Indonesia → EU Corridors',
    labelId: 'Rute Indonesia → UE',
    lat: 12,
    lon: 72,
    zoomZ: 5.1,
    titleEn: 'Traceable Commodity Corridors',
    titleId: 'Koridor Komoditas Terlacak',
    subtitleEn: '30% of Indonesian coffee & 18% of cocoa exports require EUDR geolocation by 30 Dec 2026.',
    subtitleId: '30% ekspor kopi & 18% kakao Indonesia wajib memenuhi geolokasi EUDR per 30 Des 2026.',
    kind: 'global',
  },
  {
    id: 'R01',
    labelEn: 'Lampung · R01 (Blocked)',
    labelId: 'Lampung · R01 (Diblokir)',
    lat: -5.3019,
    lon: 104.0673,
    zoomZ: 3.15,
    plotId: 'R01',
    titleEn: 'R01 · Lampung Barat Boundary',
    titleId: 'R01 · Batas Lampung Barat',
    subtitleEn: '4.89 ha caught clearing 2.14 ha after 31 Dec 2020 — halts entire export lot automatically.',
    subtitleId: '4,89 ha terdeteksi kehilangan hutan 2,14 ha pasca-2020 — menghentikan lot secara otomatis.',
    kind: 'plot',
  },
  {
    id: 'C-01',
    labelEn: 'Kintamani · Coffee',
    labelId: 'Kintamani · Kopi',
    lat: -8.2312,
    lon: 115.3245,
    zoomZ: 3.2,
    plotId: 'C-01',
    titleEn: 'C-01 · Kintamani Terrace North',
    titleId: 'C-01 · Teras Kintamani Utara',
    subtitleEn: '2.40 ha Arabica (HS 0901) verified clean → cleared shipment to Hamburg port.',
    subtitleId: '2,40 ha Arabika (HS 0901) lolos aturan R1–R4 → pengiriman bersih ke pelabuhan Hamburg.',
    kind: 'plot',
  },
  {
    id: 'K-01',
    labelEn: 'Luwu · Cocoa',
    labelId: 'Luwu · Kakao',
    lat: -2.548,
    lon: 120.342,
    zoomZ: 3.2,
    plotId: 'K-01',
    titleEn: 'K-01 · Luwu Utara Agroforestry Cocoa',
    titleId: 'K-01 · Kakao Agroforestri Luwu Utara',
    subtitleEn: '3.10 ha Cocoa (HS 1801) linked to farmer QR ID → export ready for Antwerp.',
    subtitleId: '3,10 ha Kakao (HS 1801) tertaut ke ID QR petani → siap ekspor ke Antwerp.',
    kind: 'plot',
  },
  {
    id: 'eu',
    labelEn: 'EU Ports (TRACES)',
    labelId: 'Pelabuhan UE (TRACES)',
    lat: 51.9,
    lon: 7.2,
    zoomZ: 3.6,
    titleEn: 'Hamburg · Antwerp · Rotterdam',
    titleId: 'Hamburg · Antwerp · Rotterdam',
    subtitleEn: 'EU importers receive RFC 7946 GeoJSON (<=4 ha Point, >4 ha Polygon) & SHA-256 QR passport.',
    subtitleId: 'Importir UE menerima berkas GeoJSON EUDR & paspor QR ber-hash SHA-256 anti-ubah.',
    kind: 'eu',
  },
];

// Stylized coarse continent & Indonesian archipelago outlines [lon, lat] for crisp vector canvas earth
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North America
  [[-168,65],[-140,70],[-125,70],[-95,74],[-78,68],[-55,52],[-66,44],[-76,35],[-81,25],[-90,29],[-97,22],[-88,16],[-79,9],[-84,11],[-105,20],[-117,32],[-124,42],[-130,54],[-152,60]],
  // South America
  [[-79,9],[-68,12],[-50,1],[-35,-6],[-40,-22],[-53,-33],[-66,-44],[-68,-55],[-74,-52],[-72,-35],[-70,-18],[-81,-5]],
  // Europe
  [[-9,37],[-9,43],[-2,43],[-5,48],[2,51],[8,54],[6,58],[10,64],[20,70],[30,70],[40,66],[38,52],[29,46],[28,41],[22,38],[15,38],[10,44],[3,42],[-5,36]],
  // UK & Ireland
  [[-6,50],[1,51],[1,53],[-3,58],[-6,57]],
  // Africa
  [[-17,15],[-12,28],[-5,35],[10,37],[32,31],[43,12],[51,12],[40,-2],[35,-24],[20,-35],[15,-25],[12,-6],[9,4],[-8,5],[-15,11]],
  // Asia Mainland & India & SE Asia
  [[30,41],[40,44],[55,44],[68,66],[100,74],[140,72],[170,66],[162,56],[142,54],[130,42],[122,38],[121,30],[114,22],[108,16],[104,2],[99,8],[95,16],[89,22],[80,8],[72,20],[62,25],[50,29],[36,34]],
  // Australia
  [[114,-22],[122,-17],[132,-12],[142,-11],[153,-26],[150,-37],[138,-35],[122,-34],[115,-34],[114,-26]],
  // Sumatra
  [[95.3,5.5],[99.5,3.5],[104.5,-1.5],[105.9,-5.8],[103.5,-5.2],[98.0,1.2],[95.5,4.2]],
  // Java + Bali
  [[105.4,-6.1],[110.5,-6.8],[114.4,-7.9],[115.6,-8.4],[114.0,-8.6],[108.5,-7.7],[105.6,-6.9]],
  // Kalimantan (Borneo)
  [[109.2,1.6],[117.5,5.2],[118.8,1.2],[116.5,-3.6],[111.5,-3.3],[109.4,-1.2]],
  // Sulawesi
  [[119.2,1.4],[125.0,1.6],[123.5,-0.5],[122.8,-4.4],[120.4,-5.5],[119.3,-3.2]],
  // Papua
  [[131.0,-1.4],[141.0,-2.6],[147.0,-6.5],[141.0,-9.1],[136.0,-5.0],[132.5,-3.5]],
];

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

// Rotate globe group so (lat, lon) faces directly toward the +Z camera
function getTargetRotationForLatLon(lat: number, lon: number): { rx: number; ry: number } {
  const ry = (-lon - 90) * (Math.PI / 180);
  const rx = lat * (Math.PI / 180);
  return { rx, ry };
}

function createProceduralEarthTextures(width: number, height: number): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext('2d')!;

  // Deep espresso obsidian oceans
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#120905');
  oceanGrad.addColorStop(0.5, '#0B0503');
  oceanGrad.addColorStop(1, '#120905');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  bctx.fillStyle = '#000000';
  bctx.fillRect(0, 0, width, height);

  const projectX = (lon: number) => ((lon + 180) / 360) * width;
  const projectY = (lat: number) => ((90 - lat) / 180) * height;

  // Fine graticule lines
  ctx.strokeStyle = 'rgba(216, 179, 132, 0.08)';
  ctx.lineWidth = Math.max(1, width / 1400);
  for (let lon = -150; lon <= 150; lon += 30) {
    ctx.beginPath();
    ctx.moveTo(projectX(lon), 0);
    ctx.lineTo(projectX(lon), height);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    ctx.beginPath();
    ctx.moveTo(0, projectY(lat));
    ctx.lineTo(width, projectY(lat));
    ctx.stroke();
  }

  // Equator highlight
  ctx.strokeStyle = 'rgba(216, 179, 132, 0.18)';
  ctx.beginPath();
  ctx.moveTo(0, projectY(0));
  ctx.lineTo(width, projectY(0));
  ctx.stroke();

  // Landmasses: warm dark roast fill + golden rim coastlines
  for (const poly of CONTINENT_POLYGONS) {
    ctx.beginPath();
    bctx.beginPath();
    poly.forEach(([lon, lat], i) => {
      const x = projectX(lon);
      const y = projectY(lat);
      if (i === 0) {
        ctx.moveTo(x, y);
        bctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
    });
    ctx.closePath();
    bctx.closePath();

    ctx.fillStyle = '#2B180F';
    ctx.fill();
    ctx.strokeStyle = 'rgba(216, 179, 132, 0.72)';
    ctx.lineWidth = Math.max(1.2, width / 950);
    ctx.stroke();

    bctx.fillStyle = '#999999';
    bctx.fill();
  }

  // Soft dot-matrix stipple over landmasses for Awwwards tech feel
  ctx.fillStyle = 'rgba(216, 179, 132, 0.2)';
  const step = Math.max(10, Math.round(width / 120));
  for (let y = step; y < height; y += step) {
    for (let x = step; x < width; x += step) {
      const pixel = bctx.getImageData(x, y, 1, 1).data;
      if (pixel[0] > 40) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

export default function HeroGlobe3D({
  plots,
  screensByPlotId,
}: {
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult>;
}) {
  const { lang, t } = useLanguage();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activePresetId, setActivePresetId] = useState<string>('global');
  const [scrollChapter, setScrollChapter] = useState<0 | 1 | 2>(0);
  const [webglReady, setWebglReady] = useState<boolean>(true);

  const cameraTargetRef = useRef<{
    rx: number;
    ry: number;
    zoomZ: number;
    autoSpin: boolean;
  }>({
    ...getTargetRotationForLatLon(12, 72),
    zoomZ: 5.1,
    autoSpin: true,
  });

  const activePreset = useMemo(
    () => GLOBE_PRESETS.find((p) => p.id === activePresetId) ?? GLOBE_PRESETS[0],
    [activePresetId]
  );

  const counts = useMemo(() => {
    let ready = 0;
    let review = 0;
    let blocked = 0;
    for (const p of plots) {
      const sc = screensByPlotId[p.id];
      if (!sc) continue;
      if (isStatusReady(sc.status)) ready += 1;
      else if (isStatusReview(sc.status)) review += 1;
      else if (isStatusBlocked(sc.status)) blocked += 1;
    }
    return { ready, review, blocked };
  }, [plots, screensByPlotId]);

  function focusPreset(preset: GlobePreset) {
    setActivePresetId(preset.id);
    const target = getTargetRotationForLatLon(preset.lat, preset.lon);
    gsap.to(cameraTargetRef.current, {
      rx: target.rx,
      ry: target.ry,
      zoomZ: preset.zoomZ,
      duration: 1.25,
      ease: 'power3.out',
    });
    cameraTargetRef.current.autoSpin = preset.id === 'global';
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const isMobile = window.innerWidth < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    const initialW = wrapper.clientWidth || window.innerWidth;
    const initialH = window.innerHeight;

    renderer.setPixelRatio(dpr);
    renderer.setSize(initialW, initialH);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, initialW / initialH, 0.1, 100);
    camera.position.set(0, 0, isMobile ? 5.8 : 5.1);

    // Warm roasted-gold & terracotta studio lighting
    const ambientLight = new THREE.AmbientLight('#f7efe5', 0.65);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#ffd9a8', 2.4);
    keyLight.position.set(5, 3, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#d46240', 1.6);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const earthGroup = new THREE.Group();
    const initialRot = getTargetRotationForLatLon(12, 72);
    earthGroup.rotation.set(initialRot.rx, initialRot.ry, 0);
    scene.add(earthGroup);

    const EARTH_R = 1.55;
    const { colorMap, bumpMap } = createProceduralEarthTextures(
      isMobile ? 1024 : 2048,
      isMobile ? 512 : 1024
    );

    const globeGeo = new THREE.SphereGeometry(EARTH_R, isMobile ? 48 : 72, isMobile ? 48 : 72);
    const globeMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.035,
      roughness: 0.62,
      metalness: 0.24,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    earthGroup.add(globeMesh);

    // Custom GLSL Atmospheric Fresnel Rim Shader (mediump precision required for mobile GPUs)
    const atmosGeo = new THREE.SphereGeometry(EARTH_R * 1.13, 48, 48);
    const atmosMat = new THREE.ShaderMaterial({
      uniforms: {
        uGold: { value: new THREE.Color('#D8B384') },
        uTerra: { value: new THREE.Color('#B85032') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform vec3 uGold;
        uniform vec3 uTerra;
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(vViewPosition);
          float rim = pow(0.68 - dot(N, V), 2.8);
          vec3 col = mix(uTerra, uGold, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
          gl_FragColor = vec4(col * 1.4, clamp(rim, 0.0, 0.85));
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    earthGroup.add(atmosMesh);

    // Orbital Gold Meridian Rings & Sentinel Satellite
    const orbitGeo = new THREE.TorusGeometry(EARTH_R * 1.24, 0.0045, 8, 120);
    const orbitMat = new THREE.MeshStandardMaterial({
      color: '#D8B384',
      emissive: '#D8B384',
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.25,
      transparent: true,
      opacity: 0.55,
    });
    const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
    orbitRing.rotation.set(0.55, 0.4, 0.2);
    earthGroup.add(orbitRing);

    const satPivot = new THREE.Group();
    satPivot.rotation.set(0.55, 0.4, 0.2);
    const satMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.045, 0),
      new THREE.MeshStandardMaterial({
        color: '#F7EFE5',
        emissive: '#D8B384',
        emissiveIntensity: 1.6,
        metalness: 0.9,
        roughness: 0.15,
      })
    );
    satMesh.position.set(EARTH_R * 1.24, 0, 0);
    satPivot.add(satMesh);
    earthGroup.add(satPivot);

    // Plot & EU Port Beacons (raycasted interactables)
    const interactables: THREE.Mesh[] = [];
    const pulseRings: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    const beaconGeo = new THREE.SphereGeometry(0.036, 16, 16);
    const ringGeo = new THREE.RingGeometry(0.048, 0.068, 24);

    function addBeacon(
      presetId: string,
      lat: number,
      lon: number,
      colorHex: string,
      emissiveMult = 1.6
    ) {
      const pos = latLonToVec3(lat, lon, EARTH_R * 1.015);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: emissiveMult,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(beaconGeo, mat);
      mesh.position.copy(pos);
      mesh.userData = { presetId };
      earthGroup.add(mesh);
      interactables.push(mesh);

      const rMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const rMesh = new THREE.Mesh(ringGeo, rMat);
      rMesh.position.copy(latLonToVec3(lat, lon, EARTH_R * 1.02));
      rMesh.lookAt(latLonToVec3(lat, lon, EARTH_R * 2));
      earthGroup.add(rMesh);
      pulseRings.push({ mesh: rMesh, phase: Math.random() * Math.PI * 2 });
    }

    const r01Color = getStatusStyle(screensByPlotId['R01']?.status ?? 'red').mapHex;
    const c01Color = getStatusStyle(screensByPlotId['C-01']?.status ?? 'green').mapHex;
    const k01Color = getStatusStyle(screensByPlotId['K-01']?.status ?? 'green').mapHex;

    addBeacon('R01', -5.3019, 104.0673, r01Color, 2.2);
    addBeacon('C-01', -8.2312, 115.3245, c01Color, 1.9);
    addBeacon('K-01', -2.548, 120.342, k01Color, 1.9);
    addBeacon('eu', 53.5511, 9.9937, '#D8B384', 1.7);
    addBeacon('eu', 51.2194, 4.4025, '#D8B384', 1.7);

    // Elevated 3D Cubic Bezier Trade Arcs + Animated Data Packets
    const packets: Array<{
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      t: number;
      speed: number;
      maxT: number;
    }> = [];

    function createTradeArc(
      fromLat: number,
      fromLon: number,
      toLat: number,
      toLon: number,
      colorHex: string,
      maxT = 1.0
    ) {
      const start = latLonToVec3(fromLat, fromLon, EARTH_R * 1.015);
      const end = latLonToVec3(toLat, toLon, EARTH_R * 1.015);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const arcHeight = EARTH_R * (1.28 + start.distanceTo(end) * 0.24);
      mid.normalize().multiplyScalar(arcHeight);

      const fullCurve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const pts = fullCurve.getPoints(48);
      const slicedPts = pts.slice(0, Math.max(8, Math.floor(pts.length * maxT)));
      const partialCurve = new THREE.CatmullRomCurve3(slicedPts);

      const tubeGeo = new THREE.TubeGeometry(partialCurve, 40, 0.0085, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: maxT < 1 ? 0.85 : 0.72,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      earthGroup.add(tubeMesh);

      const packetMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
      );
      earthGroup.add(packetMesh);
      packets.push({
        mesh: packetMesh,
        curve: fullCurve,
        t: Math.random(),
        speed: maxT < 1 ? 0.28 : 0.22,
        maxT,
      });
    }

    // Kintamani Coffee -> Hamburg (Ready)
    createTradeArc(-8.2312, 115.3245, 53.5511, 9.9937, c01Color, 1.0);
    // Luwu Cocoa -> Antwerp (Ready)
    createTradeArc(-2.548, 120.342, 51.2194, 4.4025, k01Color, 1.0);
    // Lampung R01 -> Rotterdam (Halted mid-flight at 38%!)
    createTradeArc(-5.3019, 104.0673, 51.9244, 4.4777, r01Color, 0.42);

    // Atmospheric Champagne-Gold Particle Field
    const starCount = isMobile ? 260 : 750;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const r = 4.2 + Math.random() * 7.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#D8B384',
      size: 0.028,
      transparent: true,
      opacity: 0.55,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Desktop HDR Post-Processing (EffectComposer + UnrealBloom + OutputPass)
    let composer: EffectComposer | null = null;
    if (!isMobile) {
      const hdrTarget = new THREE.WebGLRenderTarget(initialW, initialH, {
        type: THREE.HalfFloatType,
      });
      composer = new EffectComposer(renderer, hdrTarget);
      composer.setPixelRatio(dpr);
      composer.setSize(initialW, initialH);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(
        new UnrealBloomPass(new THREE.Vector2(initialW, initialH), 0.42, 0.45, 0.8)
      );
      composer.addPass(new OutputPass());
    }

    // Pointer Drag Orbit + Click Raycast
    let dragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPointer = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function onPointerDown(e: PointerEvent) {
      dragging = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastPointer = { x: e.clientX, y: e.clientY };
      cameraTargetRef.current.autoSpin = false;
    }

    function onPointerMove(e: PointerEvent) {
      if (!dragging) return;
      const dx = e.clientX - lastPointer.x;
      const dy = e.clientY - lastPointer.y;
      lastPointer = { x: e.clientX, y: e.clientY };
      cameraTargetRef.current.ry += dx * 0.0065;
      cameraTargetRef.current.rx = THREE.MathUtils.clamp(
        cameraTargetRef.current.rx + dy * 0.005,
        -1.15,
        1.15
      );
    }

    function onPointerUp(e: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved < 6) {
        const rect = canvas!.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactables, false);
        const hitPresetId = hits[0]?.object?.userData?.presetId;
        if (typeof hitPresetId === 'string') {
          const found = GLOBE_PRESETS.find((p) => p.id === hitPresetId);
          if (found) focusPreset(found);
        }
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // GSAP ScrollTrigger 3-Chapter Narrative
    gsap.registerPlugin(ScrollTrigger);
    const st = ScrollTrigger.create({
      trigger: wrapper,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.9,
      onUpdate: (self) => {
        const p = self.progress;
        if (p < 0.34) {
          setScrollChapter(0);
        } else if (p < 0.68) {
          setScrollChapter(1);
          if (!dragging) {
            const indo = getTargetRotationForLatLon(-4.5, 112);
            cameraTargetRef.current.rx = indo.rx;
            cameraTargetRef.current.ry = indo.ry;
            cameraTargetRef.current.zoomZ = isMobile ? 4.4 : 3.65;
          }
        } else {
          setScrollChapter(2);
          if (!dragging) {
            const r01 = getTargetRotationForLatLon(-5.3, 104);
            cameraTargetRef.current.rx = r01.rx;
            cameraTargetRef.current.ry = r01.ry;
            cameraTargetRef.current.zoomZ = isMobile ? 4.1 : 3.35;
          }
        }
      },
    });

    function onResize() {
      if (!wrapper) return;
      const w = wrapper.clientWidth || window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    }
    window.addEventListener('resize', onResize);

    // Framerate-independent animation loop
    const clock = new THREE.Clock();
    let rafId = 0;

    function tick() {
      rafId = requestAnimationFrame(tick);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const lerpFactor = prefersReducedMotion ? 1 : 1 - Math.pow(1 - 0.08, delta * 60);

      if (cameraTargetRef.current.autoSpin && !dragging && !prefersReducedMotion) {
        cameraTargetRef.current.ry += delta * 0.11;
      }

      earthGroup.rotation.x = THREE.MathUtils.lerp(
        earthGroup.rotation.x,
        cameraTargetRef.current.rx,
        lerpFactor
      );
      earthGroup.rotation.y = THREE.MathUtils.lerp(
        earthGroup.rotation.y,
        cameraTargetRef.current.ry,
        lerpFactor
      );

      const mobileZoomBias = isMobile ? 0.65 : 0;
      const targetZ = cameraTargetRef.current.zoomZ + mobileZoomBias;
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, lerpFactor);
      camera.position.x = 0;
      camera.position.y = 0;

      // Center globe in right viewport half on desktop, and upper half on mobile
      const nowMobile = window.innerWidth < 900;
      const targetGroupX = nowMobile ? 0 : 0.9;
      const targetGroupY = nowMobile ? 0.58 : 0.04;
      earthGroup.position.x = THREE.MathUtils.lerp(earthGroup.position.x, targetGroupX, lerpFactor);
      earthGroup.position.y = THREE.MathUtils.lerp(earthGroup.position.y, targetGroupY, lerpFactor);

      satPivot.rotation.y += delta * 0.48;
      stars.rotation.y -= delta * 0.018;

      for (const ring of pulseRings) {
        const s = 1 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.8 + ring.phase));
        ring.mesh.scale.set(s, s, s);
      }

      for (const pkt of packets) {
        pkt.t = (pkt.t + delta * pkt.speed) % pkt.maxT;
        pkt.mesh.position.copy(pkt.curve.getPointAt(pkt.t));
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    }

    tick();

    return () => {
      cancelAnimationFrame(rafId);
      st.kill();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      colorMap.dispose();
      bumpMap.dispose();
      envTex.dispose();
      pmrem.dispose();
      earthGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      starGeo.dispose();
      starMat.dispose();
      composer?.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedScreen = activePreset.plotId ? screensByPlotId[activePreset.plotId] : undefined;
  const selectedStatus: PlotStatus = selectedScreen?.status ?? 'green';
  const statusStyle = getStatusStyle(selectedStatus);

  const chapterHeading =
    scrollChapter === 0
      ? { top: t('heroTitleTop'), gold: t('heroTitleGold') }
      : scrollChapter === 1
      ? {
          top: lang === 'id' ? 'Setiap Biji Kopi & Kakao' : 'From Smallholder GPS',
          gold: lang === 'id' ? 'Dipindai Satelit 2020' : 'To Open Satellite Proof.',
        }
      : {
          top: lang === 'id' ? 'Satu Lahan Bermasalah' : 'One Blocked Plot',
          gold: lang === 'id' ? 'Menahan Seluruh Lot.' : 'Halts the Entire Lot.',
        };

  return (
    <section ref={wrapperRef} className={styles.scrollTrack} aria-label="Interactive 3D Origin Globe">
      <div className={styles.stickyStage}>
        {webglReady ? (
          <canvas ref={canvasRef} className={styles.webglCanvas} />
        ) : (
          <div className={styles.webglFallback} />
        )}

        <div className={styles.hudOverlay}>
          {/* Top bar: origin switcher pills */}
          <div className={styles.topPills}>
            {GLOBE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => focusPreset(preset)}
                className={`${styles.presetPill} ${
                  activePreset.id === preset.id ? styles.presetPillActive : ''
                }`}
              >
                {lang === 'id' ? preset.labelId : preset.labelEn}
              </button>
            ))}
          </div>

          <div className={styles.stageGrid}>
            {/* Editorial Copy + CTAs */}
            <div className={styles.copyCard}>
              <div className={styles.kickerRow}>
                <span className={styles.teamBadge}>TEAM TERRATRACE · UII GRAND FINAL</span>
                <span className={styles.chapterIndicator}>
                  0{scrollChapter + 1} / 03
                </span>
              </div>

              <h1 className={styles.title}>
                {chapterHeading.top}
                <span className={styles.titleGold}>{chapterHeading.gold}</span>
              </h1>

              <p className={styles.lead}>{t('heroLead')}</p>

              <div className={styles.deadlinePill}>
                <strong>30 Dec 2026</strong>
                <span>{t('heroDeadlineNote')}</span>
              </div>

              <div className={styles.ctaRow}>
                <Link href="/login" className={styles.primaryCta}>
                  {t('ctaWorkspace')} &rarr;
                </Link>
                <Link href="/explore" className={styles.secondaryCta}>
                  {t('ctaExplorer')}
                </Link>
                <Link href="/passport/LOT-KINTAMANI-01" className={styles.ghostCta}>
                  {t('ctaPassport')}
                </Link>
              </div>

              <div className={styles.statsBar}>
                <div className={styles.statCell}>
                  <strong>{plots.length}</strong>
                  <span>{lang === 'id' ? 'Lahan' : 'Plots'}</span>
                </div>
                <div className={styles.statCell}>
                  <strong style={{ color: '#4ADE80' }}>{counts.ready}</strong>
                  <span>{lang === 'id' ? 'Siap' : 'Ready'}</span>
                </div>
                <div className={styles.statCell}>
                  <strong style={{ color: '#FBBF24' }}>{counts.review}</strong>
                  <span>{lang === 'id' ? 'Tinjau' : 'Review'}</span>
                </div>
                <div className={styles.statCell}>
                  <strong style={{ color: '#F87171' }}>{counts.blocked}</strong>
                  <span>{lang === 'id' ? 'Blokir' : 'Blocked'}</span>
                </div>
              </div>
            </div>

            {/* Right / Bottom Telemetry Focus Card */}
            <div className={styles.rightSpacer}>
              <div className={styles.telemetryBox}>
                <div className={styles.telemetryHead}>
                  <span className={styles.dragHint}>
                    {lang === 'id'
                      ? 'Seret bola dunia 3D · Ketuk suar'
                      : 'Drag 3D Earth · Click beacons'}
                  </span>
                  {activePreset.kind === 'plot' && (
                    <span
                      className={styles.statusChip}
                      style={{
                        color: statusStyle.colorHex,
                        backgroundColor: statusStyle.bgHex,
                        borderColor: statusStyle.borderHex,
                      }}
                    >
                      {statusStyle.symbol} {getStatusLabelByLang(selectedStatus, lang)}
                    </span>
                  )}
                </div>
                <div className={styles.telemetryTitle}>
                  {lang === 'id' ? activePreset.titleId : activePreset.titleEn}
                </div>
                <p className={styles.telemetryDesc}>
                  {lang === 'id' ? activePreset.subtitleId : activePreset.subtitleEn}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
