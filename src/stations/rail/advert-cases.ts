import type {Group,MeshBasicMaterial} from 'three'
import {xyz,type LinePose,type Point} from '../../render/mesh.js'
import type {Work} from '../../core/works.js'
import {adverts} from '../parts/adverts/index.js'
import {strong,type Poster} from '../../town/adverts/choice.js'
import type {Canopy} from './canopy.js'
import type {StationBatch} from './station-batch.js'
import {doorways,wellPose,type Well} from './stairwell.js'

/** Stations whose platforms have lit advertising cases in photographs, with the number that picks their posters. */
const kinds:Partial<Record<string,{number:string,body:number,posters?:readonly Poster[]}>>={
  // Upright screens on the posts of the canopy.
  'Pasila · Böle':{number:'1',body:0x14171a},
  // Poster cases on feet of their own.
  Leppävaara:{number:'2',body:0x8b9296,posters:strong}
}
const WIDE=1.16,HIGH=1.74,LOW=.52
/** The light of the posters. At night the lamps of the platform shine on them as well, and white paper would glare. */
export const posterLight=(night:number)=>.85-.4*night
/** Metres between the posts of the roof and the middle of a case, and the clear floor that a reader needs. */
const AWAY=.45,ROOM=3
/** The third post faces the start of the platform and the fifth its end. */
const stands=[[2,-1],[4,1]] as const

interface Roof {roof:Canopy,posts:readonly number[],wells?:readonly Well[],shafts?:readonly {pose:LinePose}[]}

/** Hang posters on the platforms of a station that has room for them. */
export function advertCases(roofs:readonly Roof[],m:StationBatch,level:(x:number,z:number,y:number)=>number,
  walls:readonly (readonly [Point,Point])[]=[]){
  const kind=walls.length?{number:'3',body:0,posters:undefined}:kinds[roofs[0]?.roof.name??'']
  if(!kind)return
  const ads=adverts(p=>p,kind.number,kind.posters)
  for(const [a,b] of walls)ads.frame(a,b,1.4)
  for(const {roof:{axis:[a,b]},posts,wells=[],shafts=[]} of roofs){
    const {pose,length}=wellPose({points:[a,b]}),busy=doorways(wells,shafts)
    const floor=(x:number,z:number,s:number)=>level(x,z,a[1]+(b[1]-a[1])*s/length)
    const clear=(s:number,face:number)=>[0,ROOM/2,ROOM].every(d=>{
      const [x,,z]=xyz(pose,0,0,s+face*d)
      return s+face*d>0&&s+face*d<length&&!busy(x,z)
    })&&[.4,.8,1.2,1.6,2].every(d=>[-.4,0,.4].every(r=>{
      // Nothing that the station drew before, such as a mast, stands between a reader and the poster.
      const [x,,z]=xyz(pose,r,0,s+face*d)
      return !m.solid.meets(x,z,floor(x,z,s+face*d))
    }))
    for(const [n,face] of stands){
      const post=posts.slice(n).find(s=>clear(s+face*AWAY,face))
      if(post===undefined)continue
      const s=post+face*AWAY,[x,,z]=xyz(pose,0,0,s)
      const p={...pose,y:floor(x,z,s)}
      m.solid.whole(()=>{
        m.solid.axis(p,0,LOW+HIGH/2,s,WIDE+.16,HIGH+.22,.17,kind.body)
        for(const r of [-.42,.42])m.solid.axis(p,r,LOW/2-.05,s,.11,LOW,.13,kind.body)
      })
      // As people see it, from the left to the right.
      const edge=(side:number):Point=>xyz(p,-side*face*WIDE/2,LOW,s+face*.092)
      ads.frame(edge(-1),edge(1),HIGH)
    }
  }
  // Nothing here waits for a frame, so every step is work.
  return function*(root:Group,paper:MeshBasicMaterial[]):Work<()=>void>{
    const steps=ads.finishing(root,paper)
    for(;;){
      const step=steps.next()
      if(step.done)return step.value
      yield
    }
  }
}
