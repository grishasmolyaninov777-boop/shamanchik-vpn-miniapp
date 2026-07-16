"""Extract opaque game art from a baked light checkerboard background."""

from __future__ import annotations

from collections import deque
from pathlib import Path

from PIL import Image, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "game" / "raw"
SPRITES = ROOT / "game" / "sprites"


def is_checker_background(pixel: tuple[int, int, int, int]) -> bool:
    red, green, blue, _ = pixel
    spread = max(red, green, blue) - min(red, green, blue)
    return min(red, green, blue) >= 224 and spread <= 15


def extract(source: Path, destination: Path, max_size: int = 520) -> None:
    image = Image.open(source).convert("RGBA")
    width, height = image.size
    pixels = image.load()
    background = bytearray(width * height)
    queue: deque[tuple[int, int]] = deque()

    def push(x: int, y: int) -> None:
        index = y * width + x
        if not background[index] and is_checker_background(pixels[x, y]):
            background[index] = 1
            queue.append((x, y))

    for x in range(width):
        push(x, 0)
        push(x, height - 1)
    for y in range(height):
        push(0, y)
        push(width - 1, y)

    while queue:
        x, y = queue.popleft()
        if x > 0:
            push(x - 1, y)
        if x + 1 < width:
            push(x + 1, y)
        if y > 0:
            push(x, y - 1)
        if y + 1 < height:
            push(x, y + 1)

    alpha = Image.new("L", (width, height), 255)
    alpha_pixels = alpha.load()
    for index, is_background in enumerate(background):
        if is_background:
            alpha_pixels[index % width, index // width] = 0
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.55))
    image.putalpha(alpha)

    box = image.getbbox()
    if not box:
        raise RuntimeError(f"No foreground detected in {source}")
    padding = 12
    left = max(0, box[0] - padding)
    top = max(0, box[1] - padding)
    right = min(width, box[2] + padding)
    bottom = min(height, box[3] + padding)
    image = image.crop((left, top, right, bottom))
    image.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    destination.parent.mkdir(parents=True, exist_ok=True)
    image.save(destination, optimize=True)


def optimize_background(source: Path, destination: Path) -> None:
    image = Image.open(source).convert("RGB")
    image.thumbnail((1440, 810), Image.Resampling.LANCZOS)
    destination.parent.mkdir(parents=True, exist_ok=True)
    image.save(destination, "WEBP", quality=84, method=6)


if __name__ == "__main__":
    for name in ("runner-1", "runner-2", "jumper", "totem", "crystal", "bird", "rabbit", "rocket"):
        extract(RAW / f"{name}.png", SPRITES / f"{name}.png")
    optimize_background(RAW / "day.png", ROOT / "game" / "day.webp")
    optimize_background(RAW / "night.png", ROOT / "game" / "night.webp")

