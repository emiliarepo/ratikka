"""Check moving X54 rear-shot shadow freshness in the actual title renderer."""
from __future__ import annotations

import json
import sys

from qa.browser import chromium, serve


def run(web: str = "web") -> dict:
    with serve(web) as url, chromium() as browser:
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(url + "/?line=12&qa=1", wait_until="domcontentloaded")
        page.wait_for_function("() => !!window.ratikka?.stage?.game?.key")
        counts = page.evaluate("""async () => {
          const app = window.ratikka, stage = app.stage;
          app.playing = false;
          app.settings.quality = 2;
          app.settings.shadows = true;
          app.settings.time = 21.51*3600;
          stage.resize();
          await stage.prepare({mode:'menu'});
          function sample(at, reduced) {
            app.settings.reduced = false;
            stage.title();
            stage.frame(at, {});
            app.settings.reduced = reduced;
            let refresh = 0;
            const start = stage.game.train.s;
            for (let i=0; i<32; i++) {
              stage.frame(1/60, {});
              refresh += Number(stage.display.shadowMap.autoUpdate);
            }
            return {refresh, moved: stage.game.train.s !== start};
          }
          return {front:sample(1,false), rear:sample(29,false),
            overhead:sample(57,false), reduced:sample(29,true)};
        }""")
        return {"counts": counts, "errors": errors}


if __name__ == "__main__":
    result = run(sys.argv[1] if len(sys.argv) > 1 else "web")
    print(json.dumps(result, indent=2))
    counts = result["counts"]
    assert not result["errors"], result["errors"]
    assert counts["rear"] == {"refresh": 32, "moved": True}, counts
    assert counts["front"]["refresh"] < 32 and counts["overhead"]["refresh"] < 32, counts
    assert not counts["reduced"]["moved"] and counts["reduced"]["refresh"] < 32, counts
