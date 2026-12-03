"""用睡觉/待机精灵生成 macOS 应用图标（圆角底 + 居中猫），输出 icon.icns。"""
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
ICONSET = BUILD / "icon.iconset"
BUILD.mkdir(exist_ok=True)
ICONSET.mkdir(exist_ok=True)

SIZE = 1024
PAD = 132

sprite = Image.open(ROOT / "assets" / "sprites" / "cat-idle.png").convert("RGBA")

# 裁掉透明边
bbox = sprite.getbbox()
cat = sprite.crop(bbox)

scale = min((SIZE - PAD * 2) / cat.width, (SIZE - PAD * 2) / cat.height)
cat = cat.resize((round(cat.width * scale), round(cat.height * scale)), Image.LANCZOS)

master = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
draw = ImageDraw.Draw(master)
draw.rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=200, fill=(255, 240, 219, 255))
# 顶部一点暖色渐变
overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)
for i in range(260):
    alpha = int(26 * (1 - i / 260))
    od.line([(0, i), (SIZE, i)], fill=(255, 196, 120, alpha))
mask = Image.new("L", (SIZE, SIZE), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=200, fill=255)
master = Image.composite(overlay, master, mask)

x = (SIZE - cat.width) // 2
y = SIZE - PAD - cat.height + 30
master.paste(cat, (x, y), cat)
master.save(BUILD / "icon.png")

sizes = {
    "icon_16x16.png": 16,
    "icon_16x16@2x.png": 32,
    "icon_32x32.png": 32,
    "icon_32x32@2x.png": 64,
    "icon_128x128.png": 128,
    "icon_128x128@2x.png": 256,
    "icon_256x256.png": 256,
    "icon_256x256@2x.png": 512,
    "icon_512x512.png": 512,
    "icon_512x512@2x.png": 1024,
}
for name, size in sizes.items():
    master.resize((size, size), Image.LANCZOS).save(ICONSET / name)

subprocess.run(["iconutil", "-c", "icns", str(ICONSET), "-o", str(BUILD / "icon.icns")], check=True)
print("icon ->", BUILD / "icon.icns")
