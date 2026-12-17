"""Measure art-to-sill gap with the actual M300 WebGL model; offline preview only."""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
from pathlib import Path
from browser import ROOT, chromium, serve

STUDY='c65b97df53011f1cd46db2349a48e470bacb584ad1f071ea4d71287a66d354be'
SCREEN='<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js"}}</script>'
PROBE=r"""async({routes,quality,trace})=>{
  const T=await import('three')
  const {eastMeshProbe}=await import('/metro/east-access/mesh-probe.js')
  const {createM300,M300_DOORS,M300_DOOR_WIDTH}=await import('/metro/m300/index.js')
  const {buildItisPlatforms}=await import('/metro/itakeskus/platform.js')
  const {createSiilitieStudy}=await import('/metro/siilitie/model.js')
  const {createHerttoniemiStudy}=await import('/metro/hertsi/model.js')
  const railScene=new T.Scene(),itis=new T.Group()
  const west=createHerttoniemiStudy(quality),siili=createSiilitieStudy(quality)
  const disposeItis=buildItisPlatforms(itis,quality)
  railScene.add(itis,west.group,siili.group)
  railScene.updateMatrixWorld(true)
  const stations={'1000109':eastMeshProbe(west.group),'1000110':eastMeshProbe(siili.group,siili.lift.group),
    '1000111':eastMeshProbe(itis)}
  const out=[]
  for(const r of routes){
    for(const e of r.edges){
      const car=createM300({detail:'far',line:r.line})
      function pose(s){
        const i=e.points.findIndex(row=>row[0]>=s)
        if(i<=0)throw Error('Missing native metre around this bogie '+[e.fi,s,e.points.length])
        const [u,x,y,z]=e.points[i-1],[v,a,b,c]=e.points[i],f=(s-u)/(v-u)
        return {x:x+(a-x)*f,y:y+(b-y)*f,z:z+(c-z)*f}
      }
      car.update({pose},e.s,1,e.side)
      car.group.updateMatrixWorld(true)
      const station=stations[e.stationId]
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
      out.push({station:e.fi,line:r.line,direction:r.direction,side:e.side,min,max,pinches,steps,absent,yError,samples})
      car.dispose()
    }
  }
  disposeItis();west.dispose();siili.dispose()
  return out
}"""

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('file',type=Path)
    parser.add_argument('--trace',action='store_true')
    args=parser.parse_args()
    raw=args.file.read_bytes()
    assert sha256(raw).hexdigest()==STUDY,'unreviewed render-only asset'
    study=json.loads(gzip.decompress(raw))
    assert study['schema']=='ratikka:east16-rail-study:v1' and study['renderOnly']
    assert all(not study.get(flag) for flag in ['allowGameLoader','allowMovement','allowPublicEntry'])
    routes=[]
    for direction in study['renderRoutes']:
        for route in direction:
            edges=[dict(edge,points=[p for p in route['centresWithQualifiedProfile'] if abs(p[0]-edge['s'])<=150])
                   for edge in route['newBoardingEdges']]
            routes.append({k:route[k] for k in ['direction','line']}|{'edges':edges})
    with serve(ROOT/'web') as base,chromium() as client:
        for quality in ('light','high'):
            p=client.new_page()
            p.route(base+'/',lambda r:r.fulfill(content_type='text/html',body=SCREEN))
            p.goto(base+'/')
            for row in p.evaluate(PROBE,dict(routes=routes,quality=quality,trace=args.trace)):
                print(json.dumps(dict(quality=quality,**row)),flush=True)
            p.close()

if __name__=='__main__':
    main()
