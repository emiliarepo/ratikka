"""Render Kamppi to Rautatientori in Chromium with the host at unity gain."""
import base64
import gzip
import json
import subprocess
import wave
from browser import ROOT, OUT, chromium, serve

target = ROOT / ".local/metro-sound-qa"
subprocess.run(["node_modules/.bin/tsc", "--ignoreConfig", "--strict", "--target", "es2023",
                "--module", "nodenext", "--rootDir", ".", "--outDir", str(target),
                "browser-tooling/metro-sound.mts"], check=True)
pack = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))
OUT.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    page = browser.new_page()
    page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
        <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>
        <button>Audio</button>"""))
    page.route("**/browser-tooling/metro-sound.mjs", lambda route: route.fulfill(
        path=target / "browser-tooling/metro-sound.mjs", content_type="text/javascript"))
    page.route("**/src/**", lambda route: route.continue_(url=url + "/" + route.request.url.split("/src/")[1]))
    page.goto(url + "/fixture")
    page.evaluate("""async () => {
        window.qa=await import('/browser-tooling/metro-sound.mjs')
        document.querySelector('button').onclick=()=>window.result=qa.speechCheck(window.nextStop)
    }""")
    stations = {s["id"]: s for s in pack["stations"]}
    for stop in (s for d in pack["directions"] for s in d["stops"]):
        station = stations[stop["station"]]
        page.evaluate("code=>window.nextStop=code", stop["code"])
        page.locator("button").click()
        captions = page.evaluate("result")
        print(captions)
        assert captions == [station["fi"] + " / " + station["sv"], None]
    for hz in (15, 60):
        levels = {}
        for mode in ("tram", "metro", "platform", "cab"):
            data = page.evaluate("args=>qa.render(...args)", [pack, mode, hz])
            levels[mode] = rms = data["rms"]
            print(hz, mode, round(data["peak"], 3), rms, flush=True)
            assert 0.02 < data["peak"] < 1
            if mode != "tram":
                assert rms[-4] < -55 and rms[-3] > -50 and rms[-2] < -45 and rms[-1] < -90
            if not data["clips"]:
                continue
            with wave.open(str(OUT / f"{mode}-{hz}.wav"), "wb") as file:
                file.setparams((2, 2, data["rate"], 0, "NONE", ""))
                for part in data["clips"]:
                    file.writeframesraw(base64.b64decode(part))
        assert abs(levels["tram"][20] - levels["metro"][20]) <= 5
        assert levels["platform"][49] > levels["platform"][8] + 3
        assert levels["cab"][20] < levels["metro"][20]
