"""Line directory and journey controls on the local Three.js edition."""
from browser import ROOT, OUT, serve, sync_playwright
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
        page.wait_for_selector('#load', state='hidden')

    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready()
    action('drive')
    shot('drive')
    key = page.get_attribute('#route-dir','value')
    action('swap')
    assert key != page.get_attribute('#route-dir','value')
    action('swap')
    assert key == page.get_attribute('#route-dir','value')
    # Both the text and the expanded affordance are part of the button.
    for fraction in (.12,.92):
        field=page.locator('#route-dir')
        box=field.bounding_box()
        assert box['height']>=44
        position={'x':box['width']*fraction,'y':box['height']*.51}
        field.tap(position=position) if touch else field.click(position=position)
        page.wait_for_selector('.line-book[open]')
        if touch:
            assert page.evaluate("document.activeElement?.type!=='search'")
        page.fill('.line-book input','13')
        assert page.locator('.line-list button').count()==1
        page.fill('.line-book input','nihti')
        assert page.locator('.line-list [data-key="13-0"]').count()==1
        page.fill('.line-book input','H0870')
        assert page.locator('.line-list [data-key="13-0"]').count()==1
        page.fill('.line-book input','unmatched stop')
        assert page.locator('.line-book [role="status"]').count()==1
        click('.line-book header button')
        assert key==page.get_attribute('#route-dir','value')
    all_lines = '#route-dir'
    page.focus(all_lines)
    page.keyboard.press('Enter')
    assert page.locator('.line-book [aria-pressed]').count() == page.evaluate('new Set(ratikka.pages.finder.directions.map(d=>d.line).filter(l=>!/H$/.test(l))).size')
    assert page.locator('.line-strip').count()==0
    assert page.evaluate('Array.from(document.querySelectorAll(".line-list button")).every(b=>b.scrollWidth<=b.clientWidth+1&&b.clientHeight>=44)')
    assert page.evaluate('Object.keys(ratikka.stage.network.routes).every(key=>ratikka.pages.finder.directions.some(d=>d.key===key))')
    print('Distinct line labels', page.evaluate('new Set(ratikka.pages.finder.directions.map(d=>d.line)).size'))
    shot('directory')
    page.keyboard.press('Escape')
    assert page.locator('.line-book:visible').count() == 0
    click(all_lines)
    click('.line-network')
    shot('plan-network')
    action('return-line')
    assert page.get_attribute('#route-dir','value') == key
    click(all_lines)
    click('.line-list [data-line="13"]')
    shot('preview')
    if page.locator('[data-do=return-line]').count():
        action('return-line')
    action('back')
    action('ride')
    shot('ride')
    action('back')
    action('walk')
    shot('walk')
    action('launch')
    ready()
    page.evaluate("ratikka.open('map')")
    shot('live')
    before = page.evaluate('ratikka.game.key')
    assert page.get_attribute('#find-dir','value') == before
    click('#find-dir')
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
      const {lineBar}=await import('./linjat/index.js')
      const dirs=ratikka.pages.finder.directions.map(d=>({...d,ride:d.ride||['11','13'].includes(d.line)}))
      const mount=d=>{
        lineBar(document.querySelector('#route-bar'),dirs,d,mount,true)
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
