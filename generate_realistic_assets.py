import math
import random
from PIL import Image, ImageDraw, ImageFilter

def create_hero_headphones():
    width, height = 1000, 750
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 1. Ambient Golden Glow and Liquid Waves behind headphones
    wave_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    wave_draw = ImageDraw.Draw(wave_layer)

    # Radial ambient gold light in center-bottom
    for r in range(260, 0, -5):
        alpha = int(45 * (1 - r / 260))
        wave_draw.ellipse(
            [500 - r * 1.5, 450 - r, 500 + r * 1.5, 450 + r],
            fill=(197, 165, 114, alpha)
        )

    # Fluid golden wave curves (layered bezier waves)
    def draw_wave(y_offset, amp, freq, color, thickness):
        points = []
        for x in range(0, width + 20, 10):
            y = y_offset + amp * math.sin(x * freq + 0.5) + (amp * 0.4) * math.cos(x * freq * 0.5)
            points.append((x, y))
        for i in range(len(points) - 1):
            wave_draw.line([points[i], points[i+1]], fill=color, width=thickness)

    # Wave ribbon 1 (Deep gold)
    draw_wave(520, 45, 0.005, (159, 126, 73, 140), 18)
    # Wave ribbon 2 (Champagne gold)
    draw_wave(500, 55, 0.006, (197, 165, 114, 200), 12)
    # Wave ribbon 3 (Bright highlight)
    draw_wave(485, 35, 0.007, (232, 213, 181, 230), 6)
    # Wave ribbon 4 (Thin specular crest)
    draw_wave(475, 40, 0.0065, (255, 245, 225, 240), 3)
    
    # Secondary wave lower
    draw_wave(570, 30, 0.004, (197, 165, 114, 100), 22)
    draw_wave(560, 25, 0.005, (232, 213, 181, 160), 8)

    wave_layer = wave_layer.filter(ImageFilter.GaussianBlur(3))
    img.alpha_composite(wave_layer)

    # 2. Draw Realistic Black Headphone with Champagne Gold Lighting
    hp_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    hp_draw = ImageDraw.Draw(hp_layer)

    cx, cy = 500, 340  # Center of headphone assembly

    # Outer Headband Arc (Obsidian Matte Polymer with Gold Bevel Rim)
    # Outer gold rim
    hp_draw.arc([cx - 215, cy - 235, cx + 215, cy + 185], start=185, end=355, fill=(197, 165, 114, 255), width=28)
    # Outer black band
    hp_draw.arc([cx - 212, cy - 232, cx + 212, cy + 182], start=186, end=354, fill=(22, 22, 28, 255), width=22)
    # Inner gold accent line
    hp_draw.arc([cx - 200, cy - 220, cx + 200, cy + 170], start=188, end=352, fill=(232, 213, 181, 200), width=3)
    # Plush Leather Headband Cushion (Inner arch)
    hp_draw.arc([cx - 188, cy - 208, cx + 188, cy + 158], start=190, end=350, fill=(14, 14, 18, 255), width=18)
    # Cushion subtle stitch dots
    for deg in range(195, 346, 6):
        rad = math.radians(deg)
        sx = cx + 188 * math.cos(rad)
        sy = cy - 25 + 183 * math.sin(rad)
        hp_draw.ellipse([sx - 1.5, sy - 1.5, sx + 1.5, sy + 1.5], fill=(197, 165, 114, 160))

    # Headband Top Specular Highlight
    hp_draw.arc([cx - 120, cy - 232, cx + 120, cy - 170], start=220, end=320, fill=(255, 255, 255, 180), width=4)

    # Telescopic Slider Arms (Left and Right)
    def draw_slider(x, y, angle):
        arm = Image.new("RGBA", (40, 90), (0, 0, 0, 0))
        adraw = ImageDraw.Draw(arm)
        # Gold slider arm
        adraw.rounded_rectangle([8, 0, 32, 85], radius=6, fill=(197, 165, 114, 255), outline=(232, 213, 181, 255), width=2)
        # Inner matte black track
        adraw.rounded_rectangle([14, 10, 26, 75], radius=3, fill=(24, 24, 30, 255))
        # Measurement notches
        for ny in range(20, 68, 8):
            adraw.line([12, ny, 28, ny], fill=(232, 213, 181, 240), width=2)
        arm_rot = arm.rotate(angle, resample=Image.BICUBIC, expand=True)
        hp_layer.paste(arm_rot, (x, y), arm_rot)

    draw_slider(cx - 240, cy - 70, 8)
    draw_slider(cx + 195, cy - 70, -8)

    # Ear Cup Assemblies (Left and Right)
    def draw_earcup(x, y, is_left):
        cup = Image.new("RGBA", (180, 260), (0, 0, 0, 0))
        cdraw = ImageDraw.Draw(cup)
        ccx, ccy = 90, 130

        # Cast shadow
        cdraw.ellipse([ccx - 65, ccy - 95, ccx + 65, ccy + 95], fill=(0, 0, 0, 180))

        # 1. Plush memory foam velvet/leather cushion (outer rim)
        cdraw.ellipse([ccx - 60, ccy - 90, ccx + 60, ccy + 90], fill=(16, 16, 20, 255), outline=(32, 32, 40, 255), width=4)
        # Cushion inner contour
        cdraw.ellipse([ccx - 52, ccy - 78, ccx + 52, ccy + 78], fill=(10, 10, 13, 255), outline=(22, 22, 28, 255), width=3)

        # 2. Outer Gimbal / Ring in Champagne Gold
        offset_x = -12 if is_left else 12
        cdraw.ellipse([ccx - 48 + offset_x, ccy - 72, ccx + 48 + offset_x, ccy + 72], fill=(20, 20, 26, 255), outline=(197, 165, 114, 255), width=6)

        # 3. Metallic Outer Bevel
        cdraw.ellipse([ccx - 42 + offset_x, ccy - 64, ccx + 42 + offset_x, ccy + 64], fill=(28, 28, 35, 255), outline=(232, 213, 181, 255), width=2)

        # 4. Concentric Brushed Metallic Acoustic Disc
        disc_cx = ccx + offset_x
        cdraw.ellipse([disc_cx - 34, ccy - 52, disc_cx + 34, ccy + 52], fill=(14, 14, 18, 255))
        # Concentric gold acoustic rings
        for r in [28, 22, 16, 10]:
            cdraw.ellipse([disc_cx - r, ccy - int(r * 1.5), disc_cx + r, ccy + int(r * 1.5)], outline=(197, 165, 114, 130), width=1)

        # 5. Center Golden Hub & LED status ring
        cdraw.ellipse([disc_cx - 8, ccy - 12, disc_cx + 8, ccy + 12], fill=(197, 165, 114, 255), outline=(255, 245, 225, 255), width=1)
        cdraw.ellipse([disc_cx - 5, ccy - 8, disc_cx + 5, ccy + 8], fill=(255, 220, 150, 240))

        # Specular light gleam across earcup
        cdraw.arc([disc_cx - 38, ccy - 58, disc_cx + 38, ccy + 58], start=210, end=270, fill=(255, 255, 255, 220), width=3)

        rot_angle = -12 if is_left else 12
        cup_rot = cup.rotate(rot_angle, resample=Image.BICUBIC, expand=True)
        hp_layer.paste(cup_rot, (x, y), cup_rot)

    draw_earcup(cx - 275, cy - 30, True)
    draw_earcup(cx + 105, cy - 30, False)

    # Ambient Gold Bokeh Particles around earcups
    for _ in range(35):
        bx = random.randint(220, 780)
        by = random.randint(240, 620)
        br = random.randint(2, 6)
        b_alpha = random.randint(120, 240)
        hp_draw.ellipse([bx - br, by - br, bx + br, by + br], fill=(232, 213, 181, b_alpha))

    img.alpha_composite(hp_layer)
    img.save("assets/images/hero-headphones-realistic.png", "PNG")
    print("[OK] Created assets/images/hero-headphones-realistic.png")


def create_product_images():
    # 1. Product Headphones (600x600) - ₹2,499
    hp_prod = Image.new("RGB", (600, 600), (14, 14, 18))
    pdraw = ImageDraw.Draw(hp_prod)
    # Subtle ambient gradient backdrop
    for r in range(250, 0, -4):
        pdraw.ellipse([300 - r, 300 - r, 300 + r, 300 + r], fill=(14 + int(r * 0.08), 14 + int(r * 0.06), 18))

    # Realistic Studio Headphone
    # Headband
    pdraw.arc([160, 90, 440, 410], start=190, end=350, fill=(197, 165, 114), width=18)
    pdraw.arc([164, 94, 436, 406], start=192, end=348, fill=(24, 24, 30), width=14)
    # Cushion
    pdraw.arc([180, 110, 420, 390], start=195, end=345, fill=(10, 10, 14), width=12)

    # Sliders
    pdraw.rectangle([135, 230, 155, 300], fill=(197, 165, 114))
    pdraw.rectangle([445, 230, 465, 300], fill=(197, 165, 114))

    # Ear cups
    # Left
    pdraw.ellipse([110, 270, 200, 440], fill=(18, 18, 24), outline=(197, 165, 114), width=5)
    pdraw.ellipse([125, 290, 185, 420], fill=(10, 10, 14), outline=(232, 213, 181), width=2)
    pdraw.ellipse([140, 330, 170, 380], fill=(197, 165, 114))

    # Right
    pdraw.ellipse([400, 270, 490, 440], fill=(18, 18, 24), outline=(197, 165, 114), width=5)
    pdraw.ellipse([415, 290, 475, 420], fill=(10, 10, 14), outline=(232, 213, 181), width=2)
    pdraw.ellipse([430, 330, 460, 380], fill=(197, 165, 114))

    # Specular rim
    pdraw.arc([230, 94, 370, 180], start=220, end=320, fill=(255, 245, 220), width=3)
    hp_prod = hp_prod.filter(ImageFilter.SMOOTH_MORE)
    hp_prod.save("assets/images/product-headphones.jpg", "JPEG", quality=95)
    print("[OK] Created assets/images/product-headphones.jpg")

    # 2. Product Sneakers (600x600) - ₹3,999
    snk_prod = Image.new("RGB", (600, 600), (16, 16, 20))
    sdraw = ImageDraw.Draw(snk_prod)
    # Ambient radial light
    for r in range(240, 0, -4):
        sdraw.ellipse([300 - r, 320 - r, 300 + r, 320 + r], fill=(16 + int(r * 0.09), 16 + int(r * 0.07), 20))

    # Sleek modern sneaker silhouette with champagne gold accents
    # Outsole / Midsole in sculpted white/gold
    sdraw.polygon([(100, 380), (140, 360), (280, 370), (450, 350), (510, 390), (480, 420), (120, 420)], fill=(240, 235, 225))
    sdraw.line([(100, 400), (500, 400)], fill=(197, 165, 114), width=5)

    # Upper body in matte obsidian mesh & leather
    sdraw.polygon([(140, 360), (180, 280), (260, 230), (330, 220), (370, 270), (460, 330), (450, 350), (280, 370)], fill=(22, 22, 28))
    # Heel counter (Champagne Gold metallic)
    sdraw.polygon([(130, 365), (155, 290), (200, 290), (180, 365)], fill=(197, 165, 114))
    # Signature gold side swoosh / dynamic arc
    sdraw.line([(210, 340), (290, 290), (410, 330)], fill=(232, 213, 181), width=8)
    sdraw.line([(220, 345), (290, 295), (400, 335)], fill=(197, 165, 114), width=4)

    # Lacing & Eyelets
    for i in range(5):
        lx = 270 + i * 22
        ly = 240 + i * 14
        sdraw.ellipse([lx - 3, ly - 3, lx + 3, ly + 3], fill=(232, 213, 181))
        sdraw.line([lx - 12, ly + 5, lx + 12, ly - 5], fill=(200, 200, 210), width=3)

    # Collar & Tongue
    sdraw.polygon([(260, 230), (290, 180), (330, 190), (330, 220)], fill=(32, 32, 40))
    sdraw.rectangle([295, 185, 325, 198], fill=(197, 165, 114))

    snk_prod = snk_prod.filter(ImageFilter.SMOOTH_MORE)
    snk_prod.save("assets/images/product-sneakers.jpg", "JPEG", quality=95)
    print("[OK] Created assets/images/product-sneakers.jpg")

    # 3. Product Watches (600x600) - ₹6,499
    # Use existing high-res product-watch-onyx.jpg or composite watch
    wtc_prod = Image.new("RGB", (600, 600), (14, 14, 18))
    wdraw = ImageDraw.Draw(wtc_prod)
    for r in range(240, 0, -4):
        wdraw.ellipse([300 - r, 300 - r, 300 + r, 300 + r], fill=(14 + int(r * 0.09), 14 + int(r * 0.07), 18))

    # Black Leather / Steel Strap
    wdraw.polygon([(240, 40), (360, 40), (345, 180), (255, 180)], fill=(22, 22, 28), outline=(35, 35, 45), width=2)
    wdraw.polygon([(255, 420), (345, 420), (360, 560), (240, 560)], fill=(22, 22, 28), outline=(35, 35, 45), width=2)
    # Strap Gold Double Stitching
    wdraw.line([(248, 45), (260, 175)], fill=(197, 165, 114), width=2)
    wdraw.line([(352, 45), (340, 175)], fill=(197, 165, 114), width=2)
    wdraw.line([(260, 425), (248, 555)], fill=(197, 165, 114), width=2)
    wdraw.line([(340, 425), (352, 555)], fill=(197, 165, 114), width=2)

    # Watch Bezel Case (Champagne Gold Brushed Metal)
    wdraw.ellipse([175, 175, 425, 425], fill=(197, 165, 114), outline=(232, 213, 181), width=4)
    # Inner Bezel Ring
    wdraw.ellipse([190, 190, 410, 410], fill=(28, 28, 35), outline=(159, 126, 73), width=3)
    # Deep Sunburst Black Dial Face
    wdraw.ellipse([205, 205, 395, 395], fill=(10, 10, 14))

    # Gold Hour Markers
    for hour in range(12):
        angle = math.radians(hour * 30 - 90)
        x1 = 300 + 85 * math.cos(angle)
        y1 = 300 + 85 * math.sin(angle)
        x2 = 300 + 72 * math.cos(angle)
        y2 = 300 + 72 * math.sin(angle)
        wdraw.line([(x1, y1), (x2, y2)], fill=(232, 213, 181), width=4 if hour % 3 == 0 else 2)

    # Chrono Sub-dials
    for sx, sy in [(300, 250), (260, 320), (340, 320)]:
        wdraw.ellipse([sx - 22, sy - 22, sx + 22, sy + 22], fill=(18, 18, 24), outline=(197, 165, 114), width=1)
        wdraw.line([sx, sy, sx + 12, sy - 8], fill=(232, 213, 181), width=2)

    # Watch Hands (Champagne Gold Sword Hands)
    # Hour hand (pointing to 10)
    h_rad = math.radians(305)
    wdraw.line([300, 300, 300 + 55 * math.cos(h_rad), 300 + 55 * math.sin(h_rad)], fill=(232, 213, 181), width=5)
    # Minute hand (pointing to 2)
    m_rad = math.radians(55)
    wdraw.line([300, 300, 300 + 75 * math.cos(m_rad), 300 + 75 * math.sin(m_rad)], fill=(232, 213, 181), width=4)
    # Second hand (Golden needle with red tip)
    s_rad = math.radians(160)
    wdraw.line([300, 300, 300 + 82 * math.cos(s_rad), 300 + 82 * math.sin(s_rad)], fill=(197, 165, 114), width=2)
    # Center Pin
    wdraw.ellipse([294, 294, 306, 306], fill=(232, 213, 181), outline=(10, 10, 14), width=2)

    # Crown & Pushers (Right side)
    wdraw.rectangle([425, 290, 442, 310], fill=(197, 165, 114), outline=(232, 213, 181), width=1)
    wdraw.rectangle([415, 245, 430, 260], fill=(197, 165, 114))
    wdraw.rectangle([415, 340, 430, 355], fill=(197, 165, 114))

    # Sapphire Crystal Reflection Arc
    wdraw.arc([210, 210, 390, 390], start=210, end=270, fill=(255, 255, 255), width=3)

    wtc_prod = wtc_prod.filter(ImageFilter.SMOOTH_MORE)
    wtc_prod.save("assets/images/product-watches.jpg", "JPEG", quality=95)
    print("[OK] Created assets/images/product-watches.jpg")


if __name__ == "__main__":
    create_hero_headphones()
    create_product_images()
