"""Native WebGL architecture fixture, not a loaded passenger/playability test."""
import argparse
import json
import math
from pathlib import Path
from browser import ROOT, OUT, chromium, serve
from metro_tapiola_transfer import CHECK_L_TRANSFER

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--quality',choices=('high','light'),default='high')
parser.add_argument('--fixture',type=Path,help='explicit render-only JSON from the independent rail study')
parser.add_argument('--check-L-transfer',action='store_true',help='check both ends of the offline intermediate detour')
args=parser.parse_args()
fixture=json.loads(args.fixture.read_text()) if args.fixture else None
if fixture is not None:
    def valid_point(values,n):
        return isinstance(values,list) and len(values)==n and all(type(v) in (float,int) and math.isfinite(v) for v in values)
    station=fixture['stationFixture']
    tracks=fixture['displayTracks']
    floor=fixture['heightStudy']['floor']
    if (fixture.get('schema')!='ratikka:tapiola-render-only:v1'
        or fixture.get('playable') is not False or fixture.get('geometryAcceptedForRuntime') is not False
        or station.get('id')!='2000103' or station.get('entrances')!=[]
        or not math.isclose(floor,-24,abs_tol=1e-6) or len(station['platform'])!=4
        or not all(valid_point(p,3) and p[1]==floor for p in station['platform'])
        or len(tracks)!=2 or [t['direction'] for t in tracks]!=[0,1]
        or any(t.get('type')!='static display track' or t['doorSide'] not in ('left','right')
               or not valid_point(t['centre'],3) or not valid_point(t['tangent'],2)
               or not math.isclose(math.hypot(*t['tangent']),1,abs_tol=.001) for t in tracks)):
        parser.error('Expected unplayable, render-only Tapiola study with two static tracks')
results=OUT/f'tapiola-proof-{args.quality}{"-dual" if fixture is not None else ""}'
results.mkdir(parents=True,exist_ok=True)
with serve(ROOT/'web') as url,chromium() as browser:
 page=browser.new_page(viewport=dict(width=1320,height=820))
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.route("**/station",lambda r:r.fulfill(content_type="text/html",body="""<body style="margin:0;background:#111">
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script></body>"""))
 page.goto(url+'/station')
 print(page.evaluate("""async ({quality,data})=>{
  const T=await import('three')
  const {createTapiola}=await import('/metro/tapiola/index.js')
  const {createM300,M300_DOOR_WIDTH}=await import('/metro/m300/index.js')
  const {stationFrame}=await import('/metro/stations/frame.js')
  const z=data?.heightStudy.floor??-24
  const fixture=data?.stationFixture??{id:'2000103',fi:'Tapiola',sv:'Hagalund',platform:[
    [-7929.106,z,-565.858],[-7842.311,z,-589.660],[-7846.701,z,-605.606],[-7933.408,z,-581.489]],entrances:[]}
  const grade={platform:z,hall:-17.2,westHalf:-9.0,terminal:1,helmakuja:8.097,sammonsilta:12.0};
  const v=createTapiola(fixture,quality,grade)
  const frame=stationFrame(fixture), scene=new T.Scene(),camera=new T.PerspectiveCamera(63,innerWidth/innerHeight,.04,600)
  const hemi=new T.HemisphereLight(0xfffaf0,0x596062,1.93)
  const key=new T.DirectionalLight(0xeff4f8,2.1); key.position.set(1,7,5)
  scene.add(v.group,key,hemi)
  scene.background=new T.Color(0x1d242b)
  const r=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true})
  r.setSize(innerWidth,innerHeight)
  r.toneMapping=T.NeutralToneMapping
  document.body.appendChild(r.domElement)
  // These are static showroom positions: do not infer service paths.
  const tracks=data?.displayTracks??[{direction:0,centre:[-7885.264,-25.1,-576.139],
    tangent:[.9645,-.2641],doorSide:'left'}]
  const fits=[]
  for(const t of tracks){
    const cars=createM300(t.direction===0?{fi:'Vuosaari',sv:'Nordsjö'}:{fi:'Kivenlahti',sv:'Stensvik'})
    const [x,y,z]=t.centre,[tx,tz]=t.tangent
    cars.update({pose:s=>({x:x+s*tx,y,z:z+s*tz,tx,tz})},0,.98,t.doorSide)
    scene.add(cars.group)
    if(!data)continue
    function edgeDist(p,a,b){
      const x=b[0]-a[0],z=b[2]-a[2],f=Math.min(1,Math.max(0,
        ((p[0]-a[0])*x+(p[2]-a[2])*z)/(x*x+z*z)))
      return Math.hypot(p[0]-a[0]-x*f,p[2]-a[2]-z*f)
    }
    const [a,b,c,d]=fixture.platform, gaps=[]
    for(let i=0;i<12;i++){
      const p=cars.door(i,t.doorSide)
      if(Math.abs(p.y-grade.platform)>.004)throw Error('Display car floors are not flush')
      for(const dt of [-M300_DOOR_WIDTH/2,0,M300_DOOR_WIDTH/2]){
        const v=[p.x+dt*p.tx,p.y,p.z+dt*p.tz]
        gaps.push(Math.min(edgeDist(v,a,b),edgeDist(v,c,d)))
      }
    }
    if(Math.min(...gaps)<.005||Math.max(...gaps)>.10)throw Error('Measured display doorway out of fit: '+gaps)
    fits.push({direction:t.direction,doors:12,samples:gaps.length,minGap:Math.min(...gaps),maxGap:Math.max(...gaps)})
  }
  const f=(x,y,d)=>frame.world([x,y,d])
  const W=(x,y,z)=>[x,y,z]
  const west=v.plan.banks[0],east=v.plan.banks[1]
  if(data)for(const [i,name] of ['east','west'].entries()){
    const b=data.hallAnchors[name],m=v.plan.banks[1-i]
    if(b.foot.some((x,j)=>Math.abs(x-m.low[j])>.002)||b.head.some((x,j)=>Math.abs(x-m.high[j])>.002))
      throw Error('Display bank anchors disagree with the independently fitted station')
  }
  function bank(b){
    const len=Math.hypot(b.high[0]-b.low[0],b.high[2]-b.low[2]),x=(b.high[0]-b.low[0])/len,z=(b.high[2]-b.low[2])/len
    const l=-1.24, side=.62
    return [[b.low[0]+x*l-z*side,b.low[1]+1.66,b.low[2]+z*l+x*side],[
      b.low[0]+x*8,b.low[1]+5.5,b.low[2]+z*8]]
  }
  const views={
    deck:[f(18,1.67,-4.6),f(55,2.17,.7)],
    deckReverse:[f(65,1.67,4.8),f(24,2.17,.1)],
    westBank:bank(west),eastBank:bank(east),
    westHall:[W(-7947.65,-15.54,-569.34),W(-7941.66,-15.07,-572.79)],
    eastHall:[W(-7834.18,-15.54,-601.54),W(-7831.68,-15.47,-593.32)],
    gallery:[W(-7937.18,-15.54,-567.64),W(-7847.78,-15.44,-591.42)],
    galleryView:[W(-7890.72,-15.54,-581.45),f(55,2.1,1.3)],
    eastHub:[W(-7824.03,-15.54,-566.38),W(-7840.2,-8.5,-559.74)],
    bLookout:[W(-7950.72,13.66,-585.28),W(-7955.85,13.45,-583.78)],
    westTerminal:[W(-7944.18,2.66,-592.93),W(-7933.39,2.45,-585.76)]
  }
"""+(CHECK_L_TRANSFER if args.check_L_transfer else "")+"""
  window.drawTapiola=(k)=>{
    const [a,b]=views[k]
    camera.position.set(...a);camera.lookAt(...b)
    v.update(43200);r.render(scene,camera)
    return [k,r.info.render.calls,r.info.render.triangles]
  }
  return {fits,banks:v.plan.banks.map(b=>[b.id,b.high[1]-b.low[1],Math.hypot(b.high[0]-b.low[0],b.high[2]-b.low[2])])}
 }""",dict(quality=args.quality,data=fixture)),flush=True)
 if args.check_L_transfer:
  check=page.evaluate('checkTapiolaLTransfer()')
  print(check,flush=True)
  assert not check['errors'],check['errors'][:20]
 for name in ['deck','deckReverse','westBank','eastBank','westHall','eastHall','gallery','galleryView','eastHub','bLookout','westTerminal']:
  print(page.evaluate('name=>drawTapiola(name)',name),flush=True)
  page.screenshot(path=results/(name+'.png'))
 assert not errors,errors
 page.close()
