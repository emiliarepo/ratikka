"""Line directory and journey controls on the local Three.js edition."""
from browser import ROOT, OUT, chromium, serve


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
    key = page.input_value('#route-dir')
    action('swap')
    assert key != page.input_value('#route-dir')
    action('swap')
    assert key == page.input_value('#route-dir')
    all_lines = '.line-strip [aria-haspopup]'
    page.focus(all_lines)
    page.keyboard.press('Enter')
    assert page.locator('.line-book [aria-pressed]').count() == 53
    assert page.evaluate('Object.keys(ratikka.stage.network.routes).every(key=>ratikka.pages.finder.directions.some(d=>d.key===key))')
    print('Distinct line labels', page.evaluate('new Set(ratikka.pages.finder.directions.map(d=>d.line)).size'))
    shot('directory')
    page.keyboard.press('Escape')
    assert page.locator('.line-book:visible').count() == 0
    click(all_lines)
    click('.line-list button:first-child')
    shot('plan-network')
    action('return-line')
    assert page.input_value('#route-dir') == key
    click(all_lines)
    click('.line-list [aria-pressed]:has-text("Nihti")')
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
    action('map')
    shot('live')
    before = page.evaluate('ratikka.game.key')
    assert page.input_value('#find-dir') == before
    page.select_option('#find-dir', '13-0')
    shot('other')
    click('.line-facing button')
    assert page.input_value('#find-dir') == '13-1'
    assert page.evaluate('ratikka.game.key') == before
    page.select_option('#find-dir', '')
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
        click('.line-strip [aria-label="Line '+line+'"]')
        assert page.input_value('#find-dir').startswith(line+'-')
        shot('fixture-'+line)
    page.close()


if __name__ == '__main__':
    with serve(ROOT/'web') as url, chromium() as browser:
        for profile in [('desktop',1440,900,False),('portrait',390,844,True),('landscape',844,390,True)]:
            run(browser,url,*profile)
