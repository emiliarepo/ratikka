"""Headless outer station clearance and passenger views with the shared browser fixtures."""
import base64
import gzip
import json
import subprocess
from browser import ROOT, OUT, chromium, serve

target = ROOT / ".local/outer-qa"
subprocess.run(["node_modules/.bin/tsc", "--ignoreConfig", "--strict", "--target", "es2023",
                "--module", "nodenext", "--rootDir", ".", "--outDir", str(target),
                "browser-tooling/metro-stations.mts", "browser-tooling/metro-bore.mts"], check=True)
pack = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))
stations = pack["stations"]
assert len(stations) in (3, 5, 6)
output = OUT / "metro-outer"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("high", "light"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.route("**/outer-qa/**", lambda route: route.fulfill(
            path=target / route.request.url.split("/outer-qa/")[1], content_type="text/javascript"))
        page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
            <style>body{margin:0}</style>
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
        page.goto(url + "/fixture")
        for fixture in ("stations", "bore"):
            args = [stations, quality]
            if fixture == "bore":
                args.insert(0, pack["directions"])
            render = page.evaluate_handle("""async ([fixture,args]) =>
                (await import('/outer-qa/browser-tooling/metro-'+fixture+'.mjs')).setup(...args)""",
                                          [fixture, args])
            for direction in pack["directions"]:
                for index, stop in enumerate(direction["stops"]):
                    if len(stations) > 3 and stop["station"] in ("1000102", "1000103", "1000104"):
                        continue
                    station = next(i for i, s in enumerate(stations) if s["id"] == stop["station"])
                    side = 1 - 2 * direction["id"]
                    views = ("platform", "exit", "train") if fixture == "stations" else ("seat", "approach", "platform")
                    for view in views:
                        label = f"{stations[station]['fi']}_{quality}_{side}_{fixture}_{view}"
                        poses = []
                        for hz in (15, 60):
                            pose = [station, side] if fixture == "stations" else [direction["id"], index]
                            frames = render.evaluate("(draw,args)=>draw(...args)", [*pose, view, hz])
                            if fixture == "stations":
                                poses.append([page.screenshot()])
                            else:
                                assert frames[0] != frames[-1], label
                                poses.append([base64.b64decode(frame.split(",")[1]) for frame in frames])
                            (output / f"{label}_{hz}.png").write_bytes(poses[-1][-1])
                        assert poses[0] == poses[1], label
                        print(label, flush=True)
        page.close()
