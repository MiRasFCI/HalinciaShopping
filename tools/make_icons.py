# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow==12.0.0"]
# ///
"""Rysuje ikony aplikacji (wózek na zielonym tle). Uruchomienie: uv run tools/make_icons.py"""

from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 1024
GREEN = "#14532d"
OUT = Path(__file__).resolve().parent.parent / "icons"


def draw_icon(scale: float) -> Image.Image:
    """Zwraca ikonę 1024 px; scale zmniejsza wózek względem środka."""

    def p(x: float, y: float) -> tuple[float, float]:
        half = SIZE / 2
        return half + (x - half) * scale, half + (y - half) * scale

    def dot(x: float, y: float, r: float) -> None:
        d.ellipse([*p(x - r, y - r), *p(x + r, y + r)], fill="white")

    image = Image.new("RGB", (SIZE, SIZE), GREEN)
    d = ImageDraw.Draw(image)
    handle = [(170, 250), (285, 250), (400, 670), (790, 670)]
    d.line([p(*q) for q in handle], fill="white", width=round(56 * scale), joint="curve")
    for q in handle:
        dot(*q, 28)
    d.polygon([p(*q) for q in [(320, 340), (860, 340), (790, 590), (388, 590)]], fill="white")
    d.line([p(*q) for q in [(480, 460), (565, 535), (710, 395)]], fill=GREEN, width=round(48 * scale), joint="curve")
    dot(450, 790, 58)
    dot(740, 790, 58)
    return image


def main() -> None:
    OUT.mkdir(exist_ok=True)
    normal, maskable = draw_icon(1.0), draw_icon(0.75)
    for source, size, name in [
        (normal, 180, "apple-touch-icon.png"),
        (normal, 192, "icon-192.png"),
        (normal, 512, "icon-512.png"),
        (maskable, 512, "icon-maskable-512.png"),
    ]:
        source.resize((size, size), Image.Resampling.LANCZOS).save(OUT / name, optimize=True)


if __name__ == "__main__":
    main()
