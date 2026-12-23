"""Black-box journeys and optional performance samples on the production web UI."""
import argparse
import json
from datetime import datetime, timezone
from time import perf_counter
from browser import ROOT, OUT, chromium, serve, hardware, meter, measure
from trip import choose, go, press, set_time


def exercise(browser, url, profile, seconds=0):
    width, height, touch = {
        'desktop': (1440, 900, False),
        'portrait': (390, 844, True),
        'landscape': (844, 390, True)
    }[profile]
    out = OUT / 'play' / profile
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': width, 'height': height},
                            has_touch=touch, is_mobile=touch,
                            timezone_id="America/Los_Angeles")
    # Monday 17:32 in Helsinki, regardless of the browser’s local zone.
    page.clock.set_fixed_time(datetime(2026, 12, 14, 15, 32, tzinfo=timezone.utc))
    page.set_default_timeout(22000)
    report = {'hardware': hardware(page), 'shots': {}, 'errors': []}
    meter(page)
    page.on('pageerror', lambda e: report['errors'].append(str(e)))
    page.on('console', lambda m: report['errors'].append(m.text[:900]) if m.type == 'error' else None)

    def state(expr):
        return page.evaluate('() => {const a=ratikka,s=a.stage,g=a.game;return ' + expr + '}')

    def check(expr):
        assert state(expr), expr

    def shot(name):
        page.wait_for_timeout(290)
        stats = state('''({mode:g.mode,key:g.key,view:g.view,seconds:g.clock,
          calls:s.display.info.render.drawCalls,triangles:s.display.info.render.triangles,
          position:g.pose,seat:g.seat,tiles:s.city.active.size,failed:s.city.failed.size,
          gl:s.gl.getError(),fonts:document.fonts.check('16px Manrope')&&document.fonts.check('16px Finlandica')})''')
        page.screenshot(path=out / (name+'.png'))
        report['shots'][name] = stats
        print(name, stats['mode'], stats['view'], stats['calls'], flush=True)
        assert not stats['gl'] and not stats['failed'] and stats['fonts'], stats
        assert not report['errors'], report['errors']

    def ready():
        page.wait_for_selector('#load', state='hidden')
        check("!a.loading")
        check("new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size===document.querySelectorAll('[id]').length")

    def act(action):
        # With a keyboard the play screen shows only Pause and one prompt.
        keys = {'camera': 'c', 'trip': 'm', 'doors': 'Space'}
        if not touch and action in keys:
            page.keyboard.press(keys[action])
            page.wait_for_timeout(125)
            return
        control = page.locator('[data-do="'+action+'"]:visible').first
        if touch:
            control.tap()
        else:
            control.click()

    def key(key):
        page.keyboard.press(key)
        page.wait_for_timeout(125)

    def settled():
        page.wait_for_function('ratikka.game.train.doors>.8')

    def home():
        act('pause')
        act('home')
        ready()

    try:
        start = perf_counter()
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        ready()
        report['readyMs'] = round((perf_counter()-start)*1000)
        shot('title')
        act('about')
        project=page.locator('#page a[href="https://github.com/emiliarepo/ratikka"]')
        assert project.is_visible() and project.get_attribute('target')=='_blank'
        assert 'noopener' in project.get_attribute('rel').split()
        shot('credits')
        act('back')
        act('settings')
        page.click('[data-tab="display"]')
        shot('graphics')
        act('back')
        act('trip')
        shot('plan')
        assert page.inner_text('[data-sub=when] b').startswith('Mon 17:32')
        choose(page, '12-1', touch=touch)
        choose(page, '12-0', 0, touch=touch)
        go(page, 'drive', touch=touch)
        ready()
        check("g.mode==='drive' && g.key==='12-0' && g.stop===0")
        shot('cab')
        assert not page.locator('#gauge').is_visible()
        act('doors')
        settled()
        act('transfer')
        check("g.walking")
        shot('platform')
        act('camera')
        check("g.view==='follow'")
        shot('player')
        act("transfer")
        check("g.mode==='drive'")
        act('doors')
        page.wait_for_function('!ratikka.game.train.doors && !ratikka.game.train.interlock')
        if touch:
            # Exercise an actual touch stream through the pedal's pointer capture.
            client = page.context.new_cdp_session(page)
            box = page.locator('[data-hold="power"]').bounding_box()
            point = {'x': box['x']+box['width']/2, 'y': box['y']+box['height']/2}
            client.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[point]})
        else:
            page.keyboard.down('w')
        if seconds:
            report['drive'] = measure(page, seconds)
        else:
            page.wait_for_timeout(2100)
        if touch:
            client.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
        else:
            page.keyboard.up('w')
        check('g.train.speed>1')
        shot('in-motion')
        act('trip')
        shot('map')
        act('back')
        if not touch:
            key('F2')
            page.wait_for_selector('#inspection')
            check('!!s.lens.free')
            page.check('[data-layer="collision"]')
            page.check('[data-layer="clearance"]')
            page.uncheck('[data-layer="trees"]')
            check('!s.layers.trees.visible')
            page.click('#keep')
            page.fill('#survey-x', '25499104')
            page.fill('#survey-z', '6673771')
            page.fill('#survey-y', '23')
            page.click('#inspection form button')
            check('s.lens.free.x===2104&&s.lens.free.z===-771')
            page.wait_for_timeout(620)
            shot('survey')
            page.select_option('#bookmarks','0')
            key('F2')
            check('!s.lens.free&&s.layers.trees.visible')
        home()
        shot('continue')
        page.reload()
        ready()
        act('continue')
        ready()
        check("g.mode==='drive'&&g.train.s>g.route.first")
        home()
        act('trip')
        choose(page, '12-0', 6, touch=touch)
        set_time(page, '21:00', touch=touch)
        check('a.pages.form.time===75600')
        shot('ride-plan')
        go(page, 'ride', touch=touch)
        ready()
        check("g.mode==='ride' && g.stop===6")
        shot('passenger')
        key('k')
        assert page.locator('[data-seat]').count() == 68
        shot('seats')
        rear = page.locator('[data-seat]:enabled').last
        index = rear.get_attribute('data-seat')
        rear.click()
        check(f"g.seat==={index}&&g.view==='saloon'")
        shot('rear')
        key('q')
        check("g.mode==='drive'")
        shot('takeover')
        home()
        act('trip')
        choose(page, '12-0', 1, touch=touch)
        press(page, '[data-sub=when]', touch)
        press(page, '[data-do=season][data-value=winter]', touch)
        press(page, '[data-do=weather][data-value=snow]', touch)
        press(page, '[data-do=back]', touch)
        go(page, 'walk', touch=touch)
        ready()
        check("g.walking && s.ctx.season==='winter' && s.ctx.weather==='snow'")
        shot('snow')
        if state('!g.boardable()'):
            act('wait')
        page.wait_for_function('!!ratikka.game.boardable()')
        shot('waiting')
        act("transfer")
        check("g.mode==='ride'")
        shot('onboard')
        if not touch:
            key('H')
            assert not page.locator('#hud').is_visible()
            key('H')
        assert not report['errors'], report['errors']
    except Exception:
        page.screenshot(path=out/'failure.png')
        print(page.locator('body').inner_text()[:1000],report['errors'])
        raise
    finally:
        (out/'run.json').write_text(json.dumps(report,indent=2))
        page.close()
    print(profile,report['readyMs'], report.get('drive',{}))


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--profile', choices=('desktop','portrait','landscape','all'), default='desktop')
    args.add_argument('--measure', type=int, default=0, help='Seconds driving at full power from Rautatientori')
    opts = args.parse_args()
    with serve(ROOT/'web') as base, chromium() as browser:
        for mode in (('desktop','portrait','landscape') if opts.profile=='all' else [opts.profile]):
            exercise(browser,base,mode,opts.measure)
