"""Choose each tram from the visible planner, including a change of route."""
import argparse
from pathlib import Path
from browser import ROOT, OUT, serve, chromium

def choose(browser, url, profile, out):
    w, h = {'desktop': (1380,840), 'portrait': (420,912), 'landscape': (844,390), 'small': (360,780)}[profile]
    touch = profile != 'desktop'
    page = browser.new_page(viewport=dict(width=w,height=h),is_mobile=touch,has_touch=touch)
    page.set_default_timeout(30000)
    out.mkdir(exist_ok=True,parents=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:400]) if m.type == 'error' else None)
    page.add_init_script("""localStorage.setItem('ratikka.v1.preferences',JSON.stringify({muted:true}))""")
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')

    def hit(selector):
        item=page.locator(selector+':visible').first
        item.tap() if touch else item.click()

    def select(line):
        hit('#route-dir')
        hit('.line-list [data-line="'+line+'"]')

    def capture(name):
        page.wait_for_timeout(225)
        page.screenshot(path=out/(profile+'-'+name+'.png'))
        assert not errors,errors[:5]

    keys = page.evaluate("Object.keys(ratikka.stage.routes)")
    for mode in ('drive','ride'):
        for line in ('13','11'):
            if line+'-0' not in keys:
                continue
            tag = mode+'-'+line
            hit('[data-do="'+mode+'"]')
            select('12')
            assert not page.locator('.car-choice').count()
            select(line)
            hit('[data-stock="x54"]')
            if mode=='drive':
                page.select_option('#number','644')
            hit('[data-stock="valmet"]')
            assert page.locator('[data-stock="valmet"]').get_attribute('aria-pressed')=='true'
            assert page.evaluate("""[...document.querySelectorAll('.car-choice')].every(c=>{
                const b=c.getBoundingClientRect()
                return b.height>=44&&b.width>=88&&b.left>0&&b.right<=innerWidth&&c.scrollWidth<=c.clientWidth+1
            })""")
            if mode=='drive':
                assert page.locator('#number option').count()==42
                page.select_option('#number','77')
                hit('[data-stock="x54"]')
                assert page.input_value('#number')=='644'
                hit('[data-stock="valmet"]')
            select('12')
            assert not page.locator('.car-choice').count()
            select(line)
            if mode=='drive':
                assert page.input_value('#number')=='77'
            hit('[data-do="swap"]')
            assert page.locator('[data-stock="valmet"]').get_attribute('aria-pressed')=='true'
            capture('select-'+tag)
            key=page.get_attribute('#route-dir','value')
            hit('[data-do="launch"]')
            page.wait_for_function('ratikka.playing&&!ratikka.loading&&document.querySelector("#load").hidden')
            state = page.evaluate("""()=>{const {stage:s,game:g}=ratikka
              return [g.mode,g.key,g.stock,g.number,s.fleet.player.seats.length,s.gl.getError(),s.city.failed.size]}""")
            assert state==[mode,key,'valmet',77,49,0,0],state
            capture('play-'+tag)
            print(profile,state,flush=True)
            page.evaluate('ratikka.open("pause")')
            hit('[data-do="home"]')
            page.wait_for_selector('#load',state='hidden')
    assert not errors,errors[:5]
    page.close()


if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--profile',default='all')
    args.add_argument('--out',type=Path,default=OUT/'rolling')
    opts=args.parse_args()
    with serve(ROOT/'web') as url, chromium() as browser:
        for profile in (['desktop','portrait','landscape','small'] if opts.profile=='all' else [opts.profile]):
            choose(browser,url,profile,opts.out)
