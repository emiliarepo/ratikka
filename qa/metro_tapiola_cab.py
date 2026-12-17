"""Exercise the actual local route picker, delayed Drive, and reload/Continue."""
import argparse
from base64 import b64decode
from pathlib import Path

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready
from metro_planner import launch_metro, select_metro

SAVE='ratikka.v1.session-tapiola-cab-practice'
DRIVE="""async ([d,hold])=>{
  const a=ratikka,j=a.metro.journey,origin=j.index(),target=origin+1
  const stop=j.route.stops[target].s,old=j.train.run.id,start=j.train.s
  let min=Infinity,checked=0
  function nearby(){
    for(const other of j.frames(j.direction)){
      if(other.run.id===old||Math.abs(other.s-j.train.s)>600)continue
      min=Math.min(min,Math.abs(other.s-j.train.s));checked++
    }
  }
  if(j.train.doors===1){
    if(hold)for(let k=0;k<1320;k++){j.advance(.33,{power:1});if(k%15===0)nearby()}
    if(j.train.s!==start||!j.toggleDoors())throw Error('Could not shut cab doors')
  }
  for(let k=0;k<12000;k++){
    const f=j.train
    if(d?(f.s>start+630):(f.stop===target))break
    const dt=1/60,r=stop-f.s,v=f.speed,next=Math.min(j.route.limit(f.s),v+1.12*dt)
    const brake=r<290&&v>11||r<=(v*v+next*next)/(2*2*1.25)+(v+next)*dt/4+1
    j.advance(dt,brake?{brake:1}:{power:1})
    if(k%12===0)nearby()
  }
  if((d&&j.train.s-start<630)||j.train.run.id!==old||min<88.20||(!d&&j.train.stop!==target))
    throw Error('Manual arrival/traffic failed')
  if(!d){
    if(j.train.doors||!j.toggleDoors())throw Error('Manual doors did not operate')
    a.metro.render(a.stage.display,1/60,false)
  }
  a.save()
  const s=j.save()
  return {s,checked,min,pixels:document.querySelector('#world').toDataURL().split(',')[1]}
}"""

def check(pack, url, browser, touch):
    out=OUT/f'tapiola-cab-{"touch" if touch else "desktop"}'
    out.mkdir(parents=True,exist_ok=True)
    for west,line in ((True,'M2'),(False,'M1')):
        page=browser.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1320,height=820),
                              has_touch=touch,is_mobile=touch)
        page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
        page.route('**/city/metro-tapiola-preview.rc',lambda route:route.fulfill(path=pack))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url+'/?qa&metro-preview=tapiola&metro-cab=practice',wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.subway?.service.tapiolaCabPractice')
        original=page.evaluate("localStorage.getItem('ratikka.v1.session')")
        separate=page.evaluate("localStorage.getItem('ratikka.v1.session-tapiola-preview')")
        select_metro(page,'drive',1 if west else 0,int(west),line,touch=touch)
        assert 'no depot movements' in page.inner_text('.plan')
        page.screenshot(path=out/f'{line}-plan.png')
        launch_metro(page,'drive',line,touch=touch)
        page.evaluate('ratikka.frame=()=>{}')
        initial=page.evaluate('ratikka.metro.journey.station.id')
        assert initial==('2000102' if west else '2000103')
        report=page.evaluate(DRIVE,[not west,west])
        assert report['s']['station']=='2000103'
        (out/f'{line}-cab.png').write_bytes(b64decode(report.pop('pixels')))
        before=page.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',SAVE)
        assert before==report['s']
        if west:
            assert any(row['runId']!=before['train']['runId'] for row in before.get('holds',[])),before
        # Pause on reload so Continue's state can be checked before the
        # next timed input. No browser storage copying or synthetic route.
        page.reload(wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.subway?.service.tapiolaCabPractice')
        page.evaluate('ratikka.frame=()=>{}')
        button=page.locator('#menu [data-do=continue]')
        button.tap() if touch else button.click()
        page.wait_for_function('ratikka.playing&&ratikka.metro?.journey.mode==="drive"')
        after=page.evaluate('ratikka.metro.journey.save()')
        assert after==before,(before,after)
        if not west:
            end=page.evaluate(DRIVE,[False,False])
            assert end['s']['station']=='2000102'
            (out/f'{line}-aalto.png').write_bytes(b64decode(end['pixels']))
        assert page.evaluate("localStorage.getItem('ratikka.v1.session')")==original
        assert page.evaluate("localStorage.getItem('ratikka.v1.session-tapiola-preview')")==separate
        assert not errors,errors[:6]
        print('native cab',line,'touch',touch,'Continue exact',
              'close observations',report['checked'],'gap',report['min'],flush=True)
        page.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pack',type=Path,required=True)
    parser.add_argument('--touch',action='store_true')
    args=parser.parse_args()
    with serve(ROOT/'web') as host,chromium() as browser:
        check(args.pack,host,browser,args.touch)
