"""Emit disposable Matka bundles from the local QA stage. Never ship these."""
from pathlib import Path
import hashlib
import json
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / ".local/matka/data"
sys.path.insert(0, str(ROOT / "qa"))
from stock import PAGE, STAGE, SETUP, serve, chromium


def export(web):
    def hashes():
        return {p.relative_to(web).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                for p in sorted(web.rglob("*")) if p.is_file()}

    inputs = hashes()
    OUT.mkdir(parents=True, exist_ok=True)
    index = OUT / "manifest.json"
    index.unlink(missing_ok=True)
    with serve(web) as url, chromium() as browser:
        page = browser.new_page()
        page.route(url + "/kit", lambda route: route.fulfill(body=PAGE, content_type="text/html"))
        page.goto(url + "/kit")
        page.evaluate(STAGE)
        page.evaluate(SETUP)
        page.evaluate("()=>{window.pack=" + (HERE / "pack.js").read_text() + "}")
        meta = page.evaluate((HERE / "prepare.js").read_text())
        print(meta, flush=True)

        def append(route):
            stream.write(route.request.post_data_buffer)
            route.fulfill(body="ok")

        page.route(url + "/chunk", append)
        for key in ["12-0", "12-1", "base", "horizon", *meta["cells"]]:
            folder = OUT / key
            folder.mkdir(exist_ok=True)
            with (folder / "scene.bin").open("wb") as stream:
                info = page.evaluate("key=>emit(key)", key)
            (folder / "scene.json").write_text(json.dumps(info, separators=(",", ":")))
            print(key, len(info["meshes"]), (folder / "scene.bin").stat().st_size, flush=True)
    if inputs != hashes():
        raise RuntimeError("Inputs changed during export")
    index.write_text(json.dumps(dict(meta, inputs=inputs), indent=2))


if __name__ == "__main__":
    export((Path(sys.argv[1]) if len(sys.argv)>1 else ROOT / "web").resolve())
