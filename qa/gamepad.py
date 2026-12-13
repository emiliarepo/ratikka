"""Inject standard-layout snapshots into the production Chromium client."""
from browser import ROOT, chromium, serve, hardware


def exercise(browser, url):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, has_touch=True)
    page.set_default_timeout(30000)
    print(hardware(page)['renderer'], flush=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.add_init_script("""
        window.pad={id:'QA',index:1,connected:true,mapping:'standard',axes:[0,0,0,0],
          buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
        window.setButton=(i,v)=>Object.assign(pad.buttons[i],{value:v,pressed:v>.5})
        Object.defineProperty(navigator,'getGamepads',{value:()=>[null,pad.connected?pad:null]})
    """)
    page.goto(url+'/?qa')

    def wait(expr):
        page.wait_for_function('window.ratikka && (' + expr + ')')

    def ready(mode):
        wait(f"document.querySelector('#load').hidden && ratikka.input.pad.context==='{mode}'")

    def step(code=''):
        page.evaluate('()=>{const a=ratikka,g=a.game,s=a.stage;window.mark=a.last;' + code + '}')
        wait("ratikka.last>mark")
        page.evaluate("window.mark=ratikka.last")
        wait("ratikka.last>mark")

    def tap(i):
        step(f'setButton({i},1)')
        step(f'setButton({i},0)')

    def check(expr):
        assert page.evaluate('()=>{const a=ratikka,g=a.game,s=a.stage;return '+expr+'}'), (expr, errors)

    try:
        ready('ui')
        step("document.querySelector('#foot [data-do=settings]').focus()")
        tap(0)
        step("document.querySelector('[data-tab=control]').focus()")
        tap(0)
        step("document.querySelector('[data-setting=padSpeed]').focus()")
        tap(15)
        check("a.settings.padSpeed===1.05")
        tap(14)
        check("a.settings.padSpeed===1")
        tap(13)
        check("document.activeElement.dataset.setting==='padInvert'")
        tap(0)
        check("a.settings.padInvert")
        out = ROOT/'.local'/'captures'/'gamepad'
        out.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=out/'controls.png')
        tap(0)
        check("!a.settings.padInvert")
        tap(1)
        tap(13)
        check("document.activeElement.dataset.do==='ride'")
        tap(12)
        tap(0)
        check("a.pages.type==='drive' && g.mode==='menu'")
        step("document.getElementById('station').focus()")
        tap(15)
        check("a.pages.form.index===1")
        tap(14)
        check("a.pages.form.index===0")
        step("document.querySelector('[data-do=launch]').focus();setButton(0,1);setButton(7,.85)")
        ready('drive')
        check("!g.train.open && g.train.speed===0 && a.input.axes.power===0")
        step('setButton(0,0);setButton(7,0);a.setting("weather","rain")')
        step("window.wiper=s.fleet.player.group.getObjectByName('Wipers').geometry.attributes.position;window.version=wiper.version")
        wait("wiper.version>version")
        tap(2)
        check('g.train.open')
        tap(2)
        wait('!ratikka.game.train.doors && !ratikka.game.train.interlock')
        step('setButton(7,.525)')
        check('Math.abs(g.train.traction-.5)<1e-6')
        page.keyboard.down('w')
        step()
        check('g.train.traction===1')
        page.keyboard.up('w')
        step('setButton(6,.43)')
        check('Math.abs(g.train.brake-.4)<1e-6 && !g.train.traction')
        step('setButton(6,0)')
        tap(9)
        check("a.pages.type==='pause'")
        tap(1)
        check("a.playing && !a.input.axes.power && !a.input.axes.emergency")
        step('setButton(7,0)')
        step('setButton(7,1)')
        check('a.input.axes.power===1')
        step("window.dispatchEvent(new Event('blur'))")
        check('!a.input.axes.power')
        step('setButton(7,0)')
        step('setButton(7,1)')
        step('pad.connected=false')
        check('!a.input.axes.power')
        step('pad.connected=true')
        check('!a.input.axes.power')
        step('setButton(7,0);a.setting("touch",true);a.input.draw()')
        button = page.locator('[data-hold=brake]')
        rect = button.bounding_box()
        cdp = page.context.new_cdp_session(page)
        cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[
            dict(x=rect['x']+rect['width']/2, y=rect['y']+rect['height']/2)]))
        step()
        check('a.input.axes.brake===1')
        cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
        cdp.detach()
        step()
        check('!a.input.axes.brake')
        tap(3)
        check("g.view!=='cab'")
        tap(8)
        check("a.pages.type==='map'")
        tap(1)
        tap(15)
        ready('bird')
        step('setButton(7,.525);pad.axes[1]=-1')
        check('Math.abs(a.input.axes.lift-.5)<1e-6 && a.input.axes.forward===1 && g.paused')
        step('setButton(7,0);pad.axes[1]=0')
        tap(3)
        ready('drive')
        print('Drive, menus, pause, disconnect and flight passed', flush=True)
        # Cap actual simulation/render calls for the return direction and interior.
        step("""const render=a.frame.bind(a)
            a.frame=t=>{if(t-a.last<1000/15)requestAnimationFrame(n=>a.frame(n));else render(t)}""")
        for mode, key in [('drive','12-1'),('ride','12-0'),('walk','12-1')]:
            page.evaluate("opts=>ratikka.start(opts)", dict(mode=mode,key=key,index=0,time=63120))
            ready(mode)
            if mode=='drive':
                step('setButton(7,.62)')
                check("g.key==='12-1' && g.train.traction>.59")
                step('setButton(7,0)')
            if mode=='ride':
                tap(5)
                check('g.rate===2')
                tap(0)
                check('g.standing')
                step('pad.axes[1]=-.8;pad.axes[2]=.6')
                check('g.pace>0 && a.input.axes.turn>0')
                step('pad.axes.fill(0)')
                tap(2)
                check("a.pages.type==='seats'")
                tap(1)
            if mode=='walk':
                page.mouse.click(640,400)
                wait("document.pointerLockElement===document.querySelector('#world')")
                step('window.bearing=g.walker.bearing;window.pitch=g.walker.pitch;pad.axes=[0,-.8,.65,.25]')
                check('g.walker.bearing>bearing && g.walker.pitch<pitch')
                check('g.pace>0 && a.input.axes.turn>0 && a.input.mouse.locked')
                step('pad.axes.fill(0)')
                tap(9)
                wait("!document.pointerLockElement")
                check("a.pages.type==='pause'")
            check('!s.gl.getError() && !s.city.failed.size')
            print(key, mode, 'passed', flush=True)
        assert not errors, errors
    finally:
        if errors:
            print(errors)
        page.close()


if __name__ == '__main__':
    with serve(ROOT/'web') as local, chromium() as client:
        exercise(client, local)
