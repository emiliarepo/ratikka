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

/** Where the stair starts and ends, and where the street on its bridge begins. */
export const tapanilaStair={low:21.73,high:27.41,foot:-61,head:-82.2,street:-83.6}
const {low:LOW,high:HIGH,foot:FOOT,head:HEAD,street:STREET}=tapanilaStair
const END=-88,WALL=2.45
/** The floor of the stair, and the white roof that climbs with it. */
const climb=(s:number)=>LOW+(HIGH-LOW)*Math.max(0,Math.min(1,(s-FOOT)/(HEAD-FOOT)))
const roofAt=(s:number)=>25.05+5.45*Math.max(0,Math.min(1,(s+60)/-21))
/** Points along a roof with one open side and one wall: metres across and along the tracks at the open side, the same at
 * the wall, and the height of the floor. */
type Row=readonly [r:number,s:number,wallR:number,wallS:number,floor:number]
/** The roof beside the ramp west of the tracks. Its wall ends before the way turns under the tracks. */
const WEST:readonly Row[]=[[-31.4,89,-27.2,89,19.9],[-34.2,103,-27.7,103,19.76],[-36.9,113,-28.1,113,19.67],[-34.8,125,-28.6,125,19.38],[-35.4,145,-29.5,145,18.5],[-32.2,152,-29.9,152,18.2]]
/** The roof along the street bridge, between its railing and the cycle lane. */
const BRIDGE:readonly Row[]=[[-WALL,-87.6,-WALL,-83.95,27.4],[-11,-87.2,-11,-83.5,27.35],[-18,-86.6,-18,-83.1,27.3],[-25.5,-84.9,-25.5,-82.5,27.29]]
const TURN=145

/** The tiled stair house, the roofed bridge to the street and both ramps in the north. */
export function tapanilaHouse(p:LinePose,ramp:LinePose,rampLength:number,m:StationBatch,root:Group){
  const tiles=new Batch(),panes=new Batch(),details=group('Tapanilan porrastalo')
  root.add(details)
  const at=(r:number,h:number,s:number)=>xyz(p,r,h,s)
  /** A strip of wall between two heights at each end. */
  const strip=(q:LinePose,r:number,[a,a0,a1]:readonly number[],[b,b0,b1]:readonly number[],ink:number,into:Batch=tiles)=>
    into.quad(xyz(q,r,a0,a),xyz(q,r,b0,b),xyz(q,r,b1,b),xyz(q,r,a1,a),ink)
  const edges=[...Array.from({length:12},(_,i)=>-62+(HEAD+62)*i/11),STREET]
  for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i],sill=climb(b)+1
    for(const e of [-1,1]){
      const r=e*WALL
      strip(p,r,[a,20.55,sill],[b,20.55,sill],sky)
      strip(p,r,[a,sill,roofAt(a)],[b,sill,roofAt(b)],pane,panes)
      for(let h=sill;h<roofAt(b)-.1;h+=.95)m.beam(at(r,h,a),at(r,Math.min(h,roofAt(b)),b),h===sill?.18:.07,.08,blue)
      for(const s of [a,b])m.beam(at(r,sill,s),at(r,roofAt(s),s),.12,.12,blue)
    }
  }
  const LANDING=HEAD+1.3
  // Along the stair a wine red foot, a yellow band and a rail. The way to the lift has them level.
  for(const [r,out,from,to,line] of [[-WALL+.03,1,-62,STREET,climb],[.13,-1,-62,LANDING,climb],[WALL-.03,-1,-62,LANDING,()=>LOW]] as const){
    strip(p,r,[from,line(from)-.1,line(from)+.34],[to,line(to)-.1,line(to)+.34],wine)
    for(const [lo,hi,ink] of [[.34,.8,sky],[.8,.95,yellow]] as const)
      strip(p,r,[from,line(from)+lo,line(from)+hi],[to,line(to)+lo,line(to)+hi],ink)
    if(line===climb)for(const [a,b] of [[from,FOOT],[FOOT,HEAD],[HEAD,to]])if(b<a)m.beam(at(r+out*.05,climb(a)+1.02,a),at(r+out*.05,climb(b)+1.02,b),.06,.07,rail)
  }
  strip(p,.16,[-62,LOW-.1,LOW+1],[LANDING,LOW-.1,climb(LANDING)+1],sky)
  m.beam(at(-2.3,LOW-.08,FOOT),at(-2.3,HIGH-.08,HEAD),.32,.16,concrete)
  // The street bridge is the floor of the hall. On its edge towards the tracks the wall goes on, and a railing beyond it.
  strip(p,2.3,[STREET,HIGH-.3,HIGH+1],[END,HIGH-.3,HIGH+1],sky)
  strip(p,2.3,[STREET,HIGH+1,roofAt(STREET)],[END,HIGH+1,roofAt(END)],pane,panes)
  for(const h of [1,1.95])m.axis(p,2.3,HIGH+h,(STREET+END)/2,.1,.09,STREET-END,blue)
  for(const s of [-85.8,END])m.beam(at(2.3,HIGH,s),at(2.3,roofAt(s),s),.12,.12,blue)
  m.beam(at(-WALL,HIGH-.1,END),at(-WALL,roofAt(END),END),.14,.14,blue)
  for(const h of [.55,1.1])m.beam(at(2.1,HIGH+h,END),at(1.6,HIGH+.04+h,-92),.06,.07,blue)
  for(let i=0;i<=3;i++)m.post(at(2.1-i/6,HIGH,END-i*4/3),.04,1.12,blue)
  // One white roof from the platform to the hall.
  const wide=6.2,roof=(a:number,b:number)=>m.beam(at(0,roofAt(a)+.09,a),at(0,roofAt(b)+.09,b),wide,.18,white)
  roof(-50.6,-60);roof(-60,-81);roof(-81,END-.4)
  for(const s of [-54,-58,-66,-72,-78,-85.6])m.beam(at(-1,roofAt(s-.6)-.08,s-.6),at(-1,roofAt(s+.6)-.08,s+.6),.16,.07,glowing)
  const columns=[-52,-57]
  for(const s of columns)for(const e of [-1,1])m.post(at(e*WALL,LOW-.1,s),.09,3.4,blue,.09,12)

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

  /** A white roof on slanted posts along the open side, over a tiled wall with windows. */
  function awning(rows:readonly Row[],height:number,low:number,wall:(s:number)=>boolean){
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i],mix=(t:number)=>a.map((v,k)=>v+(b[k]-v)*t),length=Math.hypot(b[0]-a[0],b[1]-a[1])
      // Half a metre of eave past the posts and the wall.
      const eave=(q:readonly number[],h:number,out:number)=>{
        const l=Math.hypot(q[2]-q[0],q[3]-q[1]),t=(out>0?l+.5:-.5)/l
        return at(q[0]+(q[2]-q[0])*t,q[4]+height+h,q[1]+(q[3]-q[1])*t)
      }
      for(const h of [0,.2])m.quad(eave(a,h,-1),eave(b,h,-1),eave(b,h,1),eave(a,h,1),white)
      for(const o of [-1,1])m.beam(eave(a,.1,o),eave(b,.1,o),.08,.24,blue)
      const count=Math.max(1,Math.round(length/4))
      for(let j=0;j<count;j++){
        const [r,s,u,v,h]=mix(j/count),l=Math.hypot(u-r,v-s),lean=.25/l
        m.post(at(r,h-low,s),.17,low+.4,concrete,.13,10)
        m.beam(at(r,h+.35,s),at(r-(u-r)*lean,h+height,s-(v-s)*lean),.13,.13,blue)
        if(j%2)continue
        const q=mix((j+.35)/count),t=mix((j+.75)/count),mid=(k:readonly number[])=>at((k[0]+k[2])/2,k[4]+height-.06,(k[1]+k[3])/2)
        m.beam(mid(q),mid(t),.16,.07,glowing)
      }
      if(!wall(b[3]))continue
      const point=(q:readonly number[],h:number)=>at(q[2],q[4]+h,q[3])
      for(const [lo,hi,ink] of [[-low,1.15,0xd5d2ca],[1.15,1.3,yellow],[1.3,1.6,sky],[2.7,height,sky]] as const)
        tiles.quad(point(a,lo),point(b,lo),point(b,hi),point(a,hi),ink)
      panes.quad(point(a,1.6),point(b,1.6),point(b,2.7),point(a,2.7),white)
      for(const h of [1.6,2.7])m.beam(point(a,h),point(b,h),.1,.09,rail)
      const windows=Math.round(length/1.7)
      for(let j=0;j<=windows;j++)m.beam(point(mix(j/windows),1.6),point(mix(j/windows),2.7),j%2?.12:.3,.1,j%2?blue:sky)
    }
  }
  awning(WEST,3.25,.9,s=>s<=TURN)
  awning(BRIDGE,2.95,.05,()=>true)
  const map=tiling(),tiled=paint({map}),glass=paint({transparent:true,opacity:.34,depthWrite:false})
  const laid=tiles.add(details,tiled,'Kaakelit')
  if(laid)layTiles(laid,p)
  panes.add(details,glass,'Porrastalon lasit')
  const clear=details.userData.dispose
  details.userData.dispose=()=>{clear();for(const item of [map,tiled,glass])item.dispose()}
  const blocks=(rows:readonly Row[],r:number,s:number,wall:boolean)=>rows.slice(1).some((b,i)=>{
    const a=rows[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.max(1,Math.round(length/4))
    const near=(k:0|2)=>{
      const u=b[k]-a[k],v=b[k+1]-a[k+1],t=Math.max(0,Math.min(1,((r-a[k])*u+(s-a[k+1])*v)/(u*u+v*v)))
      return {t,off:Math.hypot(r-a[k]-u*t,s-a[k+1]-v*t)}
    }
    if(wall&&(b[3]<=TURN)&&near(2).off<.3)return true
    for(let j=0;j<count;j++)if(Math.hypot(r-a[0]-(b[0]-a[0])*j/count,s-a[1]-(b[1]-a[1])*j/count)<.32)return true
    return false
  })
  /** Walls and columns, by metres across and along the tracks. */
  return (r:number,s:number,y:number)=>{
    if(s<-50&&s>-66&&y<LOW+1)return Math.abs(Math.abs(r)-WALL)<.3&&(s<-61.7||columns.some(q=>Math.abs(s-q)<.3))||Math.abs(r-.15)<.12&&s<-61.9
    if(s<-82&&s>-93&&y>HIGH-1)return r>1.95-Math.max(0,END-s)*.12&&r<2.7||Math.abs(r+WALL)<.3&&(s>-84||Math.abs(s-END)<.3)||r<-2.7&&blocks(BRIDGE,r,s,true)
    return s>88&&s<153&&y<21.5&&r<-26&&blocks(WEST,r,s,true)
  }
}
