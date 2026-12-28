import {BackSide,DoubleSide,MeshStandardMaterial,type Group} from 'three'
import {Batch,paint,type Point} from '../../../render/mesh.js'
import type {Kit} from './detail.js'

export const southCorner=206-43*38/74
export type Plan=[u:number,v:number]
export type Prism=(plan:Plan[],lo:number,hi:number,colour:number,kind?:number,top?:number,grade?:(u:number)=>number)=>void
const concrete=0xbcb8af,asphalt=0x494c50,chalk=0xe7e6dd,steel=0x42545b,iron=0x2d3940,zinc=0x97a8a9
const light=0xffefcd

// Use the approach material models, winding and section profiles through the
// landmark. Junatie supplies the foot and cycle strips on top of this slab.
export function passages(group:Group,streetA=false,southLift=false,extended=false){
  const m=new Batch()
  function strip(a:number,b:number,z:number,y:number,v:number,h:number,colour:number){
    m.quad([a,y,z],[a,h,v],[b,h,v],[b,y,z],colour)
  }
  function section(a:number,b:number,l:number,r:number,lo:number,hi:number,c:number,closed=true){
    strip(a,b,l,hi,r,hi,c)
    strip(a,b,r,lo,l,lo,c)
    strip(a,b,l,lo,l,hi,c)
    if(closed)strip(a,b,r,lo,r,hi,c)
  }
  strip(-38,222,-2,12.8,35,12.8,asphalt)
  strip(-38,222,35,11.42,-2,11.42,0x777b79)
  // At z=35 the retail walls close the deck except at the street and ends.
  for(const [z,a,b] of [[-2,-38,222],[35,-38,20],[35,93,107],[35,southCorner,222]]){
    strip(a,b,z,11.42,z,12.58,concrete)
    strip(a,b,z,12.58,z,12.8,asphalt)
    if(z===35)strip(a,b,z,12.8,z,13.69,concrete)
  }
  strip(87,93,35,13.2,35,13.69,concrete)
  for(const z of [-2,15.8,34.45]){
    const gap=extended?(z===-2?[33.48,36.52]:z===34.45?[126.48,129.52]:undefined):undefined
    for(const [a,b] of gap?[[-38,gap[0]],[gap[1],222]]:[[-38,222]])
      section(a,b,z,z+.55,12.8,13.69,concrete,z!==34.45)
  }
  for(const z of [6.8,10.2,21.3,24.7]){
    for(let x=-37;x<219;x+=12)strip(x,x+5,z,12.825,z+.14,12.825,chalk)
  }
  for(const z of [-1.6,4,10,16,22,28,33.85])section(-38,20,z,z+1.05,10.44,11.42,0x797e7e)
  const split=m.i.length
  if(streetA){
    // Two short outer-edge cuts, leaving the carried deck continuously
    // under both tracks. Split the actual shell rather than hide its draw.
    section(-78,-30.99,-22.6,-3.1,10.5,11.91,concrete)
    section(-30.99,-30.58,-22.6,-5.58,10.5,11.91,concrete)
    section(-30.58,-22.95,-20.64,-5.58,10.5,11.91,concrete)
    section(-22.95,-22.31,-22.6,-5.58,10.5,11.91,concrete)
    if(southLift){
      // South car outside the rail/sleeper and native boarding footprints.
      section(-22.31,-21.76,-22.6,-3.66,10.5,11.91,concrete)
      if(extended){
        section(-21.76,30.18,-22.6,-3.1,10.5,11.91,concrete)
        section(30.18,59.15,-22.6,-5.45,10.5,11.91,concrete)
        section(59.15,207,-22.6,-3.1,10.5,11.91,concrete)
      }else section(-21.76,207,-22.6,-3.1,10.5,11.91,concrete)
    }else section(-22.31,207,-22.6,-3.1,10.5,11.91,concrete)
  }else section(-78,207,-22.6,-3.1,10.5,11.91,concrete)
  for(const [z,sign] of [[-15.95,-1],[-12.1,1]]){
    strip(-78,207,z-1.42,12.06,z+1.42,12.06,0x605e5a)
    for(const side of [-1,1]){
      strip(-78,207,z+side*1.42,12.06,z+side*1.57,11.91,0x4f4c48)
      const r=z+side*.76
      strip(-78,207,r-.045,12.2,r+.045,12.2,0xbec1bc)
      for(const edge of [r-.045,r+.045])strip(-78,207,edge,12.06,edge,12.2,0x825640)
    }
    strip(-78,207,z+sign*1.24,12.35,z+sign*1.42,12.35,0xc0b89f)
    strip(-78,207,z+sign*1.42,12.35,z+sign*1.42,12.222,0x414c50)
    // The eastern approach already extends its 640 mm sleeper grid from
    // u=207 to u=21. Continue backwards from the same origin exactly once.
    for(let i=291;i<445;i++){
      const u=207-(i+.5)*.64
      strip(Math.max(-78,u-.115),u+.115,z-1.22,12.082,z+1.22,12.082,i%5?0x928e84:0x827d72)
    }
  }
  // The opaque part of the sound enclosure has a folded zinc crown.
  const profile=(i:number)=>17.89+.65*Math.sin(i*Math.PI/6)
  for(let i=0;i<6;i++)strip(51,207,-19.23+1.74*i,profile(i),-19.23+1.74*(i+1),profile(i+1),i%2?0x9daad0:0xbac7c8)
  const road=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.65})
  const rail=paint()
  road.shadowSide=rail.shadowSide=BackSide
  const all=m.i.length
  const mesh=m.add(group,[road,rail],'Junatie ja Kalasataman metroasema',true)
  if(!mesh)throw Error('Missing REDI decks')
  mesh.geometry.addGroup(0,split,0)
  mesh.geometry.addGroup(split,all-split,1)
  mesh.userData.range=Infinity
  return {mesh,dispose(){road.dispose();rail.dispose()}}
}

// The noise screens flare out of the covered road on a bias. Each rib follows
// the same shallow arch as the glass, with columns on the existing barriers.
function vault(kit:Kit,start:number,length:number,skew:number,left:number,right:number,
               spring:number,rise:number,foot:number,segments:number){
  const {part,beam,sheet}=kit
  const bays=Math.round(length/4.5)
  function point(i:number,d:number):Point{
    const t=i/segments
    return [start+d+skew*t,spring+4*rise*t*(1-t),left+(right-left)*t]
  }
  for(let i=0;i<segments;i++){
    sheet(point(i,0),point(i+1,0),length,0x87b0bd)
    for(let j=0;j<=bays;j++){
      const d=j*length/bays,edge=j===0||j===bays
      beam(point(i,d),point(i+1,d),edge?.36:.14,edge?.46:.23,edge?steel:iron)
    }
  }
  for(let i=0;i<=segments;i++){
    const [x,y,z]=point(i,0),edge=i===0||i===segments
    part(x+length/2,y,z,length,edge?.44:.12,edge?.31:.09,edge?steel:zinc)
    if(!edge)continue
    for(let j=0;j<=bays;j++){
      const u=x+j*length/bays
      part(u,(y+foot)/2,z,.33,y-foot,.26,steel)
      part(u,foot+.34,z,.4,.68,.32,concrete)
    }
  }
}

export function porticoes(kit:Kit,extended=false){
  const {part,wall,beam}=kit
  // East and west glass aprons, then the smaller independent metro roof.
  vault(kit,199,26,-21,-1.73,34.73,17.92,4.35,13.69,10)
  vault(kit,-14,34,0,-1.73,34.73,17.92,4.35,13.69,10)
  // The viaduct narrows and drifts south by 450 mm beyond u=207. Keep
  // both rows of feet inside the narrowest compiled deck, clear of the rails.
  const north=-17.77,south=-9.53
  vault(kit,207,43,0,north,south,16.9,1.56,11.91,6)
  part(207,17.92,-14.01,.44,1.47,10.64,steel)
  part(207,18.64,-14.01,.57,.17,10.8,zinc)
  for(const [a,b,z,dir] of [[-14,225,-1.73,-1],[-14,204,34.73,1]]){
    const door=dir<0?35:128
    for(const [start,end] of extended?[[a,door-1.52],[door+1.52,b]]:[[a,b]]){
      const edge=wall((start+end)/2,z,dir,0)
      edge.pane(0,end-start,13.69,17.86,.035,.045,0x799aa4)
      for(const h of [13.71,15.13,17.72])edge.panel(0,end-start,h,h+.11,.12,.19,iron)
    }
    const end=b-26
    part((20+end)/2,18.69,z,end-20,1.74,.39,0x939e9f)
    for(let x=23;x<end;x+=5.5)if(!extended||Math.abs(x-door)>1.65)part(x,15.77,z,.17,4.16,.19,steel)
  }
  // The concrete spine carries the soffit over three lanes in each direction.
  // Leave the raised pedestrian and cycle strips either side unobstructed.
  part(104.35,16.67,16.075,168.7,5.96,.5,0x8c9393)
  for(const [x,w] of [[3,34],[201.7,26]]){
    const mid=wall(x,16.075,1,0)
    mid.panel(0,w,13.69,15.03,.22,.44,concrete)
    mid.pane(0,w,15.03,22.17,.03,.06,0x85a4aa)
    for(const h of [15.03,17.65,20.06,22.08])mid.panel(0,w,h,h+.14,.12,.24,steel)
    for(let i=0;i<=6;i++){
      const u=x+w*(i/6-.5)
      part(u,18.56,16.075,.23,7.06,.27,steel)
      if(i)beam([u-w/6,17.64,16.075],[u,21.98,16.075],.17,.22,steel)
    }
  }
  for(const [z,x] of [[3.18,196],[29,181]]){
    for(let u=20;u<x;u+=10){
      part(u,16.63,z,.58,6.12,.34,0xb5b6ae)
      part(u,19.28,z,1.82,.54,.35,steel)
    }
    part((20+x)/2,19.32,z,x-20,.56,.47,steel)
  }
  for(const z of [5.4,14,18.2,26.8]){
    const end=198-.58*z
    part((20+end)/2,19.41,z,end-20,.27,.39,iron)
    const lamp=wall(0,z,1,0).lamp
    for(let x=24;x<end-2;x+=8)lamp(x,4.7,19.19,19.29,.115,.23,light)
  }
  // Beam ends and rain lip across the diagonal cut in the park.
  for(const [h,w,d,c] of [[19.65,.39,.39,iron],[20.6,.38,1.51,0xb3b6b1],[21.52,.47,.29,zinc]]){
    beam([199,h,-1.73],[178,h,34.73],w,d,c)
  }
  for(let x=51;x<=207;x+=3)part(x,18.24,-14.01,.115,.77,10.44,steel)
  for(const [z,dir] of [[-19.05,-1],[-8.97,1]]){
    const side=wall(129,z,dir,0)
    side.panel(0,156,11.88,17.9,.13,.28,0x929e9d)
    side.panel(0,156,12.3,13.16,.22,.25,steel)
    side.panel(0,156,17.18,17.88,.21,.33,iron)
    for(let x=54;x<207;x+=6){
      part(x,15.13,z,.22,4.64,.52,0xbfc4bf)
      side.lamp((x-129)*dir,3.8,16.87,16.98,-.21,.08,light)
    }
    const edge=dir<0?north:south
    part(206.92,14.61,(z+edge)/2,.28,5.4,Math.abs(z-edge)+.21,concrete)
    const apron=wall(228.5,edge,dir,0)
    apron.pane(0,43,12.27,16.9,.04,.05,0x84a8b1)
    apron.panel(0,43,11.91,12.43,.2,.39,concrete)
    apron.panel(0,43,14.53,14.64,.12,.24,steel)
  }
}
