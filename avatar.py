# Regenerate avatar.json (pixel portrait + auto-extracted color theme) from your
# GitHub avatar or a local image:
#   python3 avatar.py [N] [path/to/photo.png|jpg|webp]
import colorsys
import hashlib
import io
import json
import math
import sys
import urllib.request
from collections import Counter
from PIL import Image

LOGIN = 'inmsuvo'
N = int(sys.argv[1]) if len(sys.argv) > 1 else 80
LEVELS = 8
src = sys.argv[2] if len(sys.argv) > 2 else ''


def hex_hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb(h % 1.0, max(0.0, min(1.0, l)), max(0.0, min(1.0, s)))
    return f'#{round(r * 255):02X}{round(g * 255):02X}{round(b * 255):02X}'


def extract_theme(img_rgb):
    """Find the dominant vivid hue in the pfp and build a cohesive dark UI theme."""
    small = img_rgb.resize((96, 96), Image.Resampling.LANCZOS)
    pixels = list(small.get_flattened_data() if hasattr(small, 'get_flattened_data') else small.getdata())

    bins = [0.0] * 36
    sum_cos = [0.0] * 36
    sum_sin = [0.0] * 36
    sum_sat = [0.0] * 36
    total_w = 0.0

    for r, g, b in pixels:
        R, G, B = r / 255.0, g / 255.0, b / 255.0
        h, s, v = colorsys.rgb_to_hsv(R, G, B)
        # Skip near-black, near-white, and desaturated grays so theme follows real color
        if s < 0.22 or v < 0.18:
            continue
        w = (s ** 2.2) * (0.25 + 0.75 * v)
        idx = int(h * 36) % 36
        angle = h * 2.0 * math.pi
        bins[idx] += w
        sum_cos[idx] += math.cos(angle) * w
        sum_sin[idx] += math.sin(angle) * w
        sum_sat[idx] += s * w
        total_w += w

    # Monochrome fallback when avatar is purely black/white/gray
    if total_w < len(pixels) * 0.025:
        return {
            'name': 'mono',
            'hue': 0,
            'bg': '#0D0E11',
            'empty': '#1A1C22',
            'line': '#2A2D36',
            'text': '#F2F4F8',
            'dim': '#959AA6',
            'blue': '#D4D9E2',
            'ink': '#8A92A0',
            'b300': '#E5E8EE',
            'b200': '#F0F2F6',
            'b100': '#F8F9FB',
            'b700': '#464C59',
            'ramp': ['#343842', '#4D5361', '#687080', '#848C9E', '#A1A8B8', '#BCC2CF', '#D8DCE5', '#F2F4F8'],
        }

    # Pick strongest hue bucket (smoothing slightly with adjacent buckets for stability)
    smoothed = [bins[(i - 1) % 36] * 0.5 + bins[i] + bins[(i + 1) % 36] * 0.5 for i in range(36)]
    best = max(range(36), key=lambda i: smoothed[i])

    # Circular mean across the winning bucket and its immediate neighbors
    sc = sum(sum_cos[(best + d) % 36] for d in (-1, 0, 1))
    ss = sum(sum_sin[(best + d) % 36] for d in (-1, 0, 1))
    sw = sum(bins[(best + d) % 36] for d in (-1, 0, 1)) or 1.0
    hue = (math.atan2(ss, sc) / (2.0 * math.pi)) % 1.0
    avg_s = sum(sum_sat[(best + d) % 36] for d in (-1, 0, 1)) / sw

    # Keep yellow/lime readable and red/pink/blue/green crisp on dark cards
    hue_deg = round(hue * 360) % 360
    acc_s = max(0.58, min(0.88, avg_s * 0.92))
    bg_s = max(0.32, min(0.46, avg_s * 0.48))

    # Adjust accent lightness slightly for hues with high perceived brightness (yellow/cyan)
    if 45 <= hue_deg <= 190:
        acc_l, ink_l = 0.56, 0.41
    else:
        acc_l, ink_l = 0.60, 0.46

    ramp = [
        hex_hsl(hue, acc_s * 0.62, 0.27),
        hex_hsl(hue, acc_s * 0.72, 0.36),
        hex_hsl(hue, acc_s * 0.80, 0.46),
        hex_hsl(hue, acc_s * 0.88, 0.56),
        hex_hsl(hue, acc_s * 0.86, 0.66),
        hex_hsl(hue, acc_s * 0.82, 0.76),
        hex_hsl(hue, acc_s * 0.78, 0.86),
        hex_hsl(hue, acc_s * 0.65, 0.95),
    ]

    return {
        'name': 'auto',
        'hue': hue_deg,
        'bg': hex_hsl(hue, bg_s, 0.07),
        'empty': hex_hsl(hue, bg_s * 0.92, 0.125),
        'line': hex_hsl(hue, bg_s * 0.85, 0.20),
        'text': hex_hsl(hue, 0.45, 0.95),
        'dim': hex_hsl(hue, 0.22, 0.65),
        'blue': hex_hsl(hue, acc_s, acc_l),       # primary accent (kept key name for compat)
        'ink': hex_hsl(hue, acc_s * 0.86, ink_l), # secondary mid accent
        'b300': hex_hsl(hue, acc_s * 0.88, 0.77),
        'b200': hex_hsl(hue, acc_s * 0.85, 0.85),
        'b100': hex_hsl(hue, acc_s * 0.75, 0.91),
        'b700': hex_hsl(hue, acc_s * 0.70, 0.31),
        'ramp': ramp,
    }


def detect_bg_mask(px, n, has_alpha):
    """Detect outer backdrop automatically (alpha, dominant border color, or near-white)."""
    bg = [0] * (n * n)
    if has_alpha:
        for y in range(n):
            for x in range(n):
                if px[x, y][3] < 128:
                    bg[y * n + x] = 1
        return bg

    # Sample the outer 2px border to find dominant solid/gradient backdrop color
    border = []
    for y in range(n):
        for x in range(n):
            if x < 2 or x >= n - 2 or y < 2 or y >= n - 2:
                r, g, b, _ = px[x, y]
                border.append((r, g, b))

    buckets = Counter((r // 20, g // 20, b // 20) for r, g, b in border)
    top_bucket, top_count = buckets.most_common(1)[0]
    cluster = [c for c in border if (c[0] // 20, c[1] // 20, c[2] // 20) == top_bucket]
    br = sum(c[0] for c in cluster) / len(cluster)
    bg_g = sum(c[1] for c in cluster) / len(cluster)
    bb = sum(c[2] for c in cluster) / len(cluster)
    bh, bs, bv = colorsys.rgb_to_hsv(br / 255.0, bg_g / 255.0, bb / 255.0)

    use_cluster = top_count >= len(border) * 0.18

    for y in range(n):
        for x in range(n):
            r, g, b, _ = px[x, y]
            R, G, B = r / 255.0, g / 255.0, b / 255.0
            h, s, v = colorsys.rgb_to_hsv(R, G, B)
            i = y * n + x
            if use_cluster and bs > 0.25:
                # Colored backdrop (red, blue, green, purple, etc.): match hue + decent saturation
                dh = min(abs(h - bh), 1.0 - abs(h - bh))
                dist = math.sqrt((r - br) ** 2 + (g - bg_g) ** 2 + (b - bb) ** 2)
                if dist < 115 or (dh < 0.06 and s > 0.28 and v > 0.18):
                    bg[i] = 1
            elif use_cluster:
                # Neutral backdrop (white, black, gray)
                dist = math.sqrt((r - br) ** 2 + (g - bg_g) ** 2 + (b - bb) ** 2)
                if dist < 42 and s < 0.14:
                    bg[i] = 1
            else:
                lum = 0.2126 * R + 0.7152 * G + 0.0722 * B
                if lum > 0.86 and (max(R, G, B) - min(R, G, B)) < 0.08:
                    bg[i] = 1
    return bg


def main():
    if src:
        raw = open(src, 'rb').read()
    else:
        req = urllib.request.Request(
            f'https://avatars.githubusercontent.com/{LOGIN}?s=460',
            headers={'User-Agent': 'inmsuvo-profile-cards/1.0'},
        )
        raw = urllib.request.urlopen(req, timeout=20).read()

    source_hash = hashlib.sha256(raw).hexdigest()[:12]
    im = Image.open(io.BytesIO(raw))
    has_alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
    theme = extract_theme(im.convert('RGB'))

    im_rgba = im.convert('RGBA').resize((N, N), Image.Resampling.LANCZOS)
    px = im_rgba.load()

    L = [0.0] * (N * N)
    for y in range(N):
        for x in range(N):
            r, g, b, _ = px[x, y]
            L[y * N + x] = 0.2126 * (r / 255.0) + 0.7152 * (g / 255.0) + 0.0722 * (b / 255.0)

    bg = detect_bg_mask(px, N, has_alpha)

    seen = [0] * (N * N)
    st = []
    for i in range(N):
        st.extend([i, (N - 1) * N + i, i * N, i * N + N - 1])
    while st:
        i = st.pop()
        if seen[i] or not bg[i]:
            continue
        seen[i] = 1
        x, y = i % N, i // N
        if x > 0:
            st.append(i - 1)
        if x < N - 1:
            st.append(i + 1)
        if y > 0:
            st.append(i - N)
        if y < N - 1:
            st.append(i + N)

    lv = [
        '0' if seen[i] else str(1 + min(LEVELS - 1, int(round(max(0.0, min(1.0, L[i])) * (LEVELS - 1)))))
        for i in range(N * N)
    ]
    rows = [''.join(lv[y * N:(y + 1) * N]) for y in range(N)]

    out = {
        'n': N,
        'levels': LEVELS,
        'sourceHash': source_hash,
        'theme': theme,
        'rows': rows,
    }
    with open('avatar.json', 'w') as f:
        json.dump(out, f)

    print(
        f"avatar.json {N}x{N} bg={sum(seen)}/{N * N} "
        f"hash={source_hash} hue={theme['hue']} accent={theme['blue']} bg_col={theme['bg']}"
    )


if __name__ == '__main__':
    main()
