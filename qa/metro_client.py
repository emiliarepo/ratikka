"""Play both metro directions and step through the street entrances in the real client."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready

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


def exercise(browser, url, profile, folder, links=False, keep=False):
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
    assert stations in (['Kamppi','Rautatientori','Helsingin yliopisto'],
                        ['Ruoholahti','Kamppi','Rautatientori','Helsingin yliopisto','Hakaniemi']), stations
    links_expected = page.evaluate('ratikka.subway.points')
    assert len(links_expected) == 2*len(stations)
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

    def choose(mode, index):
        click('metro-mode', match=f'[data-mode="{mode}"]')
        page.select_option('#metro-from',str(index))
        assert page.input_value('#metro-from') == str(index)
        assert page.locator('.metro-train').inner_text().startswith(('M1','M2'))
        click('metro-go')
        page.wait_for_function('m=>ratikka.playing&&ratikka.metro?.journey.mode===m',arg=mode)
        assert page.evaluate('ratikka.metro.journey.station.fi') == stations[index]

    def home():
        click('pause','#underground')
        click('home')
        ready(page)
        page.wait_for_function('!ratikka.metro && ratikka.game.mode==="menu"')

    def check_street_save():
        saved = page.evaluate('ratikka.saved')
        assert saved['mode'] == 'walk'
        click('wait','#underground')
        page.wait_for_function('ratikka.metro.journey.canBoard()')
        click('transfer','#underground')
        page.wait_for_function('ratikka.metro.journey.mode==="ride"')
        click('pause','#underground')
        click('settings')
        page.locator('[data-tab=world]').click()
        assert not page.locator('#set-time,[data-do=now]').count(), 'Metro exposes the saved street clock'
        click('back')
        click('home')
        ready(page)
        assert page.evaluate('ratikka.saved') == saved
        click('continue','#menu')
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_selector('#load',state='hidden')
        clock, x, z = page.evaluate('[ratikka.game.clock, ratikka.game.walker.x, ratikka.game.walker.z]')
        assert 0 <= clock - saved['time'] < 3, (clock, saved['time'])
        assert abs(x-saved['point']['x']) < .1 and abs(z-saved['point']['z']) < .1
        click('pause','#hud')
        click('settings')
        page.locator('[data-tab=world]').click()
        assert page.is_visible('#set-time')
        click('back')
        click('home')
        ready(page)
        print('restored street save',profile,flush=True)

    snap('00-title',False)
    assert 'metro' in page.locator('#menu-title').inner_text().lower()
    changes = page.locator('#changes').bounding_box()
    assert changes['y'] + changes['height'] <= page.locator('#journeys').bounding_box()['y'] + 1, profile
    click('metro','#menu')
    snap('01-plan',False)
    choose('ride',0)
    snap('02-ride')
    click('camera','#underground')
    snap('03-exterior')
    click('camera','#underground')
    snap('04-cab')
    click('take','#underground')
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
    click('rate','#underground')
    click('rate','#underground')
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
    snap('07-moving')
    click('map','#underground')
    assert page.locator('.metro-schedule p').count()==len(stations)
    snap('08-stops',False)
    click('back')
    click('pause','#underground')
    now=page.evaluate('ratikka.metro.journey.clock')
    click('settings')
    snap('09-settings',False)
    page.keyboard.press('Escape')
    assert page.evaluate('ratikka.metro.journey.clock')==now
    click('metro')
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
    if links:
        for i,p in enumerate(links_expected):
            index=page.evaluate('id=>ratikka.subway.data.stations.findIndex(s=>s.id===id)',p['station'])
            click('metro','#menu')
            choose('walk',index)
            j='ratikka.metro.journey'
            page.evaluate("""id=>{
             const j=ratikka.metro.journey
             const [x,y,z]=j.station.entrances.find(e=>e.id===id).landing
             Object.assign(j.person,{x,y,z})
            }""",p['entrance'])
            click('metro-exit','#underground',f'[data-exit="{p["entrance"]}"]')
            page.wait_for_function('!ratikka.metro&&ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            page.wait_for_selector('#load',state='hidden')
            page.wait_for_selector('#enter-metro:visible')
            assert page.evaluate("""p=>{
             const w=ratikka.game.walker
             return Math.hypot(w.x-p.x,w.z-p.z)<.1&&Math.abs(w.y-p.y)<.2
            }""",p),p
            snap(f'link-{i}-street')
            if touch:
                page.tap('#enter-metro')
            else:
                page.keyboard.press('e')
            page.wait_for_function('ratikka.playing&&ratikka.metro?.journey.walking')
            assert page.evaluate(j+'.nearestExit().id')==p['entrance'],p
            assert page.evaluate(j+'.station.fi')==stations[index]
            snap(f'link-{i}-platform')
            if i == 0:
                check_street_save()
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
    parser.add_argument('--links',action='store_true')
    parser.add_argument('profiles',nargs='*')
    args=parser.parse_args()
    with serve(args.web.resolve()) as host, sync_playwright() if args.webkit else chromium() as runner:
        client=runner.webkit.launch(headless=True) if args.webkit else runner
        problems=[]
        for profile in args.profiles or PROFILES:
            problems.extend(exercise(client,host,profile,args.out,args.links,True))
        if args.webkit:
            client.close()
        assert not problems, problems
