import {blend,bones,bump,Clay,drape,ease,gazing,ink,inShoe,joint,limb,reserveClay,sculptRoom,shade,type Form,type Ink,type Skin,type Stuff,type XYZ} from './clay.js'
import {SPREAD,shoulderOf} from './figure.js'
import {headPivot} from './head.js'
import type {Look} from './look.js'

interface Part {
  rest:Int16Array
  keys:{axis:number;scale:number;offset:Int8Array}[]
  triangles:Uint16Array
  groups:{name:string;start:number}[]
}
type Model=Map<string,Part>

/** Millimetres in sixteenths, then zero or one signed offset per shape key.
 * Blender hands us X, up, back in game order. */
export function unpack(bytes:ArrayBuffer):Model {
  const view=new DataView(bytes),parts:Model=new Map(),decoder=new TextDecoder()
  let at=0
  const byte=()=>view.getUint8(at++)
  const word=()=>{const v=view.getUint16(at,true);at+=2;return v}
  const string=(length=byte())=>{const s=decoder.decode(new Uint8Array(bytes,at,length));at+=length;return s}
  if(string(4)!=='RAT1')throw Error('Unknown passenger mesh')
  while(at<bytes.byteLength){
    const name=string(),count=word(),faces=word()
    const groups=Array.from({length:word()},()=>({name:string(),start:word()}))
    const rest=new Int16Array(count*3),triangles=new Uint16Array(faces*3),keys:Part['keys']=[]
    for(let i=0;i<rest.length;i++)rest[i]=word()
    for(let axis=0;axis<6;axis++){
      const scale=byte()
      if(!scale)continue
      keys.push({axis,scale,offset:new Int8Array(bytes,at,rest.length)})
      at+=rest.length
    }
    for(let i=0;i<triangles.length;i++){
      const v=word()
      if(v>=count)throw Error('Passenger vertex out of range')
      triangles[i]=v
    }
    parts.set(name,{rest,keys,triangles,groups})
  }
  return parts
}

export function sculpt(model:Model,look:Look,seated=false):Form|undefined{
  if(look.suit||look.age<18||look.eyesClosed||look.bare||look.vest||look.bag!=='none'||look.glasses!=='none'||
    !['jacket','puffer','sweater','parka','coat'].includes(look.top)||!['wide','slim','jeans'].includes(look.bottom)||
    !['none','beanie'].includes(look.hat)||!['none','stubble'].includes(look.beard))return
  reserveClay(sculptRoom.vertices)
  const {face,form}=look,old=ease((look.age-31)/48),mass=Math.max(-.25,Math.min(1,(look.girth-.95)*3.3))
  const axes=[form,old,mass,(face.width-1)*6,(face.bridge-.5)*1.1,(face.cheek-.5)*1.25]
  const clay=new Clay(),skin=ink(look.skin),top=ink(look.topInk),bottom=ink(look.bottomInk),hair=ink(look.hairInk)
  const onHead:Skin=[bones.head,bones.torso,0],onLids:Skin=[gazing.lids,bones.head,0]
  const upper:Skin=[bones.torso,bones.neck,0]
  let base=0
  const eyes:XYZ[]=[]
  function part(name:string,stuff:Stuff,vertex:(x:number,y:number,z:number,group:string,i:number)=>void){
    const part=model.get(name)!
    const {rest,keys,triangles,groups}=part,points=new Float32Array(rest.length)
    for(let i=0;i<rest.length;i++)points[i]=rest[i]/16
    for(const {axis,scale,offset} of keys){
      const amount=axes[axis]/scale
      for(let i=0;i<rest.length;i++)points[i]+=amount*offset[i]
    }
    clay.of(stuff,()=>{
      for(let g=0;g<groups.length;g++){
        const {name,start}=groups[g],end=groups[g+1]?.start??rest.length/3
        for(let v=start;v<end;v++){
          const i=v*3
          vertex(points[i]*.001,points[i+1]*.001,points[i+2]*.001,name,v-start)
        }
      }
    })
    for(let i=0;i<triangles.length;i+=3)clay.face(base+triangles[i],base+triangles[i+1],base+triangles[i+2])
    base+=rest.length/3
  }
  const up=(x:number,y:number,z:number):XYZ=>[x,headPivot[1]+y,headPivot[2]+z]
  const rose=blend(skin,ink(0xb3473d),.12)
  part('head','skin',(x,y,z,group,i)=>{
    const a=Math.abs(x),p=up(x,y,z),ear=group.startsWith('ear')
    if(group.startsWith('globe')){
      if(i===22)eyes.push(p)
      const white=blend(ink(0xbbaea6),skin,.18)
      clay.of('wet',()=>clay.vertex(p,shade(white,i<15?.51:i<30?.94:.8),onHead))
      return
    }
    const lips=bump(a,0,.022)*bump(y,.047,.006)
    const cheeks=bump(a,.043,.022)*bump(y,.078,.022)
    const nose=bump(a,0,.015)*bump(y,.08,.012)
    const orbit=bump(a,.031,.023)*bump(y,.115,.013)
    const flush=blend(skin,rose,ear?.85:Math.max(nose,cheeks))
    const colour=blend(flush,ink(0x9c4845),lips*.57)
    const value=1-.23*orbit-.18*ease((.04-y)/.038)-.32*bump(a,.01,.006)*bump(y,.073,.003)
    let paint=shade(colour,z<-.034?value:.86),bone=onHead
    if(group.startsWith('eye')){
      const layer=Math.floor(i/32),upper=i%32<=16
      if(upper&&layer>=3)bone=layer===3?[bones.head,gazing.lids,.32]:onLids
      if(layer===5)paint=upper?shade(ink(look.browInk),.26):shade(rose,.7)
      if(layer===4&&upper)paint=shade(blend(skin,ink(look.browInk),.58),.43)
    }
    clay.vertex(p,paint,bone)
  })
  part('brows','hair',(x,y,z)=>clay.vertex(up(x,y,z),ink(look.browInk),onHead))
  if(look.hair!=='bald')part('hair','hair',(x,y,z,group,i)=>{
    const tuck=look.hat==='beanie'?1-.16*ease((y-.096)/.055):1
    const p=up(x*tuck,y*tuck,z*tuck),colour=shade(hair,group==='roots'?.55:.89+.15*Math.sin(Math.floor(i/27)*12))
    const root:Skin=y<0?[bones.head,bones.neck,ease(-y/.1)]:onHead
    const v=clay.vertex(p,colour,root,i%3*.006,group==='locks'?.17:0)
    clay.comb(v,[x*12,Math.max(0,y-.15)*14,z*10])
  })
  if(look.hat==='beanie')part('beanie','knit',(x,y,z)=>clay.vertex(up(x,y,z),shade(ink(look.hatInk),y<.162?.81:1),onHead))
  part('neck','skin',(x,y,z)=>{
    const t=ease((y+.05)/.11)
    const bone:Skin=y<-.05?[bones.torso,bones.neck,ease((y+.12)/.07)]:[bones.neck,bones.head,t]
    const fit=1-.6*ease((-y-.037)/.061)
    clay.vertex(up(x*fit,y,z*fit),shade(skin,.77),bone)
  })
  const jointAt=shoulderOf(look),padded=look.top==='puffer',coat=look.top==='coat'||look.top==='parka'
  const armDistance=(x:number,y:number)=>(Math.abs(x)-jointAt)*Math.sin(SPREAD)+(1.362-y)*Math.cos(SPREAD)
  // At a right angle the hip bone carries the cloth through half the
  // turn. Compress the material that would otherwise enter the seat.
  const sitBack=(y:number,z:number,share:number)=>{
    if(!seated||z<0||y>.94)return z
    const half=(1-share)*Math.SQRT1_2
    return Math.min(z,(.106-half*(.961-y))/(half+share))
  }
  part('sweater',padded?'shell':coat?'wool':'knit',(x,y,z,group)=>{
    const side=Math.sign(x),sleeve=group.startsWith('sleeve')
    let bone=upper,colour=top
    if(sleeve){
      const t=armDistance(x,y)
      bone=t<.18?joint(t-.045,.085,bones.torso,limb(side,'shoulder'),limb(side,'upper')):
        t<.50?joint(t-.31,.055,limb(side,'upper'),limb(side,'elbow'),limb(side,'fore')):
        [limb(side,'fore'),limb(side,'hand'),ease((t-.53)/.06)*.7]
      if(t>.54)colour=shade(top,.64)
      const add=padded?.16*(1-.5*ease((t-.50)/.04)):.04
      x+=add*(x-side*(jointAt+t*Math.sin(SPREAD)));z*=1+add
      if(padded)colour=shade(colour,1-.34*bump(Math.sin(t*35),0,.19))
    }else{
      const share=ease((1.37-y)/.13),padding=share*(padded?.13:coat?.09:.015)
      x*=1+padding;z*=1+padding
      const hem=ease((1.09-y)/.22)
      if(coat){
        const extra=look.top==='parka'?.15:.26
        y-=hem*extra*(seated?.15+.6*ease(-z/.12):1)
        if(seated){
          z*=1-.28*hem
          z-=.025*ease((Math.abs(x)-.02)/.08)*hem
        }
      }
      z=sitBack(y,z,Math.max(0,Math.min(1,(.91-y)/.082)))
      if(y<.84)bone=[z<0?drape.front:drape.back,limb(side,'thigh'),ease((Math.abs(x)-.042)/.115)]
      else if(y<.94)bone=joint(.91-y,.082,bones.pelvis,limb(side,'hip'),limb(side,'thigh'))
      else bone=joint(y-.961,.11,bones.pelvis,bones.waist,bones.torso)
      if(padded)colour=shade(colour,1-.36*bump(Math.sin((y+.015)*32),0,.22))
      if(z<-.05&&Math.abs(x)<.004)colour=shade(top,.35)
      if(group==='collar')colour=shade(top,.72)
      if(group==='lining')colour=shade(top,.58)
    }
    clay.vertex([x,y,z],colour,bone)
  })
  part('trousers',look.bottom==='jeans'?'denim':'cloth',(x,y,z)=>{
    const side=Math.sign(x),down=.961-y
    if(!seated){
      // A coat hem follows the stride. Taper the covered waist inside it
      // before the two legs start pulling in opposite directions.
      const tucked=ease((y-(coat?.729:.83))/(coat?.119:.085))
      x*=1-(.16+.045*form)*tucked
      z*=1-(.21+.08*form)*tucked
    }
    if(seated&&y>.75){
      // The seam slackens underneath the pelvis and the seat flattens the back.
      z=sitBack(y,z,Math.max(0,Math.min(1,(down-.05)/.1)))
      y+=.028*ease((.04-Math.abs(x))/.04)*bump(y,.81,.051)
    }
    const bone:Skin=down>.3?joint(down-.44,.075,limb(side,'thigh'),limb(side,'knee'),limb(side,'shin')):
      Math.abs(x)<.023&&down<.11?[limb(-1,'hip'),limb(1,'hip'),ease((x+.023)/.046)]:
      joint(down-.05,.10,bones.pelvis,limb(side,'hip'),limb(side,'thigh'))
    clay.vertex([x,y,z],shade(bottom,.96-.18*ease((y-.76)/.15)),bone)
  })
  const gloves=look.gloves!==undefined
  part('hands',gloves?'knit':'skin',(x,y,z,group)=>{
    const side=Math.sign(x),t=armDistance(x,y)-.577
    const bone:Skin=group.startsWith('thumb')?[limb(side,'hand'),limb(side,'thumb'),ease((t-.018)/.035)]:
      group.startsWith('finger')?joint(t-.096,.029,limb(side,'hand'),limb(side,'fingers'),limb(side,'tips')):
      [limb(side,'fore'),limb(side,'hand'),ease((t+.03)/.038)]
    clay.vertex([x,y,z],gloves?ink(look.gloves!):shade(skin,.95),bone)
  })
  part('shoes','hard',(x,y,z)=>{
    const leather=ink(look.shoeInk),side=Math.sign(x)
    // The part above the ankle is the sock. It turns with the shin.
    const sock=ease((y-.102)/.026)
    const bone:Skin=sock?[limb(side,'foot'),limb(side,'shin'),sock]:inShoe(side,z)
    clay.vertex([x,y,z],sock?shade(bottom,.53):y<.023?shade(leather,.37):leather,bone)
  })
  if(look.scarf!==undefined)part('scarf','knit',(x,y,z)=>clay.vertex([x,y,z],shade(ink(look.scarf!),.93+.09*Math.sin(y*173)),[bones.torso,bones.neck,.38]))
  // A spherical iris and one small reflection follow the gaze bone.
  for(const [x,y,z] of eyes)clay.of('wet',()=>{
    const side=Math.sign(x),bone:Skin=[gazing.eyes,bones.head,0]
    const disc=(cx:number,cy:number,r:number,d:number,ink0:Ink,n:number)=>{
      const put=(u:number,v:number)=>{
        const dx=cx+u-side*.0006,dy=cy+v+.0007
        const height=z+.31*side*dx+19*dx*dx+28*dy*dy-d
        return clay.vertex([x+dx,y+dy,height],shade(ink0,1-.42*ease(dy/.005)),bone)
      }
      const c=put(0,0),ring=Array.from({length:n},(_,i)=>put(r*Math.sin(2*Math.PI*i/n),r*Math.cos(2*Math.PI*i/n)))
      for(let i=0;i<n;i++)clay.face(c,ring[i],ring[(i+1)%n])
    }
    disc(0,0,.0058,.00088,shade(ink(look.iris),.44),16)
    disc(0,0,.00275,.00116,ink(0x100d0b),10)
    disc(.0015,.0011,.0007,.00143,ink(0xc3cdd5),6)
  })
  const result=clay.form()
  result.fit={eyePivot:.022,lap:.086*(1+.11*mass-.06*form)+(coat?.022:0)}
  return result
}

export const loadSculptor=async()=>{
  const response=await fetch(new URL('../../../people.mesh',import.meta.url))
  if(!response.ok)throw Error('Missing close passenger model')
  const model=unpack(await response.arrayBuffer())
  return (look:Look,seated:boolean)=>sculpt(model,look,seated)
}
