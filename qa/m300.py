"""Render the production M300 module alone, with the renderer of the game."""
from browser import ROOT, OUT, chromium, serve
from graphics import kit
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageChops


def main():
    out = OUT / "m300"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        subprocess.run(["node", "node_modules/typescript/bin/tsc", "qa/page/metro-m300.mts",
                        "--outDir", temp, "--target", "es2023", "--module", "nodenext",
                        "--strict", "--ignoreConfig"], check=True, cwd=ROOT)
        script = (Path(temp) / "metro-m300.mjs").read_text()
    with serve(ROOT / "web") as url, chromium() as browser:
        page = browser.new_page(viewport={"width": 1080, "height": 640})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        kit(page, url)
        page.add_script_tag(type="module", content=script)
        page.wait_for_function("typeof window.renderM300 === 'function'")
        # The first picture of a page differs from all later ones by a few shades.
        page.evaluate("window.renderM300('day', 'front', 15, 1)")
        for scene in ["day", "tunnel"]:
            for name in ["front", "left", "right", "cab", "seat", "aisle", "far"]:
                for seconds in ([.4, .8, 1] if name in ("left", "right", "front") else [1]):
                    suffix = "" if seconds == 1 else f"-{seconds}"
                    frames = []
                    for hz in [15, 60]:
                        page.evaluate("opts => window.renderM300(...opts)", [scene, name, hz, seconds])
                        path = out / f"{scene}-{name}{suffix}-{hz}.png"
                        page.screenshot(path=path)
                        frames.append(Image.open(path).convert("RGB"))
                    # A graphics card may round a pixel up or down by one.
                    assert max(high for _, high in ImageChops.difference(*frames).getextrema()) < 2, (scene, name)
        assert not errors, errors
        print(out)


if __name__ == "__main__":
    main()
