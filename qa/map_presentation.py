"""Check the real 2D journey map without painting compiled-tile shading."""
from argparse import ArgumentParser
from pathlib import Path
from browser import ROOT, OUT, chromium, serve


def check(client, url, touch, expected):
    page = client.new_page(viewport={'width': 390 if touch else 1440, 'height': 850 if touch else 940},
                           has_touch=touch, is_mobile=touch)
    page.set_default_timeout(45000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""(() => {
      const proto=CanvasRenderingContext2D.prototype, fill=proto.fill, image=proto.drawImage
      window.mapMasks=0; window.mapAtlasDraws=0
      proto.fill=function(...args){
        if(this.canvas.closest('#atlas')&&args[1]==='evenodd'&&this.globalAlpha<1)window.mapMasks++
        return fill.apply(this,args)
      }
      proto.drawImage=function(...args){
        if(this.canvas.closest('#atlas'))window.mapAtlasDraws++
        return image.apply(this,args)
      }
    })()""")
    try:
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        page.wait_for_selector('#load', state='hidden')
        page.wait_for_function('window.ratikka && !ratikka.loading')
        def act(verb):
            el=page.locator(f'[data-do="{verb}"]:visible').first
            (el.tap if touch else el.click)()
        act('drive')
        # Use the same route as the report, regardless of the planner's default.
        page.evaluate("""() => {
          ratikka.pages.form.key='12-0'
          ratikka.pages.form.index=0
          ratikka.pages.show('drive')
        }""")
        act('launch')
        page.wait_for_function("!ratikka.loading && ratikka.game.key==='12-0' && ratikka.game.mode==='drive'")
        act('map')
        page.wait_for_selector('#atlas canvas[aria-label="Route map"]', state='visible')
        page.wait_for_function('window.mapAtlasDraws > 0')
        actual = page.evaluate('window.mapMasks')
        assert (actual > 0) is expected, f'Translucent tile fill: expected {expected}, count {actual}'
        OUT.mkdir(exist_ok=True,parents=True)
        page.screenshot(path=OUT/f'map-presentation-{"before" if expected else "after"}-{"touch" if touch else "desktop"}.png')
        act('back')
        page.wait_for_selector('#atlas',state='hidden')
        assert not errors, errors
        print('touch' if touch else 'desktop', 'atlas drew and closed; translucent mask count',actual,flush=True)
    finally:
        page.close()


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--expect-veil',action='store_true')
    args=parser.parse_args()
    with serve(args.web.resolve()) as url, chromium() as client:
        for touch in False,True:
            check(client,url,touch,args.expect_veil)
