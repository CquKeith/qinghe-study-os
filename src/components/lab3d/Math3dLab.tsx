import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Cube,
  CubeTransparent,
  Function as FunctionIcon,
  Info,
  Pause,
  Play,
  Sliders,
  Sparkle,
  Warning,
} from '@phosphor-icons/react';
import {
  ALL_MATH_3D_SCENES,
  ALL_MATH_3D_SCENE_BY_ID,
  LINEAR_PRESETS,
  TANGENT_SURFACE_PRESETS,
  computeLinearEigenAnalysis,
  computeTangentGradAnalysis,
  evalTangentSurface,
  mapUnitSphereVertex,
  type LinearPresetId,
  type Math3dLabSceneId,
  type TangentSurfacePresetId,
  type Vec3Tuple,
} from '../../data/math3dExtraData';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';
import {
  ThreeViewportCore,
  disposeObject3D,
  type ThreeViewportContext,
} from './ThreeViewportCore';

type SaddlePresetId = 'saddle' | 'paraboloid' | 'gaussian';
type RevolutionMethod = 'disk' | 'shell';

const SADDLE_PRESETS: {
  id: SaddlePresetId;
  label: string;
  formula: string;
  a: number;
  b: number;
}[] = [
  { id: 'saddle', label: '马鞍面', formula: '$z = x^2 - y^2$', a: 1.0, b: -1.0 },
  { id: 'paraboloid', label: '椭圆抛物面', formula: '$z = x^2 + y^2$', a: 1.0, b: 1.0 },
  { id: 'gaussian', label: '双峰高斯面', formula: '双峰鞍部', a: 1.3, b: 1.3 },
];

// Botanical height ramp: deep pine -> sage -> luminous emerald -> warm amber peak
function sampleBotanicalHeightColor(normT: number, target: THREE.Color): THREE.Color {
  const t = Math.min(Math.max(normT, 0), 1);
  if (t < 0.35) {
    const k = t / 0.35;
    target.setRGB(
      0.13 + k * (0.22 - 0.13),
      0.32 + k * (0.51 - 0.32),
      0.26 + k * (0.41 - 0.26)
    );
  } else if (t < 0.72) {
    const k = (t - 0.35) / 0.37;
    target.setRGB(
      0.22 + k * (0.42 - 0.22),
      0.51 + k * (0.68 - 0.51),
      0.41 + k * (0.57 - 0.41)
    );
  } else {
    const k = (t - 0.72) / 0.28;
    target.setRGB(
      0.42 + k * (0.85 - 0.42),
      0.68 + k * (0.54 - 0.68),
      0.57 + k * (0.21 - 0.57)
    );
  }
  return target;
}

function createCoordinateAxes(
  length = 2.15,
  isDark = false
): THREE.Group {
  const group = new THREE.Group();
  const axisRadius = 0.014;
  const coneRadius = 0.048;
  const coneHeight = 0.14;

  const axisSpecs: {
    dir: THREE.Vector3;
    color: number;
    quat: THREE.Quaternion;
  }[] = [
    {
      // Math x -> Three +X
      dir: new THREE.Vector3(1, 0, 0),
      color: isDark ? 0x6bae94 : 0x2f5b4f,
      quat: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(1, 0, 0)
      ),
    },
    {
      // Math z (height) -> Three +Y
      dir: new THREE.Vector3(0, 1, 0),
      color: isDark ? 0x5ad4a4 : 0x1b7f5c,
      quat: new THREE.Quaternion(),
    },
    {
      // Math y -> Three -Z (right-handed: x cross y = z)
      dir: new THREE.Vector3(0, 0, -1),
      color: isDark ? 0xe2a13b : 0xb4690e,
      quat: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, -1)
      ),
    },
  ];

  for (const spec of axisSpecs) {
    const mat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.55,
      metalness: 0.05,
    });
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(axisRadius, axisRadius, length * 1.65, 10),
      mat
    );
    rod.quaternion.copy(spec.quat);
    rod.position.copy(spec.dir).multiplyScalar(length * 0.18);
    group.add(rod);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(coneRadius, coneHeight, 12),
      mat.clone()
    );
    tip.quaternion.copy(spec.quat);
    tip.position.copy(spec.dir).multiplyScalar(length);
    group.add(tip);
  }

  return group;
}

function evalSaddleHeight(
  x: number,
  y: number,
  a: number,
  b: number,
  preset: SaddlePresetId
): number {
  if (preset === 'gaussian') {
    const g1 = Math.exp(-((x - 0.88) * (x - 0.88) + y * y));
    const g2 = Math.exp(-((x + 0.88) * (x + 0.88) + y * y));
    return a * g1 + b * g2;
  }
  return a * x * x + b * y * y;
}

/**
 * Builds Scene 1: Saddle surface / Elliptic paraboloid / Bimodal Gaussian surface
 * with translucent y = y0 cross-section plane, glowing intersection curve & critical point marker.
 */
function buildSaddleScene(
  root: THREE.Group,
  params: { a: number; b: number; y0: number; preset: SaddlePresetId },
  isDark: boolean
): void {
  const { a, b, y0, preset } = params;
  const domain = 1.55;
  const segs = 44;
  const zVisualScale = preset === 'gaussian' ? 0.92 : 0.34;
  const zClamp = 2.0;

  root.add(createCoordinateAxes(2.1, isDark));

  // Surface geometry
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rawHeights: number[] = [];

  for (let iy = 0; iy <= segs; iy += 1) {
    const v = iy / segs;
    const mathY = -domain + v * 2 * domain;
    for (let ix = 0; ix <= segs; ix += 1) {
      const u = ix / segs;
      const mathX = -domain + u * 2 * domain;
      const rawZ = evalSaddleHeight(mathX, mathY, a, b, preset);
      const clampedZ = Math.max(-zClamp, Math.min(zClamp, rawZ * zVisualScale));
      rawHeights.push(clampedZ);
      // Right-handed mapping: (mathX, mathZ, -mathY)
      positions.push(mathX, clampedZ, -mathY);
    }
  }

  let minH = Infinity;
  let maxH = -Infinity;
  for (const h of rawHeights) {
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
  }
  const span = Math.max(maxH - minH, 0.25);
  const tmpColor = new THREE.Color();
  for (const h of rawHeights) {
    sampleBotanicalHeightColor((h - minH) / span, tmpColor);
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  }

  const stride = segs + 1;
  for (let iy = 0; iy < segs; iy += 1) {
    for (let ix = 0; ix < segs; ix += 1) {
      const i0 = iy * stride + ix;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1);
      indices.push(i1, i2, i3);
    }
  }

  const surfGeom = new THREE.BufferGeometry();
  surfGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surfGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  surfGeom.setIndex(indices);
  surfGeom.computeVertexNormals();

  const surfMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
  const surfaceMesh = new THREE.Mesh(surfGeom, surfMat);
  root.add(surfaceMesh);

  // Subtle contour wireframe overlay
  const wireMat = new THREE.MeshBasicMaterial({
    color: isDark ? 0xdbece4 : 0x14241e,
    wireframe: true,
    transparent: true,
    opacity: isDark ? 0.09 : 0.11,
  });
  const wireMesh = new THREE.Mesh(surfGeom.clone(), wireMat);
  wireMesh.position.y = 0.004;
  root.add(wireMesh);

  // Cross-section plane y = y0 (Three.js z = -y0)
  const planeGeom = new THREE.PlaneGeometry(domain * 2.15, 2.7);
  const planeMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0xe2a13b : 0xd9822b,
    roughness: 0.5,
    metalness: 0.0,
    transparent: true,
    opacity: isDark ? 0.16 : 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sectionPlane = new THREE.Mesh(planeGeom, planeMat);
  sectionPlane.position.set(0, 0.15, -y0);
  root.add(sectionPlane);

  // Crisp plane border frame
  const borderEdges = new THREE.EdgesGeometry(planeGeom);
  const borderLine = new THREE.LineSegments(
    borderEdges,
    new THREE.LineBasicMaterial({
      color: isDark ? 0xe2a13b : 0xb4690e,
      transparent: true,
      opacity: 0.55,
    })
  );
  borderLine.position.copy(sectionPlane.position);
  root.add(borderLine);

  // Bold 3D intersection curve on y = y0
  const curvePts: THREE.Vector3[] = [];
  const curveSamples = 56;
  for (let i = 0; i <= curveSamples; i += 1) {
    const mathX = -domain + (i / curveSamples) * 2 * domain;
    const rawZ = evalSaddleHeight(mathX, y0, a, b, preset);
    const clampedZ = Math.max(-zClamp, Math.min(zClamp, rawZ * zVisualScale));
    curvePts.push(new THREE.Vector3(mathX, clampedZ + 0.015, -y0));
  }
  const sectionCurve = new THREE.CatmullRomCurve3(curvePts);
  const tubeGeom = new THREE.TubeGeometry(sectionCurve, 64, 0.032, 10, false);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0xf0b759 : 0xd9822b,
    emissive: isDark ? 0x7c4a08 : 0x5c3004,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  root.add(new THREE.Mesh(tubeGeom, tubeMat));

  // Critical point marker at (0, 0, z(0, 0))
  const originZ = Math.max(
    -zClamp,
    Math.min(zClamp, evalSaddleHeight(0, 0, a, b, preset) * zVisualScale)
  );
  const det =
    preset === 'gaussian'
      ? 2 * Math.exp(-0.88 * 0.88) * (2 * 0.88 * 0.88 - 1) * (a + b) *
        (-2 * Math.exp(-0.88 * 0.88) * (a + b))
      : 4 * a * b;

  const markerColor =
    Math.abs(det) < 1e-4 ? 0x7c8f87 : det > 0 ? 0x1b7f5c : 0xc43131;

  const critSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 24, 24),
    new THREE.MeshStandardMaterial({
      color: markerColor,
      emissive: markerColor,
      emissiveIntensity: isDark ? 0.55 : 0.32,
      roughness: 0.25,
    })
  );
  critSphere.position.set(0, originZ, 0);
  root.add(critSphere);

  // Delicate halo ring around critical point
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.016, 12, 32),
    new THREE.MeshStandardMaterial({
      color: markerColor,
      roughness: 0.4,
      transparent: true,
      opacity: 0.78,
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, originZ, 0);
  root.add(ring);

  // For Gaussian bimodal surface, highlight the two peaks gently
  if (preset === 'gaussian') {
    for (const px of [-0.88, 0.88]) {
      const pz = Math.max(
        -zClamp,
        Math.min(zClamp, evalSaddleHeight(px, 0, a, b, preset) * zVisualScale)
      );
      const peakDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 18, 18),
        new THREE.MeshStandardMaterial({
          color: isDark ? 0x5ad4a4 : 0x1b7f5c,
          emissive: isDark ? 0x2ea87b : 0x15694b,
          emissiveIntensity: 0.4,
          roughness: 0.3,
        })
      );
      peakDot.position.set(px, pz, 0);
      root.add(peakDot);
    }
  }
}

function evalPolarIntegrand(r: number): number {
  return 1 + 0.5 * r * r;
}

/**
 * Creates a solid curved polar wedge prism for [r0, r1] x [t0, t1] from y=0 to y=height.
 */
function createPolarWedgeGeometry(
  r0: number,
  r1: number,
  t0: number,
  t1: number,
  height: number,
  arcSegs = 12
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= arcSegs; i += 1) {
    const th = t0 + (i / arcSegs) * (t1 - t0);
    const x = r1 * Math.cos(th);
    const y = r1 * Math.sin(th);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = arcSegs; i >= 0; i -= 1) {
    const th = t0 + (i / arcSegs) * (t1 - t0);
    shape.lineTo(r0 * Math.cos(th), r0 * Math.sin(th));
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(height, 0.04),
    bevelEnabled: false,
    curveSegments: arcSegs,
  });
  // ExtrudeGeometry extrudes along +Z; rotate -90 deg around X so +Z becomes +Y (up) and +Y becomes -Z (math y)
  geom.rotateX(-Math.PI / 2);
  return geom;
}

/**
 * Builds Scene 2: Polar Double Integral over sector [0, rMax] x [0, thetaMax]
 * with glowing emerald differential wedge element dSigma = r dr dTheta.
 */
function buildPolarScene(
  root: THREE.Group,
  params: { thetaMax: number; rMax: number },
  isDark: boolean
): void {
  const { thetaMax, rMax } = params;
  const hScale = 0.58;

  root.add(createCoordinateAxes(2.3, isDark));

  // Polar reference rings on z = 0
  const ringMat = new THREE.LineBasicMaterial({
    color: isDark ? 0x3b6354 : 0x9bb5a7,
    transparent: true,
    opacity: 0.55,
  });
  for (const rRef of [0.5, 1.0, 1.5, 2.0]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i += 1) {
      const a = (i / 64) * Math.PI * 2;
      pts.push(new THREE.Vector3(rRef * Math.cos(a), 0.003, -rRef * Math.sin(a)));
    }
    const ringLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      ringMat.clone()
    );
    root.add(ringLine);
  }

  // Base integration domain sector D on z = 0
  const baseGeom = createPolarWedgeGeometry(0.001, rMax, 0, thetaMax, 0.02, 48);
  const baseMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x2ea87b : 0x6bae94,
    roughness: 0.7,
    transparent: true,
    opacity: isDark ? 0.28 : 0.34,
  });
  root.add(new THREE.Mesh(baseGeom, baseMat));

  // Top curved surface z = f(r, theta) = 1 + 0.5 r^2 over [0, rMax] x [0, thetaMax]
  const rSegs = 22;
  const tSegs = Math.max(12, Math.round((thetaMax / (Math.PI * 2)) * 56));
  const topPos: number[] = [];
  const topColors: number[] = [];
  const topIndices: number[] = [];
  const col = new THREE.Color();

  for (let it = 0; it <= tSegs; it += 1) {
    const th = (it / tSegs) * thetaMax;
    const cosT = Math.cos(th);
    const sinT = Math.sin(th);
    for (let ir = 0; ir <= rSegs; ir += 1) {
      const r = (ir / rSegs) * rMax;
      const z = evalPolarIntegrand(r) * hScale;
      topPos.push(r * cosT, z, -r * sinT);
      sampleBotanicalHeightColor((r / 2.0) * 0.85 + 0.12, col);
      topColors.push(col.r, col.g, col.b);
    }
  }
  const rStride = rSegs + 1;
  for (let it = 0; it < tSegs; it += 1) {
    for (let ir = 0; ir < rSegs; ir += 1) {
      const i0 = it * rStride + ir;
      const i1 = i0 + 1;
      const i2 = i0 + rStride;
      const i3 = i2 + 1;
      topIndices.push(i0, i1, i2);
      topIndices.push(i1, i3, i2);
    }
  }

  const topGeom = new THREE.BufferGeometry();
  topGeom.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeom.setAttribute('color', new THREE.Float32BufferAttribute(topColors, 3));
  topGeom.setIndex(topIndices);
  topGeom.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(topGeom, topMat));

  // Translucent outer cylindrical wall at r = rMax
  const outerWallPos: number[] = [];
  const outerWallIdx: number[] = [];
  const hOuter = evalPolarIntegrand(rMax) * hScale;
  for (let it = 0; it <= tSegs; it += 1) {
    const th = (it / tSegs) * thetaMax;
    const x = rMax * Math.cos(th);
    const z3 = -rMax * Math.sin(th);
    outerWallPos.push(x, 0, z3);
    outerWallPos.push(x, hOuter, z3);
  }
  for (let it = 0; it < tSegs; it += 1) {
    const b0 = it * 2;
    const t0v = b0 + 1;
    const b1 = b0 + 2;
    const t1v = b0 + 3;
    outerWallIdx.push(b0, b1, t0v);
    outerWallIdx.push(t0v, b1, t1v);
  }
  const wallGeom = new THREE.BufferGeometry();
  wallGeom.setAttribute('position', new THREE.Float32BufferAttribute(outerWallPos, 3));
  wallGeom.setIndex(outerWallIdx);
  wallGeom.computeVertexNormals();

  const wallMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x4b9e7e : 0x5f9e84,
    roughness: 0.65,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(wallGeom, wallMat));

  // Cutaway side walls at theta = 0 and theta = thetaMax (when not full 2pi)
  if (thetaMax < Math.PI * 2 - 0.04) {
    for (const th of [0, thetaMax]) {
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      const sidePos: number[] = [];
      const sideIdx: number[] = [];
      for (let ir = 0; ir <= rSegs; ir += 1) {
        const r = (ir / rSegs) * rMax;
        const h = evalPolarIntegrand(r) * hScale;
        sidePos.push(r * cosT, 0, -r * sinT);
        sidePos.push(r * cosT, h, -r * sinT);
      }
      for (let ir = 0; ir < rSegs; ir += 1) {
        const b0 = ir * 2;
        const t0v = b0 + 1;
        const b1 = b0 + 2;
        const t1v = b0 + 3;
        sideIdx.push(b0, b1, t0v);
        sideIdx.push(t0v, b1, t1v);
      }
      const sGeom = new THREE.BufferGeometry();
      sGeom.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
      sGeom.setIndex(sideIdx);
      sGeom.computeVertexNormals();
      root.add(new THREE.Mesh(sGeom, wallMat.clone()));
    }
  }

  // Highlighted glowing emerald differential wedge column: dSigma = r dr dTheta
  const dr = Math.min(0.26, rMax * 0.24);
  const dTheta = Math.min(0.32, thetaMax * 0.26);
  const rMid = Math.max(dr * 0.65, rMax * 0.64);
  const tMid = thetaMax * 0.52;
  const rInner = Math.max(0.06, rMid - dr / 2);
  const rOuter = Math.min(rMax, rMid + dr / 2);
  const tStart = Math.max(0, tMid - dTheta / 2);
  const tEnd = Math.min(thetaMax, tMid + dTheta / 2);
  const wedgeH = evalPolarIntegrand((rInner + rOuter) / 2) * hScale;

  const wedgeGeom = createPolarWedgeGeometry(rInner, rOuter, tStart, tEnd, wedgeH, 16);
  const wedgeMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x2ea87b : 0x1b7f5c,
    emissive: isDark ? 0x1b7f5c : 0x0f513a,
    emissiveIntensity: isDark ? 0.52 : 0.34,
    roughness: 0.34,
    metalness: 0.06,
  });
  const wedgeMesh = new THREE.Mesh(wedgeGeom, wedgeMat);
  root.add(wedgeMesh);

  // Amber glowing footprint of dSigma on the xy-plane
  const footGeom = createPolarWedgeGeometry(rInner, rOuter, tStart, tEnd, 0.045, 16);
  const footMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0xf0b759 : 0xd9822b,
    emissive: isDark ? 0x8f5607 : 0x6e3e05,
    emissiveIntensity: 0.38,
    roughness: 0.35,
  });
  const footMesh = new THREE.Mesh(footGeom, footMat);
  footMesh.position.y = 0.008;
  root.add(footMesh);
}

function evalRevolutionCurve(x: number): number {
  return Math.max(0, 2 * x - x * x);
}

/**
 * Builds a hollow cylindrical shell sector (innerR .. outerR, height, sweepAngle around +Y).
 */
function createHollowShellGeometry(
  innerR: number,
  outerR: number,
  height: number,
  sweepRad: number,
  arcSegs = 40
): THREE.BufferGeometry {
  const safeInner = Math.max(0.02, innerR);
  const safeOuter = Math.max(safeInner + 0.02, outerR);
  const safeSweep = Math.min(Math.max(sweepRad, 0.1), Math.PI * 2);

  if (safeSweep >= Math.PI * 2 - 0.02) {
    // Full 360 hollow ring extrusion
    const shape = new THREE.Shape();
    shape.absarc(0, 0, safeOuter, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, safeInner, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(height, 0.02),
      bevelEnabled: false,
      curveSegments: arcSegs,
    });
    geom.rotateX(-Math.PI / 2);
    return geom;
  }

  return createPolarWedgeGeometry(safeInner, safeOuter, 0, safeSweep, height, arcSegs);
}

/**
 * Builds Scene 3: Solid of Revolution (Disk around x-axis vs Cylindrical Shell around y-axis)
 * for y = f(x) = 2x - x^2 on x in [0, 2].
 */
function buildRevolutionScene(
  root: THREE.Group,
  params: { method: RevolutionMethod; slices: number; sweepDeg: number },
  isDark: boolean
): void {
  const { method, slices, sweepDeg } = params;
  const sweepRad = (sweepDeg * Math.PI) / 180;
  const dx = 2 / slices;
  const highlightIdx = Math.min(
    slices - 1,
    Math.max(0, Math.floor(slices * (method === 'disk' ? 0.42 : 0.56)))
  );

  root.add(createCoordinateAxes(2.35, isDark));

  // Shift x by -1.0 in disk mode so solid centers nicely in viewport; in shell mode rotation axis is y (x=0)
  const xOffset = method === 'disk' ? -1.0 : 0;

  // 2D generating curve y = 2x - x^2 drawn in warm amber
  const curvePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i += 1) {
    const x = (i / 48) * 2;
    const y = evalRevolutionCurve(x);
    curvePts.push(new THREE.Vector3(x + xOffset, y, 0));
  }
  const genCurve = new THREE.CatmullRomCurve3(curvePts);
  const genTube = new THREE.Mesh(
    new THREE.TubeGeometry(genCurve, 56, 0.028, 10, false),
    new THREE.MeshStandardMaterial({
      color: isDark ? 0xf0b759 : 0xd9822b,
      emissive: isDark ? 0x7c4a08 : 0x5c3004,
      emissiveIntensity: 0.35,
      roughness: 0.32,
    })
  );
  root.add(genTube);

  const normalMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x4ea382 : 0x6bae94,
    roughness: 0.58,
    metalness: 0.05,
    transparent: true,
    opacity: isDark ? 0.62 : 0.68,
    side: THREE.DoubleSide,
  });

  const highlightMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x2ea87b : 0x1b7f5c,
    emissive: isDark ? 0x1d8a62 : 0x115e43,
    emissiveIntensity: isDark ? 0.55 : 0.35,
    roughness: 0.32,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  if (method === 'disk') {
    // Disk method: revolve around X-axis
    const visualScaleY = 1.25;
    genTube.scale.y = visualScaleY;

    for (let i = 0; i < slices; i += 1) {
      const xMid = (i + 0.5) * dx;
      const radius = Math.max(0.03, evalRevolutionCurve(xMid) * visualScaleY);
      const thickness = dx * 0.9;
      const isHighlight = i === highlightIdx;

      const diskGeom = new THREE.CylinderGeometry(
        radius,
        radius,
        thickness,
        36,
        1,
        false,
        0,
        sweepRad
      );
      // Cylinder axis is Y by default; rotate -90 deg around Z so axis aligns with X
      diskGeom.rotateZ(-Math.PI / 2);
      const mesh = new THREE.Mesh(
        diskGeom,
        isHighlight ? highlightMat.clone() : normalMat.clone()
      );
      mesh.position.set(xMid + xOffset, 0, 0);
      root.add(mesh);

      // Close cutaway faces for highlighted disk when partial sweep
      if (isHighlight && sweepRad < Math.PI * 2 - 0.05) {
        const capGeom = new THREE.PlaneGeometry(thickness, radius);
        const capMat = new THREE.MeshStandardMaterial({
          color: isDark ? 0xf0b759 : 0xd9822b,
          roughness: 0.4,
          side: THREE.DoubleSide,
        });
        const cap0 = new THREE.Mesh(capGeom, capMat);
        cap0.position.set(xMid + xOffset, 0, radius / 2);
        cap0.rotation.x = Math.PI / 2;
        root.add(cap0);
      }
    }

    // Subtle translucent analytical smooth envelope around X-axis
    const lathePts: THREE.Vector2[] = [];
    for (let i = 0; i <= 36; i += 1) {
      const x = (i / 36) * 2;
      lathePts.push(new THREE.Vector2(evalRevolutionCurve(x) * visualScaleY, x + xOffset));
    }
    const envGeom = new THREE.LatheGeometry(lathePts, 44, 0, sweepRad);
    envGeom.rotateZ(-Math.PI / 2);
    const envMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x86c9ae : 0x2f5b4f,
      wireframe: true,
      transparent: true,
      opacity: isDark ? 0.14 : 0.16,
    });
    root.add(new THREE.Mesh(envGeom, envMat));
  } else {
    // Shell method: revolve around Y-axis (x = 0)
    const visualScaleY = 1.45;
    genTube.scale.y = visualScaleY;

    for (let i = 0; i < slices; i += 1) {
      const xMid = (i + 0.5) * dx;
      const h = evalRevolutionCurve(xMid) * visualScaleY;
      if (h < 0.02) continue;

      const isHighlight = i === highlightIdx;
      const halfWall = dx * 0.44;
      const rIn = Math.max(0.02, xMid - halfWall);
      const rOut = xMid + halfWall;

      const shellGeom = createHollowShellGeometry(rIn, rOut, h, sweepRad, 44);
      const mesh = new THREE.Mesh(
        shellGeom,
        isHighlight ? highlightMat.clone() : normalMat.clone()
      );
      root.add(mesh);

      if (isHighlight) {
        // Subtle amber top rim to emphasize circumference 2*pi*x
        const rimPts: THREE.Vector3[] = [];
        const arcSteps = 44;
        for (let k = 0; k <= arcSteps; k += 1) {
          const th = (k / arcSteps) * sweepRad;
          rimPts.push(new THREE.Vector3(xMid * Math.cos(th), h + 0.02, -xMid * Math.sin(th)));
        }
        const rimCurve = new THREE.CatmullRomCurve3(rimPts);
        const rimTube = new THREE.Mesh(
          new THREE.TubeGeometry(rimCurve, 44, 0.022, 8, false),
          new THREE.MeshStandardMaterial({
            color: isDark ? 0xf0b759 : 0xd9822b,
            emissive: isDark ? 0x7c4a08 : 0x5c3004,
            emissiveIntensity: 0.35,
            roughness: 0.35,
          })
        );
        root.add(rimTube);
      }
    }
  }
}

function mathToThreeVec(v: Vec3Tuple): THREE.Vector3 {
  return new THREE.Vector3(v[0], v[2], -v[1]);
}

function createLabArrow(
  origin: THREE.Vector3,
  delta: THREE.Vector3,
  colorHex: number,
  options?: {
    shaftRadius?: number;
    headRadius?: number;
    headLength?: number;
    opacity?: number;
    emissiveIntensity?: number;
  }
): THREE.Group {
  const group = new THREE.Group();
  const len = delta.length();
  if (len < 0.025) return group;

  const shaftRadius = options?.shaftRadius ?? 0.024;
  const headLength = Math.min(options?.headLength ?? 0.16, len * 0.42);
  const headRadius = options?.headRadius ?? 0.062;
  const opacity = options?.opacity ?? 1.0;
  const transparent = opacity < 0.99;

  const dir = delta.clone().normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir
  );

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: options?.emissiveIntensity ?? 0.25,
    roughness: 0.34,
    metalness: 0.06,
    transparent,
    opacity,
  });

  const shaftLen = Math.max(0.01, len - headLength);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLen, 12),
    mat
  );
  shaft.quaternion.copy(quat);
  shaft.position.copy(origin).addScaledVector(dir, shaftLen / 2);
  group.add(shaft);

  const head = new THREE.Mesh(
    new THREE.ConeGeometry(headRadius, headLength, 14),
    mat.clone()
  );
  head.quaternion.copy(quat);
  head.position.copy(origin).addScaledVector(dir, shaftLen + headLength / 2);
  group.add(head);

  return group;
}

function createAngleSector(
  origin: THREE.Vector3,
  vecA: THREE.Vector3,
  vecB: THREE.Vector3,
  radius: number,
  colorHex: number,
  isDark: boolean
): THREE.Group {
  const group = new THREE.Group();
  if (vecA.lengthSq() < 1e-6 || vecB.lengthSq() < 1e-6) return group;
  const uA = vecA.clone().normalize();
  const uB = vecB.clone().normalize();
  const dot = Math.max(-1, Math.min(1, uA.dot(uB)));
  const angle = Math.acos(dot);
  if (angle < 0.025 || angle > Math.PI - 0.02) return group;

  // Orthonormal tangent basis in the plane spanned by uA and uB
  const orthoB = uB.clone().addScaledVector(uA, -dot);
  if (orthoB.lengthSq() < 1e-8) return group;
  orthoB.normalize();

  const segs = Math.max(12, Math.round((angle / Math.PI) * 32));
  const arcPts: THREE.Vector3[] = [];
  const fanPos: number[] = [];
  const fanIdx: number[] = [];

  fanPos.push(origin.x, origin.y, origin.z);
  for (let i = 0; i <= segs; i += 1) {
    const phi = (i / segs) * angle;
    const pt = origin
      .clone()
      .addScaledVector(uA, Math.cos(phi) * radius)
      .addScaledVector(orthoB, Math.sin(phi) * radius);
    arcPts.push(pt);
    fanPos.push(pt.x, pt.y, pt.z);
    if (i > 0) {
      fanIdx.push(0, i, i + 1);
    }
  }

  const fanGeom = new THREE.BufferGeometry();
  fanGeom.setAttribute('position', new THREE.Float32BufferAttribute(fanPos, 3));
  fanGeom.setIndex(fanIdx);
  fanGeom.computeVertexNormals();

  const fanMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: isDark ? 0.24 : 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  group.add(new THREE.Mesh(fanGeom, fanMat));

  const arcLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPts),
    new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    })
  );
  group.add(arcLine);

  return group;
}

/**
 * Builds Scene 4: 3D Linear Algebra Matrix Transform, Collinear Eigenvectors
 * vs Non-Eigenvector Deflection Angle & Quadric Ellipsoid x^T A x = 1.
 */
function buildLinearEigenScene(
  root: THREE.Group,
  params: {
    preset: LinearPresetId;
    l1: number;
    l2: number;
    l3: number;
    t: number;
  },
  isDark: boolean
): void {
  const analysis = computeLinearEigenAnalysis(
    params.preset,
    params.l1,
    params.l2,
    params.l3,
    params.t
  );

  root.add(createCoordinateAxes(2.2, isDark));

  // Subtle translucent reference unit sphere ||u|| = 1
  const refSphereGeom = new THREE.SphereGeometry(1.0, 24, 16);
  const refWireMat = new THREE.MeshBasicMaterial({
    color: isDark ? 0x6bae94 : 0x52665e,
    wireframe: true,
    transparent: true,
    opacity: isDark ? 0.14 : 0.13,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(refSphereGeom, refWireMat));

  // Deformed quadric ellipsoid / transformed sphere mesh
  const uSegs = 38;
  const vSegs = 24;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const radii: number[] = [];

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const phi = (iv / vSegs) * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const theta = (iu / uSegs) * Math.PI * 2;
      const u: Vec3Tuple = [
        sinP * Math.cos(theta),
        sinP * Math.sin(theta),
        cosP,
      ];
      const mapped = mapUnitSphereVertex(u, analysis);
      const threePt = mathToThreeVec(mapped);
      positions.push(threePt.x, threePt.y, threePt.z);
      radii.push(threePt.length());
    }
  }

  let minR = Infinity;
  let maxR = -Infinity;
  for (const r of radii) {
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  const spanR = Math.max(maxR - minR, 0.25);
  const tmpColor = new THREE.Color();
  for (const r of radii) {
    sampleBotanicalHeightColor((r - minR) / spanR, tmpColor);
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const i0 = iv * stride + iu;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1);
      indices.push(i1, i2, i3);
    }
  }

  const ellipGeom = new THREE.BufferGeometry();
  ellipGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ellipGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  ellipGeom.setIndex(indices);
  ellipGeom.computeVertexNormals();

  const ellipMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isDark ? 0.46 : 0.44,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(ellipGeom, ellipMat));

  const ellipWireMat = new THREE.MeshBasicMaterial({
    color: isDark ? 0xdbece4 : 0x1b7f5c,
    wireframe: true,
    transparent: true,
    opacity: isDark ? 0.14 : 0.15,
    depthWrite: false,
  });
  root.add(new THREE.Mesh(ellipGeom.clone(), ellipWireMat));

  // 3 Eigenvector Principal Axes (pure collinear scaling, 0 deg deflection)
  const eigenColors = isDark
    ? [0x5ad4a4, 0x3bb890, 0x7fd1ae]
    : [0x1b7f5c, 0x15694b, 0x2f5b4f];

  const origin = new THREE.Vector3(0, 0, 0);
  analysis.eigenAxes.forEach((ax, idx) => {
    if (!analysis.isDiagonalizable && idx === 1) return;
    const colorHex = eigenColors[idx % eigenColors.length];
    const dirThree = mathToThreeVec(ax.dir).normalize();

    // Extended subtle principal axis guide line
    const guidePts = [
      dirThree.clone().multiplyScalar(-1.95),
      dirThree.clone().multiplyScalar(1.95),
    ];
    const guideLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(guidePts),
      new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isDark ? 0.55 : 0.48,
      })
    );
    root.add(guideLine);

    // Transformed eigenvector arrow (clamped gently for clean viewport framing)
    const rawTarget = mathToThreeVec(ax.transformedAtT);
    const arrowVec =
      rawTarget.length() > 2.25
        ? rawTarget.clone().setLength(2.25)
        : rawTarget;
    root.add(
      createLabArrow(origin, arrowVec, colorHex, {
        shaftRadius: 0.025,
        headRadius: 0.065,
        headLength: 0.16,
        emissiveIntensity: isDark ? 0.36 : 0.22,
      })
    );

    // Unit-length anchor bead on eigenvector axis to highlight collinear stretch
    const unitMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 16),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.35,
      })
    );
    unitMarker.position.copy(dirThree);
    root.add(unitMarker);
  });

  // Non-eigenvector test vector: original w0 (warm amber) vs transformed M(t)w0 (crimson)
  const testStartThree = mathToThreeVec(analysis.testStart);
  const rawTestEnd = mathToThreeVec(analysis.testAtT);
  const testEndThree =
    rawTestEnd.length() > 2.25
      ? rawTestEnd.clone().setLength(2.25)
      : rawTestEnd;

  const amberHex = isDark ? 0xf0b759 : 0xd9822b;
  const crimsonHex = isDark ? 0xeb6464 : 0xc43131;

  root.add(
    createLabArrow(origin, testStartThree, amberHex, {
      shaftRadius: 0.02,
      headRadius: 0.052,
      headLength: 0.13,
      opacity: 0.82,
    })
  );
  root.add(
    createLabArrow(origin, testEndThree, crimsonHex, {
      shaftRadius: 0.028,
      headRadius: 0.07,
      headLength: 0.17,
      emissiveIntensity: isDark ? 0.42 : 0.26,
    })
  );

  // Deflection angle sector between w0 and M(t)w0
  if (analysis.testDeflectionDeg > 1.0) {
    root.add(
      createAngleSector(
        origin,
        testStartThree,
        testEndThree,
        0.72,
        crimsonHex,
        isDark
      )
    );
  }
}

/**
 * Builds Scene 5: Smooth Bivariate Surface, Total Differential Tangent Plane,
 * Steepest-Ascent Gradient Vector and Directional Derivative Vector.
 */
function buildTangentGradScene(
  root: THREE.Group,
  params: {
    preset: TangentSurfacePresetId;
    x0: number;
    y0: number;
    thetaDeg: number;
  },
  isDark: boolean
): void {
  const { preset, x0, y0, thetaDeg } = params;
  const analysis = computeTangentGradAnalysis(preset, x0, y0, thetaDeg);
  const domain = 1.55;
  const segs = 44;

  root.add(createCoordinateAxes(2.15, isDark));

  // Subtle horizontal xy-domain reference pad at z = 0
  const basePad = new THREE.Mesh(
    new THREE.PlaneGeometry(domain * 2.04, domain * 2.04),
    new THREE.MeshBasicMaterial({
      color: isDark ? 0x2ea87b : 0x6bae94,
      transparent: true,
      opacity: isDark ? 0.07 : 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  basePad.rotation.x = -Math.PI / 2;
  basePad.position.y = 0;
  root.add(basePad);

  // Surface geometry z = f(x, y) in exact 1:1 math coordinates
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const heights: number[] = [];

  for (let iy = 0; iy <= segs; iy += 1) {
    const mathY = -domain + (iy / segs) * 2 * domain;
    for (let ix = 0; ix <= segs; ix += 1) {
      const mathX = -domain + (ix / segs) * 2 * domain;
      const { z } = evalTangentSurface(preset, mathX, mathY);
      heights.push(z);
      positions.push(mathX, z, -mathY);
    }
  }

  let minH = Infinity;
  let maxH = -Infinity;
  for (const h of heights) {
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
  }
  const spanH = Math.max(maxH - minH, 0.25);
  const tmpColor = new THREE.Color();
  for (const h of heights) {
    sampleBotanicalHeightColor((h - minH) / spanH, tmpColor);
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  }

  const stride = segs + 1;
  for (let iy = 0; iy < segs; iy += 1) {
    for (let ix = 0; ix < segs; ix += 1) {
      const i0 = iy * stride + ix;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1);
      indices.push(i1, i2, i3);
    }
  }

  const surfGeom = new THREE.BufferGeometry();
  surfGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surfGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  surfGeom.setIndex(indices);
  surfGeom.computeVertexNormals();

  root.add(
    new THREE.Mesh(
      surfGeom,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.04,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.84,
      })
    )
  );

  const surfWire = new THREE.Mesh(
    surfGeom.clone(),
    new THREE.MeshBasicMaterial({
      color: isDark ? 0xdbece4 : 0x14241e,
      wireframe: true,
      transparent: true,
      opacity: isDark ? 0.08 : 0.1,
    })
  );
  surfWire.position.y = 0.004;
  root.add(surfWire);

  const p0Three = mathToThreeVec([analysis.x0, analysis.y0, analysis.z0]);
  const pBaseThree = mathToThreeVec([analysis.x0, analysis.y0, 0]);

  // Vertical projection line between P0 and (x0, y0, 0)
  const dropLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([pBaseThree, p0Three]),
    new THREE.LineBasicMaterial({
      color: isDark ? 0x8ca69a : 0x52665e,
      transparent: true,
      opacity: 0.72,
    })
  );
  root.add(dropLine);

  // Tangent point marker P0
  const emeraldHex = isDark ? 0x5ad4a4 : 0x1b7f5c;
  const amberHex = isDark ? 0xf0b759 : 0xd9822b;
  const crimsonHex = isDark ? 0xeb6464 : 0xc43131;

  const p0Sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 22, 22),
    new THREE.MeshStandardMaterial({
      color: emeraldHex,
      emissive: emeraldHex,
      emissiveIntensity: isDark ? 0.55 : 0.34,
      roughness: 0.25,
    })
  );
  p0Sphere.position.copy(p0Three);
  root.add(p0Sphere);

  const baseDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 16),
    new THREE.MeshStandardMaterial({
      color: amberHex,
      roughness: 0.35,
    })
  );
  baseDot.position.copy(pBaseThree);
  root.add(baseDot);

  // Translucent Total Differential Tangent Plane dz = fx dx + fy dy around P0
  const halfPatch = 0.68;
  const c00 = mathToThreeVec([
    analysis.x0 - halfPatch,
    analysis.y0 - halfPatch,
    analysis.z0 - analysis.fx * halfPatch - analysis.fy * halfPatch,
  ]);
  const c10 = mathToThreeVec([
    analysis.x0 + halfPatch,
    analysis.y0 - halfPatch,
    analysis.z0 + analysis.fx * halfPatch - analysis.fy * halfPatch,
  ]);
  const c11 = mathToThreeVec([
    analysis.x0 + halfPatch,
    analysis.y0 + halfPatch,
    analysis.z0 + analysis.fx * halfPatch + analysis.fy * halfPatch,
  ]);
  const c01 = mathToThreeVec([
    analysis.x0 - halfPatch,
    analysis.y0 + halfPatch,
    analysis.z0 - analysis.fx * halfPatch + analysis.fy * halfPatch,
  ]);

  const tanPositions = [
    c00.x, c00.y, c00.z,
    c10.x, c10.y, c10.z,
    c11.x, c11.y, c11.z,
    c01.x, c01.y, c01.z,
  ];
  const tanGeom = new THREE.BufferGeometry();
  tanGeom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(tanPositions, 3)
  );
  tanGeom.setIndex([0, 1, 2, 0, 2, 3]);
  tanGeom.computeVertexNormals();

  root.add(
    new THREE.Mesh(
      tanGeom,
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x2ea87b : 0x1b7f5c,
        roughness: 0.45,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isDark ? 0.3 : 0.26,
        depthWrite: false,
      })
    )
  );

  // Tangent plane border frame & subtle dx/dy crosshairs
  const tanBorderPts = [c00, c10, c11, c01, c00];
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(tanBorderPts),
      new THREE.LineBasicMaterial({
        color: emeraldHex,
        transparent: true,
        opacity: 0.88,
      })
    )
  );

  for (const offset of [-0.34, 0, 0.34]) {
    const gxA = mathToThreeVec([
      analysis.x0 - halfPatch,
      analysis.y0 + offset,
      analysis.z0 - analysis.fx * halfPatch + analysis.fy * offset,
    ]);
    const gxB = mathToThreeVec([
      analysis.x0 + halfPatch,
      analysis.y0 + offset,
      analysis.z0 + analysis.fx * halfPatch + analysis.fy * offset,
    ]);
    const gyA = mathToThreeVec([
      analysis.x0 + offset,
      analysis.y0 - halfPatch,
      analysis.z0 + analysis.fx * offset - analysis.fy * halfPatch,
    ]);
    const gyB = mathToThreeVec([
      analysis.x0 + offset,
      analysis.y0 + halfPatch,
      analysis.z0 + analysis.fx * offset + analysis.fy * halfPatch,
    ]);
    const gridMat = new THREE.LineBasicMaterial({
      color: emeraldHex,
      transparent: true,
      opacity: offset === 0 ? 0.55 : 0.25,
    });
    root.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints([gxA, gxB]), gridMat)
    );
    root.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([gyA, gyB]),
        gridMat.clone()
      )
    );
  }

  // Directional profile curve on the surface along direction e_l
  const profPts: THREE.Vector3[] = [];
  const profSamples = 36;
  const profHalf = 0.85;
  for (let i = 0; i <= profSamples; i += 1) {
    const s = -profHalf + (i / profSamples) * 2 * profHalf;
    const sx = Math.max(-domain, Math.min(domain, analysis.x0 + s * analysis.dirX));
    const sy = Math.max(-domain, Math.min(domain, analysis.y0 + s * analysis.dirY));
    const { z } = evalTangentSurface(preset, sx, sy);
    profPts.push(mathToThreeVec([sx, sy, z + 0.014]));
  }
  const profCurve = new THREE.CatmullRomCurve3(profPts);
  root.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(profCurve, 44, 0.022, 8, false),
      new THREE.MeshStandardMaterial({
        color: amberHex,
        emissive: isDark ? 0x7c4a08 : 0x5c3004,
        emissiveIntensity: 0.3,
        roughness: 0.35,
      })
    )
  );

  // Steepest-ascent gradient vector grad f = (fx, fy) on xy-plane from P_base
  const gradScale = analysis.gradNorm > 1.35 ? 1.35 / analysis.gradNorm : 1.0;
  const gradThree = mathToThreeVec([
    analysis.fx * gradScale,
    analysis.fy * gradScale,
    0,
  ]);
  if (analysis.gradNorm > 0.03) {
    root.add(
      createLabArrow(pBaseThree, gradThree, emeraldHex, {
        shaftRadius: 0.026,
        headRadius: 0.066,
        headLength: 0.16,
        emissiveIntensity: isDark ? 0.45 : 0.28,
      })
    );
  }

  // Unit direction vector e_l = (cos theta, sin theta) on xy-plane from P_base
  const dirPlaneThree = mathToThreeVec([
    analysis.dirX * 0.92,
    analysis.dirY * 0.92,
    0,
  ]);
  root.add(
    createLabArrow(pBaseThree, dirPlaneThree, amberHex, {
      shaftRadius: 0.022,
      headRadius: 0.056,
      headLength: 0.14,
      emissiveIntensity: 0.26,
    })
  );

  // Angle arc alpha between grad f and e_l on xy-plane
  if (analysis.gradNorm > 0.03 && analysis.angleToGradDeg > 1.5) {
    root.add(
      createAngleSector(
        pBaseThree,
        gradThree,
        dirPlaneThree,
        0.48,
        amberHex,
        isDark
      )
    );
  }

  // Directional slope tangent vector on tangent plane from P0: (cos theta, sin theta, D_l f)
  const dirSlopeVec = mathToThreeVec([
    analysis.dirX * 0.78,
    analysis.dirY * 0.78,
    analysis.directionalDerivative * 0.78,
  ]);
  root.add(
    createLabArrow(p0Three, dirSlopeVec, crimsonHex, {
      shaftRadius: 0.026,
      headRadius: 0.064,
      headLength: 0.15,
      emissiveIntensity: isDark ? 0.42 : 0.24,
    })
  );

  // Surface unit normal vector n = normalize(-fx, -fy, 1) from P0
  const normalRaw = mathToThreeVec([-analysis.fx, -analysis.fy, 1]).normalize();
  root.add(
    createLabArrow(
      p0Three,
      normalRaw.multiplyScalar(0.68),
      isDark ? 0x8ca69a : 0x52665e,
      {
        shaftRadius: 0.016,
        headRadius: 0.044,
        headLength: 0.11,
        opacity: 0.78,
      }
    )
  );
}

export const Math3dLab: React.FC = () => {
  const store = useStudyStore() as ReturnType<typeof useStudyStore> & {
    render3dEnabled?: boolean;
    setRender3dEnabled?: (enabled: boolean) => void;
  };
  const globalRender3dEnabled =
    store.render3dEnabled ?? store.state.render3dEnabled ?? true;
  const [localOverride3d, setLocalOverride3d] = useState(false);

  useEffect(() => {
    if (!globalRender3dEnabled) {
      setLocalOverride3d(false);
    }
  }, [globalRender3dEnabled]);

  const is3dEnabled = globalRender3dEnabled || localOverride3d;

  const handleEnable3d = useCallback(() => {
    if (typeof store.setRender3dEnabled === 'function') {
      store.setRender3dEnabled(true);
    } else {
      setLocalOverride3d(true);
    }
  }, [store]);

  const [sceneId, setSceneId] = useState<Math3dLabSceneId>('saddle_extrema');
  const [autoRotate, setAutoRotate] = useState(true);
  const [paused, setPaused] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  // Scene 1 parameters
  const [saddlePreset, setSaddlePreset] = useState<SaddlePresetId>('saddle');
  const [paramA, setParamA] = useState(1.0);
  const [paramB, setParamB] = useState(-1.0);
  const [sectionY0, setSectionY0] = useState(0.0);

  // Scene 2 parameters
  const [thetaMax, setThetaMax] = useState((Math.PI * 3) / 2);
  const [rMax, setRMax] = useState(1.5);

  // Scene 3 parameters
  const [revMethod, setRevMethod] = useState<RevolutionMethod>('disk');
  const [sliceCount, setSliceCount] = useState(12);
  const [sweepDeg, setSweepDeg] = useState(265);

  // Scene 4 parameters: Linear Algebra 3D Matrix Transform, Eigenvectors & Quadric Form
  const [linearPreset, setLinearPreset] = useState<LinearPresetId>('rot_sym');
  const [lambda1, setLambda1] = useState(2.2);
  const [lambda2, setLambda2] = useState(1.0);
  const [lambda3, setLambda3] = useState(0.5);
  const [interpT, setInterpT] = useState(1.0);

  // Scene 5 parameters: Total Differential Tangent Plane & Directional Derivative
  const [tangentPreset, setTangentPreset] =
    useState<TangentSurfacePresetId>('paraboloid');
  const [tanX0, setTanX0] = useState(0.8);
  const [tanY0, setTanY0] = useState(0.6);
  const [dirThetaDeg, setDirThetaDeg] = useState(30);

  const viewportCtxRef = useRef<ThreeViewportContext | null>(null);
  const activeMeta = ALL_MATH_3D_SCENE_BY_ID[sceneId];

  const isDarkTheme = store.theme === 'dark';

  const rebuildActiveGeometry = useCallback(
    (ctx: ThreeViewportContext | null) => {
      if (!ctx) return;
      disposeObject3D(ctx.contentRoot);
      ctx.contentRoot.clear();

      if (sceneId === 'saddle_extrema') {
        buildSaddleScene(
          ctx.contentRoot,
          { a: paramA, b: paramB, y0: sectionY0, preset: saddlePreset },
          isDarkTheme
        );
      } else if (sceneId === 'polar_integral') {
        buildPolarScene(ctx.contentRoot, { thetaMax, rMax }, isDarkTheme);
      } else if (sceneId === 'solid_revolution') {
        buildRevolutionScene(
          ctx.contentRoot,
          { method: revMethod, slices: sliceCount, sweepDeg },
          isDarkTheme
        );
      } else if (sceneId === 'linear_eigen_quadric') {
        buildLinearEigenScene(
          ctx.contentRoot,
          {
            preset: linearPreset,
            l1: lambda1,
            l2: lambda2,
            l3: lambda3,
            t: interpT,
          },
          isDarkTheme
        );
      } else {
        buildTangentGradScene(
          ctx.contentRoot,
          {
            preset: tangentPreset,
            x0: tanX0,
            y0: tanY0,
            thetaDeg: dirThetaDeg,
          },
          isDarkTheme
        );
      }

      ctx.renderer.render(ctx.scene, ctx.camera);
    },
    [
      sceneId,
      paramA,
      paramB,
      sectionY0,
      saddlePreset,
      thetaMax,
      rMax,
      revMethod,
      sliceCount,
      sweepDeg,
      linearPreset,
      lambda1,
      lambda2,
      lambda3,
      interpT,
      tangentPreset,
      tanX0,
      tanY0,
      dirThetaDeg,
      isDarkTheme,
    ]
  );

  const rebuildRef = useRef(rebuildActiveGeometry);
  rebuildRef.current = rebuildActiveGeometry;

  const handleViewportReady = useCallback((ctx: ThreeViewportContext) => {
    viewportCtxRef.current = ctx;
    rebuildRef.current(ctx);
    return () => {
      viewportCtxRef.current = null;
    };
  }, []);

  useEffect(() => {
    rebuildActiveGeometry(viewportCtxRef.current);
  }, [rebuildActiveGeometry]);

  // Reset camera smoothly when switching among the 5 scenes
  const handleSelectScene = (nextId: Math3dLabSceneId) => {
    setSceneId(nextId);
    setResetSignal((n) => n + 1);
  };

  // Live analytical readouts
  const saddleReadout = useMemo(() => {
    if (saddlePreset === 'gaussian') {
      const c = 0.88;
      const e = Math.exp(-c * c);
      const fx = 2 * c * e * (paramA - paramB);
      const A = 2 * e * (2 * c * c - 1) * (paramA + paramB);
      const B = 0;
      const C = -2 * e * (paramA + paramB);
      const delta = A * C - B * B;
      const isStationary = Math.abs(fx) < 0.06;
      const verdict = !isStationary
        ? {
            label: '非原点驻点（两峰不对称）',
            tone: 'warn' as const,
            detail: '此时 $f_x(0,0) \\neq 0$，中央鞍部向较低高斯峰一侧偏移。',
          }
        : Math.abs(delta) < 1e-3
          ? {
              label: '退化平面对称点（$AC-B^2 = 0$）',
              tone: 'neutral' as const,
              detail: '两峰高度抵消为零，需结合高阶项判断。',
            }
          : delta < 0
            ? {
                label: '原点为山隘鞍点 · 两翼各有一极值峰',
                tone: 'warn' as const,
                detail: '在 $(0,0)$ 处 $AC - B^2 < 0$ 呈马鞍形态，两侧 $(\\pm 0.88, 0)$ 附近为极大/极小峰。',
              }
            : {
                label: A > 0 ? '局部极小值点' : '局部极大值点',
                tone: 'emerald' as const,
                detail: '满足二阶充分条件 $AC - B^2 > 0$。',
              };
      return { A, B, C, delta, verdict };
    }

    const A = 2 * paramA;
    const B = 0;
    const C = 2 * paramB;
    const delta = A * C - B * B;
    let verdict: {
      label: string;
      tone: 'emerald' | 'warn' | 'neutral';
      detail: string;
    };
    if (Math.abs(delta) < 1e-4) {
      verdict = {
        label: '判别式为零 · 二阶法失效',
        tone: 'neutral',
        detail: '当前 $AC - B^2 = 0$（退化为柱面或平面），不可仅靠 Hessian 定论。',
      };
    } else if (delta > 0 && A > 0) {
      verdict = {
        label: '严格极小值点（向下凹椭圆抛物面）',
        tone: 'emerald',
        detail: '沿任意方向曲面均向上开口，驻点 $(0,0,0)$ 取得严格极小值。',
      };
    } else if (delta > 0 && A < 0) {
      verdict = {
        label: '严格极大值点（向上凸椭圆抛物面）',
        tone: 'emerald',
        detail: '沿任意方向曲面均向下弯曲，驻点 $(0,0,0)$ 取得严格极大值。',
      };
    } else {
      verdict = {
        label: '马鞍点 · 无极值（双曲抛物面）',
        tone: 'warn',
        detail: '沿 $x$ 与 $y$ 两主方向凹凸性相反，任意邻域内既有正值也有负值。',
      };
    }
    return { A, B, C, delta, verdict };
  }, [paramA, paramB, saddlePreset]);

  const polarReadout = useMemo(() => {
    const exactVolume =
      thetaMax * ((rMax * rMax) / 2 + Math.pow(rMax, 4) / 8);

    // 2D polar midpoint numerical integration (24 radial x 36 angular cells)
    const nr = 24;
    const nt = 36;
    const drCell = rMax / nr;
    const dtCell = thetaMax / nt;
    let numericalVolume = 0;
    for (let ir = 0; ir < nr; ir += 1) {
      const rMid = (ir + 0.5) * drCell;
      const val = evalPolarIntegrand(rMid);
      numericalVolume += val * rMid * drCell * dtCell * nt;
    }

    const sampleDr = Math.min(0.26, rMax * 0.24);
    const sampleDt = Math.min(0.32, thetaMax * 0.26);
    const sampleR = Math.max(sampleDr * 0.65, rMax * 0.64);
    const sampleArea = sampleR * sampleDr * sampleDt;
    const sampleVol = evalPolarIntegrand(sampleR) * sampleArea;
    const thetaDeg = Math.round((thetaMax * 180) / Math.PI);

    return {
      exactVolume,
      numericalVolume,
      sampleR,
      sampleArea,
      sampleVol,
      thetaDeg,
      thetaPiRatio: (thetaMax / Math.PI).toFixed(2),
    };
  }, [thetaMax, rMax]);

  const revolutionReadout = useMemo(() => {
    const dx = 2 / sliceCount;
    const sweepRatio = sweepDeg / 360;
    const fullExact =
      revMethod === 'disk' ? (16 * Math.PI) / 15 : (8 * Math.PI) / 3;
    const cutawayExact = fullExact * sweepRatio;

    let riemannFull = 0;
    const hiIdx = Math.min(
      sliceCount - 1,
      Math.max(0, Math.floor(sliceCount * (revMethod === 'disk' ? 0.42 : 0.56)))
    );
    let highlightDv = 0;
    let highlightX = 0;

    for (let i = 0; i < sliceCount; i += 1) {
      const xMid = (i + 0.5) * dx;
      const fx = evalRevolutionCurve(xMid);
      const dv =
        revMethod === 'disk'
          ? Math.PI * fx * fx * dx
          : 2 * Math.PI * xMid * fx * dx;
      riemannFull += dv;
      if (i === hiIdx) {
        highlightDv = dv;
        highlightX = xMid;
      }
    }

    const relErrorPct = Math.abs((riemannFull - fullExact) / fullExact) * 100;

    return {
      fullExact,
      cutawayExact,
      riemannFull,
      relErrorPct,
      highlightDv,
      highlightX,
      dx,
    };
  }, [revMethod, sliceCount, sweepDeg]);

  const linearReadout = useMemo(
    () =>
      computeLinearEigenAnalysis(
        linearPreset,
        lambda1,
        lambda2,
        lambda3,
        interpT
      ),
    [linearPreset, lambda1, lambda2, lambda3, interpT]
  );

  const tangentReadout = useMemo(
    () =>
      computeTangentGradAnalysis(tangentPreset, tanX0, tanY0, dirThetaDeg),
    [tangentPreset, tanX0, tanY0, dirThetaDeg]
  );

  const activeGridY =
    sceneId === 'saddle_extrema' ||
    sceneId === 'linear_eigen_quadric' ||
    sceneId === 'multivar_tangent_grad'
      ? -1.45
      : -0.02;

  return (
    <div className="space-y-4">
      {/* Top 5-Scene Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
        {ALL_MATH_3D_SCENES.map((scene) => {
          const isActive = scene.id === sceneId;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => handleSelectScene(scene.id)}
              className={`qh-focus-ring min-w-0 text-left rounded-[12px] border p-3 transition-all ${
                isActive
                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] shadow-sm'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-elevated)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <span className="inline-flex items-center gap-1 min-w-0 truncate text-[10.5px] font-medium px-2 py-0.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]">
                  <FunctionIcon size={11} weight="duotone" className="shrink-0" />
                  <span className="truncate">{scene.chapterBadge}</span>
                </span>
                {isActive && (
                  <span className="shrink-0 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                    当前
                  </span>
                )}
              </div>
              <h3 className="text-[13px] font-semibold leading-snug text-[var(--qh-ink)] line-clamp-1">
                {scene.title}
              </h3>
              <p className="text-[11px] text-[var(--qh-ink-secondary)] mt-0.5 line-clamp-1">
                <MathText text={scene.subtitle} />
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: 3D Viewport or 2D Power-Saving Summary */}
        <div className="lg:col-span-7 space-y-3">
          {is3dEnabled ? (
            <div className="qh-card p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                    <Cube size={15} weight="duotone" className="text-[var(--qh-accent)]" />
                    {activeMeta.title}
                  </span>
                  <span className="text-[11px] text-[var(--qh-ink-muted)] hidden sm:inline">
                    左键旋转 · 滚轮缩放 · 切页自动休眠省电
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAutoRotate((v) => !v)}
                    className={`qh-focus-ring inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      autoRotate
                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                    }`}
                  >
                    <ArrowsClockwise size={13} weight="bold" />
                    {autoRotate ? '自动旋转中' : '自动旋转'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaused((v) => !v)}
                    className="qh-focus-ring inline-flex items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                  >
                    {paused ? <Play size={13} weight="fill" /> : <Pause size={13} weight="fill" />}
                    {paused ? '恢复' : '暂停'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetSignal((n) => n + 1)}
                    className="qh-focus-ring inline-flex items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                    title="重置相机视角"
                  >
                    <ArrowCounterClockwise size={13} weight="bold" />
                    重置视角
                  </button>
                </div>
              </div>

              <ThreeViewportCore
                className="h-[300px] sm:h-[380px] lg:h-[420px]"
                cameraPosition={activeMeta.defaultCamera}
                cameraTarget={activeMeta.defaultTarget}
                autoRotate={autoRotate && !paused}
                autoRotateSpeed={0.75}
                paused={paused}
                resetSignal={resetSignal}
                gridY={activeGridY}
                onReady={handleViewportReady}
                ariaLabel={`数学二 3D 实验室：${activeMeta.title}`}
              >
                {/* Compact axis & vector legend overlay */}
                <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--qh-ink-secondary)] backdrop-blur-sm">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#2F5B4F]" />
                    <MathText text="$x$ 轴" />
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#B4690E]" />
                    <MathText text="$y$ 轴" />
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#1B7F5C]" />
                    <MathText text="$z$ 轴" />
                  </span>
                  {sceneId === 'linear_eigen_quadric' && (
                    <>
                      <span className="inline-flex items-center gap-1 border-l border-[var(--qh-border)] pl-2">
                        <span className="w-2 h-2 rounded-full bg-[#1B7F5C]" />
                        <span>特征主轴</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-[#C43131]" />
                        <span>偏转矢量</span>
                      </span>
                    </>
                  )}
                  {sceneId === 'multivar_tangent_grad' && (
                    <>
                      <span className="inline-flex items-center gap-1 border-l border-[var(--qh-border)] pl-2">
                        <span className="w-2 h-2 rounded-full bg-[#1B7F5C]" />
                        <MathText text={'梯度 $\\nabla f$'} />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-[#D9822B]" />
                        <MathText text={'方向 $\\mathbf{e}_l$'} />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-[#C43131]" />
                        <span>切面斜率</span>
                      </span>
                    </>
                  )}
                </div>
              </ThreeViewportCore>
            </div>
          ) : (
            /* 2D Power-Saving Analytical Summary Card */
            <div className="qh-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] flex items-center justify-center text-[var(--qh-accent-ink)] shrink-0">
                    <CubeTransparent size={20} weight="duotone" />
                  </div>
                  <div>
                    <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] mb-1">
                      2D 极速省电降级模式 · 零 GPU 占用
                    </span>
                    <h3 className="text-base font-semibold text-[var(--qh-ink)]">
                      {activeMeta.title} · 解析摘要
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleEnable3d}
                  className="qh-focus-ring inline-flex items-center gap-1.5 rounded-lg bg-[var(--qh-accent)] hover:bg-[var(--qh-accent-hover)] text-white px-3.5 py-2 text-xs font-semibold transition-colors"
                >
                  <Sparkle size={14} weight="bold" />
                  启用 3D 硬件渲染
                </button>
              </div>

              <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-4">
                <MathText text={`$$${activeMeta.formulaLatex}$$`} />
                <p className="text-sm leading-relaxed text-[var(--qh-ink)] mt-2">
                  <MathText text={activeMeta.fallbackSummary} />
                </p>
              </div>
              <p className="text-xs text-[var(--qh-ink-secondary)]">
                右侧参数滑块与实时 KaTeX 数值解析在 2D 省电模式下依然完整可用。
              </p>
            </div>
          )}

          {/* Core Formula & Math II Pitfalls */}
          <div className="qh-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--qh-ink)] flex items-center gap-1.5">
                <Info size={15} weight="duotone" className="text-[var(--qh-accent)]" />
                核心公式与数二高频失分点
              </span>
              <span className="text-[11px] text-[var(--qh-ink-muted)]">
                {activeMeta.chapterBadge}
              </span>
            </div>
            <MathText text={`$$${activeMeta.formulaLatex}$$`} />
            <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
              <MathText text={activeMeta.summary} />
            </p>
            <ul className="space-y-1.5 pt-1 border-t border-[var(--qh-border)]">
              {activeMeta.examPitfalls.map((pitfall, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs leading-relaxed text-[var(--qh-ink)]"
                >
                  <Warning
                    size={14}
                    weight="duotone"
                    className="text-[var(--qh-warn)] shrink-0 mt-0.5"
                  />
                  <MathText text={pitfall} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: Interactive Sliders & Live Analytical Readouts */}
        <div className="lg:col-span-5 space-y-3">
          <div className="qh-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-[var(--qh-ink)] flex items-center gap-1.5">
                <Sliders size={16} weight="duotone" className="text-[var(--qh-accent)]" />
                交互参数控制台
              </h4>
              <span className="text-[11px] font-mono-num text-[var(--qh-ink-muted)]">
                实时数值积分
              </span>
            </div>

            {/* Scene 1 Controls: Saddle & Extrema */}
            {sceneId === 'saddle_extrema' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                    经典曲面预设
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {SADDLE_PRESETS.map((preset) => {
                      const active = saddlePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setSaddlePreset(preset.id);
                            setParamA(preset.a);
                            setParamB(preset.b);
                          }}
                          className={`qh-focus-ring rounded-lg border px-2 py-2 text-center transition-colors ${
                            active
                              ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                              : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{preset.label}</div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            <MathText text={preset.formula} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText
                          text={
                            saddlePreset === 'gaussian'
                              ? '右峰幅值 $a$'
                              : '主曲率系数 $a$（$x^2$ 项）'
                          }
                        />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {paramA.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-2.0}
                      max={2.0}
                      step={0.1}
                      value={paramA}
                      onChange={(e) => setParamA(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText
                          text={
                            saddlePreset === 'gaussian'
                              ? '左峰幅值 $b$'
                              : '主曲率系数 $b$（$y^2$ 项）'
                          }
                        />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {paramB.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-2.0}
                      max={2.0}
                      step={0.1}
                      value={paramB}
                      onChange={(e) => setParamB(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text="截平面位置 $y = y_0$（琥珀色截线）" />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-warn)]">
                        {sectionY0.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1.5}
                      max={1.5}
                      step={0.1}
                      value={sectionY0}
                      onChange={(e) => setSectionY0(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>
                </div>

                {/* Live KaTeX Hessian Readout */}
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--qh-ink)]">
                      <MathText text="原点 $(0,0)$ 实时 Hessian 判别式" />
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        saddleReadout.verdict.tone === 'emerald'
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : saddleReadout.verdict.tone === 'warn'
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                      }`}
                    >
                      <MathText text={saddleReadout.verdict.label} />
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] py-2 px-1">
                      <div className="text-[11px] text-[var(--qh-ink-muted)]">
                        <MathText text="$A = f_{xx}$" />
                      </div>
                      <div className="font-mono-num text-sm font-semibold text-[var(--qh-ink)] mt-0.5">
                        {saddleReadout.A.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] py-2 px-1">
                      <div className="text-[11px] text-[var(--qh-ink-muted)]">
                        <MathText text="$C = f_{yy}$" />
                      </div>
                      <div className="font-mono-num text-sm font-semibold text-[var(--qh-ink)] mt-0.5">
                        {saddleReadout.C.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] py-2 px-1">
                      <div className="text-[11px] text-[var(--qh-accent-ink)]">
                        <MathText text="$AC - B^2$" />
                      </div>
                      <div className="font-mono-num text-sm font-bold text-[var(--qh-accent-ink)] mt-0.5">
                        {saddleReadout.delta.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                    <MathText text={saddleReadout.verdict.detail} />
                  </p>
                </div>
              </div>
            )}

            {/* Scene 2 Controls: Polar Double Integral */}
            {sceneId === 'polar_integral' && (
              <div className="space-y-4">
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'极角上限 $\\theta_{\\max} \\in [\\frac{\\pi}{6}, 2\\pi]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {polarReadout.thetaDeg}° ({polarReadout.thetaPiRatio}π)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Math.PI / 6}
                      max={Math.PI * 2}
                      step={Math.PI / 24}
                      value={thetaMax}
                      onChange={(e) => setThetaMax(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'极径上限 $r_{\\max} \\in [0.5, 2.0]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {rMax.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={rMax}
                      onChange={(e) => setRMax(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>
                </div>

                {/* Live Polar Numerical Volume Readout */}
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--qh-ink)]">
                    实时体积积分与高亮微元读数
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-accent-ink)]">
                        <MathText text="精确解析体积 $V$" />
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[var(--qh-accent-ink)] mt-0.5">
                        {polarReadout.exactVolume.toFixed(4)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-ink-muted)]">
                        极坐标网格黎曼和
                      </div>
                      <div className="font-mono-num text-lg font-semibold text-[var(--qh-ink)] mt-0.5">
                        {polarReadout.numericalVolume.toFixed(4)}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text="高亮微元半径 $r_0$" />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {polarReadout.sampleR.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'面积微元 $d\\sigma = r_0\\,\\Delta r\\,\\Delta\\theta$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-warn)]">
                        {polarReadout.sampleArea.toFixed(4)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'柱体微元 $dV = f(r_0)\\,d\\sigma$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                        {polarReadout.sampleVol.toFixed(4)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Scene 3 Controls: Solid of Revolution */}
            {sceneId === 'solid_revolution' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                    <MathText text="旋转体积分微元法切换（母线 $f(x) = 2x - x^2$）" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRevMethod('disk')}
                      className={`qh-focus-ring rounded-lg border px-3 py-2 text-left transition-colors ${
                        revMethod === 'disk'
                          ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)]'
                      }`}
                    >
                      <div className="text-xs font-semibold">圆盘法 Disk</div>
                      <div className="text-[11px] opacity-85 mt-0.5">
                        <MathText text={'$dV = \\pi[f(x)]^2\\,dx$（绕 $x$ 轴）'} />
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevMethod('shell')}
                      className={`qh-focus-ring rounded-lg border px-3 py-2 text-left transition-colors ${
                        revMethod === 'shell'
                          ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)]'
                      }`}
                    >
                      <div className="text-xs font-semibold">柱壳法 Shell</div>
                      <div className="text-[11px] opacity-85 mt-0.5">
                        <MathText text={'$dV = 2\\pi x f(x)\\,dx$（绕 $y$ 轴）'} />
                      </div>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'微元切片数 $N \\in [4, 24]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {sliceCount} 片（Δx = {revolutionReadout.dx.toFixed(3)}）
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={24}
                      step={1}
                      value={sliceCount}
                      onChange={(e) => setSliceCount(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'剖切旋转角 $\\phi \\in [30^\\circ, 360^\\circ]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {sweepDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={360}
                      step={5}
                      value={sweepDeg}
                      onChange={(e) => setSweepDeg(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>
                </div>

                {/* Live Disk vs Shell Exact Comparison */}
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--qh-ink)]">
                      <MathText text={`精确体积 vs 离散微元和（$N=${sliceCount}$）`} />
                    </span>
                    <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                      误差 {revolutionReadout.relErrorPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-accent-ink)]">
                        <MathText
                          text={
                            revMethod === 'disk'
                              ? '精确值 $\\frac{16\\pi}{15}$'
                              : '精确值 $\\frac{8\\pi}{3}$'
                          }
                        />
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[var(--qh-accent-ink)] mt-0.5">
                        {revolutionReadout.fullExact.toFixed(4)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-ink-muted)]">
                        <MathText text="当前黎曼近似 $V_N$" />
                      </div>
                      <div className="font-mono-num text-lg font-semibold text-[var(--qh-ink)] mt-0.5">
                        {revolutionReadout.riemannFull.toFixed(4)}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text="高亮单个微元中心 $x_k$" />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {revolutionReadout.highlightX.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'单个微元体积 $\\Delta V_k$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                        {revolutionReadout.highlightDv.toFixed(4)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        当前 {sweepDeg}° 剖切体体积
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-warn)]">
                        {revolutionReadout.cutawayExact.toFixed(4)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Scene 4 Controls: Linear Algebra 3D Matrix Transform, Eigenvectors & Quadric Form */}
            {sceneId === 'linear_eigen_quadric' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                    矩阵变换预设
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {LINEAR_PRESETS.map((preset) => {
                      const active = linearPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setLinearPreset(preset.id);
                            setLambda1(preset.defaultLambdas[0]);
                            setLambda2(preset.defaultLambdas[1]);
                            setLambda3(preset.defaultLambdas[2]);
                            setInterpT(1.0);
                          }}
                          className={`qh-focus-ring rounded-lg border px-2 py-2 text-center transition-colors ${
                            active
                              ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                              : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)]'
                          }`}
                        >
                          <div className="text-xs font-semibold">
                            {preset.label}
                          </div>
                          <div className="text-[10.5px] opacity-85 mt-0.5">
                            <MathText text={preset.formula} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interpolation t slider + quick snaps */}
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'球面 → 椭球变形插值 $t \\in [0, 1]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                        t = {interpT.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={interpT}
                      onChange={(e) => setInterpT(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 't=0 单位球', val: 0 },
                      { label: 't=0.5 过渡态', val: 0.5 },
                      { label: 't=1 目标椭球', val: 1 },
                    ].map((snap) => (
                      <button
                        key={snap.val}
                        type="button"
                        onClick={() => setInterpT(snap.val)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          Math.abs(interpT - snap.val) < 0.015
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        {snap.label}
                      </button>
                    ))}
                  </div>

                  {/* Eigenvalue sliders */}
                  {[
                    {
                      key: 'l1',
                      label: '特征值 $\\lambda_1$（主轴 1）',
                      value: lambda1,
                      setter: setLambda1,
                    },
                    {
                      key: 'l2',
                      label: '特征值 $\\lambda_2$（主轴 2）',
                      value: lambda2,
                      setter: setLambda2,
                    },
                    {
                      key: 'l3',
                      label: '特征值 $\\lambda_3$（主轴 3）',
                      value: lambda3,
                      setter: setLambda3,
                    },
                  ].map((item) => (
                    <label key={item.key} className="block space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--qh-ink-secondary)]">
                          <MathText text={item.label} />
                        </span>
                        <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                          {item.value.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.5}
                        step={0.1}
                        value={item.value}
                        onChange={(e) => item.setter(Number(e.target.value))}
                        className="qh-slider w-full"
                      />
                    </label>
                  ))}
                </div>

                {/* Live KaTeX Characteristic Equation, Standard Form & Deflection Readout */}
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--qh-ink)]">
                      实时特征方程、标准形与偏转角对比
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        linearReadout.isSymmetric
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : linearReadout.isDiagonalizable
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                      }`}
                    >
                      {linearReadout.isSymmetric
                        ? '实对称 · 正交主轴正定'
                        : linearReadout.isDiagonalizable
                          ? '非对称 · 特征向量不正交'
                          : '重根亏损 · 不可对角化'}
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5 overflow-x-auto space-y-1.5 text-xs">
                    <MathText text={`$$${linearReadout.matrixLatex}$$`} />
                    <MathText text={`$$${linearReadout.charEqLatex}$$`} />
                    <MathText text={`$$${linearReadout.quadricStdLatex}$$`} />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-accent-ink)]">
                        特征向量偏转夹角
                      </div>
                      <div className="font-mono-num text-base font-bold text-[var(--qh-accent-ink)] mt-0.5">
                        0.0°（严格共线）
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-danger)]">
                        非特征测试矢量偏转角
                      </div>
                      <div className="font-mono-num text-base font-bold text-[var(--qh-danger)] mt-0.5">
                        {linearReadout.testDeflectionDeg.toFixed(1)}°（×
                        {linearReadout.testStretchRatio.toFixed(2)}）
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'迹与行列式守恒 $\\operatorname{tr}(A),\\; |A|$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {linearReadout.traceA.toFixed(2)} /{' '}
                        {linearReadout.detA.toFixed(3)}
                      </span>
                    </div>
                    {linearReadout.isSymmetric && (
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--qh-ink-secondary)]">
                          <MathText text={'椭球半轴 $a_i = 1/\\sqrt{\\lambda_i}$'} />
                        </span>
                        <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                          {linearReadout.semiAxes
                            .map((v) => v.toFixed(2))
                            .join(' , ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Scene 5 Controls: Total Differential Tangent Plane & Gradient Directional Derivative */}
            {sceneId === 'multivar_tangent_grad' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                    光滑二元曲面预设
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {TANGENT_SURFACE_PRESETS.map((preset) => {
                      const active = tangentPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setTangentPreset(preset.id);
                            setTanX0(preset.defaultPoint[0]);
                            setTanY0(preset.defaultPoint[1]);
                            setDirThetaDeg(preset.defaultThetaDeg);
                          }}
                          className={`qh-focus-ring rounded-lg border px-2 py-2 text-center transition-colors ${
                            active
                              ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                              : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)]'
                          }`}
                        >
                          <div className="text-xs font-semibold">
                            {preset.label}
                          </div>
                          <div className="text-[10.5px] opacity-85 mt-0.5">
                            <MathText text={preset.formula} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'切点横坐标 $x_0 \\in [-1.2, 1.2]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {tanX0.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1.2}
                      max={1.2}
                      step={0.05}
                      value={tanX0}
                      onChange={(e) => setTanX0(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'切点纵坐标 $y_0 \\in [-1.2, 1.2]$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {tanY0.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1.2}
                      max={1.2}
                      step={0.05}
                      value={tanY0}
                      onChange={(e) => setTanY0(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'方向角 $\\theta \\in [0^\\circ, 360^\\circ]$（$\\mathbf{e}_l$）'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-warn)]">
                        {Math.round(tangentReadout.thetaDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={dirThetaDeg}
                      onChange={(e) => setDirThetaDeg(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDirThetaDeg(Math.round(tangentReadout.gradAngleDeg))
                      }
                      className="rounded-md border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-accent-ink)] transition hover:opacity-90"
                    >
                      对齐最速上升梯度
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDirThetaDeg(
                          Math.round((tangentReadout.gradAngleDeg + 90) % 360)
                        )
                      }
                      className="rounded-md border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                    >
                      沿等高线切向（0 变化率）
                    </button>
                  </div>
                </div>

                {/* Live KaTeX Total Differential, Gradient & Directional Derivative Readout */}
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--qh-ink)]">
                      实时全微分与方向导数读数
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        tangentReadout.statusTone === 'emerald'
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : tangentReadout.statusTone === 'warn'
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                      }`}
                    >
                      {tangentReadout.statusLabel}
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5 overflow-x-auto space-y-1.5 text-xs">
                    <MathText text={`$$${tangentReadout.totalDiffLatex}$$`} />
                    <MathText text={`$$${tangentReadout.gradLatex}$$`} />
                    <MathText text={`$$${tangentReadout.dirDerivLatex}$$`} />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-accent-ink)]">
                        <MathText text={'方向导数 $\\frac{\\partial f}{\\partial l}$'} />
                      </div>
                      <div className="font-mono-num text-lg font-bold text-[var(--qh-accent-ink)] mt-0.5">
                        {tangentReadout.directionalDerivative.toFixed(3)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                      <div className="text-[11px] text-[var(--qh-ink-muted)]">
                        <MathText text={'最大变化率 $\\|\\nabla f\\|$'} />
                      </div>
                      <div className="font-mono-num text-lg font-semibold text-[var(--qh-ink)] mt-0.5">
                        {tangentReadout.gradNorm.toFixed(3)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'单位方向向量 $\\mathbf{e}_l$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-warn)]">
                        ({tangentReadout.dirX.toFixed(2)},{' '}
                        {tangentReadout.dirY.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--qh-ink-secondary)]">
                        <MathText text={'与梯度夹角 $\\alpha = \\angle(\\nabla f, \\mathbf{e}_l)$'} />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {tangentReadout.angleToGradDeg.toFixed(1)}°
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Math3dLab;
