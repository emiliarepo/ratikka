import {blend,bones,bump,ease,ink,inShoe,lerp,limb,shade,type Clay,type Ink,type Skin,type XYZ} from './clay.js'
import {headPivot} from './head.js'
import {dice,draw,pick} from './dice.js'

/** Animal suits: a large soft head, paws, feet and a tail over a body of fur or over clothes. */
type Ear='tall'|'long'|'round'|'leaf'|'small'|'none'
type Tail='plume'|'thin'|'puff'|'bob'|'thick'|'flipper'
interface Kind {
  /** How far the muzzle reaches from the middle of the head, its half width and half height. */
  muzzle:readonly [number,number,number]
  ear:Ear;tail:Tail
  /** How far the fur stands out at the cheeks. */
  ruff:number
  /** Half width of the head. */
  wide:number
  marks:'socks'|'stripes'|'spots'|'rings'|'plain'
  /** Fur, belly and dark parts. */
  furs:readonly (readonly [number,number,number])[]
}
const kinds={
  fox:{muzzle:[.222,.04,.034],ear:'tall',tail:'plume',ruff:.075,wide:.132,marks:'socks',furs:[[0xc2622f,0xded4c4,0x3a2826],[0x8f9aa6,0xd9dcde,0x3b4450],[0xdedad3,0xdedede,0xb9b2a8],[0x3a3638,0xb8b2ac,0x1f1d20]]},
  wolf:{muzzle:[.226,.052,.043],ear:'tall',tail:'plume',ruff:.075,wide:.14,marks:'socks',furs:[[0x787d84,0xdeddd8,0x3f434a],[0x4a4c52,0xb9bbbd,0x26272b],[0xded9ce,0xdedede,0xa39b8f],[0x7d6652,0xdecfb9,0x42352c]]},
  cat:{muzzle:[.163,.053,.036],ear:'tall',tail:'thin',ruff:.045,wide:.138,marks:'stripes',furs:[[0xd08b4b,0xded0b9,0x9a5a2a],[0x8d8a88,0xdedbd6,0x4f4d4e],[0x2c2b2f,0xdedcd9,0x1a191c],[0xded2bd,0xdedad1,0x6b5140]]},
  lynx:{muzzle:[.168,.056,.039],ear:'tall',tail:'bob',ruff:.095,wide:.142,marks:'spots',furs:[[0xbf9668,0xded3c1,0x4b382c],[0xa39d95,0xdedbd6,0x3e3a38]]},
  rabbit:{muzzle:[.166,.05,.038],ear:'long',tail:'puff',ruff:.035,wide:.132,marks:'plain',furs:[[0xa08d7a,0xded5c9,0x6b5a4c],[0xdedbd6,0xdedede,0xd8b9b4],[0x8b9096,0xdadcde,0x575c63],[0x5b4538,0xded0bd,0x3a2c25]]},
  bear:{muzzle:[.19,.058,.046],ear:'round',tail:'puff',ruff:.03,wide:.15,marks:'plain',furs:[[0x6b4730,0xc49a6c,0x3f2a1f],[0x2d2a2b,0xb08a5e,0x1b191b],[0xdedad0,0xdedcd7,0x9d978b]]},
  deer:{muzzle:[.214,.048,.042],ear:'leaf',tail:'bob',ruff:.025,wide:.122,marks:'spots',furs:[[0xa9703f,0xded0ba,0x5b3c27],[0x8b7a69,0xded4c6,0x4a3d34]]},
  otter:{muzzle:[.166,.066,.042],ear:'small',tail:'thick',ruff:.035,wide:.142,marks:'plain',furs:[[0x6e4f38,0xdecaa9,0x442f22],[0x8f7a68,0xded3c0,0x574638]]},
  seal:{muzzle:[.166,.062,.042],ear:'none',tail:'flipper',ruff:0,wide:.148,marks:'rings',furs:[[0x4d5259,0xb9bcb9,0xc4c6c0],[0x6a6258,0xcfc8b8,0xd6cfbd]]},
} as const satisfies Record<string,Kind>
type Name=keyof typeof kinds
export const suitNames=Object.keys(kinds) as Name[]
const playful=[[0x3f8f96,0xd4ded9,0x245a66],[0x8a6fb0,0xd9d0de,0x4d3d73],[0xd98aa0,0xded3d4,0x9a4d66],[0x4f6fae,0xd1d5de,0x2c3f70],[0x7fa56b,0xdddecc,0x476b42],[0xdeae4b,0xded7c3,0x8a5a2e]] as const
const irises=[0x57a077,0x5a8fc0,0xc48a35,0x8a5fa8,0x7a4a2c,0x3f9aa0]

export interface Suit {
  name:Name
  fur:number;belly:number;dark:number;iris:number
  /** The whole body in fur, or clothes with a head, paws and a tail. */
  full:boolean
  face:'plain'|'blaze'|'patch'|'mask'
  /** From 0 to 1, for the shape of ears, brows and a bent ear. */
  mood:number;bent:number
  antlers:boolean
}
/** The same id always wears the same animal. */
export function suitOf(id:number):Suit{
  const d=dice(id,3),name=pick(d,suitNames),{furs}=kinds[name]
  const [fur,belly,dark]=d()<.24&&name!=='seal'?pick(d,playful):pick<readonly [number,number,number]>(d,furs)
  return {name,fur,belly,dark,iris:pick(d,irises),full:d()<.62,face:draw(d,[[5,'plain'],[3,'blaze'],[2,'patch'],[2,'mask']] as const),
    mood:d(),bent:d()<.22?d()<.5?-1:1:0,antlers:name==='deer'&&d()<.6}
}

const add=(a:XYZ,b:XYZ,k=1):XYZ=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const cross=(a:XYZ,b:XYZ):XYZ=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=(a:XYZ):XYZ=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]}

type Paint=Ink|((p:XYZ)=>Ink)
type Move=(p:XYZ)=>XYZ
/** An egg shape from `n` columns and `m` rows. */
function ball(clay:Clay,[x,y,z]:XYZ,[w,h,d]:XYZ,paint:Paint,n:number,m:number,skin:Skin,move:Move=p=>p){
  const tone=(p:XYZ)=>typeof paint==='function'?paint(p):paint
  const rows=Array.from({length:m},(_,j)=>{
    const t=Math.PI*(j+1)/(m+1),r=Math.sin(t)
    return Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n,p=move([x+w*r*Math.sin(a),y+h*Math.cos(t),z-d*r*Math.cos(a)])
      return clay.vertex(p,tone(p),skin)
    })
  })
  const top=move([x,y+h,z]),end=move([x,y-h,z])
  clay.lid(rows[0],top,tone(top),skin,true)
  clay.sheet(rows,true)
  clay.lid(rows[m-1],end,tone(end),skin)
}
/** Something that grows from `from` along `way`. Rows are the way along, half width and half depth. */
function grow(clay:Clay,from:XYZ,way:XYZ,front:XYZ,rows:readonly (readonly [number,number,number])[],paint:(t:number,facing:number)=>Ink,n:number,skin:Skin){
  const d=unit(way),v=unit(cross(d,front)),u=cross(v,d)
  const rings=rows.map(([t,w,k])=>Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n,c=Math.cos(a)
    return clay.vertex(add(add(add(from,d,t),u,k*c),v,w*Math.sin(a)),paint(t,c),skin)
  }))
  clay.sheet(rings,true)
  const [t,,k]=rows[rows.length-1]
  clay.lid(rings[rings.length-1],add(from,d,t+k*.6),paint(t,0),skin)
}

/** The same number for the same lock at every level of detail, from -1 to 1. */
const chance=(i:number,j=0)=>{const x=Math.sin(i*127.1+j*311.7+4.7)*43758.5;return 2*(x-Math.floor(x))-1}
const dot=(a:XYZ,b:XYZ)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
/** The part of a direction that lies along a surface. */
const flat=(a:XYZ,n:XYZ):XYZ=>unit(add(a,n,-dot(a,n)))

/** A soft shape: egg shapes that melt into each other. */
type Egg=readonly [x:number,y:number,z:number,w:number,h:number,d:number]
const MELT=.034
function shapeOf(list:readonly Egg[]){
  const n=list.length,e=new Float64Array(n*6)
  list.forEach(([x,y,z,w,h,d],i)=>e.set([x,y,z,1/w,1/h,1/d],i*6))
  /** Metres to the surface, less than nothing inside. */
  return (x:number,y:number,z:number)=>{
    let all=1
    const side=Math.abs(x)
    for(let i=0;i<n*6;i+=6){
      // Every egg stands on both sides.
      const w=e[i+3],h=e[i+4],d=e[i+5],px=(side-e[i])*w,py=(y-e[i+1])*h,pz=(z-e[i+2])*d
      const k=Math.sqrt(px*px+py*py+pz*pz),qx=px*w,qy=py*h,qz=pz*d,near=k*(k-1)/(Math.sqrt(qx*qx+qy*qy+qz*qz)||1)
      const apart=Math.abs(all-near),m=apart<MELT?1-apart/MELT:0
      all=(near<all?near:all)-m*m*MELT*.25
    }
    return all
  }
}

/** The head around the pivot of the head of a person. */
export function buildSuitHead(clay:Clay,suit:Suit,size:number,detail:number){
  const kind:Kind=kinds[suit.name],near=detail===2,on:Skin=[bones.head,bones.torso,0]
  const fur=ink(suit.fur),belly=ink(suit.belly),dark=ink(suit.dark),[reach,mw,mh]=kind.muzzle,{wide}=kind
  const seal=suit.name==='seal',my=-.036,tip=-reach
  const put=([x,y,z]:XYZ):XYZ=>[x*size,headPivot[1]+(y+.112)*size,headPivot[2]+.012+z*size]
  const distance=shapeOf([[0,.02,.012,wide,.128,.128],[wide*.42,-.05,-.028,wide*.56,.066,.076],[wide*.3,.062,-.07,.046,.032,.046],
    [0,my+.008,-.108,mw*1.3,mh*1.35,.06],[0,my,tip+.044,mw*.92,mh*.95,.044],[mw*.46,my-mh*.24,tip+.038,mw*.52,mh*.62,.036]])
  /** From outside towards a point, until the surface. */
  const hit=(to:XYZ,way:XYZ,far=.32):XYZ=>{
    let t=far
    for(let i=0;i<26;i++){
      const d=distance(to[0]+way[0]*t,to[1]+way[1]*t,to[2]+way[2]*t)
      if(d<.0006)break
      t-=d*.85
      if(t<0){t=0;break}
    }
    return add(to,way,t)
  }
  const slope=([x,y,z]:XYZ):XYZ=>{
    const e=.003,o=distance(x,y,z)
    return unit([distance(x+e,y,z)-o,distance(x,y+e,z)-o,distance(x,y,z+e)-o])
  }
  const heart:XYZ=[0,-.022,0]
  const front=(x:number,y:number,lift=0):XYZ=>{const p=hit([x,y,0],[0,0,-1]);return lift?add(p,slope(p),lift):p}

  // Colours. Every lock takes one of them, so that the edges look like brushed fur.
  const tone=([x,y,z]:XYZ):Ink=>{
    const side=Math.abs(x),before=ease((.02-z)/.03)
    let k=Math.max(ease((-.018-y+.22*(side-.05))/.014)*before,ease((-.118-z)/.014)*ease((my+mh*.45-y)/.012))
    if(suit.name==='bear'||suit.name==='rabbit'||suit.name==='deer'||seal)k=ease((-.112-z)/.014)*ease((my+mh*.9-y)/.014)
    let c=blend(fur,belly,k)
    if(suit.face==='blaze'&&z<.06)c=blend(c,belly,ease((.021+.1*Math.max(0,y-.06)-side)/.008)*ease((y+.03)/.02))
    if(suit.face==='mask'&&z<-.02)c=blend(c,dark,.85*bump(side,.07,.038)*bump(y,.032,.036))
    if(suit.face==='patch'&&z<0)c=blend(c,dark,.85*ease((x*(suit.mood<.5?-1:1)-.014)/.012)*bump(y,.05,.05))
    if(kind.marks==='stripes'&&y>.062)c=blend(c,dark,.75*ease((Math.sin(side*118+1.2)-.2)/.2))
    if(suit.name==='lynx'&&y>-.02&&z>-.07)c=blend(c,dark,.5*ease((Math.sin(x*61+2)*Math.sin(z*57+y*40)-.3)/.2))
    return shade(c,.93+.07*ease((y+.09)/.16))
  }

  // The nose is the first pole, so that the muzzle has many points.
  const turns=near?26:detail?14:10,rows=(near?[6,11,16,21,26,32,39,47,56,66,77,90,105,122,141,162]:detail?[9,18,28,40,54,72,94,120,150]:[14,34,62,96,138]).map(v=>v*Math.PI/180)
  const rings=rows.map(v=>Array.from({length:turns},(_,i)=>{
    // Seen from the front, up and over the left side.
    const a=-i*2*Math.PI/turns,p=hit(heart,[Math.sin(v)*Math.sin(a),Math.sin(v)*Math.cos(a),-Math.cos(v)])
    return clay.vertex(put(p),tone(p),on)
  }))
  const nib=hit(heart,[0,0,-1]),nape=hit(heart,[0,0,1])
  clay.lid(rings[0],put(nib),tone(nib),on,true)
  clay.sheet(rings,true)
  clay.lid(rings[rings.length-1],put(nape),tone(nape),on)

  // A flat shape on the face from an outline, seen from the front and against the clock.
  const layer=(outline:readonly (readonly [number,number])[],mid:readonly [number,number],lift:number,colour:Ink,edge=colour,dome=0)=>
    clay.lid(outline.map(([x,y])=>clay.vertex(put(front(x,y,lift)),edge,on)),put(front(mid[0],mid[1],lift+dome)),colour,on,true)

  // Eyes. The upper lid cuts them and gives the mood. It never frowns.
  const ew=seal?.034:.0335,eh=seal?.036:.041,ex=Math.max(.05,mw*.55+.026),ey=.036,m=near?18:detail?10:6
  const open=seal?.92:lerp(.56,.88,suit.mood),tilt=.02+.15*(suit.mood*7%1)
  for(const side of [-1,1]){
    const lidAt=(u:number)=>eh*open-tilt*u
    /** An outline around the eye, `k` wider. `u` counts away from the nose. */
    const almond=(wider:number,above:number)=>Array.from({length:m},(_,i)=>{
      const a=i*2*Math.PI/m,s=Math.sin(a),c=Math.cos(a),u=Math.sign(s)*Math.abs(s)**.9*(ew+wider),v=Math.min(c*(eh+wider),lidAt(u)-.1*u*u/ew+above)
      return [u,v] as const
    })
    // The eye is flat, close to the fur, and faces a little more forward than the head there.
    const deep=(u:number,v:number)=>front(side*(ex+u),ey+v)[2],gu=(deep(ew,0)-deep(-ew,0))/(2*ew)*.8,gv=(deep(0,eh*.7)-deep(0,-eh))/(1.7*eh)*.85
    let ground=1
    for(const [u,v] of [[0,0],[-ew,0],[-ew*.7,-eh*.7],[0,-eh],[ew*.7,-eh*.7],[ew,0],[0,eh*.7],[-ew*.6,eh*.6]])ground=Math.min(ground,deep(u,v)-gu*u-gv*v)
    const glass=(x:number,y:number,lift:number):XYZ=>{const u=side*x-ex,v=y-ey;return [x,y,ground+gu*u+gv*v-lift]}
    const layer=(outline:readonly (readonly [number,number])[],mid:readonly [number,number],lift:number,colour:Ink,edge=colour)=>
      clay.lid(outline.map(([x,y])=>clay.vertex(put(glass(x,y,lift)),edge,on)),put(glass(mid[0],mid[1],lift)),colour,on,true)
    const place=(list:readonly (readonly [number,number])[])=>(side>0?list.map(([u,v])=>[ex+u,ey+v] as const).reverse():list.map(([u,v])=>[-ex-u,ey+v] as const))
    const mid=(u:number,v:number)=>[side*(ex+u),ey+v] as const
    const lash=ink(0x17131a)
    const rim=place(almond(.0032,near?.0085:.006))
    layer(rim,mid(0,-.004),.001,lash)
    // Its edge goes back into the fur.
    if(detail)clay.sheet([rim.map(([x,y])=>clay.vertex(put(glass(x,y,-.018)),lash,on)),rim.map(([x,y])=>clay.vertex(put(glass(x,y,.001)),lash,on))],true)
    if(!detail)continue
    if(!seal)layer(place(almond(0,0)),mid(0,-.004),.0022,ink(0xfbf8f2),ink(0xd9d6d2))
    // Iris and pupil stay inside the outline.
    const inside=(cu:number,cv:number,w:number,h:number,n=m)=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n,u=cu+w*Math.sin(a),k=Math.sqrt(Math.max(0,1-(u/ew)**2))*eh
      return [u,Math.max(-k,Math.min(cv+h*Math.cos(a),k,lidAt(u)-.1*u*u/ew))] as const
    })
    const iu=-.003,iv=-.0025,iris=ink(suit.iris)
    if(seal)layer(place(inside(iu,iv,ew*.94,eh*.95)),mid(iu,iv-.01),.0034,ink(0x4a3428),ink(0x120c0b))
    else{
      layer(place(inside(iu,iv,ew*.83,eh*.82)),mid(iu,iv-.012),.0034,shade(iris,1.5),shade(iris,.42))
      layer(place(inside(iu,iv,ew*.47,eh*.52,near?14:8)),mid(iu,iv),.0046,ink(0x0a090b))
    }
    const shine=(u:number,v:number,r:number,n:number)=>layer(place(Array.from({length:n},(_,i)=>[u+r*Math.sin(i*2*Math.PI/n),v+r*1.15*Math.cos(i*2*Math.PI/n)] as const)),mid(u,v),.0058,ink(0xffffff))
    shine(iu-side*.0075,Math.min(.01,eh*open-.014),near?.0062:.007,near?9:5)
    if(near)shine(iu+side*.0085,-.018,.0031,6)
    // A soft lid of fur over the eye.
    const k=near?9:5,arc=(rise:number,lift:number,c:Ink)=>{
      const list=Array.from({length:k},(_,i)=>{
        const u=(2*i/(k-1)-1)*(ew+.007),e=Math.sqrt(Math.max(0,1-(u/(ew+.0075))**2))
        return [u,Math.min(e*(eh+.006),lidAt(u)-.1*u*u/ew+.005)+rise*(.35+.65*e),e**.7] as const
      })
      return (side>0?list:[...list].reverse()).map(([u,v,e])=>{
        // Over the eye in the middle, and down into the fur at the corners.
        const p=front(side*(ex+u),ey+v,lift*e-.001*(1-e))
        return clay.vertex(put(lift>.002?[p[0],p[1],lerp(p[2],Math.min(p[2],glass(p[0],p[1],.0075)[2]),e)]:p),c,on)
      })
    }
    const lid=shade(tone(front(side*ex,ey+eh+.012)),.9)
    clay.sheet([arc(.017,.0005,shade(lid,1.1)),arc(.008,.0115,shade(lid,1.08)),arc(.0005,.0105,lid)],false)
    // A light spot for a brow.
    if(near&&!seal){
      const light=suit.name==='fox'||suit.name==='wolf'||suit.name==='lynx'||suit.name==='cat',c=light?belly:shade(blend(fur,dark,.7),.9)
      for(let i=0;i<3;i++){
        const q=front(side*(ex-.014+i*.013),ey+eh+.022+.004*Math.sin(i*1.6)),nq=slope(q)
        clay.lock(put(q),nq,flat([side*.9,.42-.35*i,0],nq),.022*size,.0062*size,.009*size,c,c,on)
      }
    }
  }

  // Nose: wide above and narrow below.
  const pink=suit.name==='cat'||suit.name==='rabbit'||suit.name==='lynx',nose=pink?ink(0xc27a78):ink(0x1d1a1c)
  const np=front(0,my+mh*.42),nw=mw*(pink?.36:.5),nh=mh*(pink?.36:.46)
  ball(clay,put(add(np,[0,0,.004])),[nw*size,nh*size,.0165*size],p=>shade(nose,p[1]>put(np)[1]+nh*size*.35?1.5:1),near?12:6,near?6:3,on,
    ([x,y,z])=>{const v=(y-put(np)[1])/(nh*size);return [x*(v<0?1+.62*v:1),y,z]})
  if(near)layer(Array.from({length:7},(_,i)=>[-nw*.3-nw*.2*Math.sin(i*.9),np[1]+nh*.45+nh*.14*Math.cos(i*.9)] as const),[-nw*.3,np[1]+nh*.45],.0135,ink(0xe9e6ea))

  // The mouth runs from under the nose along both sides of the muzzle and ends in a smile.
  if(detail){
    const lip=ink(0x2a1a1d),half=near?9:5,base=-.112
    /** `t` from the middle to the corner. `down` opens the mouth. */
    const mouth=(t:number,down:number,lift:number,side:number):XYZ=>{
      const e=lerp(1.02-.74*down*(1-t*t),0,ease(t*1.15)),a=Math.PI-lerp(0,1.32+.2*t,t**.8),z=lerp(tip+.04,base+.006,t)
      const way:XYZ=[side*Math.sin(a)*Math.cos(e),Math.cos(a)*Math.cos(e),-Math.sin(e)],p=hit([0,my,z],way,.16)
      return add(p,slope(p),lift)
    }
    const across=Array.from({length:2*half+1},(_,i)=>(i-half)/half)
    const line=(down:number,lift:number,c:Ink,to=1)=>across.map(u=>clay.vertex(put(mouth(Math.abs(u)*to,down,lift,Math.sign(u)||1)),c,on))
    const happy=suit.mood>.42
    if(happy){
      const deep=ink(0x43171c),red=ink(0xd9737c)
      clay.sheet([line(-.05,.003,lip),line(0,.0032,deep),line(.5,.0034,deep),line(1,.0032,deep),line(1.07,.0028,lip)],false)
      clay.sheet([line(.42,.0052,shade(red,.75),.62),line(.7,.007,red,.62),line(.97,.0052,shade(red,.9),.6)],false)
    }else clay.sheet([line(-.05,.0032,lip),line(.07,.0032,lip)],false)
    // The line between the nose and the mouth.
    const from=np[1]-nh*.7,to=mouth(0,0,0,1)[1],ways=near?4:2
    clay.sheet(Array.from({length:ways},(_,j)=>[-.0016,.0016].map(x=>clay.vertex(put(front(x,lerp(from,to,j/(ways-1)),.0032)),lip,on))),false)
    if(near)for(const side of [-1,1])for(let i=0;i<3;i++){
      const x=side*mw*(.52+.17*i),y=my+mh*(.02-.24*(i%2))
      if(Math.abs(x)<mw*.95)layer(Array.from({length:5},(_,j)=>[x-.0021*Math.sin(j*1.256),y+.0021*Math.cos(j*1.256)] as const),[x,y],.0028,shade(dark,.8))
    }
  }

  if(seal&&detail)for(let i=0;i<34;i++){
    const v=1-2*(i+.5)/40,r=Math.sqrt(1-v*v),a=i*2.39996,p=hit(heart,[r*Math.cos(a),v,r*Math.sin(a)])
    if(p[2]<-.05||p[1]<-.03)continue
    const n=slope(p),u=flat([1,.2,.1],n),w=cross(n,u),big=.0105+.0055*chance(i),k=near?8:5
    clay.lid(Array.from({length:k},(_,j)=>{const b=-j*2*Math.PI/k;return clay.vertex(put(add(hit(heart,unit(add(add(add(p,u,big*Math.cos(b)),w,big*.75*Math.sin(b)),heart,-1))),n,.0015)),dark,on)}),put(add(p,n,.0022)),dark,on,true)
  }
  // Locks all over the head, combed away from the nose. The muzzle is shaved short.
  if(detail&&!seal){
    const many=near?190:56,long=near?.042:.066,from:XYZ=[0,.0,-.2]
    for(let i=0;i<many;i++){
      const v=1-2*(i+.5)/many,r=Math.sqrt(1-v*v),a=i*2.39996
      const p=hit(heart,[r*Math.cos(a),v,r*Math.sin(a)]),[x,y,z]=p,side=Math.abs(x)
      if(z<-.1||z<-.03&&Math.hypot(side,y-my)<mw*1.75||z<-.02&&Math.abs(side-ex)<ew+.017&&y>ey-eh-.02&&y<ey+eh+.03||y<-.1)continue
      const n=slope(p),way=flat(add(add(p,from,-1),[.05*chance(i),-.13+(y>.09?.09:0),.05*chance(i,1)]),n),c=shade(tone(p),.95+.09*chance(i,2))
      const l=long*(1+.25*chance(i,3))*(z<-.05?.62:1)
      clay.lock(put(p),n,way,l*size,l*.4*size,(z<-.05?.006:.0105)*size,c,shade(c,1.12),on)
    }
  }
  // Longer fur at the cheeks, in layers.
  if(kind.ruff&&detail)for(const side of [-1,1])for(let j=0;j<(near?3:1);j++)for(let i=0;i<(near?8:4);i++){
    const t=i/(near?7:3),y=lerp(.018,-.092,t),z=-.045+.028*j+.012*t
    const p=hit([0,y,z],[side,0,0],.24),n=slope(p),l=(kind.ruff*(1-.12*j)*(1-.35*Math.abs(t-.45))+.022)*(1+.12*chance(i,j))
    const c=blend(tone(p),j===0?tone(front(side*.07,-.06)):fur,.5)
    clay.lock(put(p),n,unit([side*(.62-.38*t),-.55-.55*t,.34]),l*size,l*(near?.25:.42)*size,.012*size,shade(c,.96+.06*chance(i,j+5)),shade(c,1.1),on,true)
  }
  // Fur on top of the head falls forward.
  if(near&&!seal&&kind.ear!=='small')for(let i=0;i<7;i++){
    const x=(i-3)*.011,p=hit([x,0,-.025+.007*Math.abs(i-3)],[0,1,0]),n=slope(p),c=shade(fur,1+.09*chance(i,8))
    clay.lock(put(add(p,n,-.003)),n,unit([x*9+.16*(suit.mood-.5),.42,-.8]),(.056-.006*Math.abs(i-3))*size,.0135*size,.008*size,c,shade(c,1.12),on)
  }

  if(kind.ear!=='none')for(const side of [-1,1])ear(side)
  /** An ear like a shell, hollow in front, with fur at its foot. */
  function ear(side:number){
    const bent=suit.bent===side,k=suit.mood*3%1
    const [x,y,long,half,lean,turn]:readonly number[]=kind.ear==='tall'?[wide*.6,.092,lerp(.115,.145,k),.056,.3,.25]:kind.ear==='long'?[wide*.38,.108,lerp(.22,.26,k),.041,.14,.1]:
      kind.ear==='leaf'?[wide*.82,.075,.135,.043,1.5,.1]:kind.ear==='small'?[wide*.78,.062,.045,.034,.75,.2]:[wide*.68,.085,.078,.056,.6,.2]
    const width=(t:number)=>kind.ear==='tall'?(1-t**1.7)**.85*(1-.12*t):kind.ear==='long'?(.72+.5*Math.sin(Math.PI*Math.min(1,t*.95)))*(1-t**5)**.5:
      kind.ear==='leaf'?(.5+.62*Math.sin(Math.PI*t**.9))*(1-t**4)**.6:Math.sqrt(Math.max(0,1-t**2.4))
    const up=unit([side*lean,1,-.05]),face=unit(add([side*turn,0,-1],up,-dot([side*turn,0,-1],up))),out=cross(face,up)
    const cols=near?7:detail?5:3,lines=near?8:detail?5:3,foot:XYZ=[side*x,y-.012,.012],inner=blend(belly,ink(0xd99a94),.5)
    const spot=(u:number,t:number,back:boolean):XYZ=>{
      const w=half*width(t)
      let p=add(add(foot,up,long*t),out,u*w)
      // The rim comes forward and the back is round.
      p=add(p,face,half*(back?-.42*(1-u*u)*(1-.6*t):.0)+.3*w*u*u-.12*w)
      if(bent&&t>.45){const d=(t-.45)*long;p=add(add(p,up,-d*.95),face,Math.sin(Math.min(1.5,d*22))*.036)}
      return p
    }
    const grid=(back:boolean,colour:(u:number,t:number)=>Ink)=>Array.from({length:lines},(_,j)=>{
      const t=1-j/(lines-1)*.999
      return Array.from({length:cols},(_,i)=>{const u=2*i/(cols-1)-1;return clay.vertex(put(spot(u,Math.min(t,.985),back)),colour(u,t),on)})
    })
    const tipped=(t:number)=>kind.ear==='tall'&&suit.name!=='cat'||suit.name==='rabbit'?ease((t-.66)/.14):0
    const outer=(u:number,t:number)=>shade(blend(fur,dark,tipped(t)),.92-.04*Math.abs(u))
    // `out` points towards +x for both ears.
    clay.sheet(grid(false,(u,t)=>Math.abs(u)>.72?outer(u,t):shade(blend(inner,outer(u,t),ease((t-.72)/.15)),.72+.28*Math.abs(u))),false)
    clay.sheet(grid(true,outer).map(r=>r.reverse()),false)
    if(near)for(let i=0;i<5;i++){
      const u=(i-2)*.34,p=spot(u,.05,false)
      clay.lock(put(add(p,face,.004)),face,unit(add(up,out,-u*.35)),long*(kind.ear==='long'?.3:.5)*(1+.2*chance(i,9))*size,half*.24*size,.012*size,shade(belly,.94),belly,on,true)
    }
    if(suit.name==='lynx'&&detail)for(let i=-1;i<2;i++)clay.lock(put(spot(0,.94,false)),face,unit(add(up,out,i*.16)),.05*size,.0065*size,.002,dark,dark,on,true)
  }
  if(suit.antlers)for(const side of [-1,1]){
    const bone=ink(0x9c8462),m=near?7:4,rod=(from:XYZ,way:XYZ,len:number,r:number)=>grow(clay,put(from),way,[0,0,-1],[[0,r*size,r*size],[len*size,r*.6*size,r*.6*size]],()=>bone,m,on)
    rod([side*.045,.12,.02],[side*.35,1,.12],.115,.013)
    if(detail){rod([side*.066,.178,.027],[side*1,.75,-.2],.055,.0095);rod([side*.082,.224,.034],[side*-.15,1,-.1],.045,.0085)}
  }
}

/** Fur around the neck. `place` gives a point and its direction outwards on the chest. */
export function buildRuff(clay:Clay,suit:Suit,detail:number,place:(a:number,y:number,lift:number)=>XYZ,ground:number,clothed:boolean){
  const fur=ink(suit.fur),belly=ink(suit.belly),near=detail===2
  if(suit.name==='seal')detail=Math.min(detail,0)
  const rows:readonly (readonly [y:number,out:number,long:number])[]=clothed?[[.545,.066,.06],[.52,.082,.055]]:[[.55,.078,.09],[.51,.112,.1],[.462,0,.1],[.415,0,.09]]
  // The neck itself.
  const m=near?14:detail?9:6
  clay.sheet((suit.name==='seal'?[[.6,.09],[.56,.098],[.52,.112],[.485,clothed?.11:.135],[.44,clothed?.1:.15]]:[[.6,.075],[.55,.076],[.51,.09],[.455,.1]]).map(([y,r])=>Array.from({length:m},(_,i)=>{
    const a=i*2*Math.PI/m,c=blend(fur,belly,ease((Math.cos(a)-.35)/.2))
    return clay.vertex([r*Math.sin(a),ground+y,-r*Math.cos(a)-.004],shade(c,.8),[bones.torso,bones.neck,.5])
  })),true)
  if(!detail)return
  rows.forEach(([y,r,long],j)=>{
    const n=near?16:8
    for(let i=0;i<n;i++){
      const a=(i+.5*(j%2))*2*Math.PI/n,s=Math.sin(a),c=Math.cos(a),white=c>(j>2?.62:.45)
      if(j>2&&c<.55)continue
      const p:XYZ=r?[r*s,ground+y,-r*c-.004]:place(a,y,.004),n1=unit([s,r?.35:.12,-c]),tint=shade(white?belly:fur,.95+.07*chance(i,j+11))
      const l=long*(1+.18*chance(i,j+3))*(1+.25*Math.max(0,c)),k=near?.38:.62
      clay.lock(p,n1,flat([s*(r?.45:.1),-1,-c*(r?.45:.1)],n1),l,l*k,.014,tint,shade(tint,1.08),[bones.torso,bones.neck,r?.35:0],!!r&&near)
    }
  })
}

/** Less than 1 inside the pale fur of the belly. `a` from the front. */
const inBelly=(a:number,y:number)=>(a/.82)**2+((y-.24)/(y>.24?.3:.235))**2
/** Locks along the edge of the belly and down the back. */
export function buildCoat(clay:Clay,suit:Suit,detail:number,place:(a:number,y:number,lift:number)=>XYZ,skinAt:(x:number,y:number)=>Skin){
  if(!detail||suit.name==='seal')return
  const near=detail===2,fur=ink(suit.fur),n=near?14:8
  for(const side of [-1,1])for(let j=0;j<(near?2:1);j++)for(let i=0;i<n;i++){
    const b=lerp(.5,3.05,(i+.5*j)/n),a=side*.82*Math.sin(b)*(1.08+.13*j),y=.24+Math.cos(b)*(b<Math.PI/2?.3:.235)*(1.04+.08*j)
    const p=place(a,y,.001),on:XYZ=unit([Math.sin(a),.05,-Math.cos(a)]),c=shade(fur,.98+.07*chance(i,j+20)),skin=skinAt(p[0],y)
    clay.lock(p,on,flat([-side*(.75-.35*(b/3)),-.8-.2*Math.sin(b),0],on),(near?.062:.085)*(1+.2*chance(i,j)),near?.021:.036,.008,c,shade(c,1.05),skin)
  }
  // Fur on the back and the hips.
  if(near)for(let i=0;i<34;i++){
    const y=.42-.46*(i+.5)/34,a=Math.PI+2.1*(i*.618%1-.5)*1.05,p=place(a,y,.001),on:XYZ=unit([Math.sin(a),.05,-Math.cos(a)])
    const c=shade(bodyTone(suit,Math.cos(a),y,a),.97+.08*chance(i,30))
    clay.lock(p,on,flat([.2*chance(i,31),-1,0],on),.07*(1+.2*chance(i,32)),.027,.008,c,shade(c,1.07),skinAt(p[0],y))
  }
}
/** Locks around an arm or a leg where its colour changes. `ring` gives a point for an angle, and one further down. */
export function buildCuff(clay:Clay,colour:Ink,n:number,ring:(a:number,down:number)=>XYZ,middle:XYZ,skin:Skin,long:number){
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,p=ring(a,0),q=ring(a,.03),c=shade(colour,.98+.07*chance(i,40)),out=unit(add(p,middle,-1))
    clay.lock(p,out,flat(add(q,p,-1),out),long*(1+.22*chance(i,41)),long*.4,.008,c,shade(c,1.06),skin)
  }
}

/** A colour for the fur of the body, `front` from 1 at the belly to -1 at the back. */
export function bodyTone(suit:Suit,front:number,y:number,x:number):Ink{
  const kind:Kind=kinds[suit.name]
  let c=blend(ink(suit.fur),ink(suit.belly),ease((1-inBelly(Math.acos(Math.max(-1,Math.min(1,front))),y))/.12))
  if(front<.3){
    if(kind.marks==='stripes')c=blend(c,ink(suit.dark),.7*ease((Math.sin(y*62)-.45)/.3))
    if(kind.marks==='spots')c=blend(c,ink(suit.name==='deer'?suit.belly:suit.dark),.8*ease((Math.sin(y*58+x*20)*Math.sin(x*48+1)-.42)/.2))
  }
  return c
}
export const suitSocks=(suit:Suit)=>(kinds[suit.name] as Kind).marks==='socks'
/** Arms and legs go darker towards the paws. `t` from 0 at the body to 1. */
export function limbTone(suit:Suit,t:number):Ink{
  const kind:Kind=kinds[suit.name],fur=ink(suit.fur)
  if(kind.marks==='socks')return blend(fur,ink(suit.dark),ease((t-.55)/.04))
  if(kind.marks==='stripes')return blend(fur,ink(suit.dark),.7*ease((Math.sin(t*34)-.45)/.3))
  return blend(fur,ink(suit.dark),.35*ease((t-.7)/.2))
}

/** A paw with round fingers and pads. `put` takes a place as inwards, down from the wrist and back. */
export function paw(clay:Clay,suit:Suit,side:number,detail:number,put:(x:number,t:number,z:number)=>XYZ){
  const on:Skin=[limb(side,'hand'),limb(side,'fore'),0],colour=limbTone(suit,1),pad=blend(ink(suit.dark),ink(0xc98a88),.55),near=detail===2
  const move:Move=([x,y,z])=>put(side*x*1.22,-y*1.12,z*1.24)
  const n=near?10:detail?7:5,m=near?5:3
  ball(clay,[0,-.028,0],[.036,.066,.046],colour,n,m,on,move)
  if(!detail)return
  for(const z of [-.031,0,.031])ball(clay,[-side*.004,-.092+Math.abs(z)*.25,z],[.0235,.034,.021],colour,near?8:5,near?4:2,on,move)
  ball(clay,[-side*.008,-.038,-.05],[.019,.03,.019],colour,near?7:5,near?4:2,on,move)
  if(near){
    ball(clay,[-side*.03,-.038,0],[.011,.022,.026],pad,7,3,on,move)
    for(const z of [-.031,0,.031])ball(clay,[-side*.0235,-.094+Math.abs(z)*.25,z],[.007,.013,.0115],pad,6,2,on,move)
  }
}
/** A large soft foot with three toes that stands flat on the ground. */
export function bigFoot(clay:Clay,suit:Suit,side:number,x:number,ankle:number,detail:number){
  const on:Skin=[limb(side,'foot'),limb(side,'shin'),0],near=detail===2,colour=limbTone(suit,1),m=near?14:detail?9:6
  const ring=(y:number,w:number,f:number,b:number,c:Ink)=>Array.from({length:m},(_,i)=>{
    const a=i*2*Math.PI/m,s=Math.sin(a),k=Math.cos(a)
    const z=-(k>0?k**.75*f:k*b)
    return clay.vertex([x+side*.008+Math.sign(s)*Math.abs(s)**.7*w,y,z],c,inShoe(side,z))
  })
  const rows=[ring(ankle+.03,.052,.058,.06,colour),ring(ankle-.012,.062,.1,.072,colour),ring(ankle-.042,.068,.15,.078,colour),ring(.022,.07,.165,.08,shade(colour,.95)),ring(0,.063,.152,.072,shade(colour,.6))]
  clay.lid(rows[0],[x,ankle+.04,0],colour,on,true)
  clay.sheet(near?rows:[rows[0],rows[2],rows[4]],true)
  clay.lid(rows[4],[x,0,-.04],shade(colour,.5),on)
  if(detail)for(const i of [-1,0,1])
    ball(clay,[x+side*.008+i*.043,.034,-.162+.014*Math.abs(i)],[.0265,.034,.038],near&&i===2?colour:shade(colour,1.04),near?8:5,near?4:2,inShoe(side,-.162),([x,y,z])=>[x,Math.max(.001,y),z])
}

/** Where the tail begins and how long the first half is, for the pose. */
export const tailRoot:XYZ=[0,.975,.098]
export const tailHalf=(suit:Suit)=>{const k=(kinds[suit.name] as Kind).tail;return k==='puff'||k==='bob'?.06:k==='flipper'?.12:k==='thick'?.24:.27}
/** The bones of the fingers carry the tail, because paws have none. */
export const tailBones=[limb(-1,'fingers'),limb(1,'fingers')] as const
export function buildTail(clay:Clay,suit:Suit,detail:number,seated:boolean){
  const kind:Kind=kinds[suit.name],half=tailHalf(suit),fur=ink(suit.fur),dark=ink(suit.dark),belly=ink(suit.belly)
  const m=detail===2?12:detail?8:5,q=detail===2?10:detail?6:4,slim=seated?.78:1
  const shape=(t:number):[number,number]=>{
    switch(kind.tail){
      case 'plume':{const r=.036+.075*Math.sin(Math.PI*Math.min(1,t*.82+.06))**1.3;return [r*(t>.8?1-((t-.8)/.2)**2*.85:1),1]}
      case 'thin':return [.026*(1-.25*t)*(t>.93?.6:1),1]
      case 'thick':return [.066*(1-t)**.7+.012,.8]
      case 'flipper':return [.05+.05*bump(t,.75,.3),t>.4?.3:.6]
      default:return [(kind.tail==='puff'?.07:.05)*Math.sqrt(Math.max(.05,1-(2*t-.85)**2)),1]
    }
  }
  const tone=(t:number):Ink=>{
    if(kind.tail==='puff')return belly
    if(kind.tail==='bob')return suit.name==='lynx'?blend(fur,dark,ease((t-.5)/.15)):blend(fur,belly,ease((t-.4)/.3))
    if(kind.tail==='plume')return blend(blend(fur,dark,.45*bump(t,.6,.14)),belly,ease((t-.7)/.07))
    if(kind.marks==='stripes')return blend(fur,dark,.75*ease((Math.sin(t*34)-.1)/.4))
    return blend(fur,dark,.35*t)
  }
  const rings=Array.from({length:q},(_,j)=>{
    const t=j/(q-1),[r,flat]=shape(t),d=t*2*half,skin:Skin=[tailBones[0],tailBones[1],ease((d-half+.07)/.14)]
    return Array.from({length:m},(_,i)=>{
      const a=i*2*Math.PI/m,tuft=1+(kind.tail==='plume'&&detail===2?.07*Math.sin(i*2.6+j*2.1):0)
      return clay.vertex([tailRoot[0]+r*slim*tuft*Math.sin(a),tailRoot[1]-d,tailRoot[2]-r*slim*flat*tuft*Math.cos(a)],shade(tone(t),.96+.08*(i%2)),skin)
    })
  })
  if(detail&&(kind.tail==='plume'||kind.tail==='puff'||kind.tail==='bob')){
    const many=(kind.tail==='plume'?72:34)>>(detail===2?0:2)
    for(let i=0;i<many;i++){
      const t=(i+.5)/many*.97,[r,k]=shape(t),d=t*2*half,a=i*2.39996,s=Math.sin(a),c=Math.cos(a),n1=unit([s,.1,-c])
      const tint=shade(tone(Math.min(1,t+.03*chance(i))),.97+.09*chance(i,50)),l=(kind.tail==='plume'?.085:.05)*(1+.2*chance(i,51))
      clay.lock([tailRoot[0]+r*slim*.96*s,tailRoot[1]-d,tailRoot[2]-r*slim*k*.96*c],n1,flat([s*.3,-1,-c*.3],n1),l,l*(detail===2?.32:.45),.012,tint,shade(tint,1.07),[tailBones[0],tailBones[1],ease((d-half+.07)/.14)])
    }
  }
  clay.lid(rings[0],[tailRoot[0],tailRoot[1]+.012,tailRoot[2]],fur,[tailBones[0],tailBones[1],0],true)
  clay.sheet(rings,true)
  clay.lid(rings[q-1],[tailRoot[0],tailRoot[1]-2*half-.015,tailRoot[2]],tone(1),[tailBones[0],tailBones[1],1])
}
