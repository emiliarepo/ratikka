"""Inspect the city renderer with the game UI and vehicle simulation removed."""
from browser import ROOT, OUT, chromium, serve, hardware
import sys
import time

PAGE="""<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<style>body{margin:0}</style>
<script type="importmap">{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>
<body></body>"""
def station(p):
    from math import cos,sin
    x,y,z=p
    return [x*cos(.052)+z*sin(.052)-200,y,z*cos(.052)-x*sin(.052)-100]


def inside(eye,aim,lens,hour,weather="clear"):
    return station(eye),station(aim),lens,hour,'summer',weather


CAMERAS={
 'asema':([-244,5.75,-51],[-247,12,-99],47,12,'summer','clear'),
 'kaivokatu':([-182,5.75,-68],[-231,18,-122],52,14,'summer','clouds'),
 'asema-ilta':([-225,5.75,-57],[-246,15,-109],48,20.7,'autumn','clouds'),
 'western':inside((-121,13,-285),(-115,10,-196),50,15),
 'eliel':inside((-121,10.6,-135),(-145,16.9,-193),51,13),
 'eliel-door':inside((-138,5.68,-174),(-138,6,-184),45,17.2),
 'eliel-rush':inside((-171.8,5.64,-169.2),(-140.8,8.7,-185),63,12.5),
 'eliel-reverse':inside((-143,5.65,-280),(-121,13,-220),43,9.5),
 'eliel-sign':inside((-140,5.75,-174),(-137,7.2,-182.8),65,22.55,'clouds'),
 'eliel-east':inside((-72,17,-279),(-108,17,-209),43,11.3),
 'eliel-top':inside((-77,90,-300),(-127,12,-211),41,11.5),
 'eliel-arches':inside((-129.9,5.65,-237),(-126.5,6.75,-194),58,13),
 'platforms':inside((-46,5.75,-67),(-39,6.3,-113),54,15.2),
 'platforms-evening':inside((-46,5.75,-67),(-39,6.3,-113),54,21.5),
 'platform7':inside((-32,5.75,-119),(-25,5.8,-168),55,15.2),
 'hall':inside((-38,5.75,-90),(-49,7,-54),48,14),
 'station-north':inside((-70,144,-537),(-72,4,-352),56,17),
 'teatteri':([-111,4.27,-192],[-116,14,-241],55,12.2,'summer','clear'),
 'national':([-96,5.4,-221],[-116,8.7,-240],62,21.3,'summer','clouds'),

 'halli':([286,4.457,-1038],[283,4.6,-1046],56,12,'summer','clear'),
 'hallinpiha':([295,4.277,-1075],[297,7,-1129],45,12,'summer','clear'),
 'halliportal':([269,4.197,-1148],[273,8,-1131],58,11.8,'summer','clear'),
 'halliilta':([243,4.657,-1109],[273,8,-1125],46,22.5,'summer','clear'),
 'metro':([78,8,-175],[88,10,-157],65,16.2,'summer','clouds'),
 'portaikko':([87,8,-166],[87,8.5,-155],64,16.2,'summer','clouds'),
 'ylin':([91,11.95,-149],[87,8,-167],69,16.2,'summer','clouds'),
 'hiekka':([1738,7.27,-960],[1730,3.8,-1006],51,15.2,'summer','clouds'),
 'hiekkafoot':([1713.17,5.04,-1001.8],[1727,4.76,-1019.32],64,16.3,'summer','clouds'),
 'sompa':([1535,7.07,-1136],[1504,4,-1155],50,15.4,'summer','clouds'),
 'hakaniemen':([789,11,-857],[673,6,-801],55,19.5,'summer','clouds'),
 'korkeasaarensilta':([1940,11,-904],[2059,7,-931],52,20.2,'summer','clear'),
 'square':([-55,4.14,-156],[-151,19,-115],63,17.1,'summer','clouds'),
 'theatre':([-62,4.8,-181],[-17,18,-302],56,14.4,'summer','clouds'),
 'ateneum':([-58,4.2,-142],[-117,13,-21],51,15.2,'summer','clouds'),
 'street':([89,7.88,-212],[202,8,-315],64,16,'summer','clear'),
 'kaisa':([203,7.48,-425],[210,8,-605],61,17.2,'summer','clouds'),
 'granite':([228,7,-689],[234,9,-780],52,14.9,'summer','clouds'),
 'zoo':([2024,7.36,-799],[2048,8.5,-768],57,14,'summer','clouds'),
 'finken':([1910,12,-835],[1760,6,-973],59,20.8,'summer','clear'),
 'bridge':([3357,12,-274],[3104,54,-486],40,20.4,'summer','clouds'),
 'deck':([3048,26.8,-537],[3133,32,-485],57,17.9,'summer','clouds'),
 'nihti':([1564,6,-959],[1464,10,-972],55,19.5,'summer','clouds'),
 'hopealaakso':([4143,10,137],[4318,18,70],62,14,'summer','clouds'),
 'midnight':([-58,5.02,-168],[-12,12,-282],57,22.5,'autumn','clear'),
 'city':([340,119,150],[-78,16,-328],55,18,'summer','clear'),
}
INIT="""async()=>{
  const T=await import('three')
  const {createSky}=await import('./render/weather.js')
  const {CityView}=await import('./scene/city.js')
  const {fitBridges}=await import('./town/bridges/index.js')
  const {file}=await import('./town/ground/files.js')
  const {routesFrom}=await import('./core/route.js')
  const [meta,paths,horizon]=await Promise.all(['city.json','paths.rc','horizon.rc'].map(file))
  if(meta.extras?.includes('piers.rc'))paths.piers=await file('piers.rc')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(54,innerWidth/innerHeight,.07,8000)
  const display=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  display.setSize(innerWidth,innerHeight)
  document.body.append(display.domElement)
  display.toneMapping=T.NeutralToneMapping
  display.shadowMap.enabled=true
  display.shadowMap.type=T.PCFShadowMap
  const sky=createSky(scene,display)
  const city=new CityView({scene,meta,paths,horizon,weather:sky})
  const routes=routesFrom(paths)
  window.r={T,city,sky,display,scene,eye,paths,routes}
  window.hook=()=>{}
  window.capture=async([xyz,aim,fov,hour,season,weather])=>{
    eye.position.fromArray(xyz)
    eye.lookAt(...aim)
    eye.fov=fov;eye.updateProjectionMatrix()
    const forward=eye.getWorldDirection(new T.Vector3)
    const cam={x:xyz[0],z:xyz[2],tx:forward.x,tz:forward.z}
    const start=performance.now()
    await city.prepare(cam,()=>{},true)
    const ctx={time:80,hour,season,weather,wind:.4}
    ctx.night=sky.update(ctx,eye,forward)
    city.update(eye,forward,ctx)
    hook(ctx)
    r.ctx=ctx
    const base=performance.now()
    for(let i=0;i<3;i++){
      sky.reflect(eye,xyz[0]>760&&xyz[0]<3900,true)
      if(r.draw)r.draw()
      else display.render(scene,eye)
      await new Promise(requestAnimationFrame)
    }
    const now=performance.now()
    return {load:Math.round(base-start),gpu:Math.round(now-base),...display.info.render,
      ...display.info.memory,tiles:city.active.size,landmarks:city.layers.landmarks.children.length,
      worker:!!city.reader.worker,here:city.ground.surface(xyz[0],xyz[2]).y}
  }
}"""
def main():
  with serve(ROOT/'web') as url,chromium() as browser:
    out=OUT/'stage'
    out.mkdir(exist_ok=True,parents=True)
    p=browser.new_page(viewport={'width':1440,'height':900})
    p.set_default_timeout(45000)
    errors=[]
    def message(text):
        errors.append(str(text))
        print(str(text)[:2500], flush=True)
    p.on('pageerror',message)
    p.on('console',lambda m:message(m.text) if m.type=='error' else None)
    p.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
    p.goto(url+'/kit')
    print(hardware(p))
    print("Started",time.time(),flush=True)
    p.evaluate(INIT)
    for name in (sys.argv[1:] or CAMERAS):
      print(name,p.evaluate('(args)=>capture(args)',CAMERAS[name]),flush=True)
      if errors:break
      p.screenshot(path=out/(name+'.png'))
    if errors:raise SystemExit(1)
if __name__=="__main__":main()
