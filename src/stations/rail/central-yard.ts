import {Float32BufferAttribute,type Group,type Material} from 'three'
import {finite,list,record} from '../../core/rc.js'
import {initialLevel} from '../../render/levels.js'
import {Batch,type Point} from '../../render/mesh.js'
import {glassRoof} from '../../town/landmarks/laiturikatos/extent.js'
import type {YardData} from '../../town/landmarks/yard/data.js'
import {underSky,type Depth} from './exposure.js'
import type {MappedLine} from './turnouts.js'

/** The yard of Helsinki Central is mapped along its platforms, which lie at an angle to the city. */
const c=Math.cos(.052),s=Math.sin(.052),HEAD=3.55
const world=(u:number,v:number,y=HEAD):Point=>[-200+u*c+v*s,y,-100-u*s+v*c]
const mapped=(x:number,z:number)=>[(x+200)*c-(z+100)*s,(x+200)*s+(z+100)*c] as const
/** Metres of a track or of the stones between two points of their own, so that each can tell how deep below the roof it lies. */
const PIECE=12
/** The platforms end here, and so do the stops of the trains. */
const PLATFORMS=-478
/** The stones between two tracks lie so far below the head of the rail. */
const BETWEEN=-.235

const yardData=(value:unknown):value is YardData=>record(value)&&list(value.tracks)&&list(value.branches)&&list(value.spans)&&
  [...value.tracks,...value.branches].every(track=>record(track)&&list(track.points)&&track.points.every(p=>list(p)&&p.every(finite)))
/** The yard whose tracks the railway draws like all others. Only Ultra does, and elsewhere the yard draws plain ones of its own. */
export function yardOf(paths:unknown){
  return initialLevel.passes===3&&record(paths)&&record(paths.rata)&&yardData(paths.yard)?paths.yard:undefined
}

/** The first tracks of the main line lie as close together as those of the yard. */
const THROAT=-560
/** The `lines` of the railway with the tracks of the yard, which the plan joins to them. Their wires hang from masts of their own. */
export const withYard=(lines:readonly MappedLine[],yard:YardData):MappedLine[]=>[...lines.map(line=>line.points.some(([x,,z])=>{
  const [u,v]=mapped(x,z)
  return u>-145&&u<15&&v>THROAT&&v<0
})?{...line,yard:true}:line),...[...yard.tracks,...yard.branches].map(({points})=>({yard:true,electrified:false,
  points:points.flatMap(([u,v],i)=>{
    if(!i)return [world(u,v)]
    const [q,r]=points[i-1],n=Math.max(1,Math.ceil(Math.hypot(u-q,v-r)/PIECE))
    return Array.from({length:n},(_,k)=>world(q+(u-q)*(k+1)/n,r+(v-r)*(k+1)/n))
  })}))]

/** Metres from the open end of the glass roof inwards. Below zero is the open air. */
export function belowGlass(x:number,z:number){
  const [u,v]=mapped(x,z)
  return u>glassRoof.west&&u<glassRoof.east&&v<0?Math.max(-60,Math.min(60,v-glassRoof.north)):-60
}
/** Trains stand on every track beside a platform. */
export function atPlatform(x:number,z:number){
  const [u,v]=mapped(x,z)
  return u>-142&&u<9&&v>PLATFORMS&&v<-60
}

/** The stones that fill the yard from wall to wall. Those of each track lie on them. */
export function yardStones(yard:YardData,root:Group,gravel:Material,depth:Depth){
  const m=new Batch(),lay:number[]=[]
  for(const [kind,,a,b,l,left,r,right] of yard.spans){
    if(kind!=='bed'||a-b<.05)continue
    const n=Math.ceil((a-b)/PIECE)
    for(let i=0;i<n;i++){
      const at=(k:number)=>({v:a+(b-a)*k/n,l:l+(left-l)*k/n,r:r+(right-r)*k/n}),p=at(i),q=at(i+1),y=HEAD+BETWEEN
      m.quad(world(p.l,p.v,y),world(p.r,p.v,y),world(q.r,q.v,y),world(q.l,q.v,y),0xffffff)
      for(const v of [p.v,p.v,q.v,q.v])lay.push(3,0,v>PLATFORMS?1:0)
    }
  }
  const mesh=m.add(root,gravel,'Ratapihan sepeli')
  if(!mesh)return null
  const g=mesh.geometry,p=g.attributes.position,uv=new Float32Array(p.count*2)
  // Metres in the city have lost their last digits here, so they count from a place near by.
  for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)+288;uv[i*2+1]=p.getZ(i)+288}
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setAttribute('lay',new Float32BufferAttribute(lay,3))
  underSky(g,depth)
  return mesh
}
