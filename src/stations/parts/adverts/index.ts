import {initialLevel} from '../../../render/levels.js'
import {Group,Mesh,MeshBasicMaterial} from 'three'
import {Batch,type Point} from '../platforms/frame.js'
import type {Steps} from '../../../core/works.js'
import {arrange,hanging,posters,type Poster} from '../../../town/adverts/choice.js'
import {card,cell,HIGH,posterSheet,WIDE} from '../../../town/adverts/sheet.js'

const white=0xffffff,mount=0x23272a

interface Frame {a:Point;b:Point;h:number}
/** Every frame is a case with its own lamps, so the small print reads on a dark wall as well. */
export const lamps:readonly number[]=[.86,.89,1.17,1.07]

const between=(p:Point,q:Point,t:number):Point=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]
const distance=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
/** A number from 0 to 1 that belongs to a place. */
const chance=(p:Point)=>{
  const s=Math.sin(p[0]*12.9898+p[1]*4.1414+p[2]*78.233)*43758.5453
  return s-Math.floor(s)
}

/** The advertising frames of one station. They share one sheet, one mesh and one draw. The sheet
 * is fetched when the station is built and leaves with it. */
export function adverts(world:(p:Point)=>Point,station:string,all=posters as readonly Poster[],now=Date.now()){
  const frames:Frame[]=[]
  /** A frame from its lower left to its lower right corner, as people see it. */
  function frame(a:Point,b:Point,h:number){
    const n=distance(a,b)>1.2*h?2:1
    for(let i=0;i<n;i++)frames.push({a:between(a,b,i/n),b:between(a,b,(i+1)/n),h})
  }
  /** `outdoors` receives the paper, for a place that has to dim it at night. */
  function* finishing(group:Group,outdoors?:MeshBasicMaterial[]):Steps<()=>void>{
    if(!frames.length||typeof document==='undefined')return ()=>{}
    const names=hanging(station,now,all),sheet=posterSheet(names,initialLevel.compact?.5:1)
    const batch=new Batch(p=>p,sheet.map)
    const chosen=arrange(frames.map(({a,b})=>world(between(a,b,.5))),names.length)
    for(const [i,{a,b,h}] of frames.entries()){
      const wide=distance(a,b),size=Math.min(wide*HIGH/WIDE,h)*.985
      const luck=chance(a),turn=luck<.07?(luck<.035?-1:1)*.014:0
      // Corners in the frame's own plane, from its middle.
      const at=(x:number,y:number):Point=>{const p=between(a,b,.5+x/wide);return world([p[0],p[1]+h/2+y,p[2]])}
      const x=size*WIDE/HIGH/2,y=size/2
      const inner=([[-x,-y],[x,-y],[x,y],[-x,y]] as const).map(([u,v])=>at(u-v*turn,v+u*turn))
      const outer=([[-wide/2,-h/2],[wide/2,-h/2],[wide/2,h/2],[-wide/2,h/2]] as const).map(([u,v])=>at(u,v))
      for(let k=0;k<4;k++){
        const j=(k+1)%4
        batch.quad(outer[k],outer[j],inner[j],inner[k],mount,[lamps[k],lamps[j],lamps[j],lamps[k]],...card)
      }
      const [left,bottom,right,top]=cell(chosen[i])
      // A few have hung in the light for longer than was paid for.
      const tint=luck>.93?0xfff0cc:white
      batch.quad(inner[0],inner[1],inner[2],inner[3],tint,[...lamps],
        right,top-bottom,bottom,left)
    }
    const paper=new Group()
    paper.name='adverts'
    const dispose=yield* batch.finishing(paper)
    if(outdoors)paper.traverse(o=>{if(o instanceof Mesh&&o.material instanceof MeshBasicMaterial)outdoors.push(o.material)})
    sheet.ready(()=>group.add(paper))
    return ()=>{
      sheet.dispose()
      dispose()
    }
  }
  return {frame,finishing}
}
export type Adverts=ReturnType<typeof adverts>
