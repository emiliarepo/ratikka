"""Render isolated metro interiors with the game's shared Three.js build."""
import gzip
import json
import subprocess
from browser import ROOT, OUT, chromium, hardware, serve

target = ROOT / ".local/station-qa"
subprocess.run(["node_modules/.bin/tsc", "--ignoreConfig", "--strict", "--target", "es2023",
                "--module", "nodenext", "--rootDir", ".", "--outDir", str(target),
                "browser-tooling/metro-stations.mts"], check=True)
stations = json.loads(gzip.decompress((ROOT / ".local/metro/metro.rc").read_bytes()))["stations"]
output = OUT / "metro-stations"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("high", "light"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.route("**/station-qa/**", lambda route: route.fulfill(
            path=target / route.request.url.split("/station-qa/")[1], content_type="text/javascript"))
        page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
            <style>body{margin:0}</style>
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
        page.goto(url + "/fixture")
        print(hardware(page)["renderer"])
        render = page.evaluate_handle("""async args =>
            (await import('/station-qa/browser-tooling/metro-stations.mjs')).setup(...args)""",
                                      [stations, quality])
        for i, station in enumerate(stations):
            for side in (-1, 1):
                for view in ("platform", "train", "exit"):
                    frames = []
                    for hz in (15, 60):
                        stats = render.evaluate("(draw, args) => draw(...args)", [i, side, view, hz])
                        if side == 1 and view == "platform" and hz == 60:
                            print(quality, station["fi"], stats)
                        path = output / f"{i}_{quality}_{side}_{view}_{hz}.png"
                        frames.append(page.screenshot(path=path))
                    if frames[0] != frames[1]:
                        raise AssertionError(f"Different endpoints for {station['fi']} {quality} {side} {view}")
        page.close()
