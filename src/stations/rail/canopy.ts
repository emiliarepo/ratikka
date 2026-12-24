import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {Batch,group,paint,xyz,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {glowing,type StationBatch} from './station-batch.js'
import {wellPose,type Well} from './stairwell.js'

/** Dark sheet metal over a wooden ceiling. */
export interface Wood {
  /** Up towards the track on this side of the axis, on posts along the other side. Without it, up to both sides from the middle. */
  lean?:'left'|'right'
  post:'slab'|'round'
  /** Red sheet metal on cream rafters instead, highest in the middle. */
  gable?:true
  /** A line of light along the edge. */
  strip?:true
  /** Glass panes along the edge. */
  panes?:true
  /** Light metal of this colour around the top. */
  trim?:number
}
export type Canopy={id:string,name:string,width:number,axis:[Point,Point],glass?:true,wood?:Wood}

/** Where a roof stops people, and how far along it its posts stand in the middle. */
export interface RoofBlocks {(east:number,south:number):boolean;posts?:readonly number[]}

/** Whether a canopy already keeps the rain off a stair house. */
export function underCanopy({points,open}:Well,roofs:readonly Canopy[]){
  const {pose}=wellPose({points}),[x,,z]=xyz(pose,0,0,open/2)
  return roofs.some(({axis:[a,b],width})=>{
    const {length,at}=wellPose({points:[a,b]}),{s,r}=at(x,z)
    return s>0&&s<length&&Math.abs(r)<width/2
  })
}

/** Blue boards with the name of the station, across a platform. They hang from this height. */
export function nameBoards(name:string,p:LinePose,along:readonly number[],boards:Group,m:StationBatch,from:number){
  const sign=new PlaneGeometry(1.93,.435),canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=112
  const c=canvas.getContext('2d')
  if(!c)throw Error('Station signs require a 2D canvas context')
  c.fillStyle='#132758'
  c.fillRect(0,0,512,112)
  c.fillStyle='white'
  c.font='600 80px Arial'
  c.textAlign='center'
  c.fillText(name,256,86,476)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const ink=new MeshBasicMaterial({map})
  for(const s of along){
    m.axis(p,0,2.85,s,1.95,.45,.115,0x112658)
    for(const side of [-1,1]){
      m.axis(p,side*.675,(3.05+from)/2,s,.034,from-3.05,.034,0x32383c)
      const face=new Mesh(sign,ink)
      face.rotation.y=Math.atan2(p.tx*side,p.tz*side)
      face.position.set(...xyz(p,0,2.85,s+side*.061))
      boards.add(face)
    }
  }
  const dispose=boards.userData.dispose
  boards.userData.dispose=()=>{
    dispose()
    for(const item of [sign,map,ink])item.dispose()
  }
}

export function shelter({axis:[a,b],name,width}:Canopy,root:Group,m:StationBatch,level:(x:number,z:number,y:number)=>number,named=true,wells:readonly Well[]=[]){
  const [x,y,z]=a,len=Math.hypot(b[0]-x,b[2]-z)
  const p={x,y,z,tx:(b[0]-x)/len,tz:(b[2]-z)/len}
  const iron=0x32383c,edge=0x595c5d
  const glass=new Batch(),details=group(name),half=width/2
  root.add(details)
  const box=(r:number,h:number,s:number,w:number,t:number,d:number,c:Ink)=>m.axis(p,r,h,s,w,t,d,c)
  // Low hip roof above a flat suspended soffit, with light strips at both eaves.
  box(0,3.54,len/2,width,.16,len,iron)
  for(const side of [-1,1]){
    const e=side*half
    m.quad(xyz(p,e,3.62),xyz(p,e,3.62,len),xyz(p,0,4.04,len-half),xyz(p,0,4.04,half),edge)
    box(e,3.53,len/2,.095,.25,len,edge)
    box(.91*e,3.448,len/2,.085,.03,len,glowing)
  }
  for(const s of [0,len]){
    const apex=xyz(p,0,4.04,s===0?half:len-half)
    m.quad(xyz(p,-half,3.62,s),xyz(p,half,3.62,s),apex,apex,edge)
  }
  const height=(s:number)=>{
    const [east,,south]=xyz(p,0,0,s)
    return level(east,south,y)-y
  }
  // Posts at a stair house stand in its walls, and nothing blocks the way in.
  const houses=wells.map(well=>({well,...wellPose(well)}))
  const inHouse=(s:number,margin:number,front=2.5)=>{
    const [east,,south]=xyz(p,0,0,s)
    for(const {well,pose,at} of houses){
      const q=at(east,south)
      if(q.s>-front&&q.s<well.open+margin&&Math.abs(q.r)<well.width/2+margin)return {pose,s:Math.max(.1,Math.min(well.open-.1,q.s)),side:well.width/2+.1}
    }
    return null
  }
  const posts:number[]=[],benches:number[]=[]
  const bays=Math.round((len-6)/8.5),spacing=(len-6)/bays
  for(let i=0;i<=bays;i++){
    const s=3+i*spacing
    const floor=height(s),gap=inHouse(s,.5)
    box(0,3.37,s,width-.14,.18,.16,iron)
    if(gap)for(const side of [-1,1])m.axis({...gap.pose,y},side*gap.side,1.81+floor/2,gap.s,.17,3.22-floor,.19,iron)
    else{
      posts.push(s)
      box(0,floor+.12,s,.69,.32,.69,0x93908d)
      for(const side of [-1,1]){
        box(side*.122,1.81+floor/2,s,.137,3.22-floor,.19,iron)
        m.beam(xyz(p,side*.12,2.77,s),xyz(p,side*1.13,3.37,s),.13,.14,iron)
      }
    }
    if(i%3!==1||i===bays)continue
    const centre=s+spacing/2
    if([-1.7,0,1.7].some(d=>inHouse(centre+d,1)))continue
    const h=height(centre)
    benches.push(centre)
    m.seats.push(xyz(p,0,h,centre))
    for(const d of [-1,0,1])box(0,h+1.12,centre+d*1.56,.075,2.24,.076,iron)
    box(0,h+2.25,centre,.1,.085,3.2,iron)
    glass.axis(p,0,h+1.2,centre,.018,2,3.12,0x91bbc7)
    for(const side of [-1,1]){
      for(let j=0;j<4;j++)box(side*(.15+.112*j),h+.474,centre,.1,.06,2.72,0x935e3b)
      for(const d of [-1,1])box(.32*side,h+.2,centre+d,.29,.49,.097,iron)
      box(.128*side,h+.77,centre,.075,.29,2.72,0x935e3b)
    }
  }
  const mat=paint({transparent:true,opacity:.28,depthWrite:false})
  glass.add(details,mat,'Tuulensuojat')
  if(named)nameBoards(name,p,[spacing,len/2+spacing/2,len-spacing],details,m,3.47)
  const dispose=details.userData.dispose
  details.userData.dispose=()=>{dispose();mat.dispose()}
  const blocks:RoofBlocks=(east,south)=>{
    const r=Math.abs((south-z)*p.tx-(east-x)*p.tz)
    if(r>.79)return false
    const s=(east-x)*p.tx+(south-z)*p.tz
    return (r<.56&&posts.some(q=>Math.abs(s-q)<.56))||benches.some(q=>Math.abs(s-q)<1.76)
  }
  blocks.posts=posts
  return blocks
}
