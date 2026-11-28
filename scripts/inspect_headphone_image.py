import sys
from PIL import Image

img = Image.open("assets/images/hero-headphones-realistic.png")
print("Size:", img.size, "Mode:", img.mode)

# Sample corners and border pixels to inspect background color
corners = [
    (0, 0), (img.width - 1, 0),
    (0, img.height - 1), (img.width - 1, img.height - 1),
    (img.width // 2, 5), (5, img.height // 2), (img.width - 5, img.height // 2)
]
for pt in corners:
    print(f"Pixel at {pt}: {img.getpixel(pt)}")
