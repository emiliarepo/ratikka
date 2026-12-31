import {texture,vec4} from 'three/tsl'
import {dress} from '../../render/dress.js'
import {initialLevel} from '../../render/levels.js'
import {tracedHere} from '../../render/optics/rooms.js'
import type {Shape} from '../../render/gpu/lit.js'
import type {AtPlatform} from '../../vehicles/long-distance/spec.js'
import type {Position} from '../../vehicles/saloon/index.js'

interface Frame {clock?:number;time?:number;season?:string;hour?:number;night?:number;walker?:Planar|null;trains?:readonly Running[];own?:Running|null;far?:readonly AtPlatform[];
  /** Whether houses hide who stands here. */ covered?(x:number,y:number,z:number):boolean}
import {Box3,Group,Matrix4,MeshBasicMaterial,PlaneGeometry,InstancedMesh,DataTexture,Vector3,type Frustum} from 'three'
import {batches,glideInstances,transform,seed} from '../people/kit.js'
import {Glide} from '../people/glide.js'
import {cleared} from '../people/clear.js'
import {createPeople} from '../people/crowd.js'
import {clear,createFlow,demand,guests,local,loiterers,sample,sitters,standers,under,world,type Loiterer,type Planar,type Running,type Stand,type Station,type StationData} from './flow.js'

function cases(pool:ReturnType<typeof batches>){
  return pool.part(32,({box,ball})=>{
    const ink=0x343338
    box(0xffffff,0,.32,0,.34,.52,.225)
    for(const s of [-1,1]){
      box(0xcccccc,s*.06,.707,.077,.014,.27,.014)
      box(ink,s*.135,.32,-.115,.018,.49,.01)
      for(const d of [-1,1])ball(ink,s*.125,.044,d*.074,.028,.044,.044)
    }
    box(ink,0,.85,.077,.16,.031,.03)
  })
}

function contacts(group:Group,count:number){
  const pixels=new Uint8Array(32*32*4)
  for(let i=0;i<1024;i++){
    const r=((i%32-15.5)**2+((i>>5)-15.5)**2)/256
    pixels[i*4+3]=85*Math.max(0,1-r)**2
  }
  const map=new DataTexture(pixels,32,32)
  map.needsUpdate=true
  const material=new MeshBasicMaterial({map,transparent:true,depthWrite:false})
  // Each figure has a shade of its own below the feet, and in traced light that is enough.
  if(initialLevel.passes===3)dress(material,{colorNode:vec4(0,0,0,texture(map).a.mul(tracedHere().oneMinus()))})
  const mesh=new InstancedMesh(new PlaneGeometry(.89,1.15).rotateX(-Math.PI/2),
    material,count)
  mesh.frustumCulled=false
  group.add(mesh)
  return mesh
}

// Farther than this from the platforms nobody can be made out.
const REACH=210,LUGGAGE=45,ROOM=60
/** The left hand on the handle of a suitcase. */
const holding={left:[-.35,.87,.077]} as const
const outside=({x,z}:Planar)=>Math.hypot(Math.max(0,-400-x,x+190),Math.max(0,-560-z,z+140))
const yardBox=new Box3(new Vector3(-405,-5,-565),new Vector3(-185,20,-135))
/** The benches of the halls are a little higher than the seat of a figure. */
const SEAT=.05
const still=(p:Loiterer):ReturnType<typeof sample>=>({...world(p.u,p.v),y:under(p.u,p.v)+(p.sits?SEAT:0),yaw:p.yaw+.052,id:p.id,speed:0,pose:p.sits?'sit' as const:'wait' as const,distance:0})

const scratch=new Matrix4()

export function createTravellers(terminus:Station,data:StationData|null|undefined,stands:readonly Stand[]=[],share=1,mobile=false,light?:Shape){
  const group=new Group()
  group.name='Matkustajat'
  const glide=mobile?new Glide():undefined
  const flow=createFlow(terminus,data,stands,share),others=[...loiterers(terminus,data,stands),...sitters(),...guests(),...standers()],pool=batches(group,glide,light)
  const people=createPeople(group,pool.part,glide,light),luggage=cases(pool)
  const colors=[0xba5336,0x366779,0x494257,0xc0995b,0x667759]
  const shadows=contacts(group,192),shadowOwners:number[]=[]
  /** Suitcases that roll now, for the ears. */
  const rolling:{id:number;x:number;y:number;z:number;speed:number}[]=[]
  let away=true,lastClock=NaN,stepTick=0
  for(const mesh of group.children)mesh.castShadow=false
  function update(ctx:Frame,eye:Position,ahead?:Position,frustum?:Frustum){
    if(!glide||(stepTick&1)===0)rolling.length=0
    group.visible=!!data?.pads?.length&&outside(eye)<REACH&&(!frustum||frustum.intersectsBox(yardBox))
    if(!group.visible){away=true;lastClock=NaN;return}
    const time=ctx.clock??ctx.time??0,hour=ctx.hour??12,level=demand(hour)*share,season=ctx.season??'summer'
    const elapsed=time-lastClock,tick=stepTick++
    if(glide&&(tick&1)===1&&!away&&elapsed>0&&elapsed<=1){
      people.step()
      pool.step()
      if(shadows.count)glideInstances(shadows,shadowOwners,glide)
      return
    }
    lastClock=time
    glide?.begin(elapsed,(tick&1)===0)
    pool.reset()
    people.begin(ctx.night)
    shadows.count=0
    flow.update({clock:time,hour,eye,walker:ctx.walker,trains:ctx.trains,own:ctx.own,far:ctx.far})
    // As the hours pass, these come and go only where nobody is near enough to notice.
    for(const p of others)if(p.shown!==p.rank<level){
      const {x,z}=world(p.u,p.v)
      if(away||Math.hypot(x-eye.x,z-eye.z)>170)p.shown=!p.shown
    }
    away=false
    const here=local(eye.x,eye.z),nearby=(p:Loiterer)=>Math.hypot(p.u-here.u,p.v-here.v)<ROOM
    function draw(bag:boolean,raw:ReturnType<typeof sample>){
      if(cleared(raw.x,raw.y,raw.z))return
      const a=glide?glide.place('person',raw):raw
      if(shadows.count<shadows.instanceMatrix.count){
        shadowOwners[shadows.count]=glide?.slot??-1
        shadows.setMatrixAt(shadows.count++,transform(null,a.x,a.y+.018,a.z,0,a.yaw,0,1,1,1,scratch))
      }
      if(bag&&(eye.x-a.x)**2+(eye.z-a.z)**2<LUGGAGE**2){
        const x=a.x-.36*Math.cos(a.yaw),z=a.z+.36*Math.sin(a.yaw),{u,v}=local(x,z)
        if(clear(terminus,u,v)&&!(ctx.walker&&(ctx.walker.x-x)**2+(ctx.walker.z-z)**2<.65)){
          luggage(transform(null,x,a.y,z,0,a.yaw,0,1,1,1,scratch),colors[seed(a.id)%colors.length])
          a.hands=holding
          if(raw.speed>.3)rolling.push({id:a.id,x,y:a.y,z,speed:raw.speed})
        }
      }
      a.lamps=.3
      const unseen=!!ctx.covered?.(a.x,a.y,a.z)||!!ahead&&(a.x-eye.x)*ahead.x+(a.y-eye.y)*ahead.y+(a.z-eye.z)*ahead.z<-2.5
      people.draw(a,time,season,a.distance,eye,unseen)
    }
    for(const p of flow.people)draw(p.bag,sample(p))
    for(const p of others)if(p.shown&&(!p.near||nearby(p)))draw(p.bag,still(p))
    people.finish()
    const {instanceMatrix:marks,count}=shadows
    shadows.visible=count>0
    marks.clearUpdateRanges()
    marks.addUpdateRange(0,count*16)
    marks.needsUpdate=count>0
    pool.flush()
  }
  function dispose(){
    shadows.material.map?.dispose()
    shadows.material.dispose()
    shadows.geometry.dispose()
    shadows.dispose()
    people.dispose()
    pool.dispose()
  }
  return {group,update,dispose,rolling,get people(){return flow.people}}
}
