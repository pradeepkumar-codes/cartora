import sys

try:
    import numpy as np
    print("NumPy:", np.__version__)
except Exception as e:
    print("NumPy not available:", e)

try:
    import cv2
    print("OpenCV:", cv2.__version__)
except Exception as e:
    print("OpenCV not available:", e)

try:
    import rembg
    print("rembg available")
except Exception as e:
    print("rembg not available:", e)
