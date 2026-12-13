"""Freeze the existing QA stage into disposable native rendering fixtures."""
import argparse
import os
import hashlib
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "qa"))
from stock import PAGE, STAGE, SETUP, ROOT, serve, hardware
from playwright.sync_api import sync_playwright

OUT = Path(os.environ.get("RATIKKA_FIXTURES", ROOT / ".local/compare")).resolve()
# Same arguments as qa/stock.py, or absolute eye, target, FOV, hour and weather.
VIEWS = {
    "zoo": [2975, 26, 3.88, 1.67, 10, 0, 1.95, 57, 15.56],
    "rain": [[-61, 8, -106], [-105, 7, -210], 52, 16, "summer", "rain"],
    "sunset": [[3357, 12, -274], [3104, 54, -486], 40, 20.4, "summer", "clouds"],
    "side": [41.12, 14, 5, 1.68, 3, 0, 1.78, 51, 17.4],
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("views", nargs="*")
    parser.add_argument("--web", type=Path, default=ROOT / "web")
    parser.add_argument("--frames", type=int, default=0, help="also measure WebGL")
    parser.add_argument("--quality", type=int, choices=[0,1,2], default=2)
    args = parser.parse_args()
    paths = args.web / "city/paths.rc"
    digest = hashlib.sha256(paths.read_bytes()).hexdigest()
    with serve(args.web.resolve()) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", headless=True, args=[
            "--enable-gpu", "--use-angle=metal", "--disable-frame-rate-limit", "--disable-gpu-vsync"
        ])
        for name in args.views or VIEWS:
            view = VIEWS[name]
            dest = OUT / name
            dest.mkdir(exist_ok=True, parents=True)
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            problems = []
            page.on("pageerror", lambda e: problems.append(str(e)))
            page.on("console", lambda m: problems.append(m.text[:900]) if m.type=="error" else None)
            page.route(url + "/kit", lambda r: r.fulfill(body=PAGE, content_type="text/html"))
            page.goto(url + "/kit")
            device = hardware(page)
            print(name, device, flush=True)
            edges = page.evaluate("async()=> (await import('./edges/index.js')).edgeGLSL")
            (OUT / "edges.gdshaderinc").write_text(edges.replace("rcLand", "land"))
            page.evaluate(STAGE)
            page.evaluate(SETUP)
            page.evaluate("q=>r.quality=q",args.quality)
            print(page.evaluate("args=>capture(args)", view), flush=True)
            page.screenshot(path=dest / "web.png")
            with (dest / "scene.bin").open("wb") as stream:
                def append(route):
                    stream.write(route.request.post_data_buffer)
                    route.fulfill(body="ok")
                page.route(url + "/chunk", append)
                data = page.evaluate((HERE / "freeze.js").read_text())
            if hashlib.sha256(paths.read_bytes()).hexdigest() != digest:
                raise RuntimeError("The city changed during export. Retry with a stable bake.")
            with (dest / "scene.bin").open("rb") as f:
                checksum = hashlib.file_digest(f, "sha256")
            checksum.update(json.dumps(data, sort_keys=True).encode())
            data["fixture_sha256"] = checksum.hexdigest()
            data["paths_sha256"] = digest
            data["quality"] = args.quality
            (dest / "scene.json").write_text(json.dumps(data))
            print(name, data["eye"], len(data["meshes"]), stream.name, flush=True)
            if args.frames:
                times = page.evaluate((HERE / "motion.js").read_text(), args.frames)
                times.update(device, paths_sha256=digest, quality=args.quality, fixture_sha256=data["fixture_sha256"])
                (dest / "web.json").write_text(json.dumps(times))
            if problems:
                raise RuntimeError(problems[:4])
            page.close()


if __name__ == "__main__":
    main()
