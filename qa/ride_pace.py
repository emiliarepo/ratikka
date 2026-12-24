"""Slow a phone ride down and check that the renderer itself draws less, then recovers.

The delay is added outside the game's own frame and depends only on what the
renderer draws, so a guard that is not connected to it never gets faster.
"""
import argparse
import json
from pathlib import Path
from time import monotonic
from browser import ROOT, serve, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--web', type=Path, default=ROOT/'web')
parser.add_argument('--webgpu', action='store_true', help='WebGPU instead of the WebGL 2 that an iPhone starts with')
args = parser.parse_args()

PREFERENCES = dict(quality=1, shadows=True, reflections=True, optics=True, resolution=.91,
    season='summer', weather='clear', time=43200, live=False)
SETUP = """() => {
  window.drawn=()=>{const {display,sky}=ratikka.stage
    return {width:display.domElement.width,shadow:sky.sun.shadow.intensity,mirror:sky.u.showMirror.value}}
  window.full=drawn();window.load=1;window.gaps=[]
  let last=0
  const spin=t=>{
    if(last)gaps.push(t-last);last=t;if(gaps.length>30)gaps.shift()
    const d=drawn(),ms=load*(20+(d.width>full.width*.9?40:0)+(d.shadow>0?25:0)+(d.mirror?25:0)),start=performance.now()
    while(performance.now()-start<ms);
    requestAnimationFrame(spin)
  }
  requestAnimationFrame(spin)
}"""


def main():
    with serve(args.web) as base, sync_playwright() as pw:
        browser = pw.webkit.launch()
        page = browser.new_page(viewport=dict(width=375, height=667), is_mobile=True, has_touch=True, device_scale_factor=3)
        page.set_default_timeout(60000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(f"localStorage['ratikka.v1.preferences']??={json.dumps(json.dumps(PREFERENCES))}")
        page.goto(base+'/?qa'+('&webgpu' if args.webgpu else '&webgl'))
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        began = monotonic()

        def ride():
            # A stop by the sea, where the water mirrors the scene.
            page.evaluate("""async()=>{const r=ratikka.stage.routes['12-0']
              const index=r.stops.findIndex(s=>{const x=r.pose(s.s).x;return x>1000&&x<3900})
              await ratikka.start({mode:'drive',key:'12-0',index,time:43200})}""")
            page.wait_for_function('ratikka.playing&&!ratikka.loading')

        def state():
            return page.evaluate('({...drawn(),fps:Math.round(1000*gaps.length/gaps.reduce((a,b)=>a+b,0)),error:ratikka.stage.gl.getError()})')

        def until(what, condition, seconds=45):
            try:
                page.wait_for_function('()=>{const d=drawn();return '+condition+'}', timeout=seconds*1000)
            except Exception:
                steps = page.evaluate("JSON.parse(localStorage['ratikka.v1.trace']).steps.slice(-8)")
                raise AssertionError(f'{what}: the renderer still draws {state()}\n'+'\n'.join(steps)) from None
            page.wait_for_timeout(1500)
            now = state()
            print(f'{monotonic()-began:5.0f} s  {what}: {now}', flush=True)
            # Reading an error clears it, so look at every one.
            assert now['error'] == 0, (what, now)

        ride()
        page.wait_for_function('ratikka.stage.sky.u.showMirror.value===1')
        page.evaluate(SETUP)
        full = page.evaluate('full')
        assert full['shadow'] == 1 and full['mirror'] == 1, full
        page.wait_for_timeout(1500)
        print('       full picture under load:', state(), flush=True)
        until('all three parts out', 'd.width<full.width*.8&&d.shadow===0&&d.mirror===0')

        ride()
        until('a new ride starts the same way', 'd.width<full.width*.8&&d.shadow===0&&d.mirror===0', 1)

        page.evaluate('load=0')
        until('the last part is back after a good spell', 'd.shadow===1&&d.width<full.width*.8', 40)

        # What the player chooses is drawn at once. The guard then starts over.
        page.evaluate("load=1;ratikka.setting('resolution',.9)")
        until('a new choice restores the picture', 'd.width>full.width*.95&&d.shadow===1&&d.mirror===1', 3)
        until('and slows down again', 'd.mirror===0', 20)

        # A lost graphics device does not come back. The page starts again by itself and goes on.
        with page.expect_navigation(wait_until='commit'):
            page.evaluate("setTimeout(()=>ratikka.stage.display.onDeviceLost({api:'check',message:'lost on purpose'}))")
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        page.wait_for_function("ratikka.playing&&!ratikka.loading&&ratikka.game.mode==='drive'")

        saved = page.evaluate("JSON.parse(localStorage['ratikka.v1.preferences'])")
        assert saved['shadows'] and saved['reflections'] and saved['quality'] == 1, saved

        # The report names every change of the speed button, and the last second of play.
        page.evaluate("load=0;ratikka.start({mode:'ride',key:'12-0',index:3,time:43200})")
        page.wait_for_function('ratikka.playing&&!ratikka.loading')
        for _ in range(3):
            page.locator('#rate').tap()
        page.wait_for_function("/ 8x at .* on the graphics chip/.test(JSON.parse(localStorage['ratikka.v1.trace']).latest)")
        steps = page.evaluate("JSON.parse(localStorage['ratikka.v1.trace']).steps")
        assert any(' speed 1x to 2x at ' in step and step.endswith(', 4x, 8x') for step in steps), steps[-6:]
        print(page.evaluate("JSON.parse(localStorage['ratikka.v1.trace']).latest"), flush=True)
        assert not errors, errors
        browser.close()


main()
