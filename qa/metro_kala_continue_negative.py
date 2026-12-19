"""One cold malformed-checkpoint test; optional software WebGL, no walk or GPU route replay."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import re

from playwright.sync_api import sync_playwright
from fleet_menu import ready
from metro_combined_pilots import require_packaged_revision

p=ArgumentParser(description=__doc__)
p.add_argument("base")
p.add_argument("fixture",type=Path)
p.add_argument("--software",action="store_true")
a=p.parse_args()
assert urlparse(a.base).hostname in ("localhost","127.0.0.1","::1")
raw=a.fixture.read_text()
bad=json.loads(raw)
slot="ratikka.v1.session-kalasatama-a-native-local-proof"
assert bad["mappedCentral"]=="kalasatama-hall-a-both-2" and bad["kalaA"]["entrance"]=="n1721173720"
url=a.base+"/?qa&kalasatama-street-a&kalasatama-north-lift&kalasatama-south-lift&kalasatama-continue-qa"
with sync_playwright() as pw:
    launch_args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader",
                 "--disable-gpu-compositing"] if a.software else ["--enable-gpu","--use-angle=metal"]
    with pw.chromium.launch(channel="chromium",headless=True,args=launch_args) as browser:
        page=browser.new_page(viewport={"width":900,"height":640})
        page.set_default_timeout(75000 if a.software else 45000)
        page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
        guards={k:json.dumps({"testUnrelated":k}) for k in
                ("ratikka.v1.session","ratikka.v1.session-east-trunk","ratikka.v1.session-lauttis-mall-native-local-proof")}
        entries={**guards,slot:raw,"ratikka.v1.preferences":json.dumps(dict(quality=0,muted=True,optics=False,reflections=False))}
        page.add_init_script(f"for(const [k,v] of Object.entries({json.dumps(entries)}))localStorage.setItem(k,v)")
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        response=page.goto(url,wait_until="domcontentloaded",timeout=60000)
        assert response and response.status==200 and 'name="ratikka-city"' in response.text(),(page.url,response)
        # Software rendering on the busy machine can block Chromium's
        # main thread for longer than our hardware receipt's 2.5s gate.
        page.locator('meta[name="ratikka-city"]').wait_for(state='attached',timeout=20000)
        require_packaged_revision(page)
        ready(page)
        page.wait_for_function("ratikka.stage.kalaContinuePilot&&ratikka.subway?.data.stations.length===16")
        renderer=page.evaluate("""()=>{
          const gl=ratikka.stage.display.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info')
          return gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
        }""")
        if a.software:assert "swiftshader" in renderer.lower(),renderer
        storage=lambda k:page.evaluate("k=>localStorage.getItem(k)",k)
        assert storage(slot)==raw and page.evaluate("ratikka.saved")==bad
        origin=page.evaluate("""()=>{
          const a=ratikka,s=a.stage,em=s.emerge
          const state=window.badStats={scene:s.scene.uuid,emergences:0,played:0}
          s.emerge=function(opts){state.emergences++;return em.call(this,opts)}
          function frame(){
            if(a.metro||a.playing)state.played++
            requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
          return state.scene
        }""")
        page.get_by_role("button",name=re.compile(r"^Continue(?:\s|$)")).first.click()
        page.get_by_text("This Kalasatama walk can’t resume here.",exact=False).wait_for()
        page.locator("#load").wait_for(state="hidden")
        result=page.evaluate("()=>({...badStats,current:ratikka.stage.scene.uuid,playing:ratikka.playing,metro:!!ratikka.metro})")
        assert result==dict(scene=origin,current=origin,played=0,emergences=0,playing=False,metro=False),result
        assert page.evaluate("ratikka.saved")==bad and storage(slot)==raw
        assert {k:storage(k) for k in guards}==guards and not errors,errors
        print("PASS",json.dumps(dict(renderer=renderer,fixturePreserved=True,otherSlotsPreserved=True,
              invalidPosRejected=True,noWorldStart=True,receipt=result)),flush=True)
