// "Ananas": 2282, made in 2025 from Valmet tram 82. The middle section is gone
// and the rear has a cab of its own.
import * as T from 'three'
import {batch,type Batch} from '../artic/geometry.js'
import {collector} from '../artic/running.js'
import {sides,valmetSpec} from '../valmet/index.js'
import {pane} from '../valmet/panels.js'
import {joint,truck} from '../valmet/running.js'
import {black,dark,driver,steel,type Build} from './parts.js'

type Triple=T.Vector3Tuple
const YELLOW=0xe8a719,FILM=0xc99a35
// Greens and creams of the passenger livery.
const old=new Set([0x007245,0xffd264,0x005031,0x007446,0x075737,0xd69e3b])

/** The tram's own walls in the new paint, with film over the side windows. */
function repaint(b:Batch):Batch{
  const paint=(color:number)=>old.has(color)?YELLOW:color===0x003522?0x9a6d12:color===0x11613f?0xc08a16:color
  return {...b,
    box:(color,...rest)=>b.box(paint(color),...rest),
    rod:(color,...rest)=>b.rod(paint(color),...rest),
    strip(color,lower,upper,type,uv){
      // No destination or number is left on the sides.
      if(type==='print')return
      // Windows lie flush with the wall and door panes behind it.
      if(type==='glass'&&Math.abs(lower[0][0])===1.15)b.strip(FILM,lower,upper)
      else b.strip(paint(color),lower,upper,type,uv)
    },
  }
}

function cab(b:Batch,t:number,low:boolean){
  const edge=t<0?4.18:4.33,face=.99
  const front=(y:number)=>t*(4.9-Math.max(0,y-1.7)*.13)
  const row=(y:number,scale=1):Triple[]=>[[-1.15*scale,y,t*edge],[-face*scale,y,front(y)],[face*scale,y,front(y)],[1.15*scale,y,t*edge]]
  b.strip(YELLOW,row(.64),row(1.7))
  b.strip(YELLOW,row(1.7),row(1.76))
  b.strip(YELLOW,row(3.02),row(3.2))
  b.strip(YELLOW,row(3.2),row(3.29,.95))
  const lid=row(3.29,.95)
  b.strip(YELLOW,lid,lid.map(([x,y])=>[x,y,t*(edge-.05)]))
  // One screen fills the whole front. The corner posts have none.
  pane(b,(u,y)=>[t*u,y,front(y)],face*2,1.74,3.04,low,.03,.13,YELLOW)
  for(const s of [-1,1]){
    b.strip(YELLOW,[[s*1.15,1.7,t*edge],[s*1.15,3.05,t*edge]],[[s*face,1.7,front(1.7)],[s*face,3.05,front(3.05)]])
    b.box(black,s*.93,1.64,t*5,.27,.2,.2)
    b.box(0xfff4d8,s*.93,1.64,t*5.105,.22,.15,.02,t<0?'head':'tail')
    b.box(0xeef2ea,s*.8,1.02,t*4.915,.05,.26,.03,t<0?'head':'tail')
    b.box(0xff2a1e,s*1.08,1.24,t*4.62,.08,.13,.12,t<0?'tail':'head')
    if(!low){
      b.box(0x7d5a10,s*.42,1.05,t*4.906,.014,.24,.012)
      b.rod(black,[s*.86,3.1,t*4.6],[s*.86,3.38,t*4.6],.02)
    }
  }
  // Green plate below the screen, then wiper and coupler frame.
  b.box(0x1c5a2c,0,1.6,t*4.915,.27,.2,.03)
  if(!low)b.rod(black,[0,1.7,t*4.96],[.52,2.32,front(2.32)+t*.04],.016)
  b.box(dark,0,.62,t*4.62,1.6,.24,.6)
  b.box(black,0,.6,t*5.12,.16,.7,.12)
  for(const y of [.3,.52])b.box(black,0,y,t*5.16,.98,.07,.1)
  for(const s of [-1,1])b.box(black,s*.46,.4,t*5.14,.08,.36,.14)
  // The bar on the roof carries the work lamps.
  b.rod(YELLOW,[-.86,3.4,t*4.55],[.86,3.4,t*4.55],.03)
  for(const x of [-.62,.62])b.box(0xfff4d8,x,3.46,t*4.62,.15,.11,.08,t<0?'head':'tail')
}

export const ananas:Build=(k)=>{
  const group=new T.Group(),{low,materials}=k
  group.name='Ananas 2282'
  const sections=[0,2].map((i,n)=>{
    const t=n?1:-1,section={length:valmetSpec.lengths[i],group:new T.Group()}
    section.group.position.z=t*section.length/2
    group.add(section.group)
    const own=batch(section.group,materials),b=repaint(own)
    sides(b,section,i,materials,low)
    cab(own,t,low)
    // Tank and pump for the wire. The saloon behind the film stays dark.
    own.box(0x20262a,0,1.9,-t*.6,1.9,1.9,6.2)
    if(!low){
      own.rod(0xdfe5e2,[-.5,3.62,t*2.4],[.5,3.62,t*2.4],.17,'paint',14)
      for(const s of [-1,1])for(const z of [-3,-1,1,3])own.box(0xffa22b,s*1.158,.72,z,.014,.04,.09,'glow')
    }
    own.finish()
    return section
  })
  const [a,b]=sections
  const crew=low?[]:sections.map((section,n)=>{
    const g=new T.Group(),person=batch(g,materials)
    driver(person,0,1.55,0)
    person.finish()
    g.position.z=(n?1:-1)*4
    g.rotation.y=n?Math.PI:0
    section.group.add(g)
    return g
  })
  k.beacons(a.group,[[0,3.42,-4.55]])
  k.beacons(b.group,[[0,3.42,4.55]])
  const {z}=valmetSpec.collector,raise=collector(a.group,materials,z,false)
  // The strip behind the contact shoe wets the wire.
  const strip=new T.Group(),s=batch(strip,materials)
  s.box(0xc84a1e,0,-.2,.42,1.15,.06,.09)
  for(const x of [-.4,.4])s.rod(steel,[x,-.2,.42],[x,-.16,0],.018)
  s.finish()
  a.group.add(strip)
  const trucks=[truck(a.group,materials,-1.37,low),truck(a.group,materials,5.03,low),truck(b.group,materials,1.37,low)]
  return {group,sections,
    trucks:trucks.map((group,i)=>({group,section:i===2?1:0,at:6.4*(1-i)})),
    bend:joint(a,b,materials,low),
    turn(flip){crew.forEach((g,i)=>{g.visible=flip===(i===1)})},
    collector:{z,raise(height){raise(height);strip.position.set(0,height,z)}}}
}
