import os
from PIL import Image
import rembg
import shutil

src_path = "assets/images/hero-headphones-realistic.png"
backup_path = "assets/images/hero-headphones-realistic-original.png"

if not os.path.exists(backup_path):
    shutil.copyfile(src_path, backup_path)
    print(f"Backed up original to {backup_path}")

print(f"Opening {src_path}...")
input_image = Image.open(src_path)
print(f"Input image dimensions: {input_image.size}, mode: {input_image.mode}")

# Downscale slightly if extremely large to speed up processing while preserving high resolution
# 4032x3024 downscaled to ~2000px max dimension is still 4x retina quality for web!
max_dim = 2000
if max(input_image.size) > max_dim:
    ratio = max_dim / max(input_image.size)
    new_size = (int(input_image.width * ratio), int(input_image.height * ratio))
    input_image = input_image.resize(new_size, Image.Resampling.LANCZOS)
    print(f"Resized for optimal web display to: {input_image.size}")

print("Removing background with rembg...")
output_image = rembg.remove(input_image)

# Trim excess empty transparent margins
bbox = output_image.getbbox()
if bbox:
    # Add a small padding of 20px
    pad = 20
    w, h = output_image.size
    crop_box = (
        max(0, bbox[0] - pad),
        max(0, bbox[1] - pad),
        min(w, bbox[2] + pad),
        min(h, bbox[3] + pad)
    )
    output_image = output_image.crop(crop_box)
    print(f"Trimmed bounding box to: {output_image.size}")

output_image.save(src_path, "PNG", optimize=True)
print(f"Successfully saved transparent PNG to {src_path}!")
print(f"Final file size: {os.path.getsize(src_path)} bytes")
