import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type FarmerAvatarMood = 'greeting' | 'analyzing' | 'advising' | 'alert';

interface Farmer3DAvatarProps {
  mood?: FarmerAvatarMood;
  caption?: string;
  compact?: boolean;
  onInteract?: () => void;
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
            window.setTimeout(poll, 20);
          } else {
            (gl as WebGL2RenderingContext).deleteSync(sync);
            window.setTimeout(fn, 70);
          }
        };
        window.setTimeout(poll, 20);
        return;
      }
    }
    gl.finish();
    window.setTimeout(() => {
      if (!cancelled()) fn();
    }, 80);
  };
}

function createKhadiKurtaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory khadi cotton base
  ctx.fillStyle = '#F7F1E3';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle handloom weave lines
  ctx.strokeStyle = 'rgba(182, 166, 138, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(198, 184, 158, 0.16)';
  for (let x = 0; x < 256; x += 5) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Front placket strip (centered around u = 0.25 or 0.5 depending on Lathe UV)
  ctx.fillStyle = '#EFE6D2';
  ctx.fillRect(118, 12, 20, 122);
  ctx.strokeStyle = '#D5C7AC';
  ctx.strokeRect(118, 12, 20, 122);

  // Wooden kurta buttons
  ctx.fillStyle = '#8C5A2B';
  for (const by of [36, 66, 96]) {
    ctx.beginPath();
    ctx.arc(128, by, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle emerald hem embroidery border
  ctx.fillStyle = '#1E5B3A';
  ctx.fillRect(0, 236, 256, 6);
  ctx.fillStyle = '#D99B26';
  ctx.fillRect(0, 243, 256, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createGamchaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1B6B3A';
  ctx.fillRect(0, 0, 256, 256);

  // Classic handloom green, cream & turmeric check stripes
  for (let i = 0; i < 256; i += 32) {
    ctx.fillStyle = 'rgba(247, 241, 227, 0.28)';
    ctx.fillRect(i, 0, 7, 256);
    ctx.fillRect(0, i, 256, 7);

    ctx.fillStyle = 'rgba(245, 183, 49, 0.48)';
    ctx.fillRect(i + 12, 0, 4, 256);
    ctx.fillRect(0, i + 12, 256, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createPagriTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Clean sunlit ivory-white & warm gold cotton turban (matching KisanSetu emblem)
  ctx.fillStyle = '#F9F5EB';
  ctx.fillRect(0, 0, 256, 256);

  // Soft cotton fold striations
  for (let y = 0; y < 256; y += 10) {
    ctx.fillStyle = y % 20 === 0 ? 'rgba(218, 205, 182, 0.35)' : 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(0, y, 256, 5);
  }

  // Fine woven saffron/green accent stripe along cloth edge
  ctx.fillStyle = '#D9821E';
  ctx.fillRect(0, 22, 256, 5);
  ctx.fillStyle = '#166534';
  ctx.fillRect(0, 30, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createBasketTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#B88446';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const alt = ((x / 16 + y / 16) % 2) === 0;
      ctx.fillStyle = alt ? '#C99658' : '#9C6B32';
      ctx.fillRect(x + 1, y + 1, 14, 14);
      ctx.strokeStyle = '#734B1E';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 1, y + 1, 14, 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(20, 42, 24, 0.36)');
  grad.addColorStop(0.6, 'rgba(20, 42, 24, 0.14)');
  grad.addColorStop(1, 'rgba(20, 42, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Farmer3DAvatar: React.FC<Farmer3DAvatarProps> = ({
  mood = 'greeting',
  caption,
  compact = false,
  onInteract,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<FarmerAvatarMood>(mood);
  const waveImpulseRef = useRef(0);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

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

    const width = Math.max(170, container.clientWidth || (compact ? 190 : 256));
    const height = Math.max(170, container.clientHeight || (compact ? 190 : 256));

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30);
    camera.position.set(0.06, 1.44, 4.45);
    camera.lookAt(0, 1.12, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;
    roomEnv.dispose();
    pmrem.dispose();

    // Warm golden-hour sunlit agrarian lighting
    const hemiLight = new THREE.HemisphereLight(0xfff7e2, 0x3b6e3c, 1.05);
    scene.add(hemiLight);

    const sunKeyLight = new THREE.DirectionalLight(0xffe9be, 2.0);
    sunKeyLight.position.set(3.2, 4.8, 3.8);
    scene.add(sunKeyLight);

    const fillLight = new THREE.DirectionalLight(0xdff4e5, 0.75);
    fillLight.position.set(-3.0, 2.2, 2.4);
    scene.add(fillLight);

    const warmRimLight = new THREE.DirectionalLight(0xf6c358, 0.95);
    warmRimLight.position.set(-2.4, 3.0, -3.2);
    scene.add(warmRimLight);

    // Track all disposable GPU resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const kurtaTex = trackTex(createKhadiKurtaTexture(maxAniso));
    const gamchaTex = trackTex(createGamchaTexture(maxAniso));
    const pagriTex = trackTex(createPagriTexture(maxAniso));
    const basketTex = trackTex(createBasketTexture(maxAniso));
    const shadowTex = trackTex(createSoftShadowTexture());

    // Authentic warm PBR materials
    const skinMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc27f50, roughness: 0.56, metalness: 0.02 })
    );
    const cheekMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd07d5e, roughness: 0.62, metalness: 0.01 })
    );
    const kurtaMat = trackMat(
      new THREE.MeshStandardMaterial({ map: kurtaTex, roughness: 0.86, metalness: 0.01 })
    );
    const kurtaSleeveMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf6f0e2, roughness: 0.86, metalness: 0.01 })
    );
    const gamchaMat = trackMat(
      new THREE.MeshStandardMaterial({ map: gamchaTex, roughness: 0.8, metalness: 0.02 })
    );
    const pagriMat = trackMat(
      new THREE.MeshStandardMaterial({ map: pagriTex, roughness: 0.78, metalness: 0.02 })
    );
    const pagriFoldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf2ead9, roughness: 0.82, metalness: 0.02 })
    );
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdba028, roughness: 0.34, metalness: 0.65 })
    );
    const hairMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e1917, roughness: 0.52, metalness: 0.06 })
    );
    const eyeWhiteMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.0 })
    );
    const irisMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2b1810, roughness: 0.15, metalness: 0.05 })
    );
    const smileMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8a3022, roughness: 0.45, metalness: 0.02 })
    );
    const toothMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.2, metalness: 0.0 })
    );
    const basketMat = trackMat(
      new THREE.MeshStandardMaterial({ map: basketTex, roughness: 0.88, metalness: 0.01 })
    );
    const tomatoMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdc2f1f, roughness: 0.24, metalness: 0.04 })
    );
    const leafMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2c8a3e, roughness: 0.62, metalness: 0.02 })
    );
    const wheatStemMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6ea63a, roughness: 0.72, metalness: 0.01 })
    );
    const wheatGrainMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe6b43c, roughness: 0.55, metalness: 0.08 })
    );
    const grassMoundMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.9, metalness: 0.0 })
    );
    const soilRimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.95, metalness: 0.0 })
    );

    const root = new THREE.Group();
    scene.add(root);

    // Sunlit green field mound plinth (replaces dark sci-fi disc)
    const soilBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.12, 1.24, 0.14, 36)), soilRimMat);
    soilBase.position.y = 0.07;
    root.add(soilBase);

    const grassTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.13, 0.09, 36)), grassMoundMat);
    grassTop.position.y = 0.17;
    root.add(grassTop);

    // Soft contact shadow directly under the farmer
    const shadowPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.7, 1.7)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.22;
    root.add(shadowPlane);

    // Swaying golden wheat stalks flanking the farmer
    const wheatStalks: THREE.Group[] = [];
    const wheatPositions = [
      { x: -0.92, z: -0.25, h: 1.05, tilt: -0.14 },
      { x: -0.78, z: -0.45, h: 1.22, tilt: -0.07 },
      { x: 0.92, z: -0.28, h: 1.08, tilt: 0.14 },
      { x: 0.78, z: -0.48, h: 1.26, tilt: 0.08 },
    ];
    for (const wp of wheatPositions) {
      const stalk = new THREE.Group();
      stalk.position.set(wp.x, 0.2, wp.z);
      stalk.rotation.z = wp.tilt;

      const stem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.014, 0.022, wp.h, 8)),
        wheatStemMat
      );
      stem.position.y = wp.h / 2;
      stalk.add(stem);

      // Plump golden wheat ear made of stacked grains
      for (let g = 0; g < 5; g++) {
        const grain = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), wheatGrainMat);
        grain.scale.set(0.85, 1.45, 0.85);
        grain.position.set(g % 2 === 0 ? -0.025 : 0.025, wp.h + 0.04 + g * 0.06, 0);
        grain.rotation.z = g % 2 === 0 ? 0.35 : -0.35;
        stalk.add(grain);
      }

      // Fresh green blade leaf
      const blade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.036, 0.28, 6)), leafMat);
      blade.position.set(wp.tilt < 0 ? -0.08 : 0.08, wp.h * 0.55, 0.04);
      blade.rotation.z = wp.tilt < 0 ? 0.9 : -0.9;
      stalk.add(blade);

      root.add(stalk);
      wheatStalks.push(stalk);
    }

    // Main Farmer Character Group
    const character = new THREE.Group();
    character.position.y = 0.21;
    root.add(character);

    // Organic tapered Kurta torso via LatheGeometry
    const kurtaPoints = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.62, 0.02),
      new THREE.Vector2(0.56, 0.22),
      new THREE.Vector2(0.49, 0.52),
      new THREE.Vector2(0.47, 0.78),
      new THREE.Vector2(0.28, 0.88),
      new THREE.Vector2(0.18, 0.91),
    ];
    const torso = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(kurtaPoints, 32)), kurtaMat);
    torso.rotation.y = Math.PI / 2;
    character.add(torso);

    // Mandarin Collar
    const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.24, 0.12, 24)), kurtaSleeveMat);
    collar.position.y = 0.9;
    character.add(collar);

    // Draped Green-and-Gold Handloom Gamcha across left shoulder + chest drop
    const gamchaShoulder = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.35, 0.085, 14, 30, Math.PI * 1.15)),
      gamchaMat
    );
    gamchaShoulder.position.set(-0.23, 0.74, 0.08);
    gamchaShoulder.rotation.set(0.38, 0.62, -0.42);
    character.add(gamchaShoulder);

    const gamchaFrontTail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.19, 0.52, 0.055)),
      gamchaMat
    );
    gamchaFrontTail.position.set(-0.26, 0.44, 0.44);
    gamchaFrontTail.rotation.set(-0.18, -0.22, -0.06);
    character.add(gamchaFrontTail);

    // Articulated RIGHT ARM (warm friendly greeting wave / advising gesture)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.48, 0.76, 0.04);
    character.add(rightArmPivot);

    const rShoulderBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 16, 14)), kurtaSleeveMat);
    rightArmPivot.add(rShoulderBall);

    const rUpperArm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.125, 0.28, 8, 14)), kurtaSleeveMat);
    rUpperArm.position.set(0.14, -0.14, 0.06);
    rUpperArm.rotation.z = 0.62;
    rightArmPivot.add(rUpperArm);

    const rightForearmPivot = new THREE.Group();
    rightForearmPivot.position.set(0.27, -0.27, 0.11);
    rightArmPivot.add(rightForearmPivot);

    const rForearm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.085, 0.24, 8, 12)), skinMat);
    rForearm.position.set(0.06, 0.16, 0.07);
    rForearm.rotation.set(0.28, 0, -0.26);
    rightForearmPivot.add(rForearm);

    // Sculpted palm + thumb
    const rHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.1, 14, 12)), skinMat);
    rHand.scale.set(0.95, 1.15, 0.62);
    rHand.position.set(0.11, 0.34, 0.13);
    rightForearmPivot.add(rHand);

    const rThumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.028, 0.065, 6, 8)), skinMat);
    rThumb.position.set(0.02, 0.35, 0.15);
    rThumb.rotation.z = 0.65;
    rightForearmPivot.add(rThumb);

    // Articulated LEFT ARM holding a woven harvest basket brimming with fresh produce
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.48, 0.74, 0.06);
    character.add(leftArmPivot);

    const lShoulderBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 16, 14)), kurtaSleeveMat);
    leftArmPivot.add(lShoulderBall);

    const lUpperArm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.12, 0.28, 8, 14)), kurtaSleeveMat);
    lUpperArm.position.set(-0.08, -0.18, 0.12);
    lUpperArm.rotation.set(0.45, 0, -0.25);
    leftArmPivot.add(lUpperArm);

    const lForearm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.082, 0.24, 8, 12)), skinMat);
    lForearm.position.set(0.06, -0.32, 0.3);
    lForearm.rotation.set(1.22, 0, -0.58);
    leftArmPivot.add(lForearm);

    const lHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.088, 12, 10)), skinMat);
    lHand.position.set(0.21, -0.35, 0.44);
    leftArmPivot.add(lHand);

    // Woven Harvest Basket cradled by left arm
    const basketGroup = new THREE.Group();
    basketGroup.position.set(-0.28, 0.38, 0.56);
    basketGroup.rotation.set(0.1, 0.22, -0.06);
    character.add(basketGroup);

    const basketBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.25, 0.17, 0.22, 24)),
      basketMat
    );
    basketGroup.add(basketBody);

    const basketRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.25, 0.024, 10, 28)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.82 }))
    );
    basketRim.rotation.x = Math.PI / 2;
    basketRim.position.y = 0.11;
    basketGroup.add(basketRim);

    // Fresh glossy tomatoes & leafy greens inside the basket
    const producePositions = [
      { x: -0.09, y: 0.14, z: 0.05, r: 0.075 },
      { x: 0.07, y: 0.15, z: 0.07, r: 0.08 },
      { x: 0.0, y: 0.17, z: -0.04, r: 0.078 },
      { x: -0.1, y: 0.13, z: -0.07, r: 0.068 },
      { x: 0.11, y: 0.13, z: -0.05, r: 0.07 },
    ];
    for (const p of producePositions) {
      const tomato = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(p.r, 14, 12)), tomatoMat);
      tomato.scale.set(1.06, 0.88, 1.06);
      tomato.position.set(p.x, p.y, p.z);
      basketGroup.add(tomato);

      const calyx = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.03, 5)), leafMat);
      calyx.position.set(p.x, p.y + p.r * 0.85, p.z);
      basketGroup.add(calyx);
    }

    // Lush green vegetable sprig peeking out of the basket
    const basketLeaf1 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 10, 8)), leafMat);
    basketLeaf1.scale.set(1.4, 0.45, 0.8);
    basketLeaf1.position.set(-0.14, 0.18, 0.08);
    basketLeaf1.rotation.z = 0.45;
    basketGroup.add(basketLeaf1);

    const basketLeaf2 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 10, 8)), leafMat);
    basketLeaf2.scale.set(1.3, 0.45, 0.75);
    basketLeaf2.position.set(0.15, 0.17, 0.02);
    basketLeaf2.rotation.z = -0.45;
    basketGroup.add(basketLeaf2);

    // Neck
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.16, 0.22, 18)), skinMat);
    neck.position.y = 1.02;
    character.add(neck);

    // Articulated Expressive Head Group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.37, 0.02);
    character.add(headGroup);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.38, 32, 26)), skinMat);
    head.scale.set(0.95, 1.06, 0.96);
    headGroup.add(head);

    // Subtle warm cheekbones for lifelike warmth
    const leftCheek = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 12, 10)), cheekMat);
    leftCheek.scale.set(1.15, 0.75, 0.45);
    leftCheek.position.set(-0.185, -0.055, 0.305);
    headGroup.add(leftCheek);

    const rightCheek = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 12, 10)), cheekMat);
    rightCheek.scale.set(1.15, 0.75, 0.45);
    rightCheek.position.set(0.185, -0.055, 0.305);
    headGroup.add(rightCheek);

    // Ears
    const leftEar = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 14, 12)), skinMat);
    leftEar.position.set(-0.365, -0.02, -0.02);
    leftEar.scale.set(0.58, 1.18, 0.78);
    headGroup.add(leftEar);

    const rightEar = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 14, 12)), skinMat);
    rightEar.position.set(0.365, -0.02, -0.02);
    rightEar.scale.set(0.58, 1.18, 0.78);
    headGroup.add(rightEar);

    // Sideburns / back hair peeking cleanly under the pagri
    const backHair = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.35, 18, 14)), hairMat);
    backHair.position.set(0, 0.04, -0.08);
    headGroup.add(backHair);

    // Sculpted Nose
    const nose = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.042, 0.068, 8, 12)), skinMat);
    nose.position.set(0, -0.02, 0.365);
    nose.rotation.x = 0.24;
    headGroup.add(nose);

    // Expressive Glossy Eyes with Bright Catchlights
    const eyesGroup = new THREE.Group();
    headGroup.add(eyesGroup);

    const makeEye = (x: number) => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(x, 0.055, 0.325);
      const white = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 16, 14)), eyeWhiteMat);
      white.scale.set(1.05, 0.9, 0.65);
      eyeSocket.add(white);

      const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 14, 12)), irisMat);
      iris.position.set(0, 0, 0.028);
      eyeSocket.add(iris);

      // Warm specular catchlight dot that brings the character's eyes to life!
      const catchlight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 8, 8)), eyeWhiteMat);
      catchlight.position.set(0.014, 0.015, 0.058);
      eyeSocket.add(catchlight);
      return eyeSocket;
    };
    eyesGroup.add(makeEye(-0.132));
    eyesGroup.add(makeEye(0.132));

    // Expressive Eyebrows (animated subtly by mood)
    const leftBrow = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.02, 0.09, 6, 10)), hairMat);
    leftBrow.position.set(-0.132, 0.155, 0.335);
    leftBrow.rotation.z = Math.PI / 2 - 0.12;
    headGroup.add(leftBrow);

    const rightBrow = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.02, 0.09, 6, 10)), hairMat);
    rightBrow.position.set(0.132, 0.155, 0.335);
    rightBrow.rotation.z = Math.PI / 2 + 0.12;
    headGroup.add(rightBrow);

    // Classic Proud Curved Indian Mustache
    const leftStache = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.028, 0.115, 8, 10)), hairMat);
    leftStache.position.set(-0.072, -0.105, 0.352);
    leftStache.rotation.z = Math.PI / 2 + 0.28;
    headGroup.add(leftStache);

    const rightStache = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.028, 0.115, 8, 10)), hairMat);
    rightStache.position.set(0.072, -0.105, 0.352);
    rightStache.rotation.z = Math.PI / 2 - 0.28;
    headGroup.add(rightStache);

    // Warm Joyful Smile with subtle tooth highlight
    const smile = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.078, 0.016, 10, 20, Math.PI)),
      smileMat
    );
    smile.position.set(0, -0.15, 0.338);
    smile.rotation.z = Math.PI;
    headGroup.add(smile);

    const smileTeeth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.022, 0.02)), toothMat);
    smileTeeth.position.set(0, -0.165, 0.338);
    headGroup.add(smileTeeth);

    // Layered Handloom Traditional Pagri (Turban) with trailing cloth tail
    const turbanGroup = new THREE.Group();
    turbanGroup.position.set(0, 0.22, -0.02);
    headGroup.add(turbanGroup);

    const turbanBase = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.365, 0.115, 16, 36)), pagriMat);
    turbanBase.rotation.x = Math.PI / 2 + 0.16;
    turbanGroup.add(turbanBase);

    const turbanFoldLeft = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.34, 0.098, 14, 30)), pagriFoldMat);
    turbanFoldLeft.position.set(-0.045, 0.095, 0.025);
    turbanFoldLeft.rotation.set(Math.PI / 2 + 0.28, 0.3, 0.2);
    turbanGroup.add(turbanFoldLeft);

    const turbanFoldRight = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.34, 0.098, 14, 30)), pagriMat);
    turbanFoldRight.position.set(0.045, 0.105, 0.025);
    turbanFoldRight.rotation.set(Math.PI / 2 + 0.28, -0.3, -0.2);
    turbanGroup.add(turbanFoldRight);

    const turbanCrown = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.285, 20, 16)), pagriMat);
    turbanCrown.position.set(0, 0.16, -0.02);
    turbanCrown.scale.set(1.06, 0.72, 1.0);
    turbanGroup.add(turbanCrown);

    // Gold wheat brooch on turban front
    const turbanPin = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.055, 0)), goldMat);
    turbanPin.position.set(0, 0.13, 0.355);
    turbanPin.scale.set(0.85, 1.25, 0.45);
    turbanGroup.add(turbanPin);

    // Trailing pagri tail draping softly behind right ear
    const turbanTail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.36, 0.035)), pagriFoldMat);
    turbanTail.position.set(0.33, -0.14, -0.16);
    turbanTail.rotation.set(0.18, 0.4, 0.14);
    turbanGroup.add(turbanTail);

    // Pointer interactivity
    let targetPtrX = 0;
    let targetPtrY = 0;
    const canvasEl = renderer.domElement;
    canvasEl.style.cursor = 'pointer';

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvasEl.getBoundingClientRect();
      targetPtrX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      targetPtrY = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    };
    const onPointerLeave = () => {
      targetPtrX = 0;
      targetPtrY = 0;
    };
    const onClick = () => {
      waveImpulseRef.current = 1.0;
      onInteract?.();
    };

    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerleave', onPointerLeave);
    canvasEl.addEventListener('click', onClick);

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = Math.max(170, container.clientWidth);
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
    let curLookX = 0;
    let curLookY = 0;

    const tick = () => {
      if (disposed || !renderer) return;
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.getElapsedTime();
      const activeMood = moodRef.current;

      curLookX = THREE.MathUtils.damp(curLookX, targetPtrX, 7, dt);
      curLookY = THREE.MathUtils.damp(curLookY, targetPtrY, 7, dt);
      waveImpulseRef.current *= Math.exp(-2.6 * dt);

      const motion = prefersReducedMotion ? 0 : 1;

      // Gentle breathing & natural posture sway
      character.position.y = 0.21 + Math.sin(t * 1.85) * 0.018 * motion;
      character.rotation.y = curLookX * 0.16 + Math.sin(t * 0.6) * 0.045 * motion;

      // Expressive head tracking + nod on click + analyzing inspect tilt
      const analyzeScan = activeMood === 'analyzing' ? Math.sin(t * 3.1) * 0.14 : 0;
      const clickNod = Math.sin(waveImpulseRef.current * Math.PI * 2) * 0.14;
      headGroup.rotation.y = curLookX * 0.34 + analyzeScan * motion;
      headGroup.rotation.x = -curLookY * 0.16 + clickNod + Math.sin(t * 1.35) * 0.03 * motion;

      // Natural blinking
      const blinkCycle = t % 4.3;
      const blinkScale = blinkCycle > 4.12 && blinkCycle < 4.24 ? 0.1 : 1;
      eyesGroup.scale.y = prefersReducedMotion ? 1 : blinkScale;

      // Eyebrow warmth based on mood
      const browLift =
        activeMood === 'greeting'
          ? 0.008 + waveImpulseRef.current * 0.016
          : activeMood === 'alert'
            ? 0.014
            : 0;
      leftBrow.position.y = 0.155 + browLift;
      rightBrow.position.y = 0.155 + browLift;

      // Right arm warm greeting wave & advising gesture
      const waveAmp =
        activeMood === 'greeting'
          ? 0.22 + waveImpulseRef.current * 0.45
          : activeMood === 'advising'
            ? 0.16 + waveImpulseRef.current * 0.38
            : activeMood === 'analyzing'
              ? 0.08
              : 0.12;
      const waveFreq = activeMood === 'greeting' || waveImpulseRef.current > 0.15 ? 4.2 : 2.1;
      rightArmPivot.rotation.z =
        (activeMood === 'greeting' ? 0.42 : activeMood === 'analyzing' ? 0.22 : 0.32) +
        waveImpulseRef.current * 0.35;
      rightForearmPivot.rotation.z = Math.sin(t * waveFreq) * waveAmp * motion;
      rightForearmPivot.rotation.x = Math.sin(t * 1.6) * 0.08 * motion;

      // Subtle basket breathing & swaying wheat stalks in the breeze
      basketGroup.position.y = 0.38 + Math.sin(t * 1.85 - 0.5) * 0.01 * motion;
      turbanTail.rotation.z = 0.14 + Math.sin(t * 2.0) * 0.04 * motion;

      for (let i = 0; i < wheatStalks.length; i++) {
        const baseTilt = wheatPositions[i].tilt;
        wheatStalks[i].rotation.z = baseTilt + Math.sin(t * 1.5 + i * 0.9) * 0.045 * motion;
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
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerleave', onPointerLeave);
      canvasEl.removeEventListener('click', onClick);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((tx) => tx.dispose());
      envTarget.dispose();
      renderer?.dispose();
    };
  }, [compact, onInteract]);

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div
        className={`relative ${
          compact ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-56 h-56 sm:w-64 sm:h-64'
        } rounded-3xl overflow-hidden bg-gradient-to-b from-[#DFF2E1] via-[#F7F1DF] to-[#DCE8CE] border-2 border-white/70 shadow-lg`}
      >
        {/* Warm sunlit halo behind the farmer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-36 h-36 rounded-full bg-amber-300/35 blur-2xl"
        />
        {!webglFailed ? (
          <div ref={mountRef} className="relative z-10 w-full h-full" />
        ) : (
          <div className="relative z-10 w-full h-full flex items-center justify-center text-[#0B2017] text-xs font-semibold px-4 text-center">
            Kisan Mitra Ready
          </div>
        )}
      </div>
      {caption && (
        <p className="mt-2.5 text-xs font-medium text-emerald-50/95 text-center max-w-[235px] leading-snug">
          {caption}
        </p>
      )}
    </div>
  );
};
