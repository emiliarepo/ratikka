"""Run with the project's Playwright environment. Optional --webkit for WebKit."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import ROOT, chromium, serve, hardware


def check(browser, url, key, webkit=False):
    page = browser.new_page(viewport={"width": 1280, "height": 800}, has_touch=not webkit)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url + '/?qa')
    print(hardware(page), key, flush=True)
    ev, wait = page.evaluate, page.wait_for_function
    mouse, kb = page.mouse, page.keyboard
    wait('window.ratikka && window.__ratikkaSmoke')
    ev("""async key=>{
      window.a=ratikka;window.g=a.game;window.i=a.input
      await a.start({mode:'walk',key,index:3,time:56880})
    }""", key)
    page.wait_for_selector('#load', state='hidden')
    wait('a.playing && g.walking')
    out = ROOT / '.local' / 'stride'
    out.mkdir(parents=True, exist_ok=True)
    def shot(name):
        page.screenshot(path=out / (browser.browser_type.name + key + name + '.png'))
    def drag():
        start = ev('g.walker.bearing')
        mouse.move(590, 350)
        mouse.down()
        mouse.move(685, 385, steps=3)
        mouse.up()
        assert ev('!document.pointerLockElement && g.walker.bearing') > start
    def lock():
        mouse.click(630, 400)
        wait('i.mouse.locked && i.mouse.active', timeout=4000)
    def released():
        wait('!document.pointerLockElement && !i.mouse.active && !i.keys.KeyW && !g.pace')
        if webkit:
            return
        kb.down('w')  # repeat from a physically held key after state was cleared
        assert ev('!i.keys.KeyW')
        kb.up('w')
    if key == '12-1' and not webkit:
        ev('''()=>{
          const frame=a.frame.bind(a)
          a.frame=t=>{if(t-a.last<1000/15)requestAnimationFrame(n=>a.frame(n));else frame(t)}
        }''')
    shot('start')
    drag()
    if webkit:
        print('WebKit lock API', ev('i.mouse.supported'), flush=True)
        if ev('i.mouse.supported'):
            mouse.click(630, 400)
            wait('i.mouse.active || i.mouse.denied', timeout=5000)
            print('WebKit lock granted', ev('!!i.mouse.active'), flush=True)
            if ev('i.mouse.active'):
                kb.press('Escape')
                released()
                wait("a.pages.type==='pause'")
                kb.press('p')
    else:
        lock()
        wait("document.getElementById('tip').textContent.includes('release')")
        shot('locked')
        before = ev('g.walker.bearing')
        mouse.move(720, 410)
        print('mouse delta', ev('g.walker.bearing') - before, flush=True)
        assert abs(ev('g.walker.bearing') - before - .216) < .001
        pitch = ev('g.walker.pitch')
        ev('a.settings.invert=true;a.settings.sensitivity=.5')
        mouse.move(720, 440)
        assert abs(ev('g.walker.pitch') - pitch - .036) < .001
        ev('a.settings.invert=false;a.settings.sensitivity=1')
        kb.down('w')
        wait('g.pace>0')
        kb.press('Escape')
        released()
        wait("a.pages.type==='pause' && !a.playing")
        kb.press('p')
        wait('a.playing')
        # Native pointer release can arrive without a JavaScript key event.
        lock()
        ev("document.exitPointerLock()")
        wait("a.pages.type==='pause' && !a.playing")
        kb.press('p')
        wait('a.playing')
        for action in ['c', 'm', 'p', 'blur']:
            lock()
            kb.down('w')
            wait('g.pace>0')
            if action == 'blur':
                ev("window.dispatchEvent(new Event('blur'))")
            else:
                kb.press(action)
            released()
            if action in ['p', 'm']:
                assert ev('!a.playing')
                kb.press('Escape')
            assert ev("a.playing && g.view==='follow'")
        shot('follow')
        ev("a.setting('touch',true);a.hud.refresh()")
        cdp = page.context.new_cdp_session(page)
        def finger(kind, points):
            cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))
        b = page.locator('#joystick').bounding_box()
        pad = dict(x=b['x']+b['width']/2, y=b['y']+10, id=1)
        old = ev('g.walker.bearing')
        finger('Start', [pad])
        wait('g.pace>0')
        finger('Start', [pad, dict(x=630, y=400, id=2)])
        finger('Move', [pad, dict(x=720, y=400, id=2)])
        finger('End', [])
        wait('!i.holds.size && !i.my && !i.mouse.locked')
        assert ev('g.walker.bearing') > old
    ev("()=>{i.mouse.denied=false;document.exitPointerLock??=()=>{};i.canvas.requestPointerLock=()=>Promise.reject(new Error('blocked'))}")
    mouse.click(620, 370)
    wait('i.mouse.denied')
    drag()
    ev("i.canvas.requestPointerLock=undefined")
    mouse.click(620, 370)
    drag()
    ev("async key=>{await a.start({mode:'drive',key,index:3,time:56880})}", key)
    page.wait_for_selector('#load', state='hidden')
    ev("()=>{delete i.canvas.requestPointerLock}")
    mouse.click(620, 370)
    assert ev("g.view==='cab' && !i.mouse.pending && !i.mouse.locked")
    assert not errors, errors
    assert ev('a.stage.gl.getError()===0')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, default=ROOT / 'web')
    parser.add_argument('--webkit', action='store_true')
    args = parser.parse_args()
    with serve(args.root) as url:
        if args.webkit:
            with sync_playwright() as pw:
                browser = pw.webkit.launch()
                check(browser, url, '12-1', True)
                browser.close()
        else:
            with chromium() as browser:
                for key in ['12-0', '12-1']:
                    check(browser, url, key)
