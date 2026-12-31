import {FrontSide,Mesh,type Group} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {float,length,positionLocal,smoothstep,vec2} from 'three/tsl'
import type {Work} from '../../../core/works.js'
import {ink} from '../../../render/dress.js'
import {grain} from '../../../render/gpu/grain.js'
import {Batch,type Point} from './frame.js'

/* What years of use leave behind. Every mark lies in one fixed place, as a cleaner misses the same corners each night. */

/** A mark on the floor around (x,z), so many metres along the platform and across it. */
export interface Stain {x:number;z:number;long:number;wide:number}

// Red and green say where in the mark a place is.
const corners=[0x000000,0xff0000,0xffff00,0x00ff00] as const

function sheet(color:number,strength:number,kind:'spill'|'dust'){
  const p=positionLocal,coarse=grain(p.xz.mul(1.7)),fine=grain(p.xz.mul(7.3)),grit=grain(p.xz.mul(31))
  const material=new MeshBasicNodeMaterial({color,side:FrontSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  if(kind==='dust'){
    // Dust has no edge of its own. It is thickest against the wall.
    const ends=smoothstep(0,.04,ink.r).mul(smoothstep(0,.04,ink.r.oneMinus()))
    material.opacityNode=ink.g.mul(.65).add(.35).mul(coarse.mul(.7).add(fine.mul(.3)).add(.25)).mul(grit.mul(.4).add(.7)).mul(ends).mul(strength).min(.9)
  }else{
    // The rim of a spill wanders, and a few drops lie apart from it.
    const away=length(vec2(ink.r,ink.g).mul(2).sub(1)).add(coarse.sub(.5).mul(.7)).add(fine.sub(.5).mul(.35))
    const pool=smoothstep(.95,.35,away),drops=smoothstep(.74,.8,fine).mul(smoothstep(1.05,.7,away)).mul(.6)
    material.opacityNode=pool.mul(coarse.mul(.6).add(.4)).max(drops).mul(grit.mul(.45).add(.72)).mul(float(strength))
  }
  return material
}

function* spread(group:Group,batch:Batch,material:MeshBasicNodeMaterial):Work<()=>void>{
  if(batch.empty){material.dispose();return ()=>{}}
  const before=new Set(group.children),free=yield* batch.finishing(group)
  for(const mesh of group.children)if(!before.has(mesh)&&mesh instanceof Mesh){
    mesh.material.dispose()
    mesh.material=material
    mesh.renderOrder=1
  }
  return ()=>{free();material.dispose()}
}

/** Coffee, chewing gum and wet shoes: dark marks on the floor below the benches and around the columns. */
export function* layStains(group:Group,world:(p:Point)=>Point,stains:readonly Stain[],y=0,strength=.42):Work<()=>void>{
  const batch=new Batch(world)
  for(const {x,z,long,wide} of stains){
    const [l,r,b,f]=[x-long/2,x+long/2,z-wide/2,z+wide/2]
    batch.quad([l,y+.004,b],[l,y+.004,f],[r,y+.004,f],[r,y+.004,b],[corners[0],corners[1],corners[2],corners[3]])
  }
  return yield* spread(group,batch,sheet(0x1a1511,strength,'spill'))
}

/** A flat top that nobody wipes, from `from` to `to` along the platform. The dust lies thickest at `back`. */
export interface Ledge {from:number;to:number;front:number;back:number;y:number}
export function* layDust(group:Group,world:(p:Point)=>Point,ledges:readonly Ledge[]):Work<()=>void>{
  const batch=new Batch(world)
  for(const {from,to,front,back,y} of ledges){
    const flip=back<front,[a,b]=flip?[to,from]:[from,to]
    batch.quad([a,y+.004,front],[a,y+.004,back],[b,y+.004,back],[b,y+.004,front],
      flip?[0xff0000,0xffff00,0x00ff00,0x000000]:[0x000000,0x00ff00,0xffff00,0xff0000])
  }
  return yield* spread(group,batch,sheet(0x8d8578,.75,'dust'))
}
