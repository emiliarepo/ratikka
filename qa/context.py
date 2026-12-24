"""Take the graphics card away on a real title, passenger ride and paused game.

It does not come back, so the page has to start again by itself where it was. A
second loss of WebGPU goes on with WebGL 2. One more within a minute has to stop
the clock and leave the reload to the player. Without arguments this asks both WebGPU and the WebGL 2 fallback.
"""
import sys

from browser import ROOT, OUT, serve, chromium
from graphics import install

# Three and the browser report the loss that this check causes.
EXPECTED = ('Device Lost', 'context lost', 'Context Lost', 'CONTEXT_LOST')


def check(page, url, profile, query):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'vehicle-mark' not in m.location['url'] and not any(word in m.text for word in EXPECTED) else None)
    install(page)
    page.goto(url+'/?qa'+query, wait_until='domcontentloaded')

    def lose():
        """Returns the renderer and the clock at that moment."""
        page.wait_for_selector('#load', state='hidden')
        return page.evaluate("""()=>{
          window.lostHere=true
          const {display}=ratikka.stage,clock=ratikka.game.clock
          graphics.lose(display)
          return [display.api,clock]
        }""")

    def started():
        page.wait_for_function('!window.lostHere&&window.__ratikkaSmoke?.startsWith("PASS")')

    def shot(name):
        page.screenshot(path=OUT/'context'/f'{profile}-{name}{query.replace("&", "-")}.jpg', scale='css', quality=90)

    started()
    for step in ('title', 'moving', 'paused'):
        if step != 'title':
            page.evaluate("ratikka.start({mode:'ride',key:'13-0',time:63115,index:3})")
            page.wait_for_function('ratikka.playing&&ratikka.game.train.s>1068')
        if step == 'paused':
            page.evaluate("ratikka.open('pause')")
        # Each of these is the first loss for a while.
        page.evaluate("sessionStorage.removeItem('ratikka.v1.comeback')")
        api, clock = lose()
        started()
        if step == 'title':
            assert page.evaluate("ratikka.game.mode==='menu'&&!ratikka.playing")
        else:
            page.wait_for_function("ratikka.game.mode==='ride'&&!ratikka.loading&&" +
                                   ('ratikka.playing' if step == 'moving' else "ratikka.pages.type==='pause'"))
            now = page.evaluate('ratikka.game.clock')
            assert -1 < now-clock < 60, (step, clock, now)
        page.wait_for_function("document.getElementById('notice').textContent.startsWith('The graphics stopped, so the game')")
        assert page.evaluate("ratikka.lastSessions.split('\\n')[1]") == 'Ended: lost its graphics'
        assert page.is_hidden('#recovery')
        assert page.evaluate('ratikka.stage.gl.getError()') == 0
        shot(step)
        print(profile, api, step, errors[:2], flush=True)
        assert not errors

    if api == 'WebGPU':
        lose()
        started()
        page.wait_for_function("ratikka.game.mode==='ride'&&!ratikka.loading&&ratikka.pages.type==='pause'")
        api = page.evaluate('ratikka.stage.display.api')
        assert api == 'WebGL 2', api
        assert page.is_hidden('#recovery')
        print(profile, 'WebGPU lost twice, goes on with', api, flush=True)

    # The page must not go in a circle. A slow computer took over a minute since the last loss, so say it was now.
    page.evaluate("sessionStorage.setItem('ratikka.v1.comeback',JSON.stringify({at:Date.now()}))")
    lose()
    page.wait_for_selector('#retry', state='visible')
    assert page.evaluate('ratikka.interrupted&&ratikka.stage.gl.isContextLost()')
    clock = page.evaluate('ratikka.game.clock')
    page.wait_for_timeout(350)
    assert page.evaluate('ratikka.game.clock') == clock
    shot('asked')
    page.click('#retry')
    started()
    assert page.is_hidden('#recovery')
    assert page.evaluate("ratikka.saved?.mode") == 'ride'
    assert not errors, errors[:4]
    print(profile, api, 'asked', flush=True)


if __name__ == '__main__':
    with serve(ROOT/'web') as url, chromium() as browser:
        for query in sys.argv[1:] or ('', '&webgl'):
            for profile, width, height, touch in [('touch', 440, 956, True), ('desktop', 1440, 900, False)]:
                p = browser.new_page(viewport=dict(width=width, height=height), has_touch=touch, is_mobile=touch)
                check(p, url, profile, query)
                p.close()
