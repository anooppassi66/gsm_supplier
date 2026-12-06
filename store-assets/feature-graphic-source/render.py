"""Render feature.html at 2x, downscale to exactly 1024x500, save as 24-bit
PNG (no alpha) — Google Play feature graphic requirements."""
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

src = Path(sys.argv[1]).resolve()
out = Path(sys.argv[2])
hi = out.with_name(out.stem + "@2x.png")

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    pg = b.new_page(viewport={"width": 1024, "height": 500}, device_scale_factor=2)
    pg.goto(src.as_uri())
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(500)
    missing = pg.evaluate("""() => [...document.fonts].filter(f => f.status !== 'loaded').map(f => f.family + ' ' + f.weight)""")
    print("fonts not loaded:", missing or "none")
    pg.screenshot(path=str(hi), clip={"x": 0, "y": 0, "width": 1024, "height": 500})
    b.close()

im = Image.open(hi).convert("RGB").resize((1024, 500), Image.LANCZOS)
im.save(out, "PNG", optimize=True)
chk = Image.open(out)
print(out, chk.size, chk.mode, f"{out.stat().st_size / 1024:.0f} KB")
