import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type OrbStatus = 'idle' | 'connecting' | 'live' | 'fallback' | 'error';
export type OrbPhase = 'listening' | 'thinking' | 'speaking';

interface GeminiVoiceOrbProps {
  status: OrbStatus;
  phase: OrbPhase;
  audioLevel: number; // 0..1 combined mic / speaker amplitude
  onClickOrb?: () => void;
  ariaLabel?: string;
}

const VERTEX_SHADER = `
  uniform float uTime;
  uniform float uAudio;
  uniform float uSpeed;
  uniform float uMorphAmp;
  uniform vec2 uPointer;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisplacement;
  varying vec2 vUv;

  // Compact smooth 3D trigonometric wave field (GPU-friendly across all WebGL backends)
  float waveField(vec3 p, float t) {
    float w1 = sin(p.x * 2.6 + t * 1.45) * cos(p.y * 2.3 - t * 1.15) * sin(p.z * 2.5 + t * 0.9);
    float w2 = sin(p.y * 4.2 - t * 2.1 + p.z * 3.1) * 0.45;
    float w3 = cos(p.x * 5.4 + p.y * 4.6 + t * 2.6) * 0.22;
    return w1 + w2 + w3;
  }

  void main() {
    vUv = uv;
    float t = uTime * uSpeed;
    float n = waveField(normal, t);
    float ripple = sin(position.y * 6.0 - t * 3.8 + uPointer.x * 2.0) * 0.5 + 0.5;
    float disp = n * (uMorphAmp + uAudio * 0.26) + (ripple - 0.5) * uAudio * 0.14;
    vDisplacement = disp;

    vec3 displaced = position + normal * disp;
    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(normalMatrix * normalize(normal + vec3(disp * 0.35)));

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uAudio;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisplacement;
  varying vec2 vUv;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.35);

    float band = sin(vWorldPos.y * 2.4 + uTime * 1.2 + vDisplacement * 5.0) * 0.5 + 0.5;
    float swirl = cos(vWorldPos.x * 2.8 - uTime * 0.95 + vWorldPos.z * 2.2) * 0.5 + 0.5;

    vec3 core = mix(uColorA, uColorB, smoothstep(0.15, 0.88, band));
    core = mix(core, uColorC, swirl * (0.45 + uAudio * 0.35));

    // Iridescent Gemini rim luminescence
    vec3 rimGlow = mix(uColorB, uColorC, 0.6) * (0.75 + uAudio * 0.85);
    vec3 finalCol = core * (0.65 + 0.45 * ndv) + rimGlow * fresnel * 1.35;

    // Subtle specular highlight sheen
    float spec = pow(max(dot(reflect(-normalize(vec3(0.6, 0.8, 1.0)), normalize(vNormal)), viewDir), 0.0), 18.0);
    finalCol += vec3(1.0, 0.97, 0.9) * spec * (0.28 + uAudio * 0.25);

    gl_FragColor = vec4(finalCol, 0.98);
  }
`;

export const GeminiVoiceOrb: React.FC<GeminiVoiceOrbProps> = ({
  status,
  phase,
  audioLevel,
  onClickOrb,
  ariaLabel = 'Interactive 3D Voice Assistant Orb',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const targetStateRef = useRef({
    status,
    phase,
    audioLevel,
  });

  useEffect(() => {
    targetStateRef.current = { status, phase, audioLevel };
  }, [status, phase, audioLevel]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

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

    const width = Math.max(180, container.clientWidth || 240);
    const height = Math.max(180, container.clientHeight || 240);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 0, 4.4);

    // Pre-allocated color targets (zero GC allocations inside render loop)
    const palette = {
      idleA: new THREE.Color('#0F766E'),
      idleB: new THREE.Color('#34D399'),
      idleC: new THREE.Color('#F59E0B'),

      listenA: new THREE.Color('#047857'),
      listenB: new THREE.Color('#2DD4BF'),
      listenC: new THREE.Color('#60A5FA'),

      thinkA: new THREE.Color('#1D4ED8'),
      thinkB: new THREE.Color('#38BDF8'),
      thinkC: new THREE.Color('#A855F7'),

      speakA: new THREE.Color('#B45309'),
      speakB: new THREE.Color('#34D399'),
      speakC: new THREE.Color('#FBBF24'),
    };

    const uniforms = {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uSpeed: { value: 1.0 },
      uMorphAmp: { value: 0.06 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uColorA: { value: palette.idleA.clone() },
      uColorB: { value: palette.idleB.clone() },
      uColorC: { value: palette.idleC.clone() },
    };

    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    const sphereGeo = new THREE.IcosahedronGeometry(1.06, isSoftwareGl ? 3 : 5);
    const sphereMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    orbGroup.add(sphereMesh);

    // Outer Circular Halo Rings (Gemini-inspired orbital geometry)
    const ringGeo1 = new THREE.TorusGeometry(1.42, 0.014, 12, isSoftwareGl ? 48 : 96);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.42,
    });
    const ringMesh1 = new THREE.Mesh(ringGeo1, ringMat1);
    ringMesh1.rotation.x = Math.PI * 0.36;
    ringMesh1.rotation.y = Math.PI * 0.14;
    orbGroup.add(ringMesh1);

    const ringGeo2 = new THREE.TorusGeometry(1.62, 0.011, 12, isSoftwareGl ? 48 : 96);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.32,
    });
    const ringMesh2 = new THREE.Mesh(ringGeo2, ringMat2);
    ringMesh2.rotation.x = -Math.PI * 0.28;
    ringMesh2.rotation.y = Math.PI * 0.32;
    orbGroup.add(ringMesh2);

    // Subtle Spherical Ambient Motes
    const moteCount = isSoftwareGl ? 36 : 72;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / moteCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 1.52 + (i % 5) * 0.08;
      motePositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      motePositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      motePositions[i * 3 + 2] = r * Math.cos(phi);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xa7f3d0,
      size: 0.045,
      transparent: true,
      opacity: 0.65,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    orbGroup.add(motes);

    // Pointer interactivity (hover tilt + drag spin)
    let pointerX = 0;
    let pointerY = 0;
    let dragVelX = 0;
    let dragVelY = 0;
    let isDragging = false;
    let prevClientX = 0;
    let prevClientY = 0;

    const canvasEl = renderer.domElement;
    canvasEl.style.cursor = 'pointer';
    canvasEl.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevClientX = e.clientX;
      prevClientY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvasEl.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerY = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      if (isDragging) {
        dragVelY += (e.clientX - prevClientX) * 0.008;
        dragVelX += (e.clientY - prevClientY) * 0.008;
        prevClientX = e.clientX;
        prevClientY = e.clientY;
      }
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onPointerLeave = () => {
      isDragging = false;
      pointerX = 0;
      pointerY = 0;
    };

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointerleave', onPointerLeave);

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    let disposed = false;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isGl2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    const afterDraw = (fn: () => void) => {
      if (isGl2) {
        const sync = (gl as WebGL2RenderingContext).fenceSync(
          (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
          0
        );
        if (sync) {
          gl.flush();
          const poll = () => {
            if (disposed) {
              (gl as WebGL2RenderingContext).deleteSync(sync);
              return;
            }
            const waitStatus = (gl as WebGL2RenderingContext).clientWaitSync(sync, 0, 0);
            if (waitStatus === (gl as WebGL2RenderingContext).TIMEOUT_EXPIRED) {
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
        if (!disposed) fn();
      }, 32);
    };

    const clock = new THREE.Clock();
    let smoothAudio = 0;

    const renderFrame = () => {
      if (disposed || !renderer) return;
      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const { status: st, phase: ph, audioLevel: lvl } = targetStateRef.current;

      // Smooth audio envelope
      const targetAudio =
        st === 'live'
          ? Math.max(ph === 'speaking' ? 0.32 : 0.08, lvl)
          : st === 'connecting'
            ? 0.22
            : 0.04;
      smoothAudio += (targetAudio - smoothAudio) * 0.16;

      uniforms.uTime.value = prefersReducedMotion ? 0 : elapsed;
      uniforms.uAudio.value = smoothAudio;
      uniforms.uPointer.value.set(pointerX, pointerY);

      let targetA = palette.idleA;
      let targetB = palette.idleB;
      let targetC = palette.idleC;
      let targetSpeed = 0.85;
      let targetMorph = 0.055;

      if (st === 'connecting') {
        targetA = palette.thinkA;
        targetB = palette.thinkB;
        targetC = palette.thinkC;
        targetSpeed = 1.65;
        targetMorph = 0.08;
      } else if (st === 'live') {
        if (ph === 'thinking') {
          targetA = palette.thinkA;
          targetB = palette.thinkB;
          targetC = palette.thinkC;
          targetSpeed = 1.9;
          targetMorph = 0.085;
        } else if (ph === 'speaking') {
          targetA = palette.speakA;
          targetB = palette.speakB;
          targetC = palette.speakC;
          targetSpeed = 1.5;
          targetMorph = 0.095;
        } else {
          targetA = palette.listenA;
          targetB = palette.listenB;
          targetC = palette.listenC;
          targetSpeed = 1.15;
          targetMorph = 0.07;
        }
      }

      uniforms.uColorA.value.lerp(targetA, 0.07);
      uniforms.uColorB.value.lerp(targetB, 0.07);
      uniforms.uColorC.value.lerp(targetC, 0.07);
      uniforms.uSpeed.value += (targetSpeed - uniforms.uSpeed.value) * 0.08;
      uniforms.uMorphAmp.value += (targetMorph - uniforms.uMorphAmp.value) * 0.08;

      if (!prefersReducedMotion) {
        const breathScale = 1 + smoothAudio * 0.12 + Math.sin(elapsed * 1.8) * 0.015;
        orbGroup.scale.setScalar(breathScale);

        orbGroup.rotation.y += delta * (0.38 + smoothAudio * 0.9) + dragVelY;
        orbGroup.rotation.x += (pointerY * 0.25 - orbGroup.rotation.x) * 0.05 + dragVelX;
        dragVelX *= 0.9;
        dragVelY *= 0.9;

        ringMesh1.rotation.z += delta * (0.65 + smoothAudio * 1.2);
        ringMesh2.rotation.z -= delta * (0.45 + smoothAudio * 0.85);
        motes.rotation.y -= delta * 0.22;
      }

      ringMat1.opacity = 0.26 + smoothAudio * 0.45;
      ringMat2.opacity = 0.2 + smoothAudio * 0.38;
      ringMat1.color.copy(uniforms.uColorB.value);
      ringMat2.color.copy(uniforms.uColorC.value);
      motes.scale.setScalar(1 + smoothAudio * 0.16);
      moteMat.opacity = 0.35 + smoothAudio * 0.5;

      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        if (isSoftwareGl) {
          afterDraw(renderFrame);
        } else {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      }
    };

    renderFrame();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('pointerleave', onPointerLeave);
      sphereGeo.dispose();
      sphereMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      renderer?.dispose();
    };
  }, []);

  return (
    <button
      type="button"
      onClick={onClickOrb}
      aria-label={ariaLabel}
      className="relative w-52 h-52 sm:w-60 sm:h-60 rounded-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 group select-none"
    >
      {/* Pure circular WebGL stage */}
      {!webglFailed ? (
        <div
          ref={mountRef}
          className="w-full h-full rounded-full overflow-hidden"
        />
      ) : (
        <div
          className={`w-40 h-40 rounded-full transition-transform duration-300 ${
            status === 'live' && phase === 'speaking'
              ? 'bg-gradient-to-tr from-amber-500 via-emerald-400 to-teal-300 scale-105'
              : status === 'live'
                ? 'bg-gradient-to-tr from-emerald-500 via-teal-400 to-sky-400'
                : 'bg-gradient-to-tr from-emerald-800 via-teal-600 to-amber-500'
          }`}
          style={{
            transform: `scale(${1 + Math.min(0.18, audioLevel * 0.25)})`,
            boxShadow: '0 0 50px rgba(52, 211, 153, 0.38)',
          }}
        />
      )}
    </button>
  );
};
