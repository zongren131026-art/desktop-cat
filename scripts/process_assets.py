"""把绿幕状态图抠成透明 PNG，统一 512x512 画布、底部居中锚点，生成托盘图标。"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SRC_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("../images")
OUT_DIR = Path("assets/sprites")
OUT_DIR.mkdir(parents=True, exist_ok=True)

CANVAS = 512
MAX_SIDE = 440
BOTTOM_MARGIN = 16

STATES = ["ref", "cat-idle", "cat-eat", "cat-happy", "cat-sleep", "cat-walk", "cat-drag"]


def key_green(img: Image.Image) -> Image.Image:
    arr = np.asarray(img.convert("RGBA")).astype(np.float32)
    rgb = arr[..., :3]

    # 用四周边框像素的中位数作为实际绿幕颜色
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    key = np.median(border, axis=0)

    dist = np.linalg.norm(rgb - key, axis=-1)
    alpha = np.clip((dist - 30.0) / (90.0 - 30.0), 0.0, 1.0)

    # 背景有淡淡的绿色渐变时，距离法会残留半透明绿斑，单独清掉浅绿像素
    g_dom = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    pale_green = (g_dom > 12) & (rgb[..., 1] > 160)
    alpha = np.where(pale_green, 0.0, alpha)

    # despill：半透明边缘把绿色压到 r/b 的最大值，去掉绿边
    g = rgb[..., 1]
    rb_max = np.maximum(rgb[..., 0], rgb[..., 2])
    edge = alpha < 0.999
    rgb[..., 1] = np.where(edge, np.minimum(g, rb_max + 8), g)

    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def normalize(img: Image.Image) -> Image.Image:
    arr = np.asarray(img)
    mask = arr[..., 3] > 12
    ys, xs = np.where(mask)
    if len(xs) == 0:
        raise ValueError("抠图后没有内容")
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    cat = img.crop(box)

    scale = min(MAX_SIDE / cat.width, MAX_SIDE / cat.height, 1.0)
    if scale < 1.0:
        cat = cat.resize(
            (max(1, int(cat.width * scale)), max(1, int(cat.height * scale))),
            Image.LANCZOS,
        )

    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    x = (CANVAS - cat.width) // 2
    y = CANVAS - BOTTOM_MARGIN - cat.height
    canvas.paste(cat, (x, y), cat)
    return canvas


def make_tray():
    def draw(size: int) -> Image.Image:
        s = size / 22.0
        im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        black = (0, 0, 0, 255)
        # 耳朵
        d.polygon([(4 * s, 10 * s), (6 * s, 2.5 * s), (9.5 * s, 9 * s)], fill=black)
        d.polygon([(12.5 * s, 9 * s), (16 * s, 2.5 * s), (18 * s, 10 * s)], fill=black)
        # 头
        d.ellipse([4 * s, 7 * s, 18 * s, 20 * s], fill=black)
        # 眼睛挖空
        for ex in (8.2, 13.8):
            d.ellipse([(ex - 1.1) * s, 12 * s, (ex + 1.1) * s, 14.2 * s], fill=(0, 0, 0, 0))
        return im

    draw(22).save("assets/trayTemplate.png")
    draw(44).save("assets/trayTemplate@2x.png")


for name in STATES:
    src = SRC_DIR / f"{name}.png"
    if not src.exists():
        print(f"skip {name}: not found")
        continue
    img = key_green(Image.open(src))
    out = normalize(img)
    out.save(OUT_DIR / f"{name}.png")
    print(f"{name}: -> {OUT_DIR / name}.png")

make_tray()
print("tray icon -> assets/trayTemplate.png")
