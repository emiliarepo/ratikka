"""Take the graphics away from an emulated phone without a word, as Safari can, and see the journey go on.

The first time it happens while the ride is still being prepared, then twice in the middle of it. The game has to
notice each time and start again by itself: with fewer effects, with the fewest, and only then on WebGL 2. The next
visit, in a new tab, must start on WebGL 2 at once.
"""
import argparse
from pathlib import Path

from qa.browser import ROOT, chromium, serve

# From here on the device takes no work, and `lost` never answers.
SILENT = """if(globalThis.GPUDevice){const open=GPUDevice.prototype.createCommandEncoder
  GPUDevice.prototype.createCommandEncoder=function(...a){if(window.__dead)throw Error('Unable to make command encoder.');return open.apply(this,a)}}"""
STEPS = "JSON.parse(localStorage['ratikka.v1.trace']).steps"
RIDING = "window.ratikka?.playing&&!ratikka.loading&&!window.__dead"
STATE = """()=>{const {game,stage,settings}=ratikka
  return {api:stage.display.api,mode:game.mode,key:game.key,s:Math.round(game.train?.s??0),drawn:stage.display.shadowMap.enabled,
    chosen:settings.graphics,losses:localStorage['ratikka.v1.losses']}}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    with serve(args.web) as base, chromium() as browser:
        context = browser.new_context(viewport=dict(width=420, height=746), is_mobile=True, has_touch=True)
        page = context.new_page()
        # On Linux the processor draws the pictures, and a start takes minutes.
        page.set_default_timeout(400000)
        page.add_init_script(SILENT)
        page.goto(base+'/?qa', wait_until='commit')
        page.wait_for_function("window.__ratikkaSmoke?.startsWith('PASS')&&window.ratikka")
        assert page.evaluate('ratikka.stage.display.api') == 'WebGPU', 'this browser has no WebGPU, so there is nothing to lose'
        page.evaluate("void ratikka.start({mode:'ride',key:'12-0',index:4,time:43200})")
        page.wait_for_function(f"(s=>s.slice(s.findIndex(t=>/ start ride /.test(t))).some(t=>/ shaders\\b/.test(t))&&s.some(t=>/ start ride /.test(t)))({STEPS})")
        for turn, (api, told) in enumerate((('WebGPU', 'starting the same journey again'), ('WebGPU', 'coming back'), ('WebGL 2', 'coming back'))):
            before = page.evaluate(STATE)
            page.evaluate('window.__dead=true')
            page.wait_for_function(RIDING)
            now, steps = page.evaluate(STATE), page.evaluate(STEPS)
            print(f'loss {turn+1}: {before} -> {now}', flush=True)
            assert now['api'] == api, (now, steps)
            assert (now['mode'], now['key']) == ('ride', '12-0'), now
            assert any(told in s for s in steps), steps
            assert turn or now['drawn'] is False, 'the first step down on a phone leaves the shadows out'
            assert now['chosen'] == before['chosen'], 'the level the player chose must stay'
            if turn:
                assert abs(now['s']-before['s']) < 80, 'the ride did not go on where it was'
            page.wait_for_timeout(4000)
        page.close()
        later = context.new_page()
        later.set_default_timeout(400000)
        later.goto(base+'/?qa', wait_until='commit')
        later.wait_for_function("window.__ratikkaSmoke?.startsWith('PASS')&&window.ratikka")
        now = later.evaluate(STATE)
        print('next visit:', now, flush=True)
        assert now['api'] == 'WebGL 2', (now, later.evaluate(STEPS))
        assert now['drawn'], 'WebGL 2 draws all the player chose'


main()
