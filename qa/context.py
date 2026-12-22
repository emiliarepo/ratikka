"""Take the graphics card away on a real title, passenger ride and paused game.

It does not come back, so the game has to stop, keep the journey and offer a reload
that works. Without arguments it asks both WebGPU and the WebGL 2 fallback.
"""
import sys

from browser import ROOT, OUT, serve, chromium
from graphics import install

# Three and the browser report the loss that this check causes.
EXPECTED = ('Device Lost', 'context lost', 'Context Lost', 'CONTEXT_LOST')


def check(page, url, profile, query):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(word in m.text for word in EXPECTED) else None)
    install(page)
    page.goto(url+'/?qa'+query, wait_until='domcontentloaded')
    for step in ('title', 'moving', 'paused'):
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        if step != 'title':
            page.evaluate("ratikka.start({mode:'ride',key:'13-0',time:63115,index:3})")
            page.wait_for_function('ratikka.playing&&ratikka.game.train.s>1068')
        if step == 'paused':
            page.evaluate("ratikka.open('pause')")
        page.wait_for_selector('#load', state='hidden')
        api = page.evaluate('()=>{graphics.lose(ratikka.stage.display);return ratikka.stage.display.api}')
        page.wait_for_selector('#recovery', state='visible')
        page.wait_for_selector('#retry', state='visible')
        assert page.evaluate('ratikka.interrupted&&ratikka.stage.gl.isContextLost()')
        page.wait_for_timeout(120)
        clock = page.evaluate('ratikka.game.clock')
        page.wait_for_timeout(350)
        assert page.evaluate('ratikka.game.clock') == clock
        path = OUT/'context'/f'{profile}-{step}{query.replace("&", "-")}.jpg'
        page.screenshot(path=path, scale='css', quality=90)
        page.evaluate('window.__ratikkaSmoke=undefined')
        page.click('#retry')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
        assert page.is_hidden('#recovery')
        assert page.evaluate('ratikka.stage.gl.getError()') == 0
        if step != 'title':
            saved = page.evaluate('({mode:ratikka.saved?.mode,time:ratikka.saved?.time})')
            assert saved['mode'] == 'ride' and abs(saved['time']-clock) < 1, (saved, clock)
        print(profile, api, step, clock, errors[:2], flush=True)
        assert not errors


if __name__ == '__main__':
    with serve(ROOT/'web') as url, chromium() as browser:
        for query in sys.argv[1:] or ('', '&webgl'):
            for profile, width, height, touch in [('touch', 440, 956, True), ('desktop', 1440, 900, False)]:
                p = browser.new_page(viewport=dict(width=width, height=height), has_touch=touch, is_mobile=touch)
                check(p, url, profile, query)
                p.close()
