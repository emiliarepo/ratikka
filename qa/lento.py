"""Short Metal capture and interaction check for Bird mode, using the local city."""
from browser import ROOT, OUT, chromium, serve, hardware


def check(browser, url):
    out = OUT / 'lento'
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 1056, 'height': 660}, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    print(hardware(page), flush=True)
    page.goto(url + '/?qa')
    page.wait_for_function('window.ratikka && document.querySelector("#load").hidden')

    def js(code):
        return page.evaluate('async () => {const a=ratikka,s=a.stage,g=a.game,b=s.lens.bird;' + code + '}')

    def shot(name):
        page.wait_for_selector('#load', state='hidden')
        page.wait_for_timeout(240)
        print(name, js('return [s.camera.position,s.camera.fov,s.city.active.size,g.train.speed]'), flush=True)
        page.screenshot(path=out / (name + '.png'))
        assert not errors, errors

    # Integrate the same inputs over real route tangents at two presentation rates.
    assert js("""const {Flight}=await import('./ui/photo/flight.js')
      return ['12-0','12-1'].every(key=>{
        const run=hz=>{
          const f=new Flight(s.routes[key].pose(4306),s.city.ground,60)
          for(let i=0;i<2*hz;i++)f.step(1/hz,{forward:1,turn:.24,lift:.25})
          return [f.x,f.y,f.z,f.yaw]
        }
        const high=run(60);return run(15).every((v,i)=>Math.abs(v-high[i])<1e-8)
      })""")
    key = page.keyboard.press
    js("a.setting('touch',false);await a.start({mode:'drive',key:'12-0',time:43200,s:4306,manual:{speed:9,holding:false}})")
    key('Escape')
    page.click('[data-do="bird"]')
    js("window.startSave=JSON.stringify(g.save());window.car=g.train")
    shot('controls')
    page.click('[data-do="sunset"]')
    key('h')
    assert js("return a.hidden&&g.paused&&b.sunset&&!s.lens.free")
    key('Space')
    page.wait_for_timeout(450)
    assert js('return b.cruise&&Math.hypot(b.vx,b.vz)>5')
    key('Space')
    key('o')
    shot('bridge')
    assert js('return !!b.orbit&&JSON.stringify(g.save())===startSave&&g.train===car')
    key('o')
    page.mouse.move(1030, 350)
    page.mouse.down()
    page.mouse.move(18, 182, steps=4)
    page.mouse.up()
    page.mouse.wheel(0, -350)
    key('Space')
    shot('sunset')
    key('Space')
    assert js('return b.fov<65')
    # Force eviction across a real streaming boundary without a long GPU run.
    js("""const p=s.routes['12-0'].pose(115)
      a.loading=true;await s.city.prepare(p);a.loading=false; b.place(p.x,p.z,p.y+68); b.pitch=b.tilt=-1.52""")
    shot('above')
    assert js('return Math.hypot(b.x-b.home.x,b.z-b.home.z)>2000')
    key('m')
    page.wait_for_function("ratikka.pages.type==='trip'")
    assert js("""return g.paused&&!s.lens.bird&&g.train===car&&JSON.stringify(g.save())===startSave&&
      JSON.stringify(JSON.parse(localStorage['ratikka.v1.session-'+(a.metroFailed?'rail-unavailable-tram':'east-both')]))===startSave&&
      !s.city.ground.surface(g.pose.x,g.pose.z).missing""")
    key('Escape')
    assert js('return !g.paused&&g.train===car&&g.train.speed>0')
    js("""a.setting('touch',true);await a.start({mode:'drive',key:'12-1',time:43200,
      s:s.routes['12-1'].last-120,manual:{speed:7,holding:false}})""")
    key('g')
    page.set_viewport_size({'width': 390, 'height': 844})
    shot('touch')
    heading = js('return b.heading')
    session = page.context.new_cdp_session(page)
    pad = page.locator('#joystick').bounding_box()
    up = page.locator('[data-hold="up"]').bounding_box()
    points = [{'x': pad['x']+pad['width']/2, 'y': pad['y']+12},
              {'x': up['x']+20, 'y': up['y']+20}, {'x': 200, 'y': 360}]
    y = js('return b.y')
    for event in ('touchStart', 'touchMove', 'touchEnd'):
        if event == 'touchMove':
            points[2]['x'] += 65
        session.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': [] if event == 'touchEnd' else points})
        page.wait_for_timeout(180)
    assert js('return b.y') > y and js('return Math.hypot(b.x-b.home.x,b.z-b.home.z)<35')
    assert abs(js('return b.heading') - heading) > .1
    page.set_viewport_size({'width': 1056, 'height': 660})
    key('h')
    shot('city')
    key('h')
    page.tap('#bird [data-do="bird"]')
    assert js("return !s.lens.bird&&!g.paused&&g.key==='12-1'&&g.train.speed>0")
    key('g')
    key('p')
    assert js("return a.pages.type==='pause'&&!s.lens.bird")
    key('g')
    key('Escape')
    assert js('return a.playing&&!g.paused&&!s.lens.bird')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with serve(ROOT/'web') as base, chromium() as browser:
        check(browser, base)
