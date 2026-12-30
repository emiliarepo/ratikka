// The fronts of long-distance trains. Each type has the side profile of the real one, with its windscreen and lamps laid on.
import {Vector3} from 'three'
import type {Batch,Rect,Vertex} from '../commuter/batch.js'
import {GLASS,RED,WHITE} from '../commuter/finish.js'
import {rubber,steel} from '../commuter/cab.js'

type Curve=readonly (readonly [at:number,value:number])[]
/** Colours from below, each up to a height. */
export type Inks=readonly (readonly [top:number,ink:number])[]
export interface Face {
  /** How far ahead of the straight body the middle of the front is at each height. */
  profile:Curve
  /** The width of the front at each height, as a part of the body's own. */
  width:Curve
  /** How much further back the corners are than the middle. */
  bulge:number
  inks:Inks
  /** The sides of the nose, where they differ. */
  cheeks?:Inks
  /** Side buffers and a screw coupling, or a hatch with an automatic coupler behind it. */
  buffers:boolean
  /** The lower and the upper edge of the windscreen. */
  screen:readonly [foot:number,top:number]
  /** How far right of the middle the driver sits, where a post divides the windscreen. */
  aside?:number
  details(on:Surface):void
}
type Side=-1|1
/** Draws on the curved front, in metres from its middle and above the rail. */
export interface Surface {
  high:boolean
  /** A rounded shape that may be narrower at the top. lift is the layer. */
  plate(x:number,y0:number,y1:number,low:number,top:number,r:number,ink:number,layer?:number,kind?:number,map?:Rect):void
  lamp(x:number,y:number,r:number,red?:boolean):void
  line(x0:number,y0:number,x1:number,y1:number,width:number,ink:number,layer?:number):void
  /** The same on both sides of the nose. z is metres ahead of the straight body, and lean moves the top back. */
  cheek(z:number,y0:number,y1:number,low:number,top:number,r:number,ink:number,layer?:number,kind?:number,lean?:number):void
}

export const paint={white:0xf0f1ee,leaf:0x62b346,green:0x159a4c,deep:0x0b6a39,grey:0x969b9d,roof:0x7f8588,skirt:0x565b60,dark:0x111417,glass:0x17222a,silver:0xc6cacb}
const {white,leaf,green,grey,skirt,dark,glass,silver}=paint

export function curve(points:Curve,at:number){
  let i=1
  while(i<points.length-1&&points[i][0]<at)i++
  const [a,p]=points[i-1],[b,q]=points[i]
  return p+(q-p)*Math.max(0,Math.min(1,(at-a)/(b-a)))
}
const inkAt=(inks:Inks,y:number)=>(inks.find(([top])=>y<top)??inks[inks.length-1])[1]

/** A windscreen in its dark surround, with one pane or two. */
function screen({plate}:Surface,y0:number,y1:number,low:number,top:number,r:number,panes=1){
  plate(0,y0,y1,low,top,r,dark)
  const e=.07
  if(panes===1)plate(0,y0+e,y1-e,low-2*e,top-2*e,r*.8,glass,2,GLASS)
  else for(const s of [-1,1])plate(s*(low+top)/8,y0+e,y1-e,low/2-1.7*e,top/2-1.7*e,r*.6,glass,2,GLASS)
}
const wiper=({line,high}:Surface,x0:number,y0:number,x1:number,y1:number)=>{
  if(!high)return
  line(x0,y0,(x0+x1)/2,(y0+y1)/2,.035,rubber,4)
  line(x0*.4+x1*.6,y0*.6+y1*.4,x1,y1,.055,rubber,4)
}
function pendolino(on:Surface,hatch:number){
  const {plate,lamp,line,cheek,high}=on
  screen(on,2.17,3.24,1.98,1.72,.22)
  for(const s of [-1,1]){
    plate(s*.67,1.77,2.09,.62,.5,.12,dark)
    lamp(s*.55,1.92,.095);lamp(s*.76,1.92,.095);lamp(s*.9,1.87,.045,true)
    wiper(on,s*.12,2.24,s*.34,2.98)
  }
  if(high){
    for(let i=0;i<5;i++)line(-.3,1.8+i*.06,.3,1.8+i*.06,.022,0x5b6064)
    // The hatch in front of the coupler.
    const k=.022
    line(-.72,1.66,.72,1.66,k,hatch);line(-.78,1.02,.78,1.02,k,hatch)
    for(const s of [-1,1])line(s*.72,1.66,s*.78,1.02,k,hatch)
  }
  // The third headlight, above the windscreen.
  plate(0,3.33,3.5,.46,.42,.05,dark)
  lamp(-.11,3.41,.06);lamp(.11,3.41,.06)
  cheek(.86,2.12,2.92,1.05,.4,.15,dark,1,0,.42)
  cheek(.85,2.18,2.85,.89,.31,.11,glass,2,GLASS,.4)
}

export const faces:Readonly<Record<string,Face>>={
  // The driving coach at the end of an InterCity.
  driving:{profile:[[.38,1.95],[.95,2.5],[1.5,2.7],[1.95,2.6],[2.6,2.27],[3.3,1.86],[3.7,1.58],[4.2,1.13],[4.65,.68],[5,.3],[5.15,.1],[5.22,0]],
    width:[[.4,.9],[2,.91],[3.7,.86],[5.2,.88]],bulge:.6,buffers:true,screen:[2.05,3.4],
    inks:[[1.2,skirt],[1.45,white],[1.88,leaf],[3.78,white],[9,grey]],cheeks:[[1.2,skirt],[1.45,white],[1.85,leaf],[3.1,white],[9,grey]],
    details(on){
      const {plate,lamp,line,cheek,high}=on
      screen(on,1.98,3.72,2.32,1.98,.2)
      for(const s of [-1,1]){
        plate(s*.97,1.5,1.84,.52,.52,.08,silver)
        lamp(s*.85,1.67,.105);lamp(s*1.08,1.67,.105,true)
      }
      plate(0,3.45,3.6,.9,.88,.03,0x2b3237,3)
      lamp(0,3.94,.075)
      if(high)for(let i=0;i<3;i++)line(-.27,4.28+i*.07,.27,4.28+i*.07,.03,0x3c4144)
      wiper(on,.05,2.05,.5,2.75)
      cheek(.12,2.42,3.18,.62,.52,.14,dark,1,0,.08)
      cheek(.12,2.48,3.12,.5,.4,.1,glass,2,GLASS,.08)
    }},
  Sr1:{profile:[[.85,.42],[1.2,.52],[1.8,.55],[2.2,.52],[2.7,.36],[3.2,.22],[3.35,.36],[3.55,.34],[3.9,.12],[4.15,0]],
    width:[[.8,.97],[4.2,.97]],bulge:.16,buffers:true,screen:[2.31,3.11],aside:.66,
    inks:[[1.02,skirt],[1.3,0xe5b92b],[1.78,green],[3.32,white],[9,grey]],
    details(on){
      const {plate,lamp,line,high}=on
      for(const s of [-1,1]){
        plate(s*.68,2.24,3.18,1.28,1.2,.1,dark)
        plate(s*.68,2.31,3.11,1.14,1.06,.07,glass,2,GLASS)
        plate(s*1.02,1.4,1.7,.3,.3,.15,silver)
        lamp(s*1.02,1.55,.12);lamp(s*.72,1.52,.06,true)
        wiper(on,s*.4,2.3,s*.75,2.9)
        if(high)for(let i=0;i<4;i++)line(s*(.42+i*.26),1.03,s*(.56+i*.26),1.29,.11,dark)
      }
      plate(0,3.36,3.68,.62,.62,.1,0x2b3237)
      lamp(-.15,3.52,.11);lamp(.15,3.52,.11)
    }},
  Sr2:{profile:[[.7,1.55],[1.05,1.9],[1.5,2],[2.1,1.86],[2.28,1.76],[2.8,1.34],[3.35,.92],[3.6,.72],[3.95,.4],[4.15,.14],[4.25,0]],
    width:[[.7,.9],[2.1,.9],[3.35,.82],[4.25,.82]],bulge:.5,buffers:true,screen:[2.35,3.29],
    inks:[[1.05,skirt],[1.7,white],[2.08,green],[3.42,white],[9,grey]],cheeks:[[1.05,skirt],[1.7,white],[2.08,green],[3.3,white],[9,grey]],
    details(on){
      const {plate,lamp,line,cheek,high}=on
      screen(on,2.28,3.36,2.24,1.92,.17)
      for(const s of [-1,1]){
        // Low, wide lamps in one dark housing.
        plate(s*.8,1.36,1.6,.66,.66,.05,dark)
        plate(s*.72,1.41,1.55,.2,.2,.03,0xe8ecec,3,WHITE)
        plate(s*.95,1.41,1.55,.2,.2,.03,0xe8ecec,3,WHITE)
        lamp(s*.54,1.48,.05,true)
        wiper(on,s*.62,2.33,s*.3,2.95)
        if(high)line(s*.28,2.17,s*.36,2.17,.05,dark)
      }
      plate(0,3.6,3.82,.42,.3,.04,0x5d6366)
      lamp(0,3.71,.075)
      cheek(-.12,2.36,3.08,.46,.4,.07,dark)
      cheek(-.12,2.42,3.02,.35,.3,.05,glass,2,GLASS)
    }},
  Sr3:{profile:[[.75,.95],[1.02,1.14],[1.5,1.18],[2.08,1.06],[2.2,1],[2.8,.78],[3.4,.52],[3.62,.42],[3.9,.24],[4.1,.09],[4.2,0]],
    width:[[.7,.97],[2.1,.97],[3.5,.92],[4.2,.92]],bulge:.34,buffers:true,screen:[2.27,3.37],aside:.58,
    inks:[[1.02,skirt],[2.12,leaf],[9,grey]],cheeks:[[1.02,skirt],[1.55,leaf],[1.82,white],[3.05,leaf],[9,grey]],
    details(on){
      const {plate,lamp,cheek}=on
      plate(0,1.06,1.72,1.05,1.75,.04,white)
      screen(on,2.2,3.44,2.66,2.24,.16,2)
      for(const s of [-1,1]){
        // Black corners with one round lamp each.
        plate(s*1.13,1.12,2,.44,.5,.07,dark)
        plate(s*1.13,1.36,1.68,.32,.32,.16,0x4a5054,2)
        lamp(s*1.13,1.52,.125);lamp(s*1.13,1.83,.055,true)
        plate(s*.42,1.84,1.95,.62,.56,.03,dark)
        wiper(on,s*.34,2.26,s*.5,2.95)
      }
      plate(0,3.52,3.72,.3,.26,.05,dark)
      lamp(0,3.62,.075)
      cheek(-.38,2.3,2.98,1,.66,.09,dark,1,0,.2)
      cheek(-.38,2.36,2.92,.86,.56,.06,glass,2,GLASS,.19)
    }},
  Sm3:{profile:[[.6,2.55],[.85,3.15],[1.2,3.44],[1.5,3.5],[1.74,3.4],[1.86,3.2],[2.1,2.74],[2.2,2.55],[2.6,1.9],[3,1.29],[3.25,.93],[3.5,.6],[3.75,.28],[3.95,0]],
    width:[[.6,.8],[1.5,.78],[2.2,.85],[3.25,.86],[3.95,.9]],bulge:1.05,buffers:false,screen:[2.24,3.17],
    inks:[[.88,skirt],[1.12,white],[1.52,leaf],[3.28,white],[9,grey]],cheeks:[[.88,skirt],[1.12,white],[1.5,leaf],[3.02,white],[9,grey]],
    details:on=>{pendolino(on,0x44604a)}},
  Sm6:{profile:[[.6,2.45],[.85,3],[1.2,3.26],[1.5,3.32],[1.74,3.22],[1.86,3.04],[2.1,2.62],[2.2,2.44],[2.6,1.84],[3,1.27],[3.3,.88],[3.55,.6],[3.8,.3],[4.05,0]],
    width:[[.6,.84],[1.5,.83],[2.2,.88],[3.3,.88],[4.05,.9]],bulge:.9,buffers:false,screen:[2.24,3.17],
    inks:[[.92,skirt],[1.74,green],[9,0xb4b8b5]],cheeks:[[.92,skirt],[3.1,green],[9,grey]],
    details:on=>{pendolino(on,paint.deep)}},
}

/** The nose of a vehicle, ahead of z in the direction dir. half gives the width of the body at a height. */
export function front(b:Batch,face:Face,half:(y:number)=>number,z:number,dir:Side,high:boolean){
  const {profile,width,bulge,inks,cheeks=inks}=face,first=profile[0][0],last=profile[profile.length-1][0]
  const ahead=(y:number)=>curve(profile,y),edge=(y:number)=>half(y)*curve(width,y)
  const corner=(y:number)=>Math.min(bulge,ahead(y)*.62)
  /** u runs over the front from side to side, -1 to 1. */
  const at=(u:number,y:number):Vertex=>[u*edge(y),y,z+dir*(ahead(y)-corner(y)*Math.abs(u)**2.6)]
  /** t runs along the side of the nose, from the body to the corner. */
  const beside=(s:Side,t:number,y:number):Vertex=>[s*(half(y)+(edge(y)-half(y))*t*t),y,z+dir*(ahead(y)-corner(y))*t]
  const normalOf=(f:(a:number,y:number)=>Vertex,a:number,y:number,out:Vector3)=>{
    const h=.02,y0=Math.max(first,y-.05),y1=Math.min(last-.02,y+.05)
    const du=new Vector3(...f(a+h,Math.min(y,last-.02))).sub(new Vector3(...f(a-h,Math.min(y,last-.02)))),dy=new Vector3(...f(a,y1)).sub(new Vector3(...f(a,y0)))
    const n=du.cross(dy).normalize()
    return n.dot(out)<0?n.negate():n
  }
  const forward=new Vector3(0,.35,dir)
  const facing=(u:number,y:number)=>normalOf(at,u,y,forward)
  const outward=(s:Side,t:number,y:number)=>normalOf((a,h)=>beside(s,a,h),t,y,new Vector3(s,.2,0))

  const heights=[...new Set([...profile.map(([y])=>y),...inks.map(([y])=>y),...cheeks.map(([y])=>y)])].filter(y=>y<=last).sort((a,c)=>a-c)
  const columns=high?12:8,along=high?5:2
  for(let i=1;i<heights.length;i++){
    const y0=heights[i-1],y1=heights[i],mid=(y0+y1)/2
    for(let k=0;k<columns;k++){
      const u=-1+2*k/columns,v=u+2/columns
      b.quad(at(u,y0),at(v,y0),at(v,y1),at(u,y1),inkAt(inks,mid),0,undefined,[facing(u,y0),facing(v,y0),facing(v,y1),facing(u,y1)])
    }
    for(const s of [-1,1] as const)for(let k=0;k<along;k++){
      const t=k/along,w=(k+1)/along
      b.quad(beside(s,t,y0),beside(s,w,y0),beside(s,w,y1),beside(s,t,y1),inkAt(cheeks,mid),0,undefined,
        [outward(s,t,y0),outward(s,w,y0),outward(s,w,y1),outward(s,t,y1)])
    }
  }
  const step=high?.012:.03
  const lifted=(x:number,y:number,layer:number):Vertex=>{
    const u=Math.max(-1,Math.min(1,x/edge(y))),p=at(u,y),n=facing(u,y),d=.008+layer*step
    return [p[0]+n.x*d,p[1]+n.y*d,p[2]+n.z*d]
  }
  const aside=(s:Side,a:number,y:number,layer:number):Vertex=>{
    const reach=ahead(y)-corner(y),d=.008+layer*step
    if(a<=0||reach<.05)return [s*(half(y)+d),y,z+dir*a]
    const t=Math.min(1,a/reach),p=beside(s,t,y),n=outward(s,t,y)
    return [p[0]+n.x*d,p[1]+n.y*d,p[2]+n.z*d]
  }
  /** Rows of a rounded shape: the height and half the width there. */
  function rows(y0:number,y1:number,low:number,top:number,r:number){
    const h=y1-y0,out:[y:number,half:number][]=[],wide=(y:number)=>(low+(top-low)*(y-y0)/h)/2
    const cut=Math.min(r,h/2)
    for(const [f,g] of [[0,1],[.12,.52],[.3,.29],[.62,.08],[1,0]] as const)out.push([y0+cut*f,wide(y0+cut*f)-r*g])
    const n=Math.ceil((h-2*cut)/.16)
    for(let i=1;i<n;i++)out.push([y0+cut+(h-2*cut)*i/n,wide(y0+cut+(h-2*cut)*i/n)])
    for(const [f,g] of [[1,0],[.62,.08],[.3,.29],[.12,.52],[0,1]] as const)out.push([y1-cut*f,wide(y1-cut*f)-r*g])
    return out.filter(([y],i)=>!i||y>out[i-1][0]+1e-6)
  }
  function shape(place:(a:number,y:number)=>Vertex,[x,y0,y1,low,top,r]:readonly [number,number,number,number,number,number],ink:number,kind:number,map?:Rect,lean=0){
    const list=rows(y0,y1,low,top,r),n=Math.max(1,Math.ceil(Math.max(low,top)/.24)),h=y1-y0
    // Neighbours share their corners, which are slow to find on a curved front.
    const corners=list.map(([y,half])=>{
      const c=x-lean*(y-y0)/h
      let last=NaN,right:Vertex=[0,0,0]
      return Array.from({length:n},(_,k):[left:Vertex,right:Vertex]=>{
        const p=-1+2*k/n,q=p+2/n,left=c+p*half===last?right:place(c+p*half,y)
        last=c+q*half;right=place(last,y)
        return [left,right]
      })
    })
    for(let i=1;i<list.length;i++){
      const [ya]=list[i-1],[yb]=list[i]
      for(let k=0;k<n;k++){
        const part:Rect|undefined=map&&[map[0]+map[2]*k/n,map[1]+map[3]*(y1-yb)/h,map[2]/n,map[3]*(yb-ya)/h]
        b.quad(corners[i-1][k][0],corners[i-1][k][1],corners[i][k][1],corners[i][k][0],ink,kind,part)
      }
    }
  }
  const surface:Surface={high,
    plate:(x,y0,y1,low,top,r,ink,layer=1,kind=0,map)=>{
      shape((a,y)=>lifted(a,y,layer),[x,y0,y1,low,top,r],ink,kind===WHITE||kind===RED?-dir*kind:kind,map)
    },
    lamp(x,y,r,red=false){
      surface.plate(x,y-r,y+r,2*r,2*r,r,red?0x7c1414:0xe8ecec,3,red?RED:WHITE)
    },
    line(x0,y0,x1,y1,w,ink,layer=2){
      const d=Math.hypot(x1-x0,y1-y0),a=-(y1-y0)/d*w/2,c=(x1-x0)/d*w/2,n=Math.ceil(d/.2)
      for(let i=0;i<n;i++){
        const p=(t:number,s:number)=>lifted(x0+(x1-x0)*t+a*s,y0+(y1-y0)*t+c*s,layer)
        b.quad(p(i/n,-1),p((i+1)/n,-1),p((i+1)/n,1),p(i/n,1),ink)
      }
    },
    cheek(a,y0,y1,low,top,r,ink,layer=1,kind=0,lean=0){
      for(const s of [-1,1] as const)shape((c,y)=>aside(s,c,y,layer),[a,y0,y1,low,top,r],ink,kind,undefined,lean)
    }}
  face.details(surface)
  // The floor under the nose, and what hangs in front.
  for(let k=0;k<columns;k++){
    const u=-1+2*k/columns,v=u+2/columns
    b.quad(at(u,first),at(v,first),[v*edge(first),first,z],[u*edge(first),first,z],0x24272a)
  }
  const tip=z+dir*ahead(1.05),d=dir
  if(face.buffers){
    for(const s of [-1,1]){
      b.rod([s*.87,1.05,tip-d*.5],[s*.87,1.05,tip+d*.2],.1,0x33373b,high?10:6)
      b.box(s*.87,1.05,tip+d*.22,.56,.36,.05,0x3b4044)
      if(high)b.rod([s*.42,.95,tip-d*.15],[s*.4,.5,tip+d*.04],.022,rubber,5)
    }
    b.box(0,1.02,tip+d*.02,.34,.3,.3,0x2a2d30)
    if(high){
      b.rod([0,1.02,tip+d*.1],[0,.98,tip+d*.38],.05,steel,6)
      b.box(0,.86,tip+d*.36,.1,.34,.06,0x2f3336)
    }
  }
  // The plough that keeps stones and snow away from the wheels.
  const w=edge(first)*.93,foot=z+d*(ahead(first)-.04),back=corner(first)*.75,n=high?6:2
  for(let k=0;k<n;k++){
    const u=-1+2*k/n,v=u+2/n,p=(q:number,y:number,out:number):Vertex=>[q*w,y,foot+d*(out-back*Math.abs(q)**2)]
    b.quad(p(u,.28,.05),p(v,.28,.05),p(v,first+.02,-.02),p(u,first+.02,-.02),0x3a3e42)
  }
}
