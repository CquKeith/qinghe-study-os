import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ArrowCounterClockwise,
  Cube,
  Drop,
  Pause,
  Play,
  Warning,
} from '@phosphor-icons/react';
import { resolvePublicAssetUrl } from '../../data/lab3dData';
import type { BotanicalSpecies, BotanicalStageId } from '../../types';
import {
  ThreeViewportCore,
  disposeObject3D,
  type ThreeViewportContext,
} from './ThreeViewportCore';

export interface Terrarium3dViewProps {
  stageId: BotanicalStageId;
  species: BotanicalSpecies;
  vitality: 'hydrated' | 'needs_water';
  heightClass?: string;
  /** Optional custom 2D fallback node when WebGL is unavailable */
  fallback2d?: React.ReactNode;
}

const STAGE_ORDER: readonly BotanicalStageId[] = [
  'seed',
  'cotyledon',
  'rosette',
  'bolting',
  'flowering',
  'silique',
] as const;

const STAGE_OBJECT_NAMES: Record<BotanicalStageId, string> = {
  seed: 'Stage_Seed',
  cotyledon: 'Stage_Cotyledon',
  rosette: 'Stage_Rosette',
  bolting: 'Stage_Bolting',
  flowering: 'Stage_Flowering',
  silique: 'Stage_Silique',
};

const STAGE_SWAY_WEIGHT: Record<BotanicalStageId, number> = {
  seed: 0.15,
  cotyledon: 0.45,
  rosette: 0.55,
  bolting: 0.85,
  flowering: 1.0,
  silique: 0.95,
};

const TERRARIUM_GROUND_Y = -1.02;
const MUTED_SAGE_TINT = new THREE.Color(0x8e9b82);

interface TrackedStageNode {
  object: THREE.Object3D;
  stageId: BotanicalStageId;
  stageIndex: number;
  baseRotationX: number;
  baseRotationZ: number;
  swayWeight: number;
}

interface TrackedPlantMaterial {
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  originalColor: THREE.Color;
  originalEmissive: THREE.Color;
}

function matchStageIdFromName(name: string): BotanicalStageId | null {
  if (!name) return null;
  const lower = name.toLowerCase();
  for (const id of STAGE_ORDER) {
    const token = STAGE_OBJECT_NAMES[id].toLowerCase();
    if (
      lower === token ||
      lower.startsWith(`${token}_`) ||
      lower.startsWith(`${token}.`) ||
      lower.startsWith(`${token}-`) ||
      lower.includes(token)
    ) {
      return id;
    }
  }
  return null;
}

function isBaseObjectName(name: string): boolean {
  const lower = (name || '').toLowerCase();
  return (
    lower.includes('stage_base') ||
    lower.includes('terrarium') ||
    lower.includes('glass') ||
    lower.includes('pot') ||
    lower.includes('soil') ||
    lower.includes('base')
  );
}

/**
 * Builds the matte laboratory cylindrical terracotta + humus soil + glass dome base
 * shared by procedural botanical fallbacks (and Oryza sativa mode).
 */
function buildTerrariumBaseGroup(): THREE.Group {
  const baseGroup = new THREE.Group();
  baseGroup.name = 'Stage_Base';

  // Matte botanical terracotta / stone saucer
  const potMat = new THREE.MeshStandardMaterial({
    color: 0xc2987b,
    roughness: 0.86,
    metalness: 0.04,
  });
  const potMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.78, 0.46, 28),
    potMat
  );
  potMesh.position.y = 0.23;
  potMesh.name = 'Terrarium_Pot';
  baseGroup.add(potMesh);

  // Subtle rim ring
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd1ad92,
    roughness: 0.8,
    metalness: 0.05,
  });
  const rimMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.91, 0.045, 10, 32),
    rimMat
  );
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.45;
  rimMesh.name = 'Terrarium_Rim';
  baseGroup.add(rimMesh);

  // Dark rich laboratory substrate mound
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x3b352e,
    roughness: 0.96,
    metalness: 0.0,
  });
  const soilDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.84, 0.08, 24),
    soilMat
  );
  soilDisk.position.y = 0.44;
  soilDisk.name = 'Terrarium_Soil';
  baseGroup.add(soilDisk);

  // Fine mineral pebbles on substrate
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0x8b9890,
    roughness: 0.9,
    metalness: 0.02,
  });
  const pebbleGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const pebbleCoords: [number, number, number, number][] = [
    [-0.42, 0.49, 0.26, 0.9],
    [0.38, 0.49, -0.32, 1.1],
    [0.52, 0.48, 0.22, 0.75],
    [-0.24, 0.48, -0.46, 0.85],
    [0.14, 0.49, 0.5, 0.7],
  ];
  pebbleCoords.forEach(([x, y, z, s], idx) => {
    const p = new THREE.Mesh(pebbleGeo, pebbleMat);
    p.position.set(x, y, z);
    p.scale.set(s * 1.2, s * 0.65, s);
    p.rotation.set(idx * 0.7, idx * 1.1, 0);
    baseGroup.add(p);
  });

  // Subtle museum-grade cylindrical glass cloche wall (low opacity, depthWrite false)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdceae3,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glassWall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.89, 0.89, 1.85, 32, 1, true),
    glassMat
  );
  glassWall.position.y = 1.38;
  glassWall.name = 'Terrarium_Glass';
  baseGroup.add(glassWall);

  // Delicate brass-sage top glass ring
  const topRingMat = new THREE.MeshStandardMaterial({
    color: 0x6bae94,
    roughness: 0.45,
    metalness: 0.25,
    transparent: true,
    opacity: 0.45,
  });
  const topRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.89, 0.015, 8, 36),
    topRingMat
  );
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 2.3;
  baseGroup.add(topRing);

  return baseGroup;
}

/**
 * Clean matte low-poly Arabidopsis thaliana procedural fallback with all 6 named stages.
 */
function buildProceduralArabidopsisTerrarium(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Procedural_Arabidopsis_Terrarium';
  root.add(buildTerrariumBaseGroup());

  const seedMat = new THREE.MeshStandardMaterial({
    color: 0xc58d4e,
    roughness: 0.78,
    metalness: 0.02,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x2f6b53,
    roughness: 0.72,
    metalness: 0.02,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x1b7f5c,
    roughness: 0.68,
    metalness: 0.02,
  });
  const youngLeafMat = new THREE.MeshStandardMaterial({
    color: 0x4ca683,
    roughness: 0.65,
    metalness: 0.02,
  });
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8f5,
    roughness: 0.55,
    metalness: 0.0,
  });
  const stamenMat = new THREE.MeshStandardMaterial({
    color: 0xd9a13b,
    roughness: 0.6,
    metalness: 0.02,
  });
  const siliqueMat = new THREE.MeshStandardMaterial({
    color: 0x5c9e79,
    roughness: 0.64,
    metalness: 0.02,
  });

  // 1. Stage_Seed: germinating seed coat + tiny hypocotyl hook
  const stageSeed = new THREE.Group();
  stageSeed.name = 'Stage_Seed';
  stageSeed.position.y = 0.49;
  const seedBody = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), seedMat);
  seedBody.scale.set(1.25, 0.85, 0.9);
  seedBody.position.set(0, 0.04, 0);
  stageSeed.add(seedBody);
  const sproutTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 8), youngLeafMat);
  sproutTip.position.set(0.03, 0.12, 0);
  sproutTip.rotation.z = -0.35;
  stageSeed.add(sproutTip);
  root.add(stageSeed);

  // 2. Stage_Cotyledon: slender hypocotyl + pair of obovate cotyledons
  const stageCotyledon = new THREE.Group();
  stageCotyledon.name = 'Stage_Cotyledon';
  stageCotyledon.position.y = 0.49;
  const hypocotyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.024, 0.24, 8),
    stemMat
  );
  hypocotyl.position.y = 0.12;
  stageCotyledon.add(hypocotyl);
  for (const side of [-1, 1]) {
    const cot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), youngLeafMat);
    cot.scale.set(1.35, 0.24, 0.82);
    cot.position.set(side * 0.13, 0.23, 0);
    cot.rotation.z = -side * 0.22;
    stageCotyledon.add(cot);
  }
  root.add(stageCotyledon);

  // 3. Stage_Rosette: spiral basal Arabidopsis rosette leaves
  const stageRosette = new THREE.Group();
  stageRosette.name = 'Stage_Rosette';
  stageRosette.position.y = 0.52;
  const leafGeo = new THREE.SphereGeometry(0.18, 12, 8);
  const rosetteCount = 9;
  for (let i = 0; i < rosetteCount; i += 1) {
    const angle = i * 2.39996; // Golden angle phyllotaxis (~137.5 deg)
    const tier = i < 5 ? 0 : 1;
    const dist = tier === 0 ? 0.27 : 0.17;
    const blade = new THREE.Mesh(leafGeo, tier === 0 ? leafMat : youngLeafMat);
    blade.scale.set(tier === 0 ? 1.45 : 1.05, 0.16, tier === 0 ? 0.78 : 0.62);
    const pivot = new THREE.Group();
    pivot.rotation.y = angle;
    blade.position.set(dist, tier === 0 ? 0.05 : 0.11, 0);
    blade.rotation.z = tier === 0 ? 0.18 : 0.42;
    pivot.add(blade);
    stageRosette.add(pivot);
  }
  root.add(stageRosette);

  // 4. Stage_Bolting: elongating central inflorescence stem + cauline leaves + buds
  const stageBolting = new THREE.Group();
  stageBolting.name = 'Stage_Bolting';
  stageBolting.position.y = 0.54;
  const mainStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.036, 1.15, 10),
    stemMat
  );
  mainStem.position.y = 0.58;
  stageBolting.add(mainStem);
  for (let i = 0; i < 3; i += 1) {
    const angle = i * 2.1 + 0.5;
    const cauline = new THREE.Mesh(leafGeo, leafMat);
    cauline.scale.set(0.72, 0.13, 0.42);
    const p = new THREE.Group();
    p.position.y = 0.34 + i * 0.24;
    p.rotation.y = angle;
    cauline.position.set(0.12, 0.03, 0);
    cauline.rotation.z = 0.45;
    p.add(cauline);
    stageBolting.add(p);
  }
  const bud = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), youngLeafMat);
  bud.position.y = 1.17;
  stageBolting.add(bud);
  root.add(stageBolting);

  // 5. Stage_Flowering: lateral branches + cruciform 4-petaled white Arabidopsis blossoms
  const stageFlowering = new THREE.Group();
  stageFlowering.name = 'Stage_Flowering';
  stageFlowering.position.y = 0.54;
  const flowerSpecs: [number, number, number, number][] = [
    [0, 1.24, 0, 1.0],
    [0.24, 1.02, 0.14, 0.85],
    [-0.25, 0.96, 0.12, 0.85],
    [0.08, 1.08, -0.24, 0.82],
    [-0.16, 1.12, -0.18, 0.78],
  ];
  const petalGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const centerGeo = new THREE.SphereGeometry(0.024, 8, 6);
  for (const [fx, fy, fz, sc] of flowerSpecs) {
    if (fx !== 0 || fz !== 0) {
      const start = new THREE.Vector3(0, Math.max(0.55, fy - 0.32), 0);
      const end = new THREE.Vector3(fx, fy - 0.03, fz);
      const dir = new THREE.Vector3().subVectors(end, start);
      const len = dir.length();
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.015, len, 6),
        stemMat
      );
      branch.position.copy(start).addScaledVector(dir, 0.5);
      branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      stageFlowering.add(branch);
    }
    const blossom = new THREE.Group();
    blossom.position.set(fx, fy, fz);
    blossom.scale.setScalar(sc);
    for (let p = 0; p < 4; p += 1) {
      const a = (p * Math.PI) / 2;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.scale.set(1.25, 0.25, 0.75);
      petal.position.set(Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06);
      petal.rotation.y = -a;
      blossom.add(petal);
    }
    const center = new THREE.Mesh(centerGeo, stamenMat);
    center.position.y = 0.012;
    blossom.add(center);
    stageFlowering.add(blossom);
  }
  root.add(stageFlowering);

  // 6. Stage_Silique: ascending elongated Arabidopsis seed pods (长角果)
  const stageSilique = new THREE.Group();
  stageSilique.name = 'Stage_Silique';
  stageSilique.position.y = 0.54;
  const podGeo = new THREE.CapsuleGeometry(0.02, 0.28, 4, 8);
  const podConfigs: [number, number, number][] = [
    [0.64, 0.2, 0.55],
    [0.74, 2.3, 0.58],
    [0.84, 4.4, 0.52],
    [0.94, 1.2, 0.48],
    [1.04, 3.3, 0.44],
    [1.12, 5.4, 0.4],
  ];
  for (const [py, yaw, tilt] of podConfigs) {
    const holder = new THREE.Group();
    holder.position.y = py;
    holder.rotation.y = yaw;
    const pod = new THREE.Mesh(podGeo, siliqueMat);
    pod.position.set(0.16, 0.12, 0);
    pod.rotation.z = -tilt;
    holder.add(pod);
    stageSilique.add(holder);
  }
  root.add(stageSilique);

  return root;
}

/**
 * Authentic matte low-poly Oryza sativa (青禾水稻) 6-stage procedural terrarium.
 */
function buildProceduralRiceTerrarium(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Procedural_Rice_Terrarium';
  root.add(buildTerrariumBaseGroup());

  const grainMat = new THREE.MeshStandardMaterial({
    color: 0xd4a652,
    roughness: 0.72,
    metalness: 0.03,
  });
  const culmMat = new THREE.MeshStandardMaterial({
    color: 0x2d7254,
    roughness: 0.7,
    metalness: 0.02,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x1b7f5c,
    roughness: 0.66,
    metalness: 0.02,
  });
  const lightBladeMat = new THREE.MeshStandardMaterial({
    color: 0x52a882,
    roughness: 0.66,
    metalness: 0.02,
  });
  const panicleMat = new THREE.MeshStandardMaterial({
    color: 0xd99b38,
    roughness: 0.68,
    metalness: 0.04,
  });

  // 1. Stage_Seed: rice caryopsis grain + vertical coleoptile shoot
  const stageSeed = new THREE.Group();
  stageSeed.name = 'Stage_Seed';
  stageSeed.position.y = 0.49;
  const grain = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 8), grainMat);
  grain.rotation.z = Math.PI / 2 - 0.15;
  grain.position.set(0, 0.04, 0);
  stageSeed.add(grain);
  const coleoptile = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 8), lightBladeMat);
  coleoptile.position.set(-0.02, 0.14, 0);
  stageSeed.add(coleoptile);
  root.add(stageSeed);

  // 2. Stage_Cotyledon: slender linear seedling blades
  const stageCotyledon = new THREE.Group();
  stageCotyledon.name = 'Stage_Cotyledon';
  stageCotyledon.position.y = 0.49;
  const bladeGeo = new THREE.ConeGeometry(0.045, 0.56, 5);
  for (let i = 0; i < 3; i += 1) {
    const b = new THREE.Mesh(bladeGeo, lightBladeMat);
    b.scale.set(1.2, 1.0, 0.25);
    const holder = new THREE.Group();
    holder.rotation.y = (i * Math.PI * 2) / 3 + 0.3;
    b.position.set(0.09, 0.24, 0);
    b.rotation.z = -0.38;
    holder.add(b);
    stageCotyledon.add(holder);
  }
  root.add(stageCotyledon);

  // 3. Stage_Rosette: multi-tiller dense grassy clump
  const stageRosette = new THREE.Group();
  stageRosette.name = 'Stage_Rosette';
  stageRosette.position.y = 0.5;
  const longBladeGeo = new THREE.ConeGeometry(0.055, 0.85, 5);
  for (let i = 0; i < 10; i += 1) {
    const holder = new THREE.Group();
    holder.rotation.y = i * 2.39996;
    const blade = new THREE.Mesh(longBladeGeo, i % 2 === 0 ? bladeMat : lightBladeMat);
    blade.scale.set(1.1, 0.85 + (i % 3) * 0.15, 0.22);
    blade.position.set(0.18, 0.34, 0);
    blade.rotation.z = -0.42 - (i % 3) * 0.08;
    holder.add(blade);
    stageRosette.add(holder);
  }
  root.add(stageRosette);

  // 4. Stage_Bolting: segmented culms + erect flag leaf
  const stageBolting = new THREE.Group();
  stageBolting.name = 'Stage_Bolting';
  stageBolting.position.y = 0.5;
  const culmOffsets: [number, number, number][] = [
    [0, 0, 1.15],
    [0.12, 0.08, 1.02],
    [-0.11, -0.06, 0.96],
  ];
  for (const [cx, cz, ch] of culmOffsets) {
    const culm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.032, ch, 8),
      culmMat
    );
    culm.position.set(cx, ch / 2, cz);
    stageBolting.add(culm);
  }
  const flagLeaf = new THREE.Mesh(longBladeGeo, bladeMat);
  flagLeaf.scale.set(1.2, 0.95, 0.22);
  flagLeaf.position.set(-0.12, 0.98, 0.04);
  flagLeaf.rotation.z = 0.28;
  stageBolting.add(flagLeaf);
  root.add(stageBolting);

  // 5. Stage_Flowering: arching spikelet panicle
  const stageFlowering = new THREE.Group();
  stageFlowering.name = 'Stage_Flowering';
  stageFlowering.position.y = 0.5;
  const spikeletGeo = new THREE.SphereGeometry(0.035, 8, 6);
  for (let i = 0; i < 8; i += 1) {
    const t = i / 7;
    const sx = 0.04 + t * 0.32;
    const sy = 1.16 + Math.sin(t * Math.PI) * 0.14 - t * 0.12;
    const sz = Math.sin(i * 1.4) * 0.09;
    const sp = new THREE.Mesh(spikeletGeo, lightBladeMat);
    sp.scale.set(1.5, 0.65, 0.65);
    sp.position.set(sx, sy, sz);
    sp.rotation.z = -0.35 - t * 0.65;
    stageFlowering.add(sp);
  }
  root.add(stageFlowering);

  // 6. Stage_Silique: plump golden drooping harvest rice panicle
  const stageSilique = new THREE.Group();
  stageSilique.name = 'Stage_Silique';
  stageSilique.position.y = 0.5;
  const harvestGrainGeo = new THREE.CapsuleGeometry(0.026, 0.065, 4, 8);
  for (let i = 0; i < 16; i += 1) {
    const t = i / 15;
    const gx = 0.06 + t * 0.44;
    const gy = 1.2 + Math.sin(t * Math.PI * 0.85) * 0.12 - t * t * 0.42;
    const gz = Math.cos(i * 1.9) * 0.11;
    const g = new THREE.Mesh(harvestGrainGeo, panicleMat);
    g.position.set(gx, gy, gz);
    g.rotation.z = -0.5 - t * 0.95;
    stageSilique.add(g);
  }
  root.add(stageSilique);

  return root;
}

/**
 * Lazy-loadable 3D Botanical Terrarium for 青禾学律 v3.0.0.
 * Loads Blender-authored `arabidopsis_terrarium.glb` via GLTFLoader with procedural
 * matte botanical fallback, cumulative 6-stage mesh toggling, gentle power-safe sway,
 * and subtle muted-sage tinting when vitality === 'needs_water'.
 */
export const Terrarium3dView: React.FC<Terrarium3dViewProps> = ({
  stageId,
  species,
  vitality,
  heightClass = 'h-[220px]',
  fallback2d,
}) => {
  const [ctxReady, setCtxReady] = useState(false);
  const [sourceKind, setSourceKind] = useState<'loading' | 'glb' | 'procedural'>('loading');
  const [isPaused, setIsPaused] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const viewportCtxRef = useRef<ThreeViewportContext | null>(null);
  const specimenRootRef = useRef<THREE.Object3D | null>(null);
  const plantSwayPivotRef = useRef<THREE.Group | null>(null);
  const trackedStagesRef = useRef<TrackedStageNode[]>([]);
  const trackedPlantMaterialsRef = useRef<TrackedPlantMaterial[]>([]);
  const stageIdRef = useRef<BotanicalStageId>(stageId);
  const vitalityRef = useRef<'hydrated' | 'needs_water'>(vitality);

  stageIdRef.current = stageId;
  vitalityRef.current = vitality;

  const glbUrl = useMemo(
    () => resolvePublicAssetUrl('assets/3d/arabidopsis_terrarium.glb'),
    []
  );

  // Apply cumulative stage visibility and vitality tinting without rebuilding geometry
  const applyStageAndVitality = useCallback(
    (
      targetStageId: BotanicalStageId,
      targetVitality: 'hydrated' | 'needs_water'
    ) => {
      const targetIndex = Math.max(0, STAGE_ORDER.indexOf(targetStageId));
      const needsWater = targetVitality === 'needs_water';

      for (const item of trackedStagesRef.current) {
        const visible = item.stageIndex <= targetIndex;
        item.object.visible = visible;
        if (!needsWater) {
          item.object.rotation.x = item.baseRotationX;
          item.object.rotation.z = item.baseRotationZ;
        }
      }

      if (plantSwayPivotRef.current && !needsWater) {
        plantSwayPivotRef.current.rotation.set(0, 0, 0);
      }

      for (const entry of trackedPlantMaterialsRef.current) {
        if (needsWater) {
          entry.material.color
            .copy(entry.originalColor)
            .lerp(MUTED_SAGE_TINT, 0.44);
        } else {
          entry.material.color.copy(entry.originalColor);
        }
        entry.material.emissive.copy(entry.originalEmissive);
        entry.material.needsUpdate = true;
      }

      const ctx = viewportCtxRef.current;
      if (ctx) {
        ctx.renderer.render(ctx.scene, ctx.camera);
      }
    },
    []
  );

  // Normalize scale/ground placement, catalog stage nodes & plant materials, and mount into contentRoot
  const mountSpecimen = useCallback(
    (rawRoot: THREE.Object3D, kind: 'glb' | 'procedural') => {
      const ctx = viewportCtxRef.current;
      if (!ctx) {
        disposeObject3D(rawRoot);
        return;
      }

      // Cleanly dispose previous specimen if present
      if (specimenRootRef.current) {
        ctx.contentRoot.remove(specimenRootRef.current);
        disposeObject3D(specimenRootRef.current);
        specimenRootRef.current = null;
      }
      plantSwayPivotRef.current = null;
      trackedStagesRef.current = [];
      trackedPlantMaterialsRef.current = [];

      // Ensure everything is visible for deterministic bounding box normalization across all 6 stages
      rawRoot.traverse((obj) => {
        obj.visible = true;
      });
      rawRoot.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(rawRoot);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const targetSpan = 2.25;
      const scale = targetSpan / maxDim;

      const wrapper = new THREE.Group();
      wrapper.name = '__qh_terrarium_specimen__';
      rawRoot.scale.multiplyScalar(scale);
      rawRoot.position.set(
        -center.x * scale,
        TERRARIUM_GROUND_Y - box.min.y * scale,
        -center.z * scale
      );
      wrapper.add(rawRoot);

      // Index named stage nodes & clone/record plant materials for reversible vitality tint
      const stageNodes: TrackedStageNode[] = [];
      const visitedStageRoots = new Set<THREE.Object3D>();
      const plantMatSet = new Set<THREE.Material>();

      const hasTrackedStageAncestor = (obj: THREE.Object3D): boolean => {
        let p = obj.parent;
        while (p) {
          if (visitedStageRoots.has(p)) return true;
          p = p.parent;
        }
        return false;
      };

      rawRoot.traverse((obj) => {
        const matchedStage = matchStageIdFromName(obj.name);
        if (matchedStage && !hasTrackedStageAncestor(obj)) {
          visitedStageRoots.add(obj);
          const stageIndex = STAGE_ORDER.indexOf(matchedStage);
          stageNodes.push({
            object: obj,
            stageId: matchedStage,
            stageIndex,
            baseRotationX: obj.rotation.x,
            baseRotationZ: obj.rotation.z,
            swayWeight: STAGE_SWAY_WEIGHT[matchedStage],
          });
        }
      });

      // Collect plant materials (inside stage objects, excluding terracotta/glass base)
      const plantMaterials: TrackedPlantMaterial[] = [];
      const origToClone = new Map<THREE.Material, THREE.Material>();
      const replacedOriginals = new Set<THREE.Material>();

      const registerMeshMaterials = (obj: THREE.Object3D) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = mats.map((m) => {
          const existing = origToClone.get(m);
          if (existing) return existing;
          if (plantMatSet.has(m)) return m;
          if (
            m instanceof THREE.MeshStandardMaterial ||
            m instanceof THREE.MeshPhysicalMaterial
          ) {
            const copy = m.clone();
            origToClone.set(m, copy);
            replacedOriginals.add(m);
            plantMatSet.add(copy);
            plantMaterials.push({
              material: copy,
              originalColor: copy.color.clone(),
              originalEmissive: copy.emissive.clone(),
            });
            return copy;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      };

      if (stageNodes.length > 0) {
        for (const node of stageNodes) {
          node.object.traverse(registerMeshMaterials);
        }
      } else {
        rawRoot.traverse((obj) => {
          if (!isBaseObjectName(obj.name)) {
            registerMeshMaterials(obj);
          }
        });
      }

      // Dispose unreferenced original materials that were cloned onto plant meshes
      for (const origMat of replacedOriginals) {
        origMat.dispose();
      }

      // Group top-level plant stages under a shared soil-crown pivot so stem, blossoms & siliques stay 100% locked while swaying
      const directPlantStages = stageNodes
        .map((n) => n.object)
        .filter((obj) => obj.parent === rawRoot);
      let swayPivot: THREE.Group | null = null;
      if (directPlantStages.length > 0) {
        wrapper.updateMatrixWorld(true);
        const seedNode =
          stageNodes.find((n) => n.stageId === 'seed')?.object ??
          directPlantStages[0];
        const seedBox = new THREE.Box3().setFromObject(seedNode);
        const effectiveScaleY = rawRoot.scale.y || 1;
        const soilLocalY = Number.isFinite(seedBox.min.y)
          ? (seedBox.min.y - rawRoot.position.y) / effectiveScaleY
          : 0;
        swayPivot = new THREE.Group();
        swayPivot.name = '__qh_plant_sway_pivot__';
        swayPivot.position.set(0, soilLocalY, 0);
        rawRoot.add(swayPivot);
        for (const stObj of directPlantStages) {
          stObj.position.y -= soilLocalY;
          swayPivot.add(stObj);
        }
      }

      // Prevent translucent glass meshes from causing depth sorting artifacts
      rawRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (mat.transparent && mat.opacity < 0.85) {
            mat.depthWrite = false;
            mesh.renderOrder = 2;
          }
        }
      });

      ctx.contentRoot.add(wrapper);
      specimenRootRef.current = wrapper;
      plantSwayPivotRef.current = swayPivot;
      trackedStagesRef.current = stageNodes;
      trackedPlantMaterialsRef.current = plantMaterials;

      setSourceKind(kind);
      applyStageAndVitality(stageIdRef.current, vitalityRef.current);
    },
    [applyStageAndVitality]
  );

  // Load GLB (Arabidopsis) or build authentic procedural Oryza sativa specimen whenever viewport or species changes
  useEffect(() => {
    if (!ctxReady || !viewportCtxRef.current) return;

    let cancelled = false;

    if (species === 'rice') {
      const riceGroup = buildProceduralRiceTerrarium();
      mountSpecimen(riceGroup, 'procedural');
      return () => {
        cancelled = true;
      };
    }

    setSourceKind('loading');
    const loader = new GLTFLoader();
    loader.load(
      glbUrl,
      (gltf) => {
        if (cancelled) {
          disposeObject3D(gltf.scene);
          return;
        }
        mountSpecimen(gltf.scene, 'glb');
      },
      undefined,
      () => {
        if (cancelled) return;
        // Graceful procedural matte low-poly botanical fallback (zero console error spam)
        const fallbackGroup = buildProceduralArabidopsisTerrarium();
        mountSpecimen(fallbackGroup, 'procedural');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [ctxReady, species, glbUrl, mountSpecimen]);

  // Synchronize stage visibility & vitality tinting reactively
  useEffect(() => {
    if (!specimenRootRef.current) return;
    applyStageAndVitality(stageId, vitality);
  }, [stageId, vitality, applyStageAndVitality]);

  const handleViewportReady = useCallback((ctx: ThreeViewportContext) => {
    viewportCtxRef.current = ctx;
    ctx.controls.minDistance = 2.0;
    ctx.controls.maxDistance = 6.8;
    ctx.controls.maxPolarAngle = Math.PI * 0.56;
    setCtxReady(true);

    return () => {
      setCtxReady(false);
      viewportCtxRef.current = null;
      specimenRootRef.current = null;
      plantSwayPivotRef.current = null;
      trackedStagesRef.current = [];
      trackedPlantMaterialsRef.current = [];
    };
  }, []);

  // Ultra-gentle botanical sway (automatically halted by ThreeViewportCore when hidden/out-of-view/paused)
  const handleFrame = useCallback((_delta: number, elapsed: number) => {
    const stages = trackedStagesRef.current;
    if (stages.length === 0) return;

    const needsWater = vitalityRef.current === 'needs_water';
    const swayWeight = STAGE_SWAY_WEIGHT[stageIdRef.current] ?? 0.6;
    const swayScale = (needsWater ? 0.01 : 0.018) * swayWeight;
    const droopOffset = needsWater ? 0.03 * swayWeight : 0;

    if (plantSwayPivotRef.current) {
      plantSwayPivotRef.current.rotation.z =
        Math.sin(elapsed * 1.15) * swayScale + droopOffset;
      plantSwayPivotRef.current.rotation.x =
        Math.cos(elapsed * 0.85 + 0.6) * swayScale * 0.55;
      return;
    }

    for (const node of stages) {
      if (!node.object.visible) continue;
      const w = node.swayWeight;
      node.object.rotation.z =
        node.baseRotationZ + Math.sin(elapsed * 1.15) * swayScale * w + droopOffset * w;
      node.object.rotation.x =
        node.baseRotationX + Math.cos(elapsed * 0.85 + 0.6) * swayScale * 0.55 * w;
    }
  }, []);

  return (
    <ThreeViewportCore
      className={`w-full ${heightClass}`}
      cameraPosition={[2.35, 1.55, 2.75]}
      cameraTarget={[0, -0.05, 0]}
      fov={38}
      showGrid={true}
      gridConfig={[5, 10]}
      gridY={TERRARIUM_GROUND_Y}
      autoRotate={!isPaused}
      autoRotateSpeed={0.55}
      paused={isPaused}
      resetSignal={resetSignal}
      onReady={handleViewportReady}
      onFrame={handleFrame}
      fallback={fallback2d}
      fallbackTitle="当前环境不支持 3D 生态缸 WebGL 渲染"
      fallbackDescription="已自动切换为 2D 科学植物标本视图，学习发育进度不受影响。"
      ariaLabel={
        species === 'rice'
          ? '3D 青禾水稻植物生态缸'
          : '3D 拟南芥植物生态缸'
      }
    >
      {/* Top-Left Minimal Mode Pill */}
      <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
        <span
          data-testid="terrarium-3d-badge"
          className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)]/90 px-2 py-0.5 text-[10px] font-semibold text-[var(--qh-accent-ink)] backdrop-blur-xs"
        >
          <Cube size={11} weight="duotone" className="text-[var(--qh-accent)]" />
          <span>3D 生态缸</span>
        </span>
        {sourceKind === 'loading' && (
          <span className="inline-flex items-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)]/90 px-2 py-0.5 text-[10px] font-medium text-[var(--qh-ink-secondary)]">
            载入模型中…
          </span>
        )}
      </div>

      {/* Bottom-Left Vitality Micro Indicator (hidden while paused so ThreeViewportCore pause pill never overlaps) */}
      {!isPaused && (
        <div className="pointer-events-none absolute bottom-2 left-2">
          {vitality === 'needs_water' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]/95 px-2 py-0.5 text-[10px] font-semibold text-[var(--qh-warn)]">
              <Warning size={10} weight="duotone" />
              <span>缺水低垂 · 待灌溉</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)]/88 px-2 py-0.5 text-[10px] font-medium text-[var(--qh-ink-secondary)]">
              <Drop size={10} weight="fill" className="text-[var(--qh-accent)]" />
              <span>拖拽旋转 · 滚轮缩放</span>
            </span>
          )}
        </div>
      )}

      {/* Bottom-Right Subtle Controls */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setIsPaused((prev) => !prev)}
          title={isPaused ? '恢复微风摇曳与缓慢旋转' : '暂停旋转与动画（零 GPU 占用）'}
          aria-label={isPaused ? '恢复 3D 生态缸动画' : '暂停 3D 生态缸动画'}
          className="inline-flex items-center justify-center w-6 h-6 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)]/92 hover:bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
        >
          {isPaused ? <Play size={11} weight="fill" /> : <Pause size={11} weight="fill" />}
        </button>
        <button
          type="button"
          onClick={() => setResetSignal((prev) => prev + 1)}
          title="重置 3D 视角"
          aria-label="重置 3D 生态缸视角"
          className="inline-flex items-center justify-center w-6 h-6 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)]/92 hover:bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
        >
          <ArrowCounterClockwise size={11} weight="bold" />
        </button>
      </div>
    </ThreeViewportCore>
  );
};

export default Terrarium3dView;
