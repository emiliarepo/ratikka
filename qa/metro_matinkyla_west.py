"""Replay the Matinkylä D/E round trip on the pinned local western city."""
import argparse
from math import cos, sin, pi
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

    c, s = cos(pi/8), sin(pi/8)

    def go(u, v):
        walk(-11544.699-c*u-s*v, 1131.155+s*u-c*v)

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

    def lift():
        page.keyboard.press('e')
        page.evaluate('ratikka.metro.journey.advance(19,{})')

    page.evaluate("""hz=>{
      const j=ratikka.metro.journey,run=j.train.run
      for(let i=0;i<450*hz;i++){
        j.advance(1/hz,{})
        if(j.train.run!==run)throw Error('Lost westbound service')
        if(j.station.id==='2000106'&&j.canAlight())return
      }
      throw Error('No westbound arrival')
    }""", hz)
    shot('westbound')
    page.keyboard.press('e')
    page.wait_for_function('ratikka.metro.journey.walking')
    print(page.evaluate('ratikka.metro.journey.person'))
    go(-6, 4)
    go(-6, -3.04)
    go(5, -3.04)
    look(-5*pi/8)
    shot('up')
    go(35, -3.04)
    go(35, 24.19)
    go(68, 24.19)
    shot('hall')
    go(83, 23.94)
    go(109.47, 23.94)
    shot('street')
    door('D', -5*pi/8)
    go(109.47, 23.94)
    go(109.47, 14)
    door('E', 7*pi/8)
    go(109.47, 18)
    look(3*pi/8)
    shot('lifts')
    go(106, 19)
    lift()
    go(103.96, 19)
    lift()
    assert abs(page.evaluate('ratikka.metro.journey.person.y') - .28) < .01
    corridor = [(101.46, 19.02), (82.9, 19.17), (82.91, 23.94), (68.01, 24.13),
                (67.91, 18.81), (39.05, 10.91), (33.82, 9.44), (33.04, 7.87), (33.04, 3.98)]
    for point in corridor:
        go(*point)
    go(30.2, 3.97)
    lift()
    go(28.34, 3.97)
    lift()
    assert page.evaluate('ratikka.metro.journey.person.y') == -20
    go(25.5, 3.97)
    go(25.5, 1.31)
    go(28.39, 1.31)
    lift()
    go(33.01, 1.32)
    for point in reversed(corridor):
        go(*point)
    go(101.48, 16.63)
    go(103.95, 16.62)
    lift()
    assert page.evaluate('ratikka.metro.journey.person.y') == 8.6
    go(109.47, 16.62)
    go(109.47, 22.14)
    go(106, 22.14)
    go(83, 22.14)
    go(68, 22.39)
    go(35, 22.39)
    go(35, -4.84)
    go(4, -4.84)
    go(-6, -4.84)
    shot('platform')
    page.keyboard.press('t')
    target = page.evaluate("""async () => {
      const j=ratikka.metro.journey
      const {stockGeometry}=await import('/metro/stock.js')
      const {m300DoorFrame}=await import('/metro/m300/geometry.js')
      const f=j.frames(0).find(f=>f.stop===0&&f.doors>.94)
      const g=stockGeometry(j.stockFor(f))
      const frame=m300DoorFrame(f.path??j.route,f.s,1,j.route.stops[0].side,f.doors,g)
      return frame.sill.addScaledVector(frame.out,1).toArray()
    }""")
    print(target)
    walk(target[0], target[2])
    look(7*pi/8)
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
