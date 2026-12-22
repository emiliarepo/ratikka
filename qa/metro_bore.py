"""Render fitted metro tracks with station halls and a moving M300 in headless Chromium."""
import base64
import gzip
import json
import subprocess
import sys
from browser import ROOT, OUT, chromium, hardware, serve

target = ROOT / ".local/bore-qa"
subprocess.run(["node_modules/.bin/tsc", "--ignoreConfig", "--strict", "--target", "es2023",
                "--module", "nodenext", "--rootDir", ".", "--outDir", str(target),
                "browser-tooling/metro-bore.mts"], check=True)
name = sys.argv[1] if len(sys.argv)>1 else "metro"
pack = json.loads(gzip.decompress((ROOT / ".local" / name / "metro.rc").read_bytes()))
outdoors = "surface" in pack["directions"][0]
output = OUT / "metro-bore" / name
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("high", "light"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.route("**/bore-qa/**", lambda route: route.fulfill(
            path=target / route.request.url.split("/bore-qa/")[1], content_type="text/javascript"))
        page.route("**/bore-qa/src/city/**", lambda route: route.continue_(
            url=route.request.url.replace("/bore-qa/src/city/", "/city/")))
        page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
            <style>body{margin:0}</style>
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
        page.goto(url + "/fixture")
        print(hardware(page)["renderer"])
        render = page.evaluate_handle("""async args =>
            (await import('/bore-qa/browser-tooling/metro-bore.mjs')).setup(...args)""",
                                      [pack["directions"], pack["stations"], quality, outdoors])
        for direction in pack["directions"]:
            for index, stop in enumerate(direction["stops"]):
                if outdoors and not direction["surface"][0] <= stop["s"] <= direction["surface"][1]:
                    continue
                views = ("cab", "seat") if outdoors else ("cab", "curve", "approach", "platform", "seat", "exit")
                for view in views:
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
