#!/usr/bin/env python3
"""
Procedural Blender 5.3.0 generator for QingHe StudyOS v3.4.0 3D Biology assets.

Generates 3 museum-grade matte-laboratory PBR `.glb` models in `public/assets/3d/`
(each strictly <= 250 KB, Botanical Precision palette, zero cyber neon):
  1. ribosome_80s.glb - Eukaryotic 80S ribosome (60S/40S, mRNA, A/P/E tRNAs, nascent peptide)
  2. gpcr_complex.glb - Class-A 7-TM GPCR heterotrimeric G-protein signaling complex
  3. nucleosome.glb   - Nucleosome core particle (octamer, 1.65-turn left-handed DNA, H1, epigenetic tails)

Usage:
  /opt/homebrew/bin/blender --background --python scripts/blender/generate_bio_models_v34.py
  /opt/homebrew/bin/blender --background --python scripts/blender/generate_bio_models_v34.py -- --preview-dir /tmp/previews_v34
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


# Botanical Precision museum-grade matte laboratory palette (sRGB hex, matches generate_bio_models.py)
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


def add_ribbon_along_points(
    bm: bmesh.types.BMesh,
    points: Sequence[Vector],
    normals: Sequence[Vector],
    widths: Sequence[float],
    thickness: float = 0.036,
    mat_idx: int = 0,
) -> None:
    """Create a smooth Richardson-style flat oval ribbon."""
    profile_pts = [
        (0.5, 0.34),
        (0.0, 0.5),
        (-0.5, 0.34),
        (-0.5, -0.34),
        (0.0, -0.5),
        (0.5, -0.34),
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
# Model 1: Eukaryotic 80S Ribosome (60S + 40S + mRNA + A/P/E tRNAs + Peptide)
# ---------------------------------------------------------------------------
def build_ribosome_80s(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_60s = make_matte_material("Ribo_Subunit_60S", PALETTE["deep_pine"], roughness=0.56)
    mat_40s = make_matte_material("Ribo_Subunit_40S", PALETTE["sage"], roughness=0.56)
    mat_mrna = make_matte_material("Ribo_mRNA", PALETTE["amber"], roughness=0.46)
    mat_trna_a = make_matte_material("Ribo_Site_A_tRNA", PALETTE["emerald"], roughness=0.46)
    mat_trna_p = make_matte_material("Ribo_Site_P_tRNA", PALETTE["terracotta"], roughness=0.48)
    mat_trna_e = make_matte_material("Ribo_Site_E_tRNA", PALETTE["pearl"], roughness=0.50)
    mat_peptide = make_matte_material("Ribo_Nascent_Peptide", PALETTE["accent"], roughness=0.44)

    # 1. Subunit_60S: Iconic upper crown with Central Protuberance (CP), L1 stalk (-X), P-stalk (+X)
    # Recessed on the front (-Y) side so the A/P/E tRNAs sit visibly inside the catalytic cleft.
    bm_60s = bmesh.new()
    # Sculpted arched 60S crown body using smooth multi-ring lofted silhouette + organic lobes
    add_uv_sphere(
        bm_60s, Vector((0.0, 0.36, 0.56)), radius=0.80, segments=16, rings=11, scale=(1.32, 0.84, 0.78)
    )
    # Smooth blending lateral lobes forming the classic crown silhouette
    add_uv_sphere(
        bm_60s, Vector((-0.64, 0.30, 0.42)), radius=0.46, segments=12, rings=9, scale=(1.12, 0.88, 0.90)
    )
    add_uv_sphere(
        bm_60s, Vector((0.64, 0.30, 0.42)), radius=0.46, segments=12, rings=9, scale=(1.12, 0.88, 0.88)
    )
    # Central Protuberance (CP, 5S rRNA crest)
    add_uv_sphere(
        bm_60s, Vector((-0.04, 0.38, 1.06)), radius=0.33, segments=13, rings=9, scale=(1.15, 0.82, 0.92)
    )
    # L1 stalk (flexible arm on -X side near E-site exit)
    l1_pts = sample_cubic_bezier(
        Vector((-0.88, 0.24, 0.50)),
        Vector((-1.20, 0.08, 0.66)),
        Vector((-1.26, -0.08, 0.38)),
        Vector((-1.08, -0.18, 0.22)),
        steps=10,
    )
    add_tube_along_points(bm_60s, l1_pts, radius=[0.135 - 0.03 * (i / 10.0) for i in range(11)], segments=8)
    add_uv_sphere(bm_60s, l1_pts[-1], radius=0.145, segments=9, rings=6)
    # Eukaryotic P-stalk (right side +X, GTPase-associated center recruiting eEF1A/eEF2)
    p_pts = sample_cubic_bezier(
        Vector((0.88, 0.26, 0.52)),
        Vector((1.20, 0.14, 0.78)),
        Vector((1.34, 0.02, 0.92)),
        Vector((1.42, -0.06, 0.82)),
        steps=10,
    )
    add_tube_along_points(bm_60s, p_pts, radius=[0.125 - 0.038 * (i / 10.0) for i in range(11)], segments=8)
    add_uv_sphere(bm_60s, p_pts[-1], radius=0.115, segments=9, rings=6)
    # Polypeptide exit tunnel collar rim on upper-front crown
    tunnel_pts = [
        Vector((0.06 + 0.14 * math.cos(2 * math.pi * k / 12), -0.06 + 0.10 * math.sin(2 * math.pi * k / 12), 0.96))
        for k in range(12)
    ]
    add_tube_along_points(bm_60s, tunnel_pts, radius=0.045, segments=7, closed_loop=True, cap_ends=False)
    create_mesh_object("Subunit_60S", bm_60s, mat_60s)

    # 2. Subunit_40S: Distinct lower decoding subunit (Body + Platform -X + Head + Beak +X)
    bm_40s = bmesh.new()
    # Main 40S body
    add_uv_sphere(
        bm_40s, Vector((0.02, 0.22, -0.62)), radius=0.58, segments=15, rings=10, scale=(1.42, 0.86, 0.72)
    )
    # 40S Head (upper-right neck forming mRNA decoding channel)
    add_uv_sphere(
        bm_40s, Vector((0.44, 0.10, -0.34)), radius=0.38, segments=12, rings=8, scale=(1.10, 0.86, 0.76)
    )
    # 40S Beak (front-right protrusion)
    add_uv_sphere(
        bm_40s, Vector((0.82, -0.10, -0.34)), radius=0.22, segments=10, rings=7, scale=(1.25, 0.80, 0.72)
    )
    # 40S Platform (left-side cradle under E/P decoding zone)
    add_uv_sphere(
        bm_40s, Vector((-0.58, 0.14, -0.44)), radius=0.36, segments=12, rings=8, scale=(1.08, 0.86, 0.78)
    )
    # Lower foot lobe
    add_uv_sphere(
        bm_40s, Vector((-0.18, 0.26, -0.94)), radius=0.30, segments=10, rings=7, scale=(1.22, 0.80, 0.62)
    )
    create_mesh_object("Subunit_40S", bm_40s, mat_40s)

    # 3. mRNA_Strand: 5' (left, -X) -> 3' (right, +X) ribbon threading cleanly through 40S/60S decoding cleft
    bm_mrna = bmesh.new()
    mrna_pts: List[Vector] = []
    n_mrna = 34
    for i in range(n_mrna):
        u = i / (n_mrna - 1)
        x = -1.48 + u * 2.96
        y = -0.34 - 0.14 * math.cos((x / 1.48) * math.pi * 0.55)
        z = -0.18 + 0.05 * math.sin(u * math.pi * 2.5) - 0.09 * (x / 1.48) ** 2
        mrna_pts.append(Vector((x, y, z)))
    add_tube_along_points(bm_mrna, mrna_pts, radius=0.048, segments=8, cap_ends=True)

    # 5' m7G cap sphere on left (-X) end & codon triplet base teeth along E, P, A decoding sites
    add_uv_sphere(bm_mrna, mrna_pts[0], radius=0.095, segments=9, rings=6)
    for site_x in (-0.58, 0.0, 0.58):
        for dx in (-0.085, 0.0, 0.085):
            bx = site_x + dx
            by = -0.34 - 0.14 * math.cos((bx / 1.48) * math.pi * 0.55)
            bz = -0.16 - 0.09 * (bx / 1.48) ** 2
            add_capsule_between(
                bm_mrna, Vector((bx, by, bz)), Vector((bx, by + 0.02, bz + 0.10)), radius=0.024, segments=6
            )
    create_mesh_object("mRNA_Strand", bm_mrna, mat_mrna)

    def build_l_trna(
        bm: bmesh.types.BMesh,
        x_center: float,
        bend_x: float,
        tilt_y: float,
        yaw_z: float,
        has_amino_acid: bool = False,
        aa_radius: float = 0.095,
    ) -> Vector:
        """Build an authentic L-shaped tRNA tertiary fold whose L-elbow clearly reads from front 3/4 view."""
        rot = Euler((0.0, tilt_y, yaw_z), "XYZ").to_matrix()
        anchor = Vector((x_center, -0.38, -0.06))
        # Path: anticodon loop (bottom) -> anticodon stem -> D/T elbow -> angled CCA acceptor arm leaning toward PTC
        ctrl_pts = [
            Vector((0.0, -0.04, 0.0)),
            Vector((-0.04 * bend_x, -0.06, 0.36)),
            Vector((0.02 * bend_x, 0.02, 0.62)),
            Vector((0.26 * bend_x, 0.22, 0.66)),
        ]
        world_pts = [anchor + (rot @ p) for p in ctrl_pts]
        curve = sample_cubic_bezier(world_pts[0], world_pts[1], world_pts[2], world_pts[3], steps=12)
        radii = [0.056 + 0.024 * math.sin(math.pi * (i / 12.0)) for i in range(13)]
        add_tube_along_points(bm, curve, radius=radii, segments=8, cap_ends=True)

        # Anticodon triplet foot touching mRNA
        add_uv_sphere(bm, curve[0], radius=0.072, segments=8, rings=6, scale=(1.25, 0.85, 0.72))
        # Distinctive D/T-loop elbow bulge
        elbow_pt = curve[7]
        add_uv_sphere(
            bm,
            elbow_pt + (rot @ Vector((-0.07 * bend_x, -0.05, 0.06))),
            radius=0.092,
            segments=9,
            rings=6,
            scale=(1.05, 0.95, 0.85),
        )
        # Secondary double-helical ribose-phosphate rib along vertical stem
        rib_start = curve[2] + (rot @ Vector((0.05, -0.02, 0.0)))
        rib_end = curve[9] + (rot @ Vector((0.05, -0.02, 0.0)))
        add_capsule_between(bm, rib_start, rib_end, radius=0.032, segments=6)

        cca_tip = curve[-1]
        if has_amino_acid:
            add_uv_sphere(bm, cca_tip + Vector((-0.03, 0.01, 0.08)), radius=aa_radius, segments=9, rings=6)
        return cca_tip

    # 4. Site_A_tRNA (Right +X: incoming aminoacyl-tRNA leaning its 3' CCA arm inward toward central PTC)
    bm_ta = bmesh.new()
    build_l_trna(bm_ta, x_center=0.58, bend_x=-1.0, tilt_y=-0.10, yaw_z=-0.12, has_amino_acid=True, aa_radius=0.095)
    create_mesh_object("Site_A_tRNA", bm_ta, mat_trna_a)

    # 5. Site_P_tRNA (Center X=0: peptidyl-tRNA anchored in P site, 3' CCA feeding Nascent_Peptide in PTC)
    bm_tp = bmesh.new()
    p_cca_tip = build_l_trna(bm_tp, x_center=0.0, bend_x=0.85, tilt_y=0.0, yaw_z=0.0, has_amino_acid=False)
    create_mesh_object("Site_P_tRNA", bm_tp, mat_trna_p)

    # 6. Site_E_tRNA (Left -X: deacylated tRNA leaning outward toward L1 exit stalk)
    bm_te = bmesh.new()
    build_l_trna(bm_te, x_center=-0.58, bend_x=-0.9, tilt_y=0.18, yaw_z=0.18, has_amino_acid=False)
    create_mesh_object("Site_E_tRNA", bm_te, mat_trna_e)

    # 7. Nascent_Peptide: Polypeptide chain emerging from P-site CCA through the 60S exit tunnel & curling cleanly
    bm_pep = bmesh.new()
    pep_a = sample_cubic_bezier(
        p_cca_tip + Vector((0.0, 0.0, 0.02)),
        p_cca_tip + Vector((-0.06, -0.02, 0.24)),
        Vector((0.06, -0.06, 0.90)),
        Vector((0.14, -0.14, 1.14)),
        steps=10,
    )
    pep_b = sample_cubic_bezier(
        pep_a[-1],
        Vector((0.30, -0.24, 1.36)),
        Vector((0.04, -0.32, 1.48)),
        Vector((-0.24, -0.20, 1.34)),
        steps=10,
    )
    pep_pts = pep_a + pep_b[1:]
    add_tube_along_points(bm_pep, pep_pts, radius=0.044, segments=8, cap_ends=True)
    for idx in range(0, len(pep_pts), 2):
        add_uv_sphere(bm_pep, pep_pts[idx], radius=0.070, segments=8, rings=6)
    create_mesh_object("Nascent_Peptide", bm_pep, mat_peptide)

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_ribosome_80s.png", (0.7, -4.8, 0.65), (0.0, 0.0, 0.22))


# ---------------------------------------------------------------------------
# Model 2: GPCR 7-Transmembrane Receptor Signaling Complex
# ---------------------------------------------------------------------------
def build_gpcr_complex(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_bilayer_core = make_matte_material(
        "GPCR_Bilayer_Core", PALETTE["glass"], roughness=0.22, metallic=0.02, alpha=0.38, coat_weight=0.14
    )
    mat_bilayer_head = make_matte_material("GPCR_Bilayer_Head", PALETTE["pearl"], roughness=0.58, metallic=0.02)
    mat_tm_primary = make_matte_material("GPCR_TM_Primary", PALETTE["emerald"], roughness=0.46)
    mat_tm_alt = make_matte_material("GPCR_TM_Alt", PALETTE["deep_pine"], roughness=0.52)
    mat_ligand = make_matte_material("GPCR_Ligand", PALETTE["accent"], roughness=0.42, metallic=0.06)
    mat_pocket_ring = make_matte_material("GPCR_Pocket_Ring", PALETTE["terracotta"], roughness=0.48)
    mat_g_alpha = make_matte_material("GPCR_G_Alpha", PALETTE["amber"], roughness=0.46, metallic=0.06)
    mat_gtp = make_matte_material("GPCR_GTP_Bound", PALETTE["accent"], roughness=0.40, metallic=0.10)
    mat_g_beta = make_matte_material("GPCR_G_Beta", PALETTE["sage"], roughness=0.50)
    mat_g_gamma = make_matte_material("GPCR_G_Gamma", PALETTE["deep_pine"], roughness=0.52)

    # 1. Lipid_Bilayer: Semi-transparent cutaway phospholipid bilayer exposing the front of 7-TM bundle
    bm_mem = bmesh.new()
    inner_r = 0.72
    outer_r = 1.48
    z_bot, z_top = -0.32, 0.36
    arc_steps = 22
    ang_start = math.radians(-38.0)
    ang_end = math.radians(218.0)

    quad_rings: List[Tuple[bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert]] = []
    for i in range(arc_steps + 1):
        u = i / arc_steps
        ang = ang_start + u * (ang_end - ang_start)
        ca, sa = math.cos(ang), math.sin(ang)
        v_ib = bm_mem.verts.new((inner_r * ca, inner_r * sa, z_bot))
        v_ob = bm_mem.verts.new((outer_r * ca, outer_r * sa, z_bot))
        v_ot = bm_mem.verts.new((outer_r * ca, outer_r * sa, z_top))
        v_it = bm_mem.verts.new((inner_r * ca, inner_r * sa, z_top))
        quad_rings.append((v_ib, v_ob, v_ot, v_it))

    for i in range(arc_steps):
        a0, a1, a2, a3 = quad_rings[i]
        b0, b1, b2, b3 = quad_rings[i + 1]
        for verts in ((a0, b0, b1, a1), (a1, b1, b2, a2), (a2, b2, b3, a3), (a3, b3, b0, a0)):
            f = bm_mem.faces.new(verts)
            f.material_index = 0
    for cap_verts in (quad_rings[0], (quad_rings[-1][3], quad_rings[-1][2], quad_rings[-1][1], quad_rings[-1][0])):
        f = bm_mem.faces.new(cap_verts)
        f.material_index = 0

    # Hydrophilic phospholipid headgroups along upper/lower leaflets + cutaway acyl tails
    for i in range(0, arc_steps + 1, 2):
        u = i / arc_steps
        ang = ang_start + u * (ang_end - ang_start)
        for rad in (0.88, 1.18, 1.40):
            x, y = rad * math.cos(ang), rad * math.sin(ang)
            add_uv_sphere(bm_mem, Vector((x, y, z_top + 0.03)), radius=0.055, segments=7, rings=5, mat_idx=1)
            add_uv_sphere(bm_mem, Vector((x, y, z_bot - 0.03)), radius=0.055, segments=7, rings=5, mat_idx=1)
            # Show crisp fatty-acyl tail pairs along the two front cutaway edges
            if i in (0, arc_steps):
                add_cylinder_between(
                    bm_mem, Vector((x, y, z_top - 0.02)), Vector((x, y, 0.04)), r0=0.014, segments=6, mat_idx=1
                )
                add_cylinder_between(
                    bm_mem, Vector((x, y, z_bot + 0.02)), Vector((x, y, -0.04)), r0=0.014, segments=6, mat_idx=1
                )

    create_mesh_object("Lipid_Bilayer", bm_mem, [mat_bilayer_core, mat_bilayer_head])

    # 2. TM_Helices_7: 7 authentic tilted transmembrane alpha-helices + ECL/ICL loops + Helix 8
    bm_tm = bmesh.new()
    # (angle_deg, top_r, bot_r, z_top, z_bot, mat_idx) - TM6 swings outward intracellularly (active state!)
    tm_specs = [
        (-135.0, 0.56, 0.50, 0.62, -0.52, 0),  # TM1
        (-85.0, 0.44, 0.46, 0.58, -0.50, 1),   # TM2
        (-35.0, 0.42, 0.44, 0.64, -0.56, 0),   # TM3 (core conserved DRY motif)
        (18.0, 0.56, 0.50, 0.56, -0.48, 1),    # TM4
        (72.0, 0.48, 0.56, 0.62, -0.60, 0),    # TM5
        (128.0, 0.44, 0.68, 0.60, -0.62, 1),   # TM6 (signature outward swing opening G-alpha cavity!)
        (182.0, 0.46, 0.46, 0.62, -0.52, 0),   # TM7 (NPxxY motif)
    ]

    tm_ends: List[Tuple[Vector, Vector]] = []
    for ang_deg, r_top, r_bot, z_t, z_b, m_idx in tm_specs:
        ang = math.radians(ang_deg)
        p_top = Vector((r_top * math.cos(ang), r_top * math.sin(ang), z_t))
        p_bot = Vector((r_bot * math.cos(ang), r_bot * math.sin(ang), z_b))
        axis = (p_top - p_bot).normalized()
        ref = Vector((1.0, 0.0, 0.0)) if abs(axis.x) < 0.8 else Vector((0.0, 1.0, 0.0))
        u_vec = (ref - axis * axis.dot(ref)).normalized()
        v_vec = axis.cross(u_vec).normalized()

        # Right-handed alpha-helix coil along each TM axis
        pts: List[Vector] = []
        n_samp = 28
        turns = 3.2
        coil_r = 0.072
        for j in range(n_samp):
            t = j / (n_samp - 1)
            center = p_bot.lerp(p_top, t)
            phi = t * turns * 2.0 * math.pi
            pts.append(center + (u_vec * math.cos(phi) + v_vec * math.sin(phi)) * coil_r)
        add_tube_along_points(bm_tm, pts, radius=0.056, segments=7, cap_ends=True, mat_idx=m_idx)
        tm_ends.append((pts[0], pts[-1]))

    # Alternating Intracellular (ICL1-3) and Extracellular (ECL1-3) connecting loops
    for i in range(6):
        is_icl = (i % 2 == 0)  # TM1->TM2 bottom (ICL1), TM2->TM3 top (ECL1), etc.
        p0 = tm_ends[i][0] if is_icl else tm_ends[i][1]
        p1 = tm_ends[i + 1][0] if is_icl else tm_ends[i + 1][1]
        z_bump = -0.20 if is_icl else 0.24
        if i == 4:
            # Iconic extended ICL3 loop between TM5 & TM6 framing G-alpha docking
            z_bump = -0.28
        mid_xy = (p0 + p1) * 0.5
        out_dir = Vector((mid_xy.x, mid_xy.y, 0.0)).normalized() * 0.16
        loop_pts = sample_cubic_bezier(
            p0,
            p0 + out_dir + Vector((0.0, 0.0, z_bump)),
            p1 + out_dir + Vector((0.0, 0.0, z_bump)),
            p1,
            steps=8,
        )
        add_tube_along_points(bm_tm, loop_pts, radius=0.036, segments=6, cap_ends=True, mat_idx=i % 2)

    # Cytoplasmic amphipathic Helix 8 parallel to inner membrane leaflet from TM7 base
    h8_start = tm_ends[6][0]
    h8_end = h8_start + Vector((-0.44, -0.18, 0.06))
    add_capsule_between(bm_tm, h8_start, h8_end, radius=0.072, segments=8, mat_idx=0)
    create_mesh_object("TM_Helices_7", bm_tm, [mat_tm_primary, mat_tm_alt])

    # 3. Ligand_Pocket: Extracellular orthosteric agonist + crescent binding cradle atop TM3/5/6/7
    bm_lig = bmesh.new()
    # Pocket rim arcs signaling the orthosteric binding cleft
    cradle_pts: List[Vector] = []
    for k in range(15):
        a = math.radians(-120.0 + k * (240.0 / 14.0))
        cradle_pts.append(Vector((0.30 * math.cos(a), 0.30 * math.sin(a), 0.58 + 0.04 * math.sin(2.0 * a))))
    add_tube_along_points(bm_lig, cradle_pts, radius=0.034, segments=7, cap_ends=True, mat_idx=1)

    # Small-molecule agonist (catecholamine-style aromatic ring + polar sidechain dipping into pocket)
    ring_c = Vector((0.0, -0.02, 0.78))
    ring_pts: List[Vector] = []
    for k in range(6):
        a = k * (math.pi / 3.0)
        p = ring_c + Vector((0.15 * math.cos(a), 0.05 * math.sin(a), 0.14 * math.sin(a)))
        ring_pts.append(p)
        add_uv_sphere(bm_lig, p, radius=0.068, segments=8, rings=6, mat_idx=0)
    for k in range(6):
        add_cylinder_between(bm_lig, ring_pts[k], ring_pts[(k + 1) % 6], r0=0.030, segments=6, mat_idx=0)
    # Pharmacophore tail dipping down into TM3/TM5 pocket
    tail_mid = Vector((0.06, 0.02, 0.56))
    tail_end = Vector((-0.04, 0.04, 0.42))
    add_capsule_between(bm_lig, ring_pts[4], tail_mid, radius=0.042, segments=7, mat_idx=0)
    add_capsule_between(bm_lig, tail_mid, tail_end, radius=0.046, segments=7, mat_idx=0)
    add_uv_sphere(bm_lig, tail_end, radius=0.088, segments=9, rings=6, mat_idx=0)
    create_mesh_object("Ligand_Pocket", bm_lig, [mat_ligand, mat_pocket_ring])

    # 4. G_Alpha_Subunit: Ras-like GTPase domain + alpha-helical domain + alpha5 insertion helix + GTP
    bm_ga = bmesh.new()
    # Ras-like catalytic domain docked under receptor cavity
    add_uv_sphere(
        bm_ga, Vector((-0.14, -0.08, -0.96)), radius=0.38, segments=12, rings=9, scale=(1.12, 0.96, 0.90), mat_idx=0
    )
    # Alpha-helical domain (clamshell lobe swung open during GDP->GTP exchange)
    add_uv_sphere(
        bm_ga, Vector((-0.66, -0.18, -1.16)), radius=0.28, segments=11, rings=8, scale=(1.08, 0.88, 0.85), mat_idx=0
    )
    # Linker hinge between Ras & helical domains
    add_capsule_between(bm_ga, Vector((-0.38, -0.12, -1.04)), Vector((-0.52, -0.16, -1.10)), radius=0.10, segments=8, mat_idx=0)
    # Signature alpha5 C-terminal helix inserting straight into the GPCR intracellular cavity
    add_capsule_between(bm_ga, Vector((-0.06, -0.02, -0.72)), Vector((0.04, 0.02, -0.26)), radius=0.088, segments=8, mat_idx=0)
    # N-terminal alphaN helix bridging cleanly to G-beta propeller under inner membrane
    add_capsule_between(bm_ga, Vector((-0.14, -0.16, -0.78)), Vector((0.46, -0.18, -0.82)), radius=0.064, segments=7, mat_idx=0)
    # Bound GTP (guanosine + 3 phosphate beads nestled in nucleotide pocket)
    gtp_pts = [
        Vector((-0.36, -0.34, -0.94)),
        Vector((-0.44, -0.38, -1.01)),
        Vector((-0.52, -0.40, -1.06)),
    ]
    for idx, pt in enumerate(gtp_pts):
        add_uv_sphere(bm_ga, pt, radius=0.068 - 0.006 * idx, segments=8, rings=6, mat_idx=1)
    create_mesh_object("G_Alpha_Subunit", bm_ga, [mat_g_alpha, mat_gtp])

    # 5. G_BetaGamma_Dimer: Iconic 7-bladed WD40 beta-propeller + coiled-coil G-gamma lipid tether
    bm_gbg = bmesh.new()
    prop_center = Vector((0.68, -0.10, -1.02))
    prop_rot = Euler((0.45, -0.35, 0.2), "XYZ").to_matrix()
    # Central hub of WD40 propeller
    add_uv_sphere(bm_gbg, prop_center, radius=0.14, segments=9, rings=6, mat_idx=0)
    # 7 radial slanted WD40 blades
    for k in range(7):
        ang = 2.0 * math.pi * k / 7.0
        local_pos = Vector((0.26 * math.cos(ang), 0.26 * math.sin(ang), 0.0))
        world_pos = prop_center + (prop_rot @ local_pos)
        add_uv_sphere(
            bm_gbg,
            world_pos,
            radius=0.14,
            segments=9,
            rings=6,
            scale=(1.22, 0.62, 0.92),
            rot_euler=(0.45, -0.35, ang + 0.35),
            mat_idx=0,
        )
    # G-gamma subunit: curved helical ribbon hugging G-beta and extending prenylated membrane anchor upward
    gamma_pts = sample_cubic_bezier(
        prop_center + Vector((-0.26, -0.18, 0.14)),
        prop_center + Vector((0.18, -0.30, 0.22)),
        prop_center + Vector((0.42, -0.06, 0.36)),
        Vector((0.96, 0.06, -0.32)),
        steps=12,
    )
    add_tube_along_points(bm_gbg, gamma_pts, radius=0.056, segments=7, cap_ends=True, mat_idx=1)
    create_mesh_object("G_BetaGamma_Dimer", bm_gbg, [mat_g_beta, mat_g_gamma])

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_gpcr_complex.png", (0.5, -4.6, 0.5), (0.0, 0.0, -0.22))


# ---------------------------------------------------------------------------
# Model 3: Nucleosome Core Particle (Histone Octamer + 1.65-turn Left-Handed DNA + H1 + Epigenetic Tails)
# ---------------------------------------------------------------------------
def build_nucleosome(output_path: Path, preview_dir: Path | None = None) -> None:
    reset_scene()

    mat_h34 = make_matte_material("Nuc_Histone_H3H4", PALETTE["deep_pine"], roughness=0.56)
    mat_h2ab = make_matte_material("Nuc_Histone_H2AH2B", PALETTE["sage"], roughness=0.56)
    mat_dna_a = make_matte_material("Nuc_DNA_Strand_A", PALETTE["emerald"], roughness=0.46)
    mat_dna_b = make_matte_material("Nuc_DNA_Strand_B", PALETTE["stem_light"], roughness=0.48)
    mat_dna_bp = make_matte_material("Nuc_DNA_BasePairs", PALETTE["pearl"], roughness=0.52)
    mat_h1 = make_matte_material("Nuc_Linker_H1", PALETTE["amber"], roughness=0.45, metallic=0.05)
    mat_tail = make_matte_material("Nuc_Tail_Backbone", PALETTE["terracotta"], roughness=0.50)
    mat_ptm_act = make_matte_material("Nuc_PTM_Active", PALETTE["accent"], roughness=0.40, metallic=0.06)
    mat_ptm_rep = make_matte_material("Nuc_PTM_Repress", PALETTE["amber"], roughness=0.42, metallic=0.06)

    # 1. Histone_Octamer_Core: Flattened octamer disk snugly inside DNA superhelix (zero clipping!)
    bm_oct = bmesh.new()
    add_cylinder_between(
        bm_oct, Vector((0.0, 0.0, -0.32)), Vector((0.0, 0.0, 0.32)), r0=0.40, r1=0.40, segments=18, mat_idx=0
    )
    # 8 histone-fold globular subunits in two staggered tiers: (H3-H4)2 tetramer (deep_pine) + 2x(H2A-H2B) (sage)
    subunit_specs = [
        (-90.0, 0.16, 0),    # H3 (dyad upper)
        (90.0, 0.16, 0),     # H3' (back upper)
        (0.0, 0.16, 1),      # H2A (right upper)
        (180.0, 0.16, 1),    # H2B (left upper)
        (-45.0, -0.16, 1),   # H2B' (front-right lower)
        (45.0, -0.16, 0),    # H4 (back-right lower)
        (135.0, -0.16, 1),   # H2A' (back-left lower)
        (-135.0, -0.16, 0),  # H4' (front-left lower)
    ]
    for ang_deg, z_pos, m_idx in subunit_specs:
        ang = math.radians(ang_deg)
        pos = Vector((0.34 * math.cos(ang), 0.34 * math.sin(ang), z_pos))
        add_uv_sphere(
            bm_oct,
            pos,
            radius=0.25,
            segments=11,
            rings=8,
            scale=(1.06, 0.94, 0.86),
            rot_euler=(0.0, 0.0, ang),
            mat_idx=m_idx,
        )
    create_mesh_object("Histone_Octamer_Core", bm_oct, [mat_h34, mat_h2ab])

    # 2. DNA_Wrap_165: Authentic 1.65-turn (147 bp) LEFT-HANDED superhelix of right-handed B-DNA
    # Wrapping completely outside the octamer drum with twin entry/exit linker arms crossing at the front dyad (-Y).
    bm_dna = bmesh.new()
    super_r = 0.84
    turns_super = 1.65
    z_span = 0.64
    phi_mid = -math.pi * 0.5
    omega = turns_super * 2.0 * math.pi  # magnitude of left-handed sweep
    center_pts: List[Vector] = []

    # Entry linker arm (exiting tangentially forward-right from bottom-left end u=0)
    phi_start = phi_mid + 0.5 * omega
    p0_anchor = Vector((super_r * math.cos(phi_start), super_r * math.sin(phi_start), -0.5 * z_span))
    t0_in = Vector((super_r * math.sin(phi_start) * omega, -super_r * math.cos(phi_start) * omega, z_span)).normalized()
    n_arm = 12
    arm_len = 0.96
    for i in range(n_arm, 0, -1):
        u_a = i / n_arm
        s = u_a * arm_len
        # Gentle outward sweep past the front dyad so the twin linker arms form an iconic chromatosome stem
        center_pts.append(p0_anchor - t0_in * s + Vector((-0.06 * u_a, -0.05 * u_a, -0.05 * u_a)))

    # Core 147 bp left-handed superhelix (u from 0.0 to 1.0)
    n_core = 96
    for i in range(n_core + 1):
        u = i / n_core
        phi = phi_mid - (u - 0.5) * omega
        z = (u - 0.5) * z_span
        center_pts.append(Vector((super_r * math.cos(phi), super_r * math.sin(phi), z)))

    # Exit linker arm (exiting tangentially forward-left from top-right end u=1)
    phi_end = phi_mid - 0.5 * omega
    p1_anchor = center_pts[-1]
    t1_out = Vector((super_r * math.sin(phi_end) * omega, -super_r * math.cos(phi_end) * omega, z_span)).normalized()
    for i in range(1, n_arm + 1):
        u_a = i / n_arm
        s = u_a * arm_len
        center_pts.append(p1_anchor + t1_out * s + Vector((0.06 * u_a, -0.05 * u_a, 0.05 * u_a)))

    frames = compute_frames(center_pts)
    n_total = len(center_pts)
    dna_r = 0.072
    total_dna_turns = 16.5
    strand_offset = math.radians(142.0)

    strand_a_pts: List[Vector] = []
    strand_b_pts: List[Vector] = []
    for i, pt in enumerate(center_pts):
        u = i / (n_total - 1)
        th = u * total_dna_turns * 2.0 * math.pi
        _, n_vec, b_vec = frames[i]
        off_a = (n_vec * math.cos(th) + b_vec * math.sin(th)) * dna_r
        off_b = (n_vec * math.cos(th + strand_offset) + b_vec * math.sin(th + strand_offset)) * dna_r
        strand_a_pts.append(pt + off_a)
        strand_b_pts.append(pt + off_b)

    add_tube_along_points(bm_dna, strand_a_pts, radius=0.030, segments=6, cap_ends=True, mat_idx=0)
    add_tube_along_points(bm_dna, strand_b_pts, radius=0.030, segments=6, cap_ends=True, mat_idx=1)

    for i in range(2, n_total - 2, 3):
        add_cylinder_between(
            bm_dna, strand_a_pts[i], strand_b_pts[i], r0=0.018, r1=0.018, segments=5, cap_ends=True, mat_idx=2
        )

    create_mesh_object("DNA_Wrap_165", bm_dna, [mat_dna_a, mat_dna_b, mat_dna_bp])

    # 3. Linker_Histone_H1: Sculpted winged-helix 3-helix bundle wedged at the front dyad clamping both linker arms
    bm_h1 = bmesh.new()
    # Compact 3-helix winged-helix globular domain (authentic H1 fold, not an oversized sphere)
    add_capsule_between(bm_h1, Vector((-0.14, -1.04, -0.14)), Vector((-0.02, -0.96, 0.16)), radius=0.088, segments=8, mat_idx=0)
    add_capsule_between(bm_h1, Vector((0.14, -1.04, -0.14)), Vector((0.02, -0.96, 0.16)), radius=0.088, segments=8, mat_idx=0)
    add_capsule_between(bm_h1, Vector((-0.12, -0.94, 0.04)), Vector((0.12, -0.94, -0.06)), radius=0.082, segments=8, mat_idx=0)
    # Winged beta-hairpin clasp gripping the dyad DNA minor groove
    add_uv_sphere(
        bm_h1, Vector((0.0, -0.90, 0.02)), radius=0.12, segments=9, rings=6, scale=(1.25, 0.72, 1.05), mat_idx=0
    )
    # Positively charged C-terminal clamping tails tracing along entry & exit linker DNA arms
    ctd_left = sample_cubic_bezier(
        Vector((-0.08, -1.06, -0.12)),
        Vector((-0.24, -1.16, -0.24)),
        Vector((-0.34, -1.06, -0.34)),
        Vector((-0.36, -1.18, -0.40)),
        steps=8,
    )
    ctd_right = sample_cubic_bezier(
        Vector((0.08, -1.06, 0.12)),
        Vector((0.24, -1.16, 0.24)),
        Vector((0.34, -1.06, 0.34)),
        Vector((0.36, -1.18, 0.40)),
        steps=8,
    )
    add_tube_along_points(bm_h1, ctd_left, radius=0.036, segments=7, cap_ends=True, mat_idx=0)
    add_tube_along_points(bm_h1, ctd_right, radius=0.036, segments=7, cap_ends=True, mat_idx=0)
    create_mesh_object("Linker_Histone_H1", bm_h1, mat_h1)

    # 4. Epigenetic_Tails: 6 organically curved flexible N-terminal histone tails with PTM chemical marks
    # (H3K4me3 / H3K27ac active marks in carmine; H3K27me3 repressive marks in amber)
    bm_tails = bmesh.new()
    tail_specs = [
        # (start_deg, z0, z1, r_out, sweep_rad, lift_mid, ptm_mat)
        (-36.0, 0.06, 0.54, 1.24, 0.34, 0.18, 1),    # H3 N-tail #1 (H3K4me3 / H3K27ac)
        (-144.0, 0.06, 0.54, 1.24, -0.34, 0.18, 1),  # H3 N-tail #2 (H3K4me3)
        (28.0, 0.02, 0.50, 1.20, 0.30, 0.16, 2),     # H3K27me3 repressive tail #1
        (152.0, 0.02, 0.50, 1.20, -0.30, 0.16, 2),   # H3K27me3 repressive tail #2
        (-124.0, -0.22, -0.58, 1.18, -0.28, -0.14, 1), # H4 K16ac lower-left tail
        (-56.0, -0.22, -0.58, 1.18, 0.28, -0.14, 2),   # H2A/H4 lower-right tail
    ]

    for deg, z0, z1, r_out, sweep, lift_mid, ptm_mat in tail_specs:
        a0 = math.radians(deg)
        p0 = Vector((0.52 * math.cos(a0), 0.52 * math.sin(a0), z0))
        p1 = Vector((0.88 * math.cos(a0 - 0.25 * sweep), 0.88 * math.sin(a0 - 0.25 * sweep), z0 + lift_mid))
        p2 = Vector((1.14 * math.cos(a0 + 0.55 * sweep), 1.14 * math.sin(a0 + 0.55 * sweep), z1 - 0.08 * (1 if z1 > 0 else -1)))
        p3 = Vector((r_out * math.cos(a0 + sweep), r_out * math.sin(a0 + sweep), z1))
        t_pts = sample_cubic_bezier(p0, p1, p2, p3, steps=12)
        add_tube_along_points(bm_tails, t_pts, radius=0.030, segments=6, cap_ends=True, mat_idx=0)

        for pt, cluster_r in ((t_pts[7], 0.052), (t_pts[-1], 0.058)):
            add_uv_sphere(bm_tails, pt, radius=cluster_r, segments=8, rings=6, mat_idx=ptm_mat)
            for m in range(3):
                ma = m * (2.0 * math.pi / 3.0) + a0 + sweep
                sat = pt + Vector((cluster_r * 1.12 * math.cos(ma), cluster_r * 1.12 * math.sin(ma), 0.02))
                add_uv_sphere(bm_tails, sat, radius=cluster_r * 0.56, segments=6, rings=5, mat_idx=ptm_mat)

    create_mesh_object("Epigenetic_Tails", bm_tails, [mat_tail, mat_ptm_act, mat_ptm_rep])

    export_glb(output_path)
    if preview_dir:
        render_preview(preview_dir / "preview_3d_nucleosome.png", (0.75, -4.3, 1.55), (0.0, -0.1, 0.0))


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
    parser = argparse.ArgumentParser(description="Generate v3.4.0 matte-laboratory GLB biology models via Blender 5.3.0.")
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
            "ribosome_80s.glb",
            build_ribosome_80s,
            [
                "Subunit_60S",
                "Subunit_40S",
                "mRNA_Strand",
                "Site_A_tRNA",
                "Site_P_tRNA",
                "Site_E_tRNA",
                "Nascent_Peptide",
            ],
        ),
        (
            "gpcr_complex.glb",
            build_gpcr_complex,
            [
                "Lipid_Bilayer",
                "TM_Helices_7",
                "Ligand_Pocket",
                "G_Alpha_Subunit",
                "G_BetaGamma_Dimer",
            ],
        ),
        (
            "nucleosome.glb",
            build_nucleosome,
            [
                "Histone_Octamer_Core",
                "DNA_Wrap_165",
                "Linker_Histone_H1",
                "Epigenetic_Tails",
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
