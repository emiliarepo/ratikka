import type {Group} from 'three'
import {Batch,group,paint,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck} from './access.js'
import type {Work} from './ground-cuts.js'
import {PASILA_SOUTH as SOUTH,PASILA_TOP as TOP,pasilaSouth,southHeight} from './pasila-plan.js'
import {glowing,type StationBatch} from './station-batch.js'

type Place=(u:number,v:number,h:number)=>Point
const {head:HEAD,open:OPEN,foot:FOOT,half:HALF}=SOUTH,LOW=southHeight(FOOT)
const steel=0x354854,brushed=0xaeb2b1,white=0xdcdcd6
/** The stairs are as thick as this, and people walk under them where there is room. */
const THICK=.6,ROOM=1.9

/**
 * Stairs from the way under the balcony of Pasila to the southern ends of the platforms, which lie under the hall.
 * Each stands in a box of glass. OpenStreetMap has their places. The box and the steel are from photographs.
 */
export function* pasilaSouthStairs(root:Group,m:StationBatch,frame:LinePose,point:Place):Work<{surface:(x:number,z:number,y:number)=>ReturnType<ReturnType<typeof accessDeck>>,show:(on:boolean)=>void,dispose:()=>void}>{
  const glass=new Batch(),panes=group('Pasilan eteläportaiden lasit')
  const box=(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>m.axis(frame,u,h,-v,w,t,d,colour)
  const walks:ReturnType<typeof accessDeck>[]=[]
  for(const {id,u,indoors} of pasilaSouth){
    walks.push(accessDeck({id,points:[point(u,FOOT,LOW),point(u,HEAD,TOP)],steps:48,width:HALF*2,covered:false},m))
    m.beam(point(u,FOOT-.9,southHeight(FOOT-.9)-THICK+.1),point(u,HEAD,TOP-THICK),2*HALF+.2,.16,white)
    yield
    const top=indoors?35.8:36.9
    for(const side of [-1,1]){
      const r=u+side*(HALF+.07)
      m.beam(point(r,FOOT,LOW-.12),point(r,HEAD,TOP-.12),.12,.5,brushed)
      // The edge of the floor round the opening.
      box(r,(HEAD+OPEN)/2,TOP-.36,.12,OPEN-HEAD,.74,steel)
      // Glass beside the stairs, as high as the ceiling in the hall and a little over a head on the way down.
      const posts=[HEAD,-101.5,-99.2,OPEN,-94.4,-91.8,FOOT]
      for(let i=1;i<posts.length;i++){
        const a=posts[i-1],b=posts[i],low=(v:number)=>i<4?TOP+.05:southHeight(v)+.15,high=(v:number)=>i<4?top:Math.min(31.1,southHeight(v)+2.5)
        glass.quad(point(r,a,low(a)),point(r,b,low(b)),point(r,b,high(b)),point(r,a,high(a)),0x9fb6bc)
        m.beam(point(r,a,high(a)),point(r,b,high(b)),.08,.1,steel)
        m.beam(point(r,a,low(a)),point(r,b,low(b)),.08,.08,steel)
        if(i===3)m.beam(point(r,OPEN,TOP),point(r,OPEN,top),.08,.08,steel)
        const v=a===HEAD?HEAD+.05:a
        m.beam(point(r,v,low(a)),point(r,v,high(a)),.08,.08,steel)
      }
      m.solid.beam(point(r,FOOT,LOW),point(r,FOOT,LOW+2.5),.12,.12,steel)
      yield
    }
    // The far end over the opening, and the doorway towards the trains.
    glass.quad(point(u-HALF,OPEN,TOP+.05),point(u+HALF,OPEN,TOP+.05),point(u+HALF,OPEN,top),point(u-HALF,OPEN,top),0x9fb6bc)
    for(const h of [TOP+.05,TOP+1.1,top])box(u,OPEN,h,2*HALF+.2,.08,.08,steel)
    box(u,OPEN,TOP-.36,2*HALF+.2,.12,.74,steel)
    for(const h of [TOP+2.5,top-.05])box(u,HEAD+.05,h,2*HALF+.2,.12,.14,steel)
    box(u,FOOT,LOW+2.5,2*HALF+.2,.12,.12,steel)
    m.glow.axis(frame,u,top-.07,-(HEAD+OPEN)/2,.1,.05,OPEN-HEAD-.6,glowing)
    m.lamp(point(u,(HEAD+OPEN)/2,top-.4),9,42)
    m.glow.axis(frame,u,30.95,93,1.6,.06,.14,glowing)
    m.lamp(point(u,-92,29.6),10,46)
    yield
  }
  const clear=paint({transparent:true,opacity:.22,depthWrite:false})
  glass.add(panes,clear,'Pasilan eteläportaiden lasit')
  root.add(panes)
  const [ox,,oz]=point(0,0,0),[ex,,ez]=point(1,0,0),[sx,,sz]=point(0,1,0)
  return {
    surface(x,z,y){
      for(const walk of walks){
        const hit=walk(x,z,y)
        if(hit)return hit
      }
      const u=(x-ox)*(ex-ox)+(z-oz)*(ez-oz),v=(x-ox)*(sx-ox)+(z-oz)*(sz-oz)
      if(Math.abs(y-LOW)>.9||v>FOOT+.05||southHeight(v)-THICK>LOW+ROOM)return null
      if(!pasilaSouth.some(q=>Math.abs(u-q.u)<HALF+.35))return null
      return {x,z,y:LOW,blocked:true,kind:'passage',id:'Pasila',object:frame}
    },
    show(on){panes.visible=on},
    dispose(){clear.dispose()}}
}
