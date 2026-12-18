"""Draw the home-screen icon: a yellow tile with a simple H."""

import struct
import zlib
from pathlib import Path


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int) -> None:
    background = (16, 17, 14, 255)
    yellow = (228, 255, 71, 255)
    ink = (21, 23, 13, 255)
    pixels = bytearray()
    margin = int(size * 0.16)
    radius = int(size * 0.22)
    for y in range(size):
        for x in range(size):
            inside = rounded(x, y, margin, size - margin, radius)
            color = yellow if inside else background
            if inside and bar(x, y, size):
                color = ink
            pixels.extend(color)
    raw = b"".join(b"\x00" + pixels[y * size * 4 : (y + 1) * size * 4] for y in range(size))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def rounded(x: int, y: int, left: int, right: int, radius: int) -> bool:
    if x < left or y < left or x >= right or y >= right:
        return False
    corners = (
        (left + radius, left + radius, x < left + radius and y < left + radius),
        (right - radius - 1, left + radius, x >= right - radius and y < left + radius),
        (left + radius, right - radius - 1, x < left + radius and y >= right - radius),
        (right - radius - 1, right - radius - 1, x >= right - radius and y >= right - radius),
    )
    for cx, cy, in_corner in corners:
        if in_corner:
            return (x - cx) ** 2 + (y - cy) ** 2 <= radius**2
    return True


def bar(x: int, y: int, size: int) -> bool:
    left = int(size * 0.34)
    right = int(size * 0.66)
    top = int(size * 0.28)
    bottom = int(size * 0.72)
    thick = max(2, int(size * 0.07))
    vertical = (left <= x < left + thick or right - thick <= x < right) and top <= y < bottom
    middle = left <= x < right and (top + bottom) // 2 - thick // 2 <= y < (top + bottom) // 2 + thick // 2
    return vertical or middle


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "public" / "icons"
    root.mkdir(parents=True, exist_ok=True)
    write_png(root / "icon-192.png", 192)
    write_png(root / "icon-512.png", 512)
    write_png(root / "apple-touch-icon.png", 180)
