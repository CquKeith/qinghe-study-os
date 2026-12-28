import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  ArrowsOutCardinal,
  Atom,
  BookmarkSimple,
  CheckCircle,
  Crosshair,
  CubeTransparent,
  Dna,
  Flask,
  Sparkle,
} from '@phosphor-icons/react';
import {
  BIO_3D_MODELS,
  BIO_3D_MODEL_BY_ID,
  type Bio3dHotspot,
  type Bio3dLabModelId,
} from '../../data/lab3dData';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';
import {
  ThreeViewportCore,
  disposeObject3D,
  type ThreeViewportContext,
} from './ThreeViewportCore';

interface ExplodablePart {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  meshes: {
    mesh: THREE.Mesh;
    origColor: THREE.Color;
    origEmissive: THREE.Color;
    origEmissiveIntensity: number;
    origOpacity: number;
    origTransparent: boolean;
  }[];
  searchableName: string;
}

function makeMatteMaterial(colorHex: number, roughness = 0.56): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness: 0.06,
  });
}

/**
 * Clean museum-grade procedural Three.js fallbacks with the EXACT SAME named sub-meshes
 * as Blender GLB assets so hotspots & exploded disassembly work seamlessly in any environment.
 */
function buildProceduralBioFallback(modelId: Bio3dLabModelId): THREE.Group {
  const root = new THREE.Group();
  root.name = `Procedural_${modelId}`;

  if (modelId === 'dna_helix') {
    const turns = 1.65;
    const steps = 48;
    const radius = 0.72;
    const height = 2.8;
    const phaseOffset = 2.25; // Authentic B-DNA asymmetric Major vs Minor groove (~130 deg vs ~230 deg)

    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      const y = (t - 0.5) * height;
      ptsA.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
      ptsB.push(
        new THREE.Vector3(
          Math.cos(angle + phaseOffset) * radius,
          y,
          Math.sin(angle + phaseOffset) * radius
        )
      );
    }

    const backboneA = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 72, 0.085, 12, false),
      makeMatteMaterial(0x1b7f5c)
    );
    backboneA.name = 'Backbone_A';
    root.add(backboneA);

    const backboneB = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 72, 0.085, 12, false),
      makeMatteMaterial(0x2f5b4f)
    );
    backboneB.name = 'Backbone_B';
    root.add(backboneB);

    const atGroup = new THREE.Group();
    atGroup.name = 'BasePairs_AT';
    const gcGroup = new THREE.Group();
    gcGroup.name = 'BasePairs_GC';

    const pairCount = 14;
    for (let i = 1; i < pairCount; i += 1) {
      const t = i / pairCount;
      const angle = t * turns * Math.PI * 2;
      const y = (t - 0.5) * height;
      const pA = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const pB = new THREE.Vector3(
        Math.cos(angle + phaseOffset) * radius,
        y,
        Math.sin(angle + phaseOffset) * radius
      );
      const dist = pA.distanceTo(pB);
      const mid = pA.clone().add(pB).multiplyScalar(0.5);
      const dir = pB.clone().sub(pA).normalize();
      const isGC = i % 2 === 0;
      const rung = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, dist * 0.9, 10),
        makeMatteMaterial(isGC ? 0xd9822b : 0x6bae94)
      );
      rung.position.copy(mid);
      rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      rung.name = isGC ? `BasePairs_GC_${i}` : `BasePairs_AT_${i}`;
      (isGC ? gcGroup : atGroup).add(rung);
    }
    root.add(atGroup, gcGroup);

    const majorMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.036, 12, 28, Math.PI * 1.1),
      makeMatteMaterial(0xd9822b, 0.42)
    );
    majorMarker.name = 'MajorGroove_Marker';
    majorMarker.position.set(0.38, 0.35, 0.45);
    majorMarker.rotation.set(0.4, 0.6, 0.2);
    root.add(majorMarker);

    const minorMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.032, 12, 24, Math.PI * 0.9),
      makeMatteMaterial(0x88bfa9, 0.45)
    );
    minorMarker.name = 'MinorGroove_Marker';
    minorMarker.position.set(-0.42, -0.45, 0.32);
    minorMarker.rotation.set(-0.3, -0.5, 0.25);
    root.add(minorMarker);

    return root;
  }

  if (modelId === 'atp_synthase') {
    const membrane = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.16, 16, 36),
      makeMatteMaterial(0xdce5df, 0.72)
    );
    membrane.rotation.x = Math.PI / 2;
    membrane.position.y = -0.85;
    membrane.name = 'Membrane_Ring';
    root.add(membrane);

    const f0Group = new THREE.Group();
    f0Group.name = 'F0_cRing_Rotor';
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.72, 12),
        makeMatteMaterial(0x2f5b4f)
      );
      cyl.position.set(Math.cos(a) * 0.48, -0.82, Math.sin(a) * 0.48);
      cyl.name = `F0_cRing_Subunit_${i}`;
      f0Group.add(cyl);
    }
    root.add(f0Group);

    const gamma = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 1.55, 16),
      makeMatteMaterial(0xd9822b, 0.42)
    );
    gamma.position.set(0, 0.02, 0);
    gamma.rotation.z = 0.08;
    gamma.name = 'Gamma_CentralStalk';
    root.add(gamma);

    const alphaGroup = new THREE.Group();
    alphaGroup.name = 'F1_AlphaSubunits';
    const betaGroup = new THREE.Group();
    betaGroup.name = 'F1_BetaSubunits';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const isBeta = i % 2 === 1;
      const lobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 18, 18),
        makeMatteMaterial(isBeta ? 0x1b7f5c : 0x6bae94)
      );
      lobe.scale.set(0.85, 1.32, 0.85);
      lobe.position.set(Math.cos(a) * 0.56, 0.78, Math.sin(a) * 0.56);
      lobe.name = isBeta ? `F1_BetaSubunit_${i}` : `F1_AlphaSubunit_${i}`;
      (isBeta ? betaGroup : alphaGroup).add(lobe);
    }
    root.add(alphaGroup, betaGroup);

    const statorCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.82, -0.95, 0),
      new THREE.Vector3(1.06, -0.1, 0),
      new THREE.Vector3(0.92, 0.88, 0),
      new THREE.Vector3(0.25, 1.32, 0),
    ]);
    const stator = new THREE.Mesh(
      new THREE.TubeGeometry(statorCurve, 32, 0.085, 12, false),
      makeMatteMaterial(0xc94a4a, 0.5)
    );
    stator.name = 'Stator_Arm';
    root.add(stator);
    return root;
  }

  if (modelId === 'mitochondria_etc') {
    const outer = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.92, 1.55, 14, 28),
      new THREE.MeshStandardMaterial({
        color: 0x2f5b4f,
        roughness: 0.65,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      })
    );
    outer.rotation.z = Math.PI / 2;
    outer.name = 'Outer_Membrane';
    root.add(outer);

    const cristaeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.25, -0.18, 0),
      new THREE.Vector3(-0.85, 0.42, 0.15),
      new THREE.Vector3(-0.35, -0.32, -0.1),
      new THREE.Vector3(0.15, 0.42, 0.15),
      new THREE.Vector3(0.65, -0.32, -0.1),
      new THREE.Vector3(1.15, 0.22, 0),
    ]);
    const cristae = new THREE.Mesh(
      new THREE.TubeGeometry(cristaeCurve, 56, 0.12, 12, false),
      makeMatteMaterial(0x6bae94, 0.6)
    );
    cristae.name = 'Inner_Cristae';
    root.add(cristae);

    const matrix = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.54, 1.25, 10, 20),
      new THREE.MeshStandardMaterial({
        color: 0xdce5df,
        roughness: 0.75,
        transparent: true,
        opacity: 0.28,
      })
    );
    matrix.rotation.z = Math.PI / 2;
    matrix.position.y = -0.14;
    matrix.name = 'Matrix_Core';
    root.add(matrix);

    const complexes: { name: string; x: number; y: number; color: number; h: number }[] = [
      { name: 'Complex_I', x: -0.95, y: 0.34, color: 0x1b7f5c, h: 0.48 },
      { name: 'Complex_II', x: -0.42, y: 0.06, color: 0x6bae94, h: 0.3 },
      { name: 'Complex_III', x: 0.12, y: 0.34, color: 0x2f5b4f, h: 0.44 },
      { name: 'Complex_IV', x: 0.62, y: 0.22, color: 0xc94a4a, h: 0.42 },
      { name: 'ATP_Synthase_V', x: 1.08, y: 0.38, color: 0xd9822b, h: 0.56 },
    ];
    for (const c of complexes) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.17, c.h, 16),
        makeMatteMaterial(c.color, 0.44)
      );
      m.position.set(c.x, c.y, 0.24);
      m.name = c.name;
      root.add(m);
    }
    return root;
  }

  if (modelId === 'ribosome_80s') {
    // 1. Subunit_60S (upper crown + central protuberance + L1/P stalks)
    const sub60 = new THREE.Group();
    sub60.name = 'Subunit_60S';
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 18, 14),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    crown.scale.set(1.32, 0.78, 0.84);
    crown.position.set(0, 0.56, -0.34);
    crown.name = 'Subunit_60S_Body';
    const cp = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 12),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    cp.position.set(-0.04, 1.04, -0.36);
    cp.name = 'Subunit_60S_CP';
    const l1 = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.85, 0.50, -0.24),
          new THREE.Vector3(-1.20, 0.56, -0.02),
          new THREE.Vector3(-1.08, 0.24, 0.18),
        ]),
        16,
        0.11,
        10,
        false
      ),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    l1.name = 'Subunit_60S_L1';
    const pStalk = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.86, 0.52, -0.24),
          new THREE.Vector3(1.26, 0.84, -0.06),
          new THREE.Vector3(1.42, 0.82, 0.06),
        ]),
        16,
        0.1,
        10,
        false
      ),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    pStalk.name = 'Subunit_60S_PStalk';
    sub60.add(crown, cp, l1, pStalk);
    root.add(sub60);

    // 2. Subunit_40S (lower decoding body + head + beak)
    const sub40 = new THREE.Group();
    sub40.name = 'Subunit_40S';
    const body40 = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 18, 14),
      makeMatteMaterial(0x6bae94, 0.56)
    );
    body40.scale.set(1.4, 0.72, 0.86);
    body40.position.set(0.02, -0.62, -0.22);
    body40.name = 'Subunit_40S_Body';
    const head40 = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 12),
      makeMatteMaterial(0x6bae94, 0.56)
    );
    head40.position.set(0.45, -0.34, -0.08);
    head40.name = 'Subunit_40S_Head';
    sub40.add(body40, head40);
    root.add(sub40);

    // 3. mRNA_Strand (5' -> 3' threading through decoding cleft)
    const mrnaGroup = new THREE.Group();
    mrnaGroup.name = 'mRNA_Strand';
    const mrnaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, -0.24, 0.34),
      new THREE.Vector3(-0.6, -0.18, 0.46),
      new THREE.Vector3(0.0, -0.16, 0.48),
      new THREE.Vector3(0.6, -0.18, 0.46),
      new THREE.Vector3(1.45, -0.24, 0.34),
    ]);
    const mrnaTube = new THREE.Mesh(
      new THREE.TubeGeometry(mrnaCurve, 36, 0.048, 10, false),
      makeMatteMaterial(0xd9822b, 0.46)
    );
    mrnaTube.name = 'mRNA_Strand_Backbone';
    const cap5 = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10),
      makeMatteMaterial(0xd9822b, 0.46)
    );
    cap5.position.set(-1.45, -0.24, 0.34);
    cap5.name = 'mRNA_Strand_Cap5';
    mrnaGroup.add(mrnaTube, cap5);
    root.add(mrnaGroup);

    // 4-6. Site_A_tRNA, Site_P_tRNA, Site_E_tRNA (L-shaped tRNA stems)
    const makeTrna = (name: string, x: number, bendX: number, colorHex: number, withAa = false) => {
      const grp = new THREE.Group();
      grp.name = name;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, -0.06, 0.42),
        new THREE.Vector3(x - 0.04 * bendX, 0.3, 0.42),
        new THREE.Vector3(x + 0.04 * bendX, 0.56, 0.34),
        new THREE.Vector3(x + 0.24 * bendX, 0.62, 0.14),
      ]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 20, 0.064, 10, false),
        makeMatteMaterial(colorHex, 0.48)
      );
      tube.name = `${name}_Stem`;
      grp.add(tube);
      if (withAa) {
        const aa = new THREE.Mesh(
          new THREE.SphereGeometry(0.092, 10, 8),
          makeMatteMaterial(colorHex, 0.44)
        );
        aa.position.set(x + 0.22 * bendX, 0.72, 0.12);
        aa.name = `${name}_AminoAcid`;
        grp.add(aa);
      }
      return grp;
    };

    root.add(makeTrna('Site_A_tRNA', 0.58, -1.0, 0x1b7f5c, true));
    root.add(makeTrna('Site_P_tRNA', 0.0, 0.85, 0xb96f4e, false));
    root.add(makeTrna('Site_E_tRNA', -0.58, -0.9, 0xdce5df, false));

    // 7. Nascent_Peptide (polypeptide chain emerging out top exit tunnel)
    const pepGroup = new THREE.Group();
    pepGroup.name = 'Nascent_Peptide';
    const pepPts = [
      new THREE.Vector3(0.18, 0.66, 0.14),
      new THREE.Vector3(0.08, 0.96, 0.08),
      new THREE.Vector3(0.16, 1.24, 0.18),
      new THREE.Vector3(0.06, 1.44, 0.28),
      new THREE.Vector3(-0.22, 1.34, 0.20),
    ];
    const pepTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pepPts), 24, 0.044, 10, false),
      makeMatteMaterial(0xc94a4a, 0.44)
    );
    pepTube.name = 'Nascent_Peptide_Chain';
    pepGroup.add(pepTube);
    pepPts.forEach((pt, idx) => {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 10, 8),
        makeMatteMaterial(0xc94a4a, 0.44)
      );
      bead.position.copy(pt);
      bead.name = `Nascent_Peptide_Res_${idx}`;
      pepGroup.add(bead);
    });
    root.add(pepGroup);
    return root;
  }

  if (modelId === 'gpcr_complex') {
    // 1. Lipid_Bilayer (semi-transparent cutaway phospholipid annulus + headgroups)
    const bilayer = new THREE.Group();
    bilayer.name = 'Lipid_Bilayer';
    const slab = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.42, 0.64, 28, 1, false, Math.PI * 0.28, Math.PI * 1.44),
      new THREE.MeshStandardMaterial({
        color: 0xdceae2,
        roughness: 0.28,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
      })
    );
    slab.name = 'Lipid_Bilayer_Core';
    bilayer.add(slab);
    for (let i = 0; i < 14; i += 1) {
      const a = Math.PI * 0.3 + (i / 13) * Math.PI * 1.4;
      for (const y of [-0.34, 0.34]) {
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.065, 10, 8),
          makeMatteMaterial(0xdce5df, 0.58)
        );
        head.position.set(Math.sin(a) * 1.24, y, Math.cos(a) * 1.24);
        head.name = `Lipid_Bilayer_Head_${i}_${y > 0 ? 'top' : 'bot'}`;
        bilayer.add(head);
      }
    }
    root.add(bilayer);

    // 2. TM_Helices_7 (7 tilted transmembrane alpha-helices + Helix 8)
    const tmGroup = new THREE.Group();
    tmGroup.name = 'TM_Helices_7';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const isTm6 = i === 5;
      const rTop = 0.48;
      const rBot = isTm6 ? 0.68 : 0.48;
      const pBot = new THREE.Vector3(Math.cos(a) * rBot, -0.56, Math.sin(a) * rBot);
      const pTop = new THREE.Vector3(Math.cos(a) * rTop, 0.60, Math.sin(a) * rTop);
      const len = pBot.distanceTo(pTop);
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.095, len, 12),
        makeMatteMaterial(i % 2 === 0 ? 0x1b7f5c : 0x2f5b4f, 0.48)
      );
      cyl.position.copy(pBot).add(pTop).multiplyScalar(0.5);
      cyl.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        pTop.clone().sub(pBot).normalize()
      );
      cyl.name = `TM_Helices_7_TM${i + 1}`;
      tmGroup.add(cyl);
    }
    const h8 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.52, 10),
      makeMatteMaterial(0x1b7f5c, 0.48)
    );
    h8.rotation.z = Math.PI / 2;
    h8.position.set(-0.62, -0.46, 0.16);
    h8.name = 'TM_Helices_7_H8';
    tmGroup.add(h8);
    root.add(tmGroup);

    // 3. Ligand_Pocket (extracellular orthosteric agonist + cradle)
    const ligGroup = new THREE.Group();
    ligGroup.name = 'Ligand_Pocket';
    const cradle = new THREE.Mesh(
      new THREE.TorusGeometry(0.30, 0.036, 10, 24, Math.PI * 1.4),
      makeMatteMaterial(0xb96f4e, 0.48)
    );
    cradle.rotation.x = Math.PI / 2;
    cradle.position.set(0, 0.58, 0);
    cradle.name = 'Ligand_Pocket_Cradle';
    const agonist = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.18, 1),
      makeMatteMaterial(0xc94a4a, 0.42)
    );
    agonist.position.set(0, 0.78, 0.02);
    agonist.name = 'Ligand_Pocket_Agonist';
    ligGroup.add(cradle, agonist);
    root.add(ligGroup);

    // 4. G_Alpha_Subunit (Ras domain + helical lobe + alpha5 + GTP)
    const gaGroup = new THREE.Group();
    gaGroup.name = 'G_Alpha_Subunit';
    const ras = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 16, 14),
      makeMatteMaterial(0xd9822b, 0.46)
    );
    ras.position.set(-0.14, -0.96, 0.08);
    ras.name = 'G_Alpha_Subunit_Ras';
    const helical = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 14, 12),
      makeMatteMaterial(0xd9822b, 0.46)
    );
    helical.position.set(-0.66, -1.16, 0.18);
    helical.name = 'G_Alpha_Subunit_Helical';
    const alpha5 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.52, 12),
      makeMatteMaterial(0xd9822b, 0.46)
    );
    alpha5.position.set(-0.02, -0.48, 0.0);
    alpha5.name = 'G_Alpha_Subunit_Alpha5';
    const gtp = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 10, 8),
      makeMatteMaterial(0xc94a4a, 0.4)
    );
    gtp.position.set(-0.44, -1.0, 0.36);
    gtp.name = 'G_Alpha_Subunit_GTP';
    gaGroup.add(ras, helical, alpha5, gtp);
    root.add(gaGroup);

    // 5. G_BetaGamma_Dimer (7-bladed WD40 propeller + gamma anchor)
    const gbgGroup = new THREE.Group();
    gbgGroup.name = 'G_BetaGamma_Dimer';
    const propCenter = new THREE.Vector3(0.68, -1.02, 0.1);
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        makeMatteMaterial(0x6bae94, 0.5)
      );
      blade.scale.set(1.2, 0.7, 0.85);
      blade.position.set(
        propCenter.x + Math.cos(a) * 0.24,
        propCenter.y + Math.sin(a) * 0.18,
        propCenter.z + Math.sin(a) * 0.14
      );
      blade.name = `G_BetaGamma_Dimer_Blade_${k}`;
      gbgGroup.add(blade);
    }
    const gammaTether = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.45, -0.92, 0.24),
          new THREE.Vector3(0.86, -0.78, 0.22),
          new THREE.Vector3(0.96, -0.32, -0.06),
        ]),
        18,
        0.055,
        10,
        false
      ),
      makeMatteMaterial(0x2f5b4f, 0.52)
    );
    gammaTether.name = 'G_BetaGamma_Dimer_Gamma';
    gbgGroup.add(gammaTether);
    root.add(gbgGroup);
    return root;
  }

  if (modelId === 'nucleosome') {
    // 1. Histone_Octamer_Core ((H3-H4)2 tetramer + 2x(H2A-H2B) dimers)
    const octGroup = new THREE.Group();
    octGroup.name = 'Histone_Octamer_Core';
    const coreDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.62, 20),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    coreDrum.name = 'Histone_Octamer_Core_Drum';
    octGroup.add(coreDrum);
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 4) * Math.PI * 2 + (k >= 4 ? Math.PI / 4 : 0);
      const y = k < 4 ? 0.16 : -0.16;
      const lobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        makeMatteMaterial(k % 2 === 0 ? 0x2f5b4f : 0x6bae94, 0.56)
      );
      lobe.position.set(Math.cos(a) * 0.34, y, Math.sin(a) * 0.34);
      lobe.name = `Histone_Octamer_Core_Subunit_${k}`;
      octGroup.add(lobe);
    }
    root.add(octGroup);

    // 2. DNA_Wrap_165 (1.65 left-handed superhelical turns of twin-strand DNA)
    const dnaGroup = new THREE.Group();
    dnaGroup.name = 'DNA_Wrap_165';
    const strandAPts: THREE.Vector3[] = [];
    const strandBPts: THREE.Vector3[] = [];
    const steps = 84;
    const superR = 0.84;
    const omega = 1.65 * Math.PI * 2;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      // Left-handed around +Y in Three.js: angle INCREASES clockwise when viewed from +Y -> +omega
      const phi = Math.PI * 0.5 + (u - 0.5) * omega;
      const y = (u - 0.5) * 0.64;
      const base = new THREE.Vector3(Math.cos(phi) * superR, y, Math.sin(phi) * superR);
      const radDir = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      const th = u * 16.5 * Math.PI * 2;
      const offA = radDir.clone().multiplyScalar(Math.cos(th) * 0.068);
      offA.y += Math.sin(th) * 0.068;
      const offB = radDir.clone().multiplyScalar(Math.cos(th + 2.45) * 0.068);
      offB.y += Math.sin(th + 2.45) * 0.068;
      strandAPts.push(base.clone().add(offA));
      strandBPts.push(base.clone().add(offB));
    }
    const dnaA = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandAPts), 96, 0.032, 8, false),
      makeMatteMaterial(0x1b7f5c, 0.46)
    );
    dnaA.name = 'DNA_Wrap_165_StrandA';
    const dnaB = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandBPts), 96, 0.032, 8, false),
      makeMatteMaterial(0x4a9a78, 0.48)
    );
    dnaB.name = 'DNA_Wrap_165_StrandB';
    dnaGroup.add(dnaA, dnaB);
    root.add(dnaGroup);

    // 3. Linker_Histone_H1 (winged-helix clamp at front dyad +Z)
    const h1Group = new THREE.Group();
    h1Group.name = 'Linker_Histone_H1';
    const h1Core = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.24, 8, 14),
      makeMatteMaterial(0xd9822b, 0.45)
    );
    h1Core.position.set(0, 0, 0.98);
    h1Core.rotation.z = 0.22;
    h1Core.name = 'Linker_Histone_H1_Globular';
    const h1Wing = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.06, 0.42, 6, 10),
      makeMatteMaterial(0xd9822b, 0.45)
    );
    h1Wing.position.set(0.18, 0.16, 1.06);
    h1Wing.rotation.z = -0.65;
    h1Wing.name = 'Linker_Histone_H1_CTD';
    h1Group.add(h1Core, h1Wing);
    root.add(h1Group);

    // 4. Epigenetic_Tails (projecting N-terminal tails + PTM spheres)
    const tailGroup = new THREE.Group();
    tailGroup.name = 'Epigenetic_Tails';
    const tailAngles = [0.65, 2.5, -0.5, -2.6, 1.1, 2.05];
    tailAngles.forEach((ang, idx) => {
      const yEnd = idx < 4 ? 0.52 : -0.54;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.55, yEnd * 0.12, Math.sin(ang) * 0.55),
        new THREE.Vector3(Math.cos(ang + 0.15) * 0.96, yEnd * 0.65, Math.sin(ang + 0.15) * 0.96),
        new THREE.Vector3(Math.cos(ang + 0.28) * 1.24, yEnd, Math.sin(ang + 0.28) * 1.24),
      ]);
      const tailMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 14, 0.03, 8, false),
        makeMatteMaterial(0xb96f4e, 0.5)
      );
      tailMesh.name = `Epigenetic_Tails_Chain_${idx}`;
      const ptm = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 8),
        makeMatteMaterial(idx % 2 === 0 ? 0xc94a4a : 0xd9822b, 0.4)
      );
      ptm.position.copy(curve.getPoint(1));
      ptm.name = `Epigenetic_Tails_PTM_${idx}`;
      tailGroup.add(tailMesh, ptm);
    });
    root.add(tailGroup);
    return root;
  }

  if (modelId === 'crispr_cas9') {
    // 1. Cas9_REC_Lobe (upper bilobed recognition domain + bridge helix)
    const recGroup = new THREE.Group();
    recGroup.name = 'Cas9_REC_Lobe';
    const rec1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 16, 12),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    rec1.scale.set(1.22, 0.78, 0.8);
    rec1.position.set(0.18, 0.56, -0.34);
    rec1.name = 'Cas9_REC_Lobe_REC1';
    const rec2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 14, 12),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    rec2.position.set(-0.44, 0.66, -0.24);
    rec2.name = 'Cas9_REC_Lobe_REC2';
    const rec3 = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 14, 10),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    rec3.position.set(-0.94, 0.34, -0.14);
    rec3.name = 'Cas9_REC_Lobe_REC3';
    const bridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 1.08, 12),
      makeMatteMaterial(0x466e62, 0.52)
    );
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(-0.08, 0.2, -0.2);
    bridge.name = 'Cas9_REC_Lobe_Bridge';
    recGroup.add(rec1, rec2, rec3, bridge);
    root.add(recGroup);

    // 2. Cas9_NUC_Lobe (lower nuclease scaffold + PI domain)
    const nucGroup = new THREE.Group();
    nucGroup.name = 'Cas9_NUC_Lobe';
    const nucBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 12),
      makeMatteMaterial(0x6bae94, 0.56)
    );
    nucBase.scale.set(1.38, 0.72, 0.82);
    nucBase.position.set(-0.18, -0.56, -0.3);
    nucBase.name = 'Cas9_NUC_Lobe_Base';
    const piDom = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 14, 12),
      makeMatteMaterial(0x4a9a78, 0.52)
    );
    piDom.position.set(0.8, -0.2, -0.22);
    piDom.name = 'Cas9_NUC_Lobe_PI';
    nucGroup.add(nucBase, piDom);
    root.add(nucGroup);

    // 3. Target_DNA_Strand (upstream duplex -> R-loop bubble -> downstream duplex)
    const dnaGroup = new THREE.Group();
    dnaGroup.name = 'Target_DNA_Strand';
    const targetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.55, 0.04, 0.24),
      new THREE.Vector3(-0.82, 0.08, 0.26),
      new THREE.Vector3(-0.2, 0.14, 0.3),
      new THREE.Vector3(0.46, 0.04, 0.22),
      new THREE.Vector3(1.5, -0.06, 0.22),
    ]);
    const targetTube = new THREE.Mesh(
      new THREE.TubeGeometry(targetCurve, 44, 0.036, 8, false),
      makeMatteMaterial(0x1b7f5c, 0.46)
    );
    targetTube.name = 'Target_DNA_Strand_Target';
    const nonTargetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.55, -0.04, 0.24),
      new THREE.Vector3(-0.82, -0.1, 0.28),
      new THREE.Vector3(-0.18, -0.38, 0.46),
      new THREE.Vector3(0.46, -0.1, 0.24),
      new THREE.Vector3(1.5, 0.02, 0.22),
    ]);
    const nonTargetTube = new THREE.Mesh(
      new THREE.TubeGeometry(nonTargetCurve, 44, 0.034, 8, false),
      makeMatteMaterial(0x4a9a78, 0.48)
    );
    nonTargetTube.name = 'Target_DNA_Strand_NonTarget';
    dnaGroup.add(targetTube, nonTargetTube);
    root.add(dnaGroup);

    // 4. Guide_RNA_sgRNA (20-nt spacer + stem-loop scaffold)
    const rnaGroup = new THREE.Group();
    rnaGroup.name = 'Guide_RNA_sgRNA';
    const rnaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 0.26, 0.34),
      new THREE.Vector3(-0.12, 0.28, 0.36),
      new THREE.Vector3(0.42, 0.22, 0.28),
      new THREE.Vector3(0.62, 1.02, 0.02),
      new THREE.Vector3(0.76, 0.48, 0.06),
      new THREE.Vector3(1.14, 0.66, -0.12),
      new THREE.Vector3(1.12, -0.4, -0.22),
    ]);
    const rnaTube = new THREE.Mesh(
      new THREE.TubeGeometry(rnaCurve, 48, 0.036, 8, false),
      makeMatteMaterial(0xd9822b, 0.45)
    );
    rnaTube.name = 'Guide_RNA_sgRNA_Scaffold';
    rnaGroup.add(rnaTube);
    root.add(rnaGroup);

    // 5. PAM_Sequence_NGG (5'-NGG-3' crimson triplet collar on downstream duplex)
    const pamGroup = new THREE.Group();
    pamGroup.name = 'PAM_Sequence_NGG';
    for (let k = 0; k < 3; k += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.028, 10, 20),
        makeMatteMaterial(0xc94a4a, 0.4)
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0.66 + k * 0.12, -0.02, 0.22);
      ring.name = `PAM_Sequence_NGG_Base_${k}`;
      pamGroup.add(ring);
    }
    root.add(pamGroup);

    // 6. Cleavage_HNH_RuvC (dual catalytic pockets poised 3 bp upstream of PAM + Mg2+)
    const clvGroup = new THREE.Group();
    clvGroup.name = 'Cleavage_HNH_RuvC';
    const hnh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10),
      makeMatteMaterial(0xb96f4e, 0.48)
    );
    hnh.position.set(0.16, 0.24, 0.24);
    hnh.name = 'Cleavage_HNH_RuvC_HNH';
    const ruvc = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10),
      makeMatteMaterial(0xb96f4e, 0.48)
    );
    ruvc.position.set(0.14, -0.44, 0.28);
    ruvc.name = 'Cleavage_HNH_RuvC_RuvC';
    const mgHnh = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      makeMatteMaterial(0xc94a4a, 0.38)
    );
    mgHnh.position.set(0.16, 0.12, 0.34);
    mgHnh.name = 'Cleavage_HNH_RuvC_Mg';
    clvGroup.add(hnh, ruvc, mgHnh);
    root.add(clvGroup);
    return root;
  }

  if (modelId === 'chloroplast_ps') {
    // 1. Thylakoid_Membrane (translucent bilayer slab separating Stroma +Y and Lumen -Y)
    const memGroup = new THREE.Group();
    memGroup.name = 'Thylakoid_Membrane';
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 0.36, 0.84),
      new THREE.MeshStandardMaterial({
        color: 0xdceae2,
        roughness: 0.28,
        transparent: true,
        opacity: 0.4,
      })
    );
    slab.position.set(0, 0, -0.1);
    slab.name = 'Thylakoid_Membrane_Slab';
    memGroup.add(slab);
    root.add(memGroup);

    // 2. Photosystem_II (P680 dimer + LHCII + lumenal Mn4CaO5 OEC)
    const ps2Group = new THREE.Group();
    ps2Group.name = 'Photosystem_II';
    for (const dx of [-0.14, 0.14]) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.14, 0.62, 14),
        makeMatteMaterial(0x1b7f5c, 0.46)
      );
      barrel.position.set(-1.12 + dx, 0.04, 0);
      barrel.name = `Photosystem_II_Core_${dx > 0 ? 'R' : 'L'}`;
      ps2Group.add(barrel);
    }
    const oec = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10),
      makeMatteMaterial(0xd9822b, 0.42)
    );
    oec.scale.set(1.3, 0.78, 0.9);
    oec.position.set(-1.12, -0.44, 0.02);
    oec.name = 'Photosystem_II_OEC';
    ps2Group.add(oec);
    root.add(ps2Group);

    // 3. Cytochrome_b6f (proton-pumping dimer + Rieske lumenal head)
    const b6fGroup = new THREE.Group();
    b6fGroup.name = 'Cytochrome_b6f';
    const b6fCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.62, 14),
      makeMatteMaterial(0x2f5b4f, 0.52)
    );
    b6fCore.position.set(-0.34, 0.02, 0);
    b6fCore.name = 'Cytochrome_b6f_Core';
    const rieske = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      makeMatteMaterial(0xb96f4e, 0.46)
    );
    rieske.position.set(-0.34, -0.42, 0.04);
    rieske.name = 'Cytochrome_b6f_Rieske';
    b6fGroup.add(b6fCore, rieske);
    root.add(b6fGroup);

    // 4. Photosystem_I (P700 + stromal Ferredoxin/FNR cap)
    const ps1Group = new THREE.Group();
    ps1Group.name = 'Photosystem_I';
    const ps1Core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.62, 14),
      makeMatteMaterial(0x4a9a78, 0.48)
    );
    ps1Core.position.set(0.42, 0.04, 0);
    ps1Core.name = 'Photosystem_I_Core';
    const fnr = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 10),
      makeMatteMaterial(0xd9822b, 0.44)
    );
    fnr.position.set(0.56, 0.68, 0.1);
    fnr.name = 'Photosystem_I_FNR';
    ps1Group.add(ps1Core, fnr);
    root.add(ps1Group);

    // 5. Chloroplast_ATP_Synthase (CF0 in membrane + stromal CF1 hexamer upward + stator)
    const atpGroup = new THREE.Group();
    atpGroup.name = 'Chloroplast_ATP_Synthase';
    const cf0 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.52, 14),
      makeMatteMaterial(0x2f5b4f, 0.54)
    );
    cf0.position.set(1.18, -0.02, 0);
    cf0.name = 'Chloroplast_ATP_Synthase_CF0';
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.075, 0.56, 10),
      makeMatteMaterial(0xd9822b, 0.44)
    );
    stalk.position.set(1.18, 0.46, 0);
    stalk.name = 'Chloroplast_ATP_Synthase_Gamma';
    atpGroup.add(cf0, stalk);
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      const lobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 12, 10),
        makeMatteMaterial(k % 2 === 0 ? 0x1b7f5c : 0x6bae94, 0.48)
      );
      lobe.scale.set(0.88, 1.3, 0.88);
      lobe.position.set(1.18 + Math.cos(a) * 0.22, 0.84, Math.sin(a) * 0.22);
      lobe.name = `Chloroplast_ATP_Synthase_CF1_${k}`;
      atpGroup.add(lobe);
    }
    const stator = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.46, -0.22, 0),
          new THREE.Vector3(1.58, 0.36, 0),
          new THREE.Vector3(1.48, 0.96, 0),
          new THREE.Vector3(1.24, 1.08, 0),
        ]),
        20,
        0.04,
        8,
        false
      ),
      makeMatteMaterial(0xc94a4a, 0.48)
    );
    stator.name = 'Chloroplast_ATP_Synthase_Stator';
    atpGroup.add(stator);
    root.add(atpGroup);
    return root;
  }

  if (modelId === 'rna_pol2') {
    // 1. Pol2_Core_Clamp (crab-claw Rpb1/Rpb2 core + upper mobile Clamp + funnel)
    const polGroup = new THREE.Group();
    polGroup.name = 'Pol2_Core_Clamp';
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.64, 16, 12),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    core.scale.set(1.3, 0.78, 0.78);
    core.position.set(0, -0.46, -0.42);
    core.name = 'Pol2_Core_Clamp_Core';
    const clamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 16, 12),
      makeMatteMaterial(0x6bae94, 0.54)
    );
    clamp.scale.set(1.22, 0.74, 0.76);
    clamp.position.set(0.46, 0.64, -0.26);
    clamp.name = 'Pol2_Core_Clamp_Clamp';
    const wall = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 14, 12),
      makeMatteMaterial(0x2f5b4f, 0.56)
    );
    wall.position.set(-0.34, 0.2, -0.54);
    wall.name = 'Pol2_Core_Clamp_Wall';
    polGroup.add(core, clamp, wall);
    root.add(polGroup);

    // 2. DNA_Template_Bubble (downstream dsDNA -> open bubble -> upstream dsDNA)
    const bubbleGroup = new THREE.Group();
    bubbleGroup.name = 'DNA_Template_Bubble';
    const tplTube = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.5, 0.04, 0.18),
          new THREE.Vector3(0.54, -0.02, 0.18),
          new THREE.Vector3(0.0, -0.24, 0.24),
          new THREE.Vector3(-0.56, 0.1, 0.18),
          new THREE.Vector3(-1.4, -0.24, 0.18),
        ]),
        44,
        0.036,
        8,
        false
      ),
      makeMatteMaterial(0x1b7f5c, 0.46)
    );
    tplTube.name = 'DNA_Template_Bubble_Template';
    const ntplTube = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.5, -0.04, 0.18),
          new THREE.Vector3(0.54, 0.04, 0.2),
          new THREE.Vector3(0.0, 0.38, 0.32),
          new THREE.Vector3(-0.56, 0.14, 0.2),
          new THREE.Vector3(-1.4, -0.16, 0.18),
        ]),
        44,
        0.034,
        8,
        false
      ),
      makeMatteMaterial(0x4a9a78, 0.48)
    );
    ntplTube.name = 'DNA_Template_Bubble_NonTemplate';
    bubbleGroup.add(tplTube, ntplTube);
    root.add(bubbleGroup);

    // 3. Nascent_mRNA_Strand (RNA:DNA hybrid peeling out upper-left with 5' cap)
    const mrnaGroup = new THREE.Group();
    mrnaGroup.name = 'Nascent_mRNA_Strand';
    const mrnaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, -0.1, 0.34),
      new THREE.Vector3(-0.24, -0.04, 0.34),
      new THREE.Vector3(-0.68, 0.42, 0.26),
      new THREE.Vector3(-1.32, 0.96, 0.16),
    ]);
    const mrnaTube = new THREE.Mesh(
      new THREE.TubeGeometry(mrnaCurve, 32, 0.038, 8, false),
      makeMatteMaterial(0xd9822b, 0.44)
    );
    mrnaTube.name = 'Nascent_mRNA_Strand_Chain';
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10),
      makeMatteMaterial(0xb96f4e, 0.46)
    );
    cap.position.set(-1.32, 0.96, 0.16);
    cap.name = 'Nascent_mRNA_Strand_Cap5';
    mrnaGroup.add(mrnaTube, cap);
    root.add(mrnaGroup);

    // 4. CTD_Phospho_Tail (Rpb1 flexible heptad tail + Ser5-P / Ser2-P spheres)
    const ctdGroup = new THREE.Group();
    ctdGroup.name = 'CTD_Phospho_Tail';
    const ctdCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, 0.44, -0.22),
      new THREE.Vector3(-1.12, 0.48, 0.02),
      new THREE.Vector3(-1.46, 0.36, 0.04),
      new THREE.Vector3(-1.6, -0.12, 0.14),
    ]);
    const ctdTube = new THREE.Mesh(
      new THREE.TubeGeometry(ctdCurve, 28, 0.034, 8, false),
      makeMatteMaterial(0xb96f4e, 0.5)
    );
    ctdTube.name = 'CTD_Phospho_Tail_Backbone';
    ctdGroup.add(ctdTube);
    [0.3, 0.55, 0.78, 0.95].forEach((u, idx) => {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.072, 10, 8),
        makeMatteMaterial(0xc94a4a, 0.4)
      );
      p.position.copy(ctdCurve.getPoint(u));
      p.name = `CTD_Phospho_Tail_P_${idx}`;
      ctdGroup.add(p);
    });
    root.add(ctdGroup);

    // 5. Active_Site_Mg (twin catalytic Mg2+ ions + incoming NTP)
    const mgGroup = new THREE.Group();
    mgGroup.name = 'Active_Site_Mg';
    const mgA = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 12, 10),
      makeMatteMaterial(0xc94a4a, 0.36)
    );
    mgA.position.set(0.09, -0.1, 0.32);
    mgA.name = 'Active_Site_Mg_A';
    const mgB = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 12, 10),
      makeMatteMaterial(0xc94a4a, 0.36)
    );
    mgB.position.set(0.21, -0.15, 0.32);
    mgB.name = 'Active_Site_Mg_B';
    const ntp = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 10, 8),
      makeMatteMaterial(0xd9822b, 0.42)
    );
    ntp.position.set(0.28, -0.34, 0.36);
    ntp.name = 'Active_Site_Mg_NTP';
    mgGroup.add(mgA, mgB, ntp);
    root.add(mgGroup);
    return root;
  }

  // protein_fold fallback
  const makeHelix = (xOff: number, name: string, colorHex: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 42; i += 1) {
      const t = i / 42;
      const a = t * 3.2 * Math.PI * 2;
      pts.push(new THREE.Vector3(xOff + Math.cos(a) * 0.34, (t - 0.5) * 1.9, Math.sin(a) * 0.34));
    }
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.085, 12, false),
      makeMatteMaterial(colorHex)
    );
    mesh.name = name;
    return mesh;
  };

  root.add(makeHelix(-0.78, 'Alpha_Helix_A', 0x1b7f5c));
  root.add(makeHelix(0.78, 'Alpha_Helix_B', 0x2f5b4f));

  const sheetGroup = new THREE.Group();
  sheetGroup.name = 'Beta_Sheet_Strands';
  for (let i = -1; i <= 1; i += 1) {
    const strand = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.45, 0.06),
      makeMatteMaterial(0x6bae94, 0.48)
    );
    strand.position.set(i * 0.32, -0.05, 0.65);
    strand.name = `Beta_Sheet_Strand_${i + 2}`;
    sheetGroup.add(strand);
  }
  root.add(sheetGroup);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.46, 2),
    makeMatteMaterial(0xd9822b, 0.62)
  );
  core.name = 'Hydrophobic_Core';
  root.add(core);

  const bridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 1.25, 12),
    makeMatteMaterial(0xc94a4a, 0.38)
  );
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.58, -0.18);
  bridge.name = 'Disulfide_Bridge';
  root.add(bridge);

  return root;
}

/**
 * Normalizes a loaded GLB or procedural model to fit cleanly inside a ~2.8-unit sphere
 * centered at the origin, and extracts explodable sub-parts with radial disassembly vectors.
 */
function prepareExplodableModel(rawRoot: THREE.Object3D): {
  wrapper: THREE.Group;
  parts: ExplodablePart[];
} {
  const wrapper = new THREE.Group();
  wrapper.name = '__qh_bio_model_wrapper__';
  wrapper.add(rawRoot);

  // Measure & center rawRoot inside wrapper
  rawRoot.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(rawRoot);
  const center = bbox.getCenter(new THREE.Vector3());
  const size = bbox.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scaleFactor = 2.85 / maxDim;

  rawRoot.position.sub(center);
  wrapper.scale.setScalar(scaleFactor);
  wrapper.updateMatrixWorld(true);

  // Determine top-level explodable children (unwrap single container group if GLB exports a root scene node)
  let candidates: THREE.Object3D[] = rawRoot.children;
  if (candidates.length === 1 && candidates[0].children.length > 1) {
    candidates = candidates[0].children;
  }

  const modelBox = new THREE.Box3().setFromObject(rawRoot);
  const modelCentroid = modelBox.getCenter(new THREE.Vector3());
  const parts: ExplodablePart[] = [];

  candidates.forEach((child, idx) => {
    const childBox = new THREE.Box3().setFromObject(child);
    if (childBox.isEmpty()) return;
    const childCenter = childBox.getCenter(new THREE.Vector3());

    // Radial vector away from model centroid (with deterministic golden-angle fallback if centered)
    const radial = childCenter.clone().sub(modelCentroid);
    if (radial.lengthSq() < 0.015) {
      const phi = idx * 2.39996;
      radial.set(Math.cos(phi), ((idx % 3) - 1) * 0.55, Math.sin(phi));
    }
    radial.normalize();

    const collectedMeshes: ExplodablePart['meshes'] = [];
    const nameTokens: string[] = [];
    if (child.name) nameTokens.push(child.name);

    child.traverse((node) => {
      if (node.name) nameTokens.push(node.name);
      if (node instanceof THREE.Mesh) {
        // Clone materials so highlighting one part never mutates shared GLB materials
        if (Array.isArray(node.material)) {
          node.material = node.material.map((m) => m.clone());
        } else if (node.material) {
          node.material = node.material.clone();
        }
        const mat = Array.isArray(node.material) ? node.material[0] : node.material;
        const stdMat = mat as THREE.MeshStandardMaterial | undefined;
        collectedMeshes.push({
          mesh: node,
          origColor: stdMat?.color ? stdMat.color.clone() : new THREE.Color(0x6bae94),
          origEmissive: stdMat?.emissive
            ? stdMat.emissive.clone()
            : new THREE.Color(0x000000),
          origEmissiveIntensity:
            typeof stdMat?.emissiveIntensity === 'number'
              ? stdMat.emissiveIntensity
              : 0,
          origOpacity: typeof mat?.opacity === 'number' ? mat.opacity : 1,
          origTransparent: Boolean(mat?.transparent),
        });
      }
    });

    if (collectedMeshes.length > 0) {
      const parentWorldScale = new THREE.Vector3(1, 1, 1);
      if (child.parent) {
        child.parent.getWorldScale(parentWorldScale);
      }
      const localExplodeDir = new THREE.Vector3(
        radial.x / Math.max(Math.abs(parentWorldScale.x), 0.001),
        radial.y / Math.max(Math.abs(parentWorldScale.y), 0.001),
        radial.z / Math.max(Math.abs(parentWorldScale.z), 0.001)
      );
      parts.push({
        object: child,
        basePos: child.position.clone(),
        explodeDir: localExplodeDir,
        meshes: collectedMeshes,
        searchableName: nameTokens.join(' ').toLowerCase(),
      });
    }
  });

  return { wrapper, parts };
}

export const Bio3dAnatomyLab: React.FC = () => {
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

  const [modelId, setModelId] = useState<Bio3dLabModelId>('dna_helix');
  const [explodePct, setExplodePct] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string>(
    BIO_3D_MODEL_BY_ID.dna_helix.hotspots[0].id
  );
  const [modelSource, setModelSource] = useState<'loading' | 'glb' | 'procedural'>(
    'loading'
  );
  const [savedHotspotIds, setSavedHotspotIds] = useState<Record<string, boolean>>({});

  const activeModel = BIO_3D_MODEL_BY_ID[modelId];
  const activeHotspot: Bio3dHotspot = useMemo(
    () =>
      activeModel.hotspots.find((h) => h.id === selectedHotspotId) ??
      activeModel.hotspots[0],
    [activeModel, selectedHotspotId]
  );

  const viewportCtxRef = useRef<ThreeViewportContext | null>(null);
  const partsRef = useRef<ExplodablePart[]>([]);
  const loadTokenRef = useRef(0);
  const explodePctRef = useRef(explodePct);
  const activeHotspotRef = useRef(activeHotspot);

  explodePctRef.current = explodePct;
  activeHotspotRef.current = activeHotspot;

  const isDarkTheme = store.theme === 'dark';

  const applyExplodeAndHighlight = useCallback(() => {
    const ctx = viewportCtxRef.current;
    const parts = partsRef.current;
    if (!ctx || parts.length === 0) return;

    const factor = (explodePctRef.current / 100) * 1.15;
    const keyword = activeHotspotRef.current.meshKeyword.toLowerCase();
    const matchedIndices = new Set<number>();

    parts.forEach((part, idx) => {
      part.object.position
        .copy(part.basePos)
        .addScaledVector(part.explodeDir, factor);

      if (keyword && part.searchableName.includes(keyword)) {
        matchedIndices.add(idx);
      }
    });

    const hasMatch = matchedIndices.size > 0;
    const highlightHex = isDarkTheme ? 0x2ea87b : 0x1b7f5c;

    parts.forEach((part, idx) => {
      const isHighlighted = matchedIndices.has(idx);
      for (const entry of part.meshes) {
        const mats = Array.isArray(entry.mesh.material)
          ? entry.mesh.material
          : [entry.mesh.material];
        for (const rawMat of mats) {
          const mat = rawMat as THREE.MeshStandardMaterial;
          if (!mat) continue;
          if (isHighlighted) {
            if (mat.color) mat.color.setHex(highlightHex);
            if (mat.emissive) {
              mat.emissive.setHex(highlightHex);
              mat.emissiveIntensity = isDarkTheme ? 0.65 : 0.42;
            }
            mat.opacity = 1;
            mat.transparent = false;
          } else {
            if (mat.color) mat.color.copy(entry.origColor);
            if (mat.emissive) {
              mat.emissive.copy(entry.origEmissive);
              mat.emissiveIntensity = entry.origEmissiveIntensity;
            }
            if (hasMatch) {
              mat.transparent = true;
              mat.opacity = Math.min(entry.origOpacity, 0.72);
            } else {
              mat.transparent = entry.origTransparent;
              mat.opacity = entry.origOpacity;
            }
          }
          mat.needsUpdate = true;
        }
      }
    });

    ctx.renderer.render(ctx.scene, ctx.camera);
  }, [isDarkTheme]);

  const mountPreparedObject = useCallback(
    (rawObject: THREE.Object3D, sourceKind: 'glb' | 'procedural') => {
      const ctx = viewportCtxRef.current;
      if (!ctx) {
        disposeObject3D(rawObject);
        return;
      }
      disposeObject3D(ctx.contentRoot);
      ctx.contentRoot.clear();

      const { wrapper, parts } = prepareExplodableModel(rawObject);
      ctx.contentRoot.add(wrapper);
      partsRef.current = parts;
      setModelSource(sourceKind);
      applyExplodeAndHighlight();
    },
    [applyExplodeAndHighlight]
  );

  // Load GLB model (falling back cleanly to procedural Three.js geometry if unavailable)
  const loadBioModel = useCallback(
    (targetId: Bio3dLabModelId) => {
      const ctx = viewportCtxRef.current;
      if (!ctx) return;

      const token = ++loadTokenRef.current;
      const meta = BIO_3D_MODEL_BY_ID[targetId];
      setModelSource('loading');

      const loader = new GLTFLoader();
      loader.load(
        meta.modelUrl,
        (gltf) => {
          if (token !== loadTokenRef.current || !viewportCtxRef.current) {
            disposeObject3D(gltf.scene);
            return;
          }
          mountPreparedObject(gltf.scene, 'glb');
        },
        undefined,
        () => {
          if (token !== loadTokenRef.current || !viewportCtxRef.current) return;
          const fallbackGroup = buildProceduralBioFallback(targetId);
          mountPreparedObject(fallbackGroup, 'procedural');
        }
      );
    },
    [mountPreparedObject]
  );

  const handleViewportReady = useCallback(
    (ctx: ThreeViewportContext) => {
      viewportCtxRef.current = ctx;
      loadBioModel(modelId);
      return () => {
        loadTokenRef.current += 1;
        partsRef.current = [];
        viewportCtxRef.current = null;
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Trigger model load when active model changes (while 3D viewport is mounted)
  useEffect(() => {
    if (is3dEnabled && viewportCtxRef.current) {
      loadBioModel(modelId);
    }
  }, [modelId, is3dEnabled, loadBioModel]);

  // Apply explode & hotspot highlight reactively
  useEffect(() => {
    applyExplodeAndHighlight();
  }, [explodePct, activeHotspot, store.theme, applyExplodeAndHighlight]);

  const handleSelectModel = (nextId: Bio3dLabModelId) => {
    setModelId(nextId);
    setExplodePct(0);
    setSelectedHotspotId(BIO_3D_MODEL_BY_ID[nextId].hotspots[0].id);
    setResetSignal((n) => n + 1);
  };

  // Clicking a 3D mesh selects its corresponding anatomical hotspot
  const handleMeshClick = useCallback(
    (hit: THREE.Intersection<THREE.Object3D>) => {
      const chainNames: string[] = [];
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (cur.name) chainNames.push(cur.name.toLowerCase());
        cur = cur.parent;
      }
      const joined = chainNames.join(' ');
      const matched = activeModel.hotspots.find((h) =>
        joined.includes(h.meshKeyword.toLowerCase())
      );
      if (matched) {
        setSelectedHotspotId(matched.id);
      }
    },
    [activeModel]
  );

  const handleSaveFlashcard = (hotspot: Bio3dHotspot) => {
    store.saveAiSnippetToFlashcard({
      courseId: activeModel.courseId,
      nodeId: activeModel.nodeId,
      front: hotspot.flashcardFront,
      back: hotspot.flashcardBack,
      latex: hotspot.flashcardLatex,
      deck: 'bio_term',
    });
    setSavedHotspotIds((prev) => ({ ...prev, [hotspot.id]: true }));
  };

  return (
    <div className="space-y-4">
      {/* 10 Bio 3D Specimen Switcher Bar (flex-wrap responsive: 2x5 on 1280x720, 5x2 on 390x844, 0 overflow) */}
      <div
        className="flex flex-wrap items-stretch gap-2"
        role="tablist"
        aria-label="南大生物 3D 标本切换条"
      >
        {BIO_3D_MODELS.map((model) => {
          const isActive = model.id === modelId;
          return (
            <button
              key={model.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectModel(model.id)}
              className={`qh-focus-ring flex-1 basis-[calc(50%-0.3rem)] sm:basis-[calc(33.333%-0.4rem)] lg:basis-[calc(25%-0.45rem)] xl:basis-[calc(20%-0.45rem)] min-w-0 max-w-full text-left rounded-[12px] border p-2.5 transition-all ${
                isActive
                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] shadow-sm'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-elevated)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1 min-w-0">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--qh-accent-ink)] truncate min-w-0">
                  {model.id === 'dna_helix' ||
                  model.id === 'nucleosome' ||
                  model.id === 'crispr_cas9' ||
                  model.id === 'rna_pol2' ? (
                    <Dna size={13} weight="duotone" className="shrink-0" />
                  ) : model.id === 'protein_fold' || model.id === 'ribosome_80s' ? (
                    <Atom size={13} weight="duotone" className="shrink-0" />
                  ) : (
                    <Flask size={13} weight="duotone" className="shrink-0" />
                  )}
                  <span className="truncate">{model.examWeight}</span>
                </span>
                {isActive && (
                  <span className="w-2 h-2 rounded-full bg-[var(--qh-accent)] shrink-0" />
                )}
              </div>
              <h3 className="text-[13px] font-semibold text-[var(--qh-ink)] truncate">
                <MathText text={model.shortTitle} />
              </h3>
              <p className="text-[11px] text-[var(--qh-ink-secondary)] mt-0.5 line-clamp-1">
                <MathText text={model.subtitle} />
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Anatomy Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: 3D Specimen Viewport + Explode Slider */}
        <div className="min-w-0 lg:col-span-7 space-y-3">
          {is3dEnabled ? (
            <div className="qh-card p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-[var(--qh-ink)] truncate">
                    <MathText text={activeModel.title} />
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] shrink-0">
                    {modelSource === 'loading'
                      ? '加载模型中...'
                      : modelSource === 'glb'
                        ? 'Blender GLB 实验室模型'
                        : '程序化分子结构'}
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
                    onClick={() => setResetSignal((n) => n + 1)}
                    className="qh-focus-ring inline-flex items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                  >
                    <ArrowCounterClockwise size={13} weight="bold" />
                    重置视角
                  </button>
                </div>
              </div>

              <ThreeViewportCore
                className="h-[300px] sm:h-[380px] lg:h-[420px]"
                cameraPosition={activeModel.defaultCamera}
                cameraTarget={activeModel.defaultTarget}
                autoRotate={autoRotate}
                autoRotateSpeed={0.8}
                resetSignal={resetSignal}
                gridY={-1.55}
                onReady={handleViewportReady}
                onMeshClick={handleMeshClick}
                ariaLabel={`南大生物 3D 分子解剖台：${activeModel.shortTitle}`}
              >
                <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--qh-ink-secondary)] backdrop-blur-sm">
                  点击 3D 结构部件或右侧热点按钮定位考点
                </div>
              </ThreeViewportCore>

              {/* Exploded-View Disassembly Slider */}
              <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--qh-ink)] flex items-center gap-1.5">
                    <ArrowsOutCardinal
                      size={15}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    爆炸图拆解（按亚基径向分离）
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--qh-accent-ink)]">
                    {explodePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={explodePct}
                  onChange={(e) => setExplodePct(Number(e.target.value))}
                  aria-label="爆炸图拆解比例"
                  className="qh-slider w-full"
                />
              </div>
            </div>
          ) : (
            /* 2D Power-Saving Summary Card */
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
                      <MathText text={activeModel.title} />
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleEnable3d}
                  className="qh-focus-ring inline-flex items-center gap-1.5 rounded-lg bg-[var(--qh-accent)] hover:bg-[var(--qh-accent-hover)] text-white px-3.5 py-2 text-xs font-semibold transition-colors"
                >
                  <Sparkle size={14} weight="bold" />
                  启用 3D 分子解剖台
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[var(--qh-ink-secondary)]">
                <MathText text={activeModel.summary} />
              </p>
              <p className="text-xs text-[var(--qh-ink-muted)]">
                右侧全部结构热点高频笔记与「一键存入 FSRS 生物闪卡」在 2D 省电模式下依然完整可用。
              </p>
            </div>
          )}
        </div>

        {/* Right: Clickable Anatomical Hotspots & NJU High-Yield Exam Note */}
        <div className="lg:col-span-5 space-y-3">
          <div className="qh-card p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-[var(--qh-ink)] flex items-center gap-1.5">
                <Crosshair size={16} weight="duotone" className="text-[var(--qh-accent)]" />
                结构解剖热点（点击高亮部件）
              </h4>
              <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                {activeModel.hotspots.length} 个核心考点
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {activeModel.hotspots.map((hotspot, index) => {
                const isSelected = hotspot.id === activeHotspot.id;
                return (
                  <button
                    key={hotspot.id}
                    type="button"
                    onClick={() => setSelectedHotspotId(hotspot.id)}
                    className={`qh-focus-ring text-left rounded-xl border px-3 py-2.5 transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono-num text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[var(--qh-accent)] text-white'
                            : 'bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)]'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="text-xs font-semibold truncate">
                        <MathText text={hotspot.label} />
                      </span>
                    </div>
                    {isSelected && (
                      <span className="text-[10px] font-semibold shrink-0">
                        翡翠高亮中
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Hotspot NJU Exam Note + 1-Click FSRS Flashcard */}
            <div className="rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    南大生物学高频考点精析
                  </span>
                  <h5 className="text-sm font-semibold text-[var(--qh-ink)] mt-0.5">
                    <MathText text={activeHotspot.label} />
                  </h5>
                </div>
                <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)] shrink-0">
                  {activeHotspot.meshKeyword}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[var(--qh-ink)]">
                <MathText text={activeHotspot.examNote} />
              </p>

              {activeHotspot.flashcardLatex && (
                <div className="pt-0.5 overflow-x-auto max-w-full">
                  <MathText text={`$$${activeHotspot.flashcardLatex}$$`} />
                </div>
              )}

              <div className="pt-2 border-t border-[var(--qh-border)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--qh-ink-muted)]">
                  关联知识树节点 · 自动排入 FSRS 间隔复习
                </span>
                <button
                  type="button"
                  onClick={() => handleSaveFlashcard(activeHotspot)}
                  disabled={Boolean(savedHotspotIds[activeHotspot.id])}
                  className={`qh-focus-ring inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 ${
                    savedHotspotIds[activeHotspot.id]
                      ? 'border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] cursor-default'
                      : 'bg-[var(--qh-accent)] hover:bg-[var(--qh-accent-hover)] text-white'
                  }`}
                >
                  {savedHotspotIds[activeHotspot.id] ? (
                    <>
                      <CheckCircle size={14} weight="fill" />
                      已存入 FSRS 生物闪卡
                    </>
                  ) : (
                    <>
                      <BookmarkSimple size={14} weight="bold" />
                      存入 FSRS 生物闪卡
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Bio3dAnatomyLab;
