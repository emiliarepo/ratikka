"""All-tier x all-weather WebGL2 shader compile, off-route terrain, and perf budget gate.

Verifies zero WebGL shader/console/page errors across Light, Balanced, and High
under clear, rain, snow, and night lighting (including off-route factor=1 tiles),
and enforces draw-call / frame-time ceilings on Light and High.
"""
from __future__ import annotations

import argparse
import json
import sys

import qa.browser as qb

CASES = [
    {"name": "light-summer-day", "quality": 0, "season": "summer", "weather": "clear", "hour": 13, "mode": "ride", "maxCalls": 460, "maxMs": 12.0},
    {"name": "balanced-autumn-rain", "quality": 1, "season": "autumn", "weather": "rain", "hour": 17, "mode": "ride"},
    {"name": "high-summer-day", "quality": 2, "season": "summer", "weather": "clear", "hour": 13, "mode": "ride", "maxCalls": 680, "maxMs": 14.0},
    {"name": "high-winter-snow", "quality": 2, "season": "winter", "weather": "snow", "hour": 11, "mode": "ride"},
    {"name": "high-autumn-rain-night", "quality": 2, "season": "autumn", "weather": "rain", "hour": 22, "mode": "ride"},
    {"name": "high-offroute-walk", "quality": 2, "season": "summer", "weather": "clear", "hour": 13, "mode": "offroute"},
]


def run(web_dir: str = "web") -> dict:
    results = []
    failures = []
    with qb.serve(web_dir) as url, qb.chromium() as browser:
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.goto(url + "/?line=12&qa=1", wait_until="domcontentloaded")
        page.wait_for_function("() => !!window.ratikka?.stage?.game?.key", timeout=20000)
        page.evaluate("async () => { await window.ratikka.stage.prepare({mode: 'ride', key: '12-0', index: 3, time: 13 * 3600}); }")

        for case in CASES:
            errors.clear()
            metrics = page.evaluate(
                """(c) => {
                  const app = window.ratikka;
                  app.settings.quality = c.quality;
                  app.settings.season = c.season;
                  app.settings.weather = c.weather;
                  app.stage.resize();
                  if (c.mode === 'offroute') {
                    app.stage.game.start({mode: 'walk', key: '12-0', index: 3, time: c.hour * 3600});
                    // Fly to an off-route coarse (factor=1) neighbourhood (Kulosaari / Eira edge)
                    app.stage.lens.free = {x: 2680, y: 24, z: -1650, yaw: 0.4, pitch: -0.45, fov: 58};
                  } else {
                    app.stage.lens.free = null;
                    app.stage.game.start({mode: 'ride', key: '12-0', index: 3, time: c.hour * 3600});
                  }
                  for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.display = 'none';
                  const gl = app.stage.display.getContext();
                  const ms = [], calls = [], tris = [];
                  for (let i = 0; i < 24; i++) {
                    const t0 = performance.now();
                    app.stage.frame(1 / 60, {});
                    gl.finish();
                    const t1 = performance.now();
                    if (i >= 6) {
                      ms.push(t1 - t0);
                      const info = app.stage.display.info.render;
                      calls.push(info.calls);
                      tris.push(info.triangles);
                    }
                  }
                  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
                  return {
                    avgMs: +avg(ms).toFixed(2),
                    avgCalls: Math.round(avg(calls)),
                    avgTris: Math.round(avg(tris)),
                  };
                }""",
                case,
            )
            row = {"case": case["name"], **metrics, "errors": list(errors)}
            results.append(row)
            if errors:
                failures.append(f"{case['name']}: {len(errors)} error(s): {errors[0][:160]}")
            if "maxCalls" in case and metrics["avgCalls"] > case["maxCalls"]:
                failures.append(f"{case['name']}: avgCalls {metrics['avgCalls']} > {case['maxCalls']}")
            if "maxMs" in case and metrics["avgMs"] > case["maxMs"]:
                failures.append(f"{case['name']}: avgMs {metrics['avgMs']} > {case['maxMs']}")
        page.close()
    return {"ok": not failures, "results": results, "failures": failures}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("web", nargs="?", default="web")
    args = ap.parse_args()
    report = run(args.web)
    print(json.dumps(report, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
