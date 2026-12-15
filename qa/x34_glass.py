"""Replay the Artic side-window flash at matched camera positions.

Run with an installed RATIKKA city, e.g. python qa/x34_glass.py web.
"""
import argparse
from base64 import b64decode
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

from browser import chromium, serve

ROOT = Path(__file__).resolve().parents[1]
SHOT = dict(
    name="x34-side-glass", seconds=142 / 30, key="13-0", s=3800, speed=8,
    hour=18, fov=34, eye=[38, 6, 2.8], look=[0, 0, 2], dolly=[-7, -1, -1],
    weather="clear", stock="x34",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("web", nargs="?", type=Path, default=ROOT / "web")
    args = parser.parse_args()
    camera = (ROOT / "cinema/camera.js").read_text()
    with serve(args.web.resolve()) as url, chromium() as client:
        page = client.new_page(viewport={"width": 960, "height": 540})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url + "/?qa", wait_until="domcontentloaded")
        page.wait_for_function("window.__ratikkaSmoke", timeout=90000)
        assert page.evaluate("window.__ratikkaSmoke").startswith("PASS"), errors
        page.evaluate(camera)
        stock, _, width, height = page.evaluate("sh => director.start(sh)", SHOT)
        assert (stock, width, height) == ("x34", 960, 540)
        page.evaluate("() => { for (let i=0; i<20; i++) director.render(.25,0) }")
        frames = []
        for i in range(25):
            encoded = page.evaluate("u => director.render(u,1/30)", .19 + i / 142)
            with Image.open(BytesIO(b64decode(encoded))) as picture:
                frames.append(np.asarray(picture.convert("RGB"), dtype=np.int16)[253:287, 423:505])
        assert not errors, errors
    # Includes moving window frames and the fallback scenery behind them.
    # The old one-frame jump was 51/255; nearby normal steps are about 10/255.
    steps = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2, 3))
    peak = float(steps.max())
    print(f"X34 side-window maximum frame step: {peak:.2f}/255")
    assert peak < 25, f"Possible glass flash at frame {steps.argmax() + 1} ({peak:.2f}/255)"


if __name__ == "__main__":
    main()
