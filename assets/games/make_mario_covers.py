"""把马里奥 logo 合成到像素风渐变背景，生成 600x900 竖版封面。"""
from PIL import Image, ImageDraw, ImageFont
import os

D = os.path.dirname(os.path.abspath(__file__))

# 像素风配色的封面：(输出名, logo 文件, 背景主色, 背景副色, 装饰色, 底部名字)
COVERS = [
    ("mario-wonder.jpg", "mario-wonder-logo.png", (60, 130, 220), (120, 80, 200), (255, 220, 90), "WONDER"),
    ("mario-kart7.jpg",  "mario-kart7-logo.png",  (230, 80, 90),  (250, 160, 70),  (255, 240, 200), "KART 7"),
    ("mario-bros.jpg",   "mario-world-logo.png",  (50, 150, 90),  (110, 200, 120), (255, 235, 120), "BROS."),
]

W, H = 600, 900

def pixel_gradient(c1, c2):
    """生成带像素块质感的纵向渐变背景。"""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    step = 15  # 像素块大小
    for y in range(0, H, step):
        t = y / H
        r = int(c1[0] * (1 - t) + c2[0] * t)
        g = int(c1[1] * (1 - t) + c2[1] * t)
        b = int(c1[2] * (1 - t) + c2[2] * t)
        d.rectangle([0, y, W, y + step], fill=(r, g, b))
    return img

def add_pixel_deco(img, color):
    """加像素方块装饰（星星/砖块感）。"""
    d = ImageDraw.Draw(img)
    import random
    random.seed(7)
    for _ in range(36):
        x = random.randrange(0, W, 30)
        y = random.randrange(60, H - 120, 30)
        s = random.choice([8, 12, 16])
        alpha = random.choice([0.10, 0.14, 0.18])
        c = tuple(min(255, int(v + (255 - v) * alpha)) for v in color)
        d.rectangle([x, y, x + s, y + s], fill=c)

def main():
    for out, logo, c1, c2, deco, name in COVERS:
        img = pixel_gradient(c1, c2)
        add_pixel_deco(img, deco)

        # 贴 logo（等比缩放，居中偏上）
        lp = os.path.join(D, logo)
        if os.path.exists(lp):
            lg = Image.open(lp).convert("RGBA")
            maxw = int(W * 0.86)
            ratio = maxw / lg.width
            nh = int(lg.height * ratio)
            # 若太高再限制高度
            if nh > 380:
                ratio = 380 / lg.height
                nh = 380
                maxw = int(lg.width * ratio)
            lg = lg.resize((maxw, nh), Image.LANCZOS)
            px = (W - maxw) // 2
            py = 170
            img.paste(lg, (px, py), lg)

        # 底部像素条 + 游戏名
        d = ImageDraw.Draw(img)
        d.rectangle([0, H - 190, W, H], fill=(28, 32, 52))
        for i in range(0, W, 30):
            d.rectangle([i, H - 190, i + 15, H - 182], fill=deco)
        try:
            font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 62)
        except Exception:
            font = ImageFont.load_default()
        bbox = d.textbbox((0, 0), name, font=font)
        tw = bbox[2] - bbox[0]
        d.text(((W - tw) // 2, H - 155), name, fill=(255, 255, 255), font=font)

        img.save(os.path.join(D, out), quality=90)
        print("生成", out)

if __name__ == "__main__":
    main()
