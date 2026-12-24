"""Start the game in browsers whose graphics never answer, refuse, or are missing altogether.

Each start has to reach the menu on WebGL 2, or say in words why it cannot.
"""
import argparse
from pathlib import Path
from time import monotonic

from qa.browser import ROOT, asked, serve, sync_playwright

HANG = 'new Promise(()=>{})'
WEBGPU = 'globalThis.GPU&&(GPU.prototype.requestAdapter='
CASES = {
    'as it is': ('', None),
    'no answer from the adapter': (f'{WEBGPU}()=>{HANG})', 'no adapter after 5 s'),
    'no answer from the device': (f'globalThis.GPUAdapter&&(GPUAdapter.prototype.requestDevice=()=>{HANG})', 'no device after 5 s'),
    'no adapter': (f'{WEBGPU}()=>Promise.resolve(null))', 'no adapter'),
    'a late device': ("""if(globalThis.GPUAdapter){const ask=GPUAdapter.prototype.requestDevice
        GPUAdapter.prototype.requestDevice=async function(...a){const device=await ask.apply(this,a);await new Promise(r=>setTimeout(r,7000))
          device.lost.then(({reason})=>{window.__late=reason});return device}}""", 'no device after 5 s'),
    'lost while loading': ("""if(globalThis.GPUAdapter){const ask=GPUAdapter.prototype.requestDevice
        GPUAdapter.prototype.requestDevice=async function(...a){const device=await ask.apply(this,a)
          const lost=new Promise(r=>setTimeout(()=>r({reason:'unknown',message:'test'}),1500))
          Object.defineProperty(device,'lost',{value:lost});return device}}""", 'WebGL 2 instead of WebGPU, this tab lost the graphics before'),
    'no graphics at all': (f"""{WEBGPU}()=>Promise.resolve(null))
        const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...a){{return /^webg/.test(kind)?null:get.call(this,kind,...a)}}""", None),
}
STEPS = "JSON.parse(localStorage['ratikka.v1.trace']).steps"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--engine', choices=['webkit', 'chromium'], default='webkit')
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--cases', nargs='*', choices=CASES, default=list(CASES))
    args = parser.parse_args()
    with serve(args.web) as base, sync_playwright() as pw:
        options = dict(channel='chromium', args=['--enable-gpu', '--use-angle=metal']) if args.engine == 'chromium' else {}
        browser = asked(getattr(pw, args.engine).launch(**options))
        view = dict(viewport=dict(width=420, height=746), is_mobile=True, has_touch=True, device_scale_factor=2) if args.phone else dict(viewport=dict(width=900, height=600))
        for name in args.cases:
            script, why = CASES[name]
            page = browser.new_context(**view).new_page()
            page.set_default_timeout(90000)
            page.add_init_script(script)
            began = monotonic()
            page.goto(base+'/?qa&webgpu', wait_until='commit')
            page.wait_for_function('window.__ratikkaSmoke')
            took, smoke, steps = monotonic()-began, page.evaluate('window.__ratikkaSmoke'), page.evaluate(STEPS)
            told = [s for s in steps if any(w in s for w in ('graphics', 'Web', 'error'))]
            print(f'{args.engine} {name}: {smoke[:60]} after {took:.0f} s |', ' | '.join(told), flush=True)
            if name == 'no graphics at all':
                assert smoke.startswith('FAIL This browser could not open 3D graphics'), smoke
                assert page.locator('#problem').is_visible()
            else:
                assert smoke.startswith('PASS'), smoke
            if why:
                assert any(why in s for s in steps), steps
                assert page.evaluate('ratikka.stage.display.api') == 'WebGL 2'
            if name == 'lost while loading':
                before = page.evaluate("JSON.parse(localStorage['ratikka.v1.trace.past'])[0].steps")
                assert 'starting again with WebGL 2 in this tab' in before[-1], before
                # The choice ends with the tab. All tabs write to one log, so close this one first.
                fresh = page.context.new_page()
                page.close()
                fresh.goto(base+'/?qa&webgpu', wait_until='commit')
                fresh.wait_for_function('window.__ratikkaSmoke', timeout=90000)
                steps = fresh.evaluate(STEPS)
                assert fresh.evaluate('window.__ratikkaSmoke').startswith('PASS')
                assert not any('this tab lost' in s for s in steps), steps
                print('a new tab:', fresh.evaluate('ratikka.stage.display.api'), '|', ' | '.join(s for s in steps if 'graphics' in s or 'Web' in s), flush=True)
            if name == 'a late device':
                page.wait_for_function("window.__late==='destroyed'", timeout=20000)
            page.context.close()
        browser.close()


main()
