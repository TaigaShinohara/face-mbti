"""assets/type-*.jpg の背景を抜き、assets/animals.js に埋め込む。

使い方: python3 tools/cut_animals.py（Pillow が必要）
index.html を直接開いてもシェア画像に描けるよう、別ファイルではなく data URI にする。
"""
import base64
import io
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / "assets"
SIZE = 640
# 背景と体の色が近い動物は、色の差の許容を個別に決める
TOLERANCE = {"isfj": 5, "isfp": 11, "istj": 11, "infj": 11, "istp": 22}


def drop_specks(mask):
    """顔につながっていない小さなゴミを消す。"""
    n = SIZE // 2
    small = [v > 120 for v in mask.resize((n, n), Image.BOX).getdata()]
    keep = [0] * (n * n)
    for start in range(n * n):
        if not small[start]:
            continue
        group, todo = [], [start]
        small[start] = False
        while todo:
            i = todo.pop()
            group.append(i)
            for j in (i - n, i + n, i - 1 if i % n else -1, i + 1 if (i + 1) % n else -1):
                if 0 <= j < n * n and small[j]:
                    small[j] = False
                    todo.append(j)
        if len(group) >= n * n * 0.01:
            for i in group:
                keep[i] = 255
    area = Image.new("L", (n, n))
    area.putdata(keep)
    return ImageChops.darker(mask, area.resize(mask.size, Image.NEAREST))


def cut(path):
    code = path.stem[5:]
    im = Image.open(path).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    work, key = im.filter(ImageFilter.MedianFilter(7)), (255, 0, 255)
    last = SIZE - 1
    for i in range(0, SIZE, 16):
        for p in ((i, 0), (i, last), (0, i), (last, i)):
            if work.getpixel(p) != key:
                ImageDraw.floodfill(work, p, key, thresh=TOLERANCE.get(code, 14))
    r, g, b = ImageChops.difference(work, Image.new("RGB", im.size, key)).split()
    mask = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v else 0)
    mask = drop_specks(mask)
    mask = mask.filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 150 else 0)
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.9))
    im = im.convert("RGBA")
    im.putalpha(mask)
    out = io.BytesIO()
    im.crop(mask.getbbox()).save(out, "WEBP", quality=80, method=6)
    return code.upper(), out.getvalue()


def main():
    paths = sorted(ASSETS.glob("type-*.jpg"))
    if len(paths) != 16:
        sys.exit("type-*.jpg が16枚ありません")
    with ProcessPoolExecutor(4) as pool:
        done = list(pool.map(cut, paths))
    lines = ['  %s: "data:image/webp;base64,%s"' % (c, base64.b64encode(b).decode()) for c, b in done]
    (ASSETS / "animals.js").write_text(
        "/* 背景を抜いた16タイプの動物。tools/cut_animals.py が作るので、手で直さない。 */\n"
        "window.FaceAnimals = {\n" + ",\n".join(lines) + "\n};\n", encoding="utf-8")
    print("animals.js", round(sum(len(b) for _, b in done) / 1024), "KB")


if __name__ == "__main__":
    main()
