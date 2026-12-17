"""Native WebGL architecture fixture, not a loaded passenger/playability test."""
import argparse
from browser import ROOT, OUT, chromium, serve

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--quality',choices=('high','light'),default='high')
args=parser.parse_args()
results=OUT/f'tapiola-proof-{args.quality}'
results.mkdir(parents=True,exist_ok=True)
with serve(ROOT/'web') as url,chromium() as browser:
 page=browser.new_page(viewport=dict(width=1320,height=820))
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.route("**/station",lambda r:r.fulfill(content_type="text/html",body="""<body style="margin:0;background:#111">
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js"}}</script></body>"""))
 page.goto(url+'/station')
 print(page.evaluate("""async quality=>{
  const T=await import('three')
  const {createTapiola}=await import('/metro/tapiola/index.js')
  const {createM300}=await import('/metro/m300/index.js')
  const {stationFrame}=await import('/metro/stations/frame.js')
  const z=-24
  const fixture={id:'2000103',fi:'Tapiola',sv:'Hagalund',platform:[
    [-7929.106,z,-565.858],[-7842.311,z,-589.660],[-7846.701,z,-605.606],[-7933.408,z,-581.489]],entrances:[]}
  const grade={platform:z,hall:-17.2,westHalf:-9.0,terminal:1,helmakuja:7.8,sammonsilta:12.0};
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
  // Place the actual game train by the provisional packed edge. Do not
  // assert rail clearance from this illustration.
  const cars=createM300()
  const t=.9645,d=-.2641
  cars.update({pose:s=>({x:-7885.264+(s-44)*t,y:z-1.1,z:-576.139+(s-44)*d,tx:t,tz:d})},94,0,'left')
  scene.add(cars.group)
  const f=(x,y,d)=>frame.world([x,y,d])
  const W=(x,y,z)=>[x,y,z]
  const west=v.plan.banks[0],east=v.plan.banks[1]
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
  window.drawTapiola=(k)=>{
    const [a,b]=views[k]
    camera.position.set(...a);camera.lookAt(...b)
    v.update(43200);r.render(scene,camera)
    return [k,r.info.render.calls,r.info.render.triangles]
  }
  return v.plan.banks.map(b=>[b.id,b.high[1]-b.low[1],Math.hypot(b.high[0]-b.low[0],b.high[2]-b.low[2])])
 }""",args.quality),flush=True)
 for name in ['deck','deckReverse','westBank','eastBank','westHall','eastHall','gallery','galleryView','eastHub','bLookout','westTerminal']:
  print(page.evaluate('name=>drawTapiola(name)',name),flush=True)
  page.screenshot(path=results/(name+'.png'))
 assert not errors,errors
 page.close()
