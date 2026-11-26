"""Generate public/og-cover.png, the default Open Graph / Twitter card image.

Kept in the repo so the asset is reproducible rather than a mystery binary:
run `python scripts/generate-og-cover.py` (from frontend/) to regenerate it.

It mirrors the landing page's signature panel (Overprint, see DESIGN.md):
cobalt ground, sand type in Fraunces, the wordmark in Jost, and two weeks
drawn as columns whose shared hours are marigold with the lens. Fonts are the
self-hosted ones in public/fonts, so the card matches the site exactly.
"""

import logging
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger(__name__)

W, H = 1200, 630
ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "public" / "fonts"
OUT = ROOT / "public" / "og-cover.png"

# Overprint tokens (src/components/shared/tokens.js).
COBALT = (30, 72, 184)
SAND = (244, 239, 228)
INK = (23, 22, 26)
MARIGOLD = (255, 182, 39)
FRIEND = (255, 122, 92)
CORNFLOWER = (154, 168, 255)
MINT = (134, 217, 189)
PANEL = (46, 85, 190)  # sand at 8% over cobalt


def fraunces(size):
    f = ImageFont.truetype(str(FONTS / "fraunces-latin.woff2"), size)
    # Axes: opsz, wght (SOFT is pinned at 100 in the shipped file — see
    # CLAUDE/seo.md). The brand's display cut is SemiBold.
    f.set_variation_by_axes([min(144, size), 600])
    return f


def jost(size, weight=400):
    f = ImageFont.truetype(str(FONTS / "jost-latin.woff2"), size)
    f.set_variation_by_axes([weight])
    return f


def lens(d, cx, cy, h, fill):
    """The half-moon lens: two arcs of the same circle, scaled to height h."""
    s = h / 12
    pts = []
    # Outer arc from (7,1) to (7,13) bulging right, inner back, radius 8.
    for i in range(41):
        t = -math.asin(6 / 8) + i * (2 * math.asin(6 / 8) / 40)
        pts.append((7 - 8 * math.cos(math.asin(6 / 8)) + 8 * math.cos(t), 7 + 8 * math.sin(t)))
    for i in range(41):
        t = math.pi - math.asin(6 / 8) + i * (2 * math.asin(6 / 8) / 40)
        pts.append((7 + 8 * math.cos(math.asin(6 / 8)) + 8 * math.cos(t), 7 - 8 * math.sin(t)))
    d.polygon([(cx + (x - 7) * s, cy + (y - 7) * s) for x, y in pts], fill=fill)


def main():
    img = Image.new("RGB", (W, H), COBALT)
    d = ImageDraw.Draw(img)

    # Right: two weeks as columns, the shared hours marigold + lens.
    ox, oy = 760, 105
    d.rounded_rectangle([ox, oy, ox + 380, oy + 420], radius=44, fill=PANEL)
    for y, h, fill in [(40, 100, CORNFLOWER), (236, 80, MINT), (334, 54, CORNFLOWER)]:
        d.rounded_rectangle([ox + 52, oy + y, ox + 52 + 96, oy + y + h], radius=20, fill=fill)
    for y, h, fill in [(40, 62, FRIEND), (118, 56, FRIEND), (262, 124, FRIEND)]:
        d.rounded_rectangle([ox + 232, oy + y, ox + 232 + 96, oy + y + h], radius=20, fill=fill)
    d.rounded_rectangle([ox + 34, oy + 176, ox + 346, oy + 236], radius=30, fill=MARIGOLD)
    lens(d, ox + 190, oy + 206, 34, INK)

    # Left: wordmark, headline, line.
    d.text((80, 92), "timetify", font=jost(40, 600), fill=SAND)
    head = fraunces(84)
    d.text((76, 190), "Where your", font=head, fill=SAND)
    d.text((76, 290), "weeks overlap.", font=head, fill=SAND)
    d.text((80, 452), "Free class schedule sharing for students.", font=jost(30), fill=(220, 226, 245))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    logger.info("wrote %s (%d x %d)", OUT, W, H)


if __name__ == "__main__":
    main()
