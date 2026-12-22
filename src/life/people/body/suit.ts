import {blend,bones,bump,ease,ink,lerp,limb,shade,type Clay,type Ink,type Skin,type XYZ} from './clay.js'
import {headPivot} from './head.js'
import {dice,draw,pick} from './dice.js'

/** Animal suits: a head, paws, feet and a tail over a body of fur or over clothes. */
type Ear='tall'|'long'|'round'|'leaf'|'small'|'none'
type Tail='plume'|'thin'|'puff'|'bob'|'thick'|'flipper'
interface Kind {
  /** Muzzle length, half width and half height. */
  muzzle:readonly [number,number,number]
  ear:Ear;tail:Tail
  /** Fur on the cheeks. */
  ruff:number
  /** Half width of the head. */
  wide:number
  marks:'socks'|'stripes'|'spots'|'rings'|'plain'
  /** Fur, belly and dark parts. */
  furs:readonly (readonly [number,number,number])[]
}
const kinds={
  fox:{muzzle:[.105,.047,.036],ear:'tall',tail:'plume',ruff:.06,wide:.132,marks:'socks',furs:[[0xc2622f,0xded4c4,0x3a2826],[0x8f9aa6,0xd9dcde,0x3b4450],[0xdedad3,0xdedede,0xb9b2a8],[0x3a3638,0xb8b2ac,0x1f1d20]]},
  wolf:{muzzle:[.1,.056,.045],ear:'tall',tail:'plume',ruff:.065,wide:.14,marks:'socks',furs:[[0x787d84,0xdeddd8,0x3f434a],[0x4a4c52,0xb9bbbd,0x26272b],[0xded9ce,0xdedede,0xa39b8f],[0x7d6652,0xdecfb9,0x42352c]]},
  cat:{muzzle:[.045,.052,.036],ear:'tall',tail:'thin',ruff:.025,wide:.138,marks:'stripes',furs:[[0xd08b4b,0xded0b9,0x9a5a2a],[0x8d8a88,0xdedbd6,0x4f4d4e],[0x2c2b2f,0xdedcd9,0x1a191c],[0xded2bd,0xdedad1,0x6b5140]]},
  lynx:{muzzle:[.05,.056,.038],ear:'tall',tail:'bob',ruff:.085,wide:.142,marks:'spots',furs:[[0xbf9668,0xded3c1,0x4b382c],[0xa39d95,0xdedbd6,0x3e3a38]]},
  rabbit:{muzzle:[.045,.05,.038],ear:'long',tail:'puff',ruff:.02,wide:.132,marks:'plain',furs:[[0xa08d7a,0xded5c9,0x6b5a4c],[0xdedbd6,0xdedede,0xd8b9b4],[0x8b9096,0xdadcde,0x575c63],[0x5b4538,0xded0bd,0x3a2c25]]},
  bear:{muzzle:[.07,.06,.046],ear:'round',tail:'puff',ruff:0,wide:.15,marks:'plain',furs:[[0x6b4730,0xc49a6c,0x3f2a1f],[0x2d2a2b,0xb08a5e,0x1b191b],[0xdedad0,0xdedcd7,0x9d978b]]},
  deer:{muzzle:[.095,.045,.038],ear:'leaf',tail:'bob',ruff:0,wide:.122,marks:'spots',furs:[[0xa9703f,0xded0ba,0x5b3c27],[0x8b7a69,0xded4c6,0x4a3d34]]},
  otter:{muzzle:[.055,.066,.044],ear:'small',tail:'thick',ruff:.02,wide:.142,marks:'plain',furs:[[0x6e4f38,0xdecaa9,0x442f22],[0x8f7a68,0xded3c0,0x574638]]},
  seal:{muzzle:[.048,.062,.042],ear:'none',tail:'flipper',ruff:0,wide:.148,marks:'rings',furs:[[0x4d5259,0xb9bcb9,0xc4c6c0],[0x6a6258,0xcfc8b8,0xd6cfbd]]},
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

/** The head around the pivot of the head of a person. */
export function buildSuitHead(clay:Clay,suit:Suit,size:number,detail:number){
  const kind:Kind=kinds[suit.name],near=detail===2,on:Skin=[bones.head,bones.torso,0]
  const fur=ink(suit.fur),belly=ink(suit.belly),dark=ink(suit.dark),[long,mw,mh]=kind.muzzle,{wide}=kind
  const seal=suit.name==='seal'
  const put=([x,y,z]:XYZ):XYZ=>[x*size,headPivot[1]+(y+.112)*size,headPivot[2]+.012+z*size]
  // From the back to the nose: place, middle, half width, up and down.
  const base=-.108,tip=base-long
  const all:readonly (readonly [number,number,number,number,number])[]=[[.132,.0,wide*.36,.055,.055],[.112,0,wide*.68,.1,.095],[.066,.002,wide*.93,.137,.125],[.01,.004,wide,.149,.138],
    [-.04,.002,wide*.98,.143,.136],[-.075,-.002,wide*.86,.12,.122],[-.098,-.012,wide*.66,.086,.1],
    [base-.004,-.03,lerp(mw*1.18,wide*.55,.35),mh*1.35,mh*1.35],[base-long*.45,-.036,mw,mh,mh*1.02],[tip+.012,-.038,mw*.86,mh*.86,mh*.9],[tip,-.038,mw*.55,mh*.55,mh*.6]]
  const rows=near?all:detail?all.filter((_,i)=>i!==1&&i!==6):all.filter((_,i)=>[0,2,3,5,7,9].includes(i))
  const n=near?20:detail?12:8
  const at=([z,y,w,up,down]:typeof all[number],a:number,lift=0):XYZ=>{
    const s=Math.sin(a),c=Math.cos(a)
    return [Math.sign(s)*Math.abs(s)**.92*(w+lift),y+(c>0?up+lift:down+lift)*c,z-(z<-.09?0:lift)]
  }
  const tone=([x,y,z]:XYZ):Ink=>{
    const side=Math.abs(x),muzzle=ease((-.085-z)/.02)
    // Pale cheeks, chin and muzzle, with an edge like brushed fur.
    let k=Math.max(ease((-.028-y+.02*Math.sin(x*70))/.03)*ease((.03-z)/.05),muzzle*ease((-.012+.4*mh-y)/.016))
    if(seal)k*=.75
    let c=blend(fur,belly,k)
    if(suit.face==='blaze'&&z<.05)c=blend(c,belly,ease((.026-side)/.014)*ease((y+.02)/.02))
    if(suit.face==='mask'&&z<-.02)c=blend(c,dark,.85*bump(side,.062,.034)*bump(y,.03,.04))
    if(suit.face==='patch'&&z<0)c=blend(c,dark,.85*ease((x*(suit.mood<.5?-1:1)-.012)/.02)*bump(y,.04,.05))
    if(kind.marks==='stripes'&&z>-.09&&y>.04)c=blend(c,dark,.75*ease((Math.sin(side*105+1.2)-.35)/.3))
    if((kind.marks==='rings'||suit.name==='lynx')&&y>-.02&&z>-.07)c=blend(c,dark,.55*ease((Math.sin(x*61+2)*Math.sin(z*57+y*40)-.3)/.25))
    return c
  }
  const rings=rows.map(r=>Array.from({length:n},(_,i)=>{const p=at(r,i*2*Math.PI/n);return clay.vertex(put(p),tone(p),on)}))
  clay.lid(rings[0],put([0,0,.142]),fur,on,true)
  clay.sheet(rings,true)
  clay.lid(rings[rings.length-1],put([0,-.038,tip-.005]),belly,on)

  // Nose, and a mouth that smiles.
  const pink=suit.name==='cat'||suit.name==='rabbit'||suit.name==='lynx',nose=pink?ink(0xc27a78):ink(0x1d1a1c)
  const by=near?10:6
  ball(clay,put([0,-.038+mh*.62,tip+.003]),[mw*.48*size,mh*.4*size,.017*size],nose,by,near?5:3,on)
  if(near)ball(clay,put([-.007,-.038+mh*.8,tip-.011]),[.0045*size,.003*size,.003*size],ink(0xffffff),5,2,on)
  if(detail){
    const lip=ink(0x2a1c1f),ways=near?7:4
    for(const side of [-1,1]){
      const path=Array.from({length:ways},(_,i)=>{
        const t=i/(ways-1),z=lerp(tip+.004,base+.012,t),w=lerp(mw*.7,mw*1.06,Math.min(1,t*1.6)),h=lerp(mh*.7,mh*1.08,Math.min(1,t*1.6))
        const a=lerp(2.95,1.78,t**1.5)
        return [a,z,w,h] as const
      })
      const row=(d:number)=>path.map(([a,z,w,h])=>clay.vertex(put([side*Math.sin(a+d)*(w+.0035),-.037+Math.cos(a+d)*(h+.0035),z-.002]),lip,on))
      const pair=[row(-.055),row(.055)]
      clay.sheet(side>0?pair:pair.map(r=>r.reverse()),false)
    }
    // Tongue.
    const m=near?9:5,ring=(k:number,c:Ink,lift:number)=>Array.from({length:m},(_,i)=>{
      const a=i*2*Math.PI/m
      return clay.vertex(put([mw*.42*k*Math.sin(a),-.038-mh*.36+mh*.27*k*Math.cos(a),tip-.0045-lift]),c,on)
    }).reverse()
    clay.lid(ring(1,lip,.0),put([0,-.038-mh*.36,tip-.007]),lip,on,true)
    clay.lid(ring(.62,ink(0xd98088),.0035),put([0,-.038-mh*.42,tip-.0105]),ink(0xe08f95),on,true)
  }

  // Large eyes that look a little to the side of the muzzle.
  const ew=(seal?.036:.031)*(suit.name==='bear'?.88:1),eh=ew*1.22
  for(const side of [-1,1]){
    const yaw=side*.42,c=Math.cos(yaw),s=Math.sin(yaw),mid:XYZ=[side*.061*(wide/.138),.036,-.101-(wide-.13)*.2],m=near?14:detail?9:5
    const spot=(x:number,y:number,out:number):XYZ=>put([mid[0]+x*c+out*s,mid[1]+y,mid[2]+x*s-out*c-y*-.22])
    const disc=(cx:number,cy:number,w:number,h:number,out:number,colour:Ink,edge=colour,k=m)=>
      clay.lid(Array.from({length:k},(_,i)=>{const a=i*2*Math.PI/k;return clay.vertex(spot(cx+w*Math.sin(a),cy+h*Math.cos(a),out),edge,on)}).reverse(),spot(cx,cy,out+.003),colour,on,true)
    // A rim that reaches back into the fur.
    const rim=(k:number,out:number,colour:Ink)=>Array.from({length:m},(_,i)=>{const a=i*2*Math.PI/m;return clay.vertex(spot(ew*k*Math.sin(a),eh*k*Math.cos(a),out),colour,on)})
    const lash=ink(0x18151a)
    clay.sheet([rim(1.12,-.03,lash),rim(1.12,.004,lash)].map(r=>r.reverse()),true)
    disc(0,0,ew*1.12,eh*1.12,.004,lash)
    if(!detail)continue
    if(!seal)disc(0,-.001,ew,eh*.98,.006,ink(0xf8f6f0),ink(0xe4e2dc))
    const look=-side*ew*.16
    disc(look,-.001,ew*(seal?.96:.72),eh*(seal?.94:.76),.0085,shade(ink(seal?0x3a2a22:suit.iris),1.15),shade(ink(seal?0x1c1412:suit.iris),.5))
    disc(look,-.001,ew*.42,eh*.48,.011,ink(0x0b0a0c))
    disc(look-ew*.2,eh*.3,ew*.17,ew*.17,.0135,ink(0xffffff),ink(0xffffff),near?7:4)
    if(near)disc(look+ew*.22,-eh*.28,ew*.09,ew*.09,.0135,ink(0xffffff),ink(0xffffff),5)
    // The upper lid gives the mood. It never frowns.
    const k=near?8:5,low=.42+.28*suit.mood
    const lid=(j:number)=>Array.from({length:k},(_,i)=>{
      const t=1-2*i/(k-1),bend=Math.sqrt(Math.max(0,1-(t*.97)**2)),y=j?eh*bend*low+.002*Math.abs(t):eh*1.16*bend+.002
      return clay.vertex(spot(-t*ew*1.14,y,j?.0145:-.003),shade(suit.face==='mask'?dark:fur,j?.72:.95),on)
    })
    clay.sheet([lid(0),lid(1)],false)
    if(near){
      const brow=Array.from({length:6},(_,i)=>{const t=i/5;return [side*(-.012+.036*t),eh*1.34+.012*Math.sin(Math.PI*(.2+.65*t))] as const}).sort((a,b)=>a[0]-b[0])
      clay.sheet([.0045,-.0035].map(h=>brow.map(([x,y])=>clay.vertex(spot(x,y+h,-.001),suit.name==='fox'||suit.name==='lynx'?belly:dark,on))),false)
    }
  }
  if(kind.ear!=='none')for(const side of [-1,1])ear(side)
  function ear(side:number){
    const m=near?10:detail?8:5,inner=blend(belly,ink(0xd99a94),.45),bent=suit.bent===side
    const [x,y,z]=[side*wide*.62,.108,.018],q=near?5:detail?4:3
    const steps=(len:number,w:number,k:number,shape:(t:number)=>number)=>Array.from({length:q},(_,i)=>{const t=i/(q-1)*.94;return [t*len,w*shape(t),k*Math.max(.25,shape(t))] as [number,number,number]})
    const paint=(tipped:boolean,len:number)=>(t:number,facing:number):Ink=>facing>.55&&t<len*.86?inner:tipped&&t>len*.55?dark:shade(fur,.93)
    if(kind.ear==='tall'){
      const len=lerp(.125,.155,suit.mood)
      grow(clay,put([x,y-.03,z]),[side*(bent?.9:.28),1,-.08],[side*-.25,0,-1],steps(len*size,.062*size,.026*size,t=>(1-t)**.75),paint(true,len*size),m,on)
      if(suit.name==='lynx')grow(clay,put([x+side*.034,y+len-.05,z-.008]),[side*.2,1,0],[0,0,-1],[[0,.006*size,.006*size],[.05*size,.002*size,.002*size]],()=>dark,4,on)
    }else if(kind.ear==='long'){
      const len=bent?.17:lerp(.21,.25,suit.mood),lean=bent?1.5:.16
      grow(clay,put([x*.72,y-.01,z]),[side*lean,1,.06],[0,0,-1],steps(len*size,.044*size,.02*size,t=>.62+.5*Math.sin(Math.PI*Math.min(1,t*1.02))-.45*t*t),paint(false,len*size),m,on)
    }else if(kind.ear==='leaf')grow(clay,put([side*wide*.8,.075,.02]),[side*1,.42-.3*Number(bent),0],[0,0,-1],steps(.125*size,.04*size,.018*size,t=>.45+.75*Math.sin(Math.PI*(t*.9+.05))-.4*t),paint(false,.125*size),m,on)
    else{
      const r=kind.ear==='small'?.034:.052
      grow(clay,put([side*wide*(kind.ear==='small'?.84:.7),kind.ear==='small'?.06:.088,.015]),[side*.62,1,0],[0,0,-1],steps(r*1.7*size,r*size,.022*size,t=>Math.sqrt(1-t*t)),paint(false,r*1.7*size),m,on)
    }
  }
  if(suit.antlers)for(const side of [-1,1]){
    const bone=ink(0x9c8462),m=near?6:4,rod=(from:XYZ,way:XYZ,len:number,r:number)=>grow(clay,put(from),way,[0,0,-1],[[0,r*size,r*size],[len*size,r*.55*size,r*.55*size]],()=>bone,m,on)
    rod([side*.045,.125,.02],[side*.35,1,.12],.1,.0105)
    if(detail){rod([side*.062,.172,.025],[side*1,.7,-.2],.05,.008);rod([side*.079,.218,.032],[side*-.15,1,-.1],.045,.007)}
  }
  // Fur that stands out from the cheeks.
  if(kind.ruff&&detail)for(const side of [-1,1])for(let i=0;i<(near?4:2);i++){
    const y=-.02-.034*i,out=kind.ruff*(1-.16*i)
    grow(clay,put([side*wide*(.86-.06*i),y,-.012]),[side*1,-.5-.28*i,.12],[0,0,-1],[[0,.027*size,.024*size],[out*.55*size,.019*size,.014*size],[out*size,.003*size,.002*size]],
      t=>i%2||suit.name==='lynx'&&t>out*.5*size?blend(belly,fur,.55):belly,near?6:4,on)
  }
  // Fur on top of the head.
  if(near&&kind.ear!=='none')for(let i=-1;i<2;i++)
    grow(clay,put([i*.016,.138,-.03]),[i*.35,.8,-.75],[0,1,0],[[0,.014*size,.011*size],[.034*size,.002*size,.002*size]],()=>shade(fur,1.05),5,on)
  // Whiskers grow from dots.
  if(near)for(const side of [-1,1])for(let i=0;i<4;i++)
    ball(clay,put([side*(mw*.86+.002),-.036+.008*(i%2),tip+.022+i*.008]),[.0024*size,.0024*size,.0024*size],dark,4,1,on)
}

/** A colour for the fur of the body, `front` from 1 at the belly to -1 at the back. */
export function bodyTone(suit:Suit,front:number,y:number,x:number):Ink{
  const kind:Kind=kinds[suit.name]
  let c=blend(ink(suit.fur),ink(suit.belly),ease((front-.62+.1*Math.sin(y*46))/.12)*ease((.47-y)/.05))
  if(front<.5){
    if(kind.marks==='stripes')c=blend(c,ink(suit.dark),.7*ease((Math.sin(y*62)-.45)/.3))
    if(kind.marks==='spots')c=blend(c,ink(suit.name==='deer'?suit.belly:suit.dark),.8*ease((Math.sin(y*58+x*20)*Math.sin(x*48+1)-.42)/.2))
    if(kind.marks==='rings')c=blend(c,ink(suit.dark),.55*ease((Math.sin(y*44+x*9)*Math.sin(x*39+y*13)-.3)/.2))
  }
  return c
}
/** Arms and legs go darker towards the paws. `t` from 0 at the body to 1. */
export function limbTone(suit:Suit,t:number):Ink{
  const kind:Kind=kinds[suit.name],fur=ink(suit.fur)
  if(kind.marks==='socks')return blend(fur,ink(suit.dark),ease((t-.55)/.12))
  if(kind.marks==='stripes')return blend(fur,ink(suit.dark),.7*ease((Math.sin(t*34)-.45)/.3))
  return blend(fur,ink(suit.dark),.35*ease((t-.7)/.2))
}

/** A paw with round fingers and pads. `put` takes a place as inwards, down from the wrist and back. */
export function paw(clay:Clay,suit:Suit,side:number,detail:number,put:(x:number,t:number,z:number)=>XYZ){
  const on:Skin=[limb(side,'hand'),limb(side,'fore'),0],colour=limbTone(suit,1),pad=blend(ink(suit.dark),ink(0xc98a88),.55),near=detail===2
  const move:Move=([x,y,z])=>put(side*x,-y,z)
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
    return clay.vertex([x+side*.008+Math.sign(s)*Math.abs(s)**.7*w,y,-(k>0?k**.75*f:k*b)],c,on)
  })
  const rows=[ring(ankle+.03,.052,.058,.06,colour),ring(ankle-.012,.062,.1,.072,colour),ring(ankle-.042,.068,.15,.078,colour),ring(.022,.07,.165,.08,shade(colour,.95)),ring(0,.063,.152,.072,shade(colour,.6))]
  clay.lid(rows[0],[x,ankle+.04,0],colour,on,true)
  clay.sheet(near?rows:[rows[0],rows[2],rows[4]],true)
  clay.lid(rows[4],[x,0,-.04],shade(colour,.5),on)
  if(detail)for(const i of [-1,0,1])
    ball(clay,[x+side*.008+i*.043,.034,-.162+.014*Math.abs(i)],[.0265,.034,.038],near&&i===2?colour:shade(colour,1.04),near?8:5,near?4:2,on,([x,y,z])=>[x,Math.max(.001,y),z])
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
      case 'plume':{const r=.032+.062*Math.sin(Math.PI*Math.min(1,t*.82+.06))**1.3;return [r*(t>.8?1-((t-.8)/.2)**2*.85:1),1]}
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
  clay.lid(rings[0],[tailRoot[0],tailRoot[1]+.012,tailRoot[2]],fur,[tailBones[0],tailBones[1],0],true)
  clay.sheet(rings,true)
  clay.lid(rings[q-1],[tailRoot[0],tailRoot[1]-2*half-.015,tailRoot[2]],tone(1),[tailBones[0],tailBones[1],1])
}
