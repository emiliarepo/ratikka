import * as T from 'three'
import {finite,list,record} from '../core/rc.js'
import {asset,cityResponse} from '../town/ground/files.js'
import {cellKey} from '../town/ground/spatial.js'
import {contactShade} from '../render/dress.js'
import {paint} from '../render/mesh.js'
import type {Solid} from '../town/ground/solids.js'
import type {Stop} from '../town/buildings/shopfronts/pavement.js'
import type {createWalkers} from '../life/walkers/index.js'
import type {StreetPerson} from '../life/people/index.js'
import type {Spot} from '../life/walkers/windows.js'
import {browsers,counterOf,isMarket,layMarket,sellerOf,TENT,trading,type Goods,type Name,type Plaza,type Stall} from '../town/streets/market/index.js'
import {farTent,shapeOf,tent,wares} from '../town/streets/market/shapes.js'
import type {CityView} from './city.js'

/** Metres of the map in one file of names, and how near a square has to be before it is looked up and laid out. */
const FILE=1024,AHEAD=260
/** Two names this near each other belong to the same square. */
const SAME=160
const MOST=44
/** Metres to which a phone draws the poles and folds of a tent. */
const FOLDS=40
type Part=Goods|'tent'|'far tent'
interface Square {name:Name;stalls?:Stall[];job?:ReturnType<typeof layMarket>;walkers?:unknown;change?:number;open:Set<Stall>;hour:number}

function namesOf(raw:unknown):Name[]{
  if(!record(raw)||!list(raw.names))return []
  return raw.names.flatMap((row):Name[]=>{
    if(!list(row))return []
    const [name,x,z,angle,length]=row
    return typeof name==='string'&&isMarket(name)&&finite(x)&&finite(z)&&finite(angle)&&finite(length)?[[name,x,z,angle,length]]:[]
  })
}

export type Markets=ReturnType<typeof markets>
/** Tents, counters and goods on the squares near the eye. */
export function markets(city:CityView,stops:readonly Stop[],walkersOf:()=>ReturnType<typeof createWalkers>|undefined){
  const group=new T.Group(),material=paint(),squares:Square[]=[],asked=new Set<string>()
  /** Files on their way. The pool has to look again when they are here. */
  let coming=0
  group.name='Market'
  const made=new Map<Part,T.InstancedMesh>()
  const pool=(kind:Part)=>{
    let mesh=made.get(kind)
    if(!mesh){
      const shape=shapeOf(kind==='tent'?tent:kind==='far tent'?farTent:wares[kind]).mesh(material,kind)!
      mesh=new T.InstancedMesh(shape.geometry,material,MOST)
      mesh.name=kind
      mesh.receiveShadow=true
      // Three starts with a full pool.
      mesh.count=0
      made.set(kind,mesh)
      group.add(mesh)
    }
    return mesh
  }
  const plane=new T.PlaneGeometry(3.7,3).rotateX(-Math.PI/2)
  plane.setAttribute('color',new T.Float32BufferAttribute([0,0,.5,1,0,.5,0,1,.5,1,1,.5],3))
  const shade=new T.InstancedMesh(plane,contactShade(),MOST)
  shade.name='Market contact shadows'
  shade.visible=false
  group.add(shade)

  async function ask(key:string){
    asked.add(key)
    coming++
    try{
      for(const name of namesOf(await (await cityResponse(asset('map-'+key+'.rc'))).json()))
        if(!squares.some(s=>s.name[0]===name[0]&&Math.hypot(s.name[1]-name[1],s.name[2]-name[2])<SAME))squares.push({name,open:new Set(),hour:NaN})
    }catch{
      // Past the edge of the map there are no names, and without them there is no market.
    }
    coming--
    arrived=true
  }
  const plaza=():Plaza=>({
    surface:(x,z)=>city.ground.surface(x,z),
    clear(x,y,z){
      if(!city.banks.clearOfTracks(x,y,z))return false
      if(stops.some(({origin:p,sign})=>Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)<26&&Math.abs((x-p.x)*p.tz-(z-p.z)*p.tx)<(sign.width??3.8)+2))return false
      const tile=city.ground.tiles.get(cellKey(x,z))
      return !!tile&&!tile.props.some(([kind,px,,pz])=>Math.hypot(px-x,pz-z)<(kind==='parked_car'?2.8:kind==='zebra'?5:kind==='rack'||kind==='seat'?1.4:.5))&&
        !tile.plants.some(([px,,pz,h])=>h>1&&Math.hypot(px-x,pz-z)<.6)
    },
    ways:(x,z,reach)=>walkersOf()?.ways(x,z,reach)??[]
  })
  const matrix=new T.Matrix4(),scale=new T.Vector3(),bounds=new T.Sphere(),tint=new T.Color()
  let near:{stall:Stall;d:number}[]=[],arrived=false
  /** Where the eye was, and whether it has only just come here. Then the stalls are not to be waited for. */
  let x=Infinity,z=Infinity,fresh=true

  /** Returns whether there is more to do in the next frame. */
  function update(eye:{x:number;y:number;z:number},clip:T.Frustum,season:string,hour:number,rain:boolean,bodies:Solid[],compact:boolean){
    for(const i of [-AHEAD,AHEAD])for(const k of [-AHEAD,AHEAD]){
      const key=Math.floor((eye.x+i)/FILE)+'-'+Math.floor((eye.z+k)/FILE)
      if(!asked.has(key))void ask(key)
    }
    if((eye.x-x)**2+(eye.z-z)**2>80**2)fresh=true
    x=eye.x;z=eye.z
    const until=performance.now()+(fresh?25:.8),reach=compact?95:170,detail=compact?20:70
    let more=coming>0||arrived
    arrived=false
    near=[]
    for(const square of squares){
      const [,x,z]=square.name
      if((x-eye.x)**2+(z-eye.z)**2>AHEAD**2)continue
      const walkers=walkersOf()
      // The walks can load after the ride begins, and they have to stay free. So can the ground.
      if(square.walkers!==walkers||!square.stalls&&square.change!==city.changed){
        square.job=layMarket(square.name,plaza())
        square.walkers=walkers
        square.change=city.changed
      }
      while(square.job){
        const step=square.job.next()
        if(step.done){
          square.job=undefined
          if(step.value){square.stalls=step.value;square.open.clear();square.hour=NaN}
          break
        }
        if(performance.now()>until){more=true;break}
      }
      const jump=!(Math.abs(hour-square.hour)<.3)
      square.hour=hour
      for(const stall of square.stalls??[]){
        const d=Math.hypot(stall.x-eye.x,stall.z-eye.z)
        bounds.center.set(stall.x,stall.y+1.3,stall.z)
        bounds.radius=2.2
        const seen=d<reach&&clip.intersectsSphere(bounds),want=trading(stall,season,hour,rain)
        // Nobody sees a tent come or go.
        if(want!==square.open.has(stall)&&(jump||!seen)){
          if(want)square.open.add(stall)
          else square.open.delete(stall)
        }
        if(d<reach&&square.open.has(stall))near.push({stall,d})
      }
    }
    if(!more)fresh=false
    near.sort((a,b)=>a.d-b.d)
    near.length=Math.min(near.length,MOST)
    for(const mesh of made.values())mesh.count=0
    shade.count=0
    for(const {stall,d} of near){
      if(d<60)bodies.push(...counterOf(stall))
      bounds.center.set(stall.x,stall.y+1.3,stall.z)
      bounds.radius=3+d*.055
      if(!clip.intersectsSphere(bounds))continue
      matrix.makeRotationY(Math.atan2(stall.fx,stall.fz)).setPosition(stall.x,stall.y,stall.z)
      const cover=pool(compact&&d>FOLDS?'far tent':'tent')
      // Some have been out in the sun for many summers.
      cover.setColorAt(cover.count,tint.setScalar(.86+.14*(stall.seed%17)/16))
      cover.setMatrixAt(cover.count++,matrix)
      if(d<detail){
        const mesh=pool(stall.goods)
        mesh.setColorAt(mesh.count,tint.setScalar(1))
        mesh.setMatrixAt(mesh.count++,matrix)
      }
      if(d<50)shade.setMatrixAt(shade.count++,matrix.scale(scale.set(1,1,1)).setPosition(stall.x,stall.y+.012,stall.z))
    }
    for(const [kind,mesh] of [...made,['shade',shade]] as const){
      mesh.visible=mesh.count>0
      mesh.castShadow=kind!=='shade'&&!compact
      if(!mesh.visible)continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
    return more
  }
  return {group,update,
    /** Whether squares nearby are still being looked up or laid out. */
    get busy(){return coming>0||arrived||squares.some(({job,name})=>job&&(name[1]-x)**2+(name[2]-z)**2<=AHEAD**2)},
    /** Places in front of the counters, for people who pass by. */
    spots:():Spot[]=>near.filter(p=>p.d<60).flatMap(({stall})=>browsers(stall)),
    sellers(clock:number,level:number):StreetPerson[]{
      return near.filter(p=>p.d<[20,32,48][level]).slice(0,[3,6,10][level]).map(({stall})=>{
        const {seed}=stall,at=sellerOf(stall),t=clock*.6+seed%60
        // Something on the counter always has to be put straight.
        const busy=Math.max(0,Math.sin(t*.23)),swing=.12*Math.sin(t)
        return {...at,id:22000000+seed%900000,speed:0,pose:'stand',reach:.35+.65*busy,bow:.05+.13*busy,
          hands:{left:[-.2+swing*.5,.94,-.36],right:[.2+swing,.94,-.4-.06*busy]},look:[.3*Math.sin(t*.31),-.12-.25*busy],
          dress:{kind:'work',second:0xe8e4d8}}
      })
    }}
}
