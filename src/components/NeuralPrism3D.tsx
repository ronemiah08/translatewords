import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type PrismActivityState = 'idle' | 'translating' | 'listening';

interface NeuralPrism3DProps {
  state: PrismActivityState;
  emotionHex?: string;
  theme: 'dark' | 'light';
  zeroLagMode?: boolean;
  label?: string;
  onClick?: () => void;
}

const _targetColor = new THREE.Color();
const _currentColor = new THREE.Color('#38BDF8');
const _dummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const NeuralPrism3D: React.FC<NeuralPrism3DProps> = ({
  state,
  emotionHex = '#38BDF8',
  theme,
  zeroLagMode = false,
  label,
  onClick,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const liveRef = useRef({
    state,
    emotionHex,
    theme,
  });

  useEffect(() => {
    liveRef.current = { state, emotionHex, theme };
    const effectiveHex = state === 'listening' ? '#F43F5E' : emotionHex || '#38BDF8';
    document.documentElement.style.setProperty('--aurora-accent', effectiveHex);
  }, [state, emotionHex, theme]);

  useEffect(() => {
    if (zeroLagMode) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 128;
    const height = container.clientHeight || 128;

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 4.7);
    camera.lookAt(0, 0, 0);

    // 3-Point Studio Lighting (Warm Key + Cool Fill + Rim)
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(3.5, 4.5, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 4.2, 16);
    rimLight.position.set(-3, -1.5, -2.5);
    scene.add(rimLight);

    const prismGroup = new THREE.Group();
    scene.add(prismGroup);

    // Part 1: Crystal Icosahedron Core
    const coreGeo = new THREE.IcosahedronGeometry(0.95, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#38BDF8'),
      emissive: new THREE.Color('#38BDF8'),
      emissiveIntensity: 0.48,
      metalness: 0.18,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.72 : 0.95,
      ior: 1.75,
      thickness: 1.4,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    prismGroup.add(coreMesh);

    // Part 2: Inner Energy Nucleus
    const innerGeo = new THREE.OctahedronGeometry(0.46, 0);
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color('#60A5FA'),
      emissiveIntensity: 1.4,
      metalness: 0.75,
      roughness: 0.2,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    prismGroup.add(innerMesh);

    // Part 3: Outer Holographic Wireframe Cage
    const wireGeo = new THREE.IcosahedronGeometry(1.28, 1);
    const wireMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#7DD3FC'),
      emissive: new THREE.Color('#38BDF8'),
      emissiveIntensity: 0.55,
      wireframe: true,
      transparent: true,
      opacity: 0.38,
      metalness: 0.65,
      roughness: 0.3,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    prismGroup.add(wireMesh);

    // Part 4: Dual Tilted Precision Orbital Rings
    const ringGeo1 = new THREE.TorusGeometry(1.62, 0.022, 12, 72);
    const ringMat1 = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color('#38BDF8'),
      emissiveIntensity: 0.45,
      metalness: 0.92,
      roughness: 0.18,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI * 0.36;
    ring1.rotation.y = Math.PI * 0.15;
    prismGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(1.82, 0.014, 10, 72);
    const ringMat2 = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: new THREE.Color('#8B5CF6'),
      emissiveIntensity: 0.5,
      metalness: 0.85,
      roughness: 0.22,
      transparent: true,
      opacity: 0.72,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = -Math.PI * 0.32;
    ring2.rotation.z = Math.PI * 0.22;
    prismGroup.add(ring2);

    // Part 5: Orbiting Neural Particle Ring (InstancedMesh)
    const particleCount = 44;
    const particleGeo = new THREE.OctahedronGeometry(0.045, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color('#38BDF8'),
      emissiveIntensity: 1.2,
      metalness: 0.4,
      roughness: 0.2,
    });
    const particleInstanced = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
    particleInstanced.frustumCulled = false;
    scene.add(particleInstanced);

    const particleMeta = Array.from({ length: particleCount }, (_, i) => ({
      angle: (i / particleCount) * Math.PI * 2,
      radius: 1.55 + (i % 3) * 0.19,
      yAmp: 0.18 + (i % 4) * 0.08,
      phase: i * 0.73,
      scale: 0.72 + (i % 5) * 0.15,
    }));

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 128;
      const h = container.clientHeight || 128;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let spinAccum = 0;
    let currentScale = 1;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const { state: st, emotionHex: hex } = liveRef.current;

      const targetHex = st === 'listening' ? '#F43F5E' : hex || '#38BDF8';
      _targetColor.set(targetHex);
      _currentColor.lerp(_targetColor, 1 - Math.exp(-5 * delta));

      coreMat.color.copy(_currentColor);
      coreMat.emissive.copy(_currentColor);
      innerMat.emissive.copy(_currentColor);
      wireMat.emissive.copy(_currentColor);
      ringMat1.emissive.copy(_currentColor);
      particleMat.emissive.copy(_currentColor);
      rimLight.color.copy(_currentColor);

      const spinSpeed = st === 'translating' ? 3.2 : st === 'listening' ? 1.8 : 0.48;
      spinAccum += delta * spinSpeed;

      const targetScale =
        st === 'listening'
          ? 1.05 + Math.sin(elapsed * 9.5) * 0.12
          : st === 'translating'
            ? 1.04 + Math.sin(elapsed * 5.2) * 0.05
            : 1.0;

      currentScale = THREE.MathUtils.damp(currentScale, targetScale, 8, delta);
      prismGroup.scale.setScalar(currentScale);

      // Zero-gravity gentle float
      prismGroup.position.y = Math.sin(elapsed * 1.9) * 0.12;
      coreMesh.rotation.y = spinAccum;
      coreMesh.rotation.x = spinAccum * 0.55;
      innerMesh.rotation.y = -spinAccum * 1.4;
      innerMesh.rotation.z = spinAccum * 0.8;
      wireMesh.rotation.y = -spinAccum * 0.65;
      wireMesh.rotation.x = Math.sin(elapsed * 0.8) * 0.35;

      ring1.rotation.z = elapsed * (st === 'translating' ? 1.8 : 0.55);
      ring2.rotation.y = -elapsed * (st === 'translating' ? 1.4 : 0.42);

      const emissiveTarget = st === 'translating' ? 0.92 : st === 'listening' ? 1.05 : 0.45;
      coreMat.emissiveIntensity = THREE.MathUtils.damp(coreMat.emissiveIntensity, emissiveTarget, 6, delta);

      const orbitMult = st === 'translating' ? 2.4 : st === 'listening' ? 1.6 : 0.55;
      for (let i = 0; i < particleCount; i++) {
        const p = particleMeta[i];
        const a = p.angle + elapsed * orbitMult;
        const r = p.radius + (st === 'listening' ? Math.sin(elapsed * 8 + p.phase) * 0.14 : 0);
        _dummy.position.set(
          Math.cos(a) * r,
          Math.sin(elapsed * 1.6 + p.phase) * p.yAmp + prismGroup.position.y,
          Math.sin(a) * r * 0.72
        );
        _dummy.rotation.set(a, elapsed, p.phase);
        _dummy.scale.setScalar(p.scale * (st === 'translating' ? 1.2 : 1));
        _dummy.updateMatrix();
        particleInstanced.setMatrixAt(i, _dummy.matrix);
      }
      particleInstanced.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      coreGeo.dispose();
      coreMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [zeroLagMode]);

  const effectiveHex = state === 'listening' ? '#F43F5E' : emotionHex || '#38BDF8';

  if (zeroLagMode || webglFailed) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={label || 'Aurora Neural Core'}
        className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center border transition-transform hover:scale-105 shrink-0 cursor-pointer"
        style={{
          borderColor: `${effectiveHex}66`,
          background: `radial-gradient(circle at 30% 30%, ${effectiveHex}55, transparent 75%)`,
          boxShadow: `0 0 24px -6px ${effectiveHex}88`,
        }}
      >
        <div
          className="w-7 h-7 rotate-45 rounded-md border-2"
          style={{
            borderColor: effectiveHex,
            backgroundColor: `${effectiveHex}33`,
          }}
        />
      </button>
    );
  }

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      title={label || 'Aurora3D Neural Prism'}
      className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center select-none cursor-pointer group"
    >
      <div
        className="absolute inset-2 rounded-full pointer-events-none transition-colors duration-500"
        style={{
          background: `radial-gradient(circle, ${effectiveHex}38 0%, transparent 72%)`,
        }}
      />
      <div ref={mountRef} className="w-full h-full relative z-10" />
    </div>
  );
};
