# Regenerate avatar.json from your GitHub avatar or a local image:
#   python3 avatar.py [N] [path/to/photo.png|jpg|webp]
import io
import json
import sys
import urllib.request
from PIL import Image

N = int(sys.argv[1]) if len(sys.argv) > 1 else 80
LEVELS = 8
src = sys.argv[2] if len(sys.argv) > 2 else ''

if src:
    im = Image.open(src)
else:
    data = urllib.request.urlopen('https://avatars.githubusercontent.com/inmsuvo?s=460').read()
    im = Image.open(io.BytesIO(data))

has_alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
im_rgba = im.convert('RGBA').resize((N, N), Image.Resampling.LANCZOS)
px = im_rgba.load()

L = [0.0] * (N * N)
bg = [0] * (N * N)
for y in range(N):
    for x in range(N):
        r, g, b, a = px[x, y]
        R, G, B = r / 255.0, g / 255.0, b / 255.0
        i = y * N + x
        L[i] = 0.2126 * R + 0.7152 * G + 0.0722 * B
        if has_alpha:
            bg[i] = 1 if a < 128 else 0
        elif R > 0.35 and (R - max(G, B)) > 0.22:
            # Remove bright red backdrop used in the current avatar
            bg[i] = 1
        elif L[i] > 0.86 and (max(R, G, B) - min(R, G, B)) < 0.08:
            # Fallback for near-white studio backdrops
            bg[i] = 1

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
    if x > 0: st.append(i - 1)
    if x < N - 1: st.append(i + 1)
    if y > 0: st.append(i - N)
    if y < N - 1: st.append(i + N)

lv = [
    '0' if seen[i] else str(1 + min(LEVELS - 1, int(round(max(0.0, min(1.0, L[i])) * (LEVELS - 1)))))
    for i in range(N * N)
]
rows = [''.join(lv[y * N:(y + 1) * N]) for y in range(N)]
with open('avatar.json', 'w') as f:
    json.dump({'n': N, 'levels': LEVELS, 'rows': rows}, f)
print(f'avatar.json {N}x{N} background {sum(seen)} of {N * N}')
