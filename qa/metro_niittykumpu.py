"""Replay the Niittykumpu A/C round trip on the pinned local western city."""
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
    select_metro(page, 'ride', 3, 1, 'M1', time='21:45')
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
    go(17.94, 9.28)
    look(.88)
    shot('lower-lifts')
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
    page.keyboard.press('t')
    target = page.evaluate("""async () => {
      const j=ratikka.metro.journey
      const {stockGeometry}=await import('/metro/stock.js')
      const {m300DoorFrame}=await import('/metro/m300/geometry.js')
      const f=j.frames(0).find(f=>f.stop===1&&f.doors>.94)
      const g=stockGeometry(j.stockFor(f))
      const frame=m300DoorFrame(f.path??j.route,f.s,1,j.route.stops[1].side,f.doors,g)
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
    if errors:
        raise RuntimeError(errors)
    print(page.evaluate('[ratikka.metro.view,ratikka.metro.journey.train.run.id]'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local', type=Path, required=True)
    parser.add_argument('--matinkyla', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--hz', type=int, choices=[15, 60], default=60)
    parser.add_argument('--terrain', type=Path, help='override the default matin-fixed21 bake')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with western_city(args.local, args.matinkyla, terrain=args.terrain or args.local / 'matin-fixed21') as address, chromium() as browser:
        check_access(browser.new_page(viewport={'width': 920, 'height': 580}), address, args.output, args.hz)
