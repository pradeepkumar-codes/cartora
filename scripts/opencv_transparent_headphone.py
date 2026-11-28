import cv2
import numpy as np
import os

src_path = "assets/images/hero-headphones-realistic.png"
out_path = "assets/images/hero-headphones-realistic.png"

# Read image
img = cv2.imread(src_path)
h, w = img.shape[:2]
print(f"Loaded image: {w}x{h}")

# Resize for fast processing if too large, say max 2048px
max_dim = 2048
scale = 1.0
if max(h, w) > max_dim:
    scale = max_dim / max(h, w)
    img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    h, w = img.shape[:2]
    print(f"Rescaled to: {w}x{h}")

# Convert to grayscale & LAB
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
l_chan = lab[:, :, 0]

# Background is the light surface: L > 140, while headphones are dark L < 110
# Also shadows under headphones might be L ~ 90-130.
# Let's inspect L distribution
print(f"L min: {l_chan.min()}, max: {l_chan.max()}, median: {np.median(l_chan)}")

# Initial mask for GrabCut:
# GC_BGD (0): definite background (edges of image, since headphones are centered)
# GC_PR_BGD (2): probable background (L > 130)
# GC_PR_FGD (3): probable foreground (L <= 130)
# GC_FGD (1): definite foreground (very dark L < 60 in center area)

mask = np.zeros((h, w), np.uint8)
# Margins (outer 3% of image) are definitely background
margin_x = int(w * 0.03)
margin_y = int(h * 0.03)

mask[:] = cv2.GC_PR_BGD
# Where L is dark, probable foreground
mask[l_chan < 135] = cv2.GC_PR_FGD
# Where L is very dark, definite foreground
mask[l_chan < 60] = cv2.GC_FGD

# Ensure outer border is definite background
mask[:margin_y, :] = cv2.GC_BGD
mask[-margin_y:, :] = cv2.GC_BGD
mask[:, :margin_x] = cv2.GC_BGD
mask[:, -margin_x:] = cv2.GC_BGD

# Run GrabCut with 5 iterations
bgd_model = np.zeros((1, 65), np.float64)
fgd_model = np.zeros((1, 65), np.float64)

print("Running GrabCut segmentation...")
cv2.grabCut(img, mask, None, bgd_model, fgd_model, 5, cv2.GC_INIT_WITH_MASK)

# Create binary mask (0 for background, 1 for foreground)
bin_mask = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype('uint8')

# Morphological cleanup: remove small noise specs, close tiny holes in dark leather
kernel_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
bin_mask = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, kernel_close)

# Keep only the largest connected component (the headphone assembly)
num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(bin_mask)
if num_labels > 1:
    largest_label = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    bin_mask = np.where(labels == largest_label, 255, 0).astype('uint8')

# Soft alpha feathering for ultra-smooth natural antialiased edges
# Guided/Gaussian blur edge transition (3px)
feathered_alpha = cv2.GaussianBlur(bin_mask, (7, 7), 1.5)

# Bounding box crop
coords = cv2.findNonZero(bin_mask)
x, y, bw, bh = cv2.boundingRect(coords)
pad = 25
x1 = max(0, x - pad)
y1 = max(0, y - pad)
x2 = min(w, x + bw + pad)
y2 = min(h, y + bh + pad)

cropped_img = img[y1:y2, x1:x2]
cropped_alpha = feathered_alpha[y1:y2, x1:x2]

# Assemble RGBA
b, g, r = cv2.split(cropped_img)
rgba = cv2.merge([b, g, r, cropped_alpha])

cv2.imwrite(out_path, rgba)
print(f"Saved transparent PNG to {out_path} ({rgba.shape[1]}x{rgba.shape[0]}, {os.path.getsize(out_path)} bytes)")
