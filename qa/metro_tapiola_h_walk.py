"""Physical walk in/out of a privately mounted Tapiola H build.

Uses the normal Explore on foot picker and actual keyboard walk/lift actions.
Programmatically turns the camera and can elide intermediate renders; it
does not assign player XYZ, invoke a passage handoff, or skip the walk.
"""
from argparse import ArgumentParser
import math
from pathlib import Path

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready
from metro_client import CONTROL, PROFILES

H = 'n6901808975'
STATION = '2000103'
STREET = 'Helmakuja'
BRIDGES = """() => ({
    person: (ratikka.metro ? ratikka.metro.journey.person : ratikka.game.walker),
    street: !ratikka.metro && ratikka.game.walking,
    passage: !!ratikka.metro?.journey.access,
    station: ratikka.metro?.journey.station.id,
    entry: ratikka.metro?.journey.access?.entrance,
    exit: ratikka.metro?.journey.access?.exitEntrance,
    inbound: ratikka.metro?.journey.access?.inbound
})"""

SETUP = """hz=>{
  const a=ratikka,c=a.subway,frame=c.frame.bind(c)
  let t=performance.now()
  c.frame=(now,dt=1/hz)=>frame(Math.max(t,now),dt)
  window.stepPassage=async (until, steer=true, seconds=100)=>{
    const world=a.metro,k=world?.journey.access
    if(!k)throw Error('No physical access route')
    const render=world.render,hall=c.hall.draw
    let ticks=0, from=world.journey.person.y,z=world.journey.person.z,x=world.journey.person.x
    try{
      world.render=c.hall.draw=()=>{}
      const saw=()=>until==='lift'?k.liftPrompt:until==='exit'?!a.metro:
        until==='stop'?!k.liftGoing:until==='moving'?k.liftGoing&&Math.abs(world.journey.person.y-from)>.5:
        !world.journey.access
      while(!saw()&&ticks++<Math.floor(seconds*hz)){
        const p=world.journey.person
        if(steer&&!k.liftGoing) {
          const heading=k.route.sample(k.s).bearing+(k.inbound?0:Math.PI)
          const delta=Math.atan2(Math.sin(heading-p.bearing),Math.cos(heading-p.bearing))
          p.bearing+=Math.min(.25,Math.max(-.25,delta))
        }
        t+=1000/hz
        frame(t,1/hz)
        // The real surface preloader completes outside the frame stack.
        if (ticks % hz === 0) await new Promise(resolve=>setTimeout(resolve,1))
      }
      if(!saw())throw Error('Stopped before '+until+' at '+[k.s,k.remaining,k.offset])
    }finally{world.render=render;c.hall.draw=hall}
    if(a.metro){t+=104;frame(t,0)}
    const p=a.metro?.journey.person??a.game.walker
    return {ticks,vertical:p.y-from,lateral:Math.hypot(p.x-x,p.z-z)}
  }
}"""


def click(page, selector, touch):
    target = page.locator(selector).first
    target.tap() if touch else target.click()


def snap(page, out, tag):
    page.wait_for_timeout(120)
    assert not page.evaluate(CONTROL), tag
    page.screenshot(path=out / f'{tag}.png')


def exercise(browser, url, profile, hz, output):
    touch = profile != 'desktop'
    viewport = dict(zip(('width', 'height'), PROFILES[profile]))
    page = browser.new_page(viewport=viewport, is_mobile=touch, has_touch=touch)
    page.set_default_timeout(28000)
    out = output / f'{profile}-{hz}'
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status >= 400 else None)
    try:
        page.goto(url, wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('!!ratikka.subway')
        assert page.evaluate('ratikka.subway.data.stations.length') == 13
        door = page.evaluate("""id=>{
          const p=ratikka.pages.map.entrances().find(p=>p.entrance===id)
          const e=ratikka.subway.points.find(e=>e.entrance===id)
          return p&&e&&{...p,y:e.y}
        }""", H)
        assert door and door['label'] == 'H' and STREET in door['street'], door
        click(page, '#menu [data-do=walk]', touch)
        page.select_option('#station', label=door['name'])
        assert page.evaluate('ratikka.pages.form.point.x') == door['x']
        click(page, '#screen [data-do=launch]', touch)
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_selector('#load', state='hidden')
        first = page.evaluate(BRIDGES)
        assert first['street'] and abs(first['person']['y']-door['y']) < .2, first
        snap(page, out, '1-signed-entry')

        # Approach from a physically supported spot several steps from the
        # threshold. Follow the signed access, never E/skip at street level.
        page.keyboard.down('w')
        page.wait_for_function("e=>Math.hypot(ratikka.game.walker.x-e.x,ratikka.game.walker.z-e.z)>2", arg=door)
        page.keyboard.up('w')
        deck = page.evaluate(BRIDGES)
        assert deck['street'] and abs(deck['person']['y']-door['y']) < .35, deck
        snap(page, out, '2-deck-approach')
        page.evaluate("()=>{ratikka.game.walker.bearing+=Math.PI}")
        page.keyboard.down('w')
        page.wait_for_function('!!ratikka.metro?.journey.access')
        page.keyboard.up('w')
        entered = page.evaluate(BRIDGES)
        assert entered['entry'] == H and entered['station'] == STATION and entered['inbound'] is True, entered
        page.evaluate(SETUP, hz)
        snap(page, out, '3-entry-lobby')

        def step(goal, walk=True, seconds=100):
            if walk:
                page.keyboard.down('w')
            try:
                return page.evaluate("([goal,steer,seconds])=>stepPassage(goal,steer,seconds)",
                                     [goal, walk, seconds])
            finally:
                if walk:
                    page.keyboard.up('w')

        def lift(sign, leg):
            step('lift')
            action = '#underground [data-do=tapiola-lift]'
            assert page.locator(action).count() == 1
            assert 'Skip' not in page.inner_text('#metro-actions')
            assert ('ticket hall' if sign < 0 else STREET) in page.inner_text(action)
            snap(page, out, f'{leg}-lift-open')
            before = page.evaluate(BRIDGES)['person']
            click(page, action, touch)
            a = step('moving', walk=False, seconds=8)
            assert sign*a['vertical'] > .45 and a['lateral'] < .026, a
            assert not page.locator(action).count(), 'lift must not be callable in transit'
            click(page, '#underground [data-do=pause]', touch)
            position = page.evaluate(BRIDGES)['person']
            expected = page.evaluate("localStorage.getItem('ratikka.v1.session-tapiola-preview')")
            page.wait_for_timeout(350)
            assert page.evaluate(BRIDGES)['person'] == position
            assert page.evaluate("localStorage.getItem('ratikka.v1.session')") == expected
            click(page, '#screen [data-do=back]', touch)
            step('stop', walk=False, seconds=25)
            where = page.evaluate(BRIDGES)['person']
            assert sign*(where['y']-before['y'])>20, (before, where)
            assert math.hypot(where['x']-before['x'],where['z']-before['z'])<.08, (before, where)
            snap(page, out, f'{leg}-lift-arrival')

        lift(-1, 4)
        step('platform')
        arrival = page.evaluate(BRIDGES)
        assert not arrival['passage'] and arrival['station'] == STATION, arrival
        assert page.evaluate("()=>{const j=ratikka.metro.journey,p=j.person;return j.usable(p.x,p.z)&&j.exitDistance()<.2}")
        snap(page, out, '5-platform')
        page.evaluate("()=>{ratikka.metro.journey.person.bearing+=Math.PI}")
        page.keyboard.down('w')
        page.wait_for_function('!!ratikka.metro?.journey.access')
        page.keyboard.up('w')
        assert page.evaluate(BRIDGES)['exit'] == H
        lift(1, 6)
        step('exit')
        returned = page.evaluate(BRIDGES)
        person = returned['person']
        assert returned['street'] and math.dist([person[k] for k in ('x', 'y', 'z')],
                                                [door[k] for k in ('x', 'y', 'z')]) < .2, returned
        snap(page, out, '7-helmakuja-return')
        saved = page.evaluate("JSON.parse(localStorage.getItem('ratikka.v1.session-tapiola-preview'))")
        assert saved['mode'] == 'walk' and 'kind' not in saved, saved
        assert math.dist([saved['point'][k] for k in ('x','y','z')],
                         [door[k] for k in ('x','y','z')]) < .2, saved
        assert not errors, errors[:4]
        print(profile, hz, H, 'physical round trip + lift pause PASS', flush=True)
    finally:
        page.close()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=OUT/'tapiola-h-walk')
    parser.add_argument('--profile', choices=('desktop', 'phone'), action='append')
    parser.add_argument('--hz', type=int, choices=(15, 60), action='append')
    args = parser.parse_args()
    with serve(args.web) as host, chromium() as client:
        for profile in args.profile or ('desktop','phone'):
            for hz in args.hz or (15,60):
                exercise(client, f'{host}/?qa&metro-preview=tapiola', profile, hz, args.out)


if __name__ == '__main__':
    main()
