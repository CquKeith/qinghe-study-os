#!/usr/bin/env python3
"""
Procedural Blender 5.3.0 generator for QingHe StudyOS v3.9.0 3D Biology assets.

Generates 3 museum-grade matte-laboratory PBR `.glb` models in `public/assets/3d/`
(each strictly <= 250 KB, Botanical Precision palette, zero cyber neon):
  1. crispr_cas9.glb    - SpCas9-sgRNA-Target DNA R-loop gene editing complex
  2. chloroplast_ps.glb - Chloroplast thylakoid membrane photosynthetic ETC (Z-scheme)
  3. rna_pol2.glb       - Eukaryotic RNA Polymerase II transcription elongation bubble

Usage:
  /opt/homebrew/bin/blender --background --python scripts/blender/generate_bio_models_v39.py
  /opt/homebrew/bin/blender --background --python scripts/blender/generate_bio_models_v39.py -- --preview-dir /tmp/previews_v39
"""

from __future__ import annotations

import argparse
import json
import math
import struct
import sys
from pathlib import Path
from typing import List, Sequence, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


# Botanical Precision museum-grade matte laboratory palette (sRGB hex, zero cyber neon)
PALETTE = {
    "emerald": "#1B7F5C",
    "sage": "#6BAE94",
    "amber": "#D9822B",
    "deep_pine": "#2F5B4F",
    "pearl": "#DCE5DF",
    "accent": "#C94A4A",
    "terracotta": "#B96F4E",
    "glass": "#DCEAE2",
    "stem_light": "#4A9A78",
    "slate_moss": "#466E62",
    "olive_leaf": "#5C8A58",
}


def srgb_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0) -> Tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for block in list(bpy.data.meshes):
        bpy.data.meshes.remove(block, do_unlink=True)
    for block in list(bpy.data.materials):
        bpy.data.materials.remove(block, do_unlink=True)
    for block in list(bpy.data.curves):
        bpy.data.curves.remove(block, do_unlink=True)


def make_matte_material(
    name: str,
    hex_color: str,
    roughness: float = 0.56,
    metallic: float = 0.04,
    alpha: float = 1.0,
    coat_weight: float = 0.08,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    if getattr(mat, "node_tree", None) is None:
        mat.use_nodes = True
    rgba_opaque = hex_to_linear_rgba(hex_color, 1.0)
    rgba_alpha = hex_to_linear_rgba(hex_color, alpha)

    mat.diffuse_color = rgba_alpha
    mat.roughness = roughness
    mat.metallic = metallic

    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba_opaque
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.34
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.46
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 0.99:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    return mat


def create_mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    material: bpy.types.Material | Sequence[bpy.types.Material],
    smooth: bool = True,
    center_origin: bool = True,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if smooth:
        for face in bm.faces:
            face.smooth = True

    origin_offset = Vector((0.0, 0.0, 0.0))
    if center_origin and len(bm.verts) > 0:
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        origin_offset = Vector(
            (
                0.5 * (min(xs) + max(xs)),
                0.5 * (min(ys) + max(ys)),
                0.5 * (min(zs) + max(zs)),
            )
        )
        for v in bm.verts:
            v.co -= origin_offset

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = origin_offset
    bpy.context.scene.collection.objects.link(obj)

    if isinstance(material, (list, tuple)):
        for m in material:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(material)

    return obj


def sample_cubic_bezier(p0: Vector, p1: Vector, p2: Vector, p3: Vector, steps: int = 12) -> List[Vector]:
    pts: List[Vector] = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        p = (mt ** 3) * p0 + 3.0 * (mt ** 2) * t * p1 + 3.0 * mt * (t ** 2) * p2 + (t ** 3) * p3
        pts.append(p)
    return pts


def add_uv_sphere(
    bm: bmesh.types.BMesh,
    center: Vector,
    radius: float,
    segments: int = 10,
    rings: int = 7,
    scale: Tuple[float, float, float] = (1.0, 1.0, 1.0),
    rot_euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    mat_idx: int = 0,
) -> None:
    mat = (
        Matrix.Translation(center)
        @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    )
    res = bmesh.ops.create_uvsphere(
        bm, u_segments=segments, v_segments=rings, radius=radius, matrix=mat
    )
    verts_set = set(res["verts"])
    for f in bm.faces:
        if all(v in verts_set for v in f.verts):
            f.material_index = mat_idx


def add_box(
    bm: bmesh.types.BMesh,
    center: Vector,
    size: Tuple[float, float, float],
    rot_euler: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    mat_idx: int = 0,
) -> None:
    mat = (
        Matrix.Translation(center)
        @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts_set = set(res["verts"])
    for f in bm.faces:
        if all(v in verts_set for v in f.verts):
            f.material_index = mat_idx


def add_cylinder_between(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: float | None = None,
    segments: int = 8,
    cap_ends: bool = True,
    mat_idx: int = 0,
) -> None:
    if r1 is None:
        r1 = r0
    vec = p1 - p0
    length = vec.length
    if length < 1e-6:
        return
    mid = (p0 + p1) * 0.5
    quat = Vector((0.0, 0.0, 1.0)).rotation_difference(vec.normalized())
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=mat,
    )
    verts_set = set(res["verts"])
    for f in bm.faces:
        if all(v in verts_set for v in f.verts):
            f.material_index = mat_idx


def add_capsule_between(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    radius: float,
    segments: int = 8,
    mat_idx: int = 0,
) -> None:
    add_cylinder_between(bm, p0, p1, radius, radius, segments=segments, cap_ends=False, mat_idx=mat_idx)
    add_uv_sphere(bm, p0, radius, segments=segments, rings=5, mat_idx=mat_idx)
    add_uv_sphere(bm, p1, radius, segments=segments, rings=5, mat_idx=mat_idx)


def compute_frames(points: Sequence[Vector]) -> List[Tuple[Vector, Vector, Vector]]:
    """Compute smooth parallel-transport (tangent, normal, binormal) frames along a 3D polyline."""
    n = len(points)
    tangents: List[Vector] = []
    for i in range(n):
        if i == 0:
            t = points[1] - points[0]
        elif i == n - 1:
            t = points[-1] - points[-2]
        else:
            t = points[i + 1] - points[i - 1]
        if t.length < 1e-8:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t.normalized())

    ref = Vector((0.0, 0.0, 1.0))
    if abs(tangents[0].dot(ref)) > 0.9:
        ref = Vector((1.0, 0.0, 0.0))
    normal = (ref - tangents[0] * tangents[0].dot(ref)).normalized()
    binormal = tangents[0].cross(normal).normalized()

    frames: List[Tuple[Vector, Vector, Vector]] = [(tangents[0], normal, binormal)]
    for i in range(1, n):
        t_prev = tangents[i - 1]
        t_curr = tangents[i]
        rot = t_prev.rotation_difference(t_curr)
        normal = (rot @ normal).normalized()
        normal = (normal - t_curr * t_curr.dot(normal)).normalized()
        binormal = t_curr.cross(normal).normalized()
        frames.append((t_curr, normal, binormal))
    return frames


def add_tube_along_points(
    bm: bmesh.types.BMesh,
    points: Sequence[Vector],
    radius: float | Sequence[float],
    segments: int = 8,
    closed_loop: bool = False,
    cap_ends: bool = True,
    mat_idx: int = 0,
) -> None:
    if len(points) < 2:
        return
    frames = compute_frames(points)
    rings: List[List[bmesh.types.BMVert]] = []

    for i, pt in enumerate(points):
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        _, n_vec, b_vec = frames[i]
        ring: List[bmesh.types.BMVert] = []
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            offset = (n_vec * math.cos(ang) + b_vec * math.sin(ang)) * r
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    n_rings = len(rings)
    pair_count = n_rings if closed_loop else n_rings - 1
    for i in range(pair_count):
        r_a = rings[i]
        r_b = rings[(i + 1) % n_rings]
        for s in range(segments):
            s_next = (s + 1) % segments
            f = bm.faces.new((r_a[s], r_a[s_next], r_b[s_next], r_b[s]))
            f.material_index = mat_idx

    if cap_ends and not closed_loop:
        f0 = bm.faces.new(list(reversed(rings[0])))
        f0.material_index = mat_idx
        f1 = bm.faces.new(rings[-1])
        f1.material_index = mat_idx


def add_double_helix_segment(
    bm: bmesh.types.BMesh,
    axis_pts: Sequence[Vector],
    helix_r: float = 0.11,
    turns: float = 1.4,
    phase0: float = 0.0,
    tube_r: float = 0.032,
    rung_step: int = 3,
    mat_a: int = 0,
    mat_b: int = 1,
    mat_rung: int = 2,
) -> Tuple[List[Vector], List[Vector]]:
    frames = compute_frames(axis_pts)
    n = len(axis_pts)
    strand_a: List[Vector] = []
    strand_b: List[Vector] = []
    offset_rad = math.radians(144.0)
    for i, pt in enumerate(axis_pts):
        u = i / max(1, n - 1)
        th = phase0 + u * turns * 2.0 * math.pi
        _, n_vec, b_vec = frames[i]
        strand_a.append(pt + (n_vec * math.cos(th) + b_vec * math.sin(th)) * helix_r)
        strand_b.append(pt + (n_vec * math.cos(th + offset_rad) + b_vec * math.sin(th + offset_rad)) * helix_r)

    add_tube_along_points(bm, strand_a, radius=tube_r, segments=6, cap_ends=True, mat_idx=mat_a)
    add_tube_along_points(bm, strand_b, radius=tube_r, segments=6, cap_ends=True, mat_idx=mat_b)
    for i in range(1, n - 1, rung_step):
        add_cylinder_between(bm, strand_a[i], strand_b[i], r0=0.018, r1=0.018, segments=5, mat_idx=mat_rung)
    return strand_a, strand_b


def export_glb(filepath: Path) -> None:
    filepath.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT",
    )


def render_preview(
    preview_path: Path, cam_loc: Tuple[float, float, float], target: Tuple[float, float, float]
) -> None:
    """Optional Workbench preview render for visual QA."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_xray = False
    scene.render.resolution_x = 720
    scene.render.resolution_y = 540
    scene.render.filepath = str(preview_path)
    scene.world = bpy.data.worlds.new("PreviewWorld")
    scene.world.color = hex_to_linear_rgba("#F3F7F4")[:3]

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector(cam_loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


# ---------------------------------------------------------------------------
# Model 1: CRISPR-Cas9 Gene Editing Complex (SpCas9 + sgRNA + Target DNA R-loop)
# Required nodes:
#   Cas9_REC_Lobe, Cas9_NUC_Lobe, Guide_RNA_sgRNA, Target_DNA_Strand,
#   PAM_Sequence_NGG, Cleavage_HNH_RuvC
# ---------------------------------------------------------------------------
def build_crispr_cas9(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_rec_main = make_matte_material("Cas9_REC_Main", PALETTE["deep_pine"], roughness=0.56)
    mat_rec_bridge = make_matte_material("Cas9_Bridge_Helix", PALETTE["slate_moss"], roughness=0.52)
    mat_nuc_main = make_matte_material("Cas9_NUC_Main", PALETTE["sage"], roughness=0.56)
    mat_nuc_pi = make_matte_material("Cas9_PI_Domain", PALETTE["stem_light"], roughness=0.52)
    mat_sgrna = make_matte_material("Cas9_sgRNA", PALETTE["amber"], roughness=0.45)
    mat_sgrna_rung = make_matte_material("Cas9_sgRNA_Rung", PALETTE["terracotta"], roughness=0.48)
    mat_dna_target = make_matte_material("Cas9_DNA_Target", PALETTE["emerald"], roughness=0.46)
    mat_dna_nontarget = make_matte_material("Cas9_DNA_NonTarget", PALETTE["stem_light"], roughness=0.48)
    mat_dna_bp = make_matte_material("Cas9_DNA_BP", PALETTE["pearl"], roughness=0.52)
    mat_pam = make_matte_material("Cas9_PAM_NGG", PALETTE["accent"], roughness=0.40, metallic=0.06)
    mat_cleavage = make_matte_material("Cas9_HNH_RuvC", PALETTE["terracotta"], roughness=0.48, metallic=0.05)
    mat_mg = make_matte_material("Cas9_Catalytic_Mg", PALETTE["accent"], roughness=0.38, metallic=0.12)

    # 1. Cas9_REC_Lobe: Upper bilobed recognition cradle (REC1/REC2/REC3 + Arginine-rich Bridge Helix)
    # Recessed back in +Y so the front (-Y) view opens cleanly onto the R-loop heteroduplex!
    bm_rec = bmesh.new()
    # REC1 central-right arch
    add_uv_sphere(bm_rec, Vector((0.18, 0.36, 0.56)), radius=0.50, segments=13, rings=9, scale=(1.22, 0.80, 0.78), mat_idx=0)
    # REC2 upper-front-left wing
    add_uv_sphere(bm_rec, Vector((-0.44, 0.24, 0.68)), radius=0.42, segments=12, rings=8, scale=(1.15, 0.78, 0.76), mat_idx=0)
    # REC3 distal-left sensing lobe (checks PAM-distal RNA:DNA match before HNH activation)
    add_uv_sphere(bm_rec, Vector((-0.94, 0.14, 0.34)), radius=0.36, segments=11, rings=8, scale=(1.04, 0.84, 0.86), mat_idx=0)
    # Dorsal roof connector crest
    add_uv_sphere(bm_rec, Vector((-0.18, 0.44, 0.74)), radius=0.36, segments=11, rings=8, scale=(1.42, 0.74, 0.68), mat_idx=0)
    # Signature arginine-rich alpha-helical Bridge Helix running behind the central channel
    add_capsule_between(bm_rec, Vector((-0.62, 0.18, 0.18)), Vector((0.46, 0.22, 0.24)), radius=0.105, segments=8, mat_idx=1)
    create_mesh_object("Cas9_REC_Lobe", bm_rec, [mat_rec_main, mat_rec_bridge])

    # 2. Cas9_NUC_Lobe: Lower nuclease scaffold + PI (PAM-Interacting) cleft on +X
    bm_nuc = bmesh.new()
    # Lower RuvC cradle base
    add_uv_sphere(bm_nuc, Vector((-0.18, 0.32, -0.56)), radius=0.48, segments=13, rings=9, scale=(1.38, 0.82, 0.72), mat_idx=0)
    # Left distal stabilizer floor
    add_uv_sphere(bm_nuc, Vector((-0.82, 0.22, -0.34)), radius=0.34, segments=11, rings=8, scale=(1.12, 0.84, 0.82), mat_idx=0)
    # Dorsal hinge connecting REC & NUC lobes on the +Y back wall
    add_uv_sphere(bm_nuc, Vector((-0.34, 0.56, 0.02)), radius=0.36, segments=11, rings=8, scale=(1.25, 0.68, 1.15), mat_idx=0)
    # Distinct PI (PAM-Interacting) domain gripping the +X PAM duplex!
    add_uv_sphere(bm_nuc, Vector((0.80, 0.24, -0.24)), radius=0.40, segments=12, rings=8, scale=(1.08, 0.82, 1.05), mat_idx=1)
    add_uv_sphere(bm_nuc, Vector((0.88, 0.08, 0.14)), radius=0.26, segments=10, rings=7, scale=(0.95, 0.76, 0.90), mat_idx=1)
    create_mesh_object("Cas9_NUC_Lobe", bm_nuc, [mat_nuc_main, mat_nuc_pi])

    # 3. Target_DNA_Strand: Upstream duplex (-X) -> open R-loop bubble inside Cas9 -> downstream PAM duplex (+X)
    bm_dna = bmesh.new()
    # Upstream PAM-distal dsDNA (x = -1.58 -> -0.82)
    up_axis = [Vector((-1.58 + 0.76 * (i / 14.0), -0.24, 0.04 + 0.03 * math.sin(i * 0.3))) for i in range(15)]
    up_a, up_b = add_double_helix_segment(
        bm_dna, up_axis, helix_r=0.11, turns=1.1, phase0=0.4, tube_r=0.032, rung_step=3, mat_a=0, mat_b=1, mat_rung=2
    )

    # Open R-loop Target Strand (paired with sgRNA through central channel, x = -0.82 -> +0.44)
    target_pts = sample_cubic_bezier(
        up_a[-1],
        Vector((-0.44, -0.32, 0.14)),
        Vector((0.06, -0.30, 0.12)),
        Vector((0.46, -0.20, 0.06)),
        steps=18,
    )
    add_tube_along_points(bm_dna, target_pts, radius=0.036, segments=7, cap_ends=True, mat_idx=0)

    # Displaced Non-Target Strand (bowing downward-forward past RuvC catalytic pocket, x = -0.82 -> +0.44)
    nontarget_pts = sample_cubic_bezier(
        up_b[-1],
        Vector((-0.46, -0.46, -0.34)),
        Vector((0.06, -0.48, -0.38)),
        Vector((0.46, -0.24, -0.10)),
        steps=18,
    )
    add_tube_along_points(bm_dna, nontarget_pts, radius=0.034, segments=7, cap_ends=True, mat_idx=1)

    # Downstream PAM-proximal dsDNA (x = +0.46 -> +1.52)
    dn_axis = [Vector((0.46 + 1.06 * (i / 18.0), -0.22, -0.02 - 0.06 * (i / 18.0))) for i in range(19)]
    dn_a, dn_b = add_double_helix_segment(
        bm_dna, dn_axis, helix_r=0.11, turns=1.45, phase0=0.2, tube_r=0.032, rung_step=3, mat_a=0, mat_b=1, mat_rung=2
    )
    # Connect R-loop ends seamlessly into downstream duplex
    add_capsule_between(bm_dna, target_pts[-1], dn_a[0], radius=0.032, segments=6, mat_idx=0)
    add_capsule_between(bm_dna, nontarget_pts[-1], dn_b[0], radius=0.030, segments=6, mat_idx=1)
    create_mesh_object("Target_DNA_Strand", bm_dna, [mat_dna_target, mat_dna_nontarget, mat_dna_bp])

    # 4. Guide_RNA_sgRNA: 20-nt spacer hybridized to Target Strand + iconic tetraloop & 3' scaffold hairpins
    bm_rna = bmesh.new()
    # Spacer segment paired directly above/front of target_pts inside the central channel
    spacer_pts: List[Vector] = []
    for i, tp in enumerate(target_pts[1:]):
        u = i / max(1, len(target_pts) - 2)
        ang = u * 1.9 * 2.0 * math.pi
        offset = Vector((0.0, -0.10 * math.cos(ang) - 0.05, 0.14 + 0.07 * math.sin(ang)))
        sp = tp + offset
        spacer_pts.append(sp)
        if i % 2 == 0:
            add_cylinder_between(bm_rna, tp, sp, r0=0.018, r1=0.018, segments=5, mat_idx=1)
    add_tube_along_points(bm_rna, spacer_pts, radius=0.036, segments=7, cap_ends=True, mat_idx=0)

    # Repeat:Anti-repeat tetraloop stem emerging upward-right from seed region
    tetra_up = sample_cubic_bezier(
        spacer_pts[-1],
        Vector((0.52, -0.16, 0.42)),
        Vector((0.64, -0.06, 0.84)),
        Vector((0.56, 0.02, 1.06)),
        steps=10,
    )
    tetra_dn = sample_cubic_bezier(
        Vector((0.56, 0.02, 1.06)),
        Vector((0.72, 0.04, 1.12)),
        Vector((0.76, -0.02, 0.80)),
        Vector((0.68, -0.06, 0.46)),
        steps=10,
    )
    add_tube_along_points(bm_rna, tetra_up, radius=0.036, segments=7, cap_ends=True, mat_idx=0)
    add_tube_along_points(bm_rna, tetra_dn, radius=0.036, segments=7, cap_ends=True, mat_idx=0)
    for k in range(2, 9, 2):
        add_cylinder_between(bm_rna, tetra_up[k], tetra_dn[10 - k], r0=0.018, segments=5, mat_idx=1)

    # 3' Nexus & Stem-Loop 2/3 scaffold curling along the right flank of Cas9
    sl2 = sample_cubic_bezier(
        tetra_dn[-1],
        Vector((0.92, -0.04, 0.62)),
        Vector((1.16, 0.08, 0.82)),
        Vector((1.12, 0.16, 0.46)),
        steps=10,
    )
    sl3 = sample_cubic_bezier(
        sl2[-1],
        Vector((1.24, 0.22, 0.24)),
        Vector((1.30, 0.26, -0.14)),
        Vector((1.12, 0.24, -0.46)),
        steps=10,
    )
    add_tube_along_points(bm_rna, sl2, radius=0.034, segments=7, cap_ends=True, mat_idx=0)
    add_tube_along_points(bm_rna, sl3, radius=0.032, segments=7, cap_ends=True, mat_idx=0)
    add_uv_sphere(bm_rna, tetra_up[-1] + Vector((0.06, 0.0, 0.04)), radius=0.068, segments=8, rings=6, mat_idx=0)
    create_mesh_object("Guide_RNA_sgRNA", bm_rna, [mat_sgrna, mat_sgrna_rung])

    # 5. PAM_Sequence_NGG: Highlighted 5'-NGG-3' triplet on downstream duplex (+X = 0.62..0.94)
    bm_pam = bmesh.new()
    for idx in (3, 5, 7):
        p_a = dn_a[idx]
        p_b = dn_b[idx]
        mid = (p_a + p_b) * 0.5
        add_cylinder_between(bm_pam, p_a, p_b, r0=0.042, r1=0.042, segments=7, mat_idx=0)
        add_uv_sphere(bm_pam, p_a, radius=0.064, segments=8, rings=6, mat_idx=0)
        add_uv_sphere(bm_pam, p_b, radius=0.064, segments=8, rings=6, mat_idx=0)
        # Compact recognition collar ring around the G-G dinucleotide core
        if idx in (5, 7):
            ring_pts = [
                mid + Vector((0.0, 0.18 * math.cos(2 * math.pi * k / 12), 0.18 * math.sin(2 * math.pi * k / 12)))
                for k in range(12)
            ]
            add_tube_along_points(bm_pam, ring_pts, radius=0.022, segments=6, closed_loop=True, cap_ends=False, mat_idx=0)
    create_mesh_object("PAM_Sequence_NGG", bm_pam, mat_pam)

    # 6. Cleavage_HNH_RuvC: Dual nuclease pockets poised 3 bp upstream of PAM (x ≈ +0.18) with Mg2+ ions
    bm_clv = bmesh.new()
    # HNH nuclease domain clamped onto the Target Strand (3 bp upstream of PAM)
    hnh_c = Vector((0.16, -0.22, 0.24))
    add_uv_sphere(bm_clv, hnh_c, radius=0.22, segments=11, rings=8, scale=(1.15, 0.85, 0.90), mat_idx=0)
    # Catalytic pincer prongs framing target strand cut site + active Mg2+
    add_capsule_between(bm_clv, hnh_c + Vector((-0.10, -0.10, -0.06)), Vector((0.10, -0.34, 0.10)), radius=0.045, segments=7, mat_idx=0)
    add_capsule_between(bm_clv, hnh_c + Vector((0.10, -0.10, -0.06)), Vector((0.24, -0.34, 0.10)), radius=0.045, segments=7, mat_idx=0)
    add_uv_sphere(bm_clv, Vector((0.17, -0.32, 0.12)), radius=0.064, segments=8, rings=6, mat_idx=1)

    # RuvC catalytic pocket poised directly opposite on the Non-Target Strand (twin-metal Mg2+ mechanism!)
    ruvc_c = Vector((0.14, -0.26, -0.44))
    add_uv_sphere(bm_clv, ruvc_c, radius=0.22, segments=11, rings=8, scale=(1.22, 0.88, 0.85), mat_idx=0)
    add_capsule_between(bm_clv, ruvc_c + Vector((-0.09, -0.10, 0.08)), Vector((0.08, -0.46, -0.34)), radius=0.044, segments=7, mat_idx=0)
    add_capsule_between(bm_clv, ruvc_c + Vector((0.09, -0.10, 0.08)), Vector((0.22, -0.46, -0.34)), radius=0.044, segments=7, mat_idx=0)
    add_uv_sphere(bm_clv, Vector((0.11, -0.45, -0.34)), radius=0.056, segments=8, rings=6, mat_idx=1)
    add_uv_sphere(bm_clv, Vector((0.21, -0.45, -0.34)), radius=0.056, segments=8, rings=6, mat_idx=1)
    create_mesh_object("Cleavage_HNH_RuvC", bm_clv, [mat_cleavage, mat_mg])

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_crispr_cas9.png", (0.4, -4.6, 0.6), (0.0, 0.0, 0.05))


# ---------------------------------------------------------------------------
# Model 2: Chloroplast Thylakoid Photosynthetic Electron Transport Chain (Z-Scheme)
# Required nodes:
#   Thylakoid_Membrane, Photosystem_II, Cytochrome_b6f, Photosystem_I,
#   Chloroplast_ATP_Synthase
# ---------------------------------------------------------------------------
def build_chloroplast_ps(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_mem_core = make_matte_material(
        "Chl_Thylakoid_Core", PALETTE["glass"], roughness=0.26, metallic=0.02, alpha=0.42, coat_weight=0.12
    )
    mat_mem_head = make_matte_material("Chl_Lipid_Head", PALETTE["pearl"], roughness=0.58, metallic=0.02)
    mat_ps2_core = make_matte_material("Chl_PSII_Core", PALETTE["emerald"], roughness=0.46)
    mat_ps2_lhc = make_matte_material("Chl_LHCII", PALETTE["olive_leaf"], roughness=0.52)
    mat_oec = make_matte_material("Chl_OEC_Mn4Ca", PALETTE["amber"], roughness=0.42, metallic=0.08)
    mat_b6f = make_matte_material("Chl_Cyt_b6f", PALETTE["deep_pine"], roughness=0.52)
    mat_rieske = make_matte_material("Chl_Rieske_Heme", PALETTE["terracotta"], roughness=0.46)
    mat_pq_pc = make_matte_material("Chl_Heme_Accent", PALETTE["accent"], roughness=0.42)
    mat_ps1_core = make_matte_material("Chl_PSI_Core", PALETTE["stem_light"], roughness=0.48)
    mat_ps1_lhci = make_matte_material("Chl_LHCI", PALETTE["sage"], roughness=0.54)
    mat_fd_fnr = make_matte_material("Chl_Fd_FNR", PALETTE["amber"], roughness=0.44)
    mat_cf0 = make_matte_material("Chl_CF0_Rotor", PALETTE["deep_pine"], roughness=0.54)
    mat_cf1_a = make_matte_material("Chl_CF1_Alpha", PALETTE["sage"], roughness=0.50)
    mat_cf1_b = make_matte_material("Chl_CF1_Beta", PALETTE["emerald"], roughness=0.46)
    mat_stator = make_matte_material("Chl_Stator_Arm", PALETTE["accent"], roughness=0.48)

    # 1. Thylakoid_Membrane: Cutaway galactolipid bilayer slab (Stroma above +Z, acidic Lumen below -Z)
    bm_mem = bmesh.new()
    add_box(bm_mem, Vector((0.0, 0.14, 0.0)), (3.35, 0.84, 0.36), mat_idx=0)
    # Front and back rows of polar galactolipid headgroups along both leaflets (skip protein footprints)
    skip_x = ((-1.46, -0.78), (-0.56, -0.10), (0.12, 0.72), (0.94, 1.44))
    n_heads = 24
    for i in range(n_heads):
        x = -1.58 + 3.16 * (i / (n_heads - 1))
        in_protein = any(lo <= x <= hi for lo, hi in skip_x)
        for y_row in (-0.28, 0.14, 0.52):
            if in_protein and y_row < 0.32:
                continue
            add_uv_sphere(bm_mem, Vector((x, y_row, 0.21)), radius=0.048, segments=7, rings=5, mat_idx=1)
            add_uv_sphere(bm_mem, Vector((x, y_row, -0.21)), radius=0.048, segments=7, rings=5, mat_idx=1)
            if y_row < 0.0:
                add_cylinder_between(bm_mem, Vector((x, y_row, 0.17)), Vector((x, y_row, 0.03)), r0=0.012, segments=5, mat_idx=1)
                add_cylinder_between(bm_mem, Vector((x, y_row, -0.17)), Vector((x, y_row, -0.03)), r0=0.012, segments=5, mat_idx=1)
    create_mesh_object("Thylakoid_Membrane", bm_mem, [mat_mem_core, mat_mem_head])

    # 2. Photosystem_II: Dimeric P680 reaction center (x = -1.12) + flanking LHCII + lumenal Mn4CaO5 OEC!
    bm_ps2 = bmesh.new()
    cx = -1.12
    # D1/D2 dimeric reaction center barrels
    for dx in (-0.13, 0.13):
        add_cylinder_between(bm_ps2, Vector((cx + dx, 0.02, -0.28)), Vector((cx + dx, 0.02, 0.34)), r0=0.14, r1=0.13, segments=11, mat_idx=0)
        add_uv_sphere(bm_ps2, Vector((cx + dx, 0.02, 0.34)), radius=0.13, segments=10, rings=7, scale=(1.0, 1.0, 0.65), mat_idx=0)
    # Peripheral LHCII light-harvesting antenna trimer wings
    for dx in (-0.30, 0.30):
        add_cylinder_between(bm_ps2, Vector((cx + dx, 0.04, -0.24)), Vector((cx + dx, 0.04, 0.26)), r0=0.11, r1=0.11, segments=10, mat_idx=1)
    # Lumenal Oxygen-Evolving Complex (OEC, Mn4CaO5 water-splitting cap protruding downward into lumen!)
    add_uv_sphere(bm_ps2, Vector((cx, -0.02, -0.44)), radius=0.22, segments=11, rings=8, scale=(1.35, 0.92, 0.80), mat_idx=2)
    # Mn4CaO5 catalytic beads visibly clustered at lumenal cleft
    for mx, mz in ((-0.10, -0.56), (0.0, -0.60), (0.10, -0.56)):
        add_uv_sphere(bm_ps2, Vector((cx + mx, -0.14, mz)), radius=0.052, segments=7, rings=5, mat_idx=2)
    create_mesh_object("Photosystem_II", bm_ps2, [mat_ps2_core, mat_ps2_lhc, mat_oec])

    # 3. Cytochrome_b6f: Homodimeric proton-pumping complex (x = -0.34) + PQ shuttle + lumenal Rieske head
    bm_b6f = bmesh.new()
    cx = -0.34
    for dx in (-0.11, 0.11):
        add_cylinder_between(bm_b6f, Vector((cx + dx, 0.0, -0.30)), Vector((cx + dx, 0.0, 0.32)), r0=0.125, r1=0.12, segments=10, mat_idx=0)
    # Stromal crown & lumenal Rieske Fe-S / Cyt f head projecting into lumen toward Plastocyanin
    add_uv_sphere(bm_b6f, Vector((cx, 0.0, 0.34)), radius=0.17, segments=10, rings=7, scale=(1.28, 0.85, 0.72), mat_idx=0)
    add_uv_sphere(bm_b6f, Vector((cx, -0.04, -0.42)), radius=0.19, segments=11, rings=8, scale=(1.22, 0.90, 0.85), mat_idx=1)
    # Heme bL/bH electron-relay centers + intramembrane Plastoquinone (PQ) shuttle bead between PSII and b6f
    add_uv_sphere(bm_b6f, Vector((cx, -0.14, 0.06)), radius=0.062, segments=8, rings=6, mat_idx=2)
    add_uv_sphere(bm_b6f, Vector((cx, -0.14, -0.14)), radius=0.062, segments=8, rings=6, mat_idx=2)
    pq_arc = sample_cubic_bezier(
        Vector((-0.78, -0.14, 0.02)),
        Vector((-0.68, -0.22, 0.08)),
        Vector((-0.58, -0.22, -0.04)),
        Vector((-0.48, -0.14, 0.0)),
        steps=8,
    )
    add_tube_along_points(bm_b6f, pq_arc, radius=0.024, segments=6, mat_idx=2)
    add_uv_sphere(bm_b6f, Vector((-0.64, -0.20, 0.02)), radius=0.068, segments=8, rings=6, mat_idx=1)
    create_mesh_object("Cytochrome_b6f", bm_b6f, [mat_b6f, mat_rieske, mat_pq_pc])

    # 4. Photosystem_I: P700 reaction center (x = +0.42) + LHCI belt + stromal Ferredoxin/FNR ridge (NADPH!)
    bm_ps1 = bmesh.new()
    cx = 0.42
    # Main PsaA/PsaB reaction center cylinder
    add_cylinder_between(bm_ps1, Vector((cx, 0.0, -0.26)), Vector((cx, 0.0, 0.34)), r0=0.22, r1=0.21, segments=13, mat_idx=0)
    # Crescent LHCI chlorophyll antenna belt wrapping the back flank
    for k in range(4):
        ang = math.radians(30.0 + k * 40.0)
        px = cx + 0.27 * math.cos(ang)
        py = 0.02 + 0.25 * math.sin(ang)
        add_cylinder_between(bm_ps1, Vector((px, py, -0.22)), Vector((px, py, 0.28)), r0=0.085, r1=0.085, segments=8, mat_idx=1)
    # Signature stromal ridge (PsaC/D/E + Ferredoxin Fd + FNR enzyme projecting UP into Stroma!)
    add_uv_sphere(bm_ps1, Vector((cx, -0.02, 0.46)), radius=0.21, segments=11, rings=8, scale=(1.15, 0.92, 0.85), mat_idx=0)
    add_uv_sphere(bm_ps1, Vector((cx + 0.16, -0.12, 0.72)), radius=0.145, segments=10, rings=7, mat_idx=2)
    add_capsule_between(bm_ps1, Vector((cx + 0.04, -0.06, 0.56)), Vector((cx + 0.14, -0.11, 0.68)), radius=0.055, segments=7, mat_idx=2)
    # Lumenal Plastocyanin (PC) copper shuttle arriving from Cyt b6f to PSI lumenal face
    pc_arc = sample_cubic_bezier(
        Vector((-0.14, -0.12, -0.44)),
        Vector((0.04, -0.22, -0.52)),
        Vector((0.22, -0.20, -0.46)),
        Vector((cx - 0.04, -0.10, -0.32)),
        steps=8,
    )
    add_tube_along_points(bm_ps1, pc_arc, radius=0.024, segments=6, mat_idx=1)
    add_uv_sphere(bm_ps1, Vector((0.08, -0.21, -0.50)), radius=0.068, segments=8, rings=6, mat_idx=2)
    create_mesh_object("Photosystem_I", bm_ps1, [mat_ps1_core, mat_ps1_lhci, mat_fd_fnr])

    # 5. Chloroplast_ATP_Synthase: CF0 c-ring in membrane + CF1 catalytic head projecting UPWARD into Stroma!
    bm_atp = bmesh.new()
    cx = 1.18
    # CF0 transmembrane c-ring (10 vertical barrels arranged in a ring)
    for k in range(10):
        a = 2.0 * math.pi * k / 10.0
        add_cylinder_between(
            bm_atp,
            Vector((cx + 0.19 * math.cos(a), 0.19 * math.sin(a), -0.28)),
            Vector((cx + 0.19 * math.cos(a), 0.19 * math.sin(a), 0.24)),
            r0=0.052,
            r1=0.052,
            segments=7,
            mat_idx=0,
        )
    # Central gamma rotor stalk rising into stroma
    add_cylinder_between(bm_atp, Vector((cx, 0.0, 0.18)), Vector((cx, 0.0, 0.72)), r0=0.072, r1=0.056, segments=9, mat_idx=3)
    # CF1 alpha3beta3 catalytic hexamer crown in Stroma (alternating alpha/beta lobes)
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0
        m_idx = 2 if k % 2 == 0 else 1
        add_uv_sphere(
            bm_atp,
            Vector((cx + 0.22 * math.cos(a), 0.22 * math.sin(a), 0.84)),
            radius=0.145,
            segments=9,
            rings=7,
            scale=(0.88, 0.88, 1.32),
            mat_idx=m_idx,
        )
    # Peripheral stator arm (subunit a/b/b'/delta) anchoring CF0 to top of CF1 crown
    stator_pts = sample_cubic_bezier(
        Vector((cx + 0.28, 0.0, -0.22)),
        Vector((cx + 0.44, 0.0, 0.24)),
        Vector((cx + 0.40, 0.0, 0.90)),
        Vector((cx + 0.08, 0.0, 1.08)),
        steps=10,
    )
    add_tube_along_points(bm_atp, stator_pts, radius=0.040, segments=7, cap_ends=True, mat_idx=4)
    create_mesh_object("Chloroplast_ATP_Synthase", bm_atp, [mat_cf0, mat_cf1_a, mat_cf1_b, mat_fd_fnr, mat_stator])

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_chloroplast_ps.png", (0.2, -5.0, 0.85), (0.0, 0.0, 0.12))


# ---------------------------------------------------------------------------
# Model 3: Eukaryotic RNA Polymerase II Transcription Elongation Bubble
# Required nodes:
#   Pol2_Core_Clamp, DNA_Template_Bubble, Nascent_mRNA_Strand,
#   CTD_Phospho_Tail, Active_Site_Mg
# ---------------------------------------------------------------------------
def build_rna_pol2(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_pol_core = make_matte_material("Pol2_Core", PALETTE["deep_pine"], roughness=0.56)
    mat_pol_clamp = make_matte_material("Pol2_Clamp", PALETTE["sage"], roughness=0.54)
    mat_dna_tpl = make_matte_material("Pol2_DNA_Template", PALETTE["emerald"], roughness=0.46)
    mat_dna_ntpl = make_matte_material("Pol2_DNA_NonTemplate", PALETTE["stem_light"], roughness=0.48)
    mat_dna_bp = make_matte_material("Pol2_DNA_BP", PALETTE["pearl"], roughness=0.52)
    mat_mrna = make_matte_material("Pol2_Nascent_mRNA", PALETTE["amber"], roughness=0.44)
    mat_mrna_cap = make_matte_material("Pol2_mRNA_Cap5", PALETTE["terracotta"], roughness=0.46)
    mat_ctd = make_matte_material("Pol2_CTD_Tail", PALETTE["terracotta"], roughness=0.50)
    mat_phospho = make_matte_material("Pol2_Phospho_P", PALETTE["accent"], roughness=0.40, metallic=0.08)
    mat_mg = make_matte_material("Pol2_Active_Mg", PALETTE["accent"], roughness=0.36, metallic=0.14)
    mat_ntp = make_matte_material("Pol2_Incoming_NTP", PALETTE["amber"], roughness=0.42, metallic=0.06)

    # 1. Pol2_Core_Clamp: Iconic 12-subunit crab-claw Pol II shell recessed in +Y to expose the transcription bubble
    bm_pol = bmesh.new()
    # Massive Rpb1/Rpb2 core floor & wall (lower-back cradle)
    add_uv_sphere(bm_pol, Vector((0.0, 0.44, -0.46)), radius=0.66, segments=14, rings=10, scale=(1.32, 0.78, 0.78), mat_idx=0)
    # Rpb2 dorsal wall backing the bubble
    add_uv_sphere(bm_pol, Vector((-0.34, 0.56, 0.20)), radius=0.56, segments=13, rings=9, scale=(1.05, 0.68, 1.02), mat_idx=0)
    # Downstream DNA entry Jaw (+X lower front-right)
    add_uv_sphere(bm_pol, Vector((0.80, 0.22, -0.26)), radius=0.36, segments=11, rings=8, scale=(1.12, 0.78, 0.85), mat_idx=0)
    # NTP entry Funnel pore below active site (-Z)
    add_cylinder_between(bm_pol, Vector((0.08, 0.16, -0.62)), Vector((0.08, 0.08, -1.06)), r0=0.26, r1=0.16, segments=11, mat_idx=1)
    # Mobile Clamp domain arching over the downstream DNA cleft (+Z)
    add_uv_sphere(bm_pol, Vector((0.46, 0.26, 0.64)), radius=0.44, segments=16, rings=11, scale=(1.22, 0.76, 0.74), mat_idx=1)
    # Rpb4/7 stalk protrusion on upper-left near RNA exit & CTD base
    add_capsule_between(bm_pol, Vector((-0.62, 0.40, 0.44)), Vector((-0.94, 0.34, 0.92)), radius=0.16, segments=9, mat_idx=1)
    # Conserved Bridge Helix spanning across the cleft just behind the active site
    add_capsule_between(bm_pol, Vector((0.18, 0.16, -0.26)), Vector((0.26, 0.18, 0.32)), radius=0.072, segments=8, mat_idx=1)
    create_mesh_object("Pol2_Core_Clamp", bm_pol, [mat_pol_core, mat_pol_clamp])

    # 2. DNA_Template_Bubble: Downstream dsDNA (+X) -> ~12-bp open bubble -> upstream kinked dsDNA (-X)
    bm_dna = bmesh.new()
    # Downstream dsDNA entering from right (+X)
    dn_axis = [Vector((0.52 + 1.00 * (i / 16.0), -0.18, -0.02 + 0.04 * (i / 16.0))) for i in range(17)]
    dn_a, dn_b = add_double_helix_segment(
        bm_dna, dn_axis, helix_r=0.11, turns=1.35, phase0=0.3, tube_r=0.032, rung_step=3, mat_a=0, mat_b=1, mat_rung=2
    )

    # Upstream re-annealed dsDNA exiting at classic ~55-deg upward-left bend (-X)
    up_axis = [Vector((-0.56 - 0.86 * (i / 15.0), -0.18, 0.12 - 0.36 * (i / 15.0))) for i in range(16)]
    up_a, up_b = add_double_helix_segment(
        bm_dna, up_axis, helix_r=0.11, turns=1.2, phase0=0.1, tube_r=0.032, rung_step=3, mat_a=0, mat_b=1, mat_rung=2
    )

    # Melted Template Strand (3'->5') descending cleanly through the catalytic active site at (0.10, -0.24, -0.18)
    tpl_pts = sample_cubic_bezier(
        dn_a[0],
        Vector((0.24, -0.24, -0.24)),
        Vector((-0.24, -0.24, -0.20)),
        up_a[0],
        steps=18,
    )
    add_tube_along_points(bm_dna, tpl_pts, radius=0.038, segments=7, cap_ends=True, mat_idx=0)

    # Melted Non-Template Strand arching smoothly over the upper transcription bubble
    ntpl_pts = sample_cubic_bezier(
        dn_b[0],
        Vector((0.22, -0.32, 0.34)),
        Vector((-0.24, -0.32, 0.40)),
        up_b[0],
        steps=18,
    )
    add_tube_along_points(bm_dna, ntpl_pts, radius=0.034, segments=7, cap_ends=True, mat_idx=1)
    create_mesh_object("DNA_Template_Bubble", bm_dna, [mat_dna_tpl, mat_dna_ntpl, mat_dna_bp])

    # 3. Nascent_mRNA_Strand: 8-9 bp RNA:DNA hybrid at active site -> peels out RNA exit channel with 5' m7G cap!
    bm_rna = bmesh.new()
    # Hybrid portion pairing alongside template strand from active site (i=4) upstream to separation lid (i=13)
    hybrid_pts: List[Vector] = []
    for k in range(10):
        tp = tpl_pts[4 + k]
        u = k / 9.0
        ang = u * 1.1 * 2.0 * math.pi
        rp = tp + Vector((0.0, -0.11 - 0.04 * math.cos(ang), 0.14 + 0.04 * math.sin(ang)))
        hybrid_pts.append(rp)
        if k % 2 == 0:
            add_cylinder_between(bm_rna, tp, rp, r0=0.018, segments=5, mat_idx=1)

    # Emerging single-stranded nascent mRNA curling out the RNA exit channel toward upper-left (-X, +Z)
    exit_pts = sample_cubic_bezier(
        hybrid_pts[-1],
        Vector((-0.54, -0.28, 0.38)),
        Vector((-0.88, -0.22, 0.72)),
        Vector((-1.32, -0.16, 0.96)),
        steps=14,
    )
    full_rna = hybrid_pts + exit_pts[1:]
    add_tube_along_points(bm_rna, full_rna, radius=0.038, segments=7, cap_ends=True, mat_idx=0)
    # 5' m7G cap structure added co-transcriptionally near exit channel
    add_uv_sphere(bm_rna, full_rna[-1], radius=0.095, segments=9, rings=6, mat_idx=1)
    create_mesh_object("Nascent_mRNA_Strand", bm_rna, [mat_mrna, mat_mrna_cap])

    # 4. CTD_Phospho_Tail: Flexible Rpb1 C-terminal YSPTSPS heptad tail emerging near RNA exit with Ser5-P / Ser2-P marks
    bm_ctd = bmesh.new()
    ctd_a = sample_cubic_bezier(
        Vector((-0.62, 0.22, 0.44)),
        Vector((-0.92, 0.04, 0.30)),
        Vector((-1.22, -0.04, 0.56)),
        Vector((-1.42, -0.02, 0.42)),
        steps=14,
    )
    ctd_b = sample_cubic_bezier(
        ctd_a[-1],
        Vector((-1.58, 0.02, 0.28)),
        Vector((-1.46, -0.10, 0.02)),
        Vector((-1.62, -0.14, -0.14)),
        steps=10,
    )
    ctd_pts = ctd_a + ctd_b[1:]
    add_tube_along_points(bm_ctd, ctd_pts, radius=0.034, segments=7, cap_ends=True, mat_idx=0)
    # Phosphorylation clusters (Ser5-P recruiting capping enzyme, Ser2-P recruiting splicing/3' cleavage factors)
    for idx in (6, 11, 16, 21):
        pt = ctd_pts[idx]
        add_uv_sphere(bm_ctd, pt + Vector((0.0, -0.06, 0.06)), radius=0.066, segments=8, rings=6, mat_idx=1)
        for m in range(3):
            ma = m * (2.0 * math.pi / 3.0)
            sat = pt + Vector((0.068 * math.cos(ma), -0.07, 0.06 + 0.068 * math.sin(ma)))
            add_uv_sphere(bm_ctd, sat, radius=0.034, segments=6, rings=5, mat_idx=1)
    create_mesh_object("CTD_Phospho_Tail", bm_ctd, [mat_ctd, mat_phospho])

    # 5. Active_Site_Mg: Catalytic center (twin Mg2+ ions A & B + conserved DFDGD loop + incoming NTP!)
    bm_mg = bmesh.new()
    act_c = Vector((0.14, -0.26, -0.12))
    # Conserved Rpb1 DFDGD catalytic cradle ring
    cradle_pts = [
        act_c + Vector((0.14 * math.cos(math.radians(a)), 0.04, 0.12 * math.sin(math.radians(a))))
        for a in range(-150, 155, 30)
    ]
    add_tube_along_points(bm_mg, cradle_pts, radius=0.026, segments=6, cap_ends=True, mat_idx=2)
    # Twin catalytic Mg2+ ions (Metal A activates 3'-OH, Metal B stabilizes incoming NTP triphosphate)
    add_uv_sphere(bm_mg, act_c + Vector((-0.05, -0.06, 0.02)), radius=0.068, segments=9, rings=6, mat_idx=0)
    add_uv_sphere(bm_mg, act_c + Vector((0.07, -0.06, -0.03)), radius=0.068, segments=9, rings=6, mat_idx=0)
    # Incoming NTP substrate ascending from the funnel toward the 3' RNA end
    ntp_base = act_c + Vector((0.14, -0.12, -0.22))
    add_uv_sphere(bm_mg, ntp_base, radius=0.072, segments=8, rings=6, scale=(1.1, 0.9, 0.85), mat_idx=1)
    for k in range(3):
        add_uv_sphere(
            bm_mg,
            ntp_base + Vector((0.04 * k, -0.03 * k, -0.09 - 0.07 * k)),
            radius=0.042,
            segments=7,
            rings=5,
            mat_idx=1,
        )
    create_mesh_object("Active_Site_Mg", bm_mg, [mat_mg, mat_ntp, mat_dna_bp])

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_rna_pol2.png", (0.3, -4.6, 0.55), (-0.1, 0.0, 0.08))


def inspect_glb(filepath: Path) -> Tuple[int, List[str]]:
    raw = filepath.read_bytes()
    magic, version, length = struct.unpack_from("<III", raw, 0)
    if magic != 0x46546C67 or version != 2 or length != len(raw):
        raise RuntimeError(f"Invalid GLB header in {filepath}: magic=0x{magic:08x}, v={version}, len={length}/{len(raw)}")
    chunk0_len, chunk0_type = struct.unpack_from("<II", raw, 12)
    if chunk0_type != 0x4E4F534A:
        raise RuntimeError(f"Chunk 0 is not JSON in {filepath}: 0x{chunk0_type:08x}")
    gltf = json.loads(raw[20 : 20 + chunk0_len].decode("utf-8").rstrip("\x00 "))
    names = sorted(
        {
            *(n["name"] for n in gltf.get("nodes", []) if isinstance(n.get("name"), str)),
            *(m["name"] for m in gltf.get("meshes", []) if isinstance(m.get("name"), str)),
        }
    )
    return len(raw), names


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate v3.9.0 matte-laboratory GLB biology models via Blender 5.3.0.")
    repo_root = Path(__file__).resolve().parents[2]
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=repo_root / "public" / "assets" / "3d",
        help="Target directory for .glb outputs",
    )
    parser.add_argument(
        "--preview-dir",
        type=Path,
        default=None,
        help="Optional directory to render Workbench preview PNGs for visual inspection",
    )
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    out_dir: Path = args.output_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    preview_dir: Path | None = args.preview_dir
    if preview_dir is not None:
        preview_dir.mkdir(parents=True, exist_ok=True)

    builders = [
        (
            "crispr_cas9.glb",
            build_crispr_cas9,
            [
                "Cas9_REC_Lobe",
                "Cas9_NUC_Lobe",
                "Guide_RNA_sgRNA",
                "Target_DNA_Strand",
                "PAM_Sequence_NGG",
                "Cleavage_HNH_RuvC",
            ],
        ),
        (
            "chloroplast_ps.glb",
            build_chloroplast_ps,
            [
                "Thylakoid_Membrane",
                "Photosystem_II",
                "Cytochrome_b6f",
                "Photosystem_I",
                "Chloroplast_ATP_Synthase",
            ],
        ),
        (
            "rna_pol2.glb",
            build_rna_pol2,
            [
                "Pol2_Core_Clamp",
                "DNA_Template_Bubble",
                "Nascent_mRNA_Strand",
                "CTD_Phospho_Tail",
                "Active_Site_Mg",
            ],
        ),
    ]

    max_bytes = 250 * 1024
    for filename, fn, required_nodes in builders:
        target = out_dir / filename
        fn(target, preview_dir)
        size, names = inspect_glb(target)
        missing = [r for r in required_nodes if r not in names]
        status = "OK" if (0 < size <= max_bytes and not missing) else "FAIL"
        print(f"[{status}] {filename}: {size / 1024:.1f} KB ({size} B) | nodes={names}")
        if status != "OK":
            raise RuntimeError(
                f"Validation failed for {target}: size={size} (max={max_bytes}), missing={missing}"
            )


if __name__ == "__main__":
    main()
