"""Board, walk and go back from the map during a trip. Pass --web for another build."""
import argparse
from pathlib import Path
from browser import ROOT, OUT, chromium, serve
from trip import go, set_time


def run(browser, url, profile, width, height, touch):
    out = OUT / 'finder' / profile
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=width, height=height), is_mobile=touch, has_touch=touch)
    page.set_default_timeout(18000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def state(expr):
        return page.evaluate('()=>{const a=ratikka,g=a.game,t=a.pages.trip;return '+expr+'}')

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
        page.fill('#trip-find', query)
        click('[data-do=place]')

    def tap_map():
        page.wait_for_timeout(300)
        x, y = page.evaluate("""()=>{const p=document.querySelector('#page').getBoundingClientRect(),m=document.querySelector('#atlas').getBoundingClientRect()
          const beside=p.width<innerWidth*.8
          return [((beside?p.right:0)+m.right)/2,beside?(m.top+m.bottom)/2:(m.top+p.top)/2]}""")
        (page.touchscreen.tap if touch else page.mouse.click)(x, y)

    try:
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        ready()
        action('trip')
        set_time(page, '12:00', 0, touch=touch)
        go(page, 'walk', touch=touch)
        ready()
        for key in ('12-0', '12-1'):
            page.evaluate("ratikka.open('trip')")
            if key == '12-0':
                shot('overview')
            moving = "t.cars.filter(c=>c.dir.key==='"+key+"'&&c.entry.speed>1).sort((a,b)=>a.x-b.x)[0]?.entry"
            # Every tram of a line can stand at a stop at once. Then play on for a moment.
            for _ in range(30):
                car = state(moving)
                if car:
                    break
                page.evaluate('ratikka.play()')
                page.wait_for_timeout(2000)
                page.evaluate("ratikka.open('trip')")
            assert car, 'No moving tram on '+key
            number, before = str(car.get('number') or (638+int(car['run']['start']/50)%10)), state('g.clock')
            page.fill('#trip-find', number)
            # Fleet numbers may repeat. The row names the run shown on the map.
            assert page.locator('[data-do=car]').count() > 0
            shot('search-'+key)
            page.fill('#trip-find', '')
            page.evaluate("""uid=>{const {pages}=ratikka,c=pages.trip.cars.find(c=>c.entry.run.uid===uid)
              pages.map.focus(c.x,c.z,260)}""", car['run']['uid'])
            tap_map()
            assert state('t.form.spot?.car?.entry.run.uid') == car['run']['uid']
            assert page.locator('.trip-go button').count() == 1
            shot('tram-'+key)
            go(page, 'ride', touch=touch)
            ready()
            assert state('g.ride.run.uid') == car['run']['uid']
            assert state('g.key') == key and state('g.ride.offset') == car['offset']
            assert 0 <= state('g.clock')-before < 5
            shot('riding-'+key)
        page.evaluate("ratikka.open('trip')")
        # Nobody can stand in the water, so Walk goes away.
        page.evaluate("ratikka.pages.map.focus(480,-864,95)")
        tap_map()
        page.wait_for_function('ratikka.pages.trip.form.spot?.ground===null')
        assert 'No safe place' in page.inner_text('#page header') and not page.locator('[data-mode=walk]').count()
        shot('water')
        page.keyboard.press('Escape')
        find('Kageludden')
        assert 'Keilaniemi' in page.inner_text('#heading')
        page.keyboard.press('Escape')
        find('H0303')
        assert page.inner_text('#heading') == 'Kaisaniemenkatu'
        shot('stop')
        before = state('g.clock')
        go(page, 'walk', touch=touch)
        ready()
        assert state('g.walking && !g.ground.surface(g.pose.x,g.pose.z).blocked')
        assert 0 <= state('g.clock')-before < 5
        start = state('({x:g.pose.x,z:g.pose.z})')
        # A spot on the street keeps the trip's clock, and the way back is one row.
        page.evaluate("ratikka.open('trip')")
        page.evaluate("ratikka.pages.map.focus(190,-190,95)")
        tap_map()
        page.wait_for_function('ratikka.pages.trip.form.spot?.ground')
        shot('spot')
        go(page, 'walk', touch=touch)
        ready()
        assert state('g.walking && !g.ground.surface(g.pose.x,g.pose.z).blocked')
        assert state('Math.hypot(g.pose.x-190,g.pose.z+190)<45')
        page.evaluate("ratikka.open('trip')")
        click('[data-do=previous]')
        go(page, 'walk', touch=touch)
        ready()
        assert page.evaluate("p=>ratikka.game.walking&&Math.hypot(ratikka.game.pose.x-p.x,ratikka.game.pose.z-p.z)<25", start)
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
