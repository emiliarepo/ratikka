import * as T from 'three'
import type {Paths,Point,Routes} from '../../../web/core/route.js'
import type {GroundMeta} from '../../../web/town/ground/spatial.js'
import type {TrafficRecord} from './compile.mjs'

// Python serves this module at /render.mjs. Its relative runtime imports
// intentionally resolve at the fixture origin, not beside this source file.
const load = <Module,>(file: string): Promise<Module> => import(file)
const [
  {asset,file,fetchCity}, {farView}, {Ground,hydrate}, {section}, {createSky}, {terrainKit},
  {buildingKit}, {streetScene}, {createLife}, {createTraffic}, {Route}, {createTrack}, {createDisplay}
] = await Promise.all([
  load<typeof import('../../../web/town/ground/files.js')>('./town/ground/files.js'),
  load<typeof import('../../../web/scene/far-view.js')>('./scene/far-view.js'),
  load<typeof import('../../../web/town/ground/spatial.js')>('./town/ground/spatial.js'),
  load<typeof import('../../../web/town/bridges/profile.js')>('./town/bridges/profile.js'),
  load<typeof import('../../../web/render/weather.js')>('./render/weather.js'),
  load<typeof import('../../../web/town/ground/terrain.js')>('./town/ground/terrain.js'),
  load<typeof import('../../../web/town/buildings/index.js')>('./town/buildings/index.js'),
  load<typeof import('../../../web/scene/street.js')>('./scene/street.js'),
  load<typeof import('../../../web/life/people/index.js')>('./life/people/index.js'),
  load<typeof import('../../../web/life/traffic/index.js')>('./traffic.js'),
  load<typeof import('../../../web/core/route.js')>('./core/route.js'),
  load<{createTrack(routes: Routes, paths: Paths, schedule: {next: () => never[]}): {
    railLayer: T.Object3D; wireLayer: T.Object3D; stops: T.Object3D
    update(camera: T.Camera, state: {night: number; time: number}): void
  }}>('./town/track/index.js'),
  load<typeof import('../../../web/render/gpu/display.js')>('./render/gpu/display.js')
])
type RenderMeta = GroundMeta & Parameters<typeof farView>[0] & Parameters<typeof terrainKit>[0]
type PackedTraffic = {version: number; modes: Record<string,TrafficRecord[]>}

const [meta,paths,far,data]=(await Promise.all([file('city.json'),file('paths.rc'),
  file('horizon.rc'),fetchCity(new URL('/traffic.rc',location.href))])) as [RenderMeta,Paths,unknown,PackedTraffic]
const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1.6,.15,2300)
const renderer=await createDisplay(document.createElement('canvas'))
renderer.setSize(1280,800)
document.body.appendChild(renderer.domElement)
const weather=createSky(scene,renderer)
const {land}=farView(meta,far,async name=>(await fetch(asset(name))).arrayBuffer())
const terrain=terrainKit(meta,land,weather),buildings=buildingKit(weather)
const ground=new Ground(meta,paths,section),sim=createTraffic(data,ground,paths.routes as Routes)
const life=createLife()
const routes=Object.fromEntries(Object.entries(paths.routes).map(([k,r])=>[k,new Route(k,r,paths.bridges)]))
const tracks=createTrack(routes,paths,{next:()=>[]})
scene.add(life.group,tracks.railLayer,tracks.wireLayer,tracks.stops)
const views: Record<'centre'|'east',[number,number,number,number,number,number]>={centre:[112,15,-247,142,5,-298],east:[4830,42,-239,4864,15,-290]}
const tiles=new T.Group()
scene.add(tiles)
declare global { interface Window { capture(name: 'centre'|'east'|'overview'): Promise<void> } }
window.capture=async name=>{
  if(name==='overview'){
    const c=document.createElement('canvas'),ctx=c.getContext('2d')!
    c.width=1280;c.height=800
    document.body.replaceChildren(c)
    ctx.fillStyle='#122235';ctx.fillRect(0,0,1280,800)
    for(const [j,[cx,cz]] of [[210,-476],[4960,-320]].entries()){
      ctx.save()
      ctx.beginPath();ctx.rect(j*640+8,68,624,680);ctx.clip()
      ctx.translate(j*640+320,408);ctx.scale(.4,.4);ctx.translate(-cx,-cz)
      function draw(p: readonly Point[],color: string,width: number){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath()
        for(const [x,,z] of p)ctx.lineTo(x,z)
        ctx.stroke()
      }
      for(const [k,color] of [['cycle','#509681'],['car','#b5cada'],['bus','#ffa755']]){
        for(const e of data.modes[k]){
          draw(e.p,color,2)
          const [x,,z]=e.p[0],[u,,v]=e.p.at(-1)!
          if(Math.hypot(u-x,v-z)>45){
            const i=Math.floor(e.p.length/2),[a,,b]=e.p[i-1],[c,,d]=e.p[i]
            const h=Math.atan2(d-b,c-a)
            ctx.save()
            ctx.translate((a+c)/2,(b+d)/2)
            ctx.rotate(h)
            draw([[-7,0,-6],[5,0,0],[-7,0,6]],color,2.7)
            ctx.restore()
          }
          for(const [,p] of e.next)draw(p,color,2)
        }
      }
      for(const r of Object.values(routes))draw([...r.points],'#ff496c',5)
      ctx.restore()
    }
    ctx.font='bold 23px sans-serif';ctx.fillStyle='white'
    ctx.fillText('Kaisaniemi  /  Hakaniemi',25,44);ctx.fillText('Laajasalo',670,44)
    ctx.font='17px sans-serif'
    for(const [i,[text,color]] of [['Cycle','#509681'],['Car','#b5cada'],['Bus','#ffa755'],['Line 12','#ff496c']].entries()){
      ctx.fillStyle=color;ctx.fillText(text,24+i*135,782)
    }
    ctx.fillStyle='white';ctx.fillText('© OpenStreetMap contributors · ODbL 1.0',890,782)
    return
  }
  tiles.clear()
  const [x,y,z,u,v,w]=views[name]
  camera.position.set(x,y,z);camera.lookAt(u,v,w)
  weather.update({time:10,hour:14,season:'summer',weather:'clear'},camera,camera.getWorldDirection(new T.Vector3()))
  for(const key of meta.cells){
    const [i,k]=key.split('_').map(Number)
    if(Math.hypot((i+.5)*192-u,(k+.5)*192-w)>290)continue
    const tile=hydrate(await file('tiles/'+key+'.rc'))
    ground.tiles.set(key,tile)
    for(const obj of [terrain.create(tile,0),buildings.build(tile,new Set()),streetScene(tile,0)])if(obj)tiles.add(obj)
  }
  tracks.update(camera,{night:0,time:0})
  const actors=sim.update({dt:0,focus:{x:u,z:w},limit:40})
  console.log(name,actors.length)
  life.update({time:0,cars:actors.filter(a=>a.type),people:actors.filter(a=>a.pose)})
  renderer.render(scene,camera)
}
