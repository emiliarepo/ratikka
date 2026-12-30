import {blend,bones,bump,Clay,drape,ease,gazing,ink,inShoe,joint,limb,shade,type Form,type Ink,type Skin,type Stuff,type XYZ} from './clay.js'
import {armSkin,SPREAD,shoulderOf,sleeveFolds,trunkFolds} from './figure.js'
import {headPivot} from './head.js'
import type {Look} from './look.js'

interface Part {
  ordinals:Uint16Array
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
  if(string(4)!=='RAT3')throw Error('Unknown passenger mesh')
  while(at<bytes.byteLength){
    const name=string(),count=word(),faces=word()
    const groups=Array.from({length:word()},()=>({name:string(),start:word()}))
    const ordinals=Uint16Array.from({length:count},word)
    const rest=new Int16Array(count*3),triangles=new Uint16Array(faces*3),keys:Part['keys']=[]
    for(let i=0;i<rest.length;i++)rest[i]=word()
    for(let axis=0;axis<6;axis++){
      const scale=byte()/127
      if(!scale)continue
      keys.push({axis,scale,offset:new Int8Array(bytes,at,rest.length)})
      at+=rest.length
    }
    for(let i=0;i<triangles.length;i++){
      const v=word()
      if(v>=count)throw Error('Passenger vertex out of range')
      triangles[i]=v
    }
    parts.set(name,{ordinals,rest,keys,triangles,groups})
  }
  return parts
}

export function sculpt(model:Model,look:Look,seated=false):Form|undefined{
  if(look.suit||look.age<18||look.eyesClosed||look.bare||look.vest||look.bag!=='none'||look.glasses!=='none'||
    !['jacket','puffer','sweater','parka','coat'].includes(look.top)||!['wide','slim','jeans'].includes(look.bottom)||
    !['none','beanie'].includes(look.hat)||!['none','stubble'].includes(look.beard))return
  const {face,form}=look,old=ease((look.age-31)/48),mass=Math.max(-.25,Math.min(1,(look.girth-.95)*3.3))
  const axes=[form,old,mass,(face.width-1)*6,(face.bridge-.5)*1.1,(face.cheek-.5)*1.25]
  const clay=new Clay(),skin=ink(look.skin),top=ink(look.topInk),bottom=ink(look.bottomInk),hair=ink(look.hairInk)
  const onHead:Skin=[bones.head,bones.torso,0]
  const upper:Skin=[bones.torso,bones.neck,0]
  let base=0
  const eyes:XYZ[]=[],lashes:{p:XYZ;bone:Skin}[]=[]
  function part(name:string,stuff:Stuff,vertex:(x:number,y:number,z:number,group:string,i:number)=>void){
    const part=model.get(name)!
    const {rest,keys,triangles,groups}=part,points=new Float32Array(rest.length)
    for(let i=0;i<rest.length;i++)points[i]=rest[i]/16
    for(const {axis,scale,offset} of keys){
      const amount=axes[axis]*scale
      for(let i=0;i<rest.length;i++)points[i]+=amount*offset[i]
    }
    clay.of(stuff,()=>{
      for(let g=0;g<groups.length;g++){
        const {name,start}=groups[g],end=groups[g+1]?.start??rest.length/3
        for(let v=start;v<end;v++){
          const i=v*3
          vertex(points[i]*.001,points[i+1]*.001,points[i+2]*.001,name,part.ordinals[v])
        }
      }
    })
    for(let i=0;i<triangles.length;i+=3)clay.face(base+triangles[i],base+triangles[i+1],base+triangles[i+2])
    base+=rest.length/3
  }
  const up=(x:number,y:number,z:number):XYZ=>[x,headPivot[1]+y,headPivot[2]+z]
  const rose=blend(skin,ink(0xd85b51),.21)
  const lip=blend(ink(0x753936),ink(0xdf7067),Math.min(1,skin[0]*1.3))
  part('head','skin',(x,y,z,group,i)=>{
    const a=Math.abs(x),p=up(x,y,z),ear=group.startsWith('ear')
    if(group.startsWith('globe')){
      if(i===22)eyes.push(p)
      const white=blend(ink(0xbbaea6),skin,.18)
      clay.of('wet',()=>clay.vertex(p,shade(white,i<15?.51:i<30?.94:.8),onHead))
      return
    }
    const lips=(1-ease((a-.012)/.014))*bump(y,.047+.0016*ease(a/.023),.006)
    const cheeks=bump(a,.043,.022)*bump(y,.078,.022)
    const nose=bump(a,0,.015)*bump(y,.08,.012)
    const orbit=bump(a,.031,.023)*bump(y,.115,.013)
    const flush=blend(skin,rose,ear?.85:Math.max(nose,cheeks))
    const colour=blend(flush,lip,lips*.75)
    const nostril=bump(a,.008,.0037)*bump(y,.0735,.0029)
    const value=1.055-.07*orbit+.15*bump(a,.031,.018)*bump(y,.103,.008)-.1*ease((.04-y)/.038)-.6*nostril
    let paint=shade(colour,z<-.034?value:.86),bone=onHead
    if(group.startsWith('eye')){
      const layer=Math.floor(i/32),upper=i%32<=16
      if(upper&&layer>=2){
        // The corners stay put. Draw the upper lid over the whole curved
        // opening, with more slack at the crease than at the lash line.
        const arc=Math.sin((i%32)*Math.PI/16)**1.48
        bone=[bones.head,gazing.lids,arc*(layer===2?.12:layer===3?.67:1)]
      }
      if(layer===4&&upper&&i%32>=2&&i%32<=13)lashes.push({p,bone})
      if(layer===5)paint=upper?shade(ink(look.browInk),.43):shade(rose,.85)
      if(layer===4&&upper)paint=shade(blend(skin,ink(look.browInk),.36),.58)
    }
    clay.vertex(p,paint,bone,0,ear?.78:nose*.42)
  })
  clay.of('hard',()=>{
    for(const {p:[x,y,z],bone} of lashes){
      const base=shade(ink(look.browInk),.44)
      const l=clay.vertex([x-.00061,y,z],base,bone),r=clay.vertex([x+.00061,y,z],base,bone)
      clay.face(r,l,clay.vertex([x+.0012*Math.sign(x),y+.0016,z-.0028],base,bone))
    }
    base+=3*lashes.length
  })
  part('brows','hair',(x,y,z,_,i)=>{
    const fade=ease((Math.abs(x)-.038)/.014)
    clay.vertex(up(x,y,z),blend(ink(look.browInk),skin,.08+.18*fade),onHead,Math.abs(x)+.004*(i%3),.12+.18*fade+.09*(i%3))
  })
  if(look.hair!=='bald')part('hair','hair',(x,y,z,group,i)=>{
    const tuck=look.hat==='beanie'?1-.12*ease((y-.134)/.043):1
    const p=up(x*tuck,y,z*tuck),colour=shade(hair,group==='roots'?.55:.89+.15*Math.sin(Math.floor(i/27)*12))
    const root:Skin=y<0?[bones.head,bones.neck,ease(-y/.1)]:onHead
    const v=clay.vertex(p,colour,root,group==='roots'?i%40*.009:i%3*.006,group==='locks'?.18:0)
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
  const jacket=look.top==='jacket'||padded
  const knit=ink(look.second),teeth=blend(knit,ink(0x838182),.64)
  const garment=(x:number,y:number,z:number,group:string,i:number)=>{
    let crease=0,hang=0
    const side=Math.sign(x),sleeve=group.startsWith('sleeve')
    let bone=upper,colour=top
    if(sleeve){
      const t=armDistance(x,y)
      const arm=armSkin(side,t)
      // The first row belongs to the stitched armhole. Ease the sleeve
      // onto the arm over the next rows, especially under the armpit.
      const along=ease((i/32+.75)/5)
      bone=i<160?[bones.torso,arm[1],along*(arm[0]===bones.torso?arm[2]:.5+.5*arm[2])]:arm
      crease=.052*sleeveFolds(t)
      if(t>.54)colour=shade(top,.64)
      const add=along*(padded?.15*(1-.5*ease((t-.50)/.04)):.07)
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
      const angle=Math.atan2(x,-z)
      crease=.061*trunkFolds(angle,y-.961)
      hang=ease((.94-y)/.28)*.55
      colour=shade(colour,1-.28*bump(y,1.25,.094)*Math.sin(angle)**4-.16*bump(y,.892,.023))
      if(group.startsWith('front')){
        const k=i%10
        crease=0
        if(k<=2)colour=shade(knit,[.86,.75,.49][k])
        else if(k===4||k===5)colour=shade(teeth,k===4?.96:.61)
        else colour=shade(top,k===3||k===6?.44:k===7?1.55:1)
      }
      if(group.startsWith('welt'))colour=shade(top,[.55,.79,.16,1.62,.92,.6][i%6])
      if(group==='slider')colour=ink(i%3===1?0xb7b4af:0x787777)
      if(group==='collar')colour=shade(top,.72)
      if(group==='lining')colour=shade(top,.58)
    }
    const sheen=group==='sweater'||sleeve||group.startsWith('welt')?1.32:1
    clay.vertex([x,y,z],shade(colour,sheen),bone,crease,hang)
  }
  part('sweater',jacket?'shell':'cloth',garment)
  if(jacket)part('facing','cloth',garment)
  part('trousers',look.bottom==='jeans'?'denim':'cloth',(x,y,z)=>{
    const side=Math.sign(x),down=.961-y
    const tuck=ease((.22-y)/.062)
    x-=tuck*.49*(x-side*.092)
    z*=1-.48*tuck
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
    clay.vertex([x,y,z],shade(bottom,.96-.18*ease((y-.76)/.15)),bone,.018+.06*bump(y,.53,.077)+.075*bump(y,.15,.07))
  })
  const gloves=look.gloves!==undefined
  part('hands',gloves?'knit':'skin',(x,y,z,group)=>{
    const side=Math.sign(x),t=armDistance(x,y)-.577
    const bone:Skin=group.startsWith('thumb')?[limb(side,'hand'),limb(side,'thumb'),ease((t-.018)/.035)]:
      group.startsWith('finger')?joint(t-.096,.029,limb(side,'hand'),limb(side,'fingers'),limb(side,'tips')):
      [limb(side,'fore'),limb(side,'hand'),ease((t+.03)/.038)]
    clay.vertex([x,y,z],gloves?ink(look.gloves!):shade(skin,.95),bone)
  })
  part('shoes','hard',(x,y,z,group,i)=>{
    const leather=ink(look.shoeInk),side=Math.sign(x)
    const lace=group.startsWith('lace'),row=Math.floor(i/18)
    const sole=blend(leather,ink(0x161717),.82)
    const colour=lace?blend(leather,ink(0xc3b499),.54):row<=4?sole:row===5?shade(leather,1.52):
      row===6||row>=21?shade(leather,.44):row===20?shade(leather,1.27):leather
    const shaft=ease((y-.096)/.064)
    clay.vertex([x,y,z],colour,shaft?[limb(side,'foot'),limb(side,'shin'),shaft]:inShoe(side,z))
  })
  if(look.scarf!==undefined){
    const scarf=ink(look.scarf)
    part('scarf','knit',(x,y,z,group,i)=>{
      const end=group==='end',row=Math.floor((i-1)/16)
      const colour=end&&(row===2||row===4)?blend(scarf,knit,.65):scarf
      const weight=end?.38*ease((y-1.355)/.07):.38
      if(end)z+=.013*ease((1.39-y)/.12)+.009*ease((1.23-y)/.096)
      clay.vertex([x,y,z],shade(colour,.97+.13*Math.sin(y*173)),[bones.torso,bones.neck,weight],.024,end?.27:0)
    })
  }
  // A spherical iris and one small reflection follow the gaze bone.
  for(const [x,y,z] of eyes)clay.of('wet',()=>{
    const side=Math.sign(x),bone:Skin=[gazing.eyes,bones.head,0]
    const disc=(cx:number,cy:number,r:number,d:number,ink0:Ink,n:number)=>{
      const put=(u:number,v:number)=>{
        const dx=cx+u-side*.00035,dy=cy+v+.00022
        const height=z+.31*side*dx+19*dx*dx+28*dy*dy-d
        return clay.vertex([x+dx,y+dy,height],shade(ink0,1-.42*ease(dy/.005)),bone)
      }
      const c=put(0,0),ring=Array.from({length:n},(_,i)=>put(r*Math.sin(2*Math.PI*i/n),r*Math.cos(2*Math.PI*i/n)))
      for(let i=0;i<n;i++)clay.face(c,ring[i],ring[(i+1)%n])
    }
    disc(0,0,.00595,.00088,shade(ink(look.iris),.74),16)
    disc(0,0,.00275,.00116,ink(0x100d0b),10)
    disc(.0015,.0012,.00103,.00149,ink(0xe5eff8),6)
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
