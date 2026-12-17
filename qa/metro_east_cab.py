"""Private 16-stop cab practice through the real planner, MetroClient and renderer."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from browser import ROOT, OUT, chromium
from fleet_menu import ready
from metro_checkpoint import action, test_site
from metro_east_live import RESTORE, freeze_motion, restore_motion
from metro_planner import launch_metro, select_metro

SLOT='ratikka.v1.session-east-trunk-cab-practice'
RIDE='ratikka.v1.session-east-trunk-preview'

REPLAY=r"""([hz,dir,stopAtSpeed,delayed])=>{
  const a=ratikka,{stage,metro:w}=a,j=w.journey
  const all=15,r=j.route, run=j.train.run
  const report={stops:[],holds:0,advanced:0,gap:null}
  const tick=1/hz
  const da=hz===15?[.33,tick,1/60,.22]:[tick]
  const train=()=>j.train
  const pause=(n,controls)=>{for(let k=0;k<n;k++){j.advance(.33,controls);if(k%15===0)audit()}}
  function audit(){
    const f=train()
    if(f.path||f.fitTail||f.run!==run||f.s>r.stops[all].s+.001)throw Error('Not a passenger cab')
    for(const x of j.frames(dir)){
      const d=Math.abs(x.s-f.s)
      if(x.run===run||d>650)continue
      if(d<88.20)throw Error('Train overlap '+JSON.stringify([d,j.clock,run.id,x.run.id]))
      report.gap=Math.min(report.gap??Infinity,d-88.22)
    }
  }
  function stop(){
    w.render(stage.display,1/hz,false)
    const gl=stage.display.getContext()
    if(gl.isContextLost()||gl.getError())throw Error('Live WebGL failed')
    a.subway?.update()
    return {snapshot:j.save(),pose:r.pose(train().s),...report}
  }
  if(stopAtSpeed&&delayed)pause(1100,{power:1})
  if(train().stop!==undefined&&!j.toggleDoors())throw Error('Can not close doors')
  let i=train().stop===undefined?train().next:Math.min(train().stop+1,all)
  for(;i<=all;i++){
    const target=r.stops[i].s,old=train().s
    let stall=false
    for(let k=0;k<26000;k++){
      const f=train()
      if(f.stop===i)break
      if(stopAtSpeed&&f.stop===undefined&&f.speed>7){
        report.holds=j.save().holds?.filter(h=>h.runId!==run.id).length??0
        return stop()
      }
      const dt=da[k%da.length],dist=target-f.s,s=f.speed,v=s+1.12*dt
      const brakes=dist<285&&s>11||dist<=(s*s+v*v)/5+(s+v)*dt/4+1
      if(dist<-10)throw Error('Missed '+'#'+i+' at '+dist)
      if(delayed&&!stall&&i===all-1&&f.s>=old+520&&dist>350){
        stall=true
        pause(660,{emergency:true})
        const at=train().s
        pause(25,{brake:1})
        if(train().speed!==0||train().s!==at||j.toggleDoors())throw Error('Stopped in the tunnel')
      }else j.advance(dt,brakes?{brake:1}:{power:1})
      if(k%11===0)audit()
      report.advanced++
    }
    const f=train()
    if(f.stop!==i||f.speed!==0||f.doors!==0||!j.toggleDoors())
      throw Error('Bad manual stop '+JSON.stringify([i,f.stop,f.speed,f.doors,target-f.s]))
    pause(8,{power:1})
    if(f.doors!==1||j.station.id!==r.stops[i].station)throw Error('Failed to dock '+i)
    const side=r.stops[i].side
    report.stops.push({id:j.station.id,side,offset:f.s-target})
    if(i===all)return stop()
    if(!j.toggleDoors())throw Error('Doors would not close '+i)
  }
  throw Error('Did not arrive')
}"""

def exercise(browser,base,line,direction,hz,*,production=False):
    touch=hz==60
    p=browser.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                       has_touch=touch,is_mobile=touch)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
    p.set_default_timeout(30000)
    p.goto(base+('/?qa' if production else '/?qa&metro-preview=east&metro-cab=practice'),wait_until='domcontentloaded')
    ready(p)
    def wait_menu():
        p.wait_for_function('!!ratikka.subway')
        assert p.evaluate('ratikka.subway.service.eastCabPractice') is not production
    wait_menu()
    assert p.evaluate('ratikka.subway.data.stations.length')==16
    baseline=p.evaluate('k=>Object.fromEntries(k.map(i=>[i,localStorage.getItem(i)]))',[
        'ratikka.v1.session',RIDE,'ratikka.v1.session-east-trunk','ratikka.v1.session-tapiola-preview','ratikka.v1.session-tapiola-cab-practice'])
    select_metro(p,'drive',15 if direction else 0,direction,line,touch=touch)
    if production:
        assert p.locator('#heading').inner_text()=='Metro Cab Practice'
        assert 'Start cab practice' in p.inner_text('#screen [data-do=launch]')
        assert 'no depot movements' in p.inner_text('.plan').lower()
    else:
        assert 'private cab practice: passenger platforms only' in p.inner_text('.plan').lower()
    out=OUT/'metro-east-cab';out.mkdir(parents=True,exist_ok=True)
    tag=f'{line}-{direction}-{hz}'
    p.screenshot(path=out/f'{tag}-planner.png')
    launch_metro(p,'drive',line,touch=touch)
    assert p.evaluate('ratikka.metro.journey.service.eastCabPractice===true')
    freeze_motion(p)
    moving=p.evaluate(REPLAY,[hz,direction,True,touch])
    assert moving['snapshot']['station']==('1000111' if direction else '2000103')
    assert moving['snapshot']['train']['speed']>7
    if touch:assert moving['holds']>0,moving
    action(p,'pause')
    saved=p.evaluate('s=>JSON.parse(localStorage.getItem(s))',SLOT)
    if production and saved:saved=saved.get('session',saved)
    assert saved==moving['snapshot']
    restore_motion(p)
    action(p,'home')
    ready(p)
    wait_menu()
    freeze_motion(p)
    compare(p,saved,moving['pose'],production=production)
    action(p,'pause')
    p.reload(wait_until='domcontentloaded')
    ready(p)
    wait_menu()
    freeze_motion(p)
    compare(p,saved,moving['pose'],production=production)
    end=p.evaluate(REPLAY,[hz,direction,False,touch])
    assert len(end['stops'])==15,end
    for id in ('1000110','1000109'):
        assert next(row for row in end['stops'] if row['id']==id)['side']=='left'
    if not direction:assert end['stops'][-1]['side']=='right'
    assert end['snapshot']['station']==('2000103' if direction else '1000111')
    assert end['snapshot']['train']['doors']==1
    p.screenshot(path=out/f'{tag}-cab.png')
    terminal=p.evaluate("""()=>{
      const a=ratikka,j=a.metro.journey,f=j.train,before=j.save()
      a.subway.action('reverse')
      for(let k=0;k<180;k++)j.advance(.33,{power:1})
      if(f.speed!==0||f.s!==before.train.s||j.direction!==before.direction)throw Error('Cab reversed or left passenger platform')
      return j.route.stops[f.stop].side
    }""")
    p.keyboard.press('e')
    p.wait_for_function('ratikka.metro.journey.walking')
    foot=p.evaluate("""()=>{
      const a=ratikka,j=a.metro.journey
      return {id:j.station.id,deck:j.direction,xyz:[j.person.x,j.person.y,j.person.z],boarding:j.canBoard(),
        onDeck:j.station.id==='1000111'?a.metro.east.platform(j.station.id,j.direction,[j.person.x,j.person.y,j.person.z]):true,
        otherDeck:j.station.id==='1000111'?a.metro.east.platform(j.station.id,1-j.direction,[j.person.x,j.person.y,j.person.z]):false}
    }""")
    assert foot['id']==end['snapshot']['station'] and foot['onDeck'] and not foot['otherDeck'] and not foot['boarding'],foot
    assert foot['deck']==direction
    assert p.evaluate('k=>Object.fromEntries(k.map(i=>[i,localStorage.getItem(i)]))',list(baseline))==baseline
    assert not errors,errors[:6]
    print(json.dumps(dict(line=line,direction=direction,hz=hz,terminal=terminal,foot=foot,report=end)),flush=True)
    p.close()

def compare(page,save,pose,*,production=False):
    page.evaluate(RESTORE)
    if production:
        page.locator('#menu button:is([data-do=continue-cab],[data-do=continue-practice])').click()
    else:
        action(page,'continue')
    page.wait_for_function('window.eastReceipt&&ratikka.playing&&ratikka.metro?.journey.mode==="drive"')
    got=page.evaluate('window.eastReceipt')
    assert got=={'save':save,'pose':pose},got

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--line',choices=['M1','M2'])
    parser.add_argument('--direction',choices=[0,1],type=int)
    parser.add_argument('--hz',choices=[15,60],type=int)
    opt=parser.parse_args()
    assert sha256((opt.city/'metro-east-preview.rc').read_bytes()).hexdigest()=='7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54'
    assert sha256((opt.city/'itis-lining-study.rc').read_bytes()).hexdigest()=='99c2d6e22c16f953d8b0b9aecc1a438f714cb241392af8a8f1f8aa191e447f0b'
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(opt.city)
        for hz in ([opt.hz] if opt.hz else [15,60]):
            for line in ([opt.line] if opt.line else ['M1','M2']):
                for direction in ([opt.direction] if opt.direction is not None else [0,1]):
                    exercise(c,base,line,direction,hz)
