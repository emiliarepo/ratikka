import {normalSteps} from '../../../render/panels.js'
import {complete} from '../../../core/works.js'
import * as T from 'three'
type Point = readonly [x:number,y:number,z:number]
type Shaded = readonly [x:number,y:number,z:number,shade?:number]
type Profile = readonly [height:number,widthRadius:number,depthRadius?:number,xShift?:number,zShift?:number]
import {east,south,angle,centre,steps} from './ground.js'

export const replacedIds=['b740009']

// Local +z faces the square, heights are N2000. See docs/landmark-evidence.md.
export function createTeatteri(){
  return complete(teatteriSteps())
}

export function* teatteriSteps(){
  const group=new T.Group()
  group.name='Kansallisteatteri'
  group.position.set(east,0,south)
  group.rotation.y=angle
  const pi=Math.PI,stone=0xc6bcb2,ash=0x9b918c,cut=0xe6dbca,edge=0xd6cbbd
  const dark=0x30292b,iron=0x414044,oak=0xab6438,gilt=0xeeb670
  const clay=0xb55239,rust=0x903d2d,copper=0x73968a,verdigris=0x52766f
  const masonry: number[]=[],lit: number[]=[],lamps: number[]=[],metal: number[]=[],tint=new T.Color()
  let ox=0,oz=0,cos=1,sin=0,seed=310
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function wall(x=0,z=0,a=0){ox=x;oz=z;cos=Math.cos(a);sin=Math.sin(a)}
  function face(c: number,a: Shaded,b: Shaded,d: Shaded,e?: Shaded | null,batch=masonry){
    tint.setHex(c)
    for(const [x,y,z,k=1] of e?[a,b,d,a,d,e]:[a,b,d])
      batch.push(ox+x*cos+z*sin,y,oz-x*sin+z*cos,tint.r*k,tint.g*k,tint.b*k)
  }
  function panel(x: number,w: number,y: number,h: number,z: number,c: number,batch?: number[],k=1){
    const l=x-w/2,r=x+w/2
    face(c,[l,y,z,k],[r,y,z,k],[r,h,z],[l,h,z],batch)
  }
  function box(x: number,w: number,y: number,h: number,z: number,t: number,c: number,batch?: number[],bottom=true){
    const l=x-w/2,r=x+w/2
    panel(x,w,y,h,z,c,batch)
    panel(x,w,y,h,t,c,batch)
    for(const i of [l,r])face(c,[i,y,z],[i,h,z],[i,h,t],[i,y,t],batch)
    for(const j of bottom?[y,h]:[h])face(c,[l,j,z],[r,j,z],[r,j,t],[l,j,t],batch)
  }
  // Loft sections [height, x radius, depth radius, x shift, z shift].
  function loft(x: number,z: number,rows: readonly Profile[],c: number,n=10,batch=masonry){
    let prev: Point[] | undefined
    for(const [y,r,d=r,u=0,v=0] of rows){
      const ring=Array.from({length:n},(_,i): Point=>[x+u+r*Math.sin(2*pi*i/n),y,z+v+d*Math.cos(2*pi*i/n)])
      if(prev)for(let i=0;i<n;i++){
        const j=(i+1)%n
        if(r===0)face(c,prev[i],prev[j],ring[i],null,batch)
        else face(c,prev[i],prev[j],ring[j],ring[i],batch)
      }
      prev=ring
    }
  }
  function rail(a: Point,b: Point,r: number,c: number,n=6,batch=masonry){
    const axis=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u=new T.Vector3(0,Math.abs(axis.y)>.9?0:1,Math.abs(axis.y)>.9?1:0).cross(axis).normalize()
    const v=new T.Vector3().crossVectors(axis,u)
    const p=(pt: Point,i: number)=>new T.Vector3(...pt).addScaledVector(u,r*Math.sin(i*2*pi/n)).addScaledVector(v,r*Math.cos(i*2*pi/n)).toArray()
    for(let i=0;i<n;i++)face(c,p(a,i),p(a,i+1),p(b,i+1),p(b,i),batch)
  }
  function arch(x: number,y: number,z: number,r: number,w: number,c: number,n=14,depth=0,full=false,batch=masonry){
    const p=(i: number,s: number,t: number): Point=>[x+s*Math.cos(i),y+s*Math.sin(i),t]
    for(let i=0;i<n;i++){
      const a=i*pi*(full?2:1)/n,b=(i+1)*pi*(full?2:1)/n
      const t=z+(depth&&i%2?.014:0)
      if(!r)face(c,[x,y,t],p(a,w,t),p(b,w,t),null,batch)
      else face(c,p(a,r,t),p(a,r+w,t),p(b,r+w,t),p(b,r,t))
      if(depth){
        face(ash,p(a,r,t),p(b,r,t),p(b,r,z-depth),p(a,r,z-depth))
        face(stone,p(a,r+w,t),p(b,r+w,t),p(b,r+w,z-depth),p(a,r+w,z-depth))
        face(ash,p(a,r,t),p(a,r+w,t),p(a,r+w,z-depth),p(a,r,z-depth))
      }
    }
  }
  // Individually battered faces and shadowed upper arrises over a mortar bed.
  function blocks(x: number,w: number,y: number,h: number,z: number,pitch=.42){
    for(let j=y;j<h-.05;j+=pitch){
      const top=Math.min(h,j+pitch)-.014
      for(let l=x-w/2;l<x+w/2-.02;){
        const r=Math.min(x+w/2,l+.55+random()*.95)
        const s=z+.02+random()*.04,k=.82+random()*.26
        const a: Shaded=[l+.012,j,s,k*.9],b: Shaded=[r,j,s,k],d: Shaded=[r,top-.05,s,k],e: Shaded=[l+.012,top-.05,s,k]
        face(stone,a,b,d,e)
        face(edge,e,d,[r,top,z,k],[l+.012,top,z,k])
        l=r
      }
    }
  }
  function windowBay(x: number,w: number,y: number,h: number,z: number,arched=false,cols=2,warm: boolean | number=true){
    const r=w/2
    panel(x,w+.23,y-.1,h+.05,z+.09,ash)
    panel(x,w,y,h,z+.115,dark)
    if(arched){
      arch(x,h,z+.117,0,r,dark)
      arch(x,h,z+.27,r,.18,edge,11,.2)
      arch(x,h,z+.13,0,r-.09,0x59707c,14,0,false,warm?lit:masonry)
    }
    const a=warm?lit:masonry
    for(let i=0;i<cols;i++){
      const u=x-r+(i+.5)*w/cols
      panel(u,w/cols-.10,y+.1,h-.07,z+.13,warm?0x6a8292:0x51616d,a,.32)
      if(arched&&i)panel(u-w/cols/2,.065,h,h+Math.sqrt(r*r-(u-w/cols/2-x)**2),z+.15,iron)
    }
    for(const s of [-1,1])box(x+s*(r+.09),.18,y-.08,h,z+.27,z+.07,edge)
    box(x,w+.54,y-.19,y,z+.38,z+.05,cut)
    if(!arched)box(x,w+.46,h,h+.16,z+.31,z+.04,edge)
    panel(x,w,.65*y+.35*h,.65*y+.35*h+.075,z+.16,iron)
  }
  function pinnacle(x: number,y: number,z: number,r: number){
    loft(x,z,[[y,r],[y+.2,r*1.25],[y+.32,r],[y+.78,r*.83],[y+.85,r],[y+1.14,0]],edge,8)
  }
  function column(x: number,y: number,h: number,z: number,r: number){
    loft(x,z,[[y,r*1.42],[y+.16,r*1.42],[y+.27,r],[h-.43,r*.91],[h-.35,r*1.18],[h-.29,r],[h-.09,r*1.65],[h,r*1.65]],cut)
    for(const s of [-1,1])loft(x+s*r,z+.1,[[h-.41,.03],[h-.17,.13],[h-.04,0]],stone,6)
  }
  function rose(x: number,y: number,z: number,r: number){
    arch(x,y,z,0,r,ash,16,0,true)
    for(let i=0;i<8;i++){
      const a=i*pi/4
      arch(x+.55*r*Math.sin(a),y+.55*r*Math.cos(a),z+.024,0,r*.26,cut,6,0,true)
    }
    arch(x,y,z+.06,0,r*.32,edge,8,0,true)
  }
  function hip(x: number,z: number,w: number,d: number,y: number,h: number,ridge: number,c: number,along=false){
    const p=(u: number,v: number,t: number): Point=>along?[x+v,t,z+u]:[x+u,t,z+v]
    for(const s of [-1,1]){
      face(c,p(-w,s*d,y),p(w,s*d,y),p(ridge,s*.001,h),p(-ridge,s*.001,h))
      face(c,p(s*w,-d,y),p(s*w,d,y),p(s*ridge,0,h))
    }
  }
  // Red clay courses run round each steep, slightly bellied pavilion.
  function tower(x: number){
    box(x,5.9,1.8,21.65,.62,-4.5,ash)
    blocks(x,5.9,3.8,21.58,.62)
    for(const [y,h,w,c] of [[1.8,3.75,6,ash],[3.75,4.52,6,0xb49687],[4.52,4.75,6.17,edge],[8.6,8.94,6.25,cut],[21.5,21.86,6.24,cut],[21.86,22,6.42,copper]])
      box(x,w,y,h,.94,-4.65,c)
    windowBay(x,1.78,5.24,6.18,.69,true,3,false)
    for(const s of [-1,1])panel(x+s*.58,.56,3.66,4.41,.97,dark)
    for(const u of [-.86,0,.86]){
      windowBay(x+u,.62,9.78,12.41,.69,false,1)
      windowBay(x+u,.62,12.82,14.7,.69,true,1)
    }
    box(x,3,15.79,16.04,1.09,.67,cut)
    for(const s of [-1,1]){
      rose(x+s*.73,16.58,.78,.51)
      column(x+s*2.52,17.7,20.33,.75,.32)
      pinnacle(x+s*2.52,20.31,.75,.35)
    }
    windowBay(x,2.77,18.05,18.66,.69,true,5)
    box(x,5.87,20.62,21.41,.81,.62,edge)
    for(let i=-4;i<=4;i++)rose(x+i*.58,21,.83,.26)
    const p=(i: number,u: number,v: number): Point=>{
      const t=i/29,r=3.18*(1-t**1.25)+.06
      return [x+u*r,22+9.34*t,-1.82+v*.84*r]
    }
    for(let i=0;i<29;i++)for(let j=0;j<4;j++){
      const corner=(k: number,m: number)=>p(k,m===0||m===3?-1:1,m<2?1:-1)
      const a=corner(i,j),b=corner(i,(j+1)%4),d=corner(i+1,(j+1)%4),e=corner(i+1,j)
      face(i%3?clay:0xb95c42,a,b,d,e)
      rail(a,b,.042,rust,4)
      rail(a,e,.073,0xc96a49,5)
    }
    loft(x,-1.82,[[31,.28],[31.31,.09],[31.43,.2],[31.58,.14],[31.63,0]],copper)
  }
  // Entry, five-bay loggia and the curved balcony rails.
  box(0,19.5,1.8,19.19,0,-15,ash)
  blocks(0,19.5,4.2,19.19,0)
  box(0,19.53,1.8,4.6,.18,-.03,0xb89c91)
  box(0,19.56,8.52,8.89,.42,-.01,edge)
  for(const {y,z} of steps){
    box(0,15.8,y-.26,y-.015,z,.02,edge)
    box(0,15.86,y-.065,y,z+.04,.02,cut)
    for(let i=-5;i<=5;i++)panel(i*1.41,.015,y-.172,y-.066,z+.006,ash)
  }
  for(const x of [-4.47,0,4.47]){
    panel(x,2.1,3.79,6.45,.21,dark)
    arch(x,6.45,.21,0,1.05,dark)
    arch(x,6.45,.22,0,.91,0x59636a,14,0,false,lit)
    arch(x,6.45,.57,1.04,.64,cut,13,.5)
    arch(x,6.45,.61,1.65,.07,edge)
    arch(x,6.45,.29,.94,.085,oak)
    for(const s of [-1,1]){
      const u=x+s*.48
      column(x+s*1.25,4.58,6.45,.32,.195)
      panel(u,.928,3.84,6.37,.25,oak)
      panel(u,.65,4.86,6.12,.27,dark)
      panel(u,.53,4.92,6.03,.28,0x70422c,lit,.35)
      panel(u,.65,4.09,4.71,.27,0x814626)
      panel(u,.58,4.14,4.66,.28,oak)
      box(x+s*.115,.045,4.7,5.06,.39,.28,gilt)
    }
    for(const u of [-.48,0,.48])panel(x+u,.066,6.43,6.45+Math.sqrt(.87-u*u),.26,oak)
    box(x,2.08,6.33,6.45,.32,.21,oak)
    for(let i=0;i<3;i++)box(x,2.22,i?4.05+(i-1)*.115:3.94,4.05+i*.115,1.69-i*.26,.24,stone,undefined,i===0)
    loft(x,.81,[[7.47,.07],[7.74,.34],[7.96,.29],[8.36,.97],[8.53,1.28],[8.77,1.28],[8.88,1.17],[8.88,0]],edge,20)
    const p=(j: number,y: number): Point=>[x+1.16*Math.cos(j*pi/20),y,.81+1.16*Math.sin(j*pi/20)]
    for(let j=0;j<20;j++){
      if(j%2){
        const [u,,v]=p(j,9.43)
        loft(u,v,[[9.38,.025],[9.48,.093],[9.52,.083],[9.57,0]],0x907656,7)
      }
      rail(p(j,8.88),p(j,9.79),.036,iron,4)
      for(const y of [9.06,9.61,9.79])rail(p(j,y),p(j+1,y),.046,iron,4)
      for(const s of [-1,1])rail(p(j,9.33),p(j+.5,9.33+.27*s),.024,iron,4)
    }
  }
  yield
  for(let i=-2;i<=2;i++){
    const x=i*2.235
    windowBay(x,1.88,9,12.15,.065,true,3)
    arch(x,12.15,.69,.91,.23,edge,13,.53)
    if(i===2)column(x+1.12,8.88,12.16,.45,.21)
    column(x-1.12,8.88,12.16,.45,.21)
  }
  box(0,10.94,14.18,14.69,.55,.09,ash)
  box(0,10.88,14.25,14.62,.58,.54,iron)
  box(0,19.45,14.91,16.92,.1,0,edge)
  for(const s of [-1,1]){
    for(const u of [3.58,8.03]){
      arch(s*u,15.93,.19,0,.63,0x475465,18,0,true)
      arch(s*u,15.93,.32,.55,.18,cut,18,.2,true)
      for(const k of [-1,0,1])rail([s*u,15.47,.23],[s*u+.46*k,16.39-.3*Math.abs(k),.23],.038,iron)
      for(const k of [-1,1])rose(s*u+1.37*k,15.94,.18,.47)
    }
    windowBay(s*7.89,.67,9.57,12.44,.072,true,1,false)
    windowBay(s*7.89,.63,5.05,6.68,.072,true,1)
    box(s*7.09,1.5,3.83,5.57,.49,.15,iron)
    panel(s*7.09,1.28,4,5.43,.5,0x342f45)
    arch(s*7.09,4.96,.52,0,.33,0xcb7352,15,0,true)
    for(let i=0;i<3;i++)panel(s*7.09,.92-i*.13,4.19+i*.09,4.22+i*.09,.53,edge)
    const x=s*8.46
    box(x,1.14,1.85,3.32,5.74,.09,ash)
    box(x,1.27,3.29,3.47,5.8,1.42,edge)
    box(x,1.24,2.16,4.04,5.85,4.55,edge)
    box(x,1,4,5.53,5.74,4.64,ash)
    blocks(x,.99,4,5.52,5.74,.35)
    box(x,1.13,5.39,5.56,5.8,4.57,edge)
    box(x,1.3,3.78,3.91,5.89,4.52,cut)
    loft(x,5.18,[[5.38,.67],[5.8,.47],[5.97,.47],[6.71,.15],[6.84,.35],[6.98,.35]],iron,8)
    loft(x,5.18,[[6.98,.23],[7.7,.31]],0xffe6aa,8,lamps)
    loft(x,5.18,[[7.7,.42],[7.78,.42],[8.16,.09],[8.36,0]],iron,8)
    for(let i=0;i<8;i++){
      const a=i*pi/4
      rail([x+.25*Math.sin(a),6.98,5.18+.25*Math.cos(a)],[x+.33*Math.sin(a),7.74,5.18+.33*Math.cos(a)],.033,iron,4)
    }
    for(let i=0;i<5;i++)rail([s*7.66,2.53+.34*i,5.5-.94*i],[s*7.66,3.42+.34*i,5.5-.94*i],.041,iron)
    rail([s*7.66,3.42,5.5],[s*7.66,4.78,1.74],.055,iron)
    box(s*7.94,4.04,17.14,17.96,.42,-1,stone)
    box(s*7.94,4.15,17.94,18.16,.57,-.44,cut)
    for(let j=0;j<8;j++){
      const u=s*(6.22+j*.48)
      box(u,.23,18.1,19.12,.45,-.08,edge)
      if(j%2)box(u,.31,17.44,17.96,.54,.11,cut)
    }
    box(s*7.94,4.15,19.03,19.26,.59,-.41,cut)
    column(s*5.96,15.11,18.11,.34,.19)
    pinnacle(s*5.96,19.25,.27,.25)
    tower(s*12.67)
  }
  for(const x of [-.91,0,.91])windowBay(x,x?.62:.87,15.07,x?16.95:17.65,.12,true,1)
  yield
  // The gable cap and a separate cross ridge over the foyer.
  face(ash,[-6.3,18.9,.11],[6.3,18.9,.11],[0,26.64,.11])
  for(let i=0;i<18;i++)blocks(0,12.09-i*.67,19+i*.42,19.42+i*.42,.12)
  for(const s of [-1,1]){
    face(clay,[0,26.57,0],[s*6.16,19.14,0],[s*6.16,19.14,-7],[0,26.57,-7])
    rail([0,26.74,.23],[s*6.14,19.14,.23],.17,cut,8)
    for(const u of [.31,.84,1.66])windowBay(u*s,.39,20.7,21.94,.2,false,1,false)
    column(s*.6,23.71,26.63,.37,.11)
    pinnacle(s*.6,26.58,.37,.14)
  }
  rose(0,24.32,.27,.58)
  arch(0,22.64,.25,0,.51,ash)
  arch(0,22.64,.38,.49,.23,cut,9,.14)
  pinnacle(0,26.66,.21,.23)
  hip(0,-7.48,10.05,7.34,19.14,27.88,6.18,clay)
  for(let i=1;i<27;i++){
    const k=i/27,x=10.05-3.87*k,y=19.14+8.74*k,z=-.13-7.34*k
    rail([-x,y,z],[x,y,z],.044,rust,4)
  }
  yield
  // The two street elevations step out at the stairs and stage house.
  for(const [a,b,w,h] of [[4.5,16.4,19.05,17.35],[16.4,36.1,16,17.32],[36.1,55,19.04,17.49],[55,65.8,18.55,18.18]]){
    box(0,w*2,4.03,h-.28,-a,-b,stone,undefined,false)
    box(0,w*2+.38,h-.28,h,-a+.14,-b-.14,edge)
    box(0,w*2+.2,1.8,4.03,-a+.07,-b-.07,ash)
    for(const s of [-1,1]){
      wall(s*w,-(a+b)/2,s*pi/2)
      const n=Math.round((b-a)/3)
      for(let j=0;j<n;j++){
        const u=(j-(n-1)/2)*(b-a)/n
        panel(u,1.21,2.77,3.64,.125,iron)
        for(const t of [-1,0,1])panel(u+t*.36,.29,2.82,3.59,.138,0x40515b)
        box(u,1.38,3.61,3.74,.24,.1,stone)
      }
      box(0,b-a,3.95,4.16,.19,0,edge)
      for(let j=0;j<n;j++){
        const u=(j-(n-1)/2)*(b-a)/n
        windowBay(u,1.23,4.88,7.18,0,true,2,j%2)
        windowBay(u,1.22,9.3,12.42,0,false,2,j%3)
        windowBay(u,1.02,13.23,15.1,0,true,2,false)
        if(j===0||j===n-1)blocks(u-1.19,.67,4.1,17,.02,.5)
      }
      box(0,b-a,8.36,8.68,.22,.02,edge)
      wall()
    }
  }
  yield
  for(const s of [-1,1]){
    const x=s*17.27
    blocks(x,3.54,4.09,17,-4.5)
    windowBay(x,1.25,4.03,7,-4.42,true)
    windowBay(x,1.3,9.22,13.53,-4.42,true)
    pinnacle(s*18.75,17.38,-4.56,.35)
    wall(s*15.62,-1.94,s*pi/2)
    blocks(0,5.08,4.8,21.5,0)
    for(const y of [5.1,10.22,14.4,18.1])windowBay(0,1.56,y,y+1.84,.06,true,3)
    wall()
    for(const [z,d,y,h,c] of [[-10.45,6.14,17.35,23.88,clay],[-45.35,9.54,17.49,24.34,copper]]){
      const u=s*19.28
      face(edge,[u,y,z-d],[u,y,z+d],[u,h,z])
      for(const k of [-1,1]){
        face(c,[u,y,z+d*k],[u,h,z],[0,h,z],[0,y,z+d*k])
        rail([u,y,z+d*k],[u,h,z],.17,edge)
      }
      wall(u,z,s*pi/2)
      for(const j of [-1,0,1])windowBay(j*1.41,.7,y+.76,y+2.68,0,true,1,false)
      wall()
    }
    box(s*15.7,4.8,1.8,18.56,-65.8,-79.64,ash)
  }
  yield
  for(const s of [-1,1]){
    wall(s*18.1,-72.72,s*pi/2)
    for(let i=-2;i<=2;i++){
      const u=i*2.56
      for(const y of [6.8,10.32,13.84])windowBay(u,1.46,y,y+2.06,0,false,2,i%2)
      if(!i)box(u,4.9,1.86,5.65,.17,0,iron)
    }
    for(let i=0;i<12;i++)panel(0,4.75,2.23+i*.27,2.3+i*.27,.2,ash)
    box(0,13.94,18.19,18.61,.27,-.11,copper)
    wall(s<0?-18.86:19.34,-88.7,s*pi/2)
    for(let i=0;i<10;i++){
      const u=i*1.76-7.92
      for(const y of [3.3,7.45,11.6,15.75])panel(u,1.47,y,y+2.8,.06,0x566976,i%3?masonry:lit,.34)
      box(u+.84,.13,2.26,21.91,.16,0,ash)
    }
    wall()
  }
  box(0,25.42,1.8,18.86,-14.92,-35.81,stone)
  box(0,25.42,1.8,21.71,-35.81,-79.75,stone)
  for(const s of [-1,1]){
    box(s*14.23,3.58,17.29,17.47,-16.39,-36.12,verdigris)
    box(s*12.57,.28,18.86,19.77,-16.39,-35.81,copper)
    for(let j=0;j<14;j++){
      const z=-16.6-1.44*j
      rail([s*16.02,17.49,z],[s*12.53,17.49,z],.05,copper,4)
    }
  }
  hip(0,-25.34,11.06,13.19,19.4,24.47,10.3,copper,true)
  yield
  for(const s of [-1,1]){
    face(verdigris,[s*13.19,19.4,-14.28],[s*13.19,19.4,-36.4],[s*12.46,18.72,-36.4],[s*12.46,18.72,-14.28])
    for(let i=0;i<12;i++){
      const z=-15.43-1.75*i
      rail([s*13.19,19.44,z],[0,24.53,z],.045,verdigris,4)
    }
    for(let j=0;j<4;j++){
      const x=s*12.71,z=-18.22-j*4.74
      box(x,1.1,19.1,21.91,z+.75,z-.75,ash)
      box(x,1.36,21.87,22.07,z+.88,z-.88,edge)
      pinnacle(x,22.07,z,.29)
    }
  }
  box(0,4,23.44,27.47,-22,-25.1,verdigris)
  yield
  // High fly tower, metal ribs, louvred lantern and rear service range.
  for(const s of [-1,1]){
    box(s*15.61,5.85,18.17,18.37,-55,-65.8,verdigris)
    box(s*15.7,4.84,18.56,18.64,-65.8,-79.64,verdigris)
  }
  box(0,25.42,21.71,29,-35.81,-54.3,verdigris,undefined,false)
  for(const s of [-1,1]){
    const p=(u: number,v: number): Point=>[u*12.85,29,-45.05+9.4*v]
    const q=(u: number,v: number): Point=>[u*4.15,38,-45.05+2.64*v]
    face(copper,p(-1,s),p(1,s),q(1,s),q(-1,s))
    face(copper,p(s,-1),p(s,1),q(s,1),q(s,-1))
    for(let j=-10;j<=10;j++){
      rail(p(j/10,s),q(j/10,s),.057,verdigris,4)
      rail(p(s,j/10),q(s,j/10),.057,verdigris,4)
    }
    for(let i=-4;i<=4;i++)box(s*12.75,.13,22,29,-44.93+2*i,-45.09+2*i,copper)
  }
  for(let i=-5;i<=5;i++)box(i*2.15,.12,22,29,-35.68,-54.42,copper)
  box(0,8.3,37.9,38.63,-42.41,-47.69,iron)
  hip(0,-45.05,4.35,2.77,38.63,39.8,1.53,copper)
  box(.24,38.2,1.8,22.04,-79.6,-97.8,0x646560)
  box(.24,38.58,21.87,22.12,-79.43,-97.95,iron)
  box(7.6,2.46,22,24.8,-85.2,-89.3,ash)
  wall(.24,-97.8,pi)
  for(let i=0;i<27;i++){
    const x=-18.2+i*1.4
    panel(x,1.28,2.22,5.4,.09,0x45535b,lit,.32)
    if(i>18)continue
    for(let j=0;j<10;j++){
      if(j<7&&i>6)continue
      panel(x,1.29,5.55+j*1.63,7.09+j*1.63,.085,j%3===0?0x879291:0x5c737d,j%3&&i%3?lit:masonry,.71)
    }
    box(x-.7,.12,i<7?5.41:16.87,21.92,.23,.04,iron)
  }
  for(let i=0;i<29;i++){
    const u=-8.56+i*.97
    panel(u,.937,5.46,i>18?21.82:16.87,.043,i%3?0x797872:0x72716d)
  }
  for(const y of [5.4,16.76])box(.04,38.21,y,y+.13,.19,.04,iron)
  box(-13.95,10,5.26,5.47,2.29,.07,iron)
  for(const x of [-18.4,-9.5,-4,4,12,17.6])box(x,.33,1.9,5.61,.49,.01,edge)
  wall()
  yield
  // Kivi. The chair and the crossed knees sit on the same bronze casting.
  const plinth=0x9b6b58,bronze=0x557268,light=0x809589,deep=0x364b48
  wall(0,centre)
  box(0,3.98,2.24,2.76,2.39,-2.39,ash)
  box(0,4.07,2.76,3.03,2.43,-2.43,edge)
  box(0,2.61,3.03,3.11,1.58,-1.58,dark)
  box(0,2.68,3.11,5.17,1.62,-1.62,plinth)
  box(0,2.41,5.17,5.43,1.47,-1.47,deep,metal,false)
  box(0,1.26,5.42,6.52,.23,-.96,deep,metal)
  box(0,1.31,6.47,6.63,.32,-1,bronze,metal)
  box(0,1.28,6.57,7.53,-.78,-1.03,bronze,metal)
  for(const s of [-1,1]){
    for(const z of [.21,-.93])box(s*.63,.17,5.41,6.73,z+.1,z-.1,bronze,metal)
    wall(s*.65,centre-.36,s*pi/2)
    panel(0,.95,5.6,6.39,.012,deep,metal)
    for(let i=0;i<5;i++){
      const u=(i-2)*.17
      loft(u,.027,[[5.65,.06],[6+i%2*.09,.082],[6.17,.029],[6.25,.069],[6.31,0]],bronze,6,metal)
    }
  }
  wall(0,centre)
  function cast(x: number,z: number,rows: readonly Profile[],c: number=bronze,n=12){loft(x,z,rows,c,n,metal)}
  // Resting boot, trailing boot, cloth creases and lap.
  for(const [x,y,z,s] of [[.28,5.43,1.03,1],[-.65,5.57,.96,-1]]){
    cast(x,z,[[y,.164,.34],[y+.062,.171,.35],[y+.142,.15,.29,0,-.015],[y+.22,.118,.15,0,-.145],[y+.31,.103,.123,0,-.15]],light)
    cast(x,z,[[y+.2,.156,.18,0,-.14],[y+.27,.192,.2,0,-.14],[y+.34,.152,.156,-s*.035,-.15],[6.28,.19,.19,-s*.23,s>0?-.19:-.34],[6.73,.218,.221,-s*.54,s>0?-.28:-.55],[6.85,.13,.146,-s*.55,s>0?-.29:-.56]],bronze)
  }
  cast(-.21,.04,[[6.43,.31,.52],[6.61,.34,.59],[6.76,.29,.56],[6.88,.18,.42],[6.95,0]],bronze)
  cast(.24,.04,[[6.49,.28,.44],[6.76,.31,.64,-.08],[6.93,.27,.54,-.34,.23],[7.04,.18,.32,-.46,.46],[7.09,0,0,-.5,.51]],light)
  cast(0,-.29,[[6.49,.62,.56],[6.81,.59,.53],[7.14,.55,.44,0,-.03],[7.65,.64,.39,0,.03],[7.83,.54,.32,0,.055],[7.95,.24,.21,0,.08]],bronze,16)
  face(deep,[-.3,7.85,.055],[.14,7.04,.24],[.24,7.88,.06],null,metal)
  for(const s of [-1,1]){
    face(light,[s*.34,7.82,.05],[s*.27,7.53,.21],[s*.34,7.47,.2],[.12,7.05,.26],metal)
    rail([s*.18,7.83,.107],[.105,7.13,.25],.024,light,5,metal)
  }
  cast(-.58,-.06,[[7.02,.16,.17,.1,.18],[7.2,.199,.23,0,.13],[7.68,.183,.22,.022,-.11],[7.79,.15,.2,.1,-.12],[7.85,0,0,.18,-.15]],light)
  cast(.58,-.34,[[6.53,.135,.17,.08,.08],[6.95,.179,.19,.125,-.09],[7.36,.157,.23,.09,-.14],[7.72,.181,.22,0,-.03],[7.83,0,0,-.11]],bronze)
  rail([-.56,7.16,.11],[-.066,7.054,.49],.16,light,10,metal)
  cast(.04,.54,[[6.72,.091,.068,.07,.07],[6.96,.144,.114,.05,.034],[7.13,.154,.118,-.048,-.04],[7.18,0,0,-.08,-.09]],light)
  for(let i=0;i<4;i++)rail([i*.059,6.99,.65],[.044+i*.056,6.715,.676],.034,light,6,metal)
  // Downturned head, pronounced brow, high forehead, short swept hair.
  cast(0,-.113,[[7.77,.22],[8.02,.156,.178,0,.021],[8.18,.18,.18,0,.057]],deep)
  cast(-.016,.031,[[7.907,.089,.111,0,.115],[7.99,.164,.178,0,.072],[8.113,.216,.216,0,.034],[8.216,.201,.224],[8.35,.221,.245],[8.506,.184,.198],[8.57,0]],light,16)
  cast(-.023,-.019,[[8.04,.177,.125,0,-.085],[8.245,.23,.218],[8.39,.254,.258],[8.52,.216,.23,-.017,.041],[8.59,.131,.163,-.043,.056],[8.63,0]],deep,16)
  cast(-.016,.269,[[8.04,.045,.046],[8.077,.059,.069],[8.224,.027,.02,0,-.036]],light,6)
  for(const s of [-1,1]){
    rail([-.016+s*.024,8.209,.252],[-.016+s*.161,8.228,.187],.037,bronze,6,metal)
    rail([-.016+s*.041,8.165,.239],[-.016+s*.14,8.17,.198],.022,deep,5,metal)
    cast(-.016+s*.208,.02,[[8.02,.021],[8.13,.052,.066],[8.197,0]],bronze,7)
  }
  rail([-.083,7.994,.263],[.058,7.982,.263],.018,deep,5,metal)
  for(const s of [-1,1]){
    rail([.06,7.09,.529],[.42*s,6.97,.434],.026,light,5,metal)
    rail([s*.27,7.43,.164],[s*.45,6.78,.149],.021,light,5,metal)
    rail([s*.05,8.36,.237],[s*.17,8.42,.172],.03,bronze,6,metal)
    for(let i=0;i<3;i++)rail([s*.18,8.44,.14-i*.09],[s*.087,8.57,.097-i*.09],.038,bronze,6,metal)
  }
  cast(.693,-.183,[[6.38,.053],[6.51,.116],[6.73,.107]],light,8)
  for(let i=0;i<4;i++)rail([.746,6.55,-.25+i*.045],[.725,6.32,-.22+i*.043],.026,light,6,metal)
  yield
  function* mesh(data: number[]){
    const geometry=new T.BufferGeometry(),p=new Float32Array(data.length/2),c=new Float32Array(p.length)
    for(let i=0;i<p.length;i+=3)for(let j=0;j<3;j++){
      p[i+j]=data[2*i+j]
      c[i+j]=data[2*i+j+3]
    }
    data.length=0
    geometry.setAttribute('position',new T.BufferAttribute(p,3))
    geometry.setAttribute('color',new T.BufferAttribute(c,3))
    yield
    yield* normalSteps(geometry)
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    const part=new T.Mesh(geometry,material)
    part.castShadow=part.receiveShadow=data===masonry||data===metal
    group.add(part)
    return material
  }
  const walls=yield* mesh(masonry),glass=yield* mesh(lit),lantern=yield* mesh(lamps),patina=yield* mesh(metal)
  function inscription(text: string,y: number,z: number,w: number,h: number,color: string){
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=96
    const g=canvas.getContext('2d')
    if(!g)throw new TypeError('Canvas 2D context unavailable')
    g.fillStyle=color
    g.textAlign='center'
    g.font='bold 77px Georgia, serif'
    g.fillText(text,512,76,1010)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const part=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    part.position.set(0,y,z)
    group.add(part)
  }
  inscription('K A N S A L L I S T E A T T E R I',14.435,.6,9.52,.34,'#e3bf88')
  inscription('A L E K S I S   K I V I',4.55,centre+1.64,2.31,.31,'#b7bda6')
  function update({night=0}: {night?: number}){
    walls.emissive.setHex(0xffe6ce).multiplyScalar(.016+.009*night)
    glass.emissive.setHex(0xffae56).multiplyScalar(.56*night)
    lantern.emissive.setHex(0xffb74c).multiplyScalar(.18+1.8*night)
    patina.emissive.setHex(0x84b7a3).multiplyScalar(.03+.03*night)
  }
  function dispose(){
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      const geometry:unknown=mesh.geometry,material:unknown=mesh.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material){
        if('map' in material && material.map instanceof T.Texture)material.map.dispose()
        material.dispose()
      }
    }
  }
  update({})
  return {group,update,dispose}
}
