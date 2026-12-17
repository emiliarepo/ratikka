"""Reopen a moving Metro checkpoint without depending on pagehide or DOM state.

Read an optional prior city locally, never changing the source city directories.
Web UI, MetroClient, session storage and rendered frames are real. Advance the
journey clock in small steps to avoid waiting for the whole run in real time.
"""
from argparse import ArgumentParser
from contextlib import contextmanager
import math
from pathlib import Path
from tempfile import TemporaryDirectory

from browser import ROOT, chromium, serve
from fleet_menu import ready


@contextmanager
def test_site(web):
    with TemporaryDirectory(prefix='ratikka-resume-') as name:
        root=Path(name)
        for path in web.iterdir():
            if path.name!='city':
                (root/path.name).symlink_to(path.resolve())
        def mount(city):
            link=root/'city'
            if link.is_symlink():link.unlink()
            link.symlink_to(city.resolve(),target_is_directory=True)
        with serve(root) as host:
            yield host,mount


def load(browser,url,errors,state=None):
    page=browser.new_page(storage_state=state,viewport={'width':1280,'height':800})
    page.set_default_timeout(30000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r: errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    return page


def stored(page):
    return page.evaluate("JSON.parse(localStorage.getItem('ratikka.v1.session'))")


def action(page,control):
    page.locator('[data-do="'+control+'"]:visible').first.click()


def capture(browser,url):
    errors=[]
    page=load(browser,url,errors)
    count=page.evaluate('ratikka.subway.data.stations.length')
    # A shared entrance in both the Ruoholahti and Koivusaari builds.
    page.evaluate("""async()=>{
      const a=ratikka,p=a.subway.points.find(p=>p.entrance==='n12045265830')
      await a.start({mode:'walk',key:p.key,time:43200,
        point:{...p,x:p.x+2*Math.sin(p.bearing),z:p.z-2*Math.cos(p.bearing),bearing:p.bearing+Math.PI}})
    }""")
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.wait_for_selector('#load',state='hidden')
    page.keyboard.down('w')
    page.wait_for_function('!!ratikka.metro?.journey.access')
    page.keyboard.up('w')
    street=stored(page)
    assert 'kind' not in street and street['mode']=='walk'
    # Even a pause must not persist a half-entered passage.
    action(page,'pause')
    assert stored(page)==street
    action(page,'back')
    page.keyboard.press('e')
    page.wait_for_function('ratikka.metro?.journey.walking&&!ratikka.metro.journey.access')
    action(page,'wait')
    page.wait_for_function('ratikka.metro.journey.canBoard()')
    action(page,'transfer')
    page.wait_for_function('ratikka.metro.journey.mode==="ride"')
    # Exercise the real frame checkpoint, not a call to Player.save().
    page.evaluate("""()=>{
      const a=ratikka,j=a.metro.journey
      for(let ticks=0;ticks<1800&&j.train.speed<6;ticks++)j.advance(1/30,{})
      if(j.train.speed<6)throw Error('train did not depart')
      a.nextSave=0
    }""")
    page.wait_for_function('ratikka.saved?.train?.speed>=6')
    # Take the storage snapshot before any shutdown, visibility or unload hook.
    state=page.context.storage_state()
    trip=stored(page)
    assert trip['mode']=='ride' and trip['train']['speed']>=6
    xyz=page.evaluate('s=>ratikka.metro.journey.route.pose(s)',trip['train']['s'])
    assert not errors,errors[:4]
    page.close()
    return count,state,trip,xyz


def restore(browser,url,checkpoint):
    errors=[]
    previous,state,trip,xyz=checkpoint
    page=load(browser,url,errors,state)
    current=page.evaluate('ratikka.subway.data.stations.length')
    assert stored(page)==trip
    # Observe the restored instant before a single additional animation frame.
    page.evaluate("""()=>{
      const c=ratikka.subway,restore=c.restore.bind(c)
      c.restore=save=>{
        const ok=restore(save)
        if(ok){
          const j=ratikka.metro.journey
          window.resumed={save:j.save(),pose:j.route.pose(j.train.s)}
        }
        return ok
      }
    }""")
    action(page,'continue')
    page.wait_for_function('window.resumed&&ratikka.metro?.journey.mode==="ride"&&ratikka.playing')
    result=page.evaluate('window.resumed')
    save=result['save']
    for key in ('station','time','direction','mode'):assert save[key]==trip[key],key
    for key in ('runId','doors','speed'):assert save['train'][key]==trip['train'][key],key
    drift=math.sqrt(sum((xyz[k]-result['pose'][k])**2 for k in ('x','y','z')))
    assert drift<.025,drift
    # Step off at the next open platform. Use a real signed Street exits
    # action; the new surface session, not that train, must now be saved.
    page.evaluate("""()=>{
      const a=ratikka,j=a.metro.journey
      for(let i=0;i<30*300;i++){
        j.advance(1/30,{})
        if(j.train.stop!==undefined&&j.train.doors>.98)return
      }
      throw Error('did not reach next stop')
    }""")
    action(page,'transfer')
    page.wait_for_function('ratikka.metro.journey.walking')
    exit_id=page.evaluate("""()=>{
      const j=ratikka.metro.journey,e=j.station.entrances[0]
      const [x,y,z]=e.landing
      Object.assign(j.person,{x,y,z})
      return e.id
    }""")
    action(page,'exits')
    page.locator(f'.metro-exits [data-exit="{exit_id}"]').click()
    page.wait_for_function('!ratikka.metro&&ratikka.game.walking&&ratikka.playing&&!ratikka.loading')
    street=stored(page)
    assert 'kind' not in street and street['mode']=='walk' and street['time']>trip['time']
    destination=page.evaluate('id=>ratikka.subway.points.find(p=>p.entrance===id)',exit_id)
    for k in ('x','z'):assert abs(street['point'][k]-destination[k])<.1
    assert not errors,errors[:4]
    print(f'{previous} → {current}: {trip["train"]["runId"]}, {drift:.4f} m drift; returned at {exit_id}',flush=True)
    page.close()


if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--previous-city',type=Path)
    args=parser.parse_args()
    with test_site(args.web) as (host,mount),chromium() as client:
        if args.previous_city:
            mount(args.previous_city)
            prior=capture(client,host)
            restore(client,host,prior)
        mount(args.web/'city')
        if args.previous_city:restore(client,host,prior)
        restore(client,host,capture(client,host))
