"""Line directory and journey controls on the local Three.js edition."""
from browser import ROOT, OUT, serve, sync_playwright
from trip import choose, chosen, go
import argparse


def run(browser, url, profile, width, height, touch):
    out = OUT / 'linjat' / profile
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=width, height=height), is_mobile=touch, has_touch=touch)
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    def action(name):
        click('[data-do="'+name+'"]:visible')

    def shot(name):
        page.wait_for_timeout(350)
        page.screenshot(path=out / (name+'.png'))
        print(profile, name, errors, flush=True)
        assert not errors, errors

    def ready():
        page.wait_for_selector('#load', state='hidden', timeout=60000)

    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready()
    action('walk')
    key = chosen(page)
    choose(page, '13-0', 'Nihti', touch=touch)
    choose(page, '13-1', touch=touch)
    assert page.inner_text('[data-sub=from] b') == 'Maistraatintori', 'Nihti is the last stop this way'
    choose(page, '13-1', 'Pasilan asema', touch=touch)
    choose(page, '13-0', touch=touch)
    assert page.inner_text('[data-sub=from] b') == 'Pasilan asema'
    choose(page, '13-1', touch=touch)
    for query, place in [('nihti', 'Nihti'), ('Knekten', 'Nihti'), ('H0870', 'Nihti')]:
        page.fill('#trip-find', query)
        assert place in page.locator('[data-do=place]').first.inner_text(), query
    page.fill('#trip-find', '13')
    assert page.locator('.trip-found button').count() == 1
    page.fill('#trip-find', 'unmatched stop')
    assert page.locator('.trip-found [role=status]').count() == 1
    shot('search')
    page.fill('#trip-find', '')
    choose(page, key, 0, touch=touch)
    # Any other line's stop on the map opens that place, with its lines.
    page.evaluate('''()=>{const d=ratikka.pages.directions.find(d=>d.key==='13-1');const i=2,s=d.stops[i]
      ratikka.pages.map.focus(s.x,s.z,500);window.stop={name:s.name,x:s.x,z:s.z}}''')
    page.wait_for_timeout(400)
    x, y = page.evaluate('''()=>{const p=document.querySelector('#page').getBoundingClientRect(),a=document.querySelector('#atlas').getBoundingClientRect()
      const beside=p.width<innerWidth*.8
      return [((beside?p.right:0)+a.right)/2,beside?(a.top+a.bottom)/2:(a.top+p.top)/2]}''')
    (page.touchscreen.tap if touch else page.mouse.click)(x, y)
    assert page.locator('#heading').inner_text() == page.evaluate('stop.name'), page.locator('#heading').inner_text()
    shot('place')
    page.keyboard.press('Escape')
    assert chosen(page) == key
    go(page, 'walk', touch=touch)
    ready()
    page.evaluate("ratikka.open('map')")
    shot('live')
    before = page.evaluate('ratikka.game.key')
    assert page.get_attribute('#find-dir','value') == before
    click('#find-dir')
    assert page.evaluate('Array.from(document.querySelectorAll(".line-list button")).every(b=>b.scrollWidth<=b.clientWidth+1&&b.clientHeight>=44)')
    page.fill('.line-book input','13')
    click('.line-list [data-key="13-0"]')
    shot('other')
    click('.line-swap')
    assert page.get_attribute('#find-dir','value') == '13-1'
    assert page.evaluate('ratikka.game.key') == before
    click('#find-dir')
    click('.line-network')
    shot('network')
    page.fill('#find-place', 'H0303')
    click('.find-row')
    shot('shared')
    click('.connections')
    shot('platform')
    click('.line-list [aria-pressed=false]')
    assert page.evaluate('ratikka.pages.finder.selected.code') == 'H0303'
    assert page.evaluate('ratikka.game.key') == before
    # Layout fixture only. Use actual network directions without adding fake
    # vehicles, simulated timetables or any playable route to the production app.
    page.evaluate("""async ()=>{
      const {lineBar}=await import('./ui/lines/index.js')
      const dirs=ratikka.pages.finder.directions.map(d=>({...d,ride:d.ride||['11','13'].includes(d.line)}))
      const mount=d=>{
        lineBar(document.querySelector('#route-bar'),dirs,d,mount)
        ratikka.pages.finder.filter=d
        ratikka.pages.finder.list()
        ratikka.pages.map.line(d.line,d.key)
      }
      ratikka.pages.finder.filter=null
      document.querySelector('#find-detail').replaceChildren()
      document.querySelector('#find-place').value=''
      ratikka.pages.finder.list()
      mount(dirs.find(d=>d.key==='12-0'))
    }""")
    for line in ['11','12','13']:
        click('#find-dir')
        click('.line-list [data-line="'+line+'"]')
        assert page.get_attribute('#find-dir','value').startswith(line+'-')
        shot('fixture-'+line)
    page.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--webkit',action='store_true')
    wk=parser.parse_args().webkit
    with serve(ROOT/'web') as url,sync_playwright() as pw:
        browser=pw.webkit.launch() if wk else pw.chromium.launch(channel='chromium',args=['--enable-gpu','--use-angle=metal'])
        try:
            for profile in [('desktop',1440,900,False),('portrait',390,844,True),('landscape',844,390,True)]:
                run(browser,url,('wk-' if wk else '')+profile[0],*profile[1:])
        finally:
            browser.close()
