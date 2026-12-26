import type {Batch,Point} from './frame.js'

// Finishes shared by the surface ticket halls. Coordinates are station
// metres. Every overlay sits at least 12 mm proud of its backing.
interface Room {l:number;r:number;back:number;front:number}
export type Hole=Readonly<Room>

const full=[1,1,1,1],bulb=[1.85,1.85,1.85,1.85]

// Parts of [from,to] left after removing each covered interval.
export function gaps(from:number,to:number,holes:readonly (readonly [number,number])[]){
  const rows:[number,number][]=[]
  let at=from
  for(const [a,b] of [...holes].sort((p,q)=>p[0]-q[0])){
    if(b<=at||a>=to)continue
    if(a>at)rows.push([at,a])
    at=Math.max(at,b)
  }
  if(at<to)rows.push([at,to])
  return rows
}

export function floorJoints(solid:Batch,{l,r,back,front}:Room,y:number,holes:readonly Hole[],color:number,pitch=1.2){
  for(let x=l+pitch;x<r-.2;x+=pitch)
    for(const [a,b] of gaps(back,front,holes.filter(h=>x>h.l-.02&&x<h.r+.02).map(h=>[h.back,h.front])))
      solid.box(x,y,(a+b)/2,.022,.012,b-a,color)
  for(let z=back+pitch;z<front-.2;z+=pitch)
    for(const [a,b] of gaps(l,r,holes.filter(h=>z>h.back-.02&&z<h.front+.02).map(h=>[h.l,h.r])))
      solid.box((a+b)/2,y,z,b-a,.012,.022,color)
}

export interface Ceiling {color:number;joint:number;pitch:number;lamp:'spot'|'strip'}

// The soffit is lit from below by its lamps, unlike the underside of a box.
export function hallCeiling(solid:Batch,{l,r,back,front}:Room,y:number,{color,joint,pitch,lamp}:Ceiling){
  solid.quad([l,y,back],[l,y,front],[r,y,front],[r,y,back],color,full)
  const across=Math.max(2,Math.round((front-back)/pitch)),along=Math.max(2,Math.round((r-l)/pitch))
  const w=(front-back)/across,d=(r-l)/along
  for(let i=1;i<along;i++)solid.box(l+i*d,y-.024,(back+front)/2,.03,.012,front-back,joint)
  for(let i=1;i<across;i++)solid.box((l+r)/2,y-.024,back+i*w,r-l,.012,.03,joint)
  for(let i=0;i<along;i+=2)for(let j=lamp==='spot'?i/2%2:0;j<across;j+=2){
    const x=l+(i+.5)*d,z=back+(j+.5)*w
    if(lamp==='spot'){
      solid.box(x,y-.05,z,.34,.05,.34,0xe9e8e2)
      solid.quad([x-.13,y-.064,z-.13],[x-.13,y-.064,z+.13],[x+.13,y-.064,z+.13],[x+.13,y-.064,z-.13],0xfffbe6,bulb)
    }else{
      solid.box(x,y-.09,z,1.3,.09,.2,0x9ba0a2)
      solid.quad([x-.6,y-.104,z-.07],[x-.6,y-.104,z+.07],[x+.6,y-.104,z+.07],[x+.6,y-.104,z-.07],0xfffbe6,bulb)
    }
  }
}

export interface Cladding {
  outer:number;inner:number;joint:number
  pitch?:number;course?:number
  base?:number
  // Pale strokes set into the tiled panels at Mellunmäki.
  strokes?:number
}

/** A closed wall along x or z. `out` points to the street. */
export function cladWall(solid:Batch,axis:'x'|'z',at:number,from:number,to:number,y:number,h:number,out:1|-1,style:Cladding){
  const {outer,inner,joint,pitch=1.8,course,base,strokes}=style,mid=(from+to)/2,span=to-from
  if(span<.05)return
  const box=(u:number,v:number,low:number,w:number,d:number,high:number,color:number)=>axis==='x'?
    solid.box(u,low,v,w,high,d,color):solid.box(v,low,u,d,high,w,color)
  const outside=at+out*.06,inside=at-out*.06
  box(mid,outside,y,span,.12,h,outer)
  box(mid,inside,y,span,.12,h,inner)
  const count=Math.max(1,Math.round(span/pitch))
  for(let i=1;i<count;i++){
    const u=from+span*i/count
    box(u,at+out*.127,y,.035,.014,h,joint)
    box(u,at-out*.127,y,.025,.014,h,joint)
  }
  for(let v=course??h;v<h-.2;v+=course??h)box(mid,at+out*.127,y+v,span,.014,.03,joint)
  if(base!==undefined)box(mid,at+out*.14,y,span,.04,.28,base)
  if(strokes===undefined)return
  const face=at+out*.135
  const line=(u:number,v:number,a:number,b:number)=>{
    const n=Math.hypot(a-u,b-v),s=(v-b)/n*.035,t=(a-u)/n*.035
    const p=(m:number,q:number):Point=>axis==='x'?[m,y+q,face]:[face,y+q,m]
    solid.quad(p(u-s,v-t),p(a-s,b-t),p(a+s,b+t),p(u+s,v+t),strokes)
  }
  const wide=span/count
  for(let i=0;i<count;i++){
    const u=from+i*wide,k=(i*7+Math.round(Math.abs(at)))%5
    line(u+wide*(.2+k*.12),.35,u+wide*(.45+k*.08),h*.55)
    line(u+.06,h*(.5+k*.06),u+wide-.06,h*(.72-k*.07))
    if(k%2)line(u+wide*.7,h*.6,u+wide*(.35+k*.08),h-.2)
  }
}

export function guard(solid:Batch,glass:Batch,axis:'x'|'z',at:number,from:number,to:number,y:number,color=0x9aa3a8){
  const box=(b:Batch,u:number,low:number,w:number,h:number,d:number,tone:number)=>axis==='x'?
    b.box(u,low,at,w,h,d,tone):b.box(at,low,u,d,h,w,tone)
  const count=Math.max(1,Math.ceil((to-from)/1.6))
  for(let i=0;i<=count;i++)box(solid,from+(to-from)*i/count,y,.06,1.02,.06,color)
  box(solid,(from+to)/2,y+1.02,to-from+.06,.06,.075,color)
  box(glass,(from+to)/2,y+.1,to-from,.86,.03,0x9dbfc9)
}

// Timetable cases stand against a wall. A strip of map colour tells them apart.
export function noticeCase(solid:Batch,axis:'x'|'z',at:number,mid:number,y:number,out:1|-1){
  const box=(u:number,v:number,low:number,w:number,d:number,h:number,color:number)=>axis==='x'?
    solid.box(u,low,v,w,h,d,color):solid.box(v,low,u,d,h,w,color)
  box(mid,at+out*.05,y+.75,2.3,.1,1.45,0x59636a)
  for(const [i,tone] of [0xf0efe9,0xd9e3ea].entries()){
    const u=mid+(i-.5)*1.1
    box(u,at+out*.106,y+.83,1,.014,1.28,tone)
    box(u,at+out*.12,y+1.98,1,.014,.13,0x0a6fb5)
    box(u-.12,at+out*.12,y+1.1,.62,.014,.6,i?0x9fb7a6:0xb9c6cf)
  }
}
