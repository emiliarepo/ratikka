"""Replay Niittykumpu A/C and the closed B approaches on the pinned local western city."""
import argparse
from math import atan2, cos, sin, pi
from pathlib import Path

from qa.browser import chromium, hardware
from qa.metro_matinkyla import western_city
from qa.metro_planner import launch_metro, select_metro


def check_access(page, url, output, hz):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(120_000)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.__ratikkaSmoke && window.ratikka?.subway')
    print(hardware(page), flush=True)
    tapiola = page.evaluate("ratikka.subway.data.stations.findIndex(s=>s.fi==='Tapiola')")
    select_metro(page, 'ride', tapiola, 1, 'M1', time='21:45')
    launch_metro(page, 'ride', 'M1')
    page.locator('#load').wait_for(state='hidden')

    def shot(name):
        page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        page.screenshot(path=output / f'{name}.jpg')

    def walk(x, z):
        # Steer with the journey's input integrator. Never assign a position.
        page.evaluate("""([x,z,hz])=>{
          const j=ratikka.metro.journey,p=j.person
          for(let i=0;i<20*hz;i++){
            const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
            if(d<.12)return
            const angle=Math.atan2(dx,-dz)-p.bearing,old=[p.x,p.y,p.z]
            j.advance(1/hz,{forward:Math.cos(angle),right:Math.sin(angle),run:d>1})
            if(Math.hypot(p.x-old[0],p.y-old[1],p.z-old[2])>8/hz)throw Error('Walk discontinuity')
          }
          throw Error('Blocked at '+JSON.stringify(p)+' toward '+[x,z])
        }""", [x, z, hz])

    def look(bearing):
        page.evaluate('b=>Object.assign(ratikka.metro.journey.person,{bearing:b,pitch:-.11})', bearing)

    c, s = cos(.268), sin(.268)

    def go(u, v):
        walk(-10147.647+c*u-s*v, -106.774+s*u+c*v)

    def door(letter, bearing):
        look(bearing)
        page.keyboard.down('w')
        page.wait_for_function('!ratikka.metro && ratikka.game.walking', timeout=10000)
        page.keyboard.up('w')
        print(letter, page.evaluate('ratikka.game.walker'), flush=True)
        shot(letter)
        page.keyboard.down('s')
        page.wait_for_function('!!ratikka.metro?.journey.walking', timeout=10000)
        page.keyboard.up('s')
        assert page.evaluate('ratikka.metro.journey.station.id') == '2000105'
        look(bearing + pi)
        shot(letter + '-in')

    def lift():
        page.keyboard.press('e')
        page.evaluate('hz=>{for(let i=0;i<19*hz;i++)ratikka.metro.journey.advance(1/hz,{})}', hz)

    page.evaluate("""hz=>{
      const j=ratikka.metro.journey,run=j.train.run
      for(let i=0;i<450*hz;i++){
        j.advance(1/hz,{})
        if(j.train.run!==run)throw Error('Lost westbound service')
        if(j.station.id==='2000105'&&j.canAlight())return
      }
      throw Error('No westbound arrival')
    }""", hz)
    def cab(name):
        page.evaluate("ratikka.metro.choose('cab')")
        assert page.evaluate("ratikka.metro.view") == 'cab'
        shot(name + '-cab')
        page.evaluate("ratikka.metro.choose('saloon')")

    cab('westbound')
    shot('westbound')
    page.keyboard.press('e')
    page.wait_for_function('ratikka.metro.journey.walking')
    print(page.evaluate('ratikka.metro.journey.person'))

    def island(u, v):
        walk(-10192.954 + .773*u + .624*v, -45.585 - .635*u + .781*v)

    def bank(index, side, up):
        start, end = page.evaluate("""async ([i,side])=>{
          const {banks}=await import('/metro/niittykumpu/access.js')
          const b=banks[i]
          return [b.at(-2,side),b.at(b.run+2,side)]
        }""", [index, side])
        if not up:
            start, end = end, start
        go(*start)
        look(atan2(end[0]-start[0], start[1]-end[1])+.268)
        shot(('up' if up else 'down') + str(index))
        go(*end)

    island(21, -4.7)
    bank(0, 0, True)
    go(-34.71, 59.95)
    look(.08)
    shot('turn')
    bank(1, 0, True)
    go(-4, 8)
    look(.268)
    shot('hall')
    go(-4, 9)
    look(.268-pi/2)
    shot('B-branch')
    go(-14, 13)
    go(-23.7, 14.05)
    shot('B-passage')
    go(-57, 17.3)
    shot('B-door')
    go(-60.56, 17.62)
    go(-65.64, 15.64)
    look(-.08)
    shot('B-cycleway')
    go(-69.17, 6.45)
    go(-74.37, -7.65)
    go(-79, -22)
    shot('B-north')
    go(-80.41, -26.61)
    look(pi-.08)
    shot('B-north-return')
    go(-74.37, -7.65)
    go(-69.17, 6.45)
    go(-65.64, 15.64)
    go(-67.84, 20.18)
    look(-1.88)
    shot('B-spiral')
    go(-72.7, 23.25)
    look(1.13)
    shot('B-spiral-return')
    go(-67.84, 20.18)
    go(-65.64, 15.64)
    look(pi/2+.268)
    shot('B-hall-return')
    go(-60.56, 17.62)
    go(-23.7, 14.05)
    go(-14, 13)
    go(-4, 9)
    assert page.evaluate("ratikka.metro.journey.station.id") == '2000105'
    look(.268)
    go(-4, -1.6)
    bank(2, 0, True)
    go(21, -1.6)
    look(.268)
    shot('mall-A')
    go(21, -11.2)
    door('A', .619)
    go(21, -11.3)
    look(pi + .268)
    shot('mall-C')
    go(21, 43)
    door('C', pi+.313)
    go(21, 43)
    go(21, 5)
    look(.268-pi/2)
    shot('lifts')
    go(10.5, 5)
    lift()
    go(8.44, 5)
    lift()
    assert abs(page.evaluate('ratikka.metro.journey.person.y') + 2.45) < .01
    go(4.9, 5)
    go(3.6, 8.7)
    go(10, 10)
    look(1.56)
    shot('lower-lifts')
    go(17.94, 9.28)
    look(.88)
    lift()
    go(19.09, 7.64)
    lift()
    assert page.evaluate('ratikka.metro.journey.person.y') == -25
    go(17.09, 10.49)
    go(14.32, 8.55)
    shot('platform-lifts')
    go(16.32, 5.7)
    lift()
    go(14.47, 8.35)
    go(10, 10)
    go(3.6, 8.7)
    go(4.9, 2.56)
    go(8.31, 2.56)
    lift()
    assert page.evaluate('ratikka.metro.journey.person.y') == 4.25
    go(21, 2.56)
    go(21, -3.4)
    bank(2, -1.8, False)
    go(-4, -3.4)
    go(-4, 8)
    bank(1, -1.8, False)
    go(-34.71, 59.95)
    bank(0, -1.8, False)
    island(21, 4.7)
    shot('platform')
    look(-.964)
    shot('screen')
    page.keyboard.press('t')
    target = page.evaluate("""async () => {
      const j=ratikka.metro.journey
      const {stockGeometry}=await import('/metro/stock.js')
      const {m300DoorFrame}=await import('/metro/m300/geometry.js')
      const route=j.service.routes[0],stop=route.stops.findIndex(s=>s.station==='2000105')
      const f=j.frames(0).find(f=>f.stop===stop&&f.doors>.94)
      if(!f)throw Error('No eastbound train at Niittykumpu')
      const g=stockGeometry(j.stockFor(f))
      const frame=m300DoorFrame(f.path??route,f.s,1,route.stops[stop].side,f.doors,g)
      return frame.sill.addScaledVector(frame.out,1).toArray()
    }""")
    print(target)
    walk(target[0], target[2])
    look(2.46)
    page.wait_for_function('ratikka.metro.journey.canBoard(true)', timeout=10000)
    shot('sill')
    page.keyboard.press('e')
    page.wait_for_function("""()=>{
      const j=ratikka.metro.journey
      return j.mode==='ride'&&j.direction===0&&j.rider&&!j.crossing
    }""", timeout=10000)
    shot('eastbound')
    cab('eastbound')
    if errors:
        raise RuntimeError(errors)
    print(page.evaluate('[ratikka.metro.view,ratikka.metro.journey.train.run.id]'))


def check_street(page, url, output):
    # Independent noon views. The timed journey below uses normal walking and service.
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.__ratikkaSmoke && window.ratikka?.subway', timeout=120_000)
    page.add_style_tag(content="body>*:not(#world){display:none!important} #world{filter:none!important}")
    page.evaluate("""async()=>{
      ratikka.frame=()=>{}
      await ratikka.stage.prepare({mode:'walk',key:'15-0',time:43200,point:{x:-10222,y:3.8,z:-213}})
    }""")
    for name, *view in [
        ('north', -10222, 5.55, -219, -10221, -190, .03),
        ('ramp', -10234, 5.8, -164, -10219, -183, .03),
        ('stair', -10203, 6, -149, -10211, -158, 0),
        ('south', -10243, 6, -81, -10228, -95, 0),
        ('above', -10236, 22, -118, -10226, -95, -.63),
        ('A', -10118, 6, -124, -10124, -112, .09),
        ('C', -10142, 6, -49, -10139, -59, .09),
    ]:
        page.evaluate("""([x,y,z,u,v,pitch])=>{
          const s=ratikka.stage
          s.lens.free={x,y,z,yaw:Math.atan2(x-u,z-v),pitch,fov:66}
          s.frame(0,{})
          if(s.gl.getError()||s.city.failed.size)throw Error('WebGL or city tile failure')
        }""", view)
        page.screenshot(path=output / f'street-{name}.jpg')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local', type=Path, required=True)
    parser.add_argument('--matinkyla', type=Path, required=True)
    parser.add_argument('--kivenlahti', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--hz', type=int, choices=[15, 60], default=60)
    parser.add_argument('--terrain', type=Path, help='override the default matin-fixed21 bake')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with western_city(args.local, args.matinkyla, args.kivenlahti, terrain=args.terrain or args.local / 'matin-fixed21') as address, chromium() as browser:
        check_street(browser.new_page(viewport={'width': 920, 'height': 580}), address, args.output)
        check_access(browser.new_page(viewport={'width': 920, 'height': 580}), address, args.output, args.hz)
