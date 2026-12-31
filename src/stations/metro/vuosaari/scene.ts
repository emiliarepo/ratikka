import {Group,Mesh,MeshBasicMaterial} from 'three'
import {positionWorld} from 'three/tsl'
import {dress,ink} from '../../../render/dress.js'
import {initialLevel} from '../../../render/levels.js'
import {ballast} from '../../../render/gpu/ballast.js'
import {alignment} from '../../tunnel/alignment.js'
import type {TrainSpace} from '../../tunnel/train-space.js'
import type {MetroDirection} from '../../../travel/metro/data.js'
import {Batch} from '../../parts/platforms/frame.js'

type TrackDirection=Pick<MetroDirection,'id'|'points'|'stops'|'corridorSections'>
type Eye={x:number;z:number}

const ultra=initialLevel.passes===3
/** The shade of its corners tells how far the bed is from the middle of the track, in thirds of a metre. */
const REACH=4
function layStones(stones:Batch,group:Group){
  if(stones.empty)return ()=>{}
  const free=stones.finish(group),mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial){
    const {colour,height}=ballast(positionWorld.xz,ink.r.mul(REACH))
    dress(mesh.material,{colorNode:colour.mul(height.mul(.5).add(.75))})
  }
  return free
}

/** `taken` is where trains run. Neither walls nor track beds are built there. */
export function branchTracks(directions:TrackDirection[],layer:Group,structures=true,stream=false,taken:TrainSpace=()=>false){
  const spans:{x:number;z:number;build:()=>()=>void;release?:()=>void}[]=[]
  for(const d of directions){
    const path=alignment({id:d.id,points:d.points,stops:[]},[])
    const eager=stream?undefined:new Batch(path.world),bed=stream?undefined:new Batch(path.world)
    for(const section of d.corridorSections??[]){
      const count=Math.ceil((section.toS-section.fromS)/3),step=(section.toS-section.fromS)/count
      // Keep sleeper and light spacing anchored to the original section.
      const draw=(solid:Batch,stones:Batch,first:number,end:number)=>{
        const box=solid.box.bind(solid)
        if(structures&&section.kind==='bridge'){
          const span=section.toS-section.fromS
          const piers=Math.floor(span/42)
          for(let i=1;i<=piers;i++){
            const s=section.fromS+span*i/(piers+1)
            if(s<section.fromS+first*step||(end<count&&s>=section.fromS+end*step))continue
            const base=-path.railPose(s).y-.4
            box(s,base,0,1.48,-1.35-base,1.4,0x96948c)
            box(s,-1.78,0,1.65,.43,4.4,0xa8a496)
          }
        }
        for(let i=first;i<end;i++){
          const s=section.fromS+(i+.5)*step
          const atStation=d.stops.some(t=>Math.abs(t.s-s)<(t.station==='1000117'?117:86))
          if(![-2,-1,0,1,2].some(r=>taken(path.world([s,-.24,r]))))
            if(ultra)for(const side of [-1,1]){
              const wide=structures&&atStation?3.45:section.kind==='covered'?2.35:2.1,a=s-step/2,b=s+step/2,shade=wide/REACH
              stones.quad([a,-.19,0],[b,-.19,0],[b,-.19,side*wide],[a,-.19,side*wide],0xffffff,[0,0,shade,shade])
              if(section.kind!=='covered')stones.quad([a,-.19,side*wide],[b,-.19,side*wide],[b,-.5,side*(wide+.35)],[a,-.5,side*(wide+.35)],0xffffff,[shade,shade,shade,shade])
            }else box(s,-.5,0,step,.26,section.kind==='covered'?4.7:4.2,0x574e49)
          for(let j=-2;j<=2;j++)box(s+step*j/5,-.24,0,.2,.1,2.52,ultra?0x5b534c:0x908781)
          for(const side of [-1,1]){
            if(ultra){
              box(s,-.14,side*.762,step,.13,.07,0x5a4334)
              box(s,-.01,side*.762,step,.01,.06,0xc0bdbc)
            }else box(s,-.14,side*.762,step,.14,.085,0xc0bdbc)
            if(!structures)continue
            if(section.kind==='covered'&&!atStation){
              // Where two lines part or cross, a wall of one tunnel would stand in the way of the other.
              const cuts=Array.from({length:6},(_,j)=>s+step*((j+.5)/6-.5))
              const open=cuts.filter(at=>![0,1,2,3,4].some(h=>taken(path.world([at,h,side*2.35]))))
              if(open.length===cuts.length)box(s,-.4,side*2.35,step,5.45,.16,0x403f43)
              else for(const at of open)box(at,-.4,side*2.35,step/6,5.45,.16,0x403f43)
              // Rastila's covered approach stands clear of the packed cutting.
              if(d.stops.some(t=>t.station==='1000116'&&Math.abs(t.s-s)<170)){
                box(s,-.4,side*2.49,step,5.56,.1,0x9b9a94)
                box(s,5.17,side*1.27,step,.06,2.54,0xa3a29b)
              }
              if(i%4===0&&!taken(path.world([s,3.6,side*2.21])))box(s,3.54,side*2.21,.95,.1,.16,0xffe6bb)
            }
          }
          if(structures&&section.kind==='bridge'){
            box(s,-1.35,0,step,.86,4.8,0x938f86)
            box(s,-.5,2.28,step,1.3,.12,0xa9a7a5)
          }
          if(structures&&section.kind==='covered'&&!atStation)box(s,4.96,0,step,.2,4.72,0x2d2b2e)
        }
      }
      if(eager&&bed)draw(eager,bed,0,count)
      else for(let first=0;first<count;first+=96){
        const end=Math.min(first+96,count)
        const {x,z}=path.railPose(section.fromS+(first+end)*step/2)
        spans.push({x,z,build(){
          const group=new Group(),solid=new Batch(path.world),stones=new Batch(path.world)
          draw(solid,stones,first,end)
          const free=[solid.finish(group),...ultra?[layStones(stones,group)]:[]],dispose=()=>{for(const f of free)f()}
          layer.add(group)
          group.updateMatrixWorld(true)
          return ()=>{group.removeFromParent();dispose()}
        }})
      }
    }
    eager?.finish(layer)
    if(ultra&&bed)layStones(bed,layer)
  }
  return (eye:Eye)=>{
    for(const span of spans){
      const distance=Math.hypot(eye.x-span.x,eye.z-span.z)
      if(!span.release&&distance<1400)span.release=span.build()
      else if(span.release&&distance>1700){
        span.release()
        span.release=undefined
      }
    }
  }
}
