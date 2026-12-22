"""Render metro crowds with the station halls and M300 in headless Chromium."""
import base64
import gzip
import json
import subprocess
from browser import ROOT, OUT, chromium, hardware, serve

target = ROOT / ".local/crowd-qa"
subprocess.run(["node_modules/.bin/tsc", "--ignoreConfig", "--strict", "--target", "es2023",
                "--module", "nodenext", "--rootDir", ".", "--outDir", str(target),
                "browser-tooling/metro-crowd.mts"], check=True)
pack = json.loads(gzip.decompress((ROOT / ".local/metro/metro.rc").read_bytes()))
output = OUT / "metro-crowd"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("high", "light"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.route("**/crowd-qa/**", lambda route: route.fulfill(
            path=target / route.request.url.split("/crowd-qa/")[1], content_type="text/javascript"))
        page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
            <style>body{margin:0}</style>
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
        page.goto(url + "/fixture")
        print(hardware(page)["renderer"])
        render = page.evaluate_handle("""async args =>
            (await import('/crowd-qa/browser-tooling/metro-crowd.mjs')).setup(...args)""",
                                      [pack["directions"], pack["stations"], quality])
        if quality == "high":
            page.mouse.click(15, 15)
            print("Instrument peaks", page.evaluate("""async stations =>
                (await import('/crowd-qa/browser-tooling/metro-crowd.mjs')).checkSound(stations)""",
                                                   pack["stations"]))
        for direction in pack["directions"]:
            for index, stop in enumerate(direction["stops"]):
                for view in ("waiting", "scene", "doors", "departed"):
                    label = f"{quality}_{direction['id']}_{stop['station']}_{view}"
                    frames = []
                    for hz in (15, 60):
                        sequence = render.evaluate("(draw, args) => draw(...args)", [direction["id"], index, view, hz])
                        frames.append(sequence)
                        if sequence[0] == sequence[-1]:
                            raise AssertionError(f"Static capture for {label}")
                        for step, frame in enumerate(sequence):
                            suffix = "" if step == len(sequence) - 1 else f"_{step}"
                            (output / f"{label}_{hz}{suffix}.png").write_bytes(base64.b64decode(frame.split(",")[1]))
                    if frames[0] != frames[1]:
                        raise AssertionError(f"Different frames for {label}")
        page.close()
