"""Measure art-to-sill gap with the actual M300 WebGL model; offline preview only."""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
from pathlib import Path
from base64 import b64decode
from qa.browser import ROOT, chromium, serve

STUDIES={
    'c65b97df53011f1cd46db2349a48e470bacb584ad1f071ea4d71287a66d354be',
    'a6a3c12913c64d430cd812cd5068cd8c4f3bad6dc449999af16582817384aa0c',
}
SCREEN='<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'
PROBE=r"""async({routes,quality,trace,fitted,study,sweep,step,phase,images})=>{
  const T=await import('three')
  const {eastMeshProbe}=await import('/metro/east-access/mesh-probe.js')
  const {readEastDockWitness}=await import('/metro/east-access/dock-study.js')
  const {decodeEastAsset}=await import('/metro/east-access/contract.js')
  let fit
  if(fitted){
    const res=await fetch('/qa-east-study.gz')
    if(!res.ok)throw Error('Missing released test witness bytes')
    const bytes=await res.arrayBuffer()
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('')
    if(hash!==study)throw Error('Unexpected raw rail witness')
    const drawing=await decodeEastAsset(bytes)
    fit=readEastDockWitness(drawing,hash).fit
    const {readEastService,readMetro}=await import('/metro/data.js')
    for(const decode of [readEastService,readMetro]){
      let playable=false
      try {decode(drawing);playable=true}catch{}
      if(playable)throw Error('Rail-only witness was accepted as passenger service')
    }
    let refused=false
    try {readEastDockWitness({...drawing,allowGameLoader:true},hash)}catch{refused=true}
    if(!refused)throw Error('A rail witness must never authorize the app loader')
  }
  const {createM300,M300_DOORS,M300_DOOR_WIDTH}=await import('/metro/m300/index.js')
  const {buildItisPlatforms}=await import('/metro/itakeskus/platform.js')
  const {buildItisHalls}=await import('/metro/itakeskus/halls.js')
  const {createSiilitieStudy}=await import('/metro/siilitie/model.js')
  const {createHerttoniemiStudy}=await import('/metro/hertsi/model.js')
  const railScene=new T.Scene(),itis=new T.Group()
  const west=createHerttoniemiStudy(quality,'all',fit?.hertsi),siili=createSiilitieStudy(quality,undefined,fit?.siili)
  const disposeItis=buildItisPlatforms(itis,quality,fit?.itis)
  railScene.add(itis,west.group,siili.group)
  railScene.updateMatrixWorld(true)
  const stations={'1000109':eastMeshProbe(west.group),'1000110':eastMeshProbe(siili.group,siili.lift.group),
    '1000111':eastMeshProbe(itis)}
  const out=[]
  const halls=images?buildItisHalls(itis,quality):undefined
  halls?.update(.32)
  itis.updateMatrixWorld(true)
  const photos={}
  const render=images?new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}):undefined
  const camera=new T.PerspectiveCamera(51,1.6,.035,225)
  if(render){
    render.setSize(1120,700)
    render.outputColorSpace=T.SRGBColorSpace
    railScene.background=new T.Color(0x919aa4)
    railScene.add(new T.HemisphereLight(0xfff0d8,0x899ca8,2))
    const key=new T.DirectionalLight(0xffecc8,2.4)
    key.position.set(40,24,-15);railScene.add(key)
  }
  function capture(car,e,r){
    if(!render||r.line!=='M1'||quality!=='high'||r.direction!==(e.stationId==='1000110'?1:0))return
    const id=e.stationId
    itis.visible=id==='1000111';west.group.visible=id==='1000109';siili.group.visible=id==='1000110'
    const d=car.door(1,e.side),k=e.side==='left'?1:-1
    camera.position.set(d.x-3.52*d.tx+3.1*k*d.tz,d.y+1.54,d.z-3.52*d.tz-3.1*k*d.tx)
    camera.lookAt(d.x+.45*d.tx+.15*k*d.tz,d.y+.81,d.z+.45*d.tz-.15*k*d.tx)
    railScene.add(car.group)
    render.render(railScene,camera)
    photos[id]=render.domElement.toDataURL('image/png').split(',')[1]
    railScene.remove(car.group)
    itis.visible=west.group.visible=siili.group.visible=true
  }
  for(const r of routes){
    for(const e of r.edges){
      const car=createM300({detail:images?'near':'far',line:r.line})
      function pose(s){
        const i=e.points.findIndex(row=>row[0]>=s)
        if(i<=0)throw Error('Missing native metre around this bogie '+[e.fi,s,e.points.length])
        const [u,x,y,z]=e.points[i-1],[v,a,b,c]=e.points[i],f=(s-u)/(v-u)
        return {x:x+(a-x)*f,y:y+(b-y)*f,z:z+(c-z)*f}
      }
      car.update({pose},e.s,1,e.side)
      car.group.updateMatrixWorld(true)
      const station=stations[e.stationId]
      capture(car,e,r)
      let min=Infinity,max=-Infinity,pinches=0,steps=0,absent=0,yError=0
      const samples=[]
      for(let i=0;i<M300_DOORS.length;i++){
        const d=car.door(i,e.side),sign=e.side==='left'?1:-1
        for(const j of [-.5,.5]){
          const x=d.x+d.tx*M300_DOOR_WIDTH*j,z=d.z+d.tz*M300_DOOR_WIDTH*j
          function floor(shift){
            const a=x+sign*d.tz*shift,b=z-sign*d.tx*shift
            const y=station.renderedFloor([a,d.y,b],a,b)
            return y!==undefined&&Math.abs(y-d.y)<.105?y:undefined
          }
          let hit,previous
          // Take the first actual platform skin approaching laterally from
          // inside the physical train envelope. Open space has no foothold.
          for(let offset=-1.05;offset<=2.75;offset+=.025){
            const y=floor(offset)
            if(y===undefined){previous=offset;continue}
            // Reject narrow decorative beam or marking as a boarding slab.
            if(floor(offset+.13)===undefined)continue
            if(previous===undefined){hit={offset,y,censored:true};break}
            let a=previous,b=offset
            while(b-a>.001){
              const near=(a+b)/2
              if(floor(near)===undefined)a=near
              else b=near
            }
            hit={offset:b,y};break
          }
          if(!hit){absent++;continue}
          min=Math.min(min,hit.offset);max=Math.max(max,hit.offset)
          if(hit.offset<.025)pinches++
          if(hit.offset>.20)steps++
          yError=Math.max(yError,Math.abs(d.y-hit.y))
          if(trace)samples.push({door:i,j,...hit})
        }
      }
      let rolling=0,occupied=0,first,window
      if(sweep)for(let ds=-120+phase;ds<=120;ds+=step){
        if(e.s+ds-44.8<=e.points[0][0]||e.s+ds+44.8>=e.points.at(-1)[0])continue
        car.update({pose},e.s+ds,0,e.side)
        window=window?[window[0],ds]:[ds,ds]
        for(const side of ['left','right']){
          const sign=side==='left'?1:-1
          // Both native carriage faces at each row of door jambs. Move
          // from sampled approach points; don't pretend to drive a route.
          for(let index=0;index<M300_DOORS.length;index++){
            const d=car.door(index,side)
            for(const longitudinal of [-.65,.65]){
              const x=d.x+d.tx*longitudinal-sign*d.tz*.02,z=d.z+d.tz*longitudinal+sign*d.tx*.02
              const y=station.renderedFloor([x,d.y,z],x,z)
              if(y!==undefined&&Math.abs(y-d.y)<.105){occupied++;first??={ds,side,index}}
              rolling++
            }
          }
        }
      }
      out.push({station:e.fi,line:r.line,direction:r.direction,side:e.side,min,max,pinches,steps,absent,yError,
        samples,rolling,occupied,first,window})
      car.dispose()
    }
  }
  disposeItis();halls?.dispose();west.dispose();siili.dispose();render?.dispose()
  return {rows:out,photos}
}"""

def read_fixture(path, samples=True):
    raw=Path(path).read_bytes()
    digest=sha256(raw).hexdigest()
    assert digest in STUDIES,'unreviewed render-only asset'
    study=json.loads(gzip.decompress(raw))
    assert study['schema']=='ratikka:east16-rail-study:v1' and study['renderOnly']
    assert all(not study.get(flag) for flag in ['allowGameLoader','allowMovement','allowPublicEntry'])
    runs=[]
    for direction in study['renderRoutes']:
        for route in direction:
            edges=[dict(edge,points=[p for p in route['centresWithQualifiedProfile'] if abs(p[0]-edge['s'])<=220])
              if samples else edge for edge in route['newBoardingEdges']]
            runs.append({k:route[k] for k in ['direction','line']}|{'edges':edges})
    return digest,runs

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path)
    parser.add_argument('--trace',action='store_true')
    parser.add_argument('--compare',action='store_true',help='render and strictly check the separate offline edge fit')
    parser.add_argument('--sweep',action='store_true',help='sample both sides of the actual articulated model through approach rails')
    parser.add_argument('--step',type=float,default=2)
    parser.add_argument('--phase',type=float,default=0)
    parser.add_argument('--screenshots',type=Path)
    args=parser.parse_args()
    assert .18<=args.step<=2 and 0<=args.phase<args.step
    study,routes=read_fixture(args.file)
    with serve(ROOT/'web') as base,chromium() as client:
        for fitted in ([False,True] if args.compare else [False]):
            for quality in ('light','high'):
                p=client.new_page()
                p.route(base+'/',lambda r:r.fulfill(content_type='text/html',body=SCREEN))
                p.route(base+'/qa-east-study.gz',lambda r:r.fulfill(path=args.file,content_type='application/gzip'))
                p.goto(base+'/')
                result=p.evaluate(PROBE,dict(routes=routes,quality=quality,trace=args.trace,fitted=fitted,study=study,sweep=args.sweep,step=args.step,phase=args.phase,images=bool(args.screenshots)))
                rows=result['rows']
                if args.screenshots:
                    args.screenshots.mkdir(parents=True,exist_ok=True)
                    for key,data in result['photos'].items():
                        name=key+('-fitted.png' if fitted else '-stock.png')
                        (args.screenshots/name).write_bytes(b64decode(data))
                for row in rows:
                    print(json.dumps(dict(quality=quality,fitted=fitted,**row)),flush=True)
                p.close()
                if fitted:
                    assert len(rows)==12 and all(row['pinches']==row['steps']==row['absent']==0
                        and row['min']>=.07 and row['max']<=.10 and row['yError']<=.012
                        and (not args.sweep or row['occupied']==0 and row['rolling']>0) for row in rows), rows

if __name__=='__main__':
    main()
