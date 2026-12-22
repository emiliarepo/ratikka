"""Render the production M300 module in an isolated WebGL 2 scene."""
from browser import ROOT, OUT, chromium, serve
from pathlib import Path
import subprocess
import tempfile


def main():
    out = OUT / "m300"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        subprocess.run(["node_modules/.bin/tsc", "browser-tooling/metro-m300.mts",
                        "--outDir", temp, "--target", "es2023", "--module", "nodenext",
                        "--strict", "--ignoreConfig"], check=True, cwd=ROOT)
        script = (Path(temp) / "metro-m300.mjs").read_text()
    with serve(ROOT / "web") as url, chromium() as browser:
        page = browser.new_page(viewport={"width": 1080, "height": 640})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.route(url + "/fixture", lambda route: route.fulfill(content_type="text/html", body="""
            <style>body{margin:0}</style><link rel="icon" href="data:,">
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
        page.goto(url + "/fixture")
        page.add_script_tag(type="module", content=script)
        page.wait_for_function("typeof window.renderM300 === 'function'")
        for scene in ["day", "tunnel"]:
            for name in ["front", "left", "right", "cab", "seat", "aisle", "far"]:
                for seconds in ([.4, .8, 1] if name in ("left", "right", "front") else [1]):
                    suffix = "" if seconds == 1 else f"-{seconds}"
                    frames = []
                    for hz in [15, 60]:
                        page.evaluate("opts => window.renderM300(...opts)", [scene, name, hz, seconds])
                        frames.append(page.screenshot(path=out / f"{scene}-{name}{suffix}-{hz}.png"))
                    assert frames[0] == frames[1], (scene, name)
        assert not errors, errors
        print(out)


if __name__ == "__main__":
    main()
