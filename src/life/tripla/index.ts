import {frustumOf} from '../../render/depth.js'
import type {Camera} from 'three'
import type {StreetPerson,StreetVehicle} from '../people/index.js'

interface Planar {x:number;z:number}
interface Point extends Planar {y:number}
interface Tram extends Point {speed?:number;doors?:number}
interface DeckHit {y:number;blocked?:boolean}
interface DeckGround {
  surface(x:number,z:number,y:number):DeckHit
  pasila?:{surface(x:number,z:number,y:number):DeckHit|null|undefined}
}
interface Frame {
  dt:number;clock?:number;hour?:number;share?:number;camera:Pick<Camera,'position'|'projectionMatrix'|'matrixWorldInverse'|'coordinateSystem'|'reversedDepth'>;
  trams?:readonly (Tram&{key?:string;s?:number})[];walker?:Point|null;
  people:(StreetPerson&{d:number})[];cars:(StreetVehicle&{d:number})[]
  far?:readonly AtPlatform[]
  join?:Parameters<ReturnType<typeof createHall>['update']>[0]['join']
  approach?:Parameters<ReturnType<typeof createHall>['update']>[0]['approach']
}
type Pedestrian=ReturnType<ReturnType<typeof circuit>['at']> & {
  id:number;path:ReturnType<typeof circuit>;pace:number;distance:number;speed?:number;rank:number;out:boolean
}
interface DeckCar {id:number;dir:number;u:number;speed:number;/** Seconds before people on the zebra. */wait:number;active:boolean;braking?:boolean}
interface Pasila {rows:number[][];crossings:Record<string,number[][]>}
function record(value:unknown):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value)
}
function rows(value:unknown,width:number,min:number):value is number[][]{
  return Array.isArray(value)&&value.length>=min&&value.every(
    row=>Array.isArray(row)&&row.length>=width&&row.every(x=>typeof x==='number'&&Number.isFinite(x)))
}
function pasila(value:unknown):value is Pasila{
  return record(value)&&rows(value.rows,11,2)&&record(value.crossings)&&
    Object.values(value.crossings).every(value=>rows(value,1,1))
}

// Feed Neighbours' existing life batches. All measurements here are in Tripla's
// local frame. The city owns both the slab and the separate platform ramps.
import {Frustum,Matrix4,Sphere} from 'three'
import {demand} from '../central-passengers/flow.js'
import {seed} from '../people/kit.js'
import type {AtPlatform} from '../../vehicles/long-distance/spec.js'
import {createHall} from './hall.js'

const c=Math.cos(.233),s=Math.sin(.233)
const world=(u:number,v:number)=>({x:-700+c*u+s*v,z:-3133-s*u+c*v})
const east=(p:Planar)=>(p.x+700)*c-(p.z+3133)*s
const south=(p:Planar)=>(p.x+700)*s+(p.z+3133)*c
const facing=(du:number,dv:number)=>.233+Math.atan2(-du,-dv)
const clamp=(x:number)=>Math.min(1,Math.max(0,x))

// Closed walks. The two sides of each zebra turn onto the end of the
// boarding island outside the rail envelope. The door leaves stay closed.
const walks:readonly (readonly [number,number,readonly (readonly [number,number])[]])[]=[
  [7,1.31,[[-5.4,-60.6],[-5.9,-51],[-8,-39],[-13,-34],[-12.6,-27],[-12.6,-3.65],[-5,-3.65],
    [-4,-2.65],[-11.6,-2.65],[-11.6,-25],[-6.4,-38],[-3.4,-50],[-3.4,-60.6]]],
  [9,1.45,[[52.6,-60.6],[48,-51],[16,-43],[8,-35],[5,-26],[-18,-23],[-53,-30],
    [-71,-39],[-71,-44.3],[-69,-44.3],[-69,-39],[-52,-32],[-18,-25],
    [3,-28],[7,-38],[16,-45],[49,-53.4],[54.4,-60.6]]],
  [6,1.18,[[54.6,-60.6],[53.6,-48],[53,-37],[51,-26],[35,-24],[13,-26],[9,-39],
    [9.4,-47],[-1.9,-56],[-3.6,-60.6],[-5.2,-60.6],[-2.6,-54],[11,-39],[15,-28],
    [35,-26],[49,-28],[51,-37],[51.4,-48],[52.4,-60.6]]],
  [5,1.37,[[-12.2,6.6],[-5,6.6],[-4,5.6],[-11.3,5.6],[-11.3,20.6],
    [6,24.8],[36,25],[57,24.8],[58,26],[34,26],[6,25.9],[-12.2,21.6]]],
  [5,1.26,[[-73,-44.3],[-73,-39],[-93,-31],[-133,-27],[-144,-18],
    [-135,-17],[-119,-23],[-92,-29],[-72,-38],[-72,-44.3]]]
]

function circuit(points:readonly (readonly [number,number])[]){
  let length=0
  const legs=points.map(([u,v],i)=>{
    const [x,z]=points[(i+1)%points.length],d=Math.hypot(x-u,z-v)
    length+=d
    return {u,v,du:(x-u)/d,dv:(z-v)/d,start:length-d,end:length}
  })
  return {length,at(distance:number){
    const leg=legs.find(l=>distance<l.end)??legs[0]
    const {u,v,du,dv,start}=leg
    return {u:u+du*(distance-start),v:v+dv*(distance-start),yaw:facing(du,dv)}
  }}
}

// Road boundaries are columns 3/4 and 9/10. Blend through the lane
// drops under the zebra paint. Centre narrow tapers before the last bend.
function lane(rows:readonly number[][],u:number,dir:number){
  const n=u-rows[0][0],i=Math.floor(n),k=dir<0?3:9
  const at=(j:number)=>rows[i][j]+(rows[i+1][j]-rows[i][j])*(n-i)
  const left=at(k),width=at(k+1)-left
  const split=clamp((u+17)/12)
  const fraction=dir<0?.25+split*clamp((70-u)/10)/4:.5+split/4
  return left+width*(.5+(fraction-.5)*clamp((width-4.1)/1.4))
}

export function createVaihto(paths:unknown,ground:DeckGround){
  if(!record(paths)||!pasila(paths.pasila)||!ground.pasila)return null
  const deckSurface=ground.pasila
  const {rows,crossings}=paths.pasila
  const low=rows[0][0]+4,high=rows[rows.length-1][0]-4
  const stripes=Object.values(crossings).map(line=>line[Math.floor(line.length/2)][0])
  const people:Pedestrian[]=[],cars:DeckCar[]=[]
  for(const [count,pace,points] of walks){
    const path=circuit(points)
    for(let i=0;i<count;i++){
      const distance=path.length*(i+.22+.13*Math.sin(i*12.3+count))/count
      people.push({id:13700000+people.length,path,pace,distance,rank:seed(13700000+people.length)/2**32,out:true,...path.at(distance)})
    }
  }
  for(const [dir,u] of [[-1,53],[-1,-57],[-1,-169],[1,-193],[1,-86],[1,21]]){
    cars.push({id:13701000+cars.length,dir,u,speed:6,wait:0,active:true})
  }

  const hall=createHall(paths,(x,z)=>deckSurface.surface(x,z,NaN)?.y)
  const frustum=new Frustum(),matrix=new Matrix4(),bubble=new Sphere()
  function visible(u:number,v:number,y:number,radius:number){
    const {x,z}=world(u,v)
    bubble.center.set(x,y+.9,z)
    bubble.radius=radius
    return frustum.intersectsSphere(bubble)
  }
  function roadVisible(u:number,dir:number){
    const v=lane(rows,u,dir),{x,z}=world(u,v)
    return visible(u,v,deckSurface.surface(x,z,NaN)?.y??NaN,4)
  }
  function step(dt:number,trams:readonly Tram[],walker:Point|null|undefined){
    for(const p of people){
      if(!p.out)continue
      const distance=(p.distance+p.pace*dt)%p.path.length
      const next=p.path.at(distance)
      // Let a car already committed to the crossing clear it first. After a while, let one that waits have its turn.
      const dir=p.v<0?-1:1
      const [kerb,island]=dir<0?[-13.2,-4.35]:[8.55,14.4],road=(v:number)=>v>kerb&&v<island
      const entering=!road(p.v)&&road(next.v)
      if(entering&&Math.abs(p.u+12)<1&&cars.some(a=>a.active&&a.dir===dir&&(Math.abs(a.u-p.u)<5||a.wait>8))){
        p.speed=0
        continue
      }
      const turn=next.yaw-p.yaw
      next.yaw=p.yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*7)
      Object.assign(p,next,{speed:p.pace,distance})
    }
    for(const a of cars){
      const {dir,u}=a,start=dir<0?high:low,end=dir<0?low:high
      if(!a.active){
        if(roadVisible(start,dir)||cars.some(b=>b.active&&b.dir===dir&&Math.abs(b.u-start)<50))continue
        Object.assign(a,{u:start,active:true,speed:5})
        continue
      }
      let gap=(end-u)*dir,yields=false
      if(gap<.01&&!roadVisible(end,dir)){a.active=false;continue}
      for(const b of cars){
        const ahead=(b.u-u)*dir
        if(b.active&&b.dir===dir&&ahead>0)gap=Math.min(gap,ahead-7)
      }
      for(const p of people){
        if(!p.out||p.speed===0||Math.abs(p.u+12)>1||!(dir<0?p.v>=-16&&p.v<=-2.1:p.v>=5&&p.v<=17))continue
        const ahead=(-12-u)*dir
        if(ahead>4){gap=Math.min(gap,ahead-6.5);yields=true}
      }
      if(walker){
        const w=east(walker),ahead=(w-u)*dir
        if(ahead>0&&ahead<25&&w>=low&&w<=high&&Math.abs(south(walker)-lane(rows,w,dir))<1.85&&
          Math.abs(walker.y-(deckSurface.surface(walker.x,walker.z,NaN)?.y??NaN))<1.5)
          gap=Math.min(gap,ahead-4)
      }
      let target=7.6
      for(const x of stripes){
        const ahead=(x-u)*dir
        if(ahead< -4||ahead>24)continue
        target=Math.min(target,6)
        for(const t of trams){
          if(Math.abs(t.y-31)>5||Math.abs(south(t))>6)continue
          const du=east(t)-x
          if(Math.abs(du)<21+Math.abs(t.speed||0)*1.5){
            target=3.5
            if(ahead>4&&(t.doors??0)>.05)gap=Math.min(gap,ahead-6)
          }
        }
      }
      target=Math.min(target,Math.sqrt(6*Math.max(0,gap)))
      a.braking=target<a.speed-.1||target<.1
      a.speed=Math.min(target,a.speed+1.6*dt)
      a.wait=(-12-u)*dir<=4||(-12-u)*dir>12?0:yields&&a.speed<.1?a.wait+dt:a.wait
      a.u+=dir*Math.min(Math.max(0,gap),a.speed*dt)
    }
  }

  let away=true
  return {update({dt,clock=0,hour=8,share=1,camera,trams=[],walker,people:out,cars:vehicles,join,approach,far=[]}:Frame){
    const focus=camera.position
    if((focus.x+700)**2+(focus.z+3133)**2>500**2){away=true;return}
    frustumOf(frustum,matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera)
    // As the hours pass, people come and go only where nobody sees it.
    const busy=Math.max(.1,demand(hour))
    for(const p of people)if(p.out!==p.rank<busy){
      const {x,z}=world(p.u,p.v)
      if(away||!visible(p.u,p.v,31,1.5)||(focus.x-x)**2+(focus.z-z)**2>250**2)p.out=!p.out
    }
    away=false
    hall.update({dt,clock,level:demand(hour)*share,hour,trains:trams,
      far:far.filter(({doors:[d]})=>d?.open>.6&&Math.hypot(d.x+700,d.z+3300)<600),
      eye:{u:east(focus),v:south(focus),y:focus.y},
      walker:walker&&Math.abs(walker.y-31)<4?{u:east(walker),v:south(walker)}:null,
      seen:(u,v,y)=>visible(u,v,y,1.5),out:out,world,yaw:.233,join,approach})
    for(let t=dt>0&&dt<=1?dt:0;t>0;t-=1/15)step(Math.min(t,1/15),trams,walker)
    function emit(a:Pedestrian|DeckCar,u:number,v:number,yaw:number,car:boolean){
      const {x,z}=world(u,v),d=(focus.x-x)**2+(focus.z-z)**2
      if(!visible(u,v,31,car?8:4))return
      const deck=deckSurface.surface(x,z,NaN)
      if(!deck||deck.blocked)return
      const hit=car?deck:ground.surface(x,z,deck.y)
      if(hit.blocked||Math.abs(hit.y-deck.y)>.4)return
      const actor={id:a.id,x,z,y:hit.y,yaw,d,speed:a.speed??('pace' in a?a.pace:0)}
      if(car&&'dir' in a)vehicles.push({...actor,type:'car',braking:a.braking})
      else out.push({...actor,pose:actor.speed?'walk':'stand'})
    }
    for(const p of people)if(p.out)emit(p,p.u,p.v,p.yaw,false)
    for(const a of cars)if(a.active){
      const v=lane(rows,a.u,a.dir)
      emit(a,a.u,v,facing(a.dir,lane(rows,a.u+a.dir,a.dir)-v),true)
    }
  }}
}
