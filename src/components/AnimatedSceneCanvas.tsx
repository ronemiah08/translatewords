import React, { useEffect, useRef } from 'react';
import type { SceneAnimationPreset, VisualUsageScene } from '../types/language';

interface AnimatedSceneCanvasProps {
  preset: SceneAnimationPreset;
  accentTone: VisualUsageScene['accentTone'];
  theme: 'dark' | 'light';
  isPlaying: boolean;
  staticSnapshotTime?: number;
  highlightWord?: string;
  speed?: number;
}

const TONE_HEX: Record<VisualUsageScene['accentTone'], { primary: string; secondary: string; warm: string }> = {
  blue: { primary: '#3478FF', secondary: '#43D5ED', warm: '#93C5FD' },
  purple: { primary: '#8855FF', secondary: '#C084FC', warm: '#E9D5FF' },
  cyan: { primary: '#06B6D4', secondary: '#43D5ED', warm: '#A5F3FC' },
  emerald: { primary: '#10B981', secondary: '#34D399', warm: '#A7F3D0' },
  amber: { primary: '#F59E0B', secondary: '#FBBF24', warm: '#FDE68A' },
  rose: { primary: '#F43F5E', secondary: '#FB7185', warm: '#FECDD3' },
};

function drawCinematicAtmosphere(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  tone: { primary: string; secondary: string; warm: string },
  theme: 'dark' | 'light',
  highlightWord: string
) {
  ctx.save();

  // Flowing Aurora Light Ribbon across upper sky
  ctx.globalCompositeOperation = theme === 'dark' ? 'screen' : 'source-over';
  const ribbonGrad = ctx.createLinearGradient(0, 0, w, h * 0.45);
  ribbonGrad.addColorStop(0, 'rgba(52, 120, 255, 0)');
  ribbonGrad.addColorStop(0.35, theme === 'dark' ? 'rgba(67, 213, 237, 0.14)' : 'rgba(67, 213, 237, 0.10)');
  ribbonGrad.addColorStop(0.68, theme === 'dark' ? 'rgba(136, 85, 255, 0.16)' : 'rgba(136, 85, 255, 0.08)');
  ribbonGrad.addColorStop(1, 'rgba(52, 120, 255, 0)');
  ctx.fillStyle = ribbonGrad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.18);
  for (let x = 0; x <= w; x += 28) {
    const wave = Math.sin(x * 0.011 + t * 1.35) * 18 + Math.cos(x * 0.02 - t * 0.9) * 8;
    ctx.lineTo(x, h * 0.16 + wave);
  }
  ctx.lineTo(w, h * 0.38);
  for (let x = w; x >= 0; x -= 28) {
    const wave = Math.sin(x * 0.011 + t * 1.1 + 1.2) * 16;
    ctx.lineTo(x, h * 0.34 + wave);
  }
  ctx.closePath();
  ctx.fill();

  // Soft volumetric diagonal light shafts
  for (let ray = 0; ray < 3; ray++) {
    const rx = w * (0.2 + ray * 0.3) + Math.sin(t * 0.65 + ray) * 26;
    const shaft = ctx.createLinearGradient(rx, 0, rx + 55, h * 0.85);
    shaft.addColorStop(0, theme === 'dark' ? 'rgba(255,255,255,0.065)' : 'rgba(255,255,255,0.16)');
    shaft.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(rx - 18, 0);
    ctx.lineTo(rx + 28, 0);
    ctx.lineTo(rx + 96, h * 0.85);
    ctx.lineTo(rx + 24, h * 0.85);
    ctx.closePath();
    ctx.fill();
  }

  // Luminous drifting bokeh & depth particles
  for (let i = 0; i < 16; i++) {
    const px = ((i * 83 + t * (14 + (i % 5) * 5)) % (w + 40)) - 20;
    const py = ((i * 53 + Math.sin(t * 1.4 + i) * 22 + h) % (h * 0.84));
    const radius = 1.6 + (i % 3) * 1.4;
    const alpha = 0.25 + 0.4 * Math.abs(Math.sin(t * 1.9 + i));
    ctx.fillStyle = i % 3 === 0 ? tone.secondary : i % 3 === 1 ? tone.warm : '#FFFFFF';
    ctx.globalAlpha = alpha * (theme === 'dark' ? 0.8 : 0.55);
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // Floating 3D Glass Word Aura Orb (top-right subtle kinetic focal marker)
  if (highlightWord?.trim()) {
    const label = highlightWord.trim().slice(0, 18);
    ctx.font = '700 11px "Manrope", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const boxW = Math.max(58, textW + 24);
    const boxX = w - boxW - 16;
    const boxY = 34 + Math.sin(t * 2.1) * 3.5;

    ctx.fillStyle = theme === 'dark' ? 'rgba(9, 17, 36, 0.62)' : 'rgba(15, 23, 42, 0.52)';
    ctx.strokeStyle = tone.secondary;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, 24, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, boxX + boxW / 2, boxY + 12.5);
  }

  ctx.restore();
}

function drawArticulatedPerson(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  scale: number,
  phase: number,
  running: boolean,
  color: string,
  highlight: string
) {
  ctx.save();
  const strideAmp = running ? 0.65 : 0.42;
  const armAmp = running ? 0.6 : 0.35;
  const bob = Math.abs(Math.sin(phase)) * (running ? 7 : 3.5) * scale;
  const lean = running ? 0.16 : 0.04;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 2 * scale, 18 * scale, 4.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const hipX = x;
  const hipY = groundY - 38 * scale - bob;
  const shoulderX = hipX + Math.sin(lean) * 28 * scale;
  const shoulderY = hipY - Math.cos(lean) * 28 * scale;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Back leg
  const legA = Math.sin(phase) * strideAmp;
  const kneeAX = hipX + Math.sin(legA) * 20 * scale;
  const kneeAY = hipY + Math.cos(legA) * 20 * scale;
  const footAX = kneeAX + Math.sin(legA - (running ? 0.35 : 0.12)) * 20 * scale;
  const footAY = kneeAY + Math.cos(legA - (running ? 0.35 : 0.12)) * 20 * scale;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 6 * scale;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeAX, kneeAY);
  ctx.lineTo(footAX, footAY);
  ctx.stroke();

  // Back arm
  const armA = -Math.sin(phase) * armAmp;
  ctx.lineWidth = 4.6 * scale;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(shoulderX + Math.sin(armA) * 15 * scale, shoulderY + Math.cos(armA) * 15 * scale);
  ctx.lineTo(
    shoulderX + Math.sin(armA) * 15 * scale + Math.sin(armA + 0.45) * 13 * scale,
    shoulderY + Math.cos(armA) * 15 * scale + Math.cos(armA + 0.45) * 13 * scale
  );
  ctx.stroke();

  ctx.globalAlpha = 1;

  // Torso jacket
  ctx.strokeStyle = highlight;
  ctx.lineWidth = 10 * scale;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Head
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(shoulderX + 2 * scale, shoulderY - 12 * scale, 8.5 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Front leg
  const legB = Math.sin(phase + Math.PI) * strideAmp;
  const kneeBX = hipX + Math.sin(legB) * 20 * scale;
  const kneeBY = hipY + Math.cos(legB) * 20 * scale;
  const footBX = kneeBX + Math.sin(legB - (running ? 0.35 : 0.12)) * 20 * scale;
  const footBY = kneeBY + Math.cos(legB - (running ? 0.35 : 0.12)) * 20 * scale;
  ctx.strokeStyle = color;
  ctx.lineWidth = 6.2 * scale;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeBX, kneeBY);
  ctx.lineTo(footBX, footBY);
  ctx.stroke();

  // Front arm
  const armB = -Math.sin(phase + Math.PI) * armAmp;
  ctx.lineWidth = 4.8 * scale;
  ctx.strokeStyle = highlight;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(shoulderX + Math.sin(armB) * 15 * scale, shoulderY + Math.cos(armB) * 15 * scale);
  ctx.lineTo(
    shoulderX + Math.sin(armB) * 15 * scale + Math.sin(armB + 0.45) * 13 * scale,
    shoulderY + Math.cos(armB) * 15 * scale + Math.cos(armB + 0.45) * 13 * scale
  );
  ctx.stroke();

  ctx.restore();
}

function renderScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  preset: SceneAnimationPreset,
  accentTone: VisualUsageScene['accentTone'],
  theme: 'dark' | 'light',
  highlightWord: string
) {
  const tone = TONE_HEX[accentTone] || TONE_HEX.blue;
  ctx.clearRect(0, 0, w, h);

  if (preset === 'park-walk') {
    // Golden hour sunlit park with walking person
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    if (theme === 'dark') {
      sky.addColorStop(0, '#0D1E3A');
      sky.addColorStop(0.55, '#1D3B63');
      sky.addColorStop(1, '#4C5E7A');
    } else {
      sky.addColorStop(0, '#78B6F8');
      sky.addColorStop(0.6, '#C5E3FE');
      sky.addColorStop(1, '#FDE8C8');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun & volumetric glow
    const sunX = w * 0.76;
    const sunY = h * 0.24;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
    sunGlow.addColorStop(0, 'rgba(255, 232, 163, 0.95)');
    sunGlow.addColorStop(0.35, 'rgba(253, 186, 116, 0.35)');
    sunGlow.addColorStop(1, 'rgba(253, 186, 116, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();

    // Drifting clouds
    ctx.fillStyle = theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.72)';
    for (let i = 0; i < 3; i++) {
      const cx = ((w * 0.22 * (i + 1) + t * (10 + i * 3)) % (w + 140)) - 70;
      const cy = h * (0.14 + i * 0.08);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 42, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 22, cy - 5, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gliding birds
    ctx.strokeStyle = theme === 'dark' ? 'rgba(255,255,255,0.55)' : 'rgba(30,41,59,0.55)';
    ctx.lineWidth = 1.6;
    for (let b = 0; b < 3; b++) {
      const bx = ((w * 0.3 + b * 48 + t * 24) % (w + 80)) - 40;
      const by = h * 0.2 + b * 12 + Math.sin(t * 4 + b) * 4;
      const flap = Math.sin(t * 7 + b * 1.4) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap);
      ctx.stroke();
    }

    // Rolling park hills
    ctx.fillStyle = theme === 'dark' ? '#13332C' : '#65B887';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.quadraticCurveTo(w * 0.28, h * 0.54, w * 0.56, h * 0.65);
    ctx.quadraticCurveTo(w * 0.82, h * 0.58, w, h * 0.66);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Foreground meadow
    ctx.fillStyle = theme === 'dark' ? '#0F2924' : '#4E9F6F';
    ctx.fillRect(0, h * 0.67, w, h * 0.33);

    // Park walkway path
    ctx.fillStyle = theme === 'dark' ? '#243149' : '#E7DCC6';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.lineTo(w, h * 0.74);
    ctx.lineTo(w, h * 0.94);
    ctx.lineTo(0, h * 0.96);
    ctx.closePath();
    ctx.fill();

    // Swaying park trees
    const treePositions = [0.12, 0.34, 0.66, 0.88];
    treePositions.forEach((ratio, idx) => {
      const tx = w * ratio;
      const ty = h * 0.69;
      const sway = Math.sin(t * 1.6 + idx * 1.3) * 4;
      ctx.strokeStyle = theme === 'dark' ? '#3B2C24' : '#6D4C3D';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 16);
      ctx.lineTo(tx + sway * 0.3, ty - 34);
      ctx.stroke();

      ctx.fillStyle = theme === 'dark' ? '#1A4D3E' : '#3C8D5E';
      ctx.beginPath();
      ctx.arc(tx + sway, ty - 48, 28, 0, Math.PI * 2);
      ctx.arc(tx - 16 + sway * 0.8, ty - 36, 20, 0, Math.PI * 2);
      ctx.arc(tx + 18 + sway * 0.8, ty - 35, 20, 0, Math.PI * 2);
      ctx.fill();
    });

    // Park bench
    const benchX = w * 0.52;
    const benchY = h * 0.71;
    ctx.fillStyle = theme === 'dark' ? '#6D4C3D' : '#8B5E3C';
    ctx.fillRect(benchX - 24, benchY - 12, 48, 6);
    ctx.fillRect(benchX - 24, benchY - 3, 48, 5);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(benchX - 20, benchY + 2, 3, 12);
    ctx.fillRect(benchX + 17, benchY + 2, 3, 12);

    // Walking person striding smoothly along the park path
    const walkX = ((t * 42 + w * 0.25) % (w + 90)) - 45;
    const walkY = h * 0.85;
    drawArticulatedPerson(
      ctx,
      walkX,
      walkY,
      1.08,
      t * 5.2,
      false,
      theme === 'dark' ? '#E2E8F0' : '#1E293B',
      tone.primary
    );

    // Floating sunlit pollen / leaves
    for (let p = 0; p < 14; p++) {
      const px = ((p * 67 + t * (16 + (p % 4) * 5)) % w);
      const py = h * 0.35 + ((p * 29 + Math.sin(t * 2 + p) * 18) % (h * 0.45));
      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (preset === 'office-typing') {
    // Modern creative workspace with live animated typing monitor & hands
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, theme === 'dark' ? '#091124' : '#DCE7FA');
    bg.addColorStop(1, theme === 'dark' ? '#162544' : '#EFF4FF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Window with evening skyline
    ctx.fillStyle = theme === 'dark' ? '#060B17' : '#BDD5FB';
    ctx.fillRect(w * 0.08, h * 0.08, w * 0.84, h * 0.56);
    for (let i = 0; i < 12; i++) {
      const bw = 24 + (i % 3) * 14;
      const bh = 38 + ((i * 23) % 75);
      const bx = w * 0.1 + i * 38;
      ctx.fillStyle = theme === 'dark' ? '#101D38' : '#96B5EA';
      ctx.fillRect(bx, h * 0.64 - bh, bw, bh);
      if (theme === 'dark') {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(67,213,237,0.45)' : 'rgba(251,191,36,0.45)';
        ctx.fillRect(bx + 6, h * 0.64 - bh + 10, 5, 5);
        ctx.fillRect(bx + 14, h * 0.64 - bh + 22, 5, 5);
      }
    }

    // Desk surface
    ctx.fillStyle = theme === 'dark' ? '#1C2944' : '#CBD5E1';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    // Monitor frame
    const mx = w * 0.28;
    const my = h * 0.16;
    const mw = w * 0.44;
    const mh = h * 0.45;
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 12);
    ctx.fill();
    ctx.strokeStyle = tone.primary;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Monitor stand
    ctx.fillStyle = '#334155';
    ctx.fillRect(w * 0.48, my + mh, w * 0.04, 24);
    ctx.fillRect(w * 0.42, my + mh + 20, w * 0.16, 6);

    // Animated typing text lines on monitor
    const typedChars = Math.floor((t * 14) % 48);
    ctx.fillStyle = tone.secondary;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    const line1 = `> ${(highlightWord || 'work').toLowerCase()}...`.slice(0, Math.max(2, Math.min(20, typedChars)));
    ctx.fillText(line1, mx + 18, my + 36);

    // Animated document bars appearing
    const barProgress = (t * 0.45) % 1;
    for (let r = 0; r < 4; r++) {
      const targetWidth = mw - 44 - (r % 2) * 38;
      const curW = Math.max(12, Math.min(targetWidth, targetWidth * ((barProgress * 4) - r + 0.5)));
      ctx.fillStyle = r === 0 ? tone.primary : 'rgba(148,163,184,0.38)';
      ctx.beginPath();
      ctx.roundRect(mx + 18, my + 52 + r * 18, curW, 7, 3.5);
      ctx.fill();
    }

    // Blinking cursor
    if (Math.floor(t * 2.5) % 2 === 0) {
      ctx.fillStyle = tone.secondary;
      ctx.fillRect(mx + 18 + line1.length * 8.2, my + 24, 2.5, 14);
    }

    // Keyboard + animated typing hands
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(w * 0.31, h * 0.76, w * 0.38, 28, 6);
    ctx.fill();
    for (let k = 0; k < 10; k++) {
      const pressed = Math.floor(t * 9) % 10 === k;
      ctx.fillStyle = pressed ? tone.secondary : '#334155';
      ctx.fillRect(w * 0.33 + k * 19, h * 0.78 + (pressed ? 1.5 : 0), 14, 8);
    }

    // Animated hands tapping keyboard
    const leftTap = Math.sin(t * 12) * 4;
    const rightTap = Math.sin(t * 12 + 2.2) * 4;
    ctx.fillStyle = '#E2A88B';
    ctx.beginPath();
    ctx.ellipse(w * 0.41, h * 0.85 + leftTap, 18, 10, -0.2, 0, Math.PI * 2);
    ctx.ellipse(w * 0.59, h * 0.85 + rightTap, 18, 10, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Coffee mug + rising steam
    const cupX = w * 0.8;
    const cupY = h * 0.73;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(cupX, cupY, 26, 30, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    for (let s = 0; s < 3; s++) {
      ctx.beginPath();
      const sx = cupX + 6 + s * 7;
      ctx.moveTo(sx, cupY - 4);
      ctx.quadraticCurveTo(sx + Math.sin(t * 3 + s) * 6, cupY - 16, sx, cupY - 28 - ((t * 12 + s * 7) % 14));
      ctx.stroke();
    }
    return;
  }

  if (preset === 'spatial-cube') {
    // 3D Isometric Spatial Architecture (for prepositions like in, on, at, inside, under)
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, theme === 'dark' ? '#091227' : '#E7F0FF');
    bg.addColorStop(1, theme === 'dark' ? '#131D3B' : '#F4F7FF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52 + Math.sin(t * 1.5) * 4;
    const sz = 78;

    // Back faces
    ctx.fillStyle = theme === 'dark' ? 'rgba(52,120,255,0.14)' : 'rgba(65,105,245,0.14)';
    ctx.strokeStyle = tone.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - sz);
    ctx.lineTo(cx + sz * 1.15, cy - sz * 0.45);
    ctx.lineTo(cx, cy + sz * 0.1);
    ctx.lineTo(cx - sz * 1.15, cy - sz * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Left wall
    ctx.fillStyle = theme === 'dark' ? 'rgba(136,85,255,0.14)' : 'rgba(135,86,234,0.12)';
    ctx.beginPath();
    ctx.moveTo(cx - sz * 1.15, cy - sz * 0.45);
    ctx.lineTo(cx, cy + sz * 0.1);
    ctx.lineTo(cx, cy + sz * 0.9);
    ctx.lineTo(cx - sz * 1.15, cy + sz * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right wall
    ctx.fillStyle = theme === 'dark' ? 'rgba(67,213,237,0.12)' : 'rgba(67,213,237,0.15)';
    ctx.beginPath();
    ctx.moveTo(cx + sz * 1.15, cy - sz * 0.45);
    ctx.lineTo(cx, cy + sz * 0.1);
    ctx.lineTo(cx, cy + sz * 0.9);
    ctx.lineTo(cx + sz * 1.15, cy + sz * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing levitating spatial orb showing exact relation (in/on/at)
    const lowerWord = (highlightWord || '').toLowerCase();
    let orbY = cy - sz * 0.08 + Math.sin(t * 3) * 8; // inside ("in")
    if (lowerWord === 'on' || lowerWord === 'onto' || lowerWord === 'over') {
      orbY = cy - sz * 0.72 + Math.sin(t * 3) * 6;
    } else if (lowerWord === 'under' || lowerWord === 'below') {
      orbY = cy + sz * 1.05 + Math.sin(t * 3) * 4;
    }
    const orbGlow = ctx.createRadialGradient(cx, orbY, 4, cx, orbY, 36);
    orbGlow.addColorStop(0, tone.secondary);
    orbGlow.addColorStop(0.5, tone.primary);
    orbGlow.addColorStop(1, 'rgba(52,120,255,0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(cx, orbY, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, orbY, 10, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (preset === 'motion-run') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, theme === 'dark' ? '#101B38' : '#93C5FD');
    bg.addColorStop(0.65, theme === 'dark' ? '#1F2D54' : '#FDE68A');
    bg.addColorStop(1, theme === 'dark' ? '#0C1324' : '#334155');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Road & rushing dashes
    ctx.fillStyle = theme === 'dark' ? '#172036' : '#475569';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    ctx.fillStyle = tone.secondary;
    for (let d = 0; d < 8; d++) {
      const dx = w - (((t * 180 + d * 80) % (w + 100)) - 50);
      ctx.fillRect(dx, h * 0.83, 36, 4);
    }

    // Speed lines
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let l = 0; l < 6; l++) {
      const lx = w - ((t * 240 + l * 110) % (w + 120));
      const ly = h * 0.25 + l * 22;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 45, ly);
      ctx.stroke();
    }

    drawArticulatedPerson(
      ctx,
      w * 0.46,
      h * 0.82,
      1.15,
      t * 9.5,
      true,
      theme === 'dark' ? '#F8FAFC' : '#0F172A',
      tone.primary
    );
    return;
  }

  if (preset === 'conversation') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, theme === 'dark' ? '#131632' : '#EDE9FE');
    bg.addColorStop(1, theme === 'dark' ? '#1B254B' : '#E0F2FE');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Warm floating bokeh lights
    for (let i = 0; i < 10; i++) {
      const bx = (w * (0.1 + i * 0.09) + Math.sin(t + i) * 14);
      const by = h * 0.22 + (i % 3) * 28 + Math.cos(t * 0.8 + i) * 8;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(67,213,237,0.15)' : 'rgba(136,85,255,0.18)';
      ctx.beginPath();
      ctx.arc(bx, by, 14 + (i % 3) * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Two people talking
    const p1x = w * 0.3;
    const p2x = w * 0.7;
    const floorY = h * 0.84;
    ctx.fillStyle = theme === 'dark' ? '#0D1529' : '#CBD5E1';
    ctx.fillRect(0, floorY, w, h - floorY);

    // Left figure
    ctx.fillStyle = tone.primary;
    ctx.beginPath();
    ctx.arc(p1x, floorY - 68 + Math.sin(t * 2) * 2, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(p1x - 16, floorY - 50, 32, 50, 12);
    ctx.fill();

    // Right figure
    ctx.fillStyle = tone.secondary;
    ctx.beginPath();
    ctx.arc(p2x, floorY - 68 + Math.cos(t * 2) * 2, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(p2x - 16, floorY - 50, 32, 50, 12);
    ctx.fill();

    // Animated floating speech bubbles alternating
    const pulse = (Math.sin(t * 2.4) + 1) * 0.5;
    ctx.fillStyle = theme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.roundRect(w * 0.36, h * 0.22 - pulse * 6, 118, 34, 14);
    ctx.fill();
    ctx.fillStyle = tone.primary;
    ctx.fillRect(w * 0.39, h * 0.255 - pulse * 6, 68, 5);

    ctx.fillStyle = theme === 'dark' ? 'rgba(52,120,255,0.28)' : 'rgba(52,120,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(w * 0.45, h * 0.39 + pulse * 6, 124, 34, 14);
    ctx.fill();
    ctx.fillStyle = tone.secondary;
    ctx.fillRect(w * 0.48, h * 0.425 + pulse * 6, 74, 5);
    return;
  }

  if (preset === 'time-cycle') {
    const cycle = (Math.sin(t * 0.6) + 1) * 0.5;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, theme === 'dark' ? '#0A132C' : '#60A5FA');
    bg.addColorStop(1, theme === 'dark' ? '#1E2A4A' : '#FDE68A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Rising/setting orb arc
    const angle = Math.PI + cycle * Math.PI;
    const ox = w * 0.5 + Math.cos(angle) * w * 0.34;
    const oy = h * 0.7 + Math.sin(angle) * h * 0.48;
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.arc(ox, oy, 18, 0, Math.PI * 2);
    ctx.fill();

    // Precision animated clock
    const cx = w * 0.5;
    const cy = h * 0.48;
    const r = 64;
    ctx.fillStyle = theme === 'dark' ? 'rgba(16,24,43,0.85)' : 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tone.primary;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Clock hands
    ctx.strokeStyle = theme === 'dark' ? '#F8FAFC' : '#1E293B';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(t * 0.4 - Math.PI / 2) * 32, cy + Math.sin(t * 0.4 - Math.PI / 2) * 32);
    ctx.stroke();

    ctx.strokeStyle = tone.secondary;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(t * 2.4 - Math.PI / 2) * 48, cy + Math.sin(t * 2.4 - Math.PI / 2) * 48);
    ctx.stroke();
    return;
  }

  if (preset === 'study-desk') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, theme === 'dark' ? '#0D1429' : '#EEF2FF');
    bg.addColorStop(1, theme === 'dark' ? '#1A2342' : '#E0E7FF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Desk
    ctx.fillStyle = theme === 'dark' ? '#1E293B' : '#CBD5E1';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    // Open book with softly turning page
    const bx = w * 0.5;
    const by = h * 0.7;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - 55, by - 14, bx - 105, by - 4);
    ctx.lineTo(bx - 98, by - 54);
    ctx.quadraticCurveTo(bx - 48, by - 64, bx, by - 46);
    ctx.quadraticCurveTo(bx + 48, by - 64, bx + 98, by - 54);
    ctx.lineTo(bx + 105, by - 4);
    ctx.quadraticCurveTo(bx + 55, by - 14, bx, by);
    ctx.fill();
    ctx.strokeStyle = tone.primary;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Animated flipping page
    const flip = Math.sin(t * 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(bx, by - 2);
    ctx.quadraticCurveTo(bx + flip * 55, by - 42, bx + flip * 92, by - 52);
    ctx.lineTo(bx, by - 46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tone.secondary;
    ctx.stroke();

    // Rising illuminated ideas / sparkles
    for (let i = 0; i < 12; i++) {
      const px = bx + Math.sin(t * 1.4 + i * 1.1) * 75;
      const py = by - 55 - ((t * 28 + i * 19) % 110);
      ctx.fillStyle = i % 2 === 0 ? tone.secondary : tone.warm;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (preset === 'fantasy-castle') {
    // Enchanted twilight storybook sky with floating glowing castle, stars & aurora
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === 'dark') {
      sky.addColorStop(0, '#0B0A28');
      sky.addColorStop(0.55, '#1F1B52');
      sky.addColorStop(1, '#312E81');
    } else {
      sky.addColorStop(0, '#4338CA');
      sky.addColorStop(0.55, '#818CF8');
      sky.addColorStop(1, '#FDE68A');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Twinkling storybook stars
    for (let s = 0; s < 24; s++) {
      const sx = (s * 47 + 19) % w;
      const sy = (s * 29 + 11) % (h * 0.58);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + s));
      ctx.fillStyle = `rgba(255, 250, 220, ${twinkle.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s % 3 === 0 ? 2.2 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crescent moon with halo
    const moonX = w * 0.2;
    const moonY = h * 0.22;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 72);
    moonGlow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    moonGlow.addColorStop(0.4, 'rgba(196, 181, 253, 0.28)');
    moonGlow.addColorStop(1, 'rgba(196, 181, 253, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Floating island & fairy-tale towers gently levitating
    const floatY = Math.sin(t * 1.4) * 6;
    const cx = w * 0.54;
    const baseY = h * 0.72 + floatY;

    // Floating rock base
    ctx.fillStyle = theme === 'dark' ? '#1E1B4B' : '#475569';
    ctx.beginPath();
    ctx.moveTo(cx - 115, baseY);
    ctx.lineTo(cx + 115, baseY);
    ctx.lineTo(cx + 68, baseY + 42);
    ctx.lineTo(cx, baseY + 62);
    ctx.lineTo(cx - 72, baseY + 38);
    ctx.closePath();
    ctx.fill();

    // Castle main body & 3 spires
    ctx.fillStyle = theme === 'dark' ? '#312E81' : '#F8FAFC';
    ctx.fillRect(cx - 72, baseY - 62, 144, 62);
    ctx.fillRect(cx - 88, baseY - 94, 34, 94);
    ctx.fillRect(cx + 54, baseY - 94, 34, 94);
    ctx.fillRect(cx - 22, baseY - 122, 44, 122);

    // Conical spire roofs
    const drawRoof = (rx: number, ry: number, rw: number, rh: number) => {
      ctx.fillStyle = tone.primary;
      ctx.beginPath();
      ctx.moveTo(rx - rw / 2, ry);
      ctx.lineTo(rx, ry - rh);
      ctx.lineTo(rx + rw / 2, ry);
      ctx.closePath();
      ctx.fill();
    };
    drawRoof(cx - 71, baseY - 94, 44, 38);
    drawRoof(cx + 71, baseY - 94, 44, 38);
    drawRoof(cx, baseY - 122, 56, 48);

    // Glowing castle windows
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(cx - 8, baseY - 98, 16, 22);
    ctx.fillRect(cx - 76, baseY - 72, 10, 14);
    ctx.fillRect(cx + 66, baseY - 72, 10, 14);
    ctx.beginPath();
    ctx.arc(cx, baseY - 14, 14, Math.PI, 0);
    ctx.fill();

    // Orbiting magic firefly trail
    for (let m = 0; m < 10; m++) {
      const a = t * 1.4 + m * 0.62;
      const mx = cx + Math.cos(a) * 132;
      const my = baseY - 58 + Math.sin(a * 1.5) * 34;
      ctx.fillStyle = m % 2 === 0 ? tone.secondary : '#FDE047';
      ctx.beginPath();
      ctx.arc(mx, my, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (preset === 'drama-stage') {
    // Cinematic theater stage with warm sweeping spotlights & silhouettes
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, theme === 'dark' ? '#120A22' : '#312E81');
    bg.addColorStop(1, theme === 'dark' ? '#1E1B3A' : '#4C1D95');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sweeping spotlight beams
    const beamOffset = Math.sin(t * 1.1) * 44;
    const drawBeam = (topX: number, bottomX: number, color: string) => {
      const grad = ctx.createLinearGradient(topX, 0, bottomX, h * 0.85);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX - 10, 0);
      ctx.lineTo(topX + 10, 0);
      ctx.lineTo(bottomX + 78, h * 0.86);
      ctx.lineTo(bottomX - 78, h * 0.86);
      ctx.closePath();
      ctx.fill();
    };
    drawBeam(w * 0.22, w * 0.42 + beamOffset, 'rgba(251, 191, 36, 0.28)');
    drawBeam(w * 0.78, w * 0.58 - beamOffset, 'rgba(67, 213, 237, 0.25)');

    // Stage floor
    ctx.fillStyle = theme === 'dark' ? '#141229' : '#1E1B4B';
    ctx.fillRect(0, h * 0.76, w, h * 0.24);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.82, 160, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Velvet theater curtains left & right
    ctx.fillStyle = '#881337';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.14, 0);
    ctx.quadraticCurveTo(w * 0.08, h * 0.45, w * 0.12, h * 0.82);
    ctx.lineTo(0, h * 0.82);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w * 0.86, 0);
    ctx.quadraticCurveTo(w * 0.92, h * 0.45, w * 0.88, h * 0.82);
    ctx.lineTo(w, h * 0.82);
    ctx.closePath();
    ctx.fill();

    // Expressive speaker silhouette on stage
    drawArticulatedPerson(ctx, w * 0.5, h * 0.82, 1.12, t * 2.2, false, '#F8FAFC', tone.primary);
    return;
  }

  if (preset === 'travel-voyage') {
    // Scenic sunset ocean horizon with gliding sailboat & compass rings
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    if (theme === 'dark') {
      sky.addColorStop(0, '#0C1633');
      sky.addColorStop(0.65, '#312E81');
      sky.addColorStop(1, '#F97316');
    } else {
      sky.addColorStop(0, '#38BDF8');
      sky.addColorStop(0.6, '#FDBA74');
      sky.addColorStop(1, '#FDE68A');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.62);

    // Setting sun
    const sunX = w * 0.68;
    const sunY = h * 0.56;
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Ocean base
    const sea = ctx.createLinearGradient(0, h * 0.6, 0, h);
    sea.addColorStop(0, theme === 'dark' ? '#1E3A8A' : '#0284C7');
    sea.addColorStop(1, theme === 'dark' ? '#091126' : '#0369A1');
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.6, w, h * 0.4);

    // Shimmering animated water waves
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const wy = h * 0.68 + row * 22;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = wy + Math.sin(x * 0.03 + t * 2.5 + row) * 4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Gliding sailboat bobbing gently on waves
    const boatX = ((t * 32 + w * 0.24) % (w + 120)) - 60;
    const boatY = h * 0.68 + Math.sin(t * 3) * 4;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(boatX - 34, boatY);
    ctx.lineTo(boatX + 34, boatY);
    ctx.lineTo(boatX + 22, boatY + 14);
    ctx.lineTo(boatX - 24, boatY + 14);
    ctx.closePath();
    ctx.fill();

    // Main sail
    ctx.fillStyle = tone.secondary;
    ctx.beginPath();
    ctx.moveTo(boatX, boatY - 56);
    ctx.lineTo(boatX + 30, boatY - 4);
    ctx.lineTo(boatX, boatY - 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = tone.primary;
    ctx.beginPath();
    ctx.moveTo(boatX - 4, boatY - 46);
    ctx.lineTo(boatX - 24, boatY - 4);
    ctx.lineTo(boatX - 4, boatY - 4);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Default: nature-bloom (blooming petals, aurora light, fireflies)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, theme === 'dark' ? '#0C142A' : '#E0F2FE');
  bg.addColorStop(1, theme === 'dark' ? '#1E1B4B' : '#FCE7F3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const breathe = 1 + Math.sin(t * 1.8) * 0.08;
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2 + t * 0.25;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = p % 2 === 0 ? tone.primary : tone.secondary;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(36 * breathe, 0, 38 * breathe, 16 * breathe, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = tone.warm;
  ctx.beginPath();
  ctx.arc(cx, cy, 14 * breathe, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 16; i++) {
    const fx = (w * ((i * 19) % 100)) / 100 + Math.sin(t * 1.5 + i) * 14;
    const fy = h - ((t * 22 + i * 24) % (h + 20));
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function AnimatedSceneCanvas({
  preset,
  accentTone,
  theme,
  isPlaying,
  staticSnapshotTime = 2.4,
  highlightWord = '',
  speed = 1,
}: AnimatedSceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 560;
    const height = 315;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const tone = TONE_HEX[accentTone] || TONE_HEX.blue;

    const drawFrame = (timeSec: number) => {
      renderScene(ctx, width, height, timeSec, preset, accentTone, theme, highlightWord);
      drawCinematicAtmosphere(ctx, width, height, timeSec, tone, theme, highlightWord);
    };

    if (!isPlaying) {
      drawFrame(staticSnapshotTime);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const elapsed = ((now - start) / 1000) * speed + staticSnapshotTime;
      drawFrame(elapsed);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(rafId);
  }, [preset, accentTone, theme, isPlaying, staticSnapshotTime, highlightWord, speed]);

  return <canvas ref={canvasRef} className="w-full h-full object-cover block" />;
}
