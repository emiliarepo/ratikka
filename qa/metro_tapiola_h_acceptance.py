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
    // Snapshot the real boundary step while the keyboard is still held,
    // before Playwright has time to send key-up or the next frame can move.
    const j=a.metro?.journey,p=j?.person??a.game.walker
    const pad=j?[j.usable(p.x,p.z),j.exitDistance(),j.footing(j.station,j.direction,p.x,p.z),{...p}]:null
    if(a.metro){t+=104;frame(t,0)}
    return {ticks,vertical:p.y-from,lateral:Math.hypot(p.x-x,p.z-z),pad,person:{...p}}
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
        # The planner must start naturally on the raised deck apron,
        # not spawn directly in the door or put us down on the pavement.
        deck_dist = math.hypot(first['person']['x']-door['x'], first['person']['z']-door['z'])
        assert 1.2 < deck_dist < 2.2, first
        snap(page, out, '1-helmakuja-deck-approach')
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
            saved = "()=>['ratikka.v1.session','ratikka.v1.session-tapiola-preview'].map(k=>localStorage.getItem(k))"
            expected = page.evaluate(saved)
            click(page, '#underground [data-do=pause]', touch)
            position = page.evaluate(BRIDGES)['person']
            page.wait_for_timeout(350)
            assert page.evaluate(BRIDGES)['person'] == position
            assert page.evaluate(saved) == expected, 'Paused inside lift must not write either save'
            click(page, '#screen [data-do=back]', touch)
            step('stop', walk=False, seconds=25)
            where = page.evaluate(BRIDGES)['person']
            assert sign*(where['y']-before['y'])>20, (before, where)
            assert math.hypot(where['x']-before['x'],where['z']-before['z'])<.08, (before, where)
            snap(page, out, f'{leg}-lift-arrival')

        lift(-1, 4)
        pad = step('platform')['pad']
        arrival = page.evaluate(BRIDGES)
        assert not arrival['passage'] and arrival['station'] == STATION, arrival
        snap(page, out, '5-platform')
        assert pad[0] and pad[1]<.2, pad
        page.evaluate("()=>{ratikka.metro.journey.person.bearing+=Math.PI}")
        page.keyboard.down('w')
        page.wait_for_function('!!ratikka.metro?.journey.access')
        page.keyboard.up('w')
        assert page.evaluate(BRIDGES)['exit'] == H
        lift(1, 6)
        person = step('exit')['person']
        returned = page.evaluate(BRIDGES)
        assert returned['street'] and math.dist([person[k] for k in ('x', 'y', 'z')],
                                                [door[k] for k in ('x', 'y', 'z')]) < .2, returned
        snap(page, out, '7-helmakuja-return')
        saved = page.evaluate("JSON.parse(localStorage.getItem('ratikka.v1.session-tapiola-preview'))")
        assert saved['mode'] == 'walk' and 'kind' not in saved, saved
        assert math.dist([saved['point'][k] for k in ('x','y','z')],
                         [door[k] for k in ('x','y','z')]) < .2, saved
        # Without the explicit raised-deck selection, use ordinary ground
        # spawn at the same XY. The road below must not acquire entrance H.
        page.evaluate("""async id=>{
          const a=ratikka,p=a.subway.points.find(e=>e.entrance===id)
          await a.start({mode:'walk',key:p.key,time:43200,
                         point:{x:p.x,z:p.z,bearing:p.bearing+Math.PI}})
        }""", H)
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        below = page.evaluate(BRIDGES)['person']
        # Body clearance may nudge the spawn by under a metre, well
        # inside the same 4.5 m horizontal pickup footprint.
        assert math.hypot(below['x']-door['x'],below['z']-door['z'])<1.0, below
        exact = page.evaluate("([x,y,z])=>ratikka.stage.city.ground.surface(x,z,y)",
                              [door['x'],below['y'],door['z']])
        assert max(below['y'],exact['y']) < door['y']-2.1, (below,exact)
        page.keyboard.press('e')
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&ratikka.subway.pickup?.entrance!=="n6901808975"')
        page.wait_for_selector('#enter-metro',state='hidden')
        assert not page.evaluate('!!ratikka.metro')
        assert not errors, errors[:4]
        print(profile, hz, H, 'physical round trip, lift pause, lower-street refusal PASS', flush=True)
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
