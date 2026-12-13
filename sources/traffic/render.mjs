import * as T from 'three'
import {file,fetchCity} from './core/files.js'
import {Ground,hydrate} from './core/spatial.js'
import {section} from './bridges/profile.js'
import {createSky} from './view/weather.js'
import {terrainKit} from './view/terrain.js'
import {buildingKit} from './view/buildings.js'
import {streetScene} from './view/street.js'
import {createLife} from './life/index.js'
import {createTraffic} from './traffic.js'
import {Route} from './core/route.js'
import {createTrack} from './view/track.js'

const [meta,paths,horizon,data]=await Promise.all([file('city.json'),file('paths.rc'),
  file('horizon.rc'),fetchCity(new URL('/traffic.rc',location.href))])
const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1.6,.15,2300)
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1280,800)
document.body.appendChild(renderer.domElement)
const weather=createSky(scene,renderer)
const terrain=terrainKit(meta,horizon,weather),buildings=buildingKit(weather)
const ground=new Ground(meta,paths,section),sim=createTraffic(data,ground,paths.routes)
const life=createLife()
const routes=Object.fromEntries(Object.entries(paths.routes).map(([k,r])=>[k,new Route(k,r,paths.bridges)]))
const tracks=createTrack(routes,paths,{next:()=>[]})
scene.add(life.group,tracks.railLayer,tracks.wireLayer,tracks.stops)
const views={centre:[112,15,-247,142,5,-298],east:[4830,42,-239,4864,15,-290]}
const tiles=new T.Group()
scene.add(tiles)
window.capture=async name=>{
  if(name==='overview'){
    const c=document.createElement('canvas'),ctx=c.getContext('2d')
    c.width=1280;c.height=800
    document.body.replaceChildren(c)
    ctx.fillStyle='#122235';ctx.fillRect(0,0,1280,800)
    for(const [j,[cx,cz]] of [[210,-476],[4960,-320]].entries()){
      ctx.save()
      ctx.beginPath();ctx.rect(j*640+8,68,624,680);ctx.clip()
      ctx.translate(j*640+320,408);ctx.scale(.4,.4);ctx.translate(-cx,-cz)
      function draw(p,color,width){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath()
        for(const [x,,z] of p)ctx.lineTo(x,z)
        ctx.stroke()
      }
      for(const [k,color] of [['cycle','#509681'],['car','#b5cada'],['bus','#ffa755']]){
        for(const e of data.modes[k]){
          draw(e.p,color,2)
          const [x,,z]=e.p[0],[u,,v]=e.p.at(-1)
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
      for(const r of Object.values(routes))draw(r.points,'#ff496c',5)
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
