import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrowRight } from 'lucide-react';

interface ClaimLensLogoRevealProps {
  onComplete: () => void;
  onSkip: () => void;
  durationSeconds?: number;
}

type GlyphShapeData = { width: number; shapes: THREE.Shape[] };
type GlyphShapeBuilder = () => { width: number; shape: THREE.Shape };

function rdpSimplifyClosed(pts: Array<[number, number]>, eps: number): Array<[number, number]> {
  if (pts.length <= 4) return pts;
  const distSqSeg = (p: [number, number], a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-8) return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
    const px = a[0] + t * dx;
    const py = a[1] + t * dy;
    return (p[0] - px) ** 2 + (p[1] - py) ** 2;
  };
  const rdp = (slice: Array<[number, number]>): Array<[number, number]> => {
    if (slice.length <= 2) return slice;
    let maxD = 0;
    let idx = 0;
    const end = slice.length - 1;
    for (let i = 1; i < end; i += 1) {
      const d = distSqSeg(slice[i], slice[0], slice[end]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps * eps) {
      const left = rdp(slice.slice(0, idx + 1));
      const right = rdp(slice.slice(idx));
      return left.slice(0, -1).concat(right);
    }
    return [slice[0], slice[end]];
  };

  // Split closed loop across its farthest point so endpoints are preserved cleanly
  const half = Math.floor(pts.length / 2);
  const firstHalf = rdp(pts.slice(0, half + 1));
  const secondHalf = rdp(pts.slice(half).concat([pts[0]]));
  return firstHalf.slice(0, -1).concat(secondHalf.slice(0, -1));
}

function traceAlphaContours(alpha: Uint8Array, w: number, h: number, thresh = 128): Array<Array<[number, number]>> {
  const interp = (v1: number, v2: number) => {
    const d = v2 - v1;
    if (Math.abs(d) < 1e-5) return 0.5;
    return Math.min(0.998, Math.max(0.002, (thresh - v1) / d));
  };
  const edgePt = (x: number, y: number, e: number, tl: number, tr: number, br: number, bl: number) => {
    if (e === 0) return { k: `H_${x}_${y}`, x: x + interp(tl, tr), y };
    if (e === 1) return { k: `V_${x + 1}_${y}`, x: x + 1, y: y + interp(tr, br) };
    if (e === 2) return { k: `H_${x}_${y + 1}`, x: x + interp(bl, br), y: y + 1 };
    return { k: `V_${x}_${y}`, x, y: y + interp(tl, bl) };
  };
  const table: Record<number, Array<[number, number]>> = {
    1: [[3, 2]],
    2: [[2, 1]],
    3: [[3, 1]],
    4: [[1, 0]],
    6: [[2, 0]],
    7: [[3, 0]],
    8: [[0, 3]],
    9: [[0, 2]],
    11: [[0, 1]],
    12: [[1, 3]],
    13: [[1, 2]],
    14: [[2, 3]],
  };
  const adj = new Map<string, string[]>();
  const pts = new Map<string, [number, number]>();
  const addSeg = (p1: { k: string; x: number; y: number }, p2: { k: string; x: number; y: number }) => {
    pts.set(p1.k, [p1.x, p1.y]);
    pts.set(p2.k, [p2.x, p2.y]);
    let l1 = adj.get(p1.k);
    if (!l1) {
      l1 = [];
      adj.set(p1.k, l1);
    }
    let l2 = adj.get(p2.k);
    if (!l2) {
      l2 = [];
      adj.set(p2.k, l2);
    }
    l1.push(p2.k);
    l2.push(p1.k);
  };

  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const tl = alpha[y * w + x];
      const tr = alpha[y * w + x + 1];
      const br = alpha[(y + 1) * w + x + 1];
      const bl = alpha[(y + 1) * w + x];
      const c =
        (tl >= thresh ? 8 : 0) |
        (tr >= thresh ? 4 : 0) |
        (br >= thresh ? 2 : 0) |
        (bl >= thresh ? 1 : 0);
      if (c === 0 || c === 15) continue;
      let pairs: Array<[number, number]>;
      if (c === 5) {
        pairs = (tl + tr + br + bl) / 4 >= thresh ? [[3, 0], [1, 2]] : [[3, 2], [1, 0]];
      } else if (c === 10) {
        pairs = (tl + tr + br + bl) / 4 >= thresh ? [[0, 1], [2, 3]] : [[0, 3], [2, 1]];
      } else {
        pairs = table[c];
      }
      for (const [e1, e2] of pairs) {
        addSeg(edgePt(x, y, e1, tl, tr, br, bl), edgePt(x, y, e2, tl, tr, br, bl));
      }
    }
  }

  const visited = new Set<string>();
  const loops: Array<Array<[number, number]>> = [];
  for (const startKey of adj.keys()) {
    if (visited.has(startKey)) continue;
    const loop: Array<[number, number]> = [];
    let curr: string | undefined = startKey;
    let prev: string | null = null;
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      const pt = pts.get(curr);
      if (pt) loop.push(pt);
      const nbrs: string[] = adj.get(curr) ?? [];
      const next: string | undefined = nbrs.find((n: string) => n !== prev && !visited.has(n));
      prev = curr;
      curr = next;
    }
    if (loop.length >= 4) loops.push(loop);
  }
  return loops;
}

function pointInPoly(pt: THREE.Vector2, poly: THREE.Vector2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

async function buildCinzelDecorativeWordmark(letters: string[]): Promise<GlyphShapeData[] | null> {
  if (typeof document === 'undefined' || !document.fonts) return null;
  try {
    await Promise.race([
      document.fonts.load('700 180px "Cinzel Decorative"', 'CLAIMLENS'),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1400)),
    ]);
    if (!document.fonts.check('700 180px "Cinzel Decorative"', 'CLAIMLENS')) {
      return null;
    }
  } catch {
    return null;
  }

  const size = 280;
  const fontPx = 180;
  const worldScale = 1.32 / fontPx;
  const baselineY = 198;
  const capMidY = 132;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const cache = new Map<string, GlyphShapeData>();
  const results: GlyphShapeData[] = [];

  for (const ch of letters) {
    const cached = cache.get(ch);
    if (cached) {
      results.push(cached);
      continue;
    }

    ctx.clearRect(0, 0, size, size);
    ctx.font = `700 ${fontPx}px "Cinzel Decorative", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, size / 2, baselineY);

    const measuredW = Math.max(48, ctx.measureText(ch).width);
    const img = ctx.getImageData(0, 0, size, size).data;
    const alpha = new Uint8Array(size * size);
    for (let y = 2; y < size - 2; y += 1) {
      for (let x = 2; x < size - 2; x += 1) {
        alpha[y * size + x] = img[(y * size + x) * 4 + 3];
      }
    }

    const rawLoops = traceAlphaContours(alpha, size, size, 128);
    const polyEntries: Array<{ pts: THREE.Vector2[]; absArea: number }> = [];

    for (const raw of rawLoops) {
      const simplified = rdpSimplifyClosed(raw, 0.42);
      if (simplified.length < 3) continue;
      const vecs = simplified.map(
        ([px, py]) => new THREE.Vector2((px - size / 2) * worldScale, (capMidY - py) * worldScale),
      );
      const absArea = Math.abs(THREE.ShapeUtils.area(vecs));
      if (absArea < 0.002) continue;
      polyEntries.push({ pts: vecs, absArea });
    }

    if (polyEntries.length === 0) return null;
    polyEntries.sort((a, b) => b.absArea - a.absArea);

    const depths = polyEntries.map((entry, idx) => {
      let depth = 0;
      const sample = entry.pts[0];
      for (let j = 0; j < idx; j += 1) {
        if (pointInPoly(sample, polyEntries[j].pts)) depth += 1;
      }
      return { idx, depth, entry };
    });

    const outerShapes = new Map<number, { shape: THREE.Shape; poly: THREE.Vector2[] }>();
    for (const item of depths) {
      if (item.depth % 2 === 0) {
        const pts = [...item.entry.pts];
        if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
        outerShapes.set(item.idx, { shape: new THREE.Shape(pts), poly: item.entry.pts });
      }
    }

    for (const item of depths) {
      if (item.depth % 2 === 1) {
        const sample = item.entry.pts[0];
        let parentIdx = -1;
        for (let j = item.idx - 1; j >= 0; j -= 1) {
          if (depths[j].depth === item.depth - 1 && pointInPoly(sample, polyEntries[j].pts)) {
            parentIdx = j;
            break;
          }
        }
        const parent = outerShapes.get(parentIdx);
        if (parent) {
          const holePts = [...item.entry.pts];
          if (!THREE.ShapeUtils.isClockWise(holePts)) holePts.reverse();
          parent.shape.holes.push(new THREE.Path(holePts));
        }
      }
    }

    const shapes = Array.from(outerShapes.values()).map((o) => o.shape);
    if (shapes.length === 0) return null;

    const glyphData: GlyphShapeData = {
      width: measuredW * worldScale,
      shapes,
    };
    cache.set(ch, glyphData);
    results.push(glyphData);
  }

  return results;
}

function buildFallbackGlyphShapes(): Record<string, GlyphShapeBuilder> {
  return {
    // Fallback Roman decorative glyphs if Google Font cannot load offline
    C: () => {
      const s = new THREE.Shape();
      // Ornate upper curled beak + wide modulated Roman bowl + lower spur
      s.moveTo(0.38, 0.30);
      s.bezierCurveTo(0.37, 0.45, 0.25, 0.53, 0.05, 0.53);
      s.bezierCurveTo(-0.27, 0.53, -0.44, 0.32, -0.44, 0.0);
      s.bezierCurveTo(-0.44, -0.32, -0.26, -0.53, 0.06, -0.53);
      s.bezierCurveTo(0.24, -0.53, 0.36, -0.45, 0.41, -0.32);
      s.lineTo(0.35, -0.25);
      s.bezierCurveTo(0.27, -0.39, 0.17, -0.44, 0.06, -0.44);
      s.bezierCurveTo(-0.15, -0.44, -0.27, -0.27, -0.27, 0.0);
      s.bezierCurveTo(-0.27, 0.27, -0.15, 0.44, 0.05, 0.44);
      s.bezierCurveTo(0.18, 0.44, 0.26, 0.37, 0.28, 0.24);
      s.quadraticCurveTo(0.30, 0.19, 0.36, 0.22);
      s.closePath();
      return { width: 0.90, shape: s };
    },
    L: () => {
      const s = new THREE.Shape();
      // Flared top bracket serif + Cinzel Decorative sweeping calligraphic tail
      s.moveTo(-0.34, 0.50);
      s.lineTo(-0.04, 0.50);
      s.quadraticCurveTo(-0.04, 0.46, -0.11, 0.43);
      s.lineTo(-0.11, -0.39);
      s.quadraticCurveTo(0.06, -0.42, 0.20, -0.37);
      s.quadraticCurveTo(0.31, -0.33, 0.37, -0.22);
      s.lineTo(0.42, -0.26);
      s.bezierCurveTo(0.37, -0.45, 0.24, -0.55, 0.05, -0.54);
      s.quadraticCurveTo(-0.14, -0.53, -0.34, -0.50);
      s.quadraticCurveTo(-0.26, -0.46, -0.26, -0.38);
      s.lineTo(-0.26, 0.43);
      s.quadraticCurveTo(-0.34, 0.46, -0.34, 0.50);
      s.closePath();
      return { width: 0.78, shape: s };
    },
    A: () => {
      const s = new THREE.Shape();
      // Apex with left swallow-tail flag, thick/thin legs, flared serifs & arched crossbar
      s.moveTo(-0.08, 0.53);
      s.quadraticCurveTo(-0.16, 0.51, -0.20, 0.44);
      s.quadraticCurveTo(-0.14, 0.44, -0.11, 0.41);
      s.lineTo(-0.37, -0.42);
      s.quadraticCurveTo(-0.41, -0.46, -0.46, -0.47);
      s.lineTo(-0.46, -0.50);
      s.lineTo(-0.16, -0.50);
      s.lineTo(-0.16, -0.47);
      s.quadraticCurveTo(-0.24, -0.45, -0.22, -0.39);
      s.lineTo(-0.14, -0.18);
      s.quadraticCurveTo(0.0, -0.13, 0.14, -0.18);
      s.lineTo(0.22, -0.39);
      s.quadraticCurveTo(0.24, -0.45, 0.15, -0.47);
      s.lineTo(0.15, -0.50);
      s.lineTo(0.46, -0.50);
      s.lineTo(0.46, -0.47);
      s.quadraticCurveTo(0.40, -0.46, 0.37, -0.41);
      s.lineTo(0.05, 0.53);
      s.closePath();

      const hole = new THREE.Path();
      hole.moveTo(0.0, 0.26);
      hole.lineTo(0.10, -0.09);
      hole.quadraticCurveTo(0.0, -0.04, -0.10, -0.09);
      hole.closePath();
      s.holes.push(hole);
      return { width: 0.92, shape: s };
    },
    I: () => {
      const s = new THREE.Shape();
      // Concave bracketed Roman column
      s.moveTo(-0.18, 0.50);
      s.lineTo(0.18, 0.50);
      s.lineTo(0.18, 0.47);
      s.quadraticCurveTo(0.08, 0.44, 0.08, 0.37);
      s.lineTo(0.08, -0.37);
      s.quadraticCurveTo(0.08, -0.44, 0.18, -0.47);
      s.lineTo(0.18, -0.50);
      s.lineTo(-0.18, -0.50);
      s.lineTo(-0.18, -0.47);
      s.quadraticCurveTo(-0.08, -0.44, -0.08, -0.37);
      s.lineTo(-0.08, 0.37);
      s.quadraticCurveTo(-0.08, 0.44, -0.18, 0.47);
      s.closePath();
      return { width: 0.38, shape: s };
    },
    M: () => {
      const s = new THREE.Shape();
      // Imperial splayed legs with concave bracketed serifs & crisp central vertex
      s.moveTo(-0.51, 0.50);
      s.lineTo(-0.27, 0.50);
      s.lineTo(0.0, -0.14);
      s.lineTo(0.27, 0.50);
      s.lineTo(0.51, 0.50);
      s.lineTo(0.51, 0.47);
      s.quadraticCurveTo(0.43, 0.44, 0.43, 0.37);
      s.lineTo(0.45, -0.38);
      s.quadraticCurveTo(0.46, -0.45, 0.52, -0.47);
      s.lineTo(0.52, -0.50);
      s.lineTo(0.22, -0.50);
      s.lineTo(0.22, -0.47);
      s.quadraticCurveTo(0.30, -0.45, 0.30, -0.38);
      s.lineTo(0.29, 0.24);
      s.lineTo(0.03, -0.39);
      s.lineTo(-0.03, -0.39);
      s.lineTo(-0.29, 0.24);
      s.lineTo(-0.30, -0.38);
      s.quadraticCurveTo(-0.30, -0.45, -0.22, -0.47);
      s.lineTo(-0.22, -0.50);
      s.lineTo(-0.52, -0.50);
      s.lineTo(-0.52, -0.47);
      s.quadraticCurveTo(-0.46, -0.45, -0.45, -0.38);
      s.lineTo(-0.43, 0.37);
      s.quadraticCurveTo(-0.43, 0.44, -0.51, 0.47);
      s.closePath();
      return { width: 1.08, shape: s };
    },
    E: () => {
      const s = new THREE.Shape();
      // Decorative upturned top & downturned bottom calligraphic beaks
      s.moveTo(-0.34, 0.50);
      s.lineTo(0.24, 0.50);
      s.quadraticCurveTo(0.33, 0.50, 0.36, 0.30);
      s.lineTo(0.31, 0.28);
      s.quadraticCurveTo(0.24, 0.41, 0.14, 0.41);
      s.lineTo(-0.11, 0.41);
      s.lineTo(-0.11, 0.05);
      s.lineTo(0.13, 0.05);
      s.quadraticCurveTo(0.20, 0.06, 0.23, 0.15);
      s.lineTo(0.26, 0.15);
      s.lineTo(0.26, -0.14);
      s.lineTo(0.23, -0.14);
      s.quadraticCurveTo(0.20, -0.05, 0.13, -0.04);
      s.lineTo(-0.11, -0.04);
      s.lineTo(-0.11, -0.41);
      s.lineTo(0.15, -0.41);
      s.quadraticCurveTo(0.26, -0.41, 0.33, -0.27);
      s.lineTo(0.38, -0.30);
      s.quadraticCurveTo(0.34, -0.50, 0.24, -0.50);
      s.lineTo(-0.34, -0.50);
      s.lineTo(-0.34, -0.47);
      s.quadraticCurveTo(-0.26, -0.44, -0.26, -0.37);
      s.lineTo(-0.26, 0.37);
      s.quadraticCurveTo(-0.26, 0.44, -0.34, 0.47);
      s.closePath();
      return { width: 0.74, shape: s };
    },
    N: () => {
      const s = new THREE.Shape();
      // Pointed Roman diagonal with decorative swallow-tail top-left spur
      s.moveTo(-0.42, 0.50);
      s.lineTo(-0.19, 0.50);
      s.lineTo(0.24, -0.21);
      s.lineTo(0.24, 0.37);
      s.quadraticCurveTo(0.24, 0.44, 0.14, 0.47);
      s.lineTo(0.14, 0.50);
      s.lineTo(0.42, 0.50);
      s.lineTo(0.42, 0.47);
      s.quadraticCurveTo(0.34, 0.44, 0.34, 0.37);
      s.lineTo(0.34, -0.51);
      s.lineTo(0.21, -0.51);
      s.lineTo(-0.24, 0.23);
      s.lineTo(-0.24, -0.37);
      s.quadraticCurveTo(-0.24, -0.44, -0.14, -0.47);
      s.lineTo(-0.14, -0.50);
      s.lineTo(-0.42, -0.50);
      s.lineTo(-0.42, -0.47);
      s.quadraticCurveTo(-0.34, -0.44, -0.34, -0.37);
      s.lineTo(-0.34, 0.37);
      s.quadraticCurveTo(-0.34, 0.44, -0.42, 0.47);
      s.closePath();
      return { width: 0.88, shape: s };
    },
    S: () => {
      const s = new THREE.Shape();
      // Sweeping calligraphic S with flared ornamental terminal beaks
      s.moveTo(0.29, 0.26);
      s.quadraticCurveTo(0.23, 0.39, 0.14, 0.42);
      s.bezierCurveTo(0.04, 0.45, -0.07, 0.44, -0.13, 0.38);
      s.bezierCurveTo(-0.20, 0.31, -0.18, 0.20, -0.05, 0.12);
      s.bezierCurveTo(0.08, 0.04, 0.26, -0.02, 0.34, -0.14);
      s.bezierCurveTo(0.41, -0.25, 0.38, -0.41, 0.24, -0.49);
      s.bezierCurveTo(0.11, -0.55, -0.12, -0.54, -0.32, -0.43);
      s.lineTo(-0.37, -0.24);
      s.lineTo(-0.30, -0.21);
      s.bezierCurveTo(-0.22, -0.38, -0.09, -0.44, 0.03, -0.44);
      s.bezierCurveTo(0.15, -0.44, 0.22, -0.36, 0.22, -0.26);
      s.bezierCurveTo(0.22, -0.16, 0.12, -0.10, -0.04, -0.02);
      s.bezierCurveTo(-0.21, 0.06, -0.32, 0.15, -0.32, 0.29);
      s.bezierCurveTo(-0.32, 0.44, -0.17, 0.53, 0.03, 0.53);
      s.bezierCurveTo(0.16, 0.53, 0.27, 0.48, 0.34, 0.42);
      s.lineTo(0.34, 0.26);
      s.closePath();
      return { width: 0.72, shape: s };
    },
  };
}

function createHammeredMetalMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#484848';
  rctx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random hammered bronze/gold micro-pitting
  let seed = 419283;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 2400; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 2 + rand() * 14;
    const shade = Math.floor(95 + rand() * 75);
    const rShade = Math.floor(38 + rand() * 58);

    const g = bctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${shade},${shade},${shade},0.28)`);
    g.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
    bctx.fillStyle = g;
    bctx.beginPath();
    bctx.arc(x, y, rad, 0, Math.PI * 2);
    bctx.fill();

    rctx.fillStyle = `rgba(${rShade},${rShade},${rShade},0.16)`;
    rctx.beginPath();
    rctx.arc(x, y, rad * 0.9, 0, Math.PI * 2);
    rctx.fill();
  }

  // Fine horizontal brushed relief lines
  bctx.strokeStyle = 'rgba(210,210,210,0.06)';
  bctx.lineWidth = 1;
  for (let y = 0; y < size; y += 3) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(size, y + (rand() - 0.5) * 2);
    bctx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 2.2);
  bumpMap.colorSpace = THREE.NoColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.2, 2.2);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { bumpMap, roughnessMap };
}

function createNebulaGlowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  const mainGlow = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.49);
  mainGlow.addColorStop(0, 'rgba(42, 148, 224, 0.62)');
  mainGlow.addColorStop(0.28, 'rgba(22, 92, 178, 0.48)');
  mainGlow.addColorStop(0.58, 'rgba(10, 44, 96, 0.22)');
  mainGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = mainGlow;
  ctx.fillRect(0, 0, size, size);

  // Subtle teal & amber nebula wisps
  const wispOffsets = [
    { x: cx - 72, y: cy - 35, r: 150, color: 'rgba(28, 165, 198, 0.22)' },
    { x: cx + 78, y: cy + 28, r: 165, color: 'rgba(30, 88, 205, 0.24)' },
    { x: cx + 10, y: cy - 55, r: 120, color: 'rgba(218, 156, 68, 0.10)' },
  ];
  for (const w of wispOffsets) {
    const g = ctx.createRadialGradient(w.x, w.y, 4, w.x, w.y, w.r);
    g.addColorStop(0, w.color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClaimLensCrestGroup(
  goldMaterial: THREE.MeshStandardMaterial,
  darkBronzeMaterial: THREE.MeshStandardMaterial,
  prismCoreMaterial: THREE.MeshStandardMaterial,
): THREE.Group {
  const crest = new THREE.Group();

  // 1. Octagonal sculptural shield outer bezel
  const outerShield = new THREE.Shape();
  const rOuter = 1.18;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * rOuter;
    const y = Math.sin(a) * rOuter;
    if (i === 0) outerShield.moveTo(x, y);
    else outerShield.lineTo(x, y);
  }
  outerShield.closePath();

  const innerHole = new THREE.Path();
  const rInner = 0.90;
  for (let i = 7; i >= 0; i -= 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * rInner;
    const y = Math.sin(a) * rInner;
    if (i === 7) innerHole.moveTo(x, y);
    else innerHole.lineTo(x, y);
  }
  innerHole.closePath();
  outerShield.holes.push(innerHole);

  const shieldGeo = new THREE.ExtrudeGeometry(outerShield, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 4,
  });
  shieldGeo.center();
  const shieldMesh = new THREE.Mesh(shieldGeo, goldMaterial);
  crest.add(shieldMesh);

  // 2. Dark inlaid bronze recessed ring + calibration torus
  const bronzeRingGeo = new THREE.TorusGeometry(0.79, 0.055, 18, 64);
  const bronzeRing = new THREE.Mesh(bronzeRingGeo, darkBronzeMaterial);
  bronzeRing.position.z = 0.05;
  crest.add(bronzeRing);

  const goldWireTorus = new THREE.Mesh(
    new THREE.TorusGeometry(1.36, 0.022, 12, 80),
    goldMaterial,
  );
  goldWireTorus.rotation.x = 0.22;
  crest.add(goldWireTorus);

  // 3. Four sculpted optical lens iris blades cradling the central diamond prism
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.24, 0.06);
  bladeShape.quadraticCurveTo(0.56, 0.24, 0.72, 0.62);
  bladeShape.quadraticCurveTo(0.32, 0.56, 0.14, 0.24);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
  });

  for (let i = 0; i < 4; i += 1) {
    const blade = new THREE.Mesh(bladeGeo, goldMaterial);
    blade.rotation.z = (i * Math.PI) / 2;
    blade.position.z = 0.04;
    crest.add(blade);
  }

  // 4. Central faceted ClaimLens crystal prism emblem
  const diamondShape = new THREE.Shape();
  diamondShape.moveTo(0, 0.44);
  diamondShape.lineTo(0.30, 0);
  diamondShape.lineTo(0, -0.44);
  diamondShape.lineTo(-0.30, 0);
  diamondShape.closePath();

  const diamondGeo = new THREE.ExtrudeGeometry(diamondShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  diamondGeo.center();
  const diamondMesh = new THREE.Mesh(diamondGeo, prismCoreMaterial);
  diamondMesh.position.z = 0.09;
  crest.add(diamondMesh);

  return crest;
}

const easeOutCubic = (x: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const easeOutQuint = (x: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 5);
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

export const ClaimLensLogoReveal: React.FC<ClaimLensLogoRevealProps> = ({
  onComplete,
  onSkip,
  durationSeconds = 10,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(durationSeconds);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [webglFallback, setWebglFallback] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Deterministic 10-second completion timer
  useEffect(() => {
    const startMs = performance.now();
    const totalMs = durationSeconds * 1000;
    let completed = false;

    const interval = window.setInterval(() => {
      const elapsed = performance.now() - startMs;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      const remaining = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
      setProgressPct(pct);
      setSecondsLeft(remaining);
      if (elapsed >= totalMs && !completed) {
        completed = true;
        window.clearInterval(interval);
        onCompleteRef.current();
      }
    }, 80);

    return () => window.clearInterval(interval);
  }, [durationSeconds]);

  // Cinematic Three.js Black + Cobalt Nebula + Mandala + Sweeping 3D Gold Relief Logo
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setWebglFallback(true);
      return;
    }

    // Detect software WebGL rasterizers per Three.js reliability guideline
    let isSoftwareGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) {
        setWebglFallback(true);
        return;
      }
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = dbg
        ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : '';
      isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(rendererName);
    } catch {
      setWebglFallback(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.045);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.set(0, 0.05, 8.8);

    // Mandatory PMREM RoomEnvironment for rich metallic gold reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Lighting rig: warm golden sweeping key + cobalt nebula rim + amber glints
    const ambientLight = new THREE.AmbientLight(0x0d1b32, 0.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffe19c, 3.2);
    keyLight.position.set(-4.5, 3.5, 6.0);
    scene.add(keyLight);

    const rimCobaltLight = new THREE.DirectionalLight(0x2878ff, 2.4);
    rimCobaltLight.position.set(3.5, -2.5, -4.5);
    scene.add(rimCobaltLight);

    const warmSweepPoint = new THREE.PointLight(0xffb84d, 16, 22, 1.5);
    warmSweepPoint.position.set(-5.0, 0.6, 3.8);
    scene.add(warmSweepPoint);

    const tealFillPoint = new THREE.PointLight(0x1688b8, 12, 24, 1.4);
    tealFillPoint.position.set(0.0, 0.0, -3.4);
    scene.add(tealFillPoint);

    // Procedural textures & PBR materials
    const { bumpMap: metalBump, roughnessMap: metalRough } = createHammeredMetalMaps();
    const nebulaTex = createNebulaGlowTexture();
    const particleTex = createSoftParticleTexture();

    const goldMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xd7a84f),
      metalness: 0.94,
      roughness: 0.25,
      bumpMap: metalBump,
      bumpScale: 0.022,
      roughnessMap: metalRough,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 1,
    });

    const darkBronzeMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x523b1b),
      metalness: 0.88,
      roughness: 0.36,
      bumpMap: metalBump,
      bumpScale: 0.03,
      envMapIntensity: 1.15,
      transparent: true,
      opacity: 1,
    });

    const prismCoreMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xf5cf7a),
      emissive: new THREE.Color(0x4b2a04),
      emissiveIntensity: 0.35,
      metalness: 0.96,
      roughness: 0.14,
      bumpMap: metalBump,
      bumpScale: 0.01,
      envMapIntensity: 1.75,
      transparent: true,
      opacity: 1,
    });

    // Background Layer 1: Deep cobalt-sapphire nebula glow planes
    const nebulaMatPrimary = new THREE.SpriteMaterial({
      map: nebulaTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const nebulaSpritePrimary = new THREE.Sprite(nebulaMatPrimary);
    nebulaSpritePrimary.position.set(0, 0, -4.6);
    nebulaSpritePrimary.scale.set(13.5, 9.2, 1);
    scene.add(nebulaSpritePrimary);

    const nebulaMatCore = new THREE.SpriteMaterial({
      map: nebulaTex,
      color: 0x3b9eff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const nebulaSpriteCore = new THREE.Sprite(nebulaMatCore);
    nebulaSpriteCore.position.set(0.3, -0.1, -3.9);
    nebulaSpriteCore.scale.set(8.2, 6.2, 1);
    scene.add(nebulaSpriteCore);

    // Act I: ClaimLens Optical Crest Emblem
    const crestGroup = createClaimLensCrestGroup(
      goldMaterial,
      darkBronzeMaterial,
      prismCoreMaterial,
    );
    scene.add(crestGroup);

    // Act II & III: Monumental 3D Sweeping "CLAIMLENS" Wordmark in Cinzel Decorative
    const wordmarkGroup = new THREE.Group();
    scene.add(wordmarkGroup);

    const letters = 'CLAIMLENS'.split('');
    const letterTracking = 0.085;

    const letterEntries: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
      targetX: number;
      startPos: THREE.Vector3;
      startRot: THREE.Euler;
      delaySec: number;
    }> = [];

    let underlineMesh: THREE.Mesh | null = null;
    let underlineMat: THREE.MeshStandardMaterial | null = null;

    const populateWordmark = (glyphList: GlyphShapeData[], bevelSizeVal: number) => {
      const totalRawWidth =
        glyphList.reduce((acc, g) => acc + g.width, 0) +
        letterTracking * (glyphList.length - 1);

      let cursorX = -totalRawWidth / 2;
      glyphList.forEach((glyphData, idx) => {
        const targetX = cursorX + glyphData.width / 2;
        cursorX += glyphData.width + letterTracking;

        const geo = new THREE.ExtrudeGeometry(glyphData.shapes, {
          depth: 0.24,
          bevelEnabled: true,
          bevelThickness: 0.036,
          bevelSize: bevelSizeVal,
          bevelSegments: 4,
          curveSegments: 24,
        });
        geo.computeBoundingBox();
        if (geo.boundingBox) {
          const cz = (geo.boundingBox.min.z + geo.boundingBox.max.z) / 2;
          geo.translate(0, 0, -cz);
        }

        const mat = goldMaterial.clone();
        mat.opacity = 0;

        const mesh = new THREE.Mesh(geo, mat);
        const spreadSide = idx - 4;
        const startPos = new THREE.Vector3(
          targetX * 2.55 + spreadSide * 0.42,
          (idx % 2 === 0 ? 1 : -1) * 0.45,
          4.6 + Math.abs(spreadSide) * 0.55,
        );
        const startRot = new THREE.Euler(
          idx % 2 === 0 ? -0.35 : 0.35,
          spreadSide * -0.24,
          spreadSide * 0.06,
        );

        mesh.position.copy(startPos);
        mesh.rotation.copy(startRot);
        mesh.visible = false;

        wordmarkGroup.add(mesh);
        letterEntries.push({
          mesh,
          mat,
          targetX,
          startPos,
          startRot,
          delaySec: 3.05 + idx * 0.15,
        });
      });

      const underlineGeo = new THREE.BoxGeometry(totalRawWidth * 0.90, 0.024, 0.08);
      underlineMat = goldMaterial.clone();
      underlineMat.opacity = 0;
      underlineMesh = new THREE.Mesh(underlineGeo, underlineMat);
      underlineMesh.position.set(0, -0.78, 0);
      underlineMesh.visible = false;
      wordmarkGroup.add(underlineMesh);
    };

    // Drifting golden & sapphire dust particles
    const particleCount = 150;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    const cGold = new THREE.Color(0xf6c56d);
    const cBlue = new THREE.Color(0x4ea8ff);

    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
      positions[i * 3 + 2] = -3.5 + Math.random() * 8.0;

      velocities[i * 3] = (Math.random() - 0.5) * 0.14;
      velocities[i * 3 + 1] = 0.05 + Math.random() * 0.16;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.12;

      const mixCol = i % 3 === 0 ? cBlue : cGold;
      colors[i * 3] = mixCol.r;
      colors[i * 3 + 1] = mixCol.g;
      colors[i * 3 + 2] = mixCol.b;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.14,
      map: particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Pre-allocated animation scratch variables (zero GC pressure in tick)
    const tmpPos = new THREE.Vector3();
    let disposed = false;
    let contextLost = false;
    let rafId = 0;
    let timeoutId = 0;
    const startClockMs = performance.now();
    let prevClockMs = startClockMs;

    const fitWordmarkScale = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      // Keep monumental "CLAIMLENS" framed comfortably inside viewport across mobile & desktop
      const responsiveScale = aspect < 1.0 ? 0.52 : Math.min(1.04, 0.62 * aspect);
      wordmarkGroup.scale.setScalar(Math.max(0.46, Math.min(1.06, responsiveScale)));
    };
    fitWordmarkScale(width, height);

    void (async () => {
      const cinzelGlyphs = await buildCinzelDecorativeWordmark(letters);
      if (disposed) return;
      if (cinzelGlyphs) {
        populateWordmark(cinzelGlyphs, 0.014);
        return;
      }
      const fallbackBuilders = buildFallbackGlyphShapes();
      const fallbackGlyphs: GlyphShapeData[] = letters.map((ch) => {
        const res = fallbackBuilders[ch]();
        return { width: res.width, shapes: [res.shape] };
      });
      populateWordmark(fallbackGlyphs, 0.022);
    })();

    const handleResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      fitWordmarkScale(w, h);
    };
    window.addEventListener('resize', handleResize);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
      setWebglFallback(true);
    };
    const handleContextRestored = () => {
      contextLost = false;
      setWebglFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const afterDraw = (cb: () => void) => {
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(cb);
        return;
      }
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.TIMEOUT_EXPIRED) {
              timeoutId = window.setTimeout(poll, 16);
            } else {
              gl.deleteSync(sync);
              timeoutId = window.setTimeout(cb, 80);
            }
          };
          timeoutId = window.setTimeout(poll, 16);
          return;
        }
      }
      timeoutId = window.setTimeout(cb, 80);
    };

    const tick = () => {
      if (disposed || contextLost) return;

      const nowMs = performance.now();
      const dt = Math.min(0.1, (nowMs - prevClockMs) / 1000);
      prevClockMs = nowMs;
      const t = (nowMs - startClockMs) / 1000;

      // Global fade-in (0–0.45s) and smooth curtain fade-out (9.35–10.0s)
      const masterFadeIn = easeOutCubic(clamp01(t / 0.55));
      const masterFadeOut = 1 - easeOutCubic(clamp01((t - (durationSeconds - 0.65)) / 0.65));
      const masterAlpha = masterFadeIn * masterFadeOut;

      // Background nebula glow
      nebulaMatPrimary.opacity = (0.35 + 0.52 * easeOutCubic(clamp01(t / 2.2))) * masterFadeOut;
      nebulaMatCore.opacity = (0.18 + 0.34 * Math.sin(t * 0.9) * 0.5 + 0.25) * masterFadeOut;

      // Subtle cinematic camera dolly back across the 10 seconds
      camera.position.z = 8.4 + Math.sin(t * 0.32) * 0.18 + clamp01(t / 10) * 0.85;
      camera.position.x = Math.sin(t * 0.25) * 0.18;
      camera.lookAt(0, 0, 0);

      // Sweeping warm golden highlight tracing across metallic bevels
      warmSweepPoint.position.set(
        -5.8 + clamp01((t - 2.4) / 6.2) * 11.6,
        0.75 + Math.sin(t * 0.8) * 0.45,
        3.6,
      );
      keyLight.position.set(
        Math.sin(t * 0.45) * 5.2,
        3.2 + Math.cos(t * 0.3) * 0.8,
        5.8,
      );

      // ACT I (0.0s -> 3.65s): Sculpted Gold ClaimLens Optical Seal Emblem
      const emblemFadeIn = easeOutCubic(clamp01(t / 0.65));
      const emblemFadeOut = 1 - easeOutCubic(clamp01((t - 2.65) / 1.0));
      const emblemAlpha = emblemFadeIn * emblemFadeOut * masterFadeOut;

      if (emblemAlpha > 0.01) {
        crestGroup.visible = true;
        const pullback = easeOutQuint(clamp01(t / 3.1));
        const scale = 1.48 - pullback * 0.58;
        crestGroup.scale.setScalar(scale);
        crestGroup.position.set(0, 0.05 * (1 - pullback), 2.8 - pullback * 3.8);
        crestGroup.rotation.y = -0.78 * (1 - pullback) + t * 0.14;
        crestGroup.rotation.x = 0.24 * (1 - pullback) - 0.06;
        goldMaterial.opacity = emblemAlpha;
        darkBronzeMaterial.opacity = emblemAlpha;
        prismCoreMaterial.opacity = emblemAlpha;
      } else {
        crestGroup.visible = false;
      }

      // ACT II & III (3.05s -> 10.0s): Monumental 3D Sweeping "CLAIMLENS" Letters
      const wordmarkActive = t >= 3.0;
      wordmarkGroup.visible = wordmarkActive;

      if (wordmarkActive) {
        const settleGlobal = easeOutCubic(clamp01((t - 3.2) / 3.6));
        wordmarkGroup.rotation.y = (1 - settleGlobal) * -0.14 + Math.sin(t * 0.35) * 0.025;
        wordmarkGroup.position.y = Math.sin(t * 0.55) * 0.04;

        for (let i = 0; i < letterEntries.length; i += 1) {
          const entry = letterEntries[i];
          const localProgress = easeOutQuint(clamp01((t - entry.delaySec) / 2.25));

          if (t < entry.delaySec) {
            entry.mesh.visible = false;
            continue;
          }

          entry.mesh.visible = true;
          tmpPos.set(entry.targetX, 0, 0);
          entry.mesh.position.lerpVectors(entry.startPos, tmpPos, localProgress);

          entry.mesh.rotation.x = entry.startRot.x * (1 - localProgress);
          entry.mesh.rotation.y = entry.startRot.y * (1 - localProgress);
          entry.mesh.rotation.z = entry.startRot.z * (1 - localProgress);

          const letterFadeIn = clamp01((t - entry.delaySec) / 0.55);
          entry.mat.opacity = letterFadeIn * masterAlpha;
        }

        const lineProgress = easeOutCubic(clamp01((t - 5.2) / 1.4));
        if (underlineMesh && underlineMat && lineProgress > 0.01) {
          underlineMesh.visible = true;
          underlineMesh.scale.x = lineProgress;
          underlineMat.opacity = lineProgress * 0.85 * masterAlpha;
        }
      }

      // Drift ambient gold & sapphire ember dust
      const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < particleCount; i += 1) {
        arr[i * 3] += velocities[i * 3] * dt;
        arr[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        arr[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        if (arr[i * 3 + 1] > 4.2) arr[i * 3 + 1] = -4.2;
        if (arr[i * 3] > 7.2) arr[i * 3] = -7.2;
        if (arr[i * 3] < -7.2) arr[i * 3] = 7.2;
      }
      posAttr.needsUpdate = true;
      particleMat.opacity = 0.72 * masterAlpha;

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });

      metalBump.dispose();
      metalRough.dispose();
      nebulaTex.dispose();
      particleTex.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [durationSeconds]);

  return (
    <section
      aria-label="ClaimLens Cinematic Logo Sequence"
      className="fixed inset-0 z-50 bg-black text-[#FFFFFF] select-none overflow-hidden"
    >
      {/* Pure Black Three.js Canvas Stage */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full bg-black"
        aria-hidden={!webglFallback}
      />

      {/* Reduced-Motion / Software-Unavailable Fallback Stage */}
      {webglFallback && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black px-6">
          <div
            className="pointer-events-none absolute h-[420px] w-[420px] rounded-full opacity-55 bg-[radial-gradient(circle,rgba(40,120,255,0.36)_0%,rgba(12,48,108,0.18)_45%,transparent_75%)]"
          />
          <div className="relative z-10 flex flex-col items-center text-center gap-4">
            <svg
              width="72"
              height="72"
              viewBox="0 0 72 72"
              fill="none"
              aria-hidden="true"
              className="drop-shadow-[0_12px_30px_rgba(215,168,79,0.28)]"
            >
              <polygon
                points="23,6 49,6 66,23 66,49 49,66 23,66 6,49 6,23"
                stroke="#D7A84F"
                strokeWidth="3"
                fill="rgba(82,59,27,0.35)"
              />
              <polygon
                points="36,16 50,36 36,56 22,36"
                fill="#D7A84F"
              />
            </svg>
            <div className="font-['Cinzel_Decorative',serif] text-4xl sm:text-6xl font-bold tracking-[0.22em] text-[#D7A84F]">
              CLAIMLENS
            </div>
            <div className="h-[1px] w-48 bg-gradient-to-r from-transparent via-[#D7A84F] to-transparent" />
          </div>
        </div>
      )}

      {/* Unobtrusive Bottom HUD — leaves center 85% unobstructed */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-6 sm:px-10 pb-6 sm:pb-8 flex flex-col gap-3">
        <div className="h-[1px] w-full bg-[#FFFFFF]/14 overflow-hidden">
          <div
            className="h-full bg-[#D7A84F] transition-[width] duration-100 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
            <span className="font-['Cinzel_Decorative',serif] text-[#D7A84F] tracking-[0.18em]">
              ClaimLens
            </span>{' '}
            · Entering Homepage in{' '}
            <span className="tabular-nums text-[#FFFFFF]">{secondsLeft}s</span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#D7A84F]/40 bg-black/80 px-4 py-1.5 text-xs font-medium text-[#FFFFFF] hover:border-[#D7A84F] hover:text-[#EDA97E] transition-colors cursor-pointer"
          >
            <span>Skip to homepage</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
