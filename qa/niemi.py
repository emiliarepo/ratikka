"""Line 11 local terminus review. Requires expanded city and npm run build."""
import argparse
import base64

from browser import ROOT, OUT, chromium, hardware, serve

# Walking uses the live ground move and full wall sweeps, including cell seams.
WALK = """async ([key,quality])=>{
  const a=window.ratikka,s=a.stage,g=s.game,r=s.routes[key],ground=s.city.ground
  const i=r.stops.findIndex(v=>v.code===(key==='11-0'?'H0881':'H0880'))
  if(i<0)throw Error('Missing Koirasaaret stop')
  a.loading=true
  Object.assign(a.settings,{quality,season:'summer',weather:'clouds',resolution:1,
    shadows:quality>0,optics:quality>0,reflections:quality>0})
  s.resize()
  await s.prepare({mode:'walk',key,index:i,time:14.4*3600})
  const p=g.walker, steps=[]
  if(ground.surface(p.x,p.z).source!==r.stops[i].code)throw Error('Spawn missed island')
  function snap(label){
    for(let i=0;i<6;i++)s.frame(quality?1/60:1/30,{})
    steps.push({label,x:p.x,y:p.y,z:p.z,pixels:s.display.domElement.toDataURL().split(',')[1]})
  }
  snap('platform')
  const diagonal=[[3870,718],[3896.6,729.3],[3902.5,734],[3936.8,781.2],[3948.6,792.7]]
  const path=key==='11-0'?[[3952.8,792.5],...diagonal.reverse(),[3867,717],[3869.6,705.2],[3876,690]]:
    [[3869.6,705.2],[3867,717],...diagonal,[3952.8,792.5],[3964.95,771.1]]
  for(const [j,[x,z]] of path.entries()){
    if(!ground.move(p,x-p.x,z-p.z))throw Error('Blocked stop walk to '+x+','+z)
    if(j===3||j===4){
      const [u,v]=path[j+1]
      p.bearing=Math.atan2(u-x,z-v)
      snap('diagonal-'+j)
    }
  }
  const destination=key==='11-0'?'H0880':'H0881'
  if(ground.surface(p.x,p.z).source!==destination)throw Error('Missed '+destination)
  if(key==='11-1'){
    for(const [x,z] of [[3973,757],[3976,752],[3981,752],[3986,754]]){
      if(!ground.move(p,x-p.x,z-p.z))throw Error('Blocked shore link at '+x+','+z)
    }
    p.bearing=2.58;p.pitch=-.11
    snap('seafront')
    if(ground.move(p,8,2))throw Error('Walked through the railing')
  }else{
    for(const [x,z] of [[3869.6,705.2],[3867,717],[3852,735],[3824.2,805.6],[3825.5,810.6],
                        [3832.36,815.68],[3838.76,818.69],[3889.78,838.26],[3923.14,852.43],
                        [3928.95,849.87],[3957.69,798.02],[3952.8,792.5],[3964.95,771.1]]){
      if(!ground.move(p,x-p.x,z-p.z))throw Error('Blocked outer walk to '+x+','+z)
      if(x===3825.5){p.bearing=-1.38;snap('west')}
      if(x===3832.36){p.bearing=-2.71;snap('laivakoira')}
      if(x===3889.78){p.bearing=-2.94;snap('south')}
    }
    if(ground.surface(p.x,p.z).source!=='H0881')throw Error('Missed H0881 on outer walk')
  }
  if(s.gl.getError()||s.city.failed.size)throw Error('Walking render failure')
  return steps
}"""

DRIVE = """async ([key,distance,view,quality,samples,side])=>{
  const s=window.ratikka.stage,g=s.game
  await s.prepare({mode:'drive',view,key,s:distance,time:14.4*3600},()=>{},true)
  const dt=quality?1/60:1/30
  if(view==='saloon'){
    g.seat=s.fleet.player.seats.findIndex(seat=>seat.x*side>.7&&seat.facing===1)
    if(g.seat<0)throw Error('No window seat')
  }
  for(let i=0;i<10;i++)s.frame(dt,{})
  const pixels=s.display.domElement.toDataURL().split(',')[1]
  const spans=[]
  let now=performance.now()
  for(let i=0;i<samples;i++){
    await new Promise(requestAnimationFrame)
    g.train.s=distance+i*6*dt
    s.frame(dt,{})
    const t=performance.now()
    spans.push(t-now);now=t
  }
  if(s.gl.getError()||s.city.failed.size||g.key!==key)throw Error('Drive render failure')
  spans.sort((a,b)=>a-b)
  return {pixels,frames:spans.length,median:spans[Math.floor(spans.length*.5)],
    p95:spans[Math.floor(spans.length*.95)]}
}"""


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--samples',type=int,default=0)
    args=parser.parse_args()
    out=OUT/'niemi'
    out.mkdir(exist_ok=True,parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page=client.new_page(viewport=dict(width=1000,height=625))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
        print(hardware(page),flush=True)
        for q in (2,0):
            for key,stations in [('11-0',[53.5,113,175,252,310]),('11-1',[9175,9235,9298,9378,9458,9517])]:
                def save(data):
                    name=f"{key}-{q}-{data.pop('label')}"
                    (out/(name+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
                    print(name,data,flush=True)
                for step in page.evaluate(WALK,[key,q]):
                    save(step)
                for d in stations:
                    samples=args.samples if d in (53.5,9235) else 0
                    data=page.evaluate(DRIVE,[key,d,'cab',q,samples,1])
                    save(dict(label=f'cab-{d}',**data))
                for side in (-1,1):
                    for d in (stations[1],stations[3]):
                        data=page.evaluate(DRIVE,[key,d,'saloon',q,0,side])
                        save(dict(label=f'window-{d}-{side}',**data))
        assert not errors,errors[:5]


if __name__=='__main__':
    main()
