"""Use real game menu controls to change exits and walk to the chosen street."""
from pathlib import Path
import argparse
from browser import ROOT, chromium, serve
from fleet_menu import ready
from metro_client import CONTROL

def run(browser, url, pairs, out, width, height, hz):
    touch=width<600
    page=browser.new_page(viewport=dict(width=width,height=height),is_mobile=touch,has_touch=touch)
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(url+'/?qa',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('!!ratikka.subway')
    page.evaluate("""hz=>{
      const a=ratikka,c=a.subway
      const step=c.frame.bind(c)
      c.frame=()=>{}
      const emerge=a.stage.emerge.bind(a.stage)
      a.stage.emerge=start=>{window.emerged=start;return emerge(start)}
      window.draw=()=>step(performance.now()+300000,0)
      window.travel=goal=>{
        const w=a.metro,j=w.journey
        if(!j.access)return false
        const k=j.access,h=k.route.hall,dt=1/hz
        for(let ticks=0;ticks<240*hz&&!k.reached;ticks++){
          if(goal==='hall'&&k.s>(h.start+h.end)/2)break
          const {x,z}=j.person
          j.advance(dt,{forward:1})
          c.stepAccess(x,z)
          if(!a.metro)break
        }
        if(a.metro)draw()
        return [k.entrance,k.reached,k.atExitChoice]
      }
      window.pose=()=>{
         const j=a.metro.journey,k=j.access,p=j.person
         return [p.x,p.y,p.z,p.bearing,p.pitch,k.offset,k.speed,k.tilt,j.clock]
      }
    }""",hz)
    out.mkdir(exist_ok=True,parents=True)
    for source,dest in pairs:
        uid=f'{width}-{source}-{dest}'
        def snap(key):page.screenshot(path=out/f'{uid}-{key}.png',animations='disabled')
        def press(selector):
            q=page.locator(selector)
            if touch:q.tap()
            else:q.click()
        src,goal=page.evaluate("""async ids=>{
          const a=ratikka,points=ids.map(id=>a.subway.points.find(e=>e.entrance===id))
          const e=points[0]
          window.emerged=null
          await a.start({mode:'walk',key:e.key,time:43200,
            point:{...e,x:e.x+2*Math.sin(e.bearing),z:e.z-2*Math.cos(e.bearing),bearing:e.bearing+Math.PI}})
          return points
        }""",[source,dest])
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        page.wait_for_function("document.getElementById('load').hidden")
        page.keyboard.down('w')
        page.wait_for_function('!!ratikka.metro?.journey.access')
        page.keyboard.up('w')
        assert page.evaluate("window.travel('hall')")==[source,None,True]
        before=page.evaluate('pose()')
        snap('hall')
        assert not page.evaluate(CONTROL)
        if touch:press('[data-do="hall-choices"]')
        else:page.keyboard.press('r')
        page.locator('.hall-exits button').first.wait_for()
        snap('choose')
        assert page.locator('.hall-exits button').count()==(4 if src['station']=='1000106' else 1)
        assert not page.locator(f'.hall-exits button[data-exit="{source}"]').count()
        assert page.evaluate("""()=>{
          const btn=document.querySelector('.hall-exits button')
          return getComputedStyle(btn).color===getComputedStyle(btn.querySelector('small')).color
        }""")
        press(f'.hall-exits button[data-exit="{dest}"]')
        assert page.evaluate('pose()')==before
        assert page.evaluate('ratikka.metro.journey.access.entrance')==dest
        assert page.locator('#metro-route').text_content().startswith('Exit '+goal['label'])
        page.evaluate('draw()')
        snap('switched')
        assert not page.evaluate(CONTROL)
        page.evaluate('ratikka.metro.journey.person.bearing+=Math.PI')
        result=page.evaluate("window.travel('street')")
        assert result[0]==dest and result[1]=='street',result
        page.wait_for_function("""()=>{
          if(ratikka.metro)draw()
          return !ratikka.metro&&ratikka.playing&&ratikka.game.walking
        }""")
        arrived=page.evaluate('window.emerged')
        assert arrived['key']==goal['key'],arrived
        assert all(abs(arrived['point'][key]-goal[key])<.001 for key in ('x','y','z'))
        assert not errors,errors[:4]
        snap('street')
        print(uid,hz,'PASS',flush=True)
    page.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,default=ROOT/'.local'/'hall-routes')
    args=parser.parse_args()
    a,b='n4435014124','n2246154380'  # University
    east_a,east_b,east_e='n12045265830','n12045265841','n249348934'  # Sörnäinen
    with serve(ROOT/'web') as url,chromium() as browser:
        for x,y,hz in [(1280,800,15),(390,844,60),(320,568,15)]:
            extra=(east_a,east_e) if x>600 else (east_e,east_b)
            run(browser,url,[(a,b),(b,a),extra],args.out,x,y,hz)
