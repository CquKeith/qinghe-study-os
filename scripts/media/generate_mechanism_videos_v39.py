#!/usr/bin/env python3
"""
Botanical Precision scientific micro-animation generator for QingHe StudyOS v3.9.0.

Generates 4 ultra-light 6-second 30fps (640x360) muted looping VP9 `.webm` mechanism
animations in `public/assets/media/` (each strictly <= 250 KB):
  1. dna-replication-fork.webm (node-bio-6: Leading strand continuous + lagging Okazaki fragments)
  2. pcr-amplification.webm    (node-bio-10: PCR 95C denaturation -> 58C annealing -> 72C extension)
  3. shell-vs-disk-volume.webm (node-m2-9: Solid of revolution Disk method vs Cylindrical Shell unroll)
  4. matrix-eigen-deform.webm  (node-m2-12: 2D linear transformation & collinear eigenvector scaling)

Usage:
  uv run --with pillow --with numpy python scripts/media/generate_mechanism_videos_v39.py
  uv run --with pillow --with numpy python scripts/media/generate_mechanism_videos_v39.py --preview-dir /tmp/previews_media_v39
"""

from __future__ import annotations

import argparse
import glob
import math
import os
import shutil
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

from PIL import Image, ImageDraw, ImageFont


# ---------------------------------------------------------------------------
# Botanical Precision Color System (Light Matte Laboratory Palette)
# ---------------------------------------------------------------------------
C_CANVAS = (247, 249, 247)       # #F7F9F7
C_SURFACE = (255, 255, 255)      # #FFFFFF
C_SUBTLE = (239, 244, 240)       # #EFF4F0
C_BORDER = (220, 229, 223)       # #DCE5DF
C_INK = (20, 36, 30)             # #14241E
C_INK_2 = (82, 102, 94)          # #52665E
C_INK_3 = (124, 143, 135)        # #7C8F87
C_EMERALD = (27, 127, 92)        # #1B7F5C
C_EMERALD_DARK = (21, 105, 75)   # #15694B
C_EMERALD_TINT = (231, 244, 238) # #E7F4EE
C_SAGE = (107, 174, 148)         # #6BAE94
C_DEEP_PINE = (47, 91, 79)       # #2F5B4F
C_AMBER = (217, 130, 43)         # #D9822B
C_AMBER_DARK = (176, 98, 22)     # #B06216
C_AMBER_TINT = (254, 246, 231)   # #FEF6E7
C_CRIMSON = (201, 74, 74)        # #C94A4A
C_CRIMSON_TINT = (252, 236, 236) # #FCECEC
C_TERRACOTTA = (185, 111, 78)    # #B96F4E

MAX_WEBM_BYTES = 250 * 1024  # Strict <= 250 KB cap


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
        pf_candidates = sorted(glob.glob("/System/Library/AssetsV2/**/PingFang.ttc", recursive=True))
        if os.path.exists("/System/Library/Fonts/PingFang.ttc"):
            pf_candidates.insert(0, "/System/Library/Fonts/PingFang.ttc")
        for pf in pf_candidates:
            try:
                f3 = ImageFont.truetype(pf, 20, index=3)
                if "SC" in f3.getname()[0]:
                    return (pf, 3, 7, 11)
            except Exception:
                pass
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
        elif ch in ("\u222b", "\u222c"):  # ∫ or ∬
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


def draw_botanical_bg(w: int, h: int) -> Image.Image:
    img = Image.new("RGB", (w, h), C_CANVAS)
    draw = ImageDraw.Draw(img)
    for gx in range(24, w, 32):
        for gy in range(24, h, 32):
            draw.ellipse((gx - 1, gy - 1, gx + 1, gy + 1), fill=(224, 233, 227))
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
    draw.rectangle((0, 0, w, 74), fill=C_SURFACE)
    draw.line((0, 74, w, 74), fill=C_BORDER, width=2)
    r_tag = draw_pill(draw, fk, 28, 18, tag, C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=19)
    draw_rich_text(draw, fk, (r_tag[2] + 18, 37), title, fill=C_INK, style="semibold", size=26, anchor="lm")
    if right_badge:
        draw_pill(draw, fk, w - 28, 18, right_badge, right_bg, right_fg, border=None, size=19, align="right")

    draw.rectangle((0, h - 58, w, h), fill=C_SURFACE)
    draw.line((0, h - 58, w, h - 58), fill=C_BORDER, width=2)
    draw_rich_text(draw, fk, (w * 0.5, h - 29), footer_text, fill=C_INK_2, style="medium", size=19, anchor="mm")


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


def draw_dashed_line(
    draw: ImageDraw.ImageDraw,
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    color: Tuple[int, int, int],
    width: int = 2,
    dash: float = 12.0,
    gap: float = 8.0,
) -> None:
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    dist = math.hypot(dx, dy)
    if dist < 1e-3:
        return
    ux, uy = dx / dist, dy / dist
    cur = 0.0
    while cur < dist:
        nxt = min(dist, cur + dash)
        draw.line((p0[0] + ux * cur, p0[1] + uy * cur, p0[0] + ux * nxt, p0[1] + uy * nxt), fill=color, width=width)
        cur += dash + gap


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
        "-bufsize", "500k",
        "-pix_fmt", "yuv420p",
        "-cpu-used", "2",
        "-row-mt", "1",
        "-deadline", "good",
        str(out_path),
    ]
    return subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


# ---------------------------------------------------------------------------
# Animation 1: DNA Replication Fork (Leading Continuous + Lagging Okazaki)
# Bound to node-bio-6
# ---------------------------------------------------------------------------
def generate_dna_replication_fork(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    base = draw_botanical_bg(w2, h2)
    bd = ImageDraw.Draw(base)

    # Central stage card
    bd.rounded_rectangle((32, 92, w2 - 32, h2 - 74), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)

    # Legend strip at bottom of card (y = 588..630)
    legend_items = [
        (82, C_DEEP_PINE, "亲代模板链"),
        (268, C_EMERALD, "新生 DNA 链 (5'→3')"),
        (536, C_AMBER, "RNA 引物 (引物酶)"),
        (780, C_TERRACOTTA, "DNA Pol III"),
        (984, C_CRIMSON, "连接酶封口"),
    ]
    for lx, col, lbl in legend_items:
        bd.rounded_rectangle((lx, 598, lx + 26, 616), radius=6, fill=col)
        draw_rich_text(bd, fk, (lx + 36, 607), lbl, fill=C_INK_2, style="medium", size=17, anchor="lm")

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="南大生物学 · node-bio-6",
        title="DNA 复制叉 · 半不连续复制",
        right_badge="前导链连续 · 后随链冈崎片段",
        footer_text="解旋酶向右解开亲代双链   ·   前导链连续 5'→3' 延伸   ·   后随链反向分段合成冈崎片段再由连接酶封口",
    )

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "250k")
    assert proc.stdin is not None

    y_mid = 344.0
    y_top = 224.0
    y_bot = 464.0

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames  # [0, 1)
        img = base.copy()
        d = ImageDraw.Draw(img)

        # Fork apex glides gently rightward during 0..0.86, resets smoothly 0.86..1.00
        if phase < 0.86:
            fork_t = phase / 0.86
        else:
            fade_rst = smoothstep((phase - 0.86) / 0.14)
            fork_t = 1.0 - fade_rst

        fork_x = lerp(800.0, 976.0, fork_t)
        split_x = fork_x - 118.0  # Template stays strictly horizontal left of split_x!

        # 1. Parental double helix ahead of fork (fork_x .. 1212)
        helix_pts_a: List[Tuple[float, float]] = []
        helix_pts_b: List[Tuple[float, float]] = []
        n_h = 44
        for i in range(n_h + 1):
            u = i / n_h
            hx = lerp(fork_x + 28.0, 1210.0, u)
            ang = (hx - fork_x) * 0.055
            amp = 26.0 * smoothstep(u / 0.25)
            helix_pts_a.append((hx, y_mid - amp * math.sin(ang)))
            helix_pts_b.append((hx, y_mid + amp * math.sin(ang)))
            if i % 4 == 0 and i >= 2:
                d.line((helix_pts_a[-1], helix_pts_b[-1]), fill=C_BORDER, width=3)
        d.line(helix_pts_a, fill=C_DEEP_PINE, width=6)
        d.line(helix_pts_b, fill=C_SAGE, width=6)
        draw_rich_text(d, fk, (1192, y_mid - 46), "亲代 dsDNA", fill=C_DEEP_PINE, style="semibold", size=18, anchor="rm")
        draw_rich_text(d, fk, (1216, y_mid - 20), "5'", fill=C_INK_3, style="mono", size=17, anchor="lm")
        draw_rich_text(d, fk, (1216, y_mid + 20), "3'", fill=C_INK_3, style="mono", size=17, anchor="lm")

        # 2. Separated Upper & Lower Template Strands (horizontal up to split_x, then smooth Y-convergence to fork_x)
        def curve_to_fork(y_arm: float, x_start: float, x_split: float, x_end: float) -> List[Tuple[float, float]]:
            pts = [(x_start, y_arm), (x_split, y_arm)]
            for k in range(1, 21):
                u = k / 20.0
                px = lerp(x_split, x_end, u)
                py = lerp(y_arm, y_mid, smoothstep(u))
                pts.append((px, py))
            return pts

        top_tpl = curve_to_fork(y_top, 78.0, split_x, fork_x + 28.0)
        bot_tpl = curve_to_fork(y_bot, 78.0, split_x, fork_x + 28.0)
        d.line(top_tpl, fill=C_DEEP_PINE, width=6)
        d.line(bot_tpl, fill=C_SAGE, width=6)
        draw_rich_text(d, fk, (64, y_top), "3'", fill=C_DEEP_PINE, style="mono", size=19, anchor="rm")
        draw_rich_text(d, fk, (64, y_bot), "5'", fill=C_DEEP_PINE, style="mono", size=19, anchor="rm")

        # SSB beads hugging exposed single-stranded lower template arm ahead of lagging polymerase
        for u_ssb in (0.32, 0.56):
            sx = lerp(split_x, fork_x + 28.0, u_ssb)
            sy = lerp(y_bot, y_mid, smoothstep(u_ssb)) + 16.0
            d.ellipse((sx - 9, sy - 9, sx + 9, sy + 9), fill=C_SUBTLE, outline=C_DEEP_PINE, width=2)
        draw_rich_text(d, fk, (lerp(split_x, fork_x, 0.45) + 18, y_bot - 16), "SSB", fill=C_INK_3, style="semibold", size=14, anchor="lm")

        # 3. Helicase wedge at fork apex
        hex_r = 34.0
        hex_pts = [
            (fork_x + hex_r * math.cos(math.radians(a)), y_mid + hex_r * 0.85 * math.sin(math.radians(a)))
            for a in range(0, 360, 60)
        ]
        d.polygon(hex_pts, fill=C_EMERALD_TINT, outline=C_EMERALD, width=3)
        draw_rich_text(d, fk, (fork_x, y_mid - 2), "解旋酶", fill=C_EMERALD_DARK, style="semibold", size=16, anchor="mm")
        draw_arrow(d, (fork_x - 24, y_mid - 50), (fork_x + 36, y_mid - 50), color=C_EMERALD, width=4, head_len=11)
        draw_rich_text(d, fk, (fork_x + 6, y_mid - 70), "解链方向", fill=C_EMERALD_DARK, style="medium", size=16, anchor="mm")

        # 4. Leading Strand (Upper arm: continuous 5' -> 3' synthesis strictly along horizontal template!)
        lead_y = y_top + 28.0
        lead_end_x = split_x - 42.0
        d.line((96.0, lead_y, lead_end_x, lead_y), fill=C_EMERALD, width=7)
        draw_arrow(d, (lead_end_x - 18.0, lead_y), (lead_end_x + 18.0, lead_y), color=C_EMERALD, width=6, head_len=13)
        for rx in range(110, int(lead_end_x) - 10, 24):
            d.line((rx, y_top + 4, rx, lead_y - 4), fill=(185, 222, 201), width=2)
        draw_rich_text(d, fk, (82, lead_y), "5'", fill=C_EMERALD_DARK, style="mono", size=18, anchor="rm")
        draw_rich_text(d, fk, (lead_end_x + 48, lead_y), "3'", fill=C_EMERALD_DARK, style="mono", size=18, anchor="lm")

        # Leading DNA Pol III capsule
        pol_lead_x = lead_end_x - 4.0
        d.rounded_rectangle((pol_lead_x - 42, lead_y - 24, pol_lead_x + 42, lead_y + 24), radius=20, fill=C_TERRACOTTA, outline=C_INK, width=2)
        draw_rich_text(d, fk, (pol_lead_x, lead_y), "Pol III", fill=C_SURFACE, style="semibold", size=18, anchor="mm")
        draw_pill(d, fk, 92, 124, "前导链 (Leading) · 5'→3' 连续合成", C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=19)

        # 5. Lagging Strand (Lower arm: Okazaki fragments synthesized 5'->3' RIGHT-TO-LEFT!)
        lag_y = y_bot - 28.0
        draw_pill(d, fk, 92, 504, "后随链 (Lagging) · 反向 5'→3' 分段合成冈崎片段", C_AMBER_TINT, C_AMBER_DARK, border=(238, 206, 162), size=19)

        # Fragment 1 (leftmost matured DNA fragment: x = 104 .. 288, already joined with ligase pulse!)
        d.line((104, lag_y, 288, lag_y), fill=C_EMERALD, width=7)
        for rx in range(114, 284, 24):
            d.line((rx, lag_y + 4, rx, y_bot - 4), fill=(185, 222, 201), width=2)
        draw_rich_text(d, fk, (196, lag_y - 26), "冈崎片段 #1（已封口）", fill=C_EMERALD_DARK, style="medium", size=16, anchor="mm")

        # Ligase sealing nick at x = 302
        lig_pulse = 0.5 + 0.5 * math.sin(phase * 4.0 * math.pi)
        lig_r = 16 + 4 * lig_pulse
        d.ellipse((302 - lig_r, lag_y - lig_r, 302 + lig_r, lag_y + lig_r), fill=C_CRIMSON_TINT, outline=C_CRIMSON, width=3)
        draw_rich_text(d, fk, (302, lag_y - 36), "连接酶", fill=C_CRIMSON, style="semibold", size=15, anchor="mm")

        # Fragment 2 (middle Okazaki fragment: RNA primer on right 488..532, DNA extending leftward 488 -> 322)
        f2_primer_r = 532.0
        f2_primer_l = 488.0
        d.line((f2_primer_l, lag_y, f2_primer_r, lag_y), fill=C_AMBER, width=8)
        d.line((322.0, lag_y, f2_primer_l, lag_y), fill=C_EMERALD, width=7)
        draw_arrow(d, (356.0, lag_y), (318.0, lag_y), color=C_EMERALD, width=5, head_len=12)
        for rx in range(334, 528, 24):
            c_r = (238, 206, 162) if rx >= f2_primer_l else (185, 222, 201)
            d.line((rx, lag_y + 4, rx, y_bot - 4), fill=c_r, width=2)
        draw_rich_text(d, fk, (424, lag_y - 26), "冈崎片段 #2  (3' ← 5')", fill=C_INK_2, style="medium", size=16, anchor="mm")
        draw_rich_text(d, fk, (510, lag_y - 50), "RNA 引物", fill=C_AMBER_DARK, style="semibold", size=15, anchor="mm")

        # Fragment 3 (active newly primed Okazaki fragment near fork: grows right-to-left cleanly clear of #2!)
        f3_primer_r = min(split_x - 10.0, 824.0)
        f3_primer_l = f3_primer_r - 46.0
        f3_grow = smoothstep(clamp01((fork_t - 0.14) / 0.72))
        f3_dna_end = lerp(f3_primer_l - 8.0, 622.0, f3_grow)

        d.line((f3_primer_l, lag_y, f3_primer_r, lag_y), fill=C_AMBER, width=8)
        draw_rich_text(d, fk, (f3_primer_r + 12, lag_y), "5'", fill=C_AMBER_DARK, style="mono", size=17, anchor="lm")
        if f3_grow > 0.04:
            d.line((f3_dna_end, lag_y, f3_primer_l, lag_y), fill=C_EMERALD, width=7)
            draw_arrow(d, (f3_dna_end + 18.0, lag_y), (f3_dna_end - 18.0, lag_y), color=C_EMERALD, width=5, head_len=13)
            for rx in range(int(f3_dna_end) + 12, int(f3_primer_r), 24):
                c_r = (238, 206, 162) if rx >= f3_primer_l else (185, 222, 201)
                d.line((rx, lag_y + 4, rx, y_bot - 4), fill=c_r, width=2)

        pol_lag_x = f3_dna_end
        d.rounded_rectangle((pol_lag_x - 42, lag_y - 24, pol_lag_x + 42, lag_y + 24), radius=20, fill=C_TERRACOTTA, outline=C_INK, width=2)
        draw_rich_text(d, fk, (pol_lag_x, lag_y), "Pol III", fill=C_SURFACE, style="semibold", size=18, anchor="mm")
        draw_rich_text(d, fk, (pol_lag_x - 52, lag_y), "3'", fill=C_EMERALD_DARK, style="mono", size=18, anchor="rm")

        if preview_dir and frame_idx in (20, 90, 145):
            img.save(preview_dir / f"mech_dna_fork_f{frame_idx:03d}.png")

        proc.stdin.write(img.resize((out_w, out_h), Image.Resampling.LANCZOS).tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


# ---------------------------------------------------------------------------
# Animation 2: PCR Amplification (95C Denaturation -> 58C Annealing -> 72C Extension)
# Bound to node-bio-10
# ---------------------------------------------------------------------------
def generate_pcr_amplification(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    base = draw_botanical_bg(w2, h2)
    bd = ImageDraw.Draw(base)

    # Left PCR molecular stage card + Right thermal cycler & 2^n card
    bd.rounded_rectangle((32, 92, 804, 644), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)
    bd.rounded_rectangle((824, 92, 1248, 644), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)

    # Right top box: Thermal profile grid
    bd.rounded_rectangle((846, 114, 1226, 366), radius=16, fill=C_SUBTLE, outline=C_BORDER, width=2)
    draw_rich_text(bd, fk, (866, 130), "PCR 热循环温度曲线", fill=C_INK, style="semibold", size=19)

    # Temp axes inside (876..1204, 174..334)
    for temp_val, ty in ((95, 192), (72, 248), (58, 302)):
        draw_dashed_line(bd, (914, ty), (1204, ty), color=(212, 224, 217), width=2, dash=8, gap=6)
        draw_rich_text(bd, fk, (908, ty), f"{temp_val}°C", fill=C_INK_3, style="mono", size=15, anchor="rm")

    # Static temperature profile waveform
    wf_pts = [
        (922, 192), (1006, 192),  # 95C Denature
        (1030, 302), (1106, 302), # 58C Anneal
        (1126, 248), (1200, 248), # 72C Extend
    ]
    bd.line(wf_pts, fill=C_DEEP_PINE, width=4)
    draw_rich_text(bd, fk, (964, 172), "变性", fill=C_CRIMSON, style="semibold", size=15, anchor="mm")
    draw_rich_text(bd, fk, (1068, 326), "退火", fill=C_AMBER_DARK, style="semibold", size=15, anchor="mm")
    draw_rich_text(bd, fk, (1164, 226), "延伸", fill=C_EMERALD_DARK, style="semibold", size=15, anchor="mm")

    # Right bottom box: Exponential copy count 2^n
    bd.rounded_rectangle((846, 386, 1226, 622), radius=16, fill=C_SUBTLE, outline=C_BORDER, width=2)
    draw_rich_text(bd, fk, (866, 402), "指数扩增曲线 · 目标片段 = 2^n", fill=C_INK, style="semibold", size=19)
    draw_rich_text(bd, fk, (866, 590), "30 轮循环 → 2^{30} ≈ 1.07 × 10^9 拷贝", fill=C_EMERALD_DARK, style="medium", size=16)

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="南大生物学 · node-bio-10",
        title="PCR 聚合酶链式反应 · 三步热循环",
        right_badge="",
        footer_text="① 95°C 高温变性断氢键   ·   ② 58°C 引物退火互补结合   ·   ③ 72°C 耐热 Taq DNA 聚合酶延伸翻倍",
    )

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "230k")
    assert proc.stdin is not None

    x0, x1 = 104.0, 732.0
    yc = 368.0

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames
        img = base.copy()
        d = ImageDraw.Draw(img)

        # Stage state machine: 0..0.30 Denature, 0.30..0.58 Anneal, 0.58..0.90 Extend, 0.90..1.00 Reset
        if phase < 0.30:
            stage = 1
            t = phase / 0.30
            sep = smoothstep(t / 0.75)
            anneal = 0.0
            ext = 0.0
            temp_c = lerp(72.0, 95.0, smoothstep(t / 0.35))
            wf_x = lerp(922.0, 1006.0, t)
            wf_y = 192.0
            badge_txt = "阶段 ① · 95°C 变性解链 (Denaturation)"
            badge_bg, badge_fg = C_CRIMSON_TINT, C_CRIMSON
            stage_hint = "高温破坏碱基对氢键，双链 DNA 解离为两条单链模板"
        elif phase < 0.58:
            stage = 2
            t = (phase - 0.30) / 0.28
            sep = 1.0
            anneal = smoothstep(t / 0.72)
            ext = 0.0
            temp_c = lerp(95.0, 58.0, smoothstep(t / 0.35))
            wf_x = lerp(1030.0, 1106.0, t)
            wf_y = 302.0
            badge_txt = "阶段 ② · 58°C 引物退火 (Annealing)"
            badge_bg, badge_fg = C_AMBER_TINT, C_AMBER_DARK
            stage_hint = "上下游特异性引物按碱基互补原则结合至模板链 3' 端"
        elif phase < 0.90:
            stage = 3
            t = (phase - 0.58) / 0.32
            sep = 1.0
            anneal = 1.0
            ext = smoothstep(t / 0.85)
            temp_c = lerp(58.0, 72.0, smoothstep(t / 0.25))
            wf_x = lerp(1126.0, 1200.0, t)
            wf_y = 248.0
            badge_txt = "阶段 ③ · 72°C Taq 聚合酶延伸 (Extension)"
            badge_bg, badge_fg = C_EMERALD_TINT, C_EMERALD_DARK
            stage_hint = "Taq 聚合酶以 dNTP 为原料沿 5'→3' 合成新链，1 条变 2 条！"
        else:
            stage = 4
            t = smoothstep((phase - 0.90) / 0.10)
            sep = 1.0 - t
            anneal = 1.0 - t
            ext = 1.0 - t
            temp_c = lerp(72.0, 95.0, t)
            wf_x = lerp(1200.0, 922.0, t)
            wf_y = lerp(248.0, 192.0, t)
            badge_txt = "循环翻倍 · 进入下一轮 2^n 指数扩增"
            badge_bg, badge_fg = C_SUBTLE, C_DEEP_PINE
            stage_hint = "新合成的双链均作为下一轮模板，拷贝数按 2^n 呈指数级增长"

        # Header dynamic badge
        draw_pill(d, fk, w2 - 28, 18, badge_txt, badge_bg, badge_fg, size=19, align="right")

        # Left stage card subtitle pill
        draw_pill(d, fk, 56, 114, stage_hint, badge_bg, badge_fg, border=None, size=17, pad_x=14, pad_y=6)

        # Strand vertical separation
        y_top = lerp(yc - 18.0, yc - 122.0, sep)
        y_bot = lerp(yc + 18.0, yc + 122.0, sep)

        # Breaking hydrogen bonds during Denaturation
        if sep < 0.72:
            hb_color = lerp_color(C_BORDER, C_CRIMSON, clamp01(sep / 0.72))
            for bx in range(int(x0) + 22, int(x1) - 18, 28):
                gap = (y_bot - y_top) * 0.24 * sep
                d.line((bx, y_top + 6, bx, (y_top + y_bot) * 0.5 - gap), fill=hb_color, width=2)
                d.line((bx, (y_top + y_bot) * 0.5 + gap, bx, y_bot - 6), fill=hb_color, width=2)

        # Parental template strands
        d.line((x0, y_top, x1, y_top), fill=C_DEEP_PINE, width=7)
        d.line((x0, y_bot, x1, y_bot), fill=C_SAGE, width=7)
        draw_rich_text(d, fk, (x0 - 12, y_top), "5'", fill=C_DEEP_PINE, style="mono", size=18, anchor="rm")
        draw_rich_text(d, fk, (x1 + 12, y_top), "3'", fill=C_DEEP_PINE, style="mono", size=18, anchor="lm")
        draw_rich_text(d, fk, (x0 - 12, y_bot), "3'", fill=C_DEEP_PINE, style="mono", size=18, anchor="rm")
        draw_rich_text(d, fk, (x1 + 12, y_bot), "5'", fill=C_DEEP_PINE, style="mono", size=18, anchor="lm")
        draw_rich_text(d, fk, (x0 + 4, y_top - 26), "模板链 A", fill=C_INK_2, style="medium", size=16, anchor="lm")
        draw_rich_text(d, fk, (x0 + 4, y_bot + 26), "模板链 B", fill=C_INK_2, style="medium", size=16, anchor="lm")

        # Annealed primers + newly extended daughter strands
        if anneal > 0.02:
            # Reverse primer docks on right 3' end of top strand (synthesizes 5'->3' leftward!)
            p_top_y = lerp(yc - 10.0, y_top + 28.0, anneal)
            p_top_x1 = x1 - 14.0
            p_top_x0 = p_top_x1 - 106.0
            d.line((p_top_x0, p_top_y, p_top_x1, p_top_y), fill=C_AMBER, width=8)
            draw_rich_text(d, fk, (p_top_x1 + 10, p_top_y), "5'", fill=C_AMBER_DARK, style="mono", size=16, anchor="lm")
            if ext < 0.05:
                draw_rich_text(d, fk, ((p_top_x0 + p_top_x1) * 0.5, p_top_y + 24), "下游引物", fill=C_AMBER_DARK, style="semibold", size=16, anchor="mm")

            # Forward primer docks on left 3' end of bottom strand (synthesizes 5'->3' rightward!)
            p_bot_y = lerp(yc + 10.0, y_bot - 28.0, anneal)
            p_bot_x0 = x0 + 14.0
            p_bot_x1 = p_bot_x0 + 106.0
            d.line((p_bot_x0, p_bot_y, p_bot_x1, p_bot_y), fill=C_AMBER, width=8)
            draw_rich_text(d, fk, (p_bot_x0 - 10, p_bot_y), "5'", fill=C_AMBER_DARK, style="mono", size=16, anchor="rm")
            if ext < 0.05:
                draw_rich_text(d, fk, ((p_bot_x0 + p_bot_x1) * 0.5, p_bot_y - 24), "上游引物", fill=C_AMBER_DARK, style="semibold", size=16, anchor="mm")

            # Extension by Taq DNA Polymerase
            if ext > 0.02:
                # Top new strand growing leftward from p_top_x0 -> x0 + 14
                top_tip = lerp(p_top_x0, x0 + 14.0, ext)
                d.line((top_tip, p_top_y, p_top_x0, p_top_y), fill=C_EMERALD, width=7)
                for bx in range(int(top_tip) + 12, int(p_top_x1), 28):
                    d.line((bx, y_top + 4, bx, p_top_y - 4), fill=(185, 222, 201), width=2)
                d.rounded_rectangle((top_tip - 38, p_top_y - 20, top_tip + 38, p_top_y + 20), radius=16, fill=C_EMERALD, outline=C_DEEP_PINE, width=2)
                draw_rich_text(d, fk, (top_tip, p_top_y), "Taq", fill=C_SURFACE, style="semibold", size=17, anchor="mm")

                # Bottom new strand growing rightward from p_bot_x1 -> x1 - 14
                bot_tip = lerp(p_bot_x1, x1 - 14.0, ext)
                d.line((p_bot_x1, p_bot_y, bot_tip, p_bot_y), fill=C_EMERALD, width=7)
                for bx in range(int(p_bot_x0) + 12, int(bot_tip), 28):
                    d.line((bx, p_bot_y + 4, bx, y_bot - 4), fill=(185, 222, 201), width=2)
                d.rounded_rectangle((bot_tip - 38, p_bot_y - 20, bot_tip + 38, p_bot_y + 20), radius=16, fill=C_EMERALD, outline=C_DEEP_PINE, width=2)
                draw_rich_text(d, fk, (bot_tip, p_bot_y), "Taq", fill=C_SURFACE, style="semibold", size=17, anchor="mm")

        # 3-step indicator pills at bottom of left card
        step_labels = [(146, "① 95°C 变性", 1), (416, "② 58°C 退火", 2), (682, "③ 72°C 延伸", 3)]
        for sx, stxt, sid in step_labels:
            active = stage == sid
            bg = badge_bg if active else C_SUBTLE
            fg = badge_fg if active else C_INK_3
            bd_c = badge_fg if active else C_BORDER
            draw_pill(d, fk, sx, 580, stxt, bg, fg, border=bd_c, size=17, style="semibold" if active else "medium", pad_x=18, pad_y=7, align="center")

        # Live temperature cursor dot + readout on right card
        dot_c = C_CRIMSON if stage == 1 else (C_AMBER if stage == 2 else C_EMERALD)
        d.ellipse((wf_x - 10, wf_y - 10, wf_x + 10, wf_y + 10), fill=dot_c, outline=C_SURFACE, width=3)
        draw_rich_text(d, fk, (1206, 130), f"{temp_c:4.0f} °C", fill=dot_c, style="mono", size=22, anchor="rt")

        # Exponential copy bars (n = 1, 2, 3, 4, 5 -> 2, 4, 8, 16, 32)
        bars = [(1, 2, 16), (2, 4, 28), (3, 8, 48), (4, 16, 82), (5, 32, 128)]
        bar_base_y = 562
        active_bar = 4 if stage == 3 and ext > 0.65 else (3 if stage == 3 else 2)
        for idx, (cyc, copies, bh) in enumerate(bars):
            bx = 876 + idx * 66
            is_hi = idx == active_bar
            fill_c = C_EMERALD if is_hi else (C_SAGE if idx < active_bar else C_BORDER)
            h_cur = int(bh * (0.72 + 0.28 * ext)) if is_hi and stage == 3 else bh
            d.rounded_rectangle((bx, bar_base_y - h_cur, bx + 44, bar_base_y), radius=8, fill=fill_c)
            draw_rich_text(d, fk, (bx + 22, bar_base_y - h_cur - 14), f"{copies}×", fill=C_EMERALD_DARK if is_hi else C_INK_3, style="mono", size=14, anchor="mm")
            draw_rich_text(d, fk, (bx + 22, bar_base_y + 14), f"C{cyc}", fill=C_INK_2, style="mono", size=14, anchor="mm")

        if preview_dir and frame_idx in (24, 78, 138):
            img.save(preview_dir / f"mech_pcr_f{frame_idx:03d}.png")

        proc.stdin.write(img.resize((out_w, out_h), Image.Resampling.LANCZOS).tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


# ---------------------------------------------------------------------------
# Animation 3: Solid of Revolution — Disk Method vs Cylindrical Shell Method
# Bound to node-m2-9
# ---------------------------------------------------------------------------
def generate_shell_vs_disk_video(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    base = draw_botanical_bg(w2, h2)
    bd = ImageDraw.Draw(base)

    # Twin comparison cards
    bd.rounded_rectangle((28, 92, 626, 644), radius=20, fill=C_SURFACE, outline=C_BORDER, width=2)
    bd.rounded_rectangle((654, 92, 1252, 644), radius=20, fill=C_SURFACE, outline=C_BORDER, width=2)

    # Left card header & formula box (Disk Method)
    draw_pill(bd, fk, 48, 110, "圆盘法 Disk · 绕 x 轴旋转", C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=19)
    bd.rounded_rectangle((48, 526, 606, 626), radius=14, fill=C_SUBTLE, outline=C_BORDER, width=2)
    draw_rich_text(bd, fk, (68, 542), "dV = π [f(x)]^2 dx   →   V_x = 16π/15", fill=C_INK, style="semibold", size=20)
    draw_rich_text(bd, fk, (68, 582), "截面垂直于 x 轴，直接以 y = f(x) 为圆盘半径", fill=C_INK_2, style="medium", size=16)

    # Right card header & formula box (Shell Method)
    draw_pill(bd, fk, 674, 110, "柱壳法 Shell · 绕 y 轴旋转", C_AMBER_TINT, C_AMBER_DARK, border=(238, 206, 162), size=19)
    bd.rounded_rectangle((674, 526, 1232, 626), radius=14, fill=C_SUBTLE, outline=C_BORDER, width=2)
    draw_rich_text(bd, fk, (694, 542), "dV = 2π x · f(x) dx   →   V_y = 8π/3", fill=C_INK, style="semibold", size=20)
    draw_rich_text(bd, fk, (694, 582), "柱壳剪开展平为薄片：长 2πx × 高 f(x) × 厚 dx", fill=C_INK_2, style="medium", size=16)

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="考研数学二 · node-m2-9",
        title="旋转体体积 · 圆盘法 vs 柱壳法微元展开",
        right_badge="母线 y = 2x - x^2  (x ∈ [0, 2])",
        footer_text="绕 x 轴旋转优先圆盘法 V_x = π∫y^2 dx   ·   绕 y 轴旋转优先柱壳法 V_y = 2π∫x·y dx（免反解 x(y)）",
    )

    # Coordinate anchors for Left (Disk) and Right (Shell)
    def f_arch(x: float) -> float:
        return max(0.0, 2.0 * x - x * x)

    # Left disk diagram axes: x in [0, 2] mapped to lx = 110..530, y = 338
    lx0, ly0, lsx, lsy = 118.0, 338.0, 204.0, 128.0
    # Right shell diagram axes: x in [-2, 2] around vertical y-axis at rx0 = 838, ry0 = 420
    rx0, ry0, rsx, rsy = 842.0, 408.0, 74.0, 148.0

    # Pre-draw static axes & envelopes on base
    # Left axes
    draw_arrow(bd, (76, ly0), (584, ly0), color=C_INK_3, width=3, head_len=11)
    draw_arrow(bd, (lx0, 494), (lx0, 174), color=C_INK_3, width=3, head_len=11)
    draw_rich_text(bd, fk, (578, ly0 + 22), "x", fill=C_INK_2, style="semibold", size=19, anchor="mm")
    draw_rich_text(bd, fk, (lx0 - 20, 182), "y", fill=C_INK_2, style="semibold", size=19, anchor="mm")
    # Upper & lower mirror parabola silhouettes (revolved around x-axis)
    top_arch = [(lx0 + (i / 48.0) * 2.0 * lsx, ly0 - f_arch(2.0 * i / 48.0) * lsy) for i in range(49)]
    bot_arch = [(lx0 + (i / 48.0) * 2.0 * lsx, ly0 + f_arch(2.0 * i / 48.0) * lsy) for i in range(49)]
    bd.line(top_arch, fill=C_EMERALD, width=4)
    bd.line(bot_arch, fill=C_SAGE, width=3)

    # Right axes (revolved around y-axis)
    draw_arrow(bd, (680, ry0), (1016, ry0), color=C_INK_3, width=3, head_len=11)
    draw_arrow(bd, (rx0, 480), (rx0, 174), color=C_INK_3, width=3, head_len=11)
    draw_rich_text(bd, fk, (1010, ry0 + 22), "x", fill=C_INK_2, style="semibold", size=19, anchor="mm")
    draw_rich_text(bd, fk, (rx0 - 20, 182), "y", fill=C_INK_2, style="semibold", size=19, anchor="mm")
    r_arch_pos = [(rx0 + (2.0 * i / 40.0) * rsx, ry0 - f_arch(2.0 * i / 40.0) * rsy) for i in range(41)]
    r_arch_neg = [(rx0 - (2.0 * i / 40.0) * rsx, ry0 - f_arch(2.0 * i / 40.0) * rsy) for i in range(41)]
    bd.line(r_arch_pos, fill=C_AMBER, width=4)
    bd.line(r_arch_neg, fill=(235, 193, 140), width=3)

    # Right-side unrolled flat shell inset box (x: 1026..1234, y: 186..478)
    bd.rounded_rectangle((1026, 186, 1234, 488), radius=14, fill=C_CANVAS, outline=C_BORDER, width=2)
    draw_rich_text(bd, fk, (1130, 206), "柱壳剪开展平", fill=C_AMBER_DARK, style="semibold", size=17, anchor="mm")

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "280k")
    assert proc.stdin is not None

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames
        # Smooth back-and-forth scan x in [0.22, 1.78] (100% continuous seamless loop!)
        scan_u = 0.5 - 0.5 * math.cos(phase * 2.0 * math.pi)
        x_val = lerp(0.24, 1.76, scan_u)
        y_val = f_arch(x_val)

        img = base.copy().convert("RGBA")
        overlay = Image.new("RGBA", (w2, h2), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)

        # ---- LEFT: Disk Method (x-axis revolution) ----
        # Swept filled volume region up to x_val
        n_fill = max(3, int(36 * (x_val / 2.0)))
        poly_l = []
        for k in range(n_fill + 1):
            xk = x_val * (k / n_fill)
            poly_l.append((lx0 + xk * lsx, ly0 - f_arch(xk) * lsy))
        for k in range(n_fill, -1, -1):
            xk = x_val * (k / n_fill)
            poly_l.append((lx0 + xk * lsx, ly0 + f_arch(xk) * lsy))
        od.polygon(poly_l, fill=(27, 127, 92, 42))

        # Active 2.5D Disk Slice centered at (lx_cur, ly0)
        lx_cur = lx0 + x_val * lsx
        r_px = max(14.0, y_val * lsy)
        dx_px = 18.0
        ell_rx = max(12.0, r_px * 0.28)
        # Disk side band
        od.rectangle((lx_cur - dx_px * 0.5, ly0 - r_px, lx_cur + dx_px * 0.5, ly0 + r_px), fill=(27, 127, 92, 135))
        # Back & front ellipse faces
        od.ellipse((lx_cur - dx_px * 0.5 - ell_rx, ly0 - r_px, lx_cur - dx_px * 0.5 + ell_rx, ly0 + r_px), fill=(27, 127, 92, 110), outline=(21, 105, 75, 230), width=3)
        od.ellipse((lx_cur + dx_px * 0.5 - ell_rx, ly0 - r_px, lx_cur + dx_px * 0.5 + ell_rx, ly0 + r_px), fill=(107, 174, 148, 170), outline=(21, 105, 75, 255), width=3)

        # ---- RIGHT: Cylindrical Shell Method (y-axis revolution) ----
        rad_px = x_val * rsx
        h_px = max(16.0, y_val * rsy)
        ell_ry = max(8.0, rad_px * 0.20)
        # Translucent cylindrical shell body
        od.rectangle((rx0 - rad_px, ry0 - h_px, rx0 + rad_px, ry0), fill=(217, 130, 43, 88), outline=(176, 98, 22, 230), width=3)
        # Top & bottom ellipses of cylindrical shell
        od.ellipse((rx0 - rad_px, ry0 - ell_ry, rx0 + rad_px, ry0 + ell_ry), fill=(217, 130, 43, 55), outline=(176, 98, 22, 235), width=3)
        od.ellipse((rx0 - rad_px, ry0 - h_px - ell_ry, rx0 + rad_px, ry0 - h_px + ell_ry), fill=(254, 246, 231, 145), outline=(201, 74, 74, 255), width=3)

        img = Image.alpha_composite(img, overlay).convert("RGB")
        d = ImageDraw.Draw(img)

        # Left radius line R = f(x) & live labels (clean pill above disk top, zero overlap!)
        d.line((lx_cur + dx_px * 0.5, ly0, lx_cur + dx_px * 0.5, ly0 - r_px), fill=C_CRIMSON, width=4)
        draw_pill(
            d, fk, max(168.0, min(544.0, lx_cur + dx_px * 0.5)), ly0 - r_px - 36,
            f"R = {y_val:.2f}", C_CRIMSON_TINT, C_CRIMSON, border=C_CRIMSON,
            size=15, style="semibold", pad_x=10, pad_y=4, align="center",
        )
        draw_rich_text(d, fk, (592, 126), f"x = {x_val:.2f}", fill=C_EMERALD_DARK, style="mono", size=18, anchor="rt")

        # Right shell radius x & height h arrows (label cleanly below bottom ellipse!)
        d.line((rx0, ry0, rx0 + rad_px, ry0), fill=C_CRIMSON, width=4)
        draw_pill(
            d, fk, rx0 + rad_px * 0.5, ry0 + ell_ry + 12,
            f"r = x = {x_val:.2f}", C_CRIMSON_TINT, C_CRIMSON, border=C_CRIMSON,
            size=14, style="semibold", pad_x=9, pad_y=3, align="center",
        )
        d.line((rx0 + rad_px, ry0, rx0 + rad_px, ry0 - h_px), fill=C_EMERALD_DARK, width=4)
        draw_rich_text(d, fk, (1228, 126), f"2πx = {2*math.pi*x_val:.2f}", fill=C_AMBER_DARK, style="mono", size=17, anchor="rt")

        # Unrolled thin rectangular slab inside right inset (width ~ 2*pi*x, height ~ f(x))
        sheet_w = max(24.0, (x_val / 1.8) * 168.0)
        sheet_h = max(18.0, y_val * 136.0)
        sx0 = 1130.0 - sheet_w * 0.5
        sy1 = 414.0
        sy0 = sy1 - sheet_h
        d.polygon(
            [(sx0, sy0), (sx0 + 10, sy0 - 8), (sx0 + sheet_w + 10, sy0 - 8), (sx0 + sheet_w, sy0)],
            fill=(244, 198, 144), outline=C_AMBER_DARK,
        )
        d.polygon(
            [(sx0 + sheet_w, sy0), (sx0 + sheet_w + 10, sy0 - 8), (sx0 + sheet_w + 10, sy1 - 8), (sx0 + sheet_w, sy1)],
            fill=C_AMBER, outline=C_AMBER_DARK,
        )
        d.rectangle((sx0, sy0, sx0 + sheet_w, sy1), fill=C_AMBER_TINT, outline=C_AMBER_DARK, width=3)
        draw_rich_text(d, fk, (1130.0, sy1 + 18), f"周长 2πx = {2*math.pi*x_val:.2f}", fill=C_AMBER_DARK, style="semibold", size=15, anchor="mm")
        draw_rich_text(d, fk, (1130.0, sy0 - 24), f"高 f(x) = {y_val:.2f}", fill=C_EMERALD_DARK, style="semibold", size=15, anchor="mm")
        draw_rich_text(d, fk, (1130.0, 464), "厚 dx → 体积 2πx·f(x)dx", fill=C_INK_2, style="medium", size=14, anchor="mm")

        if preview_dir and frame_idx in (22, 90, 145):
            img.save(preview_dir / f"mech_shell_disk_f{frame_idx:03d}.png")

        proc.stdin.write(img.resize((out_w, out_h), Image.Resampling.LANCZOS).tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


# ---------------------------------------------------------------------------
# Animation 4: Matrix Linear Transformation & Collinear Eigenvectors
# Bound to node-m2-12
# ---------------------------------------------------------------------------
def generate_matrix_eigen_video(
    ffmpeg: str, fk: FontKit, out_path: Path, preview_dir: Optional[Path] = None
) -> None:
    w2, h2 = 1280, 720
    out_w, out_h, fps, total_frames = 640, 360, 30, 180

    # Symmetric matrix A = [[2, 1], [1, 2]] -> lambda1 = 3 along (1,1), lambda2 = 1 along (-1,1)
    # det(A) = 3, tr(A) = 4, real orthogonal eigenbasis!
    ox, oy = 398.0, 368.0
    scale = 64.0

    def to_px(x: float, y: float) -> Tuple[float, float]:
        return (ox + x * scale, oy - y * scale)

    def mat_vec(m: Tuple[float, float, float, float], x: float, y: float) -> Tuple[float, float]:
        return (m[0] * x + m[1] * y, m[2] * x + m[3] * y)

    base = draw_botanical_bg(w2, h2)
    bd = ImageDraw.Draw(base)

    # Left coordinate card & Right eigen-readout card
    bd.rounded_rectangle((32, 92, 772, 644), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)
    bd.rounded_rectangle((796, 92, 1248, 644), radius=22, fill=C_SURFACE, outline=C_BORDER, width=2)

    # Static background reference grid on left card
    for g in range(-4, 5):
        gx = ox + g * scale
        gy = oy - g * scale
        if 56 <= gx <= 748:
            bd.line((gx, 114, gx, 622), fill=(238, 243, 240), width=1)
        if 114 <= gy <= 622:
            bd.line((56, gy, 748, gy), fill=(238, 243, 240), width=1)

    # Eigenspace invariant lines (y = x and y = -x)
    draw_dashed_line(bd, to_px(-3.6, -3.6), to_px(3.6, 3.6), color=(155, 206, 184), width=3, dash=12, gap=8)
    draw_dashed_line(bd, to_px(-3.4, 3.4), to_px(3.4, -3.4), color=(184, 205, 198), width=3, dash=12, gap=8)

    # Main Cartesian axes
    draw_arrow(bd, (62, oy), (744, oy), color=C_INK_3, width=3, head_len=11)
    draw_arrow(bd, (ox, 620), (ox, 116), color=C_INK_3, width=3, head_len=11)
    draw_rich_text(bd, fk, (736, oy + 22), "x", fill=C_INK_2, style="semibold", size=20, anchor="mm")
    draw_rich_text(bd, fk, (ox - 22, 124), "y", fill=C_INK_2, style="semibold", size=20, anchor="mm")
    draw_pill(bd, fk, 52, 110, "虚线：特征子空间 span{v_1} 与 span{v_2}", C_EMERALD_TINT, C_EMERALD_DARK, border=(185, 222, 201), size=16)

    # Right panel top formula card
    bd.rounded_rectangle((818, 114, 1226, 250), radius=16, fill=C_EMERALD_TINT, outline=(185, 222, 201), width=2)
    draw_rich_text(bd, fk, (838, 130), "实对称矩阵与特征方程", fill=C_EMERALD_DARK, style="semibold", size=19)
    draw_rich_text(bd, fk, (838, 166), "A = [[2, 1], [1, 2]]   (A^T = A)", fill=C_INK, style="mono", size=19)
    draw_rich_text(bd, fk, (838, 206), "|λE - A| = (λ - 3)(λ - 1) = 0", fill=C_DEEP_PINE, style="semibold", size=20)

    # Right panel bottom exam tip
    bd.rounded_rectangle((818, 542, 1226, 622), radius=14, fill=C_AMBER_TINT, outline=(238, 206, 162), width=2)
    draw_rich_text(bd, fk, (836, 558), "线代核心结论（数二必背）", fill=C_AMBER_DARK, style="semibold", size=17)
    draw_rich_text(bd, fk, (836, 588), "tr(A)=λ_1+λ_2=4   ·   |A|=λ_1λ_2=3 (面积 3×)", fill=C_INK, style="medium", size=16)

    draw_header_and_footer(
        bd,
        fk,
        w2,
        h2,
        tag="考研数学二 · node-m2-12",
        title="矩阵线性变换 · 特征向量共线伸缩",
        right_badge="Av = λv · 实对称正交对角化",
        footer_text="一般向量 u 经变换后发生方向偏转   ·   特征向量 v_1, v_2 始终共线仅伸缩 λ_1=3, λ_2=1 且彼此正交",
    )

    proc = open_webm_pipe(ffmpeg, out_path, out_w, out_h, fps, "215k")
    assert proc.stdin is not None

    # Inner clipping box for the left coordinate plot (guarantees deformed grid never overflows card!)
    cx0, cy0, cx1, cy1 = 46, 106, 758, 630

    for frame_idx in range(total_frames):
        phase = frame_idx / total_frames
        # Smooth morph I -> A (0..0.44), hold at A (0.44..0.68), smooth morph A -> I (0.68..0.94), pause at I (0.94..1.00)
        if phase < 0.44:
            s = smoothstep(phase / 0.44)
        elif phase < 0.68:
            s = 1.0
        elif phase < 0.94:
            s = 1.0 - smoothstep((phase - 0.68) / 0.26)
        else:
            s = 0.0

        # Interpolated linear operator M(s) = (1-s)I + sA
        m = (1.0 + s * 1.0, s * 1.0, s * 1.0, 1.0 + s * 1.0)
        det_m = m[0] * m[3] - m[1] * m[2]
        lam1_cur = 1.0 + 2.0 * s  # 1.0 -> 3.0
        lam2_cur = 1.0            # stays 1.0

        img = base.copy().convert("RGBA")
        # Draw deforming grid/square/ellipse onto clipped plot-area canvas (strictly inside left card!)
        plot_overlay = Image.new("RGBA", (cx1 - cx0, cy1 - cy0), (0, 0, 0, 0))
        od = ImageDraw.Draw(plot_overlay)

        def to_plot_px(x: float, y: float) -> Tuple[float, float]:
            px, py = to_px(x, y)
            return (px - cx0, py - cy0)

        # 1. Deforming grid lines strictly clipped inside left coordinate card
        for k in (-2, -1, 0, 1, 2):
            p_a = to_plot_px(*mat_vec(m, k, -2.0))
            p_b = to_plot_px(*mat_vec(m, k, 2.0))
            od.line((p_a, p_b), fill=(107, 174, 148, 85), width=2)
            p_c = to_plot_px(*mat_vec(m, -2.0, k))
            p_d = to_plot_px(*mat_vec(m, 2.0, k))
            od.line((p_c, p_d), fill=(107, 174, 148, 85), width=2)

        # 2. Deforming Unit Square [0,1]^2 (proves area scales by |M(s)| = 1 -> 3!)
        sq_pts = [to_plot_px(*mat_vec(m, cx, cy)) for cx, cy in ((0, 0), (1, 0), (1, 1), (0, 1))]
        od.polygon(sq_pts, fill=(27, 127, 92, 52), outline=(27, 127, 92, 180), width=2)

        # 3. Deforming Unit Circle -> Principal-Axis Ellipse aligned with v1, v2
        ell_pts = []
        for k in range(65):
            th = (k / 64.0) * 2.0 * math.pi
            ex, ey = mat_vec(m, math.cos(th), math.sin(th))
            ell_pts.append(to_plot_px(ex, ey))
        od.line(ell_pts, fill=(47, 91, 79, 175), width=3)

        overlay = Image.new("RGBA", (w2, h2), (0, 0, 0, 0))
        overlay.paste(plot_overlay, (cx0, cy0))
        img = Image.alpha_composite(img, overlay).convert("RGB")
        d = ImageDraw.Draw(img)

        # 4. Three vectors:
        v1_x, v1_y = mat_vec(m, 0.9, 0.9)
        v2_x, v2_y = mat_vec(m, -1.0, 1.0)
        u_x, u_y = mat_vec(m, 1.4, 0.0)
        u_angle_deg = math.degrees(math.atan2(u_y, u_x))

        draw_dashed_line(d, (ox, oy), to_px(1.4, 0.0), color=(235, 168, 168), width=3, dash=8, gap=6)

        p_v1 = to_px(v1_x, v1_y)
        p_v2 = to_px(v2_x, v2_y)
        p_u = to_px(u_x, u_y)

        draw_arrow(d, (ox, oy), p_v1, color=C_EMERALD, width=6, head_len=16)
        draw_arrow(d, (ox, oy), p_v2, color=C_DEEP_PINE, width=6, head_len=15)
        draw_arrow(d, (ox, oy), p_u, color=C_CRIMSON, width=5, head_len=15)

        if u_angle_deg > 1.5:
            arc_r = 68
            d.arc((ox - arc_r, oy - arc_r, ox + arc_r, oy + arc_r), start=-u_angle_deg, end=0.0, fill=C_CRIMSON, width=3)

        # Vector labels (safely offset inside left card)
        draw_pill(d, fk, p_v1[0] - 12, p_v1[1] - 42, f"v_1 ({lam1_cur:.1f}× 共线)", C_EMERALD_TINT, C_EMERALD_DARK, border=C_EMERALD, size=15, style="semibold", pad_x=10, pad_y=4, align="center")
        draw_pill(d, fk, p_v2[0] - 58, p_v2[1] - 38, f"v_2 ({lam2_cur:.1f}× 共线)", C_SUBTLE, C_DEEP_PINE, border=C_DEEP_PINE, size=15, style="semibold", pad_x=10, pad_y=4, align="center")
        draw_pill(d, fk, min(615.0, p_u[0] + 10), p_u[1] + 10, f"u 偏转 {u_angle_deg:.1f}°", C_CRIMSON_TINT, C_CRIMSON, border=C_CRIMSON, size=15, style="semibold", pad_x=10, pad_y=4, align="left")

        # Right live telemetry panel (use style="semibold" for CJK + numeric labels -> ZERO tofu!)
        d.rounded_rectangle((818, 270, 1226, 524), radius=16, fill=C_SUBTLE, outline=C_BORDER, width=2)
        draw_rich_text(d, fk, (838, 286), f"实时变换进度  t = {s:.2f}", fill=C_INK, style="semibold", size=19)

        rows = [
            (328, "特征向量 v_1=(1,1)^T", f"伸缩 {lam1_cur:.2f}× · 偏转 0.0°", C_EMERALD_DARK),
            (366, "特征向量 v_2=(-1,1)^T", f"伸缩 {lam2_cur:.2f}× · 偏转 0.0°", C_DEEP_PINE),
            (404, "一般向量 u=(1,0)^T", f"方向偏转 +{u_angle_deg:4.1f}°", C_CRIMSON),
        ]
        for ry, lbl, val, col in rows:
            draw_rich_text(d, fk, (838, ry), lbl, fill=C_INK_2, style="medium", size=16)
            draw_rich_text(d, fk, (1208, ry), val, fill=col, style="semibold", size=16, anchor="rt")

        # Determinant area bar
        draw_rich_text(d, fk, (838, 452), "单位正方形面积 |M(t)|", fill=C_DEEP_PINE, style="semibold", size=17)
        draw_rich_text(d, fk, (1208, 452), f"{det_m:.2f} / 3.00", fill=C_EMERALD_DARK, style="mono", size=17, anchor="rt")
        bar_w = int(370 * clamp01(det_m / 3.0))
        d.rounded_rectangle((838, 486, 1208, 504), radius=8, fill=C_SURFACE, outline=C_BORDER, width=1)
        d.rounded_rectangle((838, 486, 838 + max(12, bar_w), 504), radius=8, fill=C_EMERALD)

        if preview_dir and frame_idx in (10, 62, 102):
            img.save(preview_dir / f"mech_matrix_eigen_f{frame_idx:03d}.png")

        proc.stdin.write(img.resize((out_w, out_h), Image.Resampling.LANCZOS).tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}:\n{stderr}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate v3.9.0 VP9 looping mechanism micro-animations (<= 250 KB each).")
    repo_root = Path(__file__).resolve().parents[2]
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=repo_root / "public" / "assets" / "media",
        help="Target directory for .webm outputs",
    )
    parser.add_argument(
        "--preview-dir",
        type=Path,
        default=None,
        help="Optional directory to dump keyframe PNGs for visual inspection",
    )
    parser.add_argument("--ffmpeg", type=str, default=None, help="Optional explicit ffmpeg binary path")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    ffmpeg = find_ffmpeg(args.ffmpeg)
    fk = FontKit()
    out_dir: Path = args.output_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    preview_dir: Optional[Path] = args.preview_dir
    if preview_dir is not None:
        preview_dir.mkdir(parents=True, exist_ok=True)

    jobs = [
        ("dna-replication-fork.webm", generate_dna_replication_fork),
        ("pcr-amplification.webm", generate_pcr_amplification),
        ("shell-vs-disk-volume.webm", generate_shell_vs_disk_video),
        ("matrix-eigen-deform.webm", generate_matrix_eigen_video),
    ]

    for filename, fn in jobs:
        target = out_dir / filename
        fn(ffmpeg, fk, target, preview_dir)
        size = target.stat().st_size
        status = "OK" if 1024 < size <= MAX_WEBM_BYTES else "FAIL"
        print(f"[{status}] {filename}: {size / 1024:.1f} KB ({size} B)")
        if status != "OK":
            raise RuntimeError(
                f"Size validation failed for {target}: {size} B (expected 1024 < size <= {MAX_WEBM_BYTES} B)"
            )


if __name__ == "__main__":
    main()
