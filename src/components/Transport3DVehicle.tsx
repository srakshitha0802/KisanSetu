import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { VehicleType } from '../types/mandi';

interface Transport3DVehicleProps {
  vehicleType: VehicleType | string;
  occupiedKg: number;
  totalCapacityKg: number;
  originLabel?: string;
  destinationLabel?: string;
}

function createAfterDraw(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const isGl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  return (fn: () => void, cancelled: () => boolean) => {
    if (isGl2) {
      const sync = (gl as WebGL2RenderingContext).fenceSync(
        (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
        0
      );
      if (sync) {
        gl.flush();
        const poll = () => {
          if (cancelled()) {
            (gl as WebGL2RenderingContext).deleteSync(sync);
            return;
          }
          const status = (gl as WebGL2RenderingContext).clientWaitSync(sync, 0, 0);
          if (status === (gl as WebGL2RenderingContext).TIMEOUT_EXPIRED) {
            window.setTimeout(poll, 16);
          } else {
            (gl as WebGL2RenderingContext).deleteSync(sync);
            window.setTimeout(fn, 18);
          }
        };
        window.setTimeout(poll, 18);
        return;
      }
    }
    gl.finish();
    window.setTimeout(() => {
      if (!cancelled()) fn();
    }, 34);
  };
}

export const Transport3DVehicle: React.FC<Transport3DVehicleProps> = ({
  vehicleType,
  occupiedKg,
  totalCapacityKg,
  originLabel,
  destinationLabel,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const fillRatio = Math.max(0, Math.min(1, totalCapacityKg > 0 ? occupiedKg / totalCapacityKg : 0));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(glRendererName);

    const width = Math.max(240, container.clientWidth || 340);
    const height = Math.max(170, container.clientHeight || 200);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(3.5, 1.85, 3.8);
    camera.lookAt(0, 0.55, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xfffbeb, 0x292524, 0.85));
    const sun = new THREE.DirectionalLight(0xfff7ed, 2.0);
    sun.position.set(4.5, 6.2, 3.4);
    scene.add(sun);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const vt = String(vehicleType || '').toLowerCase();
    const isHeavy = vt.includes('medium') || vt.includes('large') || vt.includes('truck');
    const isMini = vt.includes('mini') || vt.includes('ace');
    const bedLength = isHeavy ? 2.45 : isMini ? 1.55 : 1.95;
    const cabColorHex = isHeavy ? 0xf5f5f4 : isMini ? 0xf59e0b : 0x0f766e;

    const cabMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cabColorHex, roughness: 0.34, metalness: 0.38 })
    );
    const chassisMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.72, metalness: 0.45 })
    );
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e293b,
        roughness: 0.12,
        metalness: 0.1,
        reflectivity: 0.9,
      })
    );
    const bedWoodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82, metalness: 0.08 })
    );
    const railSteelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.45, metalness: 0.65 })
    );
    const tireMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9, metalness: 0.05 })
    );
    const rimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.28, metalness: 0.82 })
    );
    const headlightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );
    const crateGreenMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68, metalness: 0.05 })
    );
    const crateRedMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65, metalness: 0.05 })
    );
    const crateAmberMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65, metalness: 0.05 })
    );

    // Grounded road base & soft contact shadow
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.92, metalness: 0.02 })
    );
    const road = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.7, 2.8, 0.08, 40)), roadMat);
    road.position.y = -0.04;
    scene.add(road);

    const laneDashMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7 })
    );
    for (let i = -2; i <= 2; i++) {
      const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.01, 0.07)), laneDashMat);
      dash.position.set(i * 0.9, 0.005, 0);
      scene.add(dash);
    }

    const truckRoot = new THREE.Group();
    scene.add(truckRoot);

    const chassisLength = bedLength + 1.15;
    const bodyGroup = new THREE.Group();
    truckRoot.add(bodyGroup);

    // Steel chassis frame
    const chassis = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(chassisLength, 0.16, 1.05)),
      chassisMat
    );
    chassis.position.set(0, 0.34, 0);
    bodyGroup.add(chassis);

    // Front bumper
    const bumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.16, 1.24)), railSteelMat);
    bumper.position.set(chassisLength / 2 + 0.04, 0.32, 0);
    bodyGroup.add(bumper);

    // Truck Cabin
    const cabX = chassisLength / 2 - 0.5;
    const cabHeight = isHeavy ? 1.12 : 0.94;
    const cab = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.98, cabHeight, 1.2)),
      cabMat
    );
    cab.position.set(cabX, 0.42 + cabHeight / 2, 0);
    bodyGroup.add(cab);

    // Windshield
    const windshield = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, cabHeight * 0.44, 1.04)),
      glassMat
    );
    windshield.position.set(cabX + 0.49, 0.42 + cabHeight * 0.66, 0);
    bodyGroup.add(windshield);

    // Side windows
    const sideWinL = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.54, cabHeight * 0.4, 0.04)),
      glassMat
    );
    sideWinL.position.set(cabX + 0.12, 0.42 + cabHeight * 0.66, 0.605);
    bodyGroup.add(sideWinL);

    const sideWinR = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.54, cabHeight * 0.4, 0.04)),
      glassMat
    );
    sideWinR.position.set(cabX + 0.12, 0.42 + cabHeight * 0.66, -0.605);
    bodyGroup.add(sideWinR);

    // Radiator Grille & Headlights
    const grille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.24, 0.72)), railSteelMat);
    grille.position.set(cabX + 0.49, 0.56, 0);
    bodyGroup.add(grille);

    const hlLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.12, 0.18)), headlightMat);
    hlLeft.position.set(cabX + 0.49, 0.55, 0.46);
    bodyGroup.add(hlLeft);

    const hlRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.12, 0.18)), headlightMat);
    hlRight.position.set(cabX + 0.49, 0.55, -0.46);
    bodyGroup.add(hlRight);

    // Cargo Bed Floor & Side Panels
    const bedX = -0.52;
    const bedFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bedLength, 0.12, 1.24)),
      bedWoodMat
    );
    bedFloor.position.set(bedX, 0.48, 0);
    bodyGroup.add(bedFloor);

    const sideWallH = isHeavy ? 0.64 : 0.46;
    const wallLeft = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bedLength, sideWallH, 0.07)),
      bedWoodMat
    );
    wallLeft.position.set(bedX, 0.54 + sideWallH / 2, 0.585);
    bodyGroup.add(wallLeft);

    const wallRight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bedLength, sideWallH, 0.07)),
      bedWoodMat
    );
    wallRight.position.set(bedX, 0.54 + sideWallH / 2, -0.585);
    bodyGroup.add(wallRight);

    const wallBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.07, sideWallH, 1.24)),
      bedWoodMat
    );
    wallBack.position.set(bedX - bedLength / 2 + 0.035, 0.54 + sideWallH / 2, 0);
    bodyGroup.add(wallBack);

    // Dynamic Agricultural Produce Crates showing occupied cargo vs open space
    const maxCols = isHeavy ? 5 : isMini ? 3 : 4;
    const totalCrateSlots = maxCols * 2 * 2;
    const filledSlots = Math.round(totalCrateSlots * fillRatio);
    const crateGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.46));
    const crateMats = [crateRedMat, crateGreenMat, crateAmberMat];

    let slotIdx = 0;
    for (let layer = 0; layer < 2; layer++) {
      for (let col = 0; col < maxCols; col++) {
        for (let row = 0; row < 2; row++) {
          if (slotIdx < filledSlots) {
            const crate = new THREE.Mesh(crateGeo, crateMats[(col + layer + row) % crateMats.length]);
            const xOff = bedX + bedLength / 2 - 0.28 - col * 0.42;
            const zOff = row === 0 ? -0.26 : 0.26;
            const yOff = 0.67 + layer * 0.26;
            crate.position.set(xOff, yOff, zOff);
            bodyGroup.add(crate);
          }
          slotIdx++;
        }
      }
    }

    // Wheels (4 or 6 for heavy truck)
    const wheels: THREE.Group[] = [];
    const wheelRadius = isHeavy ? 0.31 : 0.26;
    const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.2, 22));
    tireGeo.rotateX(Math.PI / 2);
    const rimGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius * 0.55, wheelRadius * 0.55, 0.22, 16));
    rimGeo.rotateX(Math.PI / 2);

    const axleXs = isHeavy
      ? [cabX - 0.05, bedX - 0.35, bedX - 0.98]
      : [cabX - 0.05, bedX - bedLength * 0.28];

    for (const ax of axleXs) {
      for (const side of [-0.62, 0.62]) {
        const wGroup = new THREE.Group();
        wGroup.position.set(ax, wheelRadius, side);
        wGroup.add(new THREE.Mesh(tireGeo, tireMat));
        wGroup.add(new THREE.Mesh(rimGeo, rimMat));
        truckRoot.add(wGroup);
        wheels.push(wGroup);
      }
    }

    // Drag-to-orbit inspection
    let orbitAngle = 0.58;
    let isDragging = false;
    let lastX = 0;
    const canvasEl = renderer.domElement;
    canvasEl.style.cursor = 'grab';
    canvasEl.style.touchAction = 'pan-y';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      canvasEl.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      orbitAngle -= (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onPointerUp = () => {
      isDragging = false;
      canvasEl.style.cursor = 'grab';
    };

    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(170, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    let disposed = false;
    const afterDraw = createAfterDraw(gl);
    const clock = new THREE.Clock();

    const tick = () => {
      if (disposed || !renderer) return;
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.getElapsedTime();
      const motion = prefersReducedMotion ? 0 : 1;

      if (!isDragging) {
        orbitAngle += dt * 0.24 * motion;
      }

      const radius = isHeavy ? 5.1 : 4.35;
      camera.position.set(Math.sin(orbitAngle) * radius, 1.85, Math.cos(orbitAngle) * radius);
      camera.lookAt(0, 0.58, 0);

      // Gentle rolling road motion & suspension bounce
      bodyGroup.position.y = Math.sin(t * 5.2) * 0.012 * motion;
      for (const w of wheels) {
        w.rotation.z -= dt * 2.2 * motion;
      }

      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        if (isSoftwareGl) {
          afterDraw(tick, () => disposed);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer?.dispose();
    };
  }, [vehicleType, fillRatio]);

  const freeKg = Math.max(0, totalCapacityKg - occupiedKg);

  return (
    <div className="rounded-xl border border-stone-200 bg-gradient-to-b from-stone-900 to-stone-950 overflow-hidden">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-stone-800 text-xs">
        <div className="font-semibold text-stone-100 truncate">
          3D Vehicle & Cargo Load · {vehicleType}
        </div>
        <span className="font-mono-num text-emerald-300 font-semibold shrink-0">
          {freeKg.toLocaleString('en-IN')} kg open
        </span>
      </div>
      <div className="relative h-48 sm:h-52 w-full">
        {!webglFailed ? (
          <div ref={mountRef} className="w-full h-full" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-stone-300 text-xs">
            {vehicleType} · {freeKg} kg available
          </div>
        )}
      </div>
      <div className="px-3.5 py-2 bg-stone-950 border-t border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-300">
        <span>
          {originLabel && destinationLabel
            ? `${originLabel} → ${destinationLabel}`
            : 'Drag horizontally to rotate 3D vehicle'}
        </span>
        <span className="font-mono-num text-stone-400">
          Loaded: {occupiedKg} / {totalCapacityKg} kg ({Math.round(fillRatio * 100)}%)
        </span>
      </div>
    </div>
  );
};
