"""Repeatable interior views and interactions on the local city build."""
from browser import ROOT, OUT, chromium, serve, hardware


def exercise(browser, url, key, touch):
    out = OUT / 'interior'
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={'width': 844 if touch else 1200, 'height': 390 if touch else 750},
                            is_mobile=touch, has_touch=touch)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url + '/?qa')
    page.wait_for_selector('#load', state='hidden')
    print(hardware(page), flush=True)
    page.evaluate("""async key=>{
      window.a=ratikka;window.g=a.game;window.s=a.stage
      const run=s.table.runs[key][0].find(r=>r.next&&r.start>42000)
      await a.start({key,mode:'ride',time:run.start+12,rideId:run.uid,offset:0,view:'aisle'})
      const {seats,occupied,centres}=await import('./interior/layout.js')
      const rendered=s.fleet.player.seats
      if(rendered.length!==68||seats.some((p,i)=>{
        const q=rendered[i]
        return p.section!==q.section||p.x!==q.x||p.facing!==q.facing||Math.abs(q.z+centres[p.section]-p.z)>1e-6
      }))throw Error('seat anchors differ')
      const ids=s.fleet.passengers.map(p=>p.id-315-g.number*101)
      if(seats.some((_,i)=>ids.includes(i)!==occupied(g.number,i)))throw Error('occupancy differs')
      window.idx=seats.findIndex((p,i)=>p.section===1&&Math.abs(p.x)<.7&&!occupied(g.number,i))
      window.cushion=seats[idx]
      Object.assign(g.rider,{x:0,z:-3.05,bearing:0,pitch:-.12})
    }""", key)

    def shot(name):
        page.wait_for_timeout(240)
        page.screenshot(path=out / f'{key}-{name}.png')
        assert page.evaluate('!s.gl.getError() && !s.city.failed.size')
        assert not errors, errors
        print(key, name, flush=True)

    def interact(text):
        page.wait_for_function('t=>document.querySelector("#label-transfer").textContent.startsWith(t)', arg=text)
        if touch:
            page.locator('#hot-transfer').tap()
        else:
            page.keyboard.press('e')

    page.wait_for_selector('#load', state='hidden')
    shot('joint')
    assert page.evaluate("g.standing && g.train.speed>0")
    if touch:
        pad = page.locator('#joystick').bounding_box()
        client = page.context.new_cdp_session(page)
        point = {'x': pad['x'] + pad['width']/2, 'y': pad['y'] + pad['height']*.2}
        client.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})
        page.wait_for_function('g.rider.z < -3.4')
        client.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        page.mouse.click(600, 375)
        page.wait_for_function('!!document.pointerLockElement')
        page.keyboard.down('w')
        page.wait_for_function('g.rider.z < -3.4')
        page.keyboard.up('w')
        page.mouse.move(640, 380)
        page.wait_for_function('Math.abs(g.rider.bearing)>.01')
    page.evaluate("""()=>{
      g.velocity.x=g.velocity.z=0
      Object.assign(g.rider,{x:0,z:cushion.z,bearing:Math.sign(cushion.x)*Math.PI/2,
        pitch:Math.atan2(-1.05,Math.abs(cushion.x))})
    }""")
    shot('target')
    interact('Sit')
    assert page.evaluate('g.seated && g.seat===idx')
    shot('seated')
    interact('Stand')
    assert page.evaluate('g.standing && Math.abs(g.rider.z-cushion.z)<.001')
    page.evaluate("""()=>Object.assign(g.rider,{z:g.train.flip?14.63:-14.63,
      bearing:g.train.flip?Math.PI:0,pitch:-.12})""")
    shot('desk')
    interact('Drive')
    assert page.evaluate("g.mode==='drive' && g.view==='cab' && g.train.speed>0")
    shot('driving')
    # Approach a real door while a departure is held, then walk back out.
    page.evaluate('''async key=>{
      const run=s.table.runs[key][0].find(r=>r.next&&r.start>42000)
      await a.start({key,mode:'ride',time:run.start-12,rideId:run.uid,offset:0,view:'aisle'})
      if(!g.alight())throw Error('missing platform')
      g.walker.bearing+=Math.PI
      a.transition()
      window.vehicle=run.vehicle
    }''', key)
    page.wait_for_selector('#load', state='hidden')
    shot('platform')
    page.keyboard.down('w')
    page.wait_for_function('g.standing')
    page.keyboard.up('w')
    assert page.evaluate('g.controlled===vehicle')
    shot('threshold')
    page.keyboard.down('s')
    page.wait_for_function('g.walking')
    page.keyboard.up('s')
    assert page.evaluate("g.ground.surface(g.walker.x,g.walker.z).kind==='platform'")
    page.close()


if __name__ == '__main__':
    with serve(ROOT / 'web') as url, chromium() as browser:
        exercise(browser, url, '12-0', False)
        exercise(browser, url, '12-1', True)
