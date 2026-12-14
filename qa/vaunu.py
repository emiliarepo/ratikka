"""Start real journeys on the compiled network, then inspect WebGL and controls."""
from browser import ROOT, OUT, chromium, serve, hardware


def exercise(browser, url):
    out = OUT / 'vaunu'
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 1200, 'height': 750})
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.add_init_script("""localStorage.setItem('ratikka.v1.preferences',
      JSON.stringify({muted:true,quality:1,weather:'clouds',season:'summer',fov:66}))""")
    page.goto(url + '/?qa')
    page.wait_for_function('window.__ratikkaSmoke')
    print(hardware(page), page.evaluate('window.__ratikkaSmoke'), flush=True)
    assert page.evaluate('window.__ratikkaSmoke.startsWith("PASS")'), errors
    page.evaluate("""()=>{
      window.a=ratikka; window.s=a.stage; window.g=a.game
      window.car=()=>s.fleet.player
      const update=s.sound.update.bind(s.sound)
      s.sound.update=frame=>{window.voice=frame.stock??'x54';update(frame)}
      window.deskPoint=id=>{
        const mesh=car().desk.parts.find(p=>p.action===id).mesh
        const local=mesh.position.clone().set(0,id==='lever'?.168:0,0)
        const v=mesh.localToWorld(local).project(s.camera)
        return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
      }
    }""")

    def start(opts):
        page.evaluate('async opts=>{await a.start(opts)}', opts)
        assert page.evaluate('a.playing && !a.loading'), [page.evaluate('window.__ratikkaSmoke'), errors]
        page.wait_for_selector('#load', state='hidden')
        page.wait_for_timeout(410)

    def shot(name):
        page.wait_for_timeout(150)
        page.screenshot(path=out / (name + '.png'))
        assert page.evaluate('!s.gl.isContextLost()&&!s.gl.getError()&&!s.city.failed.size')
        assert not errors, errors
        print(name, page.evaluate('[g.mode,g.key,g.stock,g.number,g.train.s,car().seats.length]'), flush=True)

    def button(name):
        page.mouse.click(*page.evaluate('id=>deskPoint(id)', name))

    keys = page.evaluate("Object.keys(s.routes).filter(k=>['13','11'].includes(s.routes[k].line))")
    assert len(keys) >= 2
    for key in keys:
        opts = dict(key=key, mode='drive', index=1, time=51420, stock='valmet', number=109)
        start(opts)
        assert page.evaluate("""g.stock==='valmet'&&car().fleetNumber===109&&car().seats.length===49&&
          car().sections.length===3&&car().desk.parts.length===6&&a.saved.stock==='valmet'&&voice==='valmet'""")
        shot(key+'-cab')
        p = page.evaluate('s.camera.position.toArray()')
        button('reverse')
        page.wait_for_function("g.train.direction===-1")
        assert p == page.evaluate('s.camera.position.toArray()')
        button('reverse')
        button('doors')
        page.wait_for_function("g.train.doors===1")
        page.keyboard.press('5')
        page.evaluate('s.lens.wheel=-1;s.lens.yaw=.35;s.lens.cut=true')
        shot(key+'-open')
        page.evaluate('()=>{window.assigned=car()}')
        page.keyboard.press('e')
        page.wait_for_function('g.walking')
        assert page.evaluate("g.boardable()?.stock==='valmet'&&g.boardable().parked")
        page.evaluate("g.walker.bearing+=Math.PI")
        shot(key+'-parked')
        assert page.evaluate("car()===assigned&&s.fleet.visible.some(v=>v.train===assigned)&&voice==='valmet'")
        page.keyboard.press('e')
        page.wait_for_function("g.mode==='drive'&&g.view==='cab'")
        page.wait_for_function('p=>s.camera.position.toArray().every((x,i)=>Math.abs(x-p[i])<1e-5)',arg=p)
        button('doors')
        page.wait_for_function('!g.train.open&&!g.train.doors&&!g.train.interlock')
        x, y = page.evaluate("deskPoint('lever')")
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y-105)
        page.wait_for_function('g.train.speed>.7 && g.train.traction>.95')
        page.mouse.up()
        shot(key+'-power')
        page.mouse.move(*page.evaluate("deskPoint('emergency')"))
        page.mouse.down()
        page.wait_for_function('g.train.emergency&&g.train.brake===1')
        page.mouse.up()
        page.wait_for_function('!g.train.emergency')
        button('bell')
        assert page.evaluate('g.lastBellTime>0')
        button('wiper')
        button('wiper')
        page.wait_for_function("car().group.getObjectByName('Valmet wiper arm').rotation.z>-.7")
        for hz in (15, 60):
            start(opts)
            state = page.evaluate("""hz=>{
              for(let i=0;i<2*hz;i++)s.frame(1/hz,{power:.92})
              g.paused=true
              return [g.train.s,g.train.speed,car().group.getObjectByName('Valmet lever').rotation.x]
            }""", hz)
            if hz == 15:
                ref = state
            else:
                assert all(abs(x-y)<1e-8 for x,y in zip(ref,state)), [ref,state]
            shot(key+'-'+str(hz))
        start({**opts, 'mode': 'ride', 'view': 'saloon', 'seat': 2})
        assert page.evaluate('g.seated&&s.fleet.passengers.length>0&&g.train.doors>.78')
        shot(key+'-seat')
        page.keyboard.press('k')
        assert page.locator('[data-seat]').count() == 49
        assert 'Valmet MLNRV II' in page.locator('#screen').text_content()
        page.locator('[data-do=stand]').click()
        page.evaluate("""()=>{Object.assign(g.rider,g.interior.aisle(0,0,-.25))}""")
        shot(key+'-saloon')
        page.keyboard.press('e')
        page.wait_for_function('g.walking')
        assert page.evaluate("g.boardable()?.stock==='valmet'&&!g.boardable().parked")
        saved = page.evaluate("JSON.parse(localStorage.getItem('ratikka.v1.session'))")
        assert saved['mode'] == 'walk' and saved['assignment']['uid']
        start(saved)
        page.evaluate("g.walker.bearing+=Math.PI")
        shot(key+'-platform')
        page.keyboard.down('w')
        page.wait_for_function("g.standing")
        page.keyboard.up('w')
        assert page.evaluate("g.stock==='valmet'&&g.number===109")
        shot(key+'-threshold')
        page.keyboard.press('q')
        page.wait_for_function("g.mode==='drive'&&g.stock==='valmet'")
        start({**opts, 'key': '12-'+key[-1]})
        assert page.evaluate("g.stock==='x54'&&g.number===638&&car().seats.length===68&&!a.saved.stock&&voice==='x54'")
        page.evaluate("a.settings.weather='rain'")
        start({**opts, 'index': 3, 'time': 84240})
        shot(key+'-night')
        page.evaluate("a.settings.weather='clouds'")
    start(dict(mode='ride', key='13-0', time=51420))
    assert page.evaluate("g.stock==='x54'&&car().seats.length===68")
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with serve(ROOT / 'web') as url, chromium() as browser:
        exercise(browser, url)
