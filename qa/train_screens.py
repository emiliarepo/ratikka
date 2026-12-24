"""Ride a Metro train, stand at one of its screens and take a picture of each thing it shows.

    python -m qa.train_screens STAGE --out DIR [--line M1] [--time 36000]

One stretch of three is enough for the café, the update, the skip button, the cookies and the serial.
"""
import argparse
import json
from pathlib import Path

from qa.immersion import open_game
from qa.pictures import save
from qa.regional_selector import ROOT, chromium, pinned_city

RIDE = """async ({line,time,index})=>{
  const a=player,b=a.subway,j=b.cityJourney,s=a.stage
  b.launch({mode:'ride',direction:0,index,time,line})
  while(a.loading||!j.train)await new Promise(done=>setTimeout(done,20))
  a.frame=()=>{}
  const sleep=ms=>new Promise(done=>setTimeout(done,ms)),shots=[],repaints=[]
  let own
  s.scene.traverse(o=>{if(o.name==='screens')own??=o})
  if(!own)throw Error('No screens')
  const map=own.material.map,first=j.train.next
  let version=map.version,frames=0
  const door=-j.saloon.nearestDoor({z:0})
  // In front of a screen on the right, and then from a seat's distance down the aisle.
  const views={near:{x:.26,z:door+1.75,bearing:.82,pitch:-.07},aisle:{x:0,z:door+4.4,bearing:.27,pitch:.02}}
  const take=async name=>{
    for(const [key,view] of Object.entries(views)){
      for(let i=0;i<3;i++){Object.assign(j.rider,view);b.frame(performance.now(),0,{});await sleep(30)}
      // The browser clears the canvas while the page sleeps.
      b.frame(performance.now(),0,{})
      shots.push([name+'-'+key,s.display.domElement.toDataURL('image/jpeg',.9)])
    }
  }
  await sleep(1500)
  let seen
  while(j.train&&shots.length<26&&frames<9000){
    const t=j.train,i=t.next,stops=j.route.stops
    const share=t.stop!==undefined?-1:(t.s-stops[i-1].s)/(stops[i].s-stops[i-1].s)
    const at=t.stop!==undefined?'stop':share<.09?'start':share<.18?'title':share<.34?'first':share<.5?'second':share<.8?'middle':share>.93?'end':''
    const key=(t.stop??t.next)+'-'+at
    if(at&&key!==seen&&(share<0||share>.03)){seen=key;await take(key)}
    Object.assign(j.rider,views.near)
    const from=performance.now()
    b.frame(from,.1,{})
    if(map.version!==version){repaints.push(performance.now()-from);version=map.version}
    if(++frames%20===0)await sleep(0)
  }
  return {shots,stock:j.stockFor?.(j.train)??j.train?.run.stock,frames,repaints:repaints.length,error:s.display.getContext().getError()}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/train-screens')
    parser.add_argument('--line', default='M2')
    parser.add_argument('--time', type=int, nargs='+', default=[36000])
    parser.add_argument('--index', type=int, default=11)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        for time in args.time:
            page = open_game(browser, url, errors, 1280)
            ride = page.evaluate(RIDE, dict(line=args.line, time=time, index=args.index))
            for name, data in ride.pop('shots'):
                save(args.out/f"{ride['stock']}-{name}.jpg", data)
            print(json.dumps(ride), flush=True)
            page.close()
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
