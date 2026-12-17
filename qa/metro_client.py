"""Play both metro directions and step through the street entrances in the real client."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready
from metro_planner import launch_metro, select_metro

PROFILES = {'desktop':(1280,800),'phone':(390,844),'short':(320,568),'landscape':(844,390)}
CONTROL = """() => {
 const elements=['.metro-here','.metro-tools','#metro-actions button','#metro-hint','#joystick',
                 '#pedals button','#enter-metro','#speech-caption']
 const active=[...document.querySelectorAll(elements.join(','))].filter(e=>e.getClientRects().length)
 const result=active.map(e=>{const b=e.getBoundingClientRect()
   return [e.id||e.className||e.dataset.hold||e.dataset.do,b.left,b.top,b.right,b.bottom]})
 const errors=[]
 for (const [i,row] of result.entries()){
    if(row[1]<-.1||row[2]<-.1||row[3]>innerWidth+.1||row[4]>innerHeight+.1)errors.push(row)
    for(const next of result.slice(i+1)){
      if(Math.min(row[3],next[3])-Math.max(row[1],next[1])>1&&
         Math.min(row[4],next[4])-Math.max(row[2],next[2])>1)errors.push([row,next])
    }
 }
 return errors
}"""


def exercise(browser, url, profile, folder, links=False, keep=False, hz=None):
    width, height = PROFILES[profile]
    touch = profile != 'desktop'
    out = folder/profile
    out.mkdir(exist_ok=True,parents=True)
    page = browser.new_page(viewport=dict(width=width,height=height), is_mobile=touch, has_touch=touch,
                            color_scheme='dark' if touch else 'light')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status>=400 else None)
    page.set_default_timeout(22000)
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    stations = page.evaluate('ratikka.subway.data.stations.map(s=>s.fi)')
    line = ['Ruoholahti','Kamppi','Rautatientori','Helsingin yliopisto','Hakaniemi','Sörnäinen','Kalasatama','Kulosaari']
    west=['Aalto-yliopisto','Keilaniemi','Koivusaari','Lauttasaari']+line
    assert stations in (line[1:4], line[:5], line[:6], line[:7], line,
                        west[3:],west[2:],west[1:],west), stations
    links_expected = page.evaluate('ratikka.subway.points')
    assert len({p['entrance'] for p in links_expected}) == len(links_expected) == {3:6,5:10,6:15,7:17,8:18,9:20,10:21,11:25,12:27}[len(stations)]
    eastern = 'Kalasatama' in stations
    island = 'Kulosaari' in stations
    if eastern:
        redi = [p for p in links_expected if p['station']=='1000107']
        assert sorted(p['label'] for p in links_expected if p['station']=='1000106') == list('ABCDE')
        assert sorted((p['entrance'],p['label'],p['x'],p['z']) for p in redi) == [
            ('n1110673069','A',1727,-1963), ('n1721173720','A',1725,-1957)], redi
    if hz:
        page.evaluate("""hz=>{
          const client=ratikka.subway,frame=client.frame.bind(client)
          client.frame=now=>frame(now,1/hz)
        }""",hz)
    assert page.evaluate('ratikka.settings.touch') == touch
    rects = []

    def snap(name,check=True):
        page.evaluate('document.fonts.ready.then(()=>true)')
        page.wait_for_timeout(140)
        page.screenshot(path=out/(name+'.png'))
        if check:
            problems = page.evaluate(CONTROL)
            if problems:
                print('layout',profile,name,problems,flush=True)
                rects.append(name)
        assert not errors, errors[:4]

    def click(name, root='#screen', match=''):
        item = page.locator(root+' [data-do="'+name+'"]'+match).first
        if touch:
            item.tap()
        else:
            item.click()

    def choose(mode, index, direction=None, line='M1', first=False):
        select_metro(page, mode, index, direction, line, touch=touch)
        if first:
            snap('01-plan',False)
        launch_metro(page, mode, line, touch)
        assert page.evaluate('ratikka.metro.journey.station.fi') == stations[index]

    def home():
        click('pause','#underground')
        click('home')
        ready(page)
        page.wait_for_function('!ratikka.metro && ratikka.game.mode==="menu"')

    def saved_session():
        return page.evaluate("""()=>{
          const raw=localStorage.getItem('ratikka.v1.session')
          if(raw!==JSON.stringify(ratikka.saved))throw Error('Stored checkpoint differs from Continue')
          return JSON.parse(raw)
        }""")

    def check_street_save():
        click('pause','#hud')
        saved=saved_session()
        assert saved['mode']=='walk' and 'kind' not in saved
        click('settings')
        page.locator('[data-tab=world]').click()
        assert page.is_visible('#set-time')
        click('back')
        click('home')
        ready(page)
        assert saved_session()==saved
        click('continue','#menu')
        page.wait_for_function('!ratikka.metro&&ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_selector('#load',state='hidden')
        clock,x,z=page.evaluate('[ratikka.game.clock,ratikka.game.walker.x,ratikka.game.walker.z]')
        assert 0<=clock-saved['time']<3,(clock,saved['time'])
        assert abs(x-saved['point']['x'])<.1 and abs(z-saved['point']['z'])<.1
        page.wait_for_selector('#enter-metro:visible')
        print('restored street save',profile,flush=True)

    def check_train_save():
        click('wait','#underground')
        page.wait_for_function('ratikka.metro.journey.canBoard()')
        click('transfer','#underground')
        page.wait_for_function('ratikka.metro.journey.mode==="ride"')
        click('pause','#underground')
        ride=saved_session()
        assert ride['kind']=='metro' and ride['mode']=='ride'
        def same_train(saved):
            page.wait_for_function('ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
            now=page.evaluate('ratikka.metro.journey.save()')
            assert now['train']['runId']==saved['train']['runId']
            assert now['direction']==saved['direction'] and now['station']==saved['station']
            assert 0<=now['time']-saved['time']<3
            assert abs(now['train']['s']-saved['train']['s'])<.1
        click('back')
        same_train(ride)
        click('pause','#underground')
        saved=saved_session()
        click('settings')
        page.locator('[data-tab=world]').click()
        assert not page.locator('#set-time,[data-do=now]').count(), 'Metro exposes the saved street clock'
        click('back')
        click('home')
        ready(page)
        assert saved_session()==saved,'Home saved a dormant surface session over the train'
        click('continue','#menu')
        same_train(saved)
        home()
        print('restored metro save',profile,saved['train']['runId'],flush=True)

    def doors(direction, side):
        # Select the actual four-car model closest to the scheduled train centre.
        result = page.evaluate("""([direction,side])=>{
          const {scene,journey:j}=ratikka.metro,f=j.train
          if(j.direction!==direction||f.doors<=.94||j.route.stops[f.stop].side!==side)return false
          const p=j.route.pose(f.s)
          const distance=m=>{
            const cars=m.children.slice(0,4)
            return Math.hypot(...['x','z'].map(k=>cars.reduce((s,c)=>s+c.position[k],0)/4-p[k]))
          }
          const train=scene.getObjectsByProperty('name','M300').sort((a,b)=>distance(a)-distance(b))[0]
          if(distance(train)>1)return false
          return train.children.slice(0,4).map(car=>{
            const leaves=[]
            car.traverse(m=>{if(m.morphTargetInfluences?.length===2)leaves.push(m.morphTargetInfluences)})
            return leaves.length>0&&leaves.every(w=>w[+(side==='right')]>.94&&w[+(side==='left')]===0)
          })
        }""",[direction,side])
        assert result == [True]*4, (direction,side,result)

    def deck(direction):
        assert page.evaluate("""d=>{
          const j=ratikka.metro.journey,s=ratikka.subway.data.stations.find(s=>s.id==='1000107')
          return j.walking&&j.station.id===s.id&&j.direction===d&&j.station.platform===s.platforms[d]
            &&j.usable(j.person.x,j.person.z)
        }""",direction), direction

    def east_return():
        choose('ride',stations.index('Sörnäinen'),0,'M2')
        snap('15-sornainen')
        doors(0,'left')
        # Run the intermediate frames without drawing, then render the stop normally.
        page.evaluate("""hz=>{
          const c=ratikka.subway,w=ratikka.metro,render=w.render
          w.render=()=>{}
          try{
            for(let i=0;i<180*hz;i++){
              c.frame(performance.now(),1/hz)
              const f=w.journey.train
              if(f?.stop===w.journey.route.stops.findIndex(s=>s.station==='1000107')&&f.doors>.96)return
            }
            throw Error('No open eastbound train at Kalasatama')
          }finally{w.render=render}
        }""",hz or 60)
        page.wait_for_selector('#underground [data-do=transfer]')
        snap('16-redi-arrival')
        doors(0,'right')
        click('transfer','#underground')
        deck(0)
        snap('17-east-deck')
        click('pause','#underground')
        click('metro-help')
        help_text = page.inner_text('.metro-help')
        assert ('Other platform' in help_text) == island, help_text
        assert ('Change platforms' in help_text) != island, help_text
        snap('17a-redi-help',check=False)
        click('back')
        click('back')
        if island:
            assert page.locator('#metro-actions button').count() <= 2
            if touch:
                click('reverse','#underground')
            else:
                page.keyboard.press('r')
            deck(1)
            assert page.evaluate('ratikka.metro.journey.exitDistance()') < .1
            snap('17b-redi-concourse')
        else:
            assert 'Change platforms' in page.inner_text('#underground [data-do=wait]')
        page.keyboard.press('t')
        page.wait_for_function('ratikka.metro.journey.canBoard()')
        deck(1)
        snap('18-west-deck')
        click('transfer','#underground')
        snap('19-return')
        doors(1,'right')
        click('transfer','#underground')
        deck(1)
        home()
        print('Kalasatama return',profile,hz,flush=True)

    snap('00-title',False)
    assert page.locator('#menu [data-do=metro]').count() == 0
    changes = page.locator('#changes').bounding_box()
    assert changes['y'] + changes['height'] <= page.locator('#journeys').bounding_box()['y'] + 1, profile
    choose('ride',0,first=True)
    snap('02-ride')
    click('camera','#underground')
    snap('03-exterior')
    click('camera','#underground')
    snap('04-cab')
    click('rate','#underground')
    click('rate','#underground')
    page.wait_for_function("document.getElementById('metro-rate').textContent==='4×'")
    if touch:
        click('take','#underground')
    else:
        page.keyboard.press('q')
    page.wait_for_function('ratikka.metro.journey.mode==="drive"')
    assert page.evaluate('ratikka.subway.rate') == 1, '4× must not carry over to manual drive'
    page.keyboard.press('x')
    assert page.evaluate('ratikka.subway.rate') == 1, 'X must be ignored in manual drive'
    snap('05-desk')
    # Project the two real displays from the active train at the default zoom.
    bounds = page.evaluate("""()=>{
      const {camera,scene}=ratikka.metro
      const displays=scene.getObjectsByProperty('name','M300 instruments')
      const eye=camera.position
      const distance=panel=>panel.localToWorld(eye.clone().set(0,2.1,-10.37)).distanceTo(eye)
      const board=displays.sort((a,b)=>distance(a)-distance(b))[0]
      const points=board.geometry.getAttribute('position'),result=[0,0]
      for(let i=0;i<points.count;i++){
        const p=board.localToWorld(eye.clone().fromBufferAttribute(points,i)).project(camera)
        if(p.z>1||p.z< -1)throw Error('Desk behind cab')
        result[0]=Math.max(result[0],Math.abs(p.x))
        result[1]=Math.max(result[1],Math.abs(p.y))
      }
      return result
    }""")
    print('instrument bounds',profile,bounds,flush=True)
    assert 0<max(bounds)<1, bounds
    assert page.evaluate('ratikka.metro.journey.mode')=='drive'
    click('doors','#underground')
    page.wait_for_function('ratikka.metro.journey.train.doors===0')
    snap('06-closed')
    before=page.evaluate('ratikka.metro.journey.train.s')
    if touch:
        pos=page.locator('#pedals button[data-hold=power]').bounding_box()
        page.mouse.move(pos['x']+8,pos['y']+8)
        page.mouse.down()
    else:
        page.keyboard.down('w')
    page.wait_for_function('ratikka.metro.journey.train.speed>5')
    if touch:
        page.mouse.up()
    else:
        page.keyboard.up('w')
    assert page.evaluate('ratikka.metro.journey.train.s')>before+5
    assert page.locator('#underground .metro-prompts').is_hidden(), 'Redundant cab readout'
    assert page.locator('#metro-rate').is_hidden(), 'Manual drive must run at real speed'
    assert page.locator('#metro-station').evaluate("n=>getComputedStyle(n).color")== 'rgb(18, 47, 50)'
    snap('07-moving')
    click('map','#underground')
    assert page.locator('.metro-schedule button').count()==len(stations)
    assert page.locator('#atlas canvas').last.is_visible()
    assert page.locator('.metro-schedule button[aria-current]').inner_text().startswith(stations[1])
    page.wait_for_timeout(400)
    snap('08-stops',False)
    click('metro-stop','#screen','[data-index="1"]')
    assert page.locator('.metro-schedule button[aria-pressed=true]').count()==1
    click('back')
    click('pause','#underground')
    now=page.evaluate('ratikka.metro.journey.clock')
    click('settings')
    snap('09-settings',False)
    page.keyboard.press('Escape')
    assert page.evaluate('ratikka.metro.journey.clock')==now
    click('ride')
    assert page.locator('#route-dir').evaluate('b=>b.value').startswith('M1')
    click('back')
    click('home')
    ready(page)
    choose('walk',len(stations)-1)
    snap('10-walk')
    click('wait','#underground')
    page.wait_for_function('ratikka.metro.journey.canBoard()')
    snap('11-wait')
    click('transfer','#underground')
    page.wait_for_function('ratikka.metro.journey.mode==="ride"')
    assert page.evaluate('ratikka.metro.journey.direction')==1
    snap('12-board')
    click('transfer','#underground')
    assert page.evaluate('ratikka.metro.journey.walking')
    snap('13-step-off')
    home()
    snap('14-home',False)
    if eastern:
        east_return()
    if links:
        for i,p in enumerate(links_expected):
            index=page.evaluate('id=>ratikka.subway.data.stations.findIndex(s=>s.id===id)',p['station'])
            choose('walk',index)
            j='ratikka.metro.journey'
            page.evaluate("""id=>{
             const j=ratikka.metro.journey
             const [x,y,z]=j.station.entrances.find(e=>e.id===id).landing
             Object.assign(j.person,{x,y,z})
            }""",p['entrance'])
            click('exits','#underground')
            # Same-bank Keilaniemi branches must be offered as a pair;
            # Aalto's two physically separate ends must never be conflated.
            if p['station'] in ('2000101','2000102'):
                names={'A':'Keilaniementori','F':'Keilasatama','B':'Keilaportti','G':'Keilaranta'}
                letters='AF' if p['label'] in 'AF' else 'BG'
                if p['station']=='2000102':
                    names={'A':'A Bloc · Otaniementie / Otnäsvägen','B':'Tietotie 4 / Datavägen 4'}
                    letters=p['label']
                entries=page.locator('.metro-exits [data-exit]')
                assert entries.count()==len(letters),p
                for target in links_expected:
                    if target['station']!=p['station'] or target['label'] not in letters:
                        continue
                    button=page.locator(f'.metro-exits [data-exit="{target["entrance"]}"]')
                    assert button.inner_text().startswith('Exit '+target['label']),p
                    assert button.locator('small').inner_text()==names[target['label']],p
            if p['entrance']=='n1369465775':
                label=page.locator('.metro-exits [data-exit="n1369465775"]').inner_text()
                assert label.startswith('Via B') and 'Kaivopiha' in label,label
            if p['station']=='1000107':
                for entry in redi:
                    button = page.locator(f'.metro-exits [data-exit="{entry["entrance"]}"]')
                    label = 'Exit A north' if entry['z']==-1963 else 'Exit A south'
                    assert button.inner_text().startswith(label), entry
            click('metro-exit','#screen',f'[data-exit="{p["entrance"]}"]')
            page.wait_for_function('!ratikka.metro&&ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            page.wait_for_selector('#load',state='hidden')
            page.wait_for_selector('#enter-metro:visible')
            assert page.evaluate("""p=>{
             const w=ratikka.game.walker
             return Math.hypot(w.x-p.x,w.z-p.z)<.1&&Math.abs(w.y-p.y)<.2
            }""",p),p
            if p['entrance']=='n1369465775':
                assert page.inner_text('#enter-metro').startswith('Rautatientori ↑ B')
            snap(f'link-{i}-street')
            if i==0:check_street_save()
            if touch:
                page.tap('#enter-metro')
            else:
                page.keyboard.press('e')
            page.wait_for_function('ratikka.playing&&ratikka.metro?.journey.walking')
            assert page.evaluate(j+'.nearestExit().id')==p['entrance'],p
            assert page.evaluate(j+'.station.fi')==stations[index]
            if p['station']=='1000107':
                side = 0 if island else 1
                deck(side)
                assert page.evaluate("""side=>{
                  const j=ratikka.metro.journey,[x,y,z]=j.nearestExit().landings[side]
                  return Math.hypot(j.person.x-x,j.person.y-y,j.person.z-z)<.1
                }""",side)
            snap(f'link-{i}-platform')
            if p['station']=='1000106':
                assert page.locator('#metro-actions button').count() <= 2
                assert page.locator('#metro-actions [data-do=wait]').is_visible()
                click('exits','#underground')
                exits = page.locator('.metro-exits [data-exit]')
                assert exits.count() == 5
                assert all(exits.nth(n).bounding_box()['height'] >= 40 for n in range(5))
                click('back')
            if i == 0:
                check_train_save()
            else:
                home()
            print('returned',profile,p['entrance'],stations[index],p['label'],flush=True)
    assert not errors,errors[:4]
    print('journey',profile,stations,'layout',rects,flush=True)
    page.close()
    if not keep:
        assert not rects,rects
    return rects


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=ROOT/'web')
    parser.add_argument('--out',type=Path,default=OUT/'metro-client')
    parser.add_argument('--webkit',action='store_true')
    parser.add_argument('--hz',type=int,choices=(15,60))
    parser.add_argument('--links',action='store_true')
    parser.add_argument('profiles',nargs='*')
    args=parser.parse_args()
    with serve(args.web.resolve()) as host, sync_playwright() if args.webkit else chromium() as runner:
        client=runner.webkit.launch(headless=True) if args.webkit else runner
        problems=[]
        for profile in args.profiles or PROFILES:
            problems.extend(exercise(client,host,profile,args.out,args.links,True,args.hz))
        if args.webkit:
            client.close()
        assert not problems, problems
