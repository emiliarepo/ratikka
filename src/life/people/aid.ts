import {BufferGeometry,Float32BufferAttribute,Matrix4} from 'three'
import {dice} from './body/dice.js'
import {ageOf} from './body/look.js'
import {mannerOf} from './body/manner.js'
import {pi,sides,transform,V,type Part} from './kit.js'

/** What somebody walks with, or sits in. */
export type Aid='stick'|'pram'|'chair'
/** Most people have none. Wheels only suit those whose whole way is flat ground. */
export function aidOf(id:number,wheels:boolean):Aid|undefined{
  const age=ageOf(id),roll=dice(id,4)()
  if(age>=72)return roll<.4?'stick':undefined
  if(!wheels)return
  if(roll>.986)return 'chair'
  if(age>=23&&age<46&&roll<.07)return 'pram'
}
/** The first of many ids that belongs to somebody with this pram or wheelchair. */
export function owner(aid:'pram'|'chair',from:number){
  let id=from
  while(aidOf(id,true)!==aid)id++
  return id
}
/** How fast somebody walks next to an ordinary adult. */
export const paceOf=(id:number)=>{const age=ageOf(id);return (age>=72?.78:age>=64?.9:age<10?.9:1)*mannerOf(id,age).pace}

/** Metres from the person to the handle of a pram, and its height. */
export const HANDLE=[.17,1.0,-.44] as const
/** The hand rim of a wheelchair: how far out, the height of the hub, how far back, and its radius. */
export const RIM=[.285,.305,.02,.265] as const

/** An open tub or hood: rings of points from one end to the other, seen from both sides. */
function sheet(rings:readonly (readonly [number,number,number])[][]){
  const pos=rings.flat(2),n=rings[0].length,index:number[]=[]
  for(let i=1;i<rings.length;i++)for(let k=1;k<n;k++){
    const a=(i-1)*n+k-1,b=i*n+k-1
    index.push(a,b,a+1,a+1,b,b+1)
  }
  // The inside is a second layer, so that both sides take light.
  const back=index.map(i=>i+pos.length/3).reverse(),g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([...pos,...pos],3))
  g.setIndex([...index,...back])
  g.computeVertexNormals()
  return g
}
const steps=(n:number)=>Array.from({length:n+1},(_,i)=>i/n)
const shell=()=>sheet(steps(6).map(t=>{
  const z=-.56-.7*t,round=Math.sqrt(Math.max(.04,1-(2*t-1)**4))
  return steps(8).map(u=>{const a=Math.PI*u;return [.215*Math.cos(a)*(.75+.25*round),.84-.23*Math.sin(a)*round,z] as const})
}))
const hood=()=>sheet(steps(5).map(t=>{
  // Folds from the back of the cot up and over the pillow
  const lean=1.75-1.75*t
  return steps(8).map(u=>{const a=Math.PI*u,r=.31*Math.sin(a);return [.215*Math.cos(a),.84+r*Math.cos(lean-.25)*(t<.02?.35:1),-.8+r*Math.sin(lean-.25)] as const})
}))

const inks=[0x3f566b,0x5c7362,0x8a4f5a,0x3b5a78,0x8a7a62,0x6d7378]
const black=0x24272a,alloy=0xa9aeb0

export function aids(part:Part){
  const stick=part(12,({rod})=>{
    // One metre from the tip up to the hand, scaled to its owner.
    rod(undefined,new V(0,.03,0),new V(0,.98,0),.0105,.0125,8)
    rod(black,new V(0,0,0),new V(0,.045,0),.016,.013,8)
    rod(0x33261d,new V(0,.985,.045),new V(0,1,-.075),.0145,.0125,8)
  })
  const wheel=part(24,({tube,rod})=>{
    // Radius one, turned about the axle.
    tube(black,0,0,0,.93,.07,22)
    for(let i=0;i<7;i++){const a=i*2*pi/7;rod(alloy,new V(),new V(0,.9*Math.sin(a),.9*Math.cos(a)),.022,.022,3)}
    rod(black,new V(-.12,0,0),new V(.12,0,0),.13)
  })
  const pram=part(6,({rod,add,ball})=>{
    for(const s of sides){
      rod(alloy,new V(s*.235,.99,-.44),new V(s*.225,.17,-1.25),.0115)
      rod(alloy,new V(s*.225,.17,-.74),new V(s*.225,.72,-.98),.0115)
      rod(alloy,new V(s*.225,.6,-.79),new V(s*.225,.6,-1.05),.0115)
    }
    rod(black,new V(-.245,1,-.43),new V(.245,1,-.43),.017)
    for(const z of [-.74,-1.25])rod(alloy,new V(-.27,.17,z),new V(.27,.17,z),.011)
    // The sling hangs from a hoop strapped to the crossed stays.
    const hoop=steps(16).map(t=>new V(.208*Math.sin(2*pi*t),.375,-.99+.233*Math.cos(2*pi*t)))
    for(let i=1;i<hoop.length;i++)rod(black,hoop[i-1],hoop[i],.007,.007,4)
    for(const s of sides)for(const z of [-.83,-1.05]){
      rod(black,new V(s*Math.sqrt(1-((z+.99)/.233)**2)*.208,.375,z),new V(s*.225,.375,z),.012)
    }
    add(sheet([0,.72,.91,1].map(r=>hoop.map(v=>
      [v.x*r,.235+.14*r**7,-.99+(v.z+.99)*r] as const))),0x2c2f33,0,0,0)
    // Pillow and somebody small under the hood
    ball(0xf3efe6,0,.86,-.72,.15,.055,.11)
    ball(0xf0ead8,0,.91,-.735,.068,.066,.068)
  })
  const cot=part(6,({add,rod})=>{
    // Body of the pram and the open hood, in the colour of its cloth
    for(const s of sides)rod(undefined,new V(s*.2,.7,-.62),new V(s*.2,.7,-1.22),.011)
    add(shell(),undefined,0,0,0)
    add(hood(),undefined,0,0,0)
  })
  const baby=part(6,({ball})=>ball(undefined,0,.905,-.775,.054,.054,.045))
  const blanket=part(6,({box,ball})=>{
    ball(undefined,0,.83,-1.0,.175,.075,.24)
    box(undefined,0,.835,-1.0,.31,.05,.4)
  })
  const chair=part(4,({rod,box,ball})=>{
    // Seat and back
    box(0x2a2d31,0,.468,-.13,.39,.045,.42)
    box(0x2a2d31,0,.66,.125,.37,.34,.035,.13)
    for(const s of sides){
      rod(undefined,new V(s*.2,.45,-.36),new V(s*.2,.45,.1),.014)
      rod(undefined,new V(s*.2,.45,.09),new V(s*.2,.86,.165),.014)
      rod(black,new V(s*.2,.865,.16),new V(s*.2,.865,.26),.017)
      rod(undefined,new V(s*.2,.45,-.36),new V(s*.16,.08,-.47),.014)
      rod(undefined,new V(s*.2,.45,.02),new V(s*.2,.305,.02),.014)
      rod(undefined,new V(s*.2,.4,-.26),new V(s*.2,.16,-.3),.012)
      box(black,s*.236,.545,-.05,.012,.16,.34)
      ball(alloy,s*.2,.16,-.3,.022,.03,.022)
    }
    rod(alloy,new V(-.24,.305,.02),new V(.24,.305,.02),.016)
    box(black,0,.075,-.54,.34,.014,.2,.12)
  })
  const at=new Matrix4(),up=new V()
  return {
    /** From the tip on the floor to the hand, in metres in the person's frame. */
    stick(base:Matrix4,id:number,tip:readonly [number,number,number],hand:readonly [number,number,number]){
      up.set(hand[0]-tip[0],hand[1]-tip[1],hand[2]-tip[2])
      const long=up.length()
      transform(null,tip[0],tip[1],tip[2],Math.atan2(up.z,up.y),0,-Math.asin(up.x/long),1,long,1,at)
      stick(at.premultiply(base),[0x4a3424,0x2a2a2c,0x7a5535,0x8b8f92][Math.floor(dice(id,5)()*4)])
    },
    pram(base:Matrix4,id:number,distance:number,skin:number){
      const d=dice(id,5),ink=inks[Math.floor(d()*inks.length)]
      pram(base);cot(base,ink);baby(base,skin)
      blanket(base,[0xe9dfc8,0xbfd0d6,0xe3c1b4,0xcdd6b8][Math.floor(d()*4)])
      for(const z of [-.74,-1.25])for(const s of sides)wheel(base,undefined,s*.275,.15,z,-distance/.15,0,0,.3,.15,.15)
    },
    chair(base:Matrix4,id:number,distance:number){
      chair(base,[0x31373d,0x8c2f35,0x2f5478,0x9aa0a3][Math.floor(dice(id,5)()*4)])
      for(const s of sides){
        // The top of the wheels leans in a little.
        wheel(base,undefined,s*.262,.305,.02,-distance/.305,0,s*.05,.16,.305,.305)
        wheel(base,undefined,s*.2,.07,-.3,-distance/.07,0,0,.24,.07,.07)
      }
    },
  }
}
