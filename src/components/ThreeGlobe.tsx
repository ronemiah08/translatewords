import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function ThreeGlobe({ mode }: { mode: 'dark' | 'light' }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene, Camera, Renderer
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.z = 4.5;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Create 3D Wireframe / Particle Globe
    const globeGeometry = new THREE.SphereGeometry(1.8, 36, 36);
    const globeMaterial = new THREE.MeshBasicMaterial({
      color: mode === 'dark' ? 0x3478ff : 0x4169f5,
      wireframe: true,
      transparent: true,
      opacity: mode === 'dark' ? 0.25 : 0.15,
    });
    const globe = new THREE.Mesh(globeGeometry, globeMaterial);
    scene.add(globe);

    // Inner glowing core
    const coreGeometry = new THREE.SphereGeometry(1.7, 32, 32);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: mode === 'dark' ? 0x8855ff : 0x8756ea,
      transparent: true,
      opacity: mode === 'dark' ? 0.15 : 0.08,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    scene.add(core);

    // Floating particles / stars
    const particleCount = 120;
    const particleGeometry = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount * 3; i += 3) {
      particlePositions[i] = (Math.random() - 0.5) * 8;
      particlePositions[i + 1] = (Math.random() - 0.5) * 8;
      particlePositions[i + 2] = (Math.random() - 0.5) * 8;
    }

    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: mode === 'dark' ? 0x43d5ed : 0x4169f5,
      size: 0.04,
      transparent: true,
      opacity: 0.6,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    // Animation loop
    let animationFrameId: number;
    let rotationSpeed = 0.002;

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      globe.rotation.y += rotationSpeed;
      globe.rotation.x += rotationSpeed * 0.5;
      core.rotation.y -= rotationSpeed * 0.8;
      particles.rotation.y -= rotationSpeed * 0.3;
      renderer.render(scene, camera);
    };

    animate();

    // Resize handler
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [mode]);

  return <div ref={containerRef} className="absolute inset-0 pointer-events-none overflow-hidden" />;
}
