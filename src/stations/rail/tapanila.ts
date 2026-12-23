import {CanvasTexture,RepeatWrapping,SRGBColorSpace,BufferAttribute,type Group,type Mesh} from 'three'
import {Batch,group,lerp3,paint,xyz,type LinePose,type Point} from '../../render/mesh.js'
import type {Canopy} from './canopy.js'
import {glassBox,inGlassBox} from './glass-box.js'
import {platformBoard} from './platform-boards.js'
import {layFloor,slabs} from './slabs.js'
import {glowing,type StationBatch} from './station-batch.js'

const blue=0x244e8a,white=0xe4e6e4,dark=0x474c50,polished=0xb4babd,concrete=0xa9a8a4
const sky=0xa9c4e2,yellow=0xe6c55c,wine=0x6f2c37,rail=0xe2b12c,pane=0x9db4c6
export const atTapanila=({ids}:{ids:string[]})=>ids.includes('w167646258')||ids.includes('w462148768')
/** Concrete slabs at the edge, then a row of dark cobbles before the bricks. */
export const tapanilaBands=[[0,1.7,0xbab6aa],[1.7,1.95,0x5a5650]] as const

/** Square tiles with thin joints. The walls give them their colours. */
function tiling(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')
  if(!c)throw Error('Station walls require a 2D canvas context')
  c.fillStyle='#6d7680'
  c.fillRect(0,0,256,256)
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const n=236+(i*5+j*3)%7*3
    c.fillStyle=`rgb(${n},${n},${n})`
    c.fillRect(i*32+1,j*32+1,30,30)
  }
  const map=new CanvasTexture(canvas)
  map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  return map
}

/** Tiles of 15 cm on upright walls along or across the platform. */
function layTiles({geometry}:Mesh,{tx,tz}:LinePose){
  const at=geometry.attributes.position,uv=new Float32Array(at.count*2),x0=at.getX(0),z0=at.getZ(0)
  for(let i=0;i<at.count;i++){
    const x=at.getX(i)-x0,z=at.getZ(i)-z0
    uv[2*i]=(x*tx+z*tz+z*tx-x*tz)/1.2
    uv[2*i+1]=(at.getY(i)-20)/1.2
  }
  geometry.setAttribute('uv',new BufferAttribute(uv,2))
}

/** One row of polished columns under a dark ribbed roof with blue edges. */
export function tapanilaRoof({axis:[a,b],width}:Canopy,m:StationBatch,root:Group,paving:Batch,level:(x:number,z:number,y:number)=>number){
  const [x,y,z]=a,length=Math.hypot(b[0]-x,b[2]-z),half=width/2
  const p={x,y,z,tx:(b[0]-x)/length,tz:(b[2]-z)/length},panes=new Batch(),details=group('Tapanilan katos')
  root.add(details)
  const floor=(s:number)=>{
    const [east,,south]=xyz(p,0,0,s)
    return level(east,south,y)-y
  }
  const lift=(r:number)=>3.46+.16*Math.abs(r)/half
  for(const e of [-1,1]){
    m.quad(xyz(p,0,lift(0)+.1),xyz(p,e*half,lift(half)+.1),xyz(p,e*half,lift(half)+.1,length),xyz(p,0,lift(0)+.1,length),0x585d60)
    m.axis(p,e*half,lift(half)+.03,length/2,.1,.26,length,blue)
    m.axis(p,e*half*.52,lift(half*.52)-.05,length/2,.08,.14,length,blue)
  }
  const ribs=Math.round(length/1.06)
  for(let i=0;i<=ribs;i++)for(const e of [-1,1])m.beam(xyz(p,0,lift(0)+.03,length*i/ribs),xyz(p,e*half,lift(half)+.03,length*i/ribs),.07,.11,dark)
  m.axis(p,0,3.28,length/2,.42,.24,length,dark)
  const bays=Math.round((length-6)/8.5),step=(length-6)/bays,posts:number[]=[],boxes:number[]=[]
  for(let i=0;i<=bays;i++){
    const s=3+i*step,h=floor(s)
    posts.push(s)
    m.post(xyz(p,0,h,s),.2,3.2-h,polished,.2,18)
    m.post(xyz(p,0,h,s),.26,.16,polished,.26,18)
    for(const e of [-1,1]){
      m.beam(xyz(p,0,2.95,s),xyz(p,e*1.25,lift(1.25),s),.22,.2,dark)
      if(i===1||i===bays-1){
        platformBoard(root,m,p,e*1.94,2.77,s,e*p.tz>0?'3':'4','Tapanila','Mosabacka')
        for(const o of [-.9,.9])m.axis(p,e*1.94+o,3.25,s,.05,.32,.05,dark)
      }
    }
    if(i===bays)continue
    const c=s+step/2
    m.axis(p,.36,3.13,c,.16,.07,2.4,glowing)
    for(const e of [-1,1])for(const o of [-step/4,step/4])m.post(xyz(p,e*2.35,lift(2.35)-.2,c+o),.17,.08,glowing,.1,10)
    if(i%3!==1)continue
    boxes.push(c)
    const f=floor(c)
    glassBox(p,f,c,m,panes,{glass:0x9fbcc8,frame:blue,wood:0x8a5a3c})
    // Coloured lines on the glass.
    for(const [j,ink] of [0xd9a93a,0xd8693c,0x5d9a74].entries())for(let k=0;k<6;k++){
      const wave=(t:number)=>xyz(p,.024,f+.95+.33*j+.12*Math.sin(t*1.5+j),c-1.44+t*.48)
      m.beam(wave(k),wave(k+1),.01,.06,ink)
    }
  }
  const glass=paint({transparent:true,opacity:.3,depthWrite:false}),stones=slabs('#6a5a4e',(i,j)=>150+(i*7+j*5)%6*9,true),bricks=paint({map:stones,color:0xd3b7a0})
  panes.add(details,glass,'Tuulensuojat')
  const laid=paving.add(details,bricks,'Laiturikiveys')
  if(laid)layFloor(laid,p.tx,p.tz,3.6)
  const clear=details.userData.dispose
  details.userData.dispose=()=>{clear();for(const item of [glass,stones,bricks])item.dispose()}
  return (east:number,south:number)=>{
    const r=(south-z)*p.tx-(east-x)*p.tz,s=(east-x)*p.tx+(south-z)*p.tz
    return Math.abs(r)<.45&&posts.some(q=>Math.abs(s-q)<.45)||inGlassBox(r,s,boxes)
  }
}

const LOW=21.73,HIGH=27.15,FOOT=-61,HEAD=-87.3,END=-94.2,WALL=2.45
/** The doorway from the hall to the bridge. */
const DOOR=-89.8
/** The floor of the stair, and the white roof that climbs with it. */
const climb=(s:number)=>LOW+(HIGH-LOW)*Math.max(0,Math.min(1,(s-FOOT)/(HEAD-FOOT)))
const roofAt=(s:number)=>25.05+5.25*Math.max(0,Math.min(1,(s+60)/-26))
/** The western ramp: metres along the tracks, its open side and its wall, and the ground. */
const WEST=[[89,-31.4,-27.2,19.8],[103,-34.2,-27.7,19.5],[113,-36.9,-28.1,19.2],[125,-34.8,-28.6,18.9],[145,-35.4,-29.5,18.4],[152,-32.2,-29.9,18.3]] as const

/** The tiled stair house, the roofed bridge to the street and both ramps in the north. */
export function tapanilaHouse(p:LinePose,ramp:LinePose,rampLength:number,m:StationBatch,root:Group){
  const tiles=new Batch(),panes=new Batch(),details=group('Tapanilan porrastalo')
  root.add(details)
  const at=(r:number,h:number,s:number)=>xyz(p,r,h,s)
  /** A strip of wall between two heights at each end. */
  const strip=(q:LinePose,r:number,[a,a0,a1]:readonly number[],[b,b0,b1]:readonly number[],ink:number,into:Batch=tiles)=>
    into.quad(xyz(q,r,a0,a),xyz(q,r,b0,b),xyz(q,r,b1,b),xyz(q,r,a1,a),ink)
  const edges=[...Array.from({length:12},(_,i)=>-62+(HEAD+62)*i/11),DOOR,-92,END]
  for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i],sill=climb(b)+1,base=b<DOOR-.1?26.55:20.55
    for(const e of [-1,1]){
      const r=e*WALL
      m.beam(at(r,e<0&&b<DOOR-.1?HIGH:sill,b),at(r,roofAt(b),b),.12,.12,blue)
      if(e<0&&b<DOOR-.1)continue
      strip(p,r,[a,base,sill],[b,base,sill],sky)
      strip(p,r,[a,sill,roofAt(a)],[b,sill,roofAt(b)],pane,panes)
      for(let h=sill;h<roofAt(b)-.1;h+=.95)m.beam(at(r,h,a),at(r,Math.min(h,roofAt(b)),b),h===sill?.18:.07,.08,blue)
      m.beam(at(r,sill,a),at(r,roofAt(a),a),.12,.12,blue)
    }
  }
  // Along the stair a wine red foot, a yellow band and a rail. The way to the lift has them level.
  for(const [r,out,from,to,line] of [[-WALL+.03,1,-62,DOOR,climb],[.13,-1,-62,-86,climb],[WALL-.03,-1,-62,-86,()=>LOW]] as const){
    strip(p,r,[from,line(from)-.1,line(from)+.34],[to,line(to)-.1,line(to)+.34],wine)
    for(const [lo,hi,ink] of [[.34,.8,sky],[.8,.95,yellow]] as const)
      strip(p,r,[from,line(from)+lo,line(from)+hi],[to,line(to)+lo,line(to)+hi],ink)
    if(line===climb)for(const [a,b] of [[from,FOOT],[FOOT,HEAD],[HEAD,to]])if(b<a)m.beam(at(r+out*.05,climb(a)+1.02,a),at(r+out*.05,climb(b)+1.02,b),.06,.07,rail)
  }
  strip(p,.16,[-62,LOW-.1,LOW+1],[-86,LOW-.1,climb(-86)+1],sky)
  m.beam(at(-2.3,LOW-.08,FOOT),at(-2.3,HIGH-.08,HEAD),.32,.16,concrete)
  // The hall stands on piers, with a wall towards the street.
  m.axis(p,0,26.87,(DOOR+END)/2,2*WALL,.5,DOOR-END,concrete)
  for(const e of [-1,1])m.axis(p,e*2,23.2,END+.5,.5,6.9,.5,concrete)
  tiles.quad(at(-WALL,26.55,END),at(WALL,26.55,END),at(WALL,28.15,END),at(-WALL,28.15,END),sky)
  panes.quad(at(-WALL,28.15,END),at(WALL,28.15,END),at(WALL,30.25,END),at(-WALL,30.25,END),pane)
  for(const h of [28.15,29.1])m.beam(at(-WALL,h,END),at(WALL,h,END),.1,.1,blue)
  for(const r of [-WALL,-.8,.8,WALL])m.beam(at(r,28.15,END),at(r,30.25,END),.1,.1,blue)
  // One white roof from the platform to the hall.
  const wide=6.2,roof=(a:number,b:number)=>m.beam(at(0,roofAt(a)+.09,a),at(0,roofAt(b)+.09,b),wide,.18,white)
  roof(-50.6,-60);roof(-60,-86);roof(-86,END-.4)
  for(const s of [-54,-58,-66,-72,-78,-84,-91])m.beam(at(-1,roofAt(s-.6)-.08,s-.6),at(-1,roofAt(s+.6)-.08,s+.6),.16,.07,glowing)
  const columns=[-52,-57]
  for(const s of columns)for(const e of [-1,1])m.post(at(e*WALL,LOW-.1,s),.09,3.4,blue,.09,12)

  // The bridge: tiles and glass towards the platform, open towards the pavement.
  const line:Point[]=[at(-WALL,HIGH,-92),at(-18,HIGH,-92),at(-31,27.27,-93.44)]
  for(let k=1;k<line.length;k++){
    const [a,b]=[line[k-1],line[k]],up=(q:Point,h:number,e:number):Point=>[q[0]+p.tx*2.2*e,q[1]+h,q[2]+p.tz*2.2*e]
    m.beam(up(a,3.05,0),up(b,3.05,0),5,.16,white)
    tiles.quad(up(a,-.3,1),up(b,-.3,1),up(b,.95,1),up(a,.95,1),sky)
    panes.quad(up(a,.95,1),up(b,.95,1),up(b,2.95,1),up(a,2.95,1),pane)
    for(const h of [.95,1.95,2.9])m.beam(up(a,h,1),up(b,h,1),.08,.08,blue)
    m.beam(up(a,2.9,-1),up(b,2.9,-1),.1,.14,blue)
    const n=5
    for(let i=0;i<=n;i++){
      const q=lerp3(a,b,i/n)
      for(const e of [-1,1])m.beam(up(q,-.2,e),up(q,2.95,e),.11,.11,blue)
      if(i<n&&i%2===0)m.beam(up(lerp3(a,b,(i+.3)/n),2.9,0),up(lerp3(a,b,(i+.7)/n),2.9,0),.16,.07,glowing)
    }
  }

  // The ramp to the underpass: tiles, windows and a glass vault on blue hoops.
  const slope=(s:number)=>21.58-4.16*s/rampLength,from=.05,to=rampLength-2.6,n=28,R=1.46
  const hoop=(s:number,k:number)=>xyz(ramp,-R*Math.cos(k*Math.PI/5),slope(s)+2.95+.85*Math.sin(k*Math.PI/5),s)
  for(const e of [-1,1]){
    const r=e*R,at2=(s:number,lo:number,hi:number)=>[s,slope(s)+lo,slope(s)+hi] as const
    for(const [lo,hi,ink] of [[-.4,.36,wine],[.36,1.45,sky],[1.45,1.65,yellow],[1.65,2.05,sky]] as const)strip(ramp,r,at2(from,lo,hi),at2(to,lo,hi),ink)
    strip(ramp,r,at2(from,2.05,2.95),at2(to,2.05,2.95),pane,panes)
    m.beam(xyz(ramp,r-e*.09,slope(from)+.95,from),xyz(ramp,r-e*.09,slope(to)+.95,to),.045,.045,polished)
    for(const h of [2.05,2.95])m.beam(xyz(ramp,r,slope(from)+h,from),xyz(ramp,r,slope(to)+h,to),.13,.1,blue)
  }
  for(let i=0;i<=n;i++){
    const s=from+(to-from)*i/n
    for(let k=0;k<5;k++)m.beam(hoop(s,k),hoop(s,k+1),.08,.1,blue)
    for(const r of [-R,R])m.beam(xyz(ramp,r,slope(s)+2.05,s),xyz(ramp,r,slope(s)+2.95,s),.08,.08,blue)
  }
  for(let k=0;k<5;k++)panes.quad(hoop(from,k),hoop(from,k+1),hoop(to,k+1),hoop(to,k),pane)
  for(let s=from+3;s<to;s+=7)m.beam(xyz(ramp,0,slope(s)+3.62,s),xyz(ramp,0,slope(s+2)+3.62,s+2),.14,.06,glowing)

  // West of the tracks a wide roof covers the ramp. One side is open, the other has a wall with windows.
  for(let i=1;i<WEST.length;i++){
    const [a,b]=[WEST[i-1],WEST[i]],top=(q:typeof a)=>q[3]+3.25
    for(const h of [0,.2])m.quad(at(a[1]-.5,top(a)+h,a[0]),at(b[1]-.5,top(b)+h,b[0]),at(b[2]+.5,top(b)+h,b[0]),at(a[2]+.5,top(a)+h,a[0]),white)
    for(const [k,o] of [[1,-.5],[2,.5]] as const)m.beam(at(a[k]+o,top(a)+.1,a[0]),at(b[k]+o,top(b)+.1,b[0]),.08,.24,blue)
    const count=Math.max(1,Math.round((b[0]-a[0])/4))
    for(let j=0;j<count;j++){
      const mix=(k:0|1|2|3,t=j/count)=>a[k]+(b[k]-a[k])*t,h=mix(3)
      m.post(at(mix(1),h-.3,mix(0)),.17,.75,concrete,.13,10)
      m.beam(at(mix(1),h+.4,mix(0)),at(mix(1)-.25,h+3.25,mix(0)),.13,.13,blue)
      if(j%2===0)m.axis(p,(mix(1)+mix(2))/2,h+3.2,mix(0)+1,.16,.07,2.4,glowing)
    }
    if(b[0]>146)continue
    // The wall ends where the way turns under the tracks.
    for(const [lo,hi,ink] of [[-.5,1.15,0xd5d2ca],[1.15,1.3,yellow],[1.3,1.6,sky],[2.7,3.25,sky]] as const)
      tiles.quad(at(a[2],a[3]+lo,a[0]),at(b[2],b[3]+lo,b[0]),at(b[2],b[3]+hi,b[0]),at(a[2],a[3]+hi,a[0]),ink)
    panes.quad(at(a[2],a[3]+1.6,a[0]),at(b[2],b[3]+1.6,b[0]),at(b[2],b[3]+2.7,b[0]),at(a[2],a[3]+2.7,a[0]),white)
    for(const h of [1.6,2.7])m.beam(at(a[2],a[3]+h,a[0]),at(b[2],b[3]+h,b[0]),.1,.09,rail)
    const windows=Math.round((b[0]-a[0])/1.7)
    for(let j=0;j<=windows;j++){
      const t=j/windows,r=a[2]+(b[2]-a[2])*t,h=a[3]+(b[3]-a[3])*t,s=a[0]+(b[0]-a[0])*t
      m.beam(at(r,h+1.6,s),at(r,h+2.7,s),j%2?.12:.3,.1,j%2?blue:sky)
    }
  }
  const map=tiling(),tiled=paint({map}),glass=paint({transparent:true,opacity:.34,depthWrite:false})
  const laid=tiles.add(details,tiled,'Kaakelit')
  if(laid)layTiles(laid,p)
  panes.add(details,glass,'Porrastalon lasit')
  const clear=details.userData.dispose
  details.userData.dispose=()=>{clear();for(const item of [map,tiled,glass])item.dispose()}
  /** Walls and columns, by metres across and along the tracks. */
  return (r:number,s:number,y:number)=>{
    if(s<-50&&s>-66&&y<LOW+1)return Math.abs(Math.abs(r)-WALL)<.3&&(s<-61.7||columns.some(q=>Math.abs(s-q)<.3))||Math.abs(r-.15)<.12&&s<-61.9
    if(s<89||s>153||y>21.5)return false
    const i=Math.max(1,WEST.findIndex(q=>q[0]>=s)),a=WEST[i-1],b=WEST[i]
    if(!b)return false
    const t=(s-a[0])/(b[0]-a[0]),wall=a[2]+(b[2]-a[2])*t,open=a[1]+(b[1]-a[1])*t
    return s<145&&Math.abs(r-wall)<.3||Math.abs(r-open)<.3&&Math.abs(((s-a[0])/(b[0]-a[0])*Math.max(1,Math.round((b[0]-a[0])/4))+.5)%1-.5)<.08
  }
}
