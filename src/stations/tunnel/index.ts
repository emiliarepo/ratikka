import {Color,DataTexture,Group,LinearMipmapLinearFilter,Mesh,MeshBasicMaterial,RepeatWrapping} from 'three'
import {initialLevel} from '../../render/levels.js'
import {bedded,bored} from './walls.js'
import {Batch,stationRoom,type Point} from '../parts/platforms/frame.js'
import type {Station} from '../parts/platforms/index.js'
import {sidingBore} from './siding.js'
import type {TapiolaPocket} from '../../travel/metro/tapiola-service.js'
import {HALL,facesMouth,inBore,type Eye,type Mouth} from '../../core/tunnel-sight.js'
import {alignment,type Direction} from './alignment.js'
import {freezeStaticSubtree,markStaticLayer} from '../../render/gpu/still.js'

type Track=ReturnType<typeof alignment>
type Portal=Track['halls'][number]['entry']
const sides=[-1,1]
const bay=6
const ultra=initialLevel.passes===3

function aggregate(){
  const n=256,data=new Uint8Array(n*n*4)
  let seed=891
  function noise(){
    seed=Math.imul(seed,1664525)+1013904223|0
    return (seed>>>0)/4294967296
  }
  const streak=Array.from({length:n},()=>noise())
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n)
    const c=128+noise()*85+streak[x]*22+13*Math.cos(x*.17+Math.sin(y*.08))
    data[4*i]=data[4*i+1]=data[4*i+2]=c
    data[4*i+3]=255
  }
  const map=new DataTexture(data,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

function section(group:Group,track:Track,start:number,end:number,hall:boolean,high:boolean,map:DataTexture,
                 entry?:Portal,exit?:Portal,junction?:ReturnType<typeof sidingBore>){
  // At Kivenlahti the down escalator shares a wall with the inbound bore.
  // Keep the lining and its fittings outside the shaft until the stairs clear the crown.
  const last=track.halls.at(-1)
  const terminal=!hall&&last?.station==='2000111'&&last.entry===exit
  const world=terminal?([s,h,r]:Point)=>{
    const inset=Math.min(1,Math.max(0,(s-end+14)/5))
    return track.world([s,h,r+Math.max(0,-r-1.6)*.76*inset])
  }:track.world
  const solid=new Batch(world),rock=new Batch(p=>p,map),stones=ultra?new Batch(p=>p,map):rock,deep=ultra?-.18:-.37
  const box=solid.box.bind(solid)
  const branch=track===junction?.approach||track===junction?.departure
  const fork=(s:number)=>branch||junction?.inJunction(track,s)
  const points=junction?.switches?.get(track)
  const count=Math.ceil((end-start)/2)
  function portalDistance(s:number){
    let distance=Infinity
    for(const h of track.halls)distance=Math.min(distance,Math.abs(h.entry.s-s),Math.abs(h.exit.s-s))
    return distance
  }
  const fade=(s:number)=>branch?1:Math.min(1,s/65,(track.end-s)/65)**2
  function light(s:number,r:number){
    if(hall)return .75+.13*Math.cos(s*1.6)
    const lamp=Math.round(s/18)
    const near=lamp%2===0?1:-1
    const glow=portalDistance(18*lamp)<4?0:Math.exp(-((s-lamp*18)**2)/14)
    const spill=Math.max(0,1-portalDistance(s)/14,1-track.daylight(s)/32)
    return fade(s)*(.105+.62*spill+glow*(.47+.13*near*r))
  }
  function profile(s:number,h:number,r:number):Point{
    const portal=s===start?entry:s===end?exit:undefined
    if(portal)return portal.point(h,r<0?0:4.7)
    return world([s,h,r])
  }
  const arch:Point[]=[]
  // First component is distance around the lining, followed by height and lateral offset.
  arch.push([0,-.37,-2.82],[3.57,3.2,-2.82])
  const steps=high?12:8
  for(let j=1;j<=steps;j++){
    const t=j*Math.PI/steps
    arch.push([3.57+7.6*j/steps,3.2+2.35*Math.sin(t),-2.82*Math.cos(t)])
  }
  arch.push([14.74,-.37,2.82])
  function lining(s:number,j:number):Point{
    const portal=s===start?entry:s===end?exit:undefined
    const [,h,r]=arch[j]
    if(!portal)return world([s,h,r])
    if(j===0||j===arch.length-1)return profile(s,h,r)
    if(j===1||j===steps+1)return portal.point(3.2,r<0?0:4.7)
    return portal.point(5.25,4.7*(j-2)/(steps-2))
  }
  if(!hall)for(const portal of [entry,exit]){
    if(!portal)continue
    // A hall's straight trackside wall can stand a few centimetres beyond the mouth of a tapered platform.
    rock.quad(portal.point(5.25,0),portal.point(5.25,4.95),portal.point(5.29,4.95),portal.point(5.29,0),0x474340)
    rock.quad(portal.point(-.6,4.7),portal.point(-.6,4.95),portal.point(5.29,4.95),portal.point(5.29,4.7),0x474340)
  }
  for(let i=0;i<count;i++){
    const a=start+(end-start)*i/count,b=i+1===count?end:start+(end-start)*(i+1)/count
    const la=light(a,0),lb=light(b,0)
    let from=a,to=b
    function strip(r:number,h:number,u:number,v:number,tint:number,gain=1){
      solid.quad([from,h,r],[to,h,r],[to,v,u],[from,v,u],tint,[la*gain,lb*gain,lb*gain,la*gain])
    }
    const edge=(s:number,side:number)=>{
      if(points)return world([s,deep,points.bed(s)[side<0?0:1]])
      // Lift the bed away from the flat liner floor on the graded approach.
      if(track.daylight(s)<10)return world([s,Math.max(deep,-.37+.13*(1-track.daylight(s)/10)),side*2.82])
      if(!hall||s===start&&entry||s===end&&exit)return profile(s,deep,side*2.82)
      return world([s,deep,side<0?-1.7:3.05])
    }
    if(ultra)stones.quad(edge(a,-1),edge(b,-1),edge(b,1),edge(a,1),0xffffff,[la,lb,lb,la],1,hall?4.75:5.64,hall?-1.7:-2.82)
    else rock.quad(edge(a,-1),edge(b,-1),edge(b,1),edge(a,1),0x72695e,[la,lb,lb,la],1,2.7)
    const p=track.pose(a-2),q=track.pose(b+2),m=track.pose((a+b)/2)
    const turn=(m.x-p.x)*(q.z-p.z)-(m.z-p.z)*(q.x-p.x)
    for(const k of sides)for(const [u,v] of points?.rail(a,b,k)??[[0,1]]){
      from=a+(b-a)*u;to=a+(b-a)*v
      const r=k*.762
      strip(r-.08,-.16,r+.08,-.16,0x4c3a31)
      strip(r-.025,-.16,r-.025,-.018,ultra?0x5a4334:0x905e42)
      strip(r+.025,-.16,r+.025,-.018,ultra?0x4c392d:0x805239)
      strip(r-.04,-.023,r+.04,-.023,0x816a54)
      const wear=r-k*(.04-(k*turn<-.001?.033:.018))
      strip(r+k*.04,0,wear,0,0x949695,1.3)
      strip(wear,0,r-k*.04,0,0xe3eef4,2.5)
      if(high)for(const side of sides)strip(r+side*.04,-.023,r+side*.04,0,0xc0ad98)
    }
    from=a;to=b
    if(!points||points.third(a)&&points.third(b)){
      strip(1.31,.16,1.49,.16,0xe2bb77)
      strip(1.31,.16,1.31,.05,0x81725f)
      strip(1.31,.05,1.49,.05,0x413e39)
    }
    if(hall||fork((a+b)/2))continue
    for(let j=1;j<arch.length;j++){
      const [u,,r]=arch[j-1],[v,,t]=arch[j]
      const gain=(n:number,s:number,x:number)=>light(s,x)*(n===0||n===arch.length-1?.28:.64+.36*Math.abs(x)/2.82)
      rock.quad(lining(a,j-1),lining(b,j-1),lining(b,j),lining(a,j),0x938e86,
        [gain(j-1,a,r),gain(j-1,b,r),gain(j,b,t),gain(j,a,t)],.5,(v-u)/4,u/4)
    }
    for(const k of sides){
      if((entry&&a-start<3)||(exit&&end-b<3))continue
      strip(k*2.8,.29,k*2.32,.29,0x999590)
      strip(k*2.32,.29,k*2.32,-.37,0x504b48)
      strip(k*2.32,.295,k*2.39,.295,0xe8c786)
      for(const h of high?[.74,.86,.98,1.14,2.92,3.02]:[.8,.96,2.92]){
        strip(k*2.71,h,k*2.71,h+.075,h===1.14?0xcd7c42:0x28272a)
        strip(k*2.71,h+.075,k*2.82,h+.075,0x807d79)
      }
    }
  }
  for(let i=Math.ceil(start/.65);i*.65<end;i++){
    const s=i*.65
    if(!branch&&(s<track.start+.2||s>track.limit-.2))continue
    const reach=points?.sleeper(s)
    if(reach===null)continue
    const [lo,hi]=reach?.long?[reach.lo,reach.hi]:[-1.23,1.23]
    const l=light(s,0)
    const tint=new Color(ultra?0x4f4843:0x756d68).multiplyScalar(l).getHex()
    const shade=(color:number)=>new Color(color).multiplyScalar(fade(s)).getHex()
    solid.quad([s-.11,-.165,lo],[s+.11,-.165,lo],[s+.11,-.165,hi],[s-.11,-.165,hi],tint)
    for(const k of sides){
      const x=s+k*.11
      solid.quad([x,-.165,lo],[x,-.165,hi],[x,-.37,hi],[x,-.37,lo],shade(0x19191b))
      if(high&&!reach?.long)box(s,-.164,k*.89,.13,.048,.095,shade(0x443930))
    }
    if(i%4===0&&(!points||points.third(s)))box(s,-.35,1.4,.15,.4,.15,shade(0x494345))
  }
  if(!hall){
    for(let i=Math.ceil(start/bay);i*bay<end;i++){
      const s=i*bay
      if(fork(s)||track.daylight(s)<7||Math.min(s,track.end-s)<38||portalDistance(s)<4)continue
      const lit=i%3===0,k=i%2===0?1:-1
      for(let j=1;j<arch.length;j++){
        const [,h,r]=arch[j-1],[,v,u]=arch[j]
        const rib=(x:number,y:number,z:number):Point=>[x,y-.08*Math.max(0,y-3.2),z*.958]
        solid.quad(rib(s-.09,h,r),rib(s+.09,h,r),rib(s+.09,v,u),rib(s-.09,v,u),lit?0x534e49:0x222326)
        solid.quad(rib(s-.09,h,r),rib(s-.09,v,u),[s-.09,v,u],[s-.09,h,r],0x18181a)
      }
      for(const side of sides){
        box(s,.63,2.62*side,.12,.65,.1,lit?0x64605c:0x343338)
        box(s,1.67,2.64*side,.1,.18,.13,lit?0xf9d58b:0x9d804d)
      }
      if(lit){
        box(s,2.4,k*2.61,1.48,.29,.26,0x4b5155)
        box(s,2.45,k*2.46,1.35,.15,.08,0xfff5dc)
        solid.quad([s-.66,2.47,k*2.416],[s+.66,2.47,k*2.416],[s+.66,2.58,k*2.416],[s-.66,2.58,k*2.416],0xfff9e3,[3,3,3,3])
        box(s,2.4,k*2.48,1.35,.05,.1,0xc9bb99)
      }
      if(i%6===2){
        const next=track.halls.find(h=>h.entry.s>s)
        const previous=track.halls.findLast(h=>h.exit.s<s)
        const direction=(next?.entry.s??Infinity)-s<s-(previous?.exit.s??-Infinity)?1:-1
        box(s,1.48,-2.57,.96,.46,.12,0x136448)
        for(const side of sides){
          const x=s+.29*direction,y=1.71+side*.17
          solid.quad([x,1.71,-2.49],[x-.12*direction,1.71,-2.49],
            [s-.05*direction,y,-2.49],[s+.07*direction,y,-2.49],0xe2f8d4)
        }
        box(s-.07*direction,1.68,-2.5,.57,.06,.04,0xe2f8d4)
      }
    }
    for(const s of [start,end]){
      if(track.daylight(s)===0){
        // Close the step to the city's higher slab and its sloped shoulders.
        solid.quad([s,-.24,-1.42],[s,-.24,1.42],[s,-.14,1.42],[s,-.14,-1.42],0x605e5a)
        for(const k of sides){
          solid.quad([s,-.52,k*1.42],[s,-.52,k*1.75],[s,-.51,k*1.75],[s,-.14,k*1.42],0x4f4c48)
        }
      }else if(!branch&&(s===0||s===track.end)){
        solid.quad([s,-1,-3],[s,-1,3],[s,6,3],[s,6,-3],0x000000)
      }
    }
  }
  if(ultra&&!hall)for(let i=Math.ceil(start/1.5);i*1.5<end;i++){
    const s=i*1.5
    if(fork(s)||track.daylight(s)<7||portalDistance(s)<4)continue
    // Brackets carry the cables, and a water pipe for the fire brigade runs along one side.
    const shade=new Color(0x6b6a68).multiplyScalar(light(s,0)*1.3).getHex()
    for(const side of sides){
      box(s,.7,2.69*side,.05,.55,.09,shade)
      box(s,2.88,2.69*side,.05,.24,.09,shade)
    }
    if(i%4===0)box(s,2.02,-2.68,.09,.19,.2,shade)
    const l=light(s,-1),m=light(s+1.5,-1),r=.055,ring=(k:number,x:number):Point=>[Math.min(end,x),2.12+r*Math.sin(k*Math.PI/4),-2.64+r*Math.cos(k*Math.PI/4)]
    for(let k=0;k<8;k++)solid.quad(ring(k,s),ring(k,s+1.5),ring(k+1,s+1.5),ring(k+1,s),0x8c2a22,[l,m,m,l].map(v=>v*(.75+.25*Math.sin(k*Math.PI/4))) as [number,number,number,number])
  }
  const release=[solid.finish(group),rock.finish(group)]
  if(ultra){
    for(const o of group.children)if(o instanceof Mesh&&o.material instanceof MeshBasicMaterial)bored(o.material)
    release.push(stones.finish(group))
    const bed=group.children.at(-1)
    if(bed instanceof Mesh&&bed.material instanceof MeshBasicMaterial)bedded(bed.material)
  }
  return ()=>{for(const free of release)free()}
}

export type BoreDrawChunk={
  readonly direction:0|1;readonly a:number;readonly b:number;readonly hall?:string
  readonly track:Track;readonly entry?:Portal;readonly exit?:Portal
}
/** Exact draw inputs, also used to inspect output ownership without
 * inventing a second set of rail boundaries. */
export function boreDrawPlan(directions:readonly Direction[],stations:readonly Station[]){
  const out:BoreDrawChunk[]=[],shells=stations.map(station=>stationRoom(station).shell)
  for(const direction of directions){
    const other=directions.find(d=>d.id!==direction.id)
    const mouth=other?.bore?.[1-other.id]
    const sample=other?.points.find(p=>p[0]===mouth)
    const track=alignment(direction,shells,sample&&[sample[1],sample[2],sample[3]])
    function span(start:number,end:number,hall?:string,entry?:Portal,exit?:Portal){
      const n=Math.ceil((end-start)/72)
      for(let i=0;i<n;i++){
        const a=start+(end-start)*i/n,b=i===n-1?end:start+(end-start)*(i+1)/n
        out.push({direction:direction.id,a,b,hall,track,entry:i===0?entry:undefined,exit:i===n-1?exit:undefined})
      }
    }
    let previous:Portal|undefined
    for(const hall of track.halls){
      span(previous?.s??track.start,hall.entry.s,undefined,previous,hall.entry)
      span(hall.entry.s,hall.exit.s,hall.station,hall.entry,hall.exit)
      previous=hall.exit
    }
    span(previous?.s??track.start,track.limit,undefined,previous)
  }
  return out
}

export function createBores({directions,stations,tapiolaPocket:pocket}:{readonly directions:readonly Direction[];
    readonly stations:readonly Station[];readonly tapiolaPocket?:TapiolaPocket},quality:'light'|'high'){
  const group=new Group(),map=aggregate()
  markStaticLayer(group)
  const plan=boreDrawPlan(directions,stations)
  const track=(id:number)=>plan.find(p=>p.direction===id)!.track
  const junction=pocket?sidingBore(pocket,track(0),track(1),map):undefined
  const release=new Map<Group,()=>void>()
  if(junction){
    group.add(junction.group)
    for(const {track,from,to} of junction.rails){
      const rail=new Group()
      junction.group.add(rail)
      release.set(rail,section(rail,track,from,to,false,quality==='high',map,undefined,undefined,junction))
      freezeStaticSubtree(rail)
    }
  }
  function compile({group,owner}:{group:Group;owner:BoreDrawChunk}){
    if(release.has(group))return
    const {track,a,b,hall,entry,exit}=owner
    release.set(group,section(group,track,a,b,!!hall,quality==='high',map,entry,exit,junction))
    freezeStaticSubtree(group)
  }
  const chunks=plan.map(owner=>{
    const {track,a,b}=owner
    const part=new Group(),centre=track.pose((a+b)/2),radius=(b-a)/2
    group.add(part)
    const chunk=Object.freeze({group:part,centre,radius,owner:Object.freeze(owner)})
    part.visible=false
    freezeStaticSubtree(part)
    return chunk
  })
  // A lining is only seen from its own tunnel, a hall or an open mouth. From
  // inside the rock around it, its outside would float in the air.
  const mouths=[0,1].flatMap((id):Mouth[]=>{
    const t=plan.find(p=>p.direction===id)?.track
    return t?[
      ...t.start>0?[{at:t.pose(t.start),inner:t.pose(t.start+30)}]:[],
      ...t.limit<t.end?[{at:t.pose(t.limit),inner:t.pose(t.limit-30)}]:[]
    ]:[]
  })
  function open(eye:Eye){
    if(mouths.some(m=>facesMouth(eye,m,true)))return true
    if(junction?.visible(eye.x,eye.y))return true
    return chunks.some(({centre,radius,owner:{track,a,b,hall}})=>{
      const away=Math.hypot(centre.x-eye.x,centre.z-eye.z)-radius
      if(away>HALL)return false
      if(hall)return true
      for(let s=a;s<b;s+=6)if(inBore(eye,track.pose(s),track.pose(Math.min(b,s+6))))return true
      return false
    })
  }
  let live=true
  const result={group,chunks:Object.freeze(chunks),
    update({x,y,z}:Eye,buried=false){
      if(!live)return
      const shut=buried&&!open({x,y,z})
      let anyVisible=false
      if(junction){
        junction.group.visible=junction.visible(x,y)
        anyVisible=junction.group.visible
      }
      for(const chunk of chunks){
        const {group,centre,radius}=chunk
        const height=Math.abs(y-centre.y)
        if(height>=15&&!group.children.length){group.visible=false;continue}
        const distance=Math.hypot(x-centre.x,z-centre.z)-radius
        group.visible=height<15&&distance<190&&!shut
        if(group.visible){
          anyVisible=true
          compile(chunk)
        }
        // Keep two extra 72 m sections behind a reversing train.
        else if(distance>190+144&&group.children.length){
          release.get(group)?.()
          release.delete(group)
          group.clear()
          freezeStaticSubtree(group)
        }
      }
      result.group.visible=anyVisible
    },
    dispose(){
      if(!live)return
      live=false
      group.removeFromParent()
      group.clear()
      junction?.dispose()
      for(const free of release.values())free()
      release.clear()
      map.dispose()
    }
  }
  return result
}
