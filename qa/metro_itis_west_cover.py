"""Exact native witness for the western Itäkeskus passenger approach, not the sealed east branches."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from browser import ROOT, OUT, chromium
from fleet_menu import ready
from metro_checkpoint import test_site
from metro_east_live import freeze_motion
from metro_planner import launch_metro, select_metro

INSPECT=r"""([target,baseline])=>{
  const {metro:w,stage:a}=ratikka,g=a.city.eastTrack.group.getObjectByName('Itäkeskus western cover · fitted public route')
  if(!g)throw Error('Missing local renderer-only shell')
  const j=w.journey,r=j.route
  if(j.mode==='drive'&&j.train.stop===0&&j.train.doors>.01&&!j.toggleDoors())
    throw Error('Could not close the cab doors')
  for(let n=0;n<11000&&j.train.s<target;n++)j.advance(1/60,{power:1})
  if(Math.abs(j.train.s-target)>.5)throw Error('Did not drive to the receipt: '+[target,j.train.s])
  const counts={metro:0,street:0},rails={metro:0,street:0},shoulders={metro:0,street:0}
  const track=[]
  for(const item of a.city.eastTrack.group.children)if(item.isMesh&&item.name.startsWith('Metro rails')){
    track.push([item,item.onBeforeRender]);item.onBeforeRender=(renderer,scene)=>{
      if(scene===w.scene)rails.metro++
      if(scene===a.scene)rails.street++
    }
  }
  const parent=g.parent
  if(baseline)g.removeFromParent()
  g.traverse(o=>{
    if(!o.isMesh)return
    o.onBeforeRender=(renderer,scene)=>{
      const pass=o.name==='Itis west measured shoulder returns'?shoulders:counts
      if(scene===w.scene)pass.metro++
      if(scene===a.scene)pass.street++
    }
  })
  try{w.render(a.display,0,true)}
  finally{
    if(baseline)parent.add(g)
    for(const [item,fn] of track)item.onBeforeRender=fn
    g.traverse(o=>{if(o.isMesh)o.onBeforeRender=()=>{}})
  }
  const gl=a.display.getContext()
  if(gl.isContextLost()||gl.getError())throw Error('Display failure')
  return {mode:j.mode,s:j.train.s,at:j.clock,counts,rails,shoulders,view:w.view,camera:{p:w.camera.position.toArray(),r:w.camera.rotation.toArray()},
    rail:r.pose(j.train.s)}
}"""

def boot(browser,base,tier,mode='drive'):
    p=browser.new_page(viewport=dict(width=1320,height=820))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%tier)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(base+'/?qa&metro-preview=east'+('&metro-cab=practice' if mode=='drive' else ''),wait_until='domcontentloaded')
    ready(p);p.wait_for_function('ratikka.subway?.service.stations.length===16')
    assert p.evaluate('ratikka.subway.service.eastCabPractice')==(mode=='drive')
    assert (p.evaluate('ratikka.subway.service.tapiola?.duties.length')==876)==(mode=='ride')
    select_metro(p,mode,15,1,'M1')
    freeze_motion(p)
    launch_metro(p,mode,'M1')
    return p,errors

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--require-trench',action='store_true')
    parser.add_argument('--require-formation',action='store_true')
    opt=parser.parse_args()
    assert sha256((opt.city/'metro-east-preview.rc').read_bytes()).hexdigest()=='7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54'
    assert sha256((opt.city/'itis-lining-study.rc').read_bytes()).hexdigest()=='99c2d6e22c16f953d8b0b9aecc1a438f714cb241392af8a8f1f8aa191e447f0b'
    receipt=None
    exact_shoulder=int(opt.require_formation)
    if opt.require_formation:
        assert sha256((opt.city/'itis-west-formation-view.rc').read_bytes()).hexdigest()=='9acb87c3dbf56583098752a3721cecadd1204de5508bb79bcf93f4138718297c'
    if opt.require_trench or opt.require_formation:
        raw=(opt.city/'itis-west-trench-study.rc').read_bytes()
        assert sha256(raw).hexdigest()=='7b2f1381c8e7b7957345dfdc5d08221a973f9431441465d019e4edd45117ecf1'
        receipt=json.loads(raw)['tiles']
    out=OUT/('metro-itis-west-with-trench' if receipt else 'metro-itis-west-cover')
    out.mkdir(parents=True,exist_ok=True)
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(opt.city)
        for tier in [2,0]:
            p,errors=boot(c,base,tier)
            for s in [127.123,175.0,230.0,249.0,280.0]:
                if s<=175:
                    old=p.evaluate(INSPECT,[s,True])
                    assert old['counts']==dict(metro=0,street=0),old
                    p.screenshot(path=out/f'{tier}-{int(s)}-before.png')
                new=p.evaluate(INSPECT,[s,False])
                assert sum(new['shoulders'].values())<=1,new
                if s<=175:
                    assert old['camera']==new['camera'] and old['s']==new['s'],(old,new)
                if s<230:
                    assert new['counts']==dict(metro=4,street=0),new
                    assert new['shoulders']==dict(metro=exact_shoulder,street=0),new
                if s>=249:
                    assert not new['counts']['metro'] and not new['rails']['metro'] and new['rails']['street']>0 and not p.evaluate('ratikka.stage.display.getContext().isContextLost()'),new
                if receipt and s==249:
                    p.wait_for_function("""expected=>{
                      const a=ratikka,{stage,metro}=a;
                      const scene=stage.city.ground.tiles;
                      metro.render(stage.display,0,true);
                      return Object.entries(expected).every(([key,part])=>{
                        const tile=scene.get(key);
                        if(!tile?.fineTerrain||!part.rows.every(([i,,low])=>tile.h[i]===low))return false;
                        const mesh=stage.city.layers.terrain.getObjectByName('maa '+key);
                        return mesh?.geometry?.attributes?.position?.count>=193*193;
                      });
                    }""",arg=receipt)
                    new['actualFineTerrain']=sorted(receipt)
                p.screenshot(path=out/f'{tier}-{int(s)}-after.png')
                print(json.dumps(dict(tier=tier,sample=s,**new)),flush=True)
            assert not errors,errors[:6]
            p.close()
        p,errors=boot(c,base,2,'ride')
        native=p.evaluate(INSPECT,[175,False])
        assert native['counts']==dict(metro=4,street=0) and native['mode']=='ride' and not errors,native
        assert native['shoulders']==dict(metro=exact_shoulder,street=0),native
        print(json.dumps(dict(scheduled=native)),flush=True)
        p.close()
        for option,expected in [('&metro-cab=practice',12),('&metro-preview=tapiola',13)]:
            p=c.new_page(viewport=dict(width=1320,height=820))
            requests=[]
            p.on('request',lambda r:requests.append(r.url))
            p.goto(base+'/?qa'+option,wait_until='domcontentloaded')
            ready(p)
            p.wait_for_function('!!ratikka.subway')
            status=p.evaluate("""()=>{
              const {stage,subway}=ratikka
              return {size:subway.service.stations.length,east:!!stage.city.eastTrack,cab:subway.service.eastCabPractice}
            }""")
            assert status==dict(size=expected,east=False,cab=False),status
            assert not any('/metro-east-preview.rc' in r or '/itis-lining-study.rc' in r or '/itis-west-trench-study.rc' in r or '/itis-west-formation-view.rc' in r for r in requests)
            print(json.dumps(dict(refusal=option,**status)),flush=True)
            p.close()
