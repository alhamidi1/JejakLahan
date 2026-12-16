'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useLanguage } from '@/components/LanguageProvider';
import { getStatusLabelByLang, getStatusStyle } from '@/lib/format/status';
import type { PlotStatus } from '@/lib/rules/types';
import styles from './PlotDiorama3D.module.css';

type DioramaPlotKey = 'R01' | 'C-01';

function terrainHeight(x: number, z: number): number {
  const ridge = Math.sin(x * 0.72 + 0.5) * Math.cos(z * 0.65) * 0.48;
  const micro = Math.sin(x * 1.9 - z * 1.4) * 0.14;
  const slope = (x * 0.08 - z * 0.06);
  return Math.max(-0.25, ridge + micro + slope + 0.35);
}

function isInsideClearing(x: number, z: number): boolean {
  // Irregular clearing footprint inside the R01 plot boundary
  const dx = (x - 0.15) / 1.38;
  const dz = (z + 0.1) / 1.15;
  const warp = 0.22 * Math.sin(x * 2.1 + z * 1.7);
  return dx * dx + dz * dz + warp < 1.0;
}

export default function PlotDiorama3D() {
  const { lang } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [plotKey, setPlotKey] = useState<DioramaPlotKey>('R01');
  const [timeline, setTimeline] = useState<number>(0.78); // 0 = Jun 2021, 1 = Jul 2025
  const [autoPlay, setAutoPlay] = useState<boolean>(true);
  const [webglOk, setWebglOk] = useState<boolean>(true);

  const stateRef = useRef({
    plotKey: 'R01' as DioramaPlotKey,
    timeline: 0.78,
    autoPlay: true,
    rotY: -0.58,
    rotX: 0.44,
    targetRotY: -0.58,
    targetRotX: 0.44,
  });

  stateRef.current.plotKey = plotKey;
  stateRef.current.timeline = timeline;
  stateRef.current.autoPlay = autoPlay;

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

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
      setWebglOk(false);
      return;
    }

    const isMobile = window.innerWidth < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    const width = stage.clientWidth || 720;
    const height = stage.clientHeight || 420;

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, isMobile ? 4.4 : 3.9, isMobile ? 7.6 : 6.5);
    camera.lookAt(0, 0.25, 0);

    // Warm golden-hour studio lights
    scene.add(new THREE.AmbientLight('#f7efe5', 0.65));
    const sun = new THREE.DirectionalLight('#ffd7a1', 2.2);
    sun.position.set(6, 9, 5);
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#c45d3a', 1.4);
    rim.position.set(-6, 3, -5);
    scene.add(rim);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Procedural Volcanic Highland Terrain Mesh
    const SIZE = 4.8;
    const SEGS = isMobile ? 36 : 60;
    const terrainGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const vertexCount = posAttr.count;
    const colors = new Float32Array(vertexCount * 3);
    const inClearingFlags = new Uint8Array(vertexCount);

    for (let i = 0; i < vertexCount; i += 1) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = terrainHeight(vx, vz);
      posAttr.setY(i, vy);
      inClearingFlags[i] = isInsideClearing(vx, vz) ? 1 : 0;
    }
    terrainGeo.computeVertexNormals();
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.08,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    rootGroup.add(terrainMesh);

    // Volcanic geological pedestal slab underneath
    const baseGeo = new THREE.BoxGeometry(SIZE * 0.995, 0.58, SIZE * 0.995);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1A0F0A',
      roughness: 0.72,
      metalness: 0.25,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.32;
    rootGroup.add(baseMesh);

    // Subtle golden wireframe contour overlay
    const wireGeo = new THREE.WireframeGeometry(terrainGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: '#D8B384',
      transparent: true,
      opacity: 0.08,
    });
    const wireLines = new THREE.LineSegments(wireGeo, wireMat);
    wireLines.position.y = 0.012;
    rootGroup.add(wireLines);

    // 2. Glowing EUDR Plot Boundary Fence + 4 Corner Stakes
    const boundPts: THREE.Vector3[] = [];
    const halfPlot = 1.65;
    const stepsPerEdge = 16;
    const corners: Array<[number, number]> = [
      [-halfPlot, -halfPlot],
      [halfPlot, -halfPlot],
      [halfPlot, halfPlot],
      [-halfPlot, halfPlot],
    ];
    for (let c = 0; c < 4; c += 1) {
      const [x1, z1] = corners[c];
      const [x2, z2] = corners[(c + 1) % 4];
      for (let s = 0; s < stepsPerEdge; s += 1) {
        const frac = s / stepsPerEdge;
        const px = x1 + (x2 - x1) * frac;
        const pz = z1 + (z2 - z1) * frac;
        boundPts.push(new THREE.Vector3(px, terrainHeight(px, pz) + 0.07, pz));
      }
    }
    const fenceGeo = new THREE.BufferGeometry().setFromPoints(boundPts);
    const fenceMat = new THREE.LineBasicMaterial({ color: '#D8B384' });
    const fenceLoop = new THREE.LineLoop(fenceGeo, fenceMat);
    rootGroup.add(fenceLoop);

    const stakeGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8);
    const stakeMat = new THREE.MeshStandardMaterial({
      color: '#D8B384',
      emissive: '#D8B384',
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.2,
    });
    for (const [cx, cz] of corners) {
      const stake = new THREE.Mesh(stakeGeo, stakeMat);
      stake.position.set(cx, terrainHeight(cx, cz) + 0.18, cz);
      rootGroup.add(stake);
    }

    // 3. Instanced 3D Rainforest & Shade-Coffee Canopy Trees (1 draw call!)
    const TREE_COUNT = isMobile ? 115 : 220;
    const treeGeo = new THREE.ConeGeometry(0.145, 0.46, 6);
    treeGeo.translate(0, 0.23, 0);
    const treeMat = new THREE.MeshStandardMaterial({
      color: '#2A7B52',
      roughness: 0.72,
      metalness: 0.06,
    });
    const treeInstanced = new THREE.InstancedMesh(treeGeo, treeMat, TREE_COUNT);
    rootGroup.add(treeInstanced);

    interface TreeRecord {
      x: number;
      y: number;
      z: number;
      baseScale: number;
      rotY: number;
      inClearing: boolean;
      clearThreshold: number;
    }

    const trees: TreeRecord[] = [];
    // Deterministic seeded scatter so SSR/hydration & re-renders look consistent
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < TREE_COUNT; i += 1) {
      const tx = (rand() - 0.5) * (SIZE - 0.55);
      const tz = (rand() - 0.5) * (SIZE - 0.55);
      const ty = terrainHeight(tx, tz);
      const inClear = isInsideClearing(tx, tz);
      trees.push({
        x: tx,
        y: ty,
        z: tz,
        baseScale: 0.72 + rand() * 0.65,
        rotY: rand() * Math.PI * 2,
        inClearing: inClear,
        clearThreshold: 0.15 + rand() * 0.65,
      });
    }

    // 4. Orbital Sentinel Satellite + GLSL Volumetric Laser Scan Curtain
    const satGroup = new THREE.Group();
    const satBody = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: '#F7EFE5',
        emissive: '#D8B384',
        emissiveIntensity: 1.3,
        metalness: 0.9,
        roughness: 0.2,
      })
    );
    const wingGeo = new THREE.BoxGeometry(0.62, 0.025, 0.16);
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#D8B384',
      emissive: '#8A5A2B',
      emissiveIntensity: 0.45,
      metalness: 0.9,
      roughness: 0.25,
    });
    const wings = new THREE.Mesh(wingGeo, wingMat);
    satGroup.add(satBody, wings);
    satGroup.position.set(0, 2.35, 0);
    rootGroup.add(satGroup);

    const beamGeo = new THREE.PlaneGeometry(SIZE * 0.95, 2.55);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#D8B384') },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform vec3 uColor;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
          float pulse = 0.72 + 0.28 * sin(vUv.y * 22.0 - uTime * 5.0);
          float alpha = vert * edge * pulse * 0.42;
          gl_FragColor = vec4(uColor * 1.4, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, 1.15, 0);
    rootGroup.add(beamMesh);

    // Drag-to-orbit pointer controls (touch-action: pan-y preserves mobile scroll!)
    let dragging = false;
    let lastPtr = { x: 0, y: 0 };

    function onPointerDown(e: PointerEvent) {
      dragging = true;
      lastPtr = { x: e.clientX, y: e.clientY };
    }
    function onPointerMove(e: PointerEvent) {
      if (!dragging) return;
      const dx = e.clientX - lastPtr.x;
      const dy = e.clientY - lastPtr.y;
      lastPtr = { x: e.clientX, y: e.clientY };
      stateRef.current.targetRotY += dx * 0.008;
      stateRef.current.targetRotX = THREE.MathUtils.clamp(
        stateRef.current.targetRotX + dy * 0.005,
        0.18,
        0.88
      );
    }
    function onPointerUp() {
      dragging = false;
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    function onResize() {
      if (!stage) return;
      const w = stage.clientWidth || 720;
      const h = stage.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener('resize', onResize);

    // Helper objects allocated ONCE outside render loop
    const dummy = new THREE.Object3D();
    const lushColor = new THREE.Color('#1E5238');
    const peakColor = new THREE.Color('#2E6E49');
    const soilColor = new THREE.Color('#8F3D27');
    const crimsonColor = new THREE.Color('#F87171');
    const goldColor = new THREE.Color('#D8B384');
    const greenBeamColor = new THREE.Color('#34D399');
    const tempColor = new THREE.Color();

    const clock = new THREE.Clock();
    let rafId = 0;

    function updateSceneMorph(clearProgress: number, isBlockedPlot: boolean) {
      const colAttr = terrainGeo.attributes.color as THREE.BufferAttribute;
      const effClear = isBlockedPlot ? clearProgress : 0;

      for (let i = 0; i < vertexCount; i += 1) {
        const y = posAttr.getY(i);
        tempColor.copy(lushColor).lerp(peakColor, THREE.MathUtils.clamp(y * 1.1, 0, 1));
        if (inClearingFlags[i] === 1 && effClear > 0.01) {
          tempColor.lerp(soilColor, effClear * 0.92);
        }
        colAttr.setXYZ(i, tempColor.r, tempColor.g, tempColor.b);
      }
      colAttr.needsUpdate = true;

      for (let i = 0; i < trees.length; i += 1) {
        const tr = trees[i];
        let s = tr.baseScale;
        if (isBlockedPlot && tr.inClearing) {
          const lossAmt = THREE.MathUtils.clamp(
            (effClear - tr.clearThreshold * 0.6) / 0.35,
            0,
            1
          );
          s = tr.baseScale * (1 - lossAmt * 0.96);
        }
        dummy.position.set(tr.x, tr.y - (s < 0.12 ? 0.12 : 0.02), tr.z);
        dummy.rotation.set(0, tr.rotY, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        treeInstanced.setMatrixAt(i, dummy.matrix);
      }
      treeInstanced.instanceMatrix.needsUpdate = true;

      // Update fence & laser colors based on whether R1 clearing is active
      if (isBlockedPlot && effClear > 0.32) {
        fenceMat.color.copy(crimsonColor);
        beamMat.uniforms.uColor.value.copy(crimsonColor);
      } else if (!isBlockedPlot) {
        fenceMat.color.copy(greenBeamColor);
        beamMat.uniforms.uColor.value.copy(greenBeamColor);
      } else {
        fenceMat.color.copy(goldColor);
        beamMat.uniforms.uColor.value.copy(goldColor);
      }
    }

    function tick() {
      rafId = requestAnimationFrame(tick);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const lerpFactor = prefersReducedMotion ? 1 : 1 - Math.pow(1 - 0.08, delta * 60);

      if (!dragging && !prefersReducedMotion) {
        stateRef.current.targetRotY += delta * 0.14;
      }

      stateRef.current.rotY = THREE.MathUtils.lerp(
        stateRef.current.rotY,
        stateRef.current.targetRotY,
        lerpFactor
      );
      stateRef.current.rotX = THREE.MathUtils.lerp(
        stateRef.current.rotX,
        stateRef.current.targetRotX,
        lerpFactor
      );

      rootGroup.rotation.y = stateRef.current.rotY;
      rootGroup.rotation.x = stateRef.current.rotX * 0.35;

      // Sweep satellite & volumetric scan plane back and forth across plot
      const scanZ = Math.sin(elapsed * 0.9) * (SIZE * 0.38);
      satGroup.position.z = scanZ;
      satGroup.rotation.y = elapsed * 0.6;
      beamMesh.position.z = scanZ;
      beamMat.uniforms.uTime.value = elapsed;

      const activeClear =
        stateRef.current.autoPlay && !prefersReducedMotion
          ? 0.5 + 0.5 * Math.sin(elapsed * 0.65 - 0.4)
          : stateRef.current.timeline;

      updateSceneMorph(activeClear, stateRef.current.plotKey === 'R01');
      renderer.render(scene, camera);
    }

    tick();

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      envTex.dispose();
      pmrem.dispose();
      rootGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      fenceGeo.dispose();
      fenceMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      renderer.dispose();
    };
  }, []);

  const isR01 = plotKey === 'R01';
  const displayedYear = Math.round(2021 + timeline * 4);
  const lossHa = isR01 ? (timeline * 2.14).toFixed(2) : '0.00';
  const canopyPct = isR01 ? Math.round(96 - timeline * 48) : 94;
  const activeStatus: PlotStatus = isR01 && timeline > 0.32 ? 'red' : 'green';
  const statusStyle = getStatusStyle(activeStatus);

  return (
    <div className={styles.card}>
      <div className={styles.topRow}>
        <div className={styles.plotTabs} role="tablist" aria-label="3D Highland Diorama Plot">
          <button
            type="button"
            role="tab"
            aria-selected={isR01}
            onClick={() => {
              setPlotKey('R01');
              setAutoPlay(false);
              setTimeline(0.85);
            }}
            className={`${styles.tabBtn} ${isR01 ? styles.tabBtnActive : ''}`}
          >
            R01 · Lampung Barat (4.89 ha · R1 Clearing)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isR01}
            onClick={() => {
              setPlotKey('C-01');
              setAutoPlay(false);
              setTimeline(1);
            }}
            className={`${styles.tabBtn} ${!isR01 ? styles.tabBtnActive : ''}`}
          >
            C-01 · Kintamani Coffee (2.40 ha · Intact Canopy)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAutoPlay((v) => !v)}
          className={styles.playBtn}
        >
          {autoPlay
            ? lang === 'id'
              ? 'Jeda Pindai Otomatis'
              : 'Pause Auto-Scan'
            : lang === 'id'
            ? 'Putar Pindai Otomatis'
            : 'Play Auto-Scan'}
        </button>
      </div>

      <div ref={stageRef} className={styles.stage}>
        {webglOk ? (
          <canvas ref={canvasRef} className={styles.canvas} />
        ) : (
          <div className={styles.fallback} />
        )}

        <div className={styles.hudTop}>
          <span className={styles.orbitHint}>
            {lang === 'id' ? 'Seret untuk memutar 3D' : 'Drag to orbit 3D ridge'}
          </span>
          <span
            className={styles.statusPill}
            style={{
              color: statusStyle.colorHex,
              backgroundColor: statusStyle.bgHex,
              borderColor: statusStyle.borderHex,
            }}
          >
            {statusStyle.symbol} {getStatusLabelByLang(activeStatus, lang)}
          </span>
        </div>

        <div className={styles.hudBottom}>
          <div className={styles.metric}>
            <span>Year</span>
            <strong>{autoPlay ? '2021 ↔ 2025' : displayedYear}</strong>
          </div>
          <div className={styles.metric}>
            <span>Canopy Cover</span>
            <strong>{autoPlay && isR01 ? '96% → 48%' : `${canopyPct}%`}</strong>
          </div>
          <div className={styles.metric}>
            <span>Post-2020 Loss (R1)</span>
            <strong style={{ color: isR01 ? '#F87171' : '#4ADE80' }}>
              {autoPlay && isR01 ? '0.00 → 2.14 ha' : `${lossHa} ha`}
            </strong>
          </div>
        </div>
      </div>

      <div className={styles.scrubberRow}>
        <span className={styles.yearTag}>Jun 2021 (Baseline)</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={timeline}
          onChange={(e) => {
            setAutoPlay(false);
            setTimeline(Number(e.target.value));
          }}
          aria-label="Scrub 3D forest canopy timeline from 2021 to 2025"
          className={styles.slider}
        />
        <span className={styles.yearTag}>Jul 2025 (Latest)</span>
      </div>
    </div>
  );
}
