"""Private exact 16-station app test. No fallback or fixture service accepted."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import math
from pathlib import Path
from browser import ROOT, OUT, chromium
from fleet_menu import ready
from metro_checkpoint import action, test_site
from metro_planner import launch_metro, select_metro

SLOT='ratikka.v1.session-east-trunk-preview'
WEST='2000103'
EAST='1000111'
STOP_ORDER=('2000103','2000102','2000101','1000119','1000118','1000101','1000102',
            '1000103','1000104','1000105','1000106','1000107','1000108','1000109',
            '1000110','1000111')
START='/?qa&metro-preview=east'

RIDE=r"""([hz,dir,stopAtSpeed])=>{
  const a=ratikka,{stage,metro:w}=a,j=w.journey
  const initial=j.station.id,run=j.train.run.id
  const doors=new Set(),stops=[],state=()=>{
    const f=j.train
    if(!f||f.stop===undefined)return
    if(f.doors>.94&&f.speed<.015){
      const id=j.station.id
      if(!doors.has(id)){doors.add(id);stops.push(id)}
    }
  }
  for(let n=0;n<75*60*hz;n++){
    state()
    if(j.train&&!j.train.path&&stopAtSpeed&&j.train.speed>7)break
    if(j.arrived)break
    j.advance(1/hz,{})
  }
  w.render(stage.display,1/hz,false)
  const gl=stage.display.getContext()
  if(gl.isContextLost()||gl.getError())throw Error('Live WebGL failed')
  a.subway?.update()
  return {initial,run,mode:j.mode,last:j.station.id,arrived:j.arrived,stops,
      next:j.train?.next,speed:j.train?.speed}
}"""
RESTORE=r"""()=>{
  window.eastReceipt=null
  const c=ratikka.subway,prior=c.restore.bind(c)
  c.restore=(...args)=>{
    const yes=prior(...args)
    if(yes){
      const j=ratikka.metro.journey
      window.eastReceipt={save:j.save(),pose:j.train?j.route.pose(j.train.s):undefined}
    }
    return yes
  }
}"""


def boot(page,base):
    page.goto(base+START,wait_until='domcontentloaded')
    ready(page)
    # App startup completes before the optional Metro client import.
    page.wait_for_function('!!ratikka.subway')
    # This assertion is deliberately not relaxed while a pack isn't qualified.
    assert page.evaluate('ratikka.subway?.data.stations.length')==16,'exact east pack was not approved by the app'
    assert page.evaluate('!!ratikka.stage.city.east'), 'verified station atlas did not load'


def checkpoint(page):
    return page.evaluate('k=>JSON.parse(localStorage.getItem(k))',SLOT)


def compare_resume(page,expected,position):
    page.wait_for_function('!!ratikka.subway')
    page.evaluate(RESTORE)
    action(page,'continue')
    page.wait_for_function('window.eastReceipt&&ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
    got=page.evaluate('window.eastReceipt')
    assert all(got['save'][k]==expected[k] for k in ['direction','station','time','train']),got
    assert math.dist([position[k] for k in ['x','y','z']],[got['pose'][k] for k in ['x','y','z']])<.025
    return got


def freeze_motion(page):
    page.evaluate('() => {window.normalEastFrame=ratikka.frame.bind(ratikka);ratikka.frame=()=>{}}')

def restore_motion(page):
    page.evaluate('ratikka.frame=window.normalEastFrame')

def exercise(client,base,line,direction,hz):
    touch=hz==60
    p=client.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                      has_touch=touch,is_mobile=touch)
    errors=[];notes=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda e:notes.append(e.text) if e.type in ['error','warning'] else None)
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
    p.set_default_timeout(30000)
    boot(p,base)
    legacy=p.evaluate('localStorage.getItem("ratikka.v1.session")')
    select_metro(p,'ride',15 if direction else 0,direction,line,touch=touch)
    launch_metro(p,'ride',line,touch=touch)
    freeze_motion(p)
    moving=p.evaluate(RIDE,[hz,direction,True])
    assert moving['initial']==(EAST if direction else WEST) and moving['speed']>7,moving
    position=p.evaluate('()=>{const j=ratikka.metro.journey;return j.route.pose(j.train.s)}')
    action(p,'pause')
    saved=checkpoint(p)
    assert saved['train']['runId']==moving['run']
    restore_motion(p)
    action(p,'home')
    try:
        ready(p)
    except Exception:
        state=p.evaluate('() => ({screen:ratikka.pages.type,mode:ratikka.game.mode,loading:ratikka.loading,current:ratikka.metro?.journey.station.id})')
        print(json.dumps(dict(line=line,direction=direction,hz=hz,phase='home',errors=errors,notes=notes,
             loading=p.locator('#load').inner_text(),state=state)),flush=True)
        raise
    assert checkpoint(p)==saved
    compare_resume(p,saved,position)
    action(p,'pause')
    saved=checkpoint(p)
    position=p.evaluate('()=>{const j=ratikka.metro.journey;return j.route.pose(j.train.s)}')
    p.reload(wait_until='domcontentloaded')
    ready(p)
    freeze_motion(p)
    compare_resume(p,saved,position)
    end=p.evaluate(RIDE,[hz,direction,False])
    expected=WEST if direction else EAST
    assert end['last']==expected and end['mode']=='walk' and end['arrived'],end
    expected_stops=STOP_ORDER[::-1] if direction else STOP_ORDER
    assert tuple(moving['stops']+end['stops'])==expected_stops,(moving,end)
    assert p.evaluate('localStorage.getItem("ratikka.v1.session")')==legacy,'normal save was changed'
    # Station fork movements must not become a player route/access target.
    assert not p.evaluate('!!ratikka.metro.journey.train?.path')
    assert not errors,errors
    out=OUT/'metro-east-exact';out.mkdir(parents=True,exist_ok=True)
    p.screenshot(path=out/f'{line}-{direction}-{hz}-terminal.png')
    print(json.dumps(dict(line=line,direction=direction,hz=hz,moving=moving,terminal=end)),flush=True)
    p.close()


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path,help='private city with final gated app archive')
    parser.add_argument('metro_sha',help='approved exact playable metro-east-preview.rc SHA')
    parser.add_argument('--line',choices=['M1','M2'])
    parser.add_argument('--direction',choices=[0,1],type=int)
    parser.add_argument('--hz',choices=[15,60],type=int)
    args=parser.parse_args()
    pack=args.city/'metro-east-preview.rc'
    assert sha256(pack.read_bytes()).hexdigest()==args.metro_sha,'wrong playable artifact'
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(args.city)
        for hz in ([args.hz] if args.hz else [15,60]):
            for line in ([args.line] if args.line else ['M1','M2']):
                for direction in ([args.direction] if args.direction is not None else [0,1]):
                    exercise(c,base,line,direction,hz)

if __name__=='__main__':
    main()
