#!/usr/bin/env python3
"""
Procedural Blender 5.3.0 generator for QingHe StudyOS v3.0.0 3D Biology & Botanical assets.

Generates 5 museum-grade matte-laboratory PBR `.glb` models in `public/assets/3d/`:
  1. dna_helix.glb             - B-DNA double helix with authentic asymmetric Major/Minor grooves
  2. atp_synthase.glb          - F0F1-ATP Synthase rotary motor with cutaway membrane & stator
  3. mitochondria_etc.glb      - Cutaway mitochondrion with organic cristae & Complexes I-IV + V
  4. protein_fold.glb          - Secondary/tertiary alpha-beta motif with disulfide bridge & core
  5. arabidopsis_terrarium.glb - 6-stage Arabidopsis thaliana specimen inside botanical terrarium

Usage:
  blender --background --python scripts/blender/generate_bio_models.py
  blender --background --python scripts/blender/generate_bio_models.py -- --preview-dir /tmp/previews
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path
from typing import List, Sequence, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


# Botanical Precision museum-grade matte laboratory palette (sRGB hex)
PALETTE = {
    "emerald": "#1B7F5C",
    "sage": "#6BAE94",
    "amber": "#D9822B",
    "deep_pine": "#2F5B4F",
    "pearl": "#DCE5DF",
    "accent": "#C94A4A",
    "terracotta": "#B96F4E",
    "soil": "#3D3128",
    "glass": "#DCEAE2",
    "petal": "#F4F8F5",
    "stem_light": "#4A9A78",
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

    # Sync viewport/Workbench diffuse color as well as PBR Principled BSDF
    mat.diffuse_color = rgba_alpha
    mat.roughness = roughness
    mat.metallic = metallic

    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba_opaque
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.45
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
    segments: int = 12,
    rings: int = 8,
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


def add_cylinder_between(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: float | None = None,
    segments: int = 10,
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
    segments: int = 10,
    mat_idx: int = 0,
) -> None:
    add_cylinder_between(bm, p0, p1, radius, radius, segments=segments, cap_ends=False, mat_idx=mat_idx)
    add_uv_sphere(bm, p0, radius, segments=segments, rings=6, mat_idx=mat_idx)
    add_uv_sphere(bm, p1, radius, segments=segments, rings=6, mat_idx=mat_idx)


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
    segments: int = 10,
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


def add_ribbon_along_points(
    bm: bmesh.types.BMesh,
    points: Sequence[Vector],
    normals: Sequence[Vector],
    widths: Sequence[float],
    thickness: float = 0.04,
    mat_idx: int = 0,
) -> None:
    """Create a smooth Richardson-style flat oval ribbon."""
    profile_pts = [
        (0.5, 0.35),
        (0.0, 0.5),
        (-0.5, 0.35),
        (-0.5, -0.35),
        (0.0, -0.5),
        (0.5, -0.35),
    ]
    n_prof = len(profile_pts)
    rings: List[List[bmesh.types.BMVert]] = []

    for i, pt in enumerate(points):
        if i == 0:
            t = (points[1] - points[0]).normalized()
        elif i == len(points) - 1:
            t = (points[-1] - points[-2]).normalized()
        else:
            t = (points[i + 1] - points[i - 1]).normalized()
        n = normals[i]
        n = (n - t * t.dot(n)).normalized()
        b = t.cross(n).normalized()
        w = widths[i]

        ring: List[bmesh.types.BMVert] = []
        for u, v in profile_pts:
            pos = pt + b * (u * w) + n * (v * thickness)
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r_a = rings[i]
        r_b = rings[i + 1]
        for s in range(n_prof):
            s_next = (s + 1) % n_prof
            f = bm.faces.new((r_a[s], r_a[s_next], r_b[s_next], r_b[s]))
            f.material_index = mat_idx

    f0 = bm.faces.new(list(reversed(rings[0])))
    f0.material_index = mat_idx
    f1 = bm.faces.new(rings[-1])
    f1.material_index = mat_idx


def add_cupped_leaf(
    bm: bmesh.types.BMesh,
    base: Vector,
    yaw: float,
    pitch: float,
    length: float,
    max_width: float,
    curl: float = 0.14,
    mat_idx: int = 0,
) -> None:
    """Sculpt a botanical spatulate Arabidopsis leaf blade with subtle midrib crease."""
    steps = 6
    rot = Euler((0.0, pitch, yaw), "XYZ").to_matrix()

    def leaf_pt(t: float, s: float) -> Vector:
        if t < 0.28:
            half_w = max_width * (0.12 + 0.18 * (t / 0.28))
        else:
            u = (t - 0.28) / 0.72
            half_w = max_width * (0.25 + 0.75 * math.sin(math.pi * (u ** 0.78)))
        x = t * length
        y = s * half_w
        z = (
            math.sin(t * math.pi) * (length * 0.12)
            - (t * t) * curl * length
            + abs(s) * max_width * 0.16
        )
        return base + (rot @ Vector((x, y, z)))

    rows: List[List[bmesh.types.BMVert]] = []
    thickness = 0.012
    for i in range(steps + 1):
        t = i / steps
        if i == 0:
            v0 = bm.verts.new(leaf_pt(0.0, -0.5))
            v1 = bm.verts.new(leaf_pt(0.0, 0.0))
            v2 = bm.verts.new(leaf_pt(0.0, 0.5))
            rows.append([v0, v1, v2])
        elif i == steps:
            tip = bm.verts.new(leaf_pt(1.0, 0.0))
            rows.append([tip])
        else:
            v0 = bm.verts.new(leaf_pt(t, -1.0))
            v1 = bm.verts.new(leaf_pt(t, 0.0) - (rot @ Vector((0.0, 0.0, thickness))))
            v2 = bm.verts.new(leaf_pt(t, 1.0))
            rows.append([v0, v1, v2])

    for i in range(len(rows) - 2):
        r0 = rows[i]
        r1 = rows[i + 1]
        f_left = bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
        f_right = bm.faces.new((r0[1], r1[1], r1[2], r0[2]))
        f_left.material_index = mat_idx
        f_right.material_index = mat_idx

    r_last = rows[-2]
    tip = rows[-1][0]
    ft1 = bm.faces.new((r_last[0], tip, r_last[1]))
    ft2 = bm.faces.new((r_last[1], tip, r_last[2]))
    ft1.material_index = mat_idx
    ft2.material_index = mat_idx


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
    """Optional Workbench preview render for visual inspection during QA."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_xray = False
    scene.render.resolution_x = 640
    scene.render.resolution_y = 480
    scene.render.filepath = str(preview_path)
    scene.world = bpy.data.worlds.new("PreviewWorld")
    scene.world.color = hex_to_linear_rgba("#F3F7F4")[:3]

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 40.0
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
# Model 1: B-DNA Double Helix (Asymmetric Major vs Minor Groove)
# ---------------------------------------------------------------------------
def build_dna_helix(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_backbone_a = make_matte_material("DNA_Backbone_A", PALETTE["emerald"], roughness=0.50)
    mat_backbone_b = make_matte_material("DNA_Backbone_B", PALETTE["deep_pine"], roughness=0.56)
    mat_at = make_matte_material("DNA_BasePairs_AT", PALETTE["amber"], roughness=0.52)
    mat_gc = make_matte_material("DNA_BasePairs_GC", PALETTE["sage"], roughness=0.54)
    mat_major = make_matte_material("DNA_MajorGroove", PALETTE["accent"], roughness=0.46)
    mat_minor = make_matte_material("DNA_MinorGroove", PALETTE["pearl"], roughness=0.44)

    radius = 0.72
    n_bp = 16
    rise_per_bp = 0.195
    twist_per_bp = math.radians(36.0)  # 10 bp per full B-DNA turn
    # Authentic B-DNA glycosidic offset (~136 deg minor groove, ~224 deg major groove)
    strand_offset = math.radians(136.0)
    z_start = -0.5 * (n_bp - 1) * rise_per_bp

    samples = 64
    pts_a: List[Vector] = []
    pts_b: List[Vector] = []
    for i in range(samples):
        u = i / (samples - 1)
        bp_idx = u * (n_bp - 1)
        theta = bp_idx * twist_per_bp
        z = z_start + bp_idx * rise_per_bp
        pts_a.append(Vector((radius * math.cos(theta), radius * math.sin(theta), z)))
        pts_b.append(
            Vector(
                (
                    radius * math.cos(theta + strand_offset),
                    radius * math.sin(theta + strand_offset),
                    z,
                )
            )
        )

    bm_a = bmesh.new()
    add_tube_along_points(bm_a, pts_a, radius=0.072, segments=10, cap_ends=True)
    for k in range(n_bp):
        th = k * twist_per_bp
        z = z_start + k * rise_per_bp
        p = Vector((radius * math.cos(th), radius * math.sin(th), z))
        add_uv_sphere(bm_a, p, radius=0.102, segments=9, rings=6)
    create_mesh_object("Backbone_A", bm_a, mat_backbone_a)

    bm_b = bmesh.new()
    add_tube_along_points(bm_b, pts_b, radius=0.072, segments=10, cap_ends=True)
    for k in range(n_bp):
        th = k * twist_per_bp + strand_offset
        z = z_start + k * rise_per_bp
        p = Vector((radius * math.cos(th), radius * math.sin(th), z))
        add_uv_sphere(bm_b, p, radius=0.102, segments=9, rings=6)
    create_mesh_object("Backbone_B", bm_b, mat_backbone_b)

    seq = ["AT", "GC", "GC", "AT", "GC", "AT", "AT", "GC", "AT", "GC", "GC", "AT", "GC", "AT", "GC", "AT"]
    bm_at = bmesh.new()
    bm_gc = bmesh.new()

    for k, pair in enumerate(seq):
        th = k * twist_per_bp
        z = z_start + k * rise_per_bp
        p_a = Vector((radius * math.cos(th), radius * math.sin(th), z))
        p_b = Vector(
            (
                radius * math.cos(th + strand_offset),
                radius * math.sin(th + strand_offset),
                z,
            )
        )
        purine_end = p_a.lerp(p_b, 0.50)
        pyrm_start = p_a.lerp(p_b, 0.60)
        mid_pt = p_a.lerp(p_b, 0.55)
        axis_perp = Vector((0.0, 0.0, 1.0))

        bm_target = bm_at if pair == "AT" else bm_gc
        add_capsule_between(bm_target, p_a.lerp(p_b, 0.07), purine_end, radius=0.055, segments=8)
        add_capsule_between(bm_target, pyrm_start, p_a.lerp(p_b, 0.93), radius=0.047, segments=8)

        if pair == "AT":
            for dz in (-0.036, 0.036):
                add_uv_sphere(bm_target, mid_pt + axis_perp * dz, radius=0.025, segments=7, rings=5)
        else:
            for dz in (-0.048, 0.0, 0.048):
                add_uv_sphere(bm_target, mid_pt + axis_perp * dz, radius=0.022, segments=7, rings=5)

    create_mesh_object("BasePairs_AT", bm_at, mat_at)
    create_mesh_object("BasePairs_GC", bm_gc, mat_gc)

    # Clean vertical/radial caliper brackets sitting INSIDE the wide Major Groove & narrow Minor Groove
    # At azimuth phi_front = -72 deg (facing the front-right 3/4 camera):
    # Strand A passes phi_front at bp_a where bp_a * 36 = 288 -> bp_a = 8.0 (and -2.0)
    # Strand B passes phi_front at bp_b where bp_b * 36 + 136 = 288 -> bp_b = 4.22 (and 14.22)
    # Between bp_b = 4.22 (Strand B) and bp_a = 8.0 (Strand A) is a 3.78-bp MINOR groove (z span ~0.74)!
    # Between bp_a = 8.0 (Strand A) and bp_b = 14.22 (Strand B) is a 6.22-bp MAJOR groove (z span ~1.21)!
    phi_front = math.radians(-72.0)
    dir_rad = Vector((math.cos(phi_front), math.sin(phi_front), 0.0))
    r_inner = radius + 0.08
    r_outer = radius + 0.25

    # Major Groove Caliper (bp ~8.35 to ~13.85, authentic wide ~22 A bay!)
    bm_major = bmesh.new()
    z_maj_lo = z_start + 8.55 * rise_per_bp
    z_maj_hi = z_start + 13.65 * rise_per_bp
    z_maj_mid = 0.5 * (z_maj_lo + z_maj_hi)
    p_m0 = dir_rad * r_inner + Vector((0.0, 0.0, z_maj_lo))
    p_m1 = dir_rad * r_outer + Vector((0.0, 0.0, z_maj_lo))
    p_m2 = dir_rad * r_outer + Vector((0.0, 0.0, z_maj_hi))
    p_m3 = dir_rad * r_inner + Vector((0.0, 0.0, z_maj_hi))
    add_capsule_between(bm_major, p_m0, p_m1, radius=0.028, segments=8)
    add_capsule_between(bm_major, p_m1, p_m2, radius=0.032, segments=8)
    add_capsule_between(bm_major, p_m2, p_m3, radius=0.028, segments=8)
    # Binding-pocket node floating inside wide groove
    add_uv_sphere(bm_major, dir_rad * (r_outer + 0.02) + Vector((0.0, 0.0, z_maj_mid)), radius=0.088, segments=10, rings=7)
    create_mesh_object("MajorGroove_Marker", bm_major, mat_major)

    # Minor Groove Caliper (bp ~4.65 to ~7.55, authentic narrow ~12 A bay!)
    bm_minor = bmesh.new()
    z_min_lo = z_start + 4.75 * rise_per_bp
    z_min_hi = z_start + 7.45 * rise_per_bp
    z_min_mid = 0.5 * (z_min_lo + z_min_hi)
    p_n0 = dir_rad * r_inner + Vector((0.0, 0.0, z_min_lo))
    p_n1 = dir_rad * r_outer + Vector((0.0, 0.0, z_min_lo))
    p_n2 = dir_rad * r_outer + Vector((0.0, 0.0, z_min_hi))
    p_n3 = dir_rad * r_inner + Vector((0.0, 0.0, z_min_hi))
    add_capsule_between(bm_minor, p_n0, p_n1, radius=0.024, segments=8)
    add_capsule_between(bm_minor, p_n1, p_n2, radius=0.028, segments=8)
    add_capsule_between(bm_minor, p_n2, p_n3, radius=0.024, segments=8)
    add_uv_sphere(bm_minor, dir_rad * (r_outer + 0.02) + Vector((0.0, 0.0, z_min_mid)), radius=0.068, segments=10, rings=7)
    create_mesh_object("MinorGroove_Marker", bm_minor, mat_minor)

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_dna_helix.png", (1.6, -4.1, 0.5), (0.0, 0.0, 0.1))


# ---------------------------------------------------------------------------
# Model 2: F0F1-ATP Synthase Rotary Motor
# ---------------------------------------------------------------------------
def build_atp_synthase(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_membrane = make_matte_material("ATP_Membrane", PALETTE["pearl"], roughness=0.60, metallic=0.02)
    mat_c_ring = make_matte_material("ATP_F0_cRing", PALETTE["deep_pine"], roughness=0.52)
    mat_gamma = make_matte_material("ATP_Gamma_Stalk", PALETTE["amber"], roughness=0.45, metallic=0.08)
    mat_alpha = make_matte_material("ATP_F1_Alpha", PALETTE["sage"], roughness=0.54)
    mat_beta = make_matte_material("ATP_F1_Beta", PALETTE["emerald"], roughness=0.48)
    mat_stator = make_matte_material("ATP_Stator_Arm", PALETTE["accent"], roughness=0.50)

    # 1. Membrane_Ring: Cutaway lipid bilayer annulus exposing the F0 c-ring from front
    bm_mem = bmesh.new()
    inner_r = 0.68
    outer_r = 1.40
    z_bot, z_top = -1.12, -0.62
    arc_steps = 24
    ang_start = math.radians(-50.0)
    ang_end = math.radians(230.0)

    rings_quad: List[Tuple[bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert]] = []
    for i in range(arc_steps + 1):
        u = i / arc_steps
        ang = ang_start + u * (ang_end - ang_start)
        ca, sa = math.cos(ang), math.sin(ang)
        v_ib = bm_mem.verts.new((inner_r * ca, inner_r * sa, z_bot))
        v_ob = bm_mem.verts.new((outer_r * ca, outer_r * sa, z_bot))
        v_ot = bm_mem.verts.new((outer_r * ca, outer_r * sa, z_top))
        v_it = bm_mem.verts.new((inner_r * ca, inner_r * sa, z_top))
        rings_quad.append((v_ib, v_ob, v_ot, v_it))

    for i in range(arc_steps):
        a0, a1, a2, a3 = rings_quad[i]
        b0, b1, b2, b3 = rings_quad[i + 1]
        bm_mem.faces.new((a0, b0, b1, a1))
        bm_mem.faces.new((a1, b1, b2, a2))
        bm_mem.faces.new((a2, b2, b3, a3))
        bm_mem.faces.new((a3, b3, b0, a0))

    a0, a1, a2, a3 = rings_quad[0]
    bm_mem.faces.new((a0, a1, a2, a3))
    b0, b1, b2, b3 = rings_quad[-1]
    bm_mem.faces.new((b3, b2, b1, b0))

    # Clean, lightweight phospholipid headgroup beads along top and bottom rim
    for i in range(0, arc_steps + 1, 3):
        u = i / arc_steps
        ang = ang_start + u * (ang_end - ang_start)
        for rad in (0.86, 1.24):
            x, y = rad * math.cos(ang), rad * math.sin(ang)
            add_uv_sphere(bm_mem, Vector((x, y, z_top + 0.03)), radius=0.058, segments=8, rings=5)
            add_uv_sphere(bm_mem, Vector((x, y, z_bot - 0.03)), radius=0.058, segments=8, rings=5)

    create_mesh_object("Membrane_Ring", bm_mem, mat_membrane, smooth=True)

    # 2. F0_cRing_Rotor: 10-subunit transmembrane c-ring cylinder + hub collar
    bm_c = bmesh.new()
    n_c = 10
    ring_r = 0.44
    for k in range(n_c):
        ang = 2.0 * math.pi * k / n_c
        cx, cy = ring_r * math.cos(ang), ring_r * math.sin(ang)
        add_capsule_between(
            bm_c, Vector((cx, cy, -1.16)), Vector((cx, cy, -0.58)), radius=0.115, segments=9
        )
    add_cylinder_between(
        bm_c, Vector((0.0, 0.0, -1.04)), Vector((0.0, 0.0, -0.62)), r0=0.33, r1=0.30, segments=14
    )
    create_mesh_object("F0_cRing_Rotor", bm_c, mat_c_ring)

    # 3. Gamma_CentralStalk: Asymmetric coiled-coil crankshaft driving O/L/T cycle
    bm_g = bmesh.new()
    stalk_pts: List[Vector] = []
    stalk_rads: List[float] = []
    for i in range(20):
        u = i / 19.0
        z = -0.60 + u * 1.68
        cam = 0.14 * math.sin(u * math.pi) * (0.4 + 0.6 * u)
        ang = u * 2.2
        stalk_pts.append(Vector((cam * math.cos(ang), cam * math.sin(ang), z)))
        stalk_rads.append(0.14 - 0.04 * abs(u - 0.35))
    add_tube_along_points(bm_g, stalk_pts, radius=stalk_rads, segments=10, cap_ends=True)
    add_uv_sphere(
        bm_g, Vector((0.12, -0.08, -0.45)), radius=0.18, segments=10, rings=7, scale=(1.2, 0.9, 0.65)
    )
    coil_pts: List[Vector] = []
    for i in range(18):
        u = i / 17.0
        z = -0.52 + u * 1.42
        ang = u * 4.5 + 1.4
        coil_pts.append(Vector((0.14 * math.cos(ang), 0.14 * math.sin(ang), z)))
    add_tube_along_points(bm_g, coil_pts, radius=0.050, segments=8, cap_ends=True)
    create_mesh_object("Gamma_CentralStalk", bm_g, mat_gamma)

    # 4 & 5. F1_AlphaSubunits & F1_BetaSubunits
    bm_alpha = bmesh.new()
    bm_beta = bmesh.new()
    f1_z = 0.72
    lobe_r = 0.48
    for k in range(3):
        ang_a = math.radians(k * 120.0 + 15.0)
        pos_a = Vector((lobe_r * math.cos(ang_a), lobe_r * math.sin(ang_a), f1_z))
        add_uv_sphere(
            bm_alpha,
            pos_a,
            radius=0.33,
            segments=12,
            rings=9,
            scale=(0.86, 0.78, 1.55),
            rot_euler=(0.0, 0.10, ang_a),
        )
        crown_a = Vector((0.34 * math.cos(ang_a), 0.34 * math.sin(ang_a), f1_z + 0.44))
        add_uv_sphere(bm_alpha, crown_a, radius=0.18, segments=9, rings=6, scale=(1.0, 0.9, 0.8))

        ang_b = math.radians(k * 120.0 + 75.0)
        olt_tilt = [0.06, 0.14, 0.24][k]
        rad_b = lobe_r + [0.0, 0.03, 0.07][k]
        pos_b = Vector((rad_b * math.cos(ang_b), rad_b * math.sin(ang_b), f1_z - 0.03))
        add_uv_sphere(
            bm_beta,
            pos_b,
            radius=0.35,
            segments=12,
            rings=9,
            scale=(0.88, 0.80, 1.58),
            rot_euler=(0.0, -olt_tilt, ang_b),
        )
        pocket_b = Vector(((rad_b + 0.14) * math.cos(ang_b), (rad_b + 0.14) * math.sin(ang_b), f1_z - 0.12))
        add_uv_sphere(bm_beta, pocket_b, radius=0.14, segments=9, rings=6)

    create_mesh_object("F1_AlphaSubunits", bm_alpha, mat_alpha)
    create_mesh_object("F1_BetaSubunits", bm_beta, mat_beta)

    # 6. Stator_Arm: Subunit-a proton half-channel + smooth Bezier b2 twin stalk + OSCP crown
    bm_stator = bmesh.new()
    add_uv_sphere(
        bm_stator,
        Vector((0.72, 0.14, -0.88)),
        radius=0.26,
        segments=11,
        rings=8,
        scale=(0.85, 1.05, 1.35),
    )
    for dy in (-0.055, 0.055):
        arm_pts = sample_cubic_bezier(
            Vector((0.75, 0.14 + dy, -0.62)),
            Vector((1.08, 0.17 + dy, 0.05)),
            Vector((1.06, 0.12 + dy, 1.18)),
            Vector((0.18, 0.03 + dy * 0.4, 1.37)),
            steps=16,
        )
        add_tube_along_points(bm_stator, arm_pts, radius=0.054, segments=8, cap_ends=True)
    add_uv_sphere(
        bm_stator,
        Vector((0.04, 0.02, 1.36)),
        radius=0.28,
        segments=12,
        rings=8,
        scale=(1.25, 1.15, 0.55),
    )
    create_mesh_object("Stator_Arm", bm_stator, mat_stator)

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_atp_synthase.png", (0.8, -4.4, 0.8), (0.0, 0.0, 0.12))


# ---------------------------------------------------------------------------
# Model 3: Cutaway Mitochondrion with ETC Complexes I-IV + ATP Synthase V
# ---------------------------------------------------------------------------
def build_mitochondria_etc(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_outer = make_matte_material("Mito_Outer", PALETTE["deep_pine"], roughness=0.58)
    mat_cristae = make_matte_material("Mito_Cristae", PALETTE["sage"], roughness=0.54)
    mat_matrix = make_matte_material("Mito_Matrix", PALETTE["pearl"], roughness=0.68)
    mat_c1 = make_matte_material("Mito_Complex_I", PALETTE["emerald"], roughness=0.46)
    mat_c2 = make_matte_material("Mito_Complex_II", PALETTE["sage"], roughness=0.44)
    mat_c3 = make_matte_material("Mito_Complex_III", PALETTE["amber"], roughness=0.46)
    mat_c4 = make_matte_material("Mito_Complex_IV", PALETTE["accent"], roughness=0.46)
    mat_c5 = make_matte_material("Mito_ATP_V", PALETTE["amber"], roughness=0.42, metallic=0.08)

    # 1. Outer_Membrane: Watertight cutaway double-walled capsule shell (sealed poles!)
    bm_outer = bmesh.new()
    u_steps = 28
    v_steps = 18
    phi_start = -math.pi * 0.96
    phi_end = math.pi * 0.48

    def capsule_pt(u: float, phi: float, scale_r: float) -> Vector:
        th = u * math.pi
        x = -1.65 * math.cos(th)
        rad = (max(0.0, math.sin(th)) ** 0.72) * 0.82 * scale_r
        bend_y = 0.10 * (1.0 - (x / 1.65) ** 2)
        y = rad * math.cos(phi) + bend_y
        z = rad * 0.88 * math.sin(phi)
        return Vector((x, y, z))

    outer_grid: List[List[bmesh.types.BMVert]] = []
    inner_grid: List[List[bmesh.types.BMVert]] = []
    for iu in range(u_steps + 1):
        u = 0.025 + 0.95 * (iu / u_steps)
        o_row: List[bmesh.types.BMVert] = []
        i_row: List[bmesh.types.BMVert] = []
        for iv in range(v_steps + 1):
            phi = phi_start + (iv / v_steps) * (phi_end - phi_start)
            o_row.append(bm_outer.verts.new(capsule_pt(u, phi, 1.0)))
            i_row.append(bm_outer.verts.new(capsule_pt(u, phi, 0.88)))
        outer_grid.append(o_row)
        inner_grid.append(i_row)

    for iu in range(u_steps):
        for iv in range(v_steps):
            bm_outer.faces.new(
                (outer_grid[iu][iv], outer_grid[iu + 1][iv], outer_grid[iu + 1][iv + 1], outer_grid[iu][iv + 1])
            )
            bm_outer.faces.new(
                (inner_grid[iu][iv], inner_grid[iu][iv + 1], inner_grid[iu + 1][iv + 1], inner_grid[iu + 1][iv])
            )

    for iu in range(u_steps):
        bm_outer.faces.new((outer_grid[iu][0], inner_grid[iu][0], inner_grid[iu + 1][0], outer_grid[iu + 1][0]))
        bm_outer.faces.new(
            (
                outer_grid[iu][v_steps],
                outer_grid[iu + 1][v_steps],
                inner_grid[iu + 1][v_steps],
                inner_grid[iu][v_steps],
            )
        )

    # Seal both poles cleanly with pole fan triangles so zero pinholes appear
    left_outer_pole = bm_outer.verts.new(Vector((-1.65, 0.0, 0.0)))
    left_inner_pole = bm_outer.verts.new(Vector((-1.54, 0.0, 0.0)))
    right_outer_pole = bm_outer.verts.new(Vector((1.65, 0.0, 0.0)))
    right_inner_pole = bm_outer.verts.new(Vector((1.54, 0.0, 0.0)))
    for iv in range(v_steps):
        bm_outer.faces.new((left_outer_pole, outer_grid[0][iv], outer_grid[0][iv + 1]))
        bm_outer.faces.new((left_inner_pole, inner_grid[0][iv + 1], inner_grid[0][iv]))
        bm_outer.faces.new((right_outer_pole, outer_grid[u_steps][iv + 1], outer_grid[u_steps][iv]))
        bm_outer.faces.new((right_inner_pole, inner_grid[u_steps][iv], inner_grid[u_steps][iv + 1]))
    # Connect pole cut edges
    bm_outer.faces.new((left_outer_pole, left_inner_pole, inner_grid[0][0], outer_grid[0][0]))
    bm_outer.faces.new((left_outer_pole, outer_grid[0][v_steps], inner_grid[0][v_steps], left_inner_pole))
    bm_outer.faces.new((right_outer_pole, outer_grid[u_steps][0], inner_grid[u_steps][0], right_inner_pole))
    bm_outer.faces.new((right_outer_pole, right_inner_pole, inner_grid[u_steps][v_steps], outer_grid[u_steps][v_steps]))

    create_mesh_object("Outer_Membrane", bm_outer, mat_outer)

    # 2. Inner_Cristae: Smooth sinuous folded inner membrane ribbon + front ETC shelf
    bm_cristae = bmesh.new()
    n_wave = 52
    wall_half_t = 0.036
    z_low = -0.34
    z_high = 0.14
    wave_centers: List[Vector] = []
    for i in range(n_wave):
        u = i / (n_wave - 1)
        x = -1.26 + u * 2.52
        env = math.sqrt(max(0.18, 1.0 - (x / 1.46) ** 2))
        # Smooth sinuous cristae folds (4.5 organic lobes)
        y = (0.10 + 0.38 * math.sin(u * 9.0 * math.pi)) * env
        wave_centers.append(Vector((x, y, 0.0)))

    top_l: List[bmesh.types.BMVert] = []
    top_r: List[bmesh.types.BMVert] = []
    bot_l: List[bmesh.types.BMVert] = []
    bot_r: List[bmesh.types.BMVert] = []
    for i, pt in enumerate(wave_centers):
        if i == 0:
            t = wave_centers[1] - wave_centers[0]
        elif i == n_wave - 1:
            t = wave_centers[-1] - wave_centers[-2]
        else:
            t = wave_centers[i + 1] - wave_centers[i - 1]
        t = Vector((t.x, t.y, 0.0)).normalized()
        perp = Vector((-t.y, t.x, 0.0)) * wall_half_t
        bot_l.append(bm_cristae.verts.new(Vector((pt.x, pt.y, z_low)) - perp))
        bot_r.append(bm_cristae.verts.new(Vector((pt.x, pt.y, z_low)) + perp))
        top_l.append(bm_cristae.verts.new(Vector((pt.x, pt.y, z_high)) - perp))
        top_r.append(bm_cristae.verts.new(Vector((pt.x, pt.y, z_high)) + perp))

    for i in range(n_wave - 1):
        bm_cristae.faces.new((bot_l[i], bot_l[i + 1], top_l[i + 1], top_l[i]))
        bm_cristae.faces.new((bot_r[i + 1], bot_r[i], top_r[i], top_r[i + 1]))
        bm_cristae.faces.new((top_l[i], top_l[i + 1], top_r[i + 1], top_r[i]))
        bm_cristae.faces.new((bot_r[i], bot_r[i + 1], bot_l[i + 1], bot_l[i]))
    bm_cristae.faces.new((bot_r[0], bot_l[0], top_l[0], top_r[0]))
    bm_cristae.faces.new((bot_l[-1], bot_r[-1], top_r[-1], top_l[-1]))

    # Smooth front cristae ridge where ETC Complexes I-IV + V are embedded
    shelf_pts = sample_cubic_bezier(
        Vector((-1.26, -0.22, -0.02)),
        Vector((-0.55, -0.48, -0.02)),
        Vector((0.55, -0.48, -0.02)),
        Vector((1.22, -0.22, -0.02)),
        steps=16,
    )
    add_tube_along_points(bm_cristae, shelf_pts, radius=0.072, segments=10, cap_ends=True)
    create_mesh_object("Inner_Cristae", bm_cristae, mat_cristae)

    # 3. Matrix_Core: Recessed matte matrix floor + circular mtDNA plasmid ring + 70S granules
    bm_mat = bmesh.new()
    add_uv_sphere(
        bm_mat,
        Vector((0.0, 0.08, -0.32)),
        radius=0.55,
        segments=18,
        rings=10,
        scale=(2.35, 0.96, 0.42),
    )
    dna_ring: List[Vector] = []
    for k in range(18):
        ang = 2.0 * math.pi * k / 18
        dna_ring.append(Vector((-0.38 + 0.16 * math.cos(ang), 0.18 + 0.14 * math.sin(ang), -0.05)))
    add_tube_along_points(bm_mat, dna_ring, radius=0.020, segments=6, closed_loop=True, cap_ends=False)
    for gx, gy, gz in [(0.35, 0.16, -0.06), (0.52, 0.24, -0.05), (-0.82, 0.14, -0.06), (0.04, 0.28, -0.05)]:
        add_uv_sphere(bm_mat, Vector((gx, gy, gz)), radius=0.048, segments=8, rings=6)
    create_mesh_object("Matrix_Core", bm_mat, mat_matrix)

    # 4. Complex_I: Iconic L-shaped NADH dehydrogenase
    bm_c1 = bmesh.new()
    add_capsule_between(bm_c1, Vector((-1.08, -0.30, -0.05)), Vector((-0.78, -0.35, -0.05)), radius=0.10, segments=10)
    add_capsule_between(bm_c1, Vector((-0.98, -0.30, 0.0)), Vector((-0.94, -0.22, 0.36)), radius=0.095, segments=10)
    add_uv_sphere(bm_c1, Vector((-0.94, -0.22, 0.38)), radius=0.12, segments=10, rings=7)
    create_mesh_object("Complex_I", bm_c1, mat_c1)

    # 5. Complex_II: Compact SDH anchored on matrix face (does NOT pump H+)
    bm_c2 = bmesh.new()
    add_uv_sphere(
        bm_c2,
        Vector((-0.44, -0.37, 0.06)),
        radius=0.11,
        segments=10,
        rings=7,
        scale=(1.0, 0.9, 1.2),
    )
    add_uv_sphere(bm_c2, Vector((-0.44, -0.33, 0.21)), radius=0.085, segments=9, rings=6)
    create_mesh_object("Complex_II", bm_c2, mat_c2)

    # 6. Complex_III: Dimeric Cytochrome bc1
    bm_c3 = bmesh.new()
    add_capsule_between(bm_c3, Vector((-0.05, -0.43, -0.14)), Vector((-0.05, -0.40, 0.24)), radius=0.092, segments=10)
    add_capsule_between(bm_c3, Vector((0.11, -0.43, -0.14)), Vector((0.11, -0.40, 0.24)), radius=0.092, segments=10)
    add_uv_sphere(bm_c3, Vector((0.03, -0.40, 0.26)), radius=0.12, segments=10, rings=7, scale=(1.35, 0.85, 0.8))
    create_mesh_object("Complex_III", bm_c3, mat_c3)

    # 7. Complex_IV: Cytochrome c Oxidase
    bm_c4 = bmesh.new()
    add_cylinder_between(
        bm_c4, Vector((0.52, -0.39, -0.14)), Vector((0.52, -0.37, 0.26)), r0=0.14, r1=0.095, segments=12
    )
    add_uv_sphere(bm_c4, Vector((0.52, -0.37, 0.27)), radius=0.115, segments=10, rings=7, scale=(1.1, 1.0, 0.7))
    create_mesh_object("Complex_IV", bm_c4, mat_c4)

    # 8. ATP_Synthase_V: Mushroom-like rotary F0F1 complex
    bm_c5 = bmesh.new()
    add_cylinder_between(
        bm_c5, Vector((0.98, -0.29, -0.14)), Vector((0.98, -0.29, 0.04)), r0=0.11, r1=0.10, segments=12
    )
    add_cylinder_between(
        bm_c5, Vector((0.98, -0.29, 0.02)), Vector((0.98, -0.26, 0.24)), r0=0.042, r1=0.042, segments=8
    )
    for k in range(6):
        ang = 2.0 * math.pi * k / 6.0
        add_uv_sphere(
            bm_c5,
            Vector((0.98 + 0.095 * math.cos(ang), -0.26 + 0.095 * math.sin(ang), 0.34)),
            radius=0.088,
            segments=8,
            rings=6,
            scale=(0.9, 0.9, 1.35),
        )
    create_mesh_object("ATP_Synthase_V", bm_c5, mat_c5)

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_mitochondria_etc.png", (0.2, -3.8, 1.8), (0.0, 0.0, -0.05))


# ---------------------------------------------------------------------------
# Model 4: Protein Secondary & Tertiary Fold Motif
# ---------------------------------------------------------------------------
def build_protein_fold(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_helix_a = make_matte_material("Prot_Alpha_A", PALETTE["emerald"], roughness=0.46)
    mat_helix_b = make_matte_material("Prot_Alpha_B", PALETTE["deep_pine"], roughness=0.52)
    mat_beta = make_matte_material("Prot_Beta_Sheet", PALETTE["sage"], roughness=0.50)
    mat_ss = make_matte_material("Prot_Disulfide", PALETTE["amber"], roughness=0.42, metallic=0.10)
    mat_core = make_matte_material("Prot_Hydrophobic_Core", PALETTE["accent"], roughness=0.52)

    def make_helix_ribbon(
        bm: bmesh.types.BMesh,
        origin: Vector,
        axis_euler: Tuple[float, float, float],
        turns: float = 3.5,
        radius: float = 0.27,
        height: float = 1.95,
        samples: int = 58,
    ) -> Tuple[Vector, Vector]:
        rot = Euler(axis_euler, "XYZ").to_matrix()
        pts: List[Vector] = []
        norms: List[Vector] = []
        widths: List[float] = []
        for i in range(samples):
            u = i / (samples - 1)
            ang = u * turns * 2.0 * math.pi
            z = (u - 0.5) * height
            local_p = Vector((radius * math.cos(ang), radius * math.sin(ang), z))
            local_n = Vector((math.cos(ang), math.sin(ang), 0.0))
            pts.append(origin + (rot @ local_p))
            norms.append((rot @ local_n).normalized())
            taper = min(1.0, u * 10.0, (1.0 - u) * 10.0)
            widths.append(0.08 + 0.14 * taper)
        add_ribbon_along_points(bm, pts, norms, widths, thickness=0.052)
        return pts[0], pts[-1]

    # 1. Alpha_Helix_A + smooth Bezier N-term loop
    bm_ha = bmesh.new()
    ha_start, ha_end = make_helix_ribbon(
        bm_ha, Vector((-0.78, 0.22, 0.06)), axis_euler=(0.08, 0.14, 0.0), turns=3.6, radius=0.28, height=1.95
    )
    loop_a = sample_cubic_bezier(
        ha_end,
        ha_end + Vector((0.12, 0.02, 0.34)),
        Vector((-0.44, -0.22, 1.24)),
        Vector((-0.46, -0.36, 0.82)),
        steps=12,
    )
    add_tube_along_points(bm_ha, loop_a, radius=0.042, segments=8, cap_ends=True)
    create_mesh_object("Alpha_Helix_A", bm_ha, mat_helix_a)

    # 2. Alpha_Helix_B + smooth Bezier C-term loop
    bm_hb = bmesh.new()
    hb_start, hb_end = make_helix_ribbon(
        bm_hb, Vector((0.80, 0.20, -0.04)), axis_euler=(-0.10, -0.18, 0.5), turns=3.4, radius=0.27, height=1.88
    )
    loop_b = sample_cubic_bezier(
        hb_start,
        hb_start + Vector((-0.10, -0.06, -0.34)),
        Vector((0.52, -0.30, -1.24)),
        Vector((0.46, -0.36, -0.82)),
        steps=12,
    )
    add_tube_along_points(bm_hb, loop_b, radius=0.042, segments=8, cap_ends=True)
    create_mesh_object("Alpha_Helix_B", bm_hb, mat_helix_b)

    # 3. Beta_Sheet_Strands: 4 antiparallel pleated strands with crisp arrowheads + smooth Bezier hairpin turns
    bm_beta = bmesh.new()
    strand_xs = [-0.46, -0.15, 0.16, 0.47]
    strand_ends: List[Tuple[Vector, Vector]] = []
    for idx, sx in enumerate(strand_xs):
        direction = -1 if idx % 2 == 0 else 1
        s_pts: List[Vector] = []
        s_norms: List[Vector] = []
        s_widths: List[float] = []
        n_seg = 18
        for j in range(n_seg):
            u = j / (n_seg - 1)
            z = direction * (-0.82 + u * 1.64)
            pleat_y = -0.38 + 0.055 * math.sin(u * 4.0 * math.pi) + 0.08 * (sx * z)
            s_pts.append(Vector((sx, pleat_y, z)))
            s_norms.append(Vector((0.0, -1.0, 0.0)))
            if u < 0.78:
                s_widths.append(0.18)
            elif u < 0.84:
                s_widths.append(0.30)
            else:
                tip_t = (u - 0.84) / 0.16
                s_widths.append(max(0.02, 0.30 * (1.0 - tip_t)))
        add_ribbon_along_points(bm_beta, s_pts, s_norms, s_widths, thickness=0.046)
        strand_ends.append((s_pts[0], s_pts[-1]))

    for i in range(len(strand_ends) - 1):
        p_end = strand_ends[i][1]
        p_next = strand_ends[i + 1][0]
        z_bump = 0.28 if p_end.z > 0 else -0.28
        turn_pts = sample_cubic_bezier(
            p_end,
            p_end + Vector((0.02, -0.04, z_bump)),
            p_next + Vector((-0.02, -0.04, z_bump)),
            p_next,
            steps=12,
        )
        add_tube_along_points(bm_beta, turn_pts, radius=0.036, segments=8, cap_ends=True)

    create_mesh_object("Beta_Sheet_Strands", bm_beta, mat_beta)

    # 4. Disulfide_Bridge: Covalent Cys-S-S-Cys staple positioned prominently across the upper cleft
    bm_ss = bmesh.new()
    ca_a = Vector((-0.56, 0.24, 0.56))
    cb_a = Vector((-0.28, 0.12, 0.64))
    s_a = Vector((-0.10, 0.02, 0.54))
    s_b = Vector((0.12, 0.02, 0.66))
    cb_b = Vector((0.32, 0.10, 0.56))
    ca_b = Vector((0.58, 0.22, 0.48))

    add_cylinder_between(bm_ss, ca_a, cb_a, r0=0.042, segments=8)
    add_cylinder_between(bm_ss, cb_a, s_a, r0=0.048, segments=8)
    add_cylinder_between(bm_ss, s_a, s_b, r0=0.058, segments=10)
    add_cylinder_between(bm_ss, s_b, cb_b, r0=0.048, segments=8)
    add_cylinder_between(bm_ss, cb_b, ca_b, r0=0.042, segments=8)
    add_uv_sphere(bm_ss, s_a, radius=0.12, segments=12, rings=8)
    add_uv_sphere(bm_ss, s_b, radius=0.12, segments=12, rings=8)
    add_uv_sphere(bm_ss, cb_a, radius=0.068, segments=9, rings=6)
    add_uv_sphere(bm_ss, cb_b, radius=0.068, segments=9, rings=6)
    create_mesh_object("Disulfide_Bridge", bm_ss, mat_ss)

    # 5. Hydrophobic_Core: Buried non-polar sidechain cluster in central dry cavity
    bm_core = bmesh.new()
    core_spheres = [
        (Vector((-0.18, 0.04, 0.08)), 0.16),
        (Vector((0.14, 0.06, 0.02)), 0.17),
        (Vector((-0.02, 0.12, -0.18)), 0.16),
        (Vector((0.20, -0.02, -0.24)), 0.14),
        (Vector((-0.24, -0.04, -0.16)), 0.14),
        (Vector((0.02, 0.18, 0.22)), 0.13),
        (Vector((0.0, -0.06, 0.20)), 0.12),
    ]
    for pos, rad in core_spheres:
        add_uv_sphere(bm_core, pos, radius=rad, segments=11, rings=8)
    create_mesh_object("Hydrophobic_Core", bm_core, mat_core)

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_protein_fold.png", (0.5, -3.9, 0.65), (0.0, 0.0, 0.0))


# ---------------------------------------------------------------------------
# Model 5: Arabidopsis thaliana 6-Stage Botanical Terrarium
# ---------------------------------------------------------------------------
def build_arabidopsis_terrarium(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_terracotta = make_matte_material("Terra_Pot", PALETTE["terracotta"], roughness=0.76, metallic=0.02)
    mat_rim = make_matte_material("Terra_Rim", PALETTE["deep_pine"], roughness=0.54, metallic=0.08)
    mat_soil = make_matte_material("Terra_Soil", PALETTE["soil"], roughness=0.92, metallic=0.0)
    mat_pebble = make_matte_material("Terra_Pebble", PALETTE["pearl"], roughness=0.68, metallic=0.02)
    mat_glass = make_matte_material(
        "Terra_Glass", PALETTE["glass"], roughness=0.10, metallic=0.02, alpha=0.14, coat_weight=0.22
    )

    mat_seed = make_matte_material("Arab_Seed", PALETTE["amber"], roughness=0.58)
    mat_cotyledon = make_matte_material("Arab_Cotyledon", PALETTE["sage"], roughness=0.56)
    mat_rosette = make_matte_material("Arab_Rosette", PALETTE["emerald"], roughness=0.54)
    mat_bolting = make_matte_material("Arab_Bolting", PALETTE["stem_light"], roughness=0.55)
    mat_petal = make_matte_material("Arab_Petal", PALETTE["petal"], roughness=0.46)
    mat_stamen = make_matte_material("Arab_Stamen", PALETTE["amber"], roughness=0.44)
    mat_silique = make_matte_material("Arab_Silique", PALETTE["sage"], roughness=0.52)
    mat_silique_tip = make_matte_material("Arab_Silique_Tip", PALETTE["amber"], roughness=0.50)

    soil_z = -0.52

    # 1. Stage_Base: Cylindrical terracotta saucer + dark loam soil + pebbles + sleek low-profile glass cylinder rim
    bm_base = bmesh.new()
    # Tapered terracotta planter plinth
    add_cylinder_between(
        bm_base, Vector((0.0, 0.0, -0.96)), Vector((0.0, 0.0, -0.50)), r0=0.92, r1=1.04, segments=28, mat_idx=0
    )
    # Deep pine botanical collar ring (hollow torus rim so soil bed & pebbles remain 100% visible)
    collar_segs = 28
    collar_pts = [
        Vector((1.01 * math.cos(2 * math.pi * i / collar_segs), 1.01 * math.sin(2 * math.pi * i / collar_segs), -0.47))
        for i in range(collar_segs)
    ]
    add_tube_along_points(bm_base, collar_pts, radius=0.052, segments=8, closed_loop=True, cap_ends=False, mat_idx=1)
    # Rich dark loam soil dome filling the entire planter interior cleanly
    add_uv_sphere(
        bm_base,
        Vector((0.0, 0.0, soil_z - 0.02)),
        radius=0.97,
        segments=24,
        rings=10,
        scale=(1.0, 1.0, 0.14),
        mat_idx=2,
    )
    # Pearl mineral drainage pebbles on soil surface
    for k in range(8):
        ang = k * (2.0 * math.pi / 8.0) + 0.35
        rr = 0.62 + 0.16 * ((k % 3) * 0.5)
        add_uv_sphere(
            bm_base,
            Vector((rr * math.cos(ang), rr * math.sin(ang), soil_z + 0.045)),
            radius=0.055 + 0.012 * (k % 2),
            segments=7,
            rings=5,
            scale=(1.2, 0.9, 0.55),
            mat_idx=3,
        )
    # Open-top museum laboratory glass terrarium wall cradling the soil & rosette while allowing
    # tall inflorescence, cruciform flowers, and siliques to emerge cleanly with zero alpha-occlusion
    glass_segs = 28
    glass_r = 0.98
    glass_z0 = -0.45
    glass_z1 = 0.12
    g_ring_bot = [
        bm_base.verts.new((glass_r * math.cos(2 * math.pi * i / glass_segs), glass_r * math.sin(2 * math.pi * i / glass_segs), glass_z0))
        for i in range(glass_segs)
    ]
    g_ring_top = [
        bm_base.verts.new((glass_r * math.cos(2 * math.pi * i / glass_segs), glass_r * math.sin(2 * math.pi * i / glass_segs), glass_z1))
        for i in range(glass_segs)
    ]
    for i in range(glass_segs):
        j = (i + 1) % glass_segs
        f = bm_base.faces.new((g_ring_bot[i], g_ring_bot[j], g_ring_top[j], g_ring_top[i]))
        f.material_index = 4
    rim_pts = [
        Vector((glass_r * math.cos(2 * math.pi * i / glass_segs), glass_r * math.sin(2 * math.pi * i / glass_segs), glass_z1))
        for i in range(glass_segs)
    ]
    add_tube_along_points(bm_base, rim_pts, radius=0.018, segments=6, closed_loop=True, cap_ends=False, mat_idx=3)

    create_mesh_object(
        "Stage_Base",
        bm_base,
        [mat_terracotta, mat_rim, mat_soil, mat_pebble, mat_glass],
        smooth=True,
        center_origin=False,
    )

    # 2. Stage_Seed: Germinating Arabidopsis seed coats + delicate hypocotyl hook
    bm_seed = bmesh.new()
    add_uv_sphere(
        bm_seed, Vector((0.06, -0.04, soil_z + 0.08)), radius=0.062, segments=10, rings=7, scale=(1.35, 0.85, 0.85), mat_idx=0
    )
    add_uv_sphere(
        bm_seed, Vector((-0.14, 0.09, soil_z + 0.06)), radius=0.048, segments=9, rings=6, scale=(1.3, 0.85, 0.8), mat_idx=0
    )
    sprout_pts = [
        Vector((0.0, 0.0, soil_z + 0.02)),
        Vector((0.02, -0.01, soil_z + 0.13)),
        Vector((0.05, -0.02, soil_z + 0.21)),
        Vector((0.09, -0.02, soil_z + 0.18)),
    ]
    add_tube_along_points(bm_seed, sprout_pts, radius=[0.022, 0.018, 0.015, 0.012], segments=7, cap_ends=True, mat_idx=1)
    create_mesh_object("Stage_Seed", bm_seed, [mat_seed, mat_cotyledon], center_origin=False)

    # 3. Stage_Cotyledon: Slender hypocotyl stem + two opposing ovate cotyledons
    bm_cot = bmesh.new()
    add_cylinder_between(
        bm_cot, Vector((0.0, 0.0, soil_z + 0.02)), Vector((0.0, 0.0, soil_z + 0.26)), r0=0.024, r1=0.018, segments=8
    )
    add_cupped_leaf(
        bm_cot, Vector((0.0, 0.0, soil_z + 0.25)), yaw=0.25, pitch=-0.22, length=0.28, max_width=0.14, curl=0.12
    )
    add_cupped_leaf(
        bm_cot, Vector((0.0, 0.0, soil_z + 0.25)), yaw=0.25 + math.pi, pitch=-0.22, length=0.28, max_width=0.14, curl=0.12
    )
    create_mesh_object("Stage_Cotyledon", bm_cot, mat_cotyledon, center_origin=False)

    # 4. Stage_Rosette: 9-leaf spiral Arabidopsis rosette using 137.5-deg golden-angle phyllotaxis
    bm_ros = bmesh.new()
    golden_angle = math.radians(137.5)
    for k in range(9):
        yaw = k * golden_angle + 0.6
        layer = k / 8.0
        length = 0.56 - 0.22 * layer
        width = 0.20 - 0.06 * layer
        pitch = -0.10 - 0.36 * layer
        z_off = soil_z + 0.16 + 0.12 * layer
        add_cupped_leaf(
            bm_ros,
            Vector((0.0, 0.0, z_off)),
            yaw=yaw,
            pitch=pitch,
            length=length,
            max_width=width,
            curl=0.16 - 0.06 * layer,
            mat_idx=0 if k < 6 else 1,
        )
    create_mesh_object("Stage_Rosette", bm_ros, [mat_rosette, mat_cotyledon], center_origin=False)

    # 5. Stage_Bolting: Upright central inflorescence stem + 2 lateral floral branches + cauline leaves
    bm_bolt = bmesh.new()
    main_stem = sample_cubic_bezier(
        Vector((0.0, 0.0, soil_z + 0.22)),
        Vector((0.03, 0.01, soil_z + 0.66)),
        Vector((-0.03, 0.02, soil_z + 1.08)),
        Vector((0.0, 0.0, soil_z + 1.48)),
        steps=10,
    )
    add_tube_along_points(
        bm_bolt,
        main_stem,
        radius=[0.032 - 0.018 * (i / 10.0) for i in range(len(main_stem))],
        segments=8,
        cap_ends=True,
    )

    branch_l = sample_cubic_bezier(
        Vector((0.01, 0.01, soil_z + 0.72)),
        Vector((-0.14, 0.04, soil_z + 0.88)),
        Vector((-0.24, 0.07, soil_z + 1.08)),
        Vector((-0.30, 0.08, soil_z + 1.24)),
        steps=8,
    )
    branch_r = sample_cubic_bezier(
        Vector((-0.01, 0.02, soil_z + 0.82)),
        Vector((0.14, -0.04, soil_z + 0.96)),
        Vector((0.23, -0.07, soil_z + 1.14)),
        Vector((0.29, -0.08, soil_z + 1.30)),
        steps=8,
    )
    add_tube_along_points(
        bm_bolt, branch_l, radius=[0.019 - 0.009 * (i / 8.0) for i in range(len(branch_l))], segments=7, cap_ends=True
    )
    add_tube_along_points(
        bm_bolt, branch_r, radius=[0.019 - 0.009 * (i / 8.0) for i in range(len(branch_r))], segments=7, cap_ends=True
    )

    add_cupped_leaf(
        bm_bolt, Vector((0.01, 0.01, soil_z + 0.70)), yaw=2.85, pitch=-0.38, length=0.22, max_width=0.075, curl=0.08
    )
    add_cupped_leaf(
        bm_bolt, Vector((-0.01, 0.02, soil_z + 0.80)), yaw=-0.32, pitch=-0.42, length=0.20, max_width=0.070, curl=0.08
    )
    create_mesh_object("Stage_Bolting", bm_bolt, mat_bolting, center_origin=False)

    # 6. Stage_Flowering: Authentic Brassicaceae 4-petal cruciform white flowers + amber stamens
    bm_flw = bmesh.new()

    def add_cruciform_flower(center: Vector, tilt_euler: Tuple[float, float, float], scale: float = 1.0) -> None:
        rot = Euler(tilt_euler, "XYZ").to_matrix()
        add_uv_sphere(bm_flw, center, radius=0.036 * scale, segments=8, rings=6, mat_idx=1)
        for p in range(4):
            ang = p * (math.pi * 0.5) + 0.4
            petal_dir = rot @ Vector((math.cos(ang), math.sin(ang), 0.22)).normalized()
            petal_pos = center + petal_dir * (0.080 * scale)
            add_uv_sphere(
                bm_flw,
                petal_pos,
                radius=0.058 * scale,
                segments=8,
                rings=6,
                scale=(1.25, 0.72, 0.26),
                rot_euler=(tilt_euler[0], tilt_euler[1], tilt_euler[2] + ang),
                mat_idx=0,
            )

    add_cruciform_flower(Vector((0.0, 0.0, soil_z + 1.52)), (0.12, 0.08, 0.2), scale=1.15)
    add_cruciform_flower(Vector((-0.08, -0.05, soil_z + 1.42)), (0.35, -0.25, 0.7), scale=0.90)
    add_cruciform_flower(Vector((0.08, 0.04, soil_z + 1.38)), (-0.25, 0.30, 1.1), scale=0.88)
    add_cruciform_flower(Vector((-0.31, 0.08, soil_z + 1.28)), (0.22, -0.40, 0.4), scale=0.98)
    add_cruciform_flower(Vector((0.30, -0.08, soil_z + 1.34)), (-0.20, 0.38, 0.9), scale=0.98)
    create_mesh_object("Stage_Flowering", bm_flw, [mat_petal, mat_stamen], center_origin=False)

    # 7. Stage_Silique: Ascending slender linear Arabidopsis silique pods
    bm_sil = bmesh.new()
    silique_specs = [
        (Vector((0.01, 0.01, soil_z + 0.90)), Vector((-0.22, -0.10, soil_z + 1.18))),
        (Vector((-0.01, 0.01, soil_z + 0.98)), Vector((0.21, 0.12, soil_z + 1.26))),
        (Vector((-0.01, 0.02, soil_z + 1.08)), Vector((-0.20, 0.14, soil_z + 1.36))),
        (Vector((0.0, 0.01, soil_z + 1.16)), Vector((0.22, -0.10, soil_z + 1.42))),
        (Vector((-0.14, 0.05, soil_z + 0.94)), Vector((-0.34, -0.04, soil_z + 1.18))),
        (Vector((-0.22, 0.07, soil_z + 1.06)), Vector((-0.42, 0.16, soil_z + 1.30))),
        (Vector((0.15, -0.04, soil_z + 1.00)), Vector((0.36, 0.06, soil_z + 1.24))),
        (Vector((0.21, -0.06, soil_z + 1.12)), Vector((0.40, -0.18, soil_z + 1.36))),
    ]
    for p_base, p_tip in silique_specs:
        p_pedicel = p_base.lerp(p_tip, 0.24)
        p_mid = p_base.lerp(p_tip, 0.88)
        add_cylinder_between(bm_sil, p_base, p_pedicel, r0=0.009, r1=0.010, segments=6, mat_idx=0)
        add_capsule_between(bm_sil, p_pedicel, p_mid, radius=0.026, segments=8, mat_idx=0)
        add_cylinder_between(bm_sil, p_mid, p_tip, r0=0.022, r1=0.006, segments=7, mat_idx=1)

    create_mesh_object("Stage_Silique", bm_sil, [mat_silique, mat_silique_tip], center_origin=False)

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_arabidopsis_terrarium.png", (0.5, -3.7, 1.05), (0.0, 0.0, 0.15))


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate matte-laboratory GLB biology models via Blender.")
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
        ("dna_helix.glb", build_dna_helix),
        ("atp_synthase.glb", build_atp_synthase),
        ("mitochondria_etc.glb", build_mitochondria_etc),
        ("protein_fold.glb", build_protein_fold),
        ("arabidopsis_terrarium.glb", build_arabidopsis_terrarium),
    ]

    max_bytes = 450 * 1024
    for filename, fn in builders:
        target = out_dir / filename
        fn(target, preview_dir)
        size = target.stat().st_size
        with target.open("rb") as f:
            magic = f.read(4)
        status = "OK" if (magic == b"glTF" and 0 < size <= max_bytes) else "FAIL"
        print(f"[{status}] {filename}: {size / 1024:.1f} KB (magic={magic!r})")
        if status != "OK":
            raise RuntimeError(f"Validation failed for {target}: size={size}, magic={magic!r}")


if __name__ == "__main__":
    main()
