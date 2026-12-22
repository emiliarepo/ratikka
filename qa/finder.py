"""Live-map journeys. Pass --web .local/finder/web for the isolated build."""
import argparse
from pathlib import Path
from browser import ROOT, OUT, chromium, serve


def run(browser, url, profile, width, height, touch):
    out = OUT / 'finder' / profile
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=width, height=height), is_mobile=touch, has_touch=touch)
    page.set_default_timeout(18000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def state(expr):
        return page.evaluate('()=>{const a=ratikka,g=a.game,f=a.pages.finder;return '+expr+'}')

    def shot(name):
        page.wait_for_timeout(380)
        page.screenshot(path=out / (name+'.png'))
        print(profile, name, errors, flush=True)
        assert not errors

    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    def action(name):
        click('[data-do="'+name+'"]:visible')

    def ready():
        page.wait_for_selector('#load', state='hidden')
        assert not errors, errors

    def find(query):
        page.fill('#find-place', query)
        click('.find-row')

    def jump():
        click('#find-detail button:enabled')
        ready()
        assert state('a.playing && !a.stage.city.failed.size')

    try:
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        ready()
        action('trip')
        page.locator('[data-mode=walk]').tap() if touch else page.click('[data-mode=walk]')
        ready()
        page.evaluate("ratikka.open('map')")
        shot('overview')
        for i, key in enumerate(['12-0','12-1']):
            page.select_option('#find-kind','tram')
            click('#find-dir')
            click('.line-list [data-line="'+key.split('-')[0]+'"]')
            if page.locator('#find-dir').get_attribute('value') != key:
                click('.line-swap')
            car = state("f.cars.filter(c=>c.dir.key==='"+key+"'&&c.entry.speed>1).sort((a,b)=>a.x-b.x)[0].entry")
            before = state('g.clock')
            page.fill('#find-place', str(car.get('number') or (638+int(car['run']['start']/50)%10)))
            assert page.locator('.find-row').count()>0
            # Fleet labels may repeat. Choose the row by the run shown on the map.
            page.evaluate("""uid=>{
              const a=ratikka,c=a.pages.finder.cars.find(c=>c.entry.run.uid===uid)
              a.pages.map.focus(c.x,c.z,260)
            }""", car['run']['uid'])
            page.wait_for_timeout(280)
            box = page.locator('#atlas canvas').last.bounding_box()
            x, y = box['x']+box['width']/2, box['y']+box['height']/2
            (page.touchscreen.tap if touch else page.mouse.click)(x,y)
            assert state('f.selected?.entry?.run.uid') == car['run']['uid']
            shot('tram-'+key)
            jump()
            assert state('g.ride.run.uid') == car['run']['uid']
            assert state('g.key') == key and state('g.ride.offset') == car['offset']
            assert 0 <= state('g.clock')-before < 5
            shot('riding-'+key)
            page.evaluate("ratikka.open('map')")
        page.evaluate("ratikka.pages.map.focus(480,-864,95)")
        page.wait_for_timeout(300)
        (page.touchscreen.tap if touch else page.mouse.click)(x,y)
        page.wait_for_selector('#find-detail button',state='hidden')
        assert 'No safe walking spot' in page.inner_text('#find-detail')
        find('Kageludden')
        assert 'Keilaniemi' in page.inner_text('#find-detail')
        outside = state("f.stops.find(s=>!s.covered&&!f.stops.some(t=>t.covered&&t.code===s.code))?.code")
        if outside:
            find(outside)
            shot('outside')
            assert not page.locator('#find-detail button').is_visible()
        find('Jarnvagstorget')
        assert 'Rautatientori' in page.inner_text('#find-detail')
        find('H0303')
        assert state('f.selected.dir.ride')
        shot('stop')
        before = state('g.clock')
        jump()
        assert state('g.walking && !g.ground.surface(g.pose.x,g.pose.z).blocked')
        assert 0 <= state('g.clock')-before < 5
        shot('walking')
        page.evaluate("ratikka.open('map')")
        # A stop that only other lines serve, or any second stop in a city that offers every line.
        other = state("(f.stops.find(s=>!s.dir.ride&&s.covered&&!f.stops.some(t=>t.dir.ride&&t.code===s.code))??f.stops.find(s=>s.covered&&s.code!=='H0303')).code")
        find(other)
        shot('other-line')
        jump()
        assert state('g.walking && !g.ground.surface(g.pose.x,g.pose.z).blocked')
        page.evaluate("ratikka.open('map')")
        click('#find-return')
        jump()
        assert state('g.walking && Math.hypot(g.pose.x-94.31,g.pose.z+221.09)<25')
        shot('return')
    finally:
        if errors:
            print(errors)
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    with serve(args.web) as url, chromium() as browser:
        for profile in [('desktop',1440,900,False),('portrait',390,844,True),('landscape',844,390,True)]:
            run(browser,url,*profile)
