import cv2
import numpy as np

# Load transparent headphone
rgba = cv2.imread("assets/images/hero-headphones-realistic.png", cv2.IMREAD_UNCHANGED)
h, w = rgba.shape[:2]

# Create a square 1200x1200 canvas with a luxury dark studio vignette background
canvas_size = 1200
canvas = np.zeros((canvas_size, canvas_size, 3), dtype=np.uint8)

# Dark studio background with subtle radial gradient
cy, cx = canvas_size // 2, canvas_size // 2
y_coords, x_coords = np.ogrid[:canvas_size, :canvas_size]
dist_from_center = np.sqrt((x_coords - cx)**2 + (y_coords - cy)**2)
max_dist = np.sqrt(cx**2 + cy**2)
norm_dist = np.clip(dist_from_center / max_dist, 0, 1)

# Subtle Champagne Gold tint in center (RGB ~ 26, 24, 20) fading to (14, 14, 18) at edges
r_bg = (24 * (1 - norm_dist) + 12 * norm_dist).astype(np.uint8)
g_bg = (22 * (1 - norm_dist) + 12 * norm_dist).astype(np.uint8)
b_bg = (18 * (1 - norm_dist) + 16 * norm_dist).astype(np.uint8)

canvas[:, :, 2] = r_bg  # OpenCV is BGR
canvas[:, :, 1] = g_bg
canvas[:, :, 0] = b_bg

# Scale headphone to fit nicely with ~10% padding
target_w = int(canvas_size * 0.82)
target_h = int(h * (target_w / w))
if target_h > int(canvas_size * 0.82):
    target_h = int(canvas_size * 0.82)
    target_w = int(w * (target_h / h))

resized_rgba = cv2.resize(rgba, (target_w, target_h), interpolation=cv2.INTER_AREA)

# Place in center
x_offset = (canvas_size - target_w) // 2
y_offset = (canvas_size - target_h) // 2

# Alpha blend
b_fg, g_fg, r_fg, a_fg = cv2.split(resized_rgba)
fg_rgb = cv2.merge([b_fg, g_fg, r_fg])
alpha = a_fg.astype(float) / 255.0

for c in range(3):
    canvas[y_offset:y_offset+target_h, x_offset:x_offset+target_w, c] = (
        alpha * fg_rgb[:, :, c] + (1.0 - alpha) * canvas[y_offset:y_offset+target_h, x_offset:x_offset+target_w, c]
    ).astype(np.uint8)

cv2.imwrite("assets/images/product-headphones.jpg", canvas, [cv2.IMWRITE_JPEG_QUALITY, 96])
print("Saved elegant dark studio product-headphones.jpg")
