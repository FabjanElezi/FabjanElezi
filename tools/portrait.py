"""Turn a photo into the pixel portrait used by the header card.
Usage: python3 tools/portrait.py photo.jpg [left top size]  ->  writes data/portrait.json
Needs Pillow (pip install pillow). Run it once; only the JSON goes into the repo, not the photo.
A light, plain background is removed (flood fill from the edges)."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

N = 46  # squares per side
img = Image.open(sys.argv[1]).convert("RGB")
if len(sys.argv) == 5:
    l, t, s = map(int, sys.argv[2:5])
    img = img.crop((l, t, l + s, t + s))
else:
    img = ImageOps.fit(img, (min(img.size),) * 2)

# mark the background: flood fill near-white areas that touch the border
work = img.resize((256, 256), Image.LANCZOS)
KEY = (255, 0, 255)
for x, y in [(0, 0), (255, 0), (0, 255), (255, 255), (128, 0), (0, 128), (255, 128)]:
    if min(work.getpixel((x, y))) > 200:
        ImageDraw.floodfill(work, (x, y), KEY, thresh=40)
mask = Image.new("L", work.size, 0)
mask.putdata([255 if p == KEY else 0 for p in (work.get_flattened_data() if hasattr(work, "get_flattened_data") else work.getdata())])
mask = mask.resize((N, N), Image.BOX)

gray = img.convert("L").resize((N, N), Image.LANCZOS)
fg = [gray.getpixel((x, y)) for y in range(N) for x in range(N) if mask.getpixel((x, y)) <= 128]
fg.sort()
lo, hi = fg[int(len(fg) * 0.02)], fg[int(len(fg) * 0.98)]  # stretch contrast on the person only
grid = []
for y in range(N):
    row = []
    for x in range(N):
        if mask.getpixel((x, y)) > 128:
            row.append(0)  # background -> no square
        else:
            v = min(1, max(0, (gray.getpixel((x, y)) - lo) / max(1, hi - lo)))
            row.append(round(max(0.07, v ** 1.35), 3))
    grid.append(row)
out = Path(__file__).resolve().parent.parent / "data" / "portrait.json"
out.write_text(json.dumps(grid))
print(f"wrote {out}")
