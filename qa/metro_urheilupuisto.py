"""Replay the Urheilupuisto A/B round trip on the pinned local western city."""
import argparse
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

    def door(letter, x, side):
        look(side * 1.5708)
        page.keyboard.down('w')
        page.wait_for_function("""([x,s])=>!ratikka.metro && (ratikka.game.walker.x-x)*s>3.4""", arg=[x, side])
        page.keyboard.up('w')
        print(letter, page.evaluate('ratikka.game.walker'), flush=True)
        shot(letter)
        page.keyboard.down('s')
        page.wait_for_function("""([x,s])=>ratikka.metro && (ratikka.metro.journey.person.x-x)*s< -1.65""",
                               arg=[x, side])
        page.keyboard.up('s')

    def lift():
        page.keyboard.press('e')
        page.evaluate('ratikka.metro.journey.advance(19,{})')

    page.evaluate("""hz=>{
      const j=ratikka.metro.journey,run=j.train.run
      for(let i=0;i<200*hz;i++){
        j.advance(1/hz,{})
        if(j.train.run!==run)throw Error('Lost westbound service')
        if(j.station.id==='2000104'&&j.canAlight())return
      }
      throw Error('No westbound arrival')
    }""", hz)
    shot('westbound')
    page.keyboard.press('e')
    page.wait_for_function('ratikka.metro.journey.walking')
    walk(-9167, -544)
    walk(-9183, -544)
    walk(-9185, -536.7)
    look(-1.57)
    shot('up')
    walk(-9228, -537.29)
    walk(-9232, -537.29)
    look(0)
    # Direct journey steps can finish before the next browser HUD update.
    page.wait_for_function("""() => {
      const j=ratikka.metro.journey
      return j.aboveMappedPlatform && !j.canBoard() &&
        document.querySelector('#metro-hint').textContent.includes('Urheilupuisto') &&
        !document.querySelector('#metro-actions').textContent.includes('Board train')
    }""", timeout=5000)
    shot('hall')
    walk(-9232, -558.37)
    door('B', -9234.83, -1)
    walk(-9232, -558.37)
    walk(-9210, -557.19)
    door('A', -9205.993, 1)
    walk(-9210, -557.19)
    walk(-9232, -558.37)
    walk(-9232, -545.67)
    look(1.57)
    shot('lifts')
    walk(-9220.4, -545.67)
    lift()
    walk(-9218.51, -545.67)
    lift()
    assert page.evaluate('ratikka.metro.journey.person.y') == -20
    walk(-9183, -545.67)
    shot('platform')
    walk(-9183, -541.56)
    walk(-9218.52, -541.56)
    lift()
    assert page.evaluate('ratikka.metro.journey.person.y') == 3.74
    walk(-9232, -541.56)
    walk(-9232, -535.83)
    look(1.57)
    walk(-9227, -535.83)
    shot('down')
    walk(-9185, -535.25)
    walk(-9167, -535.25)
    page.keyboard.press('t')
    walk(-9168.03, -533.59)
    look(3.14)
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
