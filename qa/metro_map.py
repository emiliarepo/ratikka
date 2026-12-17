"""Surface-map checks against a city with the optional metro installed."""
import argparse
from browser import ROOT, OUT, chromium, serve


def run(browser, url, width, height, touch, standalone):
    out = OUT / 'metro-map'
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=width, height=height), is_mobile=touch, has_touch=touch)
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    def shot(name):
        page.wait_for_timeout(400)
        page.screenshot(path=out / f'{width}-{name}.png')
        print(width, name, flush=True)
        assert not errors, errors

    def ready():
        page.wait_for_selector('#load', state='hidden')

    def tap_kamppi():
        page.evaluate('p=>ratikka.pages.map.focus(p.x,p.z,360)', kamppi)
        page.wait_for_timeout(350)
        box = page.locator('#atlas canvas').last.bounding_box()
        x,y = box['x']+box['width']/2,box['y']+box['height']/2
        (page.touchscreen.tap if touch else page.mouse.click)(x,y-24)

    try:
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        ready()
        points = page.evaluate("""async standalone=>{
          const map=ratikka.pages.map
          if(standalone){
            const {file}=await import('/core/files.js'),{readMetro}=await import('/metro/data.js')
            const {accessPoints}=await import('/metro/entrances/index.js')
            const data=readMetro(await file('metro.rc'))
            map.setMetro(data,accessPoints(data.stations))
          }
          return map.entrances()
        }""", standalone)
        assert len(points) >= 6
        kamppi = next(p for p in points if p['entrance']=='n14258325022')
        kaivopiha = next(p for p in points if p['entrance']=='n1369465775')
        assert kaivopiha['label']=='B' and kaivopiha['towards'] and '↑ B' in kaivopiha['name']
        click('[data-do=walk]:visible')
        for key in ['12-0','12-1','15-0','15-1']:
            if key.endswith('-1'):
                click('.line-swap')
            else:
                click('#route-dir')
                click(f'.line-list [data-line="{key.split("-")[0]}"]')
                if page.evaluate('ratikka.pages.form.key') != key:
                    click('.line-swap')
            assert page.evaluate('ratikka.pages.form.key') == key
            shot(key)
        page.evaluate('ratikka.pages.map.focus(-395,-60,1400)')
        shot('central')
        tap_kamppi()
        assert page.evaluate('ratikka.pages.form.point.x') == kamppi['x']
        shot('walk-tap')
        for theme in ['dark','light']:
            page.emulate_media(color_scheme=theme)
            page.wait_for_function('t=>document.documentElement.dataset.theme===t', arg=theme)
            for i, point in enumerate(points):
                page.select_option('#station', label=point['name'])
                assert page.evaluate('ratikka.pages.form.point.x') == point['x']
                shot(f'{theme}-{i}')
        click('[data-do=launch]:visible')
        ready()
        assert page.evaluate('ratikka.game.walking')
        assert page.evaluate('ratikka.game.pose.x') == points[-1]['x']
        assert page.evaluate('Array.from(document.querySelectorAll("#atlas canvas")).every(c=>!c.width)')
        click('[data-do=map]:visible')
        shot('live')
        page.select_option('#find-kind','metro')
        assert page.locator('.find-row').count() == len(points)
        for i, point in enumerate(points):
            page.select_option('#find-kind','metro')
            page.fill('#find-place', point['sv']+' '+point['label'])
            # Both street doors at Kalasatama are labelled A. Identify the
            # correct row by the street caption a walker would see.
            matches = [p for p in points if (p['sv'],p['label'])==(point['sv'],point['label'])]
            assert page.locator('.find-row').count()==len(matches), (point,page.locator('.find-row').all_inner_texts())
            row = page.locator('.find-row').filter(has_text=point['street'])
            assert point['street'] and row.count()==1, (point, page.locator('.find-row').all_inner_texts())
            assert row.get_attribute('data-id')==point['entrance']
            if point==kaivopiha:
                assert '↑ B' in row.locator('strong').inner_text()
            (row.tap if touch else row.click)()
            page.wait_for_selector('#find-detail button:enabled')
            assert page.evaluate('ratikka.pages.finder.selected.entrance') == point['entrance']
            shot(f'finder-{i}')
            click('#find-detail button:enabled')
            ready()
            pose = page.evaluate('ratikka.game.walker')
            for field in ('x','z','bearing'):
                assert abs(pose[field]-point[field]) < .001, (pose,point)
            click('[data-do=map]:visible')
        tap_kamppi()
        assert page.evaluate('ratikka.pages.finder.selected.entrance') == kamppi['entrance']
        shot('tap')
    finally:
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--standalone', action='store_true', help='Register the map layer before MetroClient integration')
    args = parser.parse_args()
    with serve(ROOT/'web') as url, chromium() as browser:
        for profile in [(1440,900,False),(390,844,True)]:
            run(browser,url,*profile,args.standalone)
