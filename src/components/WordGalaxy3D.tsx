import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Volume2, RotateCcw, Sparkles } from 'lucide-react';

export interface GalaxyRelationNode {
  word: string;
  pos: string;
  meaningBn?: string;
  exampleEn?: string;
  exampleBn?: string;
}

interface WordGalaxy3DProps {
  rootWord: string;
  rootMeaningBn?: string;
  relations: GalaxyRelationNode[];
  theme: 'dark' | 'light';
  zeroLagMode?: boolean;
  onSpeak: (text: string, lang?: string, key?: string) => void;
  onTranslateWord?: (word: string) => void;
}

interface ProjectedNode {
  id: string;
  word: string;
  pos: string;
  meaningBn?: string;
  exampleEn?: string;
  exampleBn?: string;
  color: string;
  x: number;
  y: number;
  visible: boolean;
  isRoot?: boolean;
}

const POS_RING_CONFIG: Record<string, { color: string; radius: number; tiltX: number; tiltZ: number }> = {
  noun: { color: '#38BDF8', radius: 3.1, tiltX: 0.25, tiltZ: 0.12 },
  verb: { color: '#10B981', radius: 4.2, tiltX: -0.22, tiltZ: 0.18 },
  adjective: { color: '#A855F7', radius: 5.2, tiltX: 0.18, tiltZ: -0.24 },
  adverb: { color: '#F59E0B', radius: 6.1, tiltX: -0.15, tiltZ: -0.18 },
  other: { color: '#EC4899', radius: 4.7, tiltX: 0.3, tiltZ: 0.25 },
};

function getPosRing(pos: string) {
  const lower = pos.toLowerCase();
  if (lower.includes('noun')) return { key: 'noun', ...POS_RING_CONFIG.noun };
  if (lower.includes('verb') && !lower.includes('adverb')) return { key: 'verb', ...POS_RING_CONFIG.verb };
  if (lower.includes('adj')) return { key: 'adjective', ...POS_RING_CONFIG.adjective };
  if (lower.includes('adv')) return { key: 'adverb', ...POS_RING_CONFIG.adverb };
  return { key: 'other', ...POS_RING_CONFIG.other };
}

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

const _projVec = new THREE.Vector3();

export const WordGalaxy3D: React.FC<WordGalaxy3DProps> = ({
  rootWord,
  rootMeaningBn,
  relations,
  theme,
  zeroLagMode = false,
  onSpeak,
  onTranslateWord,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedNode, setSelectedNode] = useState<GalaxyRelationNode | null>(
    relations[0] || { word: rootWord, pos: 'Root', meaningBn: rootMeaningBn }
  );
  const [projectedLabels, setProjectedLabels] = useState<ProjectedNode[]>([]);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const onSpeakRef = useRef(onSpeak);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    onSpeakRef.current = onSpeak;
  }, [onSpeak]);

  useEffect(() => {
    setSelectedNode(relations[0] || { word: rootWord, pos: 'Root', meaningBn: rootMeaningBn });
  }, [rootWord, rootMeaningBn, relations]);

  const normalizedNodes = useMemo(() => {
    const groupedCount: Record<string, number> = {};
    const groupedIdx: Record<string, number> = {};

    const prelim = relations.slice(0, 16).map((rel) => {
      const ring = getPosRing(rel.pos);
      groupedCount[ring.key] = (groupedCount[ring.key] || 0) + 1;
      return { rel, ring };
    });

    return prelim.map(({ rel, ring }, globalIdx) => {
      const idx = groupedIdx[ring.key] || 0;
      groupedIdx[ring.key] = idx + 1;
      const totalInRing = Math.max(1, groupedCount[ring.key]);
      const baseAngle = (idx / totalInRing) * Math.PI * 2 + globalIdx * 0.4;
      return {
        id: `${rel.word}-${globalIdx}`,
        rel,
        ring,
        baseAngle,
        speed: 0.16 + (globalIdx % 4) * 0.04,
      };
    });
  }, [relations]);

  useEffect(() => {
    if (zeroLagMode) return;
    const container = containerRef.current;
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
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 440;
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(0, 5.2, 11.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.85;

    // 3-Point Studio Lighting
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.8));
    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.0);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);
    const sunLight = new THREE.PointLight(0x60a5fa, 6, 28);
    scene.add(sunLight);

    // Central Root Sun (Composite Group)
    const sunGroup = new THREE.Group();
    scene.add(sunGroup);

    const sunGeo = new THREE.IcosahedronGeometry(1.08, 2);
    const sunMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.1,
      metalness: 0.35,
      roughness: 0.18,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.userData = {
      node: { word: rootWord, pos: 'Root Word', meaningBn: rootMeaningBn },
      isRoot: true,
    };
    sunGroup.add(sunMesh);

    const coronaGeo = new THREE.IcosahedronGeometry(1.36, 1);
    const coronaMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.65,
      wireframe: true,
      transparent: true,
      opacity: 0.4,
    });
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
    sunGroup.add(coronaMesh);

    // Background Starfield (InstancedMesh)
    const starCount = 120;
    const starGeo = new THREE.OctahedronGeometry(0.045, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: theme === 'dark' ? 0x94a3b8 : 0x64748b });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    stars.frustumCulled = false;
    const starDummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i++) {
      const r = 10 + (i % 7) * 2.2;
      const theta = (i * 2.39996) % (Math.PI * 2);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
      starDummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) * 0.65,
        r * Math.sin(phi) * Math.sin(theta)
      );
      starDummy.scale.setScalar(0.5 + (i % 4) * 0.35);
      starDummy.updateMatrix();
      stars.setMatrixAt(i, starDummy.matrix);
    }
    stars.instanceMatrix.needsUpdate = true;
    scene.add(stars);

    // Orbital Rings by POS
    const usedRingKeys = Array.from(new Set(normalizedNodes.map((n) => n.ring.key)));
    const disposables: Array<{ dispose: () => void }> = [
      sunGeo,
      sunMat,
      coronaGeo,
      coronaMat,
      starGeo,
      starMat,
    ];

    const ringGroups = new Map<string, THREE.Group>();
    usedRingKeys.forEach((key) => {
      const cfg = POS_RING_CONFIG[key] || POS_RING_CONFIG.other;
      const rg = new THREE.Group();
      rg.rotation.x = cfg.tiltX;
      rg.rotation.z = cfg.tiltZ;
      scene.add(rg);
      ringGroups.set(key, rg);

      const torusGeo = new THREE.TorusGeometry(cfg.radius, 0.022, 10, 96);
      const torusMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(cfg.color),
        emissive: new THREE.Color(cfg.color),
        emissiveIntensity: 0.48,
        metalness: 0.8,
        roughness: 0.25,
        transparent: true,
        opacity: 0.62,
      });
      const torus = new THREE.Mesh(torusGeo, torusMat);
      torus.rotation.x = Math.PI / 2;
      rg.add(torus);
      disposables.push(torusGeo, torusMat);
    });

    // Planet Nodes
    const clickableMeshes: THREE.Object3D[] = [sunMesh];
    const planetEntries: Array<{
      id: string;
      mesh: THREE.Mesh;
      rel: GalaxyRelationNode;
      color: string;
      radius: number;
      baseAngle: number;
      speed: number;
    }> = [];

    normalizedNodes.forEach((item) => {
      const parentGroup = ringGroups.get(item.ring.key) || scene;
      const pGeo = new THREE.SphereGeometry(0.42, 24, 24);
      const pMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(item.ring.color),
        emissive: new THREE.Color(item.ring.color),
        emissiveIntensity: 0.45,
        metalness: 0.35,
        roughness: 0.16,
        clearcoat: 0.9,
      });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.userData = { node: item.rel, id: item.id };
      parentGroup.add(pMesh);
      clickableMeshes.push(pMesh);
      disposables.push(pGeo, pMat);

      planetEntries.push({
        id: item.id,
        mesh: pMesh,
        rel: item.rel,
        color: item.ring.color,
        radius: item.ring.radius,
        baseAngle: item.baseAngle,
        speed: item.speed,
      });
    });

    // Raycaster for 3D clicking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const node = hits[0].object.userData?.node as GalaxyRelationNode | undefined;
        if (node) {
          setSelectedNode(node);
          onSpeakRef.current(node.word, 'en-US', `galaxy-${node.word}`);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let simTime = 0;
    let lastLabelSync = 0;
    const clock = new THREE.Clock();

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
      if (!pausedRef.current) {
        simTime += delta;
      }

      sunMesh.rotation.y = simTime * 0.35;
      coronaMesh.rotation.y = -simTime * 0.25;
      coronaMesh.rotation.x = simTime * 0.18;

      planetEntries.forEach((p) => {
        const a = p.baseAngle + simTime * p.speed;
        p.mesh.position.set(Math.cos(a) * p.radius, 0, Math.sin(a) * p.radius);
        p.mesh.rotation.y = simTime * 0.7;
      });

      controls.update();
      renderer.render(scene, camera);

      const now = performance.now();
      if (now - lastLabelSync > 50 && container) {
        lastLabelSync = now;
        const w = container.clientWidth || 720;
        const h = container.clientHeight || 440;
        const nextLabels: ProjectedNode[] = [];

        // Root label
        sunMesh.getWorldPosition(_projVec);
        _projVec.y += 1.45;
        _projVec.project(camera);
        nextLabels.push({
          id: 'root',
          word: rootWord,
          pos: 'Root',
          meaningBn: rootMeaningBn,
          color: '#60A5FA',
          x: ((_projVec.x + 1) / 2) * w,
          y: ((-_projVec.y + 1) / 2) * h,
          visible: _projVec.z < 1,
          isRoot: true,
        });

        planetEntries.forEach((p) => {
          p.mesh.getWorldPosition(_projVec);
          _projVec.y += 0.65;
          _projVec.project(camera);
          nextLabels.push({
            id: p.id,
            word: p.rel.word,
            pos: p.rel.pos,
            meaningBn: p.rel.meaningBn,
            exampleEn: p.rel.exampleEn,
            exampleBn: p.rel.exampleBn,
            color: p.color,
            x: ((_projVec.x + 1) / 2) * w,
            y: ((-_projVec.y + 1) / 2) * h,
            visible: _projVec.z < 1,
          });
        });

        setProjectedLabels(nextLabels);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, [normalizedNodes, rootWord, rootMeaningBn, theme, zeroLagMode]);

  if (zeroLagMode) {
    return (
      <div className="p-6 rounded-3xl border border-slate-500/25 text-center space-y-3">
        <p className="text-sm font-semibold">
          3D Galaxy View is paused while Zero-Lag Mode is active. Disable Zero-Lag Mode in the top bar to explore the interactive 3D orbits.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        className={`relative w-full h-[430px] sm:h-[490px] rounded-3xl overflow-hidden border ${
          theme === 'dark'
            ? 'bg-[#070D1D] border-[#293652]'
            : 'bg-gradient-to-br from-[#EEF4FF] via-[#F7FAFF] to-[#E6EEFF] border-[#D8E2F4]'
        }`}
      >
        {/* Isolated WebGL Mount */}
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Semantic Projected DOM Labels (crisp typography + click-to-speak) */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {projectedLabels.map(
            (lbl) =>
              lbl.visible && (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => {
                    const nextNode: GalaxyRelationNode = {
                      word: lbl.word,
                      pos: lbl.pos,
                      meaningBn: lbl.meaningBn,
                      exampleEn: lbl.exampleEn,
                      exampleBn: lbl.exampleBn,
                    };
                    setSelectedNode(nextNode);
                    onSpeak(lbl.word, 'en-US', `galaxy-lbl-${lbl.id}`);
                  }}
                  style={{
                    transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -50%)`,
                    borderColor: `${lbl.color}88`,
                  }}
                  className={`pointer-events-auto absolute top-0 left-0 px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap shadow-md transition-opacity hover:scale-105 cursor-pointer ${
                    lbl.isRoot
                      ? 'bg-[#3478FF] text-white'
                      : theme === 'dark'
                        ? 'bg-[#0C1428]/92 text-[#F4F6FF]'
                        : 'bg-white/95 text-[#18213A]'
                  }`}
                >
                  <span>{lbl.word}</span>
                  {!lbl.isRoot && (
                    <span className="ml-1.5 text-[10px] opacity-75 font-semibold">{lbl.pos}</span>
                  )}
                </button>
              )
          )}
        </div>

        {/* Minimal Top-Left Legend */}
        <div
          className={`absolute top-3 left-3 px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex flex-wrap items-center gap-3 ${
            theme === 'dark'
              ? 'bg-[#0C1428]/90 border-[#293652] text-[#CBD5E1]'
              : 'bg-white/90 border-[#D8E2F4] text-[#334155]'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" /> Noun
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Verb
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#A855F7]" /> Adjective
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Adverb
          </span>
        </div>

        {/* Compact Bottom Control Bar (no backdrop-filter over WebGL) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-xl border bg-[#0B1222]/90 border-[#293652] text-xs text-slate-200">
          <span className="hidden sm:inline opacity-75">Drag to orbit · Click any word to pronounce</span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="px-2.5 py-1 rounded-lg bg-[#3478FF]/20 hover:bg-[#3478FF]/35 text-[#60A5FA] font-semibold transition-colors whitespace-nowrap"
          >
            {paused ? 'Resume Orbit' : 'Pause Orbit'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedNode({ word: rootWord, pos: 'Root', meaningBn: rootMeaningBn });
              onSpeak(rootWord, 'en-US', 'galaxy-root');
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
            title="Pronounce Root Word"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Selected Orbiting Node Inspector Card */}
      {selectedNode && (
        <div
          className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            theme === 'dark' ? 'liquid-glass-dark border-[#293652]' : 'liquid-glass-light border-[#E4E9F3]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => onSpeak(selectedNode.word, 'en-US', `galaxy-sel-${selectedNode.word}`)}
                className="text-xl font-extrabold text-[#3478FF] dark:text-[#43D5ED] hover:underline flex items-center gap-2"
              >
                <span>{selectedNode.word}</span>
                <Volume2 className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-[#8855FF] dark:text-[#C4B5FD]">
                · {selectedNode.pos}
              </span>
            </div>
            {selectedNode.meaningBn && (
              <p className="text-base font-bold font-[var(--font-bn)] text-emerald-500 dark:text-emerald-400">
                {selectedNode.meaningBn}
              </p>
            )}
            {selectedNode.exampleEn && (
              <p className="text-sm opacity-90">{selectedNode.exampleEn}</p>
            )}
            {selectedNode.exampleBn && (
              <p className="text-xs font-[var(--font-bn)] opacity-75">{selectedNode.exampleBn}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSpeak(selectedNode.word, 'en-US', `galaxy-btn-${selectedNode.word}`)}
              className="px-3.5 py-2 rounded-xl bg-[#3478FF]/15 text-[#3478FF] dark:text-[#43D5ED] text-xs font-bold flex items-center gap-1.5 hover:bg-[#3478FF]/25 transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" /> Listen
            </button>
            {onTranslateWord && (
              <button
                type="button"
                onClick={() => onTranslateWord(selectedNode.word)}
                className="px-3.5 py-2 rounded-xl bg-[#3478FF] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#2563EB] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" /> Full Profile
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
