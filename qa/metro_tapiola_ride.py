"""Normal player menu → private scheduled Tapiola service, on real Chromium."""
import argparse
from base64 import b64decode
from pathlib import Path

from browser import ROOT, OUT, chromium, serve
from fleet_menu import ready
from metro_planner import launch_metro, select_metro

TRAVERSE = """async ([hz,minutes,direction])=>{
  const a=ratikka,s=a.subway,w=a.metro,j=w.journey
  const initial=j.station.id,initialRun=j.train.run.id,start=j.clock
  const pixels=()=>document.querySelector('#world').toDataURL().split(',')[1]
  function paint(){
    w.render(a.stage.display,1/hz,false)
    if(a.stage.gl.isContextLost()||a.stage.gl.getError())throw Error('Failed to draw real game')
    return pixels()
  }
  const route=paint()
  const finish=direction===1?j.train.run.calls.at(-1).depart+j.train.offset:j.train.run.calls[1].arrive+j.train.offset+3
  for(let n=0;j.clock<finish&&n<60*minutes*hz;n++)j.advance(1/hz,{})
  const station=paint()
  return {initial,initialRun,start,end:j.clock,role:j.mode,last:j.station.id,route,station}
}"""

def exercise(pack,url,browser,quality):
    out=OUT/f'tapiola-ride-{quality}'
    out.mkdir(parents=True,exist_ok=True)
    page=browser.new_page(viewport=dict(width=1320,height=820))
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/city/metro-tapiola-preview.rc',lambda route:route.fulfill(path=pack))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%quality)
    page.goto(url+'/?qa&metro-preview=tapiola',wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('ratikka.subway?.service.tapiola?.duties.length===876')
    assert page.evaluate('ratikka.subway.data.stations.length')==13
    select_metro(page,'ride',1,1,'M2')
    page.screenshot(path=out/'01-plan.png')
    launch_metro(page,'ride','M2')
    page.evaluate('ratikka.frame=()=>{}')
    trip=page.evaluate(TRAVERSE,[15,4,1])
    assert trip['initial']=='2000102' and trip['last']=='2000103' and trip['role']=='walk',trip
    for area in ('route','station'):
        (out/f'02-m2-{area}.png').write_bytes(b64decode(trip.pop(area)))
    print('M2 portal-less platform arrival',trip,flush=True)
    # Intercept no synthetic data beyond the pack. Walking/board inputs
    # run through the same MetroJourney and show the actual stopped car.
    result=page.evaluate("""()=>{
      const a=ratikka,w=a.metro,j=w.journey
      if(!j.wait(0)||!j.canBoard()||!j.board())throw Error('The eastbound train could not board')
      const boarded=j.save(),pack=a.subway.data.experimental,writes=localStorage.getItem('ratikka.v1.session')
      a.save()
      const valid=localStorage.getItem('ratikka.v1.session')===writes&&
        JSON.parse(localStorage.getItem('ratikka.v1.session-tapiola-preview')).train.runId===boarded.train.runId
      w.render(a.stage.display,1/60,false)
      return {id:boarded.train.runId,pack,valid,platform:j.station.id,pixels:document.querySelector('#world').toDataURL().split(',')[1]}
    }""")
    assert result['valid'] and result['platform']=='2000103'
    (out/'03-board.png').write_bytes(b64decode(result.pop('pixels')))
    print('platform boarding/checkpoint',result,flush=True)
    trip=page.evaluate(TRAVERSE,[60,4,0])
    assert trip['initial']=='2000103' and trip['last']=='2000102' and trip['role']=='ride',trip
    for area in ('route','station'):
        (out/f'04-east-{area}.png').write_bytes(b64decode(trip.pop(area)))
    print('eastbound return',trip,flush=True)
    assert not errors,errors[:6]
    page.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pack',type=Path,required=True)
    parser.add_argument('--quality',type=int,default=2)
    args=parser.parse_args()
    with serve(ROOT/'web') as host,chromium() as client:
        exercise(args.pack,host,client,args.quality)
