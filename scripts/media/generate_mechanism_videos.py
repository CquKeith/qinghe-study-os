#!/usr/bin/env python3
"""
Botanical Precision scientific animation & product showcase generator for QingHe StudyOS v3.0.0.

Generates:
  1. Three 6-second 30fps (640x360) muted looping VP9 `.webm` mechanism micro-animations
     in `public/assets/media/`:
       - oxphos-proton-pump.webm    (node-bio-4: Oxidative phosphorylation proton pump & ATP synthase)
       - lac-operon-switch.webm     (node-bio-7: E. coli lac operon allolactose induction switch)
       - polar-double-integral.webm (node-m2-8: Polar double integral differential wedge dsigma = r dr dtheta)
  2. Optional ~30-second high-aesthetic product showcase video (`1280x720` H.264 `.mp4` +
     web-light `960x540` muted VP9 `public/assets/media/qinghe-showcase.webm`) composited
     from curated high-DPI application screenshots.

Usage:
  uv run --with pillow --with numpy python scripts/media/generate_mechanism_videos.py
  uv run --with pillow --with numpy python scripts/media/generate_mechanism_videos.py \
      --screenshots-dir /path/to/screenshots_root \
      --demo-output /path/to/qinghe-v30-demo.mp4
"""

from __future__ import annotations

import argparse
import glob
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


# ---------------------------------------------------------------------------
# Botanical Precision Color System (Light & Deep Forest Dark)
# ---------------------------------------------------------------------------
C_CANVAS = (247, 249, 247)      # #F7F9F7
C_SURFACE = (255, 255, 255)     # #FFFFFF
C_SUBTLE = (239, 244, 240)      # #EFF4F0
C_BORDER = (220, 229, 223)      # #DCE5DF
C_INK = (20, 36, 30)            # #14241E
C_INK_2 = (82, 102, 94)         # #52665E
C_INK_3 = (124, 143, 135)       # #7C8F87
C_EMERALD = (27, 127, 92)       # #1B7F5C
C_EMERALD_DARK = (21, 105, 75)  # #15694B
C_EMERALD_TINT = (231, 244, 238)# #E7F4EE
C_SAGE = (107, 174, 148)        # #6BAE94
C_DEEP_PINE = (47, 91, 79)      # #2F5B4F
C_AMBER = (217, 130, 43)        # #D9822B
C_AMBER_DARK = (176, 98, 22)    # #B06216
C_AMBER_TINT = (254, 246, 231)  # #FEF6E7
C_CRIMSON = (201, 74, 74)       # #C94A4A
C_CRIMSON_TINT = (252, 236, 236)# #FCECEC

# Deep Forest Dark palette for dark-mode showcase chapters & closing card
D_CANVAS = (13, 21, 18)         # #0D1512
D_SURFACE = (20, 32, 27)        # #14201B
D_BORDER = (39, 60, 51)         # #273C33
D_INK = (235, 243, 239)         # #EBF3EF
D_INK_2 = (166, 189, 178)       # #A6BDB2
D_EMERALD = (46, 168, 123)      # #2EA87B


# ---------------------------------------------------------------------------
# Font Discovery & Rich Scientific Typography Helpers (Zero Tofu Guarantee)
# ---------------------------------------------------------------------------
class FontKit:
    """Discovers clean system CJK + Latin + Monospace fonts and caches sized handles."""

    def __init__(self) -> None:
        self.cjk_path, self.idx_reg, self.idx_med, self.idx_semi = self._find_cjk_font()
        self.mono_path = self._find_first(
            [
                "/System/Library/Fonts/Menlo.ttc",
                "/System/Library/Fonts/Supplemental/Courier New.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
            ]
        )
        self.math_path = self._find_first(
            [
                "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
                "/Library/Fonts/Arial Unicode.ttf",
                "/System/Library/Fonts/Menlo.ttc",
            ]
        )
        self._cache: Dict[Tuple[str, int], ImageFont.FreeTypeFont] = {}

    @staticmethod
    def _find_first(paths: Sequence[str]) -> Optional[str]:
        for p in paths:
            if os.path.exists(p):
                return p
        return None

    @staticmethod
    def _find_cjk_font() -> Tuple[Optional[str], int, int, int]:
        # Prefer Apple PingFang SC (indices 3=Regular, 7=Medium, 11=Semibold on macOS)
        pf_candidates = sorted(
            glob.glob("/System/Library/AssetsV2/**/PingFang.ttc", recursive=True)
        )
        if os.path.exists("/System/Library/Fonts/PingFang.ttc"):
            pf_candidates.insert(0, "/System/Library/Fonts/PingFang.ttc")
        for pf in pf_candidates:
            try:
                f3 = ImageFont.truetype(pf, 20, index=3)
                if "SC" in f3.getname()[0]:
                    return (pf, 3, 7, 11)
            except Exception:
                pass
        # Fallback to Hiragino Sans GB (W3=0, W6=2) or STHeiti
        if os.path.exists("/System/Library/Fonts/Hiragino Sans GB.ttc"):
            return ("/System/Library/Fonts/Hiragino Sans GB.ttc", 0, 0, 2)
        if os.path.exists("/System/Library/Fonts/STHeiti Medium.ttc"):
            return ("/System/Library/Fonts/STHeiti Medium.ttc", 1, 1, 1)
        if os.path.exists("/System/Library/Fonts/Supplemental/Arial Unicode.ttf"):
            return ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf", 0, 0, 0)
        return (None, 0, 0, 0)

    def get(self, style: str, size: int) -> ImageFont.FreeTypeFont:
        key = (style, size)
        if key in self._cache:
            return self._cache[key]
        if style == "mono" and self.mono_path:
            font = ImageFont.truetype(self.mono_path, size, index=0)
        elif style == "math" and self.math_path:
            font = ImageFont.truetype(self.math_path, size, index=0)
        elif self.cjk_path:
            idx = {
                "regular": self.idx_reg,
                "medium": self.idx_med,
                "semibold": self.idx_semi,
            }.get(style, self.idx_reg)
            try:
                font = ImageFont.truetype(self.cjk_path, size, index=idx)
            except Exception:
                font = ImageFont.truetype(self.cjk_path, size, index=0)
        else:
            font = ImageFont.load_default()
        self._cache[key] = font
        return font


def parse_rich_tokens(text: str) -> List[Tuple[str, str]]:
    """
    Parse lightweight markup for crisp scientific labels:
      ^x or ^{xyz} -> superscript
      _x or _{xyz} -> subscript
      ∬            -> math-font token
    """
    tokens: List[Tuple[str, str]] = []
    i = 0
    n = len(text)
    buf: List[str] = []

    def flush() -> None:
        if buf:
            tokens.append(("norm", "".join(buf)))
            buf.clear()

    while i < n:
        ch = text[i]
        if ch in ("^", "_") and i + 1 < n:
            flush()
            kind = "sup" if ch == "^" else "sub"
            if text[i + 1] == "{":
                end = text.find("}", i + 2)
                if end != -1:
                    tokens.append((kind, text[i + 2 : end]))
                    i = end + 1
                    continue
            tokens.append((kind, text[i + 1]))
            i += 2
        elif ch == "\u222c":  # Double integral ∬
            flush()
            tokens.append(("math", ch))
            i += 1
        else:
            buf.append(ch)
            i += 1
    flush()
    return tokens


def measure_rich_text(fk: FontKit, text: str, style: str, size: int) -> Tuple[int, int]:
    tokens = parse_rich_tokens(text)
    f_norm = fk.get(style, size)
    f_script = fk.get(style, max(10, int(size * 0.68)))
    f_math = fk.get("math", int(size * 1.15))
    total_w = 0
    for kind, seg in tokens:
        f = f_norm if kind == "norm" else (f_math if kind == "math" else f_script)
        total_w += int(round(f.getlength(seg)))
    return (total_w, int(size * 1.25))


def draw_rich_text(
    draw: ImageDraw.ImageDraw,
    fk: FontKit,
    pos: Tuple[float, float],
    text: str,
    fill: Tuple[int, int, int],
    style: str = "regular",
    size: int = 24,
    anchor: str = "lt",
) -> None:
    """Draw text with true typographical superscripts/subscripts and zero glyph tofu."""
    w, h = measure_rich_text(fk, text, style, size)
    x, y = pos
    if anchor.startswith("m"):
        x -= w * 0.5
    elif anchor.startswith("r"):
        x -= w
    if anchor.endswith("m"):
        y -= h * 0.48
    elif anchor.endswith("b"):
        y -= h

    f_norm = fk.get(style, size)
    f_script = fk.get(style, max(10, int(size * 0.68)))
    f_math = fk.get("math", int(size * 1.15))

    cur_x = x
    for kind, seg in parse_rich_tokens(text):
        if kind == "norm":
            draw.text((cur_x, y), seg, fill=fill, font=f_norm)
            cur_x += f_norm.getlength(seg)
        elif kind == "sup":
            draw.text((cur_x, y - size * 0.14), seg, fill=fill, font=f_script)
            cur_x += f_script.getlength(seg)
        elif kind == "sub":
            draw.text((cur_x, y + size * 0.36), seg, fill=fill, font=f_script)
            cur_x += f_script.getlength(seg)
        elif kind == "math":
            draw.text((cur_x, y - size * 0.14), seg, fill=fill, font=f_math)
            cur_x += f_math.getlength(seg)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def clamp01(t: float) -> float:
    return max(0.0, min(1.0, t))


def smoothstep(t: float) -> float:
    t = clamp01(t)
    return t * t * (3.0 - 2.0 * t)


def lerp_color(c0: Tuple[int, int, int], c1: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    t = clamp01(t)
    return (
        int(round(c0[0] + (c1[0] - c0[0]) * t)),
        int(round(c0[1] + (c1[1] - c0[1]) * t)),
        int(round(c0[2] + (c1[2] - c0[2]) * t)),
    )


def draw_pill(
    draw: ImageDraw.ImageDraw,
    fk: FontKit,
    x: float,
    y: float,
    text: str,
    bg: Tuple[int, int, int],
    fg: Tuple[int, int, int],
    border: Optional[Tuple[int, int, int]] = None,
    size: int = 20,
    style: str = "medium",
    pad_x: int = 16,
    pad_y: int = 8,
    align: str = "left",
) -> Tuple[float, float, float, float]:
    tw, th = measure_rich_text(fk, text, style, size)
    pw = tw + pad_x * 2
    ph = th + pad_y * 2 - 4
    if align == "center":
        x0 = x - pw * 0.5
    elif align == "right":
        x0 = x - pw
    else:
        x0 = x
    y0 = y
    rect = (x0, y0, x0 + pw, y0 + ph)
    draw.rounded_rectangle(rect, radius=ph * 0.48, fill=bg, outline=border, width=2 if border else 0)
    draw_rich_text(draw, fk, (x0 + pw * 0.5, y0 + ph * 0.5), text, fill=fg, style=style, size=size, anchor="mm")
    return rect


def draw_botanical_bg(w: int, h: int, dark: bool = False) -> Image.Image:
    bg = D_CANVAS if dark else C_CANVAS
    dot = (28, 44, 37) if dark else (224, 233, 227)
    img = Image.new("RGB", (w, h), bg)
    draw = ImageDraw.Draw(img)
    step = 32
    for gx in range(24, w, step):
        for gy in range(24, h, step):
            draw.ellipse((gx - 1, gy - 1, gx + 1, gy + 1), fill=dot)
    return img


def draw_header_and_footer(
    draw: ImageDraw.ImageDraw,
    fk: FontKit,
    w: int,
    h: int,
    tag: str,
    title: str,
    right_badge: str,
    footer_text: str,
    right_bg: Tuple[int, int, int] = C_AMBER_TINT,
    right_fg: Tuple[int, int, int] = C_AMBER_DARK,
) -> None:
    # Header bar
    draw.rectangle((0, 0, w, 74), fill=C_SURFACE)
    draw.line((0, 74, w, 74), fill=C_BORDER, width=2)
    r_tag = draw_pill(draw, fk, 28, 18, tag, C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=19)
    draw_rich_text(draw, fk, (r_tag[2] + 18, 37), title, fill=C_INK, style="semibold", size=26, anchor="lm")
    if right_badge:
        draw_pill(draw, fk, w - 28, 18, right_badge, right_bg, right_fg, border=None, size=19, align="right")

    # Footer bar
    draw.rectangle((0, h - 58, w, h), fill=C_SURFACE)
    draw.line((0, h - 58, w, h - 58), fill=C_BORDER, width=2)
    draw_rich_text(draw, fk, (w * 0.5, h - 29), footer_text, fill=C_INK_2, style="medium", size=20, anchor="mm")


def draw_arrow(
    draw: ImageDraw.ImageDraw,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    color: Tuple[int, int, int],
    width: int = 4,
    head_len: float = 14.0,
) -> None:
    draw.line((p0, p1), fill=color, width=width)
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    dist = math.hypot(dx, dy)
    if dist < 1e-3:
        return
    ux, uy = dx / dist, dy / dist
    px, py = -uy, ux
    tip = p1
    left = (p1[0] - ux * head_len + px * head_len * 0.52, p1[1] - uy * head_len + py * head_len * 0.52)
    right = (p1[0] - ux * head_len - px * head_len * 0.52, p1[1] - uy * head_len - py * head_len * 0.52)
    draw.polygon([tip, left, right], fill=color)


def draw_leaf_emblem(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, dark: bool = False) -> None:
    bg = D_EMERALD if dark else C_EMERALD
    draw.rounded_rectangle((cx - r, cy - r, cx + r, cy + r), radius=r * 0.34, fill=bg)
    white = (247, 251, 248)
    # Crisp botanical seedling sprout (smooth curved stem + two tapered organic leaves)
    stem_w = max(3, int(r * 0.10))
    draw.line((cx, cy + r * 0.52, cx, cy - r * 0.24), fill=white, width=stem_w)
    # Left leaf (smooth rounded ellipse lobe)
    l_pts = [
        (cx - r * 0.02, cy + r * 0.04),
        (cx - r * 0.26, cy - r * 0.02),
        (cx - r * 0.44, cy - r * 0.20),
        (cx - r * 0.36, cy - r * 0.36),
        (cx - r * 0.14, cy - r * 0.26),
        (cx - r * 0.02, cy - r * 0.08),
    ]
    r_pts = [
        (cx + r * 0.02, cy - r * 0.06),
        (cx + r * 0.16, cy - r * 0.30),
        (cx + r * 0.38, cy - r * 0.42),
        (cx + r * 0.46, cy - r * 0.24),
        (cx + r * 0.26, cy - r * 0.08),
        (cx + r * 0.02, cy + r * 0.04),
    ]
    draw.polygon(l_pts, fill=white)
    draw.polygon(r_pts, fill=white)
    draw.ellipse((cx - stem_w * 0.6, cy + r * 0.48, cx + stem_w * 0.6, cy + r * 0.56), fill=white)


def find_ffmpeg(explicit: Optional[str] = None) -> str:
    if explicit and os.path.exists(explicit):
        return explicit
    found = shutil.which("ffmpeg")
    if found:
        return found
    for cand in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"):
        if os.path.exists(cand):
            return cand
    raise FileNotFoundError("ffmpeg binary not found in PATH or /opt/homebrew/bin/ffmpeg")


def open_webm_pipe(ffmpeg: str, out_path: Path, width: int, height: int, fps: int, bitrate: str) -> subprocess.Popen:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg,
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}",
        "-r", str(fps),
        "-i", "-",
        "-an",
        "-c:v", "libvpx-vp9",
        "-b:v", bitrate,
        "-maxrate", bitrate,
        "-bufsize", "800k",
        "-pix_fmt", "yuv420p",
        "-cpu-used", "2",
        "-row-mt", "1",
        "-deadline", "good",
        str(out_path),
    ]
    return subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


# ---------------------------------------------------------------------------
# Mechanism Animation 1: Oxidative Phosphorylation Proton Pump & ATP Synthase
# ---------------------------------------------------------------------------
def generate_oxphos_video(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720  # 2x supersampled render canvas
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    # Pre-render static backdrop
    base = draw_botanical_bg(w2, h2, dark=False)
    bd = ImageDraw.Draw(base)

    # IMS upper acidic compartment wash
    bd.rectangle((0, 74, w2, 286), fill=(252, 249, 242))
    # Matrix lower alkaline compartment wash
    bd.rectangle((0, 404, w2, h2 - 58), fill=C_CANVAS)

    # Inner mitochondrial membrane phospholipid bilayer
    bd.rectangle((0, 286, w2, 404), fill=(231, 240, 234))
    bd.line((0, 286, w2, 286), fill=(186, 206, 195), width=3)
    bd.line((0, 404, w2, 404), fill=(186, 206, 195), width=3)
    for mx in range(18, w2, 26):
        # Skip protein footprints so bilayer looks genuinely embedded
        if (115 <= mx <= 245) or (395 <= mx <= 525) or (650 <= mx <= 770) or (955 <= mx <= 1110):
            continue
        # Top & bottom phospholipid heads + tails
        bd.line((mx - 4, 300, mx - 4, 342), fill=(195, 212, 202), width=2)
        bd.line((mx + 4, 300, mx + 4, 342), fill=(195, 212, 202), width=2)
        bd.line((mx - 4, 348, mx - 4, 390), fill=(195, 212, 202), width=2)
        bd.line((mx + 4, 348, mx + 4, 390), fill=(195, 212, 202), width=2)
        bd.ellipse((mx - 9, 284, mx + 9, 302), fill=(154, 194, 174), outline=C_DEEP_PINE, width=1)
        bd.ellipse((mx - 9, 388, mx + 9, 406), fill=(154, 194, 174), outline=C_DEEP_PINE, width=1)

    # Compartment labels
    draw_pill(bd, fk, 28, 92, "膜间隙 IMS · 高 [H^+] · 低 pH", C_AMBER_TINT, C_AMBER_DARK, border=(238, 206, 162), size=19)
    draw_pill(bd, fk, 28, 600, "线粒体基质 Matrix · 低 [H^+] · 高 pH", C_SUBTLE, C_DEEP_PINE, border=C_BORDER, size=19)

    # Complex I (iconic L-shape; label placed cleanly in upper half above e- track!)
    bd.rounded_rectangle((122, 268, 240, 424), radius=24, fill=C_EMERALD, outline=C_DEEP_PINE, width=3)
    bd.rounded_rectangle((146, 386, 224, 488), radius=20, fill=C_EMERALD, outline=C_DEEP_PINE, width=3)
    draw_rich_text(bd, fk, (181, 314), "C-I", fill=C_SURFACE, style="semibold", size=26, anchor="mm")
    draw_rich_text(bd, fk, (185, 514), "NADH → NAD^+", fill=C_EMERALD_DARK, style="medium", size=20, anchor="mm")

    # Complex III (dimer)
    bd.rounded_rectangle((406, 266, 516, 428), radius=26, fill=C_DEEP_PINE, outline=C_INK, width=3)
    bd.line((461, 286, 461, 408), fill=(72, 126, 110), width=3)
    draw_rich_text(bd, fk, (461, 314), "C-III", fill=C_SURFACE, style="semibold", size=26, anchor="mm")

    # Complex IV (cytochrome c oxidase)
    bd.rounded_rectangle((658, 266, 764, 430), radius=26, fill=C_EMERALD_DARK, outline=C_INK, width=3)
    draw_rich_text(bd, fk, (711, 314), "C-IV", fill=C_SURFACE, style="semibold", size=26, anchor="mm")
    draw_rich_text(bd, fk, (711, 466), "1/2 O_2 + 2H^+ → H_2O", fill=C_DEEP_PINE, style="medium", size=19, anchor="mm")

    # Static peripheral stator arm of ATP Synthase (anchors F0 subunit-a to upper-right shoulder of F1,
    # keeping BOTH left ADP+Pi entry and right ATP exit at y=540 completely unobstructed!)
    bd.arc((1018, 312, 1142, 514), start=275, end=42, fill=C_CRIMSON, width=7)
    bd.rounded_rectangle((1076, 296, 1110, 394), radius=12, fill=C_CRIMSON, outline=(148, 45, 45), width=2)

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="南大生物学 · node-bio-4",
        title="氧化磷酸化 · 化学渗透质子泵",
        right_badge="H^+ 梯度 → F_0F_1 旋转合成 ATP",
        footer_text="电子经 I → CoQ → III → Cyt c → IV 传递并泵出 H^+ 建立 Δp   ·   H^+ 顺梯度经 F_0 回流驱动 ATP 合成",
    )

    # Electron path polyline waypoints (routed cleanly through lower bilayer y=366 below C-I/III/IV titles)
    e_path = [
        (185, 470),
        (185, 368),
        (320, 368),
        (461, 368),
        (586, 260),
        (711, 368),
        (711, 444),
    ]

    def sample_polyline(pts: Sequence[Tuple[float, float]], u: float) -> Tuple[float, float]:
        u = u % 1.0
        segs = [math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)]
        total = sum(segs)
        target = u * total
        acc = 0.0
        for i, L in enumerate(segs):
            if acc + L >= target or i == len(segs) - 1:
                t = (target - acc) / max(1e-6, L)
                return (lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t))
            acc += L
        return pts[-1]

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "400k")
    assert proc.stdin is not None

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames  # [0, 1) exact periodic loop
        img = base.copy()
        d = ImageDraw.Draw(img)

        # 1. Animated Δp proton motive force readout meter (top right)
        pulse = 0.5 + 0.5 * math.sin(phase * 2.0 * math.pi * 2.0)
        d.rounded_rectangle((792, 88, 1252, 166), radius=16, fill=C_SURFACE, outline=C_BORDER, width=2)
        draw_rich_text(d, fk, (812, 104), "跨膜质子动力势 Δp = Δψ - (2.3RT/F)ΔpH", fill=C_INK, style="medium", size=18)
        bar_w = int(380 * (0.78 + 0.14 * pulse))
        d.rounded_rectangle((812, 136, 1226, 152), radius=8, fill=C_SUBTLE)
        d.rounded_rectangle((812, 136, 812 + bar_w, 152), radius=8, fill=C_AMBER)

        # 2. Dashed electron transfer trajectory + shuttles CoQ & Cyt c
        for seg_i in range(len(e_path) - 1):
            p0, p1 = e_path[seg_i], e_path[seg_i + 1]
            d.line((p0, p1), fill=(235, 193, 140), width=4)

        # CoQ lipid-soluble shuttle oscillating smoothly between C-I and C-III
        coq_x = 324 + 22 * math.sin(phase * 2.0 * math.pi * 2.0)
        d.rounded_rectangle((coq_x - 36, 318, coq_x + 36, 356), radius=16, fill=C_AMBER, outline=C_AMBER_DARK, width=2)
        draw_rich_text(d, fk, (coq_x, 337), "CoQ", fill=C_SURFACE, style="semibold", size=19, anchor="mm")

        # Cyt c water-soluble shuttle gliding on IMS side between C-III and C-IV
        cyt_x = 586 + 22 * math.cos(phase * 2.0 * math.pi * 2.0)
        d.rounded_rectangle((cyt_x - 40, 224, cyt_x + 40, 262), radius=16, fill=C_SURFACE, outline=C_EMERALD, width=3)
        draw_rich_text(d, fk, (cyt_x, 243), "Cyt c", fill=C_EMERALD_DARK, style="semibold", size=19, anchor="mm")

        # 6 glowing amber e- particles cruising continuously along the ETC
        for k in range(6):
            ex, ey = sample_polyline(e_path, (phase * 1.0 + k / 6.0) % 1.0)
            d.ellipse((ex - 13, ey - 13, ex + 13, ey + 13), fill=C_AMBER_TINT, outline=C_AMBER, width=3)
            draw_rich_text(d, fk, (ex, ey), "e^-", fill=C_AMBER_DARK, style="semibold", size=15, anchor="mm")

        # 3. Proton pumping UP through C-I (4H+), C-III (4H+), C-IV (2H+)
        pumps = [(181, "4H^+"), (461, "4H^+"), (711, "2H^+")]
        for px, label in pumps:
            # Upward subtle guide arrow
            draw_arrow(d, (px, 260), (px, 198), color=(216, 146, 134), width=3, head_len=11)
            draw_rich_text(d, fk, (px + 42, 224), label, fill=C_CRIMSON, style="semibold", size=19, anchor="mm")
            # 2 rising proton beads per pump
            for j in range(2):
                u = (phase * 2.0 + j * 0.5 + px * 0.001) % 1.0
                py = lerp(438, 174, u)
                d.ellipse((px - 15, py - 15, px + 15, py + 15), fill=C_CRIMSON, outline=C_SURFACE, width=2)
                draw_rich_text(d, fk, (px, py), "H^+", fill=C_SURFACE, style="semibold", size=14, anchor="mm")

        # 4. Protons drifting rightward across IMS toward ATP Synthase F0 pore
        for k in range(5):
            u = (phase + k / 5.0) % 1.0
            hx = lerp(210, 1008, u)
            hy = 192 + 16 * math.sin(u * 4.0 * math.pi + k)
            d.ellipse((hx - 14, hy - 14, hx + 14, hy + 14), fill=C_CRIMSON, outline=C_SURFACE, width=2)
            draw_rich_text(d, fk, (hx, hy), "H^+", fill=C_SURFACE, style="semibold", size=13, anchor="mm")

        # 5. F0F1-ATP Synthase Complex V animated rotary motor!
        cx = 1020
        # F0 c-ring cylinder with rotating vertical subunit bands
        d.rounded_rectangle((cx - 56, 280, cx + 56, 412), radius=18, fill=C_DEEP_PINE, outline=C_INK, width=3)
        rot_angle = phase * 2.0 * math.pi * 2.0  # 2 full 360-deg turns per 6s loop
        for s in range(6):
            a = rot_angle + s * (math.pi / 3.0)
            if math.cos(a) > -0.15:
                sx = cx + math.sin(a) * 44
                d.line((sx, 288, sx, 404), fill=C_SAGE, width=4)
        draw_rich_text(d, fk, (cx, 346), "F_0", fill=C_SURFACE, style="semibold", size=24, anchor="mm")

        # Gamma central stalk (oscillating cam motion synced with rotation)
        cam_dx = 6.0 * math.sin(rot_angle)
        d.polygon(
            [
                (cx - 12, 410),
                (cx + 12, 410),
                (cx + 14 + cam_dx, 484),
                (cx - 14 + cam_dx, 484),
            ],
            fill=C_AMBER,
            outline=C_AMBER_DARK,
        )
        draw_rich_text(d, fk, (cx - 42, 444), "γ 轴旋转", fill=C_AMBER_DARK, style="medium", size=18, anchor="rm")

        # F1 alpha3/beta3 catalytic hexamer crown (rotating 6-lobe dial)
        f1_cy = 540
        for k in range(6):
            ang = rot_angle * 0.25 + k * (math.pi / 3.0)
            lx = cx + 44 * math.cos(ang)
            ly = f1_cy + 40 * math.sin(ang)
            lobe_fill = C_EMERALD if k % 2 == 0 else C_SAGE
            d.ellipse((lx - 28, ly - 28, lx + 28, ly + 28), fill=lobe_fill, outline=C_DEEP_PINE, width=2)
        d.ellipse((cx - 32, f1_cy - 32, cx + 32, f1_cy + 32), fill=C_SURFACE, outline=C_DEEP_PINE, width=3)
        # Rotating amber pointer inside F1 showing gamma cam rotation
        px_end = cx + 22 * math.cos(rot_angle)
        py_end = f1_cy + 22 * math.sin(rot_angle)
        draw_arrow(d, (cx, f1_cy), (px_end, py_end), color=C_AMBER, width=5, head_len=11)
        draw_rich_text(d, fk, (cx, f1_cy + 86), "F_0F_1-ATP 合酶 (C-V)", fill=C_INK, style="semibold", size=20, anchor="mm")

        # Protons flowing DOWN through F0 channel back to Matrix
        for j in range(3):
            u = (phase * 2.0 + j / 3.0) % 1.0
            hy = lerp(215, 456, u)
            hx = cx + 34 - 16 * smoothstep(u)
            d.ellipse((hx - 14, hy - 14, hx + 14, hy + 14), fill=C_CRIMSON, outline=C_SURFACE, width=2)
            draw_rich_text(d, fk, (hx, hy), "H^+", fill=C_SURFACE, style="semibold", size=13, anchor="mm")

        # ADP + Pi -> ATP synthesis reaction pulses around F1
        draw_rich_text(d, fk, (834, 540), "ADP + P_i", fill=C_INK_2, style="semibold", size=20, anchor="mm")
        draw_arrow(d, (894, 540), (944, 540), color=C_EMERALD, width=4, head_len=12)

        # Emerging glowing ATP badge synced with rotation (3 ATP bursts per loop, completely unobstructed on right!)
        atp_cycle = (phase * 3.0) % 1.0
        atp_x = lerp(1148, 1218, smoothstep(atp_cycle))
        atp_y = 540 - 14 * math.sin(atp_cycle * math.pi)
        draw_arrow(d, (1094, 540), (1126, 540), color=C_AMBER, width=4, head_len=12)
        atp_bg = lerp_color(C_AMBER, C_EMERALD, smoothstep(atp_cycle))
        draw_pill(d, fk, atp_x, atp_y - 20, "ATP", atp_bg, C_SURFACE, size=22, style="semibold", pad_x=18, pad_y=8, align="center")

        if preview_dir and frame_idx in (15, 90, 150):
            img.save(preview_dir / f"mech_oxphos_f{frame_idx:03d}.png")

        frame_small = img.resize((out_w, out_h), Image.Resampling.LANCZOS)
        proc.stdin.write(frame_small.tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


# ---------------------------------------------------------------------------
# Mechanism Animation 2: E. coli lac Operon Induction Switch
# ---------------------------------------------------------------------------
def generate_lac_operon_video(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    base = draw_botanical_bg(w2, h2, dark=False)
    bd = ImageDraw.Draw(base)

    # Central stage card
    bd.rounded_rectangle((36, 94, w2 - 36, h2 - 76), radius=24, fill=C_SURFACE, outline=C_BORDER, width=2)

    # DNA double-strand backbone bar
    dna_y = 358
    bd.line((68, dna_y - 4, w2 - 68, dna_y - 4), fill=C_DEEP_PINE, width=6)
    bd.line((68, dna_y + 4, w2 - 68, dna_y + 4), fill=C_SAGE, width=4)
    draw_rich_text(bd, fk, (64, dna_y - 34), "5'", fill=C_INK_3, style="mono", size=19, anchor="mm")
    draw_rich_text(bd, fk, (w2 - 64, dna_y - 34), "3'", fill=C_INK_3, style="mono", size=19, anchor="mm")

    # Operon gene blocks
    genes = [
        (96, 206, "lacI", "调节基因", C_DEEP_PINE, C_SURFACE),
        (264, 366, "P", "启动子", C_SAGE, C_SURFACE),
        (376, 496, "O", "操纵基因", C_AMBER, C_SURFACE),
        (534, 730, "lacZ", "β-半乳糖苷酶", C_EMERALD, C_SURFACE),
        (746, 942, "lacY", "半乳糖透性酶", (38, 146, 108), C_SURFACE),
        (958, 1154, "lacA", "转乙酰基酶", (62, 158, 122), C_SURFACE),
    ]
    for x0, x1, label, sub, fill, fg in genes:
        bd.rounded_rectangle((x0, dna_y - 26, x1, dna_y + 26), radius=12, fill=fill, outline=C_INK, width=2)
        draw_rich_text(bd, fk, ((x0 + x1) * 0.5, dna_y), label, fill=fg, style="semibold", size=24, anchor="mm")
        draw_rich_text(bd, fk, ((x0 + x1) * 0.5, dna_y + 46), sub, fill=C_INK_2, style="medium", size=17, anchor="mm")

    # Subtle regulatory arrow from lacI -> LacI repressor site
    bd.line((151, 326, 151, 212), fill=C_BORDER, width=3)
    draw_arrow(bd, (151, 212), (242, 212), color=C_INK_3, width=3, head_len=10)
    draw_rich_text(bd, fk, (196, 194), "表达阻遏蛋白", fill=C_INK_3, style="medium", size=16, anchor="mm")

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="南大生物学 · node-bio-7",
        title="大肠杆菌 lac 操纵子 · 诱导开关",
        right_badge="",
        footer_text="无乳糖时 LacI 结合 O 区阻断转录   ·   异乳糖结合 LacI 引发变构脱离，RNA Pol 转录 lacZ/Y/A",
    )

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "400k")
    assert proc.stdin is not None

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames
        img = base.copy()
        d = ImageDraw.Draw(img)

        # Phase state machine (100% smooth wrap back at phase 0.90..1.00)
        if phase < 0.28:
            state = 1
            badge_text = "状态 1 · 无乳糖：LacI 阻遏关闭 (OFF)"
            badge_bg, badge_fg = C_CRIMSON_TINT, C_CRIMSON
            inducer_prog = 0.0
            detach_prog = 0.0
            pol_prog = 0.0
            reset_fade = 0.0
        elif phase < 0.50:
            state = 2
            badge_text = "状态 2 · 异乳糖结合：LacI 变构脱离"
            badge_bg, badge_fg = C_AMBER_TINT, C_AMBER_DARK
            inducer_prog = smoothstep((phase - 0.28) / 0.11)
            detach_prog = smoothstep((phase - 0.37) / 0.13)
            pol_prog = 0.0
            reset_fade = 0.0
        elif phase < 0.88:
            state = 3
            badge_text = "状态 3 · 转录开启：合成多顺反子 mRNA"
            badge_bg, badge_fg = C_EMERALD_TINT, C_EMERALD_DARK
            inducer_prog = 1.0
            detach_prog = 1.0
            pol_prog = smoothstep((phase - 0.50) / 0.34)
            reset_fade = 0.0
        else:
            state = 4
            t_rst = smoothstep((phase - 0.88) / 0.12)
            badge_text = "循环复位 · 乳糖耗尽恢复阻遏"
            badge_bg, badge_fg = C_SUBTLE, C_DEEP_PINE
            inducer_prog = 1.0 - t_rst
            detach_prog = 1.0 - t_rst
            pol_prog = 1.0 - t_rst
            reset_fade = t_rst

        # Dynamic header status pill
        draw_pill(d, fk, w2 - 28, 18, badge_text, badge_bg, badge_fg, size=19, align="right")

        # 1. LacI Repressor Protein (clamped on O -> lifts & opens jaw when Allolactose binds!)
        laci_x = lerp(436, 488, detach_prog)
        laci_y = lerp(296, 174, detach_prog)
        jaw_spread = int(14 * detach_prog)
        laci_fill = lerp_color(C_CRIMSON, (186, 118, 92), detach_prog)
        # Sculpted C-clamp body with bottom operator-binding legs
        d.rounded_rectangle((laci_x - 68, laci_y - 42, laci_x + 68, laci_y + 14), radius=24, fill=laci_fill, outline=C_INK, width=2)
        d.rounded_rectangle((laci_x - 54 - jaw_spread, laci_y + 2, laci_x - 16 - jaw_spread, laci_y + 38), radius=10, fill=laci_fill, outline=C_INK, width=2)
        d.rounded_rectangle((laci_x + 16 + jaw_spread, laci_y + 2, laci_x + 54 + jaw_spread, laci_y + 38), radius=10, fill=laci_fill, outline=C_INK, width=2)
        draw_rich_text(d, fk, (laci_x, laci_y - 14), "LacI 阻遏蛋白", fill=C_SURFACE, style="semibold", size=19, anchor="mm")

        # Red transcription block indicator while clamped on Operator O
        if detach_prog < 0.35:
            d.line((368, 236, 368, 330), fill=C_CRIMSON, width=5)
            draw_pill(d, fk, 368, 194, "物理阻断", C_CRIMSON_TINT, C_CRIMSON, border=C_CRIMSON, size=16, pad_x=12, pad_y=5, align="center")

        # 2. Allolactose (异乳糖) Inducer Molecules docking cleanly on LacI's outer flanks (zero text overlap!)
        if inducer_prog > 0.02:
            for side in (-1, 1):
                start_x = 610 + side * 80
                start_y = 122
                dock_x = laci_x + side * 86
                dock_y = laci_y - 14
                ix = lerp(start_x, dock_x, inducer_prog)
                iy = lerp(start_y, dock_y, inducer_prog)
                pts_hex = [
                    (ix + 19 * math.cos(math.radians(a)), iy + 17 * math.sin(math.radians(a)))
                    for a in range(0, 360, 60)
                ]
                d.polygon(pts_hex, fill=C_AMBER, outline=C_AMBER_DARK)
                draw_rich_text(d, fk, (ix, iy), "异", fill=C_SURFACE, style="semibold", size=15, anchor="mm")
            if detach_prog > 0.45 and state in (2, 3):
                draw_pill(
                    d, fk, laci_x + 226, laci_y - 30,
                    "异乳糖结合 → 变构失活",
                    C_AMBER_TINT, C_AMBER_DARK, border=C_AMBER, size=17, pad_x=14, pad_y=6, align="center",
                )

        # 3. RNA Polymerase moving smoothly from P across O -> lacZ -> lacY -> lacA
        if state == 1:
            nudge = 8.0 * math.sin(phase * 2.0 * math.pi * 6.0)
            pol_x = 308 + max(0.0, nudge)
            pol_y = 290
        else:
            pol_x = lerp(308, 1138, pol_prog)
            pol_y = 290 if pol_prog < 0.05 else 302
        d.rounded_rectangle((pol_x - 54, pol_y - 30, pol_x + 54, pol_y + 28), radius=24, fill=C_EMERALD, outline=C_DEEP_PINE, width=3)
        draw_rich_text(d, fk, (pol_x, pol_y - 1), "RNA Pol", fill=C_SURFACE, style="semibold", size=20, anchor="mm")

        # 4. Growing polycistronic mRNA ribbon & enzyme outputs during Transcription ON
        if state == 3 and pol_prog > 0.14:
            mrna_start = 524
            mrna_end = max(mrna_start + 12, pol_x)
            mrna_y = 468
            pts_wave = []
            steps = max(4, int((mrna_end - mrna_start) / 10))
            for k in range(steps + 1):
                wx = lerp(mrna_start, mrna_end, k / steps)
                wy = mrna_y + 6.0 * math.sin(wx * 0.08 - phase * 18.0)
                pts_wave.append((wx, wy))
            d.line(pts_wave, fill=C_AMBER, width=6)
            draw_rich_text(d, fk, (mrna_start - 12, mrna_y), "多顺反子 mRNA 5'", fill=C_AMBER_DARK, style="semibold", size=18, anchor="rm")

            # Illuminate translated enzyme cards as RNA Pol passes each gene
            enzymes = [
                (0.28, 632, "LacZ 酶活跃", "水解乳糖 → 葡萄糖 + 半乳糖"),
                (0.56, 844, "LacY 透性酶", "加速胞外乳糖跨膜转运"),
                (0.80, 1056, "LacA 转乙酰酶", "半乳糖苷乙酰基转移"),
            ]
            for thresh, ex, title, desc in enzymes:
                if pol_prog >= thresh:
                    alpha_t = smoothstep((pol_prog - thresh) / 0.12)
                    bg_c = lerp_color(C_SUBTLE, C_EMERALD_TINT, alpha_t)
                    bd_c = lerp_color(C_BORDER, C_EMERALD, alpha_t)
                    d.rounded_rectangle((ex - 96, 514, ex + 96, 594), radius=14, fill=bg_c, outline=bd_c, width=2)
                    draw_rich_text(d, fk, (ex, 538), title, fill=C_EMERALD_DARK, style="semibold", size=19, anchor="mm")
                    draw_rich_text(d, fk, (ex, 570), desc, fill=C_INK_2, style="regular", size=14, anchor="mm")
        elif state in (1, 2):
            # Subtle muted placeholder explaining no mRNA yet
            d.rounded_rectangle((534, 494, 1154, 588), radius=16, fill=C_SUBTLE, outline=C_BORDER, width=2)
            msg = (
                "LacI 占据操纵基因 O，RNA 聚合酶无法前移 — 零 mRNA 合成"
                if state == 1
                else "异乳糖与 LacI 结合使其构象松弛，正在释放操纵基因 O 位点..."
            )
            draw_rich_text(d, fk, (844, 541), msg, fill=C_INK_2, style="medium", size=19, anchor="mm")

        # 5. Subtle phase timeline dots at bottom of card
        steps_ui = [(180, "1 阻遏关闭"), (420, "2 异乳糖诱导"), (660, "3 转录 lacZ/Y/A")]
        active_step = 0 if state == 1 else (1 if state == 2 else 2)
        for idx, (sx, slabel) in enumerate(steps_ui):
            is_act = idx == active_step
            dot_c = C_EMERALD if is_act else C_BORDER
            txt_c = C_INK if is_act else C_INK_3
            d.ellipse((sx - 8, 616 - 8, sx + 8, 616 + 8), fill=dot_c)
            draw_rich_text(d, fk, (sx + 16, 616), slabel, fill=txt_c, style="semibold" if is_act else "regular", size=17, anchor="lm")

        if preview_dir and frame_idx in (15, 72, 132):
            img.save(preview_dir / f"mech_lac_operon_f{frame_idx:03d}.png")

        frame_small = img.resize((out_w, out_h), Image.Resampling.LANCZOS)
        proc.stdin.write(frame_small.tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


# ---------------------------------------------------------------------------
# Mechanism Animation 3: Polar Double Integral dsigma = r dr dtheta
# ---------------------------------------------------------------------------
def generate_polar_integral_video(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    # Coordinate viewport parameters (r=2.0 grid ring fits 100% cleanly inside left card!)
    ox, oy = 326.0, 374.0
    scale = 124.0

    def polar_to_px(r: float, th: float) -> Tuple[float, float]:
        return (ox + r * scale * math.cos(th), oy - r * scale * math.sin(th))

    base = draw_botanical_bg(w2, h2, dark=False)
    bd = ImageDraw.Draw(base)

    # Left coordinate card
    bd.rounded_rectangle((32, 94, 764, 642), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)
    # Right analytical readout card
    bd.rounded_rectangle((788, 94, 1248, 642), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)

    # Polar concentric grid rings (r = 0.5, 1.0, 1.5, 2.0)
    for r_ring in (0.5, 1.0, 1.5, 2.0):
        rr = r_ring * scale
        bd.ellipse((ox - rr, oy - rr, ox + rr, oy + rr), outline=(228, 236, 231), width=2)
        if r_ring in (1.0, 2.0):
            draw_rich_text(bd, fk, (ox + rr + 6, oy + 14), f"{r_ring:.0f}", fill=C_INK_3, style="mono", size=16, anchor="lt")

    # Polar radial grid rays every 30 deg
    for deg in range(0, 360, 30):
        rad = math.radians(deg)
        p_end = polar_to_px(2.12, rad)
        # Clip cleanly inside left card
        px = max(54.0, min(742.0, p_end[0]))
        py = max(116.0, min(620.0, p_end[1]))
        bd.line((ox, oy, px, py), fill=(234, 240, 236), width=1)

    # Cartesian axes
    draw_arrow(bd, (62, oy), (740, oy), color=C_INK_3, width=3, head_len=12)
    draw_arrow(bd, (ox, 622), (ox, 114), color=C_INK_3, width=3, head_len=12)
    draw_rich_text(bd, fk, (734, oy + 24), "x", fill=C_INK_2, style="semibold", size=22, anchor="mm")
    draw_rich_text(bd, fk, (ox - 24, 124), "y", fill=C_INK_2, style="semibold", size=22, anchor="mm")
    draw_rich_text(bd, fk, (ox - 18, oy + 20), "O", fill=C_INK_2, style="mono", size=19, anchor="mm")

    # Precompute full cardioid curve r(theta) = 1 + cos(theta)
    cardioid_pts = [
        polar_to_px(1.0 + math.cos(math.radians(deg)), math.radians(deg))
        for deg in range(-180, 181, 2)
    ]
    bd.line(cardioid_pts, fill=C_EMERALD, width=4)
    draw_pill(bd, fk, 55, 112, "心形域 D : r(θ) = 1 + cos θ", C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=18)

    # Right panel static sections
    # Section 1: Formula box
    bd.rounded_rectangle((814, 118, 1222, 246), radius=16, fill=C_EMERALD_TINT, outline=(185, 222, 201), width=2)
    draw_rich_text(bd, fk, (834, 134), "极坐标面积微元与雅可比因子", fill=C_EMERALD_DARK, style="semibold", size=19)
    draw_rich_text(bd, fk, (836, 174), "dσ  =  r · dr · dθ", fill=C_INK, style="semibold", size=28)
    # Highlight 'r' pill callout
    draw_pill(bd, fk, 1204, 170, "J = r", C_AMBER, C_SURFACE, size=18, style="semibold", pad_x=12, pad_y=5, align="right")
    draw_rich_text(bd, fk, (836, 214), "∬_D f(r, θ) · r dr dθ", fill=C_DEEP_PINE, style="medium", size=22)

    # Section 3 static reminder box
    bd.rounded_rectangle((814, 538, 1222, 618), radius=14, fill=C_AMBER_TINT, outline=(238, 206, 162), width=2)
    draw_rich_text(bd, fk, (832, 554), "数二高频易错点", fill=C_AMBER_DARK, style="semibold", size=18)
    draw_rich_text(bd, fk, (832, 584), "扇环弧长 = r·dθ 随 r 线性增宽，切勿漏乘 r！", fill=C_INK, style="medium", size=16)

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="考研数学二 · node-m2-8",
        title="极坐标二重积分 · 面积微元 dσ = r dr dθ",
        right_badge="Jacobian 因子 J = r",
        footer_text="极坐标换元 x = r cos θ, y = r sin θ   ·   扇环微元近似矩形：dσ ≈ (弧长 r·dθ) × (径向厚度 dr)",
    )

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "400k")
    assert proc.stdin is not None

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames  # [0, 1)
        # Sweep theta smoothly from -150 deg -> +150 deg across 0..0.88, fade-reset 0.88..1.00
        if phase < 0.88:
            sweep_t = phase / 0.88
            fade = 1.0
        else:
            sweep_t = 1.0
            fade = 1.0 - smoothstep((phase - 0.88) / 0.12)

        th_min = math.radians(-150.0)
        th_max = math.radians(150.0)
        th_curr = lerp(th_min, th_max, sweep_t)
        r_bound = 1.0 + math.cos(th_curr)

        # Compose RGBA overlay for crisp translucent swept area & differential wedge
        img = base.copy().convert("RGBA")
        overlay = Image.new("RGBA", (w2, h2), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)

        # 1. Swept region D polygon from th_min to th_curr
        if sweep_t > 0.01:
            poly = [(ox, oy)]
            n_arc = max(4, int(120 * sweep_t))
            for k in range(n_arc + 1):
                a = lerp(th_min, th_curr, k / n_arc)
                poly.append(polar_to_px(1.0 + math.cos(a), a))
            od.polygon(poly, fill=(27, 127, 92, int(48 * fade)))

        # 2. Active polar ray & differential sector wedge dsigma = r dr dtheta
        dth = math.radians(16.0)
        dr = 0.24
        # Radial scan oscillates 3 times so student watches arc length r*dtheta widen with r!
        r_osc = 0.5 - 0.5 * math.cos(phase * 2.0 * math.pi * 3.0)
        r_inner = max(0.18, lerp(0.22, max(0.28, r_bound - dr - 0.04), r_osc))
        r_outer = min(r_bound, r_inner + dr)
        r_mid = 0.5 * (r_inner + r_outer)

        # Active radial ray
        p_bound = polar_to_px(r_bound, th_curr)
        od.line((ox, oy, p_bound[0], p_bound[1]), fill=(27, 127, 92, int(210 * fade)), width=3)

        # Differential wedge polygon (4-sided curved polar sector!)
        wedge_pts = []
        th0, th1 = th_curr - dth * 0.5, th_curr + dth * 0.5
        for k in range(9):
            a = lerp(th0, th1, k / 8.0)
            wedge_pts.append(polar_to_px(r_inner, a))
        for k in range(9):
            a = lerp(th1, th0, k / 8.0)
            wedge_pts.append(polar_to_px(r_outer, a))

        od.polygon(wedge_pts, fill=(217, 130, 43, int(175 * fade)), outline=(176, 98, 22, int(255 * fade)))
        # Bold amber border on outer arc (emphasizing arc length r * dtheta!)
        outer_arc = [polar_to_px(r_outer, lerp(th0, th1, k / 8.0)) for k in range(9)]
        od.line(outer_arc, fill=(201, 74, 74, int(255 * fade)), width=5)

        # Angle arc at origin
        arc_r = 46
        deg_curr = math.degrees(th_curr)
        # PIL angles are clockwise from 3 o'clock -> negate math angle
        a_start = min(0.0, -deg_curr)
        a_end = max(0.0, -deg_curr)
        od.arc((ox - arc_r, oy - arc_r, ox + arc_r, oy + arc_r), start=a_start, end=a_end, fill=(217, 130, 43, int(230 * fade)), width=4)

        img = Image.alpha_composite(img, overlay).convert("RGB")
        d = ImageDraw.Draw(img)

        # Re-draw crisp cardioid boundary above translucent fill
        d.line(cardioid_pts, fill=C_EMERALD, width=4)
        d.ellipse((p_bound[0] - 6, p_bound[1] - 6, p_bound[0] + 6, p_bound[1] + 6), fill=C_EMERALD, outline=C_SURFACE, width=2)

        # Wedge floating callout badge (placed safely outside outer arc)
        lbl_pt = polar_to_px(min(2.38, r_outer + 0.56), th_curr)
        lx = max(125.0, min(674.0, lbl_pt[0]))
        ly = max(145.0, min(604.0, lbl_pt[1]))
        draw_pill(d, fk, lx, ly - 18, "dσ = r·dr·dθ", C_AMBER_TINT, C_AMBER_DARK, border=C_AMBER, size=17, style="semibold", pad_x=11, pad_y=4, align="center")

        # Right panel live tabular readouts
        d.rounded_rectangle((814, 266, 1222, 520), radius=16, fill=C_SUBTLE, outline=C_BORDER, width=2)
        draw_rich_text(d, fk, (834, 282), "实时极坐标微元扫掠读数", fill=C_INK, style="semibold", size=19)

        # Row 1: theta & r(theta)
        draw_rich_text(d, fk, (834, 322), "极角 θ", fill=C_INK_2, style="medium", size=18)
        draw_rich_text(d, fk, (1202, 322), f"{deg_curr:+6.1f}°  ({th_curr:+.2f} rad)", fill=C_INK, style="mono", size=18, anchor="rt")

        draw_rich_text(d, fk, (834, 356), "边界 r(θ) = 1+cos θ", fill=C_INK_2, style="medium", size=18)
        draw_rich_text(d, fk, (1202, 356), f"{r_bound:5.2f}", fill=C_EMERALD_DARK, style="mono", size=19, anchor="rt")

        draw_rich_text(d, fk, (834, 390), "微元半径 r", fill=C_INK_2, style="medium", size=18)
        draw_rich_text(d, fk, (1202, 390), f"{r_mid:5.2f}", fill=C_AMBER_DARK, style="mono", size=19, anchor="rt")

        # Visual proportional bar proving arc length r*dtheta grows linearly with r!
        draw_rich_text(d, fk, (834, 424), "弧长 r·dθ ∝ r", fill=C_CRIMSON, style="semibold", size=17)
        arc_bar_w = int(210 * clamp01(r_mid / 2.0))
        d.rounded_rectangle((992, 428, 1202, 444), radius=7, fill=C_SURFACE, outline=C_BORDER, width=1)
        d.rounded_rectangle((992, 428, 992 + max(10, arc_bar_w), 444), radius=7, fill=C_CRIMSON)

        # Cumulative integral progress toward exact cardioid area 3pi/2 = 4.712
        # Integral of 0.5*(1+cos t)^2 dt from th_min to th_curr
        def cardioid_area_antideriv(t: float) -> float:
            return 0.5 * (1.5 * t + 2.0 * math.sin(t) + 0.25 * math.sin(2.0 * t))

        area_total = 1.5 * math.pi
        area_curr = max(0.0, cardioid_area_antideriv(th_curr) - cardioid_area_antideriv(th_min)) * fade
        area_ratio = clamp01(area_curr / area_total)
        draw_rich_text(d, fk, (834, 464), "累积面积 ∬_D r dr dθ", fill=C_DEEP_PINE, style="semibold", size=17)
        draw_rich_text(d, fk, (1202, 464), f"{area_curr:.2f} / 3π/2", fill=C_EMERALD_DARK, style="mono", size=17, anchor="rt")
        d.rounded_rectangle((834, 494, 1202, 508), radius=7, fill=C_SURFACE, outline=C_BORDER, width=1)
        d.rounded_rectangle((834, 494, 834 + max(8, int(368 * area_ratio)), 508), radius=7, fill=C_EMERALD)

        if preview_dir and frame_idx in (30, 88, 140):
            img.save(preview_dir / f"mech_polar_f{frame_idx:03d}.png")

        frame_small = img.resize((out_w, out_h), Image.Resampling.LANCZOS)
        proc.stdin.write(frame_small.tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


# ---------------------------------------------------------------------------
# Product Showcase (~30s, 1280x720 H.264 MP4 + <=2.2MB Web-Light VP9 WebM)
# ---------------------------------------------------------------------------
def build_title_slide(fk: FontKit, w: int, h: int, closing: bool = False) -> Image.Image:
    dark = closing
    img = draw_botanical_bg(w, h, dark=dark)
    d = ImageDraw.Draw(img)

    # Subtle botanical geometric laboratory frame
    border = D_BORDER if dark else C_BORDER
    accent = D_EMERALD if dark else C_EMERALD
    ink = D_INK if dark else C_INK
    ink2 = D_INK_2 if dark else C_INK_2
    surface = D_SURFACE if dark else C_SURFACE

    d.rounded_rectangle((44, 44, w - 44, h - 44), radius=28, outline=border, width=2)
    # Decorative botanical corner marks
    for cx, cy, sx, sy in [(68, 68, 1, 1), (w - 68, 68, -1, 1), (68, h - 68, 1, -1), (w - 68, h - 68, -1, -1)]:
        d.line((cx, cy, cx + sx * 28, cy), fill=accent, width=3)
        d.line((cx, cy, cx, cy + sy * 28), fill=accent, width=3)

    # Central emblem
    draw_leaf_emblem(d, w * 0.5, 196, 46, dark=dark)

    if not closing:
        draw_pill(
            d, fk, w * 0.5, 266,
            "v3.0.0 · LOCAL-FIRST · MACOS / WIN11 / WEB",
            C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=18, style="mono", pad_x=18, pad_y=7, align="center",
        )
        draw_rich_text(d, fk, (w * 0.5, 358), "青禾学律 · QingHe StudyOS", fill=ink, style="semibold", size=54, anchor="mm")
        draw_rich_text(
            d, fk, (w * 0.5, 428),
            "面向 2028 考研的本地优先自律与科学备考工作台",
            fill=ink2, style="medium", size=26, anchor="mm",
        )
        # 4-subject capability pills distributed with mathematically equal gaps
        pills = ["考研数学二 · 3D 积分实验室", "南大生物学 · 代谢仿真与 3D 分子", "考研英语一 · FSRS 拼写默写", "500 分四科全真模考"]
        gap = 18
        widths = [measure_rich_text(fk, t, "medium", 17)[0] + 32 for t in pills]
        total_w = sum(widths) + gap * (len(pills) - 1)
        cur_x = (w - total_w) * 0.5
        for pw, text in zip(widths, pills):
            draw_pill(d, fk, cur_x, 508, text, surface, C_DEEP_PINE, border=C_BORDER, size=17, style="medium", pad_x=16, pad_y=8, align="left")
            cur_x += pw + gap
        draw_rich_text(
            d, fk, (w * 0.5, 616),
            "Botanical Precision Light  &  Deep Forest Dark  ·  零云端强制依赖",
            fill=C_INK_3, style="regular", size=18, anchor="mm",
        )
    else:
        draw_pill(
            d, fk, w * 0.5, 266,
            "OPEN & LOCAL-FIRST STUDY WORKBENCH",
            (25, 44, 36), D_EMERALD, border=D_BORDER, size=18, style="mono", pad_x=18, pad_y=7, align="center",
        )
        draw_rich_text(d, fk, (w * 0.5, 360), "青禾学律 · QingHe StudyOS v3.0.0", fill=ink, style="semibold", size=50, anchor="mm")
        draw_rich_text(
            d, fk, (w * 0.5, 430),
            "100% 本地数据自持  ·  3D 分子与数学可视化  ·  三端一致体验",
            fill=ink2, style="medium", size=24, anchor="mm",
        )
        platforms = ["macOS Apple Silicon", "Windows 11 x64", "Web PWA 离线版"]
        for px, label in zip([380, 640, 900], platforms):
            draw_pill(d, fk, px, 502, label, surface, D_INK, border=D_BORDER, size=19, style="medium", pad_x=22, pad_y=9, align="center")
        draw_rich_text(
            d, fk, (w * 0.5, 608),
            "学必有测 · 测必闭环 · 稳步奔赴 2028 南京大学生物学",
            fill=D_EMERALD, style="medium", size=20, anchor="mm",
        )

    return img


def make_rounded_mask(w: int, h: int, radius: int) -> Image.Image:
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    return mask


def render_screenshot_frame(
    shot: Image.Image,
    backdrop: Image.Image,
    mask: Image.Image,
    fk: FontKit,
    t: float,
    chapter_tag: str,
    chapter_title: str,
    chapter_sub: str,
    dark: bool,
    zoom_start: float = 1.00,
    zoom_end: float = 1.055,
    focus_xy: Tuple[float, float] = (0.52, 0.48),
) -> Image.Image:
    w, h = backdrop.size
    frame_w, frame_h = 1044, 652  # Exact 16:10 Retina ratio matching 2880x1800
    fx0 = (w - frame_w) // 2
    fy0 = 26

    # Smooth Ken Burns gentle zoom toward focal region
    ease_t = smoothstep(t)
    z = lerp(zoom_start, zoom_end, ease_t)
    sw, sh = shot.size
    crop_w = sw / z
    crop_h = sh / z
    cx = lerp(sw * 0.5, sw * focus_xy[0], ease_t)
    cy = lerp(sh * 0.5, sh * focus_xy[1], ease_t)
    x0 = max(0.0, min(sw - crop_w, cx - crop_w * 0.5))
    y0 = max(0.0, min(sh - crop_h, cy - crop_h * 0.5))

    cropped = shot.crop((x0, y0, x0 + crop_w, y0 + crop_h)).resize((frame_w, frame_h), Image.Resampling.BILINEAR)

    canvas = backdrop.copy()
    canvas.paste(cropped, (fx0, fy0), mask)

    d = ImageDraw.Draw(canvas)
    border_c = D_BORDER if dark else C_BORDER
    d.rounded_rectangle((fx0, fy0, fx0 + frame_w, fy0 + frame_h), radius=18, outline=border_c, width=2)

    # Crisp floating Botanical caption card at bottom-left
    cap_bg = (20, 32, 27) if dark else (255, 255, 255)
    cap_bd = D_EMERALD if dark else C_EMERALD
    cap_ink = D_INK if dark else C_INK
    cap_sub = D_INK_2 if dark else C_INK_2
    tag_bg = (27, 50, 40) if dark else C_EMERALD_TINT
    tag_fg = D_EMERALD if dark else C_EMERALD_DARK

    cx0, cy0, cx1, cy1 = 44, h - 118, 696, h - 22
    d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=18, fill=cap_bg, outline=cap_bd, width=2)
    r_tag = draw_pill(d, fk, cx0 + 18, cy0 + 14, chapter_tag, tag_bg, tag_fg, size=16, style="mono", pad_x=12, pad_y=4)
    draw_rich_text(d, fk, (r_tag[2] + 12, cy0 + 28), chapter_title, fill=cap_ink, style="semibold", size=22, anchor="lm")
    draw_rich_text(d, fk, (cx0 + 18, cy0 + 68), chapter_sub, fill=cap_sub, style="regular", size=17, anchor="lm")

    # Subtle bottom-right chapter progress dot bar
    prog_bg = (27, 43, 36) if dark else C_SUBTLE
    d.rounded_rectangle((w - 190, h - 42, w - 44, h - 28), radius=7, fill=prog_bg, outline=border_c, width=1)
    d.rounded_rectangle((w - 190, h - 42, w - 190 + max(10, int(146 * t)), h - 28), radius=7, fill=cap_bd)

    return canvas


def generate_showcase_videos(
    ffmpeg: str,
    fk: FontKit,
    screenshots_root: Path,
    demo_mp4_path: Path,
    showcase_webm_path: Path,
    preview_dir: Optional[Path] = None,
) -> None:
    w, h, fps = 1280, 720, 30
    web_w, web_h = 960, 540

    # Curated 30.0-second storyboard (900 frames exact)
    storyboard = [
        {"kind": "title", "dur": 3.2, "dark": False},
        {
            "kind": "shot",
            "dur": 3.8,
            "file": "screenshots-v29/04-v29-botanical-greenhouse-dashboard.png",
            "tag": "01 · GREENHOUSE",
            "title": "今日督学与 6 阶拟南芥植物温室",
            "sub": "真实专注时长与 FSRS 复盘驱动萌发至结荚上岸 · 支持 3D 生态缸",
            "dark": False,
            "focus": (0.56, 0.62),
        },
        {
            "kind": "shot",
            "dur": 3.8,
            "file": "screenshots-v29/01-v29-bio-pathway-sim.png",
            "tag": "02 · NJU BIO LAB",
            "title": "细胞能量代谢微扰仿真实验室",
            "sub": "8 种经典生化抑制剂实时重算通量与南大高频压轴考点",
            "dark": False,
            "focus": (0.52, 0.50),
        },
        {
            "kind": "shot",
            "dur": 3.8,
            "file": "screenshots-v27/03-v27-feynman-streaming.png",
            "tag": "03 · AI FEYNMAN",
            "title": "费曼流式苏格拉底导师与 KaTeX 严谨推导",
            "sub": "多轮追问拆解数学二易错陷阱 · 一键存入笔记与 FSRS 闪卡",
            "dark": False,
            "focus": (0.50, 0.44),
        },
        {
            "kind": "shot",
            "dur": 3.8,
            "file": "screenshots-v28/02-v28-flashcards-spelling-import.png",
            "tag": "04 · FSRS STUDIO",
            "title": "FSRS 记忆曲线 · 逐字母拼写默写",
            "sub": "支持 Anki .apkg 批量导入 · 真题熟词僻义听背与盲拼比对",
            "dark": False,
            "focus": (0.48, 0.56),
        },
        {
            "kind": "shot",
            "dur": 3.8,
            "file": "screenshots-v29/03-v29-four-subject-mock-500.png",
            "tag": "05 · 500PT MOCK",
            "title": "两天四科全真模考与 500 分南大录线雷达",
            "sub": "180 分钟考场倒计时 · 自动测算 10 小时最高 ROI 提分科目",
            "dark": False,
            "focus": (0.56, 0.58),
        },
        {
            "kind": "shot",
            "dur": 3.6,
            "file": "screenshots-v28/04-v28-analytics-dna-dark.png",
            "tag": "06 · MISTAKE DNA",
            "title": "深林护眼暗色 · 5 维错题基因图谱",
            "sub": "自动聚类记忆遗忘与概念盲区 · 一键生成 15 分钟外科手术卷",
            "dark": True,
            "focus": (0.52, 0.48),
        },
        {
            "kind": "shot",
            "dur": 3.2,
            "file": "screenshots-v29/05-v29-bio-pathway-dark.png",
            "tag": "07 · DARK PARITY",
            "title": "双主题一致美学 · 3D 与微动画省电引擎",
            "sub": "Blender 实验室模型 + 后台自动降帧省电 · 离线完整可用",
            "dark": True,
            "focus": (0.54, 0.50),
        },
        {"kind": "closing", "dur": 3.0, "dark": True},
    ]

    # Crossfade overlap duration (0.40s = 12 frames between consecutive segments -> net 30.0s exact)
    xfade_frames = 12
    # Adjust durations so exact net frames = sum(seg_frames) - (len-1)*xfade_frames = 900 (30.0s)
    seg_frames = [int(round(s["dur"] * fps)) for s in storyboard]
    total_raw = sum(seg_frames) - (len(storyboard) - 1) * xfade_frames
    # Fine-tune closing slide so total duration is exactly 900 frames (30.00s)
    seg_frames[-1] += 900 - total_raw
    total_frames = sum(seg_frames) - (len(storyboard) - 1) * xfade_frames

    # Pre-load & downscale Retina screenshots to ~1500px wide for ultra-fast smooth Ken Burns
    loaded_shots: Dict[str, Image.Image] = {}
    for seg in storyboard:
        if seg["kind"] == "shot":
            rel = seg["file"]
            p = screenshots_root / rel
            if not p.exists():
                raise FileNotFoundError(f"Required showcase screenshot missing: {p}")
            im = Image.open(p).convert("RGB")
            loaded_shots[rel] = im.resize((1440, 900), Image.Resampling.LANCZOS)

    # Pre-render backdrops & drop-shadow frames
    light_bg = draw_botanical_bg(w, h, dark=False)
    dark_bg = draw_botanical_bg(w, h, dark=True)
    # Soft drop shadow under rounded screenshot window
    for bg_img, shadow_alpha in ((light_bg, 38), (dark_bg, 95)):
        sh_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh_layer)
        fx0 = (w - 1044) // 2
        sd.rounded_rectangle((fx0 - 4, 34, fx0 + 1048, 26 + 662), radius=22, fill=(10, 22, 17, shadow_alpha))
        sh_layer = sh_layer.filter(ImageFilter.GaussianBlur(radius=14))
        bg_rgba = bg_img.convert("RGBA")
        bg_img.paste(Image.alpha_composite(bg_rgba, sh_layer).convert("RGB"))

    frame_mask = make_rounded_mask(1044, 652, radius=18)
    title_slide = build_title_slide(fk, w, h, closing=False)
    closing_slide = build_title_slide(fk, w, h, closing=True)

    # Compute start/end timeline ranges for every segment
    ranges: List[Tuple[int, int, int]] = []  # (seg_idx, start_f, end_f)
    cursor = 0
    for idx, dur_f in enumerate(seg_frames):
        ranges.append((idx, cursor, cursor + dur_f))
        cursor += dur_f - xfade_frames

    def render_seg_at(seg_idx: int, local_f: int) -> Image.Image:
        seg = storyboard[seg_idx]
        t = clamp01(local_f / max(1, seg_frames[seg_idx] - 1))
        if seg["kind"] == "title":
            return title_slide
        if seg["kind"] == "closing":
            return closing_slide
        return render_screenshot_frame(
            shot=loaded_shots[seg["file"]],
            backdrop=dark_bg if seg["dark"] else light_bg,
            mask=frame_mask,
            fk=fk,
            t=t,
            chapter_tag=seg["tag"],
            chapter_title=seg["title"],
            chapter_sub=seg["sub"],
            dark=seg["dark"],
            focus_xy=seg["focus"],
        )

    demo_mp4_path.parent.mkdir(parents=True, exist_ok=True)
    showcase_webm_path.parent.mkdir(parents=True, exist_ok=True)

    # Launch two parallel ffmpeg pipes (1280x720 H.264 MP4 + 960x540 <=2.2MB VP9 WebM)
    cmd_mp4 = [
        ffmpeg, "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-an",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(demo_mp4_path),
    ]
    cmd_webm = [
        ffmpeg, "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-an",
        "-vf", f"scale={web_w}:{web_h}:flags=lanczos",
        "-c:v", "libvpx-vp9", "-b:v", "420k", "-maxrate", "560k", "-bufsize", "840k",
        "-pix_fmt", "yuv420p", "-cpu-used", "2", "-row-mt", "1", "-deadline", "good",
        str(showcase_webm_path),
    ]

    p_mp4 = subprocess.Popen(cmd_mp4, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    p_webm = subprocess.Popen(cmd_webm, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    assert p_mp4.stdin is not None and p_webm.stdin is not None

    preview_frames = {15, 140, 260, 380, 500, 620, 730, 815, 880}

    for f in range(total_frames):
        active = [(idx, f - st) for idx, st, en in ranges if st <= f < en]
        if len(active) == 1:
            img = render_seg_at(active[0][0], active[0][1])
        else:
            # Smooth cosine-eased crossfade between outgoing & incoming segment
            (idx_a, loc_a), (idx_b, loc_b) = active[0], active[1]
            alpha = smoothstep(loc_b / max(1, xfade_frames - 1))
            im_a = render_seg_at(idx_a, loc_a)
            im_b = render_seg_at(idx_b, loc_b)
            arr_a = np.asarray(im_a, dtype=np.float32)
            arr_b = np.asarray(im_b, dtype=np.float32)
            blended = (arr_a * (1.0 - alpha) + arr_b * alpha).astype(np.uint8)
            img = Image.fromarray(blended, mode="RGB")

        if preview_dir and f in preview_frames:
            img.save(preview_dir / f"showcase_f{f:03d}.png")

        raw = img.tobytes()
        p_mp4.stdin.write(raw)
        p_webm.stdin.write(raw)

    p_mp4.stdin.close()
    p_webm.stdin.close()
    err_mp4 = p_mp4.stderr.read().decode("utf-8", errors="ignore") if p_mp4.stderr else ""
    err_webm = p_webm.stderr.read().decode("utf-8", errors="ignore") if p_webm.stderr else ""
    rc1 = p_mp4.wait()
    rc2 = p_webm.wait()
    if rc1 != 0:
        raise RuntimeError(f"ffmpeg MP4 encode failed:\n{err_mp4}")
    if rc2 != 0:
        raise RuntimeError(f"ffmpeg WebM encode failed:\n{err_webm}")


def main() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Generate QingHe StudyOS mechanism WebM animations & showcase video.")
    parser.add_argument(
        "--media-dir",
        type=Path,
        default=repo_root / "public" / "assets" / "media",
        help="Target directory for .webm outputs",
    )
    parser.add_argument(
        "--screenshots-dir",
        type=Path,
        default=None,
        help="Optional root directory containing screenshots-v26..v29 folders for the 30s product showcase",
    )
    parser.add_argument(
        "--demo-output",
        type=Path,
        default=None,
        help="Optional output path for the 1280x720 H.264 demo MP4",
    )
    parser.add_argument(
        "--showcase-output",
        type=Path,
        default=None,
        help="Optional output path for the web-light VP9 showcase WebM (defaults to <media-dir>/qinghe-showcase.webm)",
    )
    parser.add_argument(
        "--ffmpeg",
        type=str,
        default=None,
        help="Optional explicit path to ffmpeg binary",
    )
    parser.add_argument(
        "--preview-dir",
        type=Path,
        default=None,
        help="Optional directory to save keyframe PNG snapshots for visual QA",
    )
    parser.add_argument(
        "--skip-mechanisms",
        action="store_true",
        help="Skip regenerating the 3 mechanism WebMs and only build the showcase video",
    )
    args = parser.parse_args()

    ffmpeg = find_ffmpeg(args.ffmpeg)
    fk = FontKit()
    args.media_dir.mkdir(parents=True, exist_ok=True)
    if args.preview_dir:
        args.preview_dir.mkdir(parents=True, exist_ok=True)

    if not args.skip_mechanisms:
        mech_jobs = [
            ("oxphos-proton-pump.webm", generate_oxphos_video),
            ("lac-operon-switch.webm", generate_lac_operon_video),
            ("polar-double-integral.webm", generate_polar_integral_video),
        ]
        max_mech_bytes = int(1.2 * 1024 * 1024)
        for fname, fn in mech_jobs:
            target = args.media_dir / fname
            fn(ffmpeg, fk, target, args.preview_dir)
            size = target.stat().st_size
            status = "OK" if 0 < size <= max_mech_bytes else "FAIL"
            print(f"[{status}] {fname}: {size / 1024:.1f} KB")
            if status != "OK":
                raise RuntimeError(f"Mechanism video exceeded 1.2 MB budget: {target} ({size} bytes)")

    if args.screenshots_dir and args.demo_output:
        showcase_webm = args.showcase_output or (args.media_dir / "qinghe-showcase.webm")
        generate_showcase_videos(
            ffmpeg=ffmpeg,
            fk=fk,
            screenshots_root=args.screenshots_dir,
            demo_mp4_path=args.demo_output,
            showcase_webm_path=showcase_webm,
            preview_dir=args.preview_dir,
        )
        mp4_kb = args.demo_output.stat().st_size / 1024
        webm_bytes = showcase_webm.stat().st_size
        webm_status = "OK" if 0 < webm_bytes <= int(2.2 * 1024 * 1024) else "FAIL"
        print(f"[OK] {args.demo_output.name}: {mp4_kb:.1f} KB ({mp4_kb / 1024:.2f} MB)")
        print(f"[{webm_status}] {showcase_webm.name}: {webm_bytes / 1024:.1f} KB ({webm_bytes / (1024 * 1024):.2f} MB)")
        if webm_status != "OK":
            raise RuntimeError(f"Showcase WebM exceeded 2.2 MB budget: {showcase_webm} ({webm_bytes} bytes)")


if __name__ == "__main__":
    main()
