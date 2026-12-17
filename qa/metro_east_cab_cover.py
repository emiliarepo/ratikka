"""Prove the Itäkeskus cab renders the already-approved rail/shell groups."""
import argparse
from pathlib import Path
import json
from hashlib import sha256

from browser import ROOT, OUT, chromium
from fleet_menu import ready
from metro_checkpoint import test_site
from metro_east_cab import REPLAY
from metro_east_live import freeze_motion
from metro_planner import launch_metro, select_metro

INSPECT=r"""()=>{
  const {metro:w,stage:a}=ratikka, city=a.city
  const fixtures=[city.eastTrack.group,city.eastLining.group]
  const count=[{street:0,metro:0},{street:0,metro:0}],resets=[]
  const original=fixtures.map(g=>g.parent)
  for(const [k,g] of fixtures.entries())g.traverse(item=>{
    if(!item.isMesh)return
    const saved=item.onBeforeRender
    item.onBeforeRender=function(renderer,scene,camera,geometry,material,groups){
      if(scene===w.scene)count[k].metro++
      if(scene===a.scene)count[k].street++
      saved.call(this,renderer,scene,camera,geometry,material,groups)
    }
    resets.push(()=>{item.onBeforeRender=saved})
  })
  try{w.render(a.display,1/60,false)}
  finally{for(const restore of resets)restore()}
  const eye=w.camera.position
  return {count,returned:fixtures.every((g,i)=>g.parent===original[i]), eye:[eye.x,eye.y,eye.z],
    position:w.journey.train.s,station:w.journey.station.id,deck:w.journey.direction,view:w.view}
}"""

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--negative',action='store_true')
    opt=parser.parse_args()
    assert sha256((opt.city/'metro-east-preview.rc').read_bytes()).hexdigest()=='7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54'
    assert sha256((opt.city/'itis-lining-study.rc').read_bytes()).hexdigest()=='99c2d6e22c16f953d8b0b9aecc1a438f714cb241392af8a8f1f8aa191e447f0b'
    cup='baseline' if opt.negative else 'fixed'
    out=OUT/'metro-east-cab-cover';out.mkdir(parents=True,exist_ok=True)
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(opt.city)
        p=c.new_page(viewport=dict(width=1320,height=820))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
        p.goto(base+'/?qa&metro-preview=east&metro-cab=practice',wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.service.eastCabPractice===true')
        select_metro(p,'drive',14,0,'M1')
        freeze_motion(p)
        launch_metro(p,'drive','M1')
        # Native approach at Siilitie, then actually drive into Itäkeskus.
        p.evaluate(REPLAY,[15,0,False,False])
        case=p.evaluate(INSPECT)
        assert case['station']=='1000111' and case['deck']==0 and case['view']=='cab'
        assert case['returned'] and all(row['street']==0 for row in case['count']),case
        if opt.negative:assert all(row['metro']==0 for row in case['count']),case
        else:assert all(row['metro']>0 for row in case['count']),case
        p.screenshot(path=out/(cup+'.png'))
        print(json.dumps(case),flush=True)
        p.close()
        p=c.new_page(viewport=dict(width=1320,height=820))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
        p.goto(base+'/?qa&metro-preview=east&metro-cab=practice',wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.service.eastCabPractice===true')
        select_metro(p,'drive',12,0,'M1')
        freeze_motion(p)
        launch_metro(p,'drive','M1')
        p.evaluate(r"""()=>{
          const a=ratikka,{stage,metro:w}=a,j=w.journey,s=j.train.s
          const state=stage.metro.directions[0].corridorSections
          const bridge=state.find(p=>p.kind==='bridge'&&p.fromS>s+90&&p.toS-p.fromS>=25)
          if(!bridge||!j.toggleDoors())throw Error('Missing open bridge and cab')
          const target=(bridge.fromS+bridge.toS)/2-42
          for(let k=0;k<2000&&j.train.s<target;k++)j.advance(.17,{power:1})
          if(j.train.s<target||j.train.s>target+4)throw Error('Did not drive into the open track')
        }""")
        const_open=p.evaluate(INSPECT)
        assert const_open['returned'] and const_open['count'][0]['metro']==0 and const_open['count'][0]['street']>0,const_open
        print(json.dumps(dict(openTrack=const_open)),flush=True)
