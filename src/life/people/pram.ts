import {BufferGeometry,Color,Float32BufferAttribute,type Matrix4} from 'three'
import {dice} from './body/dice.js'
import {pi,sides,V,type Part} from './kit.js'

type Point=readonly [x:number,y:number,z:number]
type Paint=(row:number,column:number)=>number|readonly [number,number,number]

/** Rings or rows of points from one end to the other. `both` also shows the back, as a second layer, so that both sides take light.
 * `paint` makes a point lighter, darker or of another colour, and `tint` is the colour of all. */
function sheet(rows:readonly (readonly Point[])[],{both=true,paint=()=>1,tint=0xffffff}:{both?:boolean;paint?:Paint;tint?:number}={}){
  const pos=rows.flat(2),n=rows[0].length,size=pos.length/3,index:number[]=[],ink=new Color(tint)
  for(let i=1;i<rows.length;i++)for(let k=1;k<n;k++){
    const a=(i-1)*n+k-1,b=i*n+k-1
    index.push(a,b,a+1,a+1,b,b+1)
  }
  const rgb=rows.flatMap((row,i)=>row.flatMap((_,k)=>{const own=paint(i,k);return ink.toArray().map((v,c)=>v*(typeof own==='number'?own:own[c]))}))
  const g=new BufferGeometry(),twice=(list:number[])=>new Float32BufferAttribute(both?[...list,...list]:list,3)
  g.setAttribute('position',twice(pos))
  g.setAttribute('color',twice(rgb))
  g.setIndex(both?[...index,...index.map(i=>i+size).reverse()]:index)
  g.computeVertexNormals()
  // The first and the last point of a closed ring are one place.
  const {normal,position}=g.attributes
  for(let i=0;i<position.count;i+=n){
    const j=i+n-1
    if(Math.hypot(position.getX(i)-position.getX(j),position.getY(i)-position.getY(j),position.getZ(i)-position.getZ(j))>1e-5)continue
    const m=new V().fromBufferAttribute(normal,i).add(new V().fromBufferAttribute(normal,j)).normalize()
    normal.setXYZ(i,m.x,m.y,m.z);normal.setXYZ(j,m.x,m.y,m.z)
  }
  return g
}
const steps=(n:number)=>Array.from({length:n+1},(_,i)=>i/n)
const power=(v:number,k:number)=>Math.sign(v)*Math.abs(v)**k

/** Height of the rim of the cot, and the way round it from above, `r` times as large. */
const RIM=.85
const around=(n:number,y:number,r:number,grow=0):Point[]=>steps(n).map(t=>{
  const a=2*pi*t
  return [power(Math.sin(a),.7)*(.2*r+grow),y,-.92-power(Math.cos(a),.7)*(.375*r+grow)]
})
/** Half the width of the cot this far along. */
const wide=(z:number)=>.2*Math.max(0,1-Math.abs((z+.92)/.375)**(2/.7))**.35
const cot=()=>sheet([around(22,.635,.01),around(22,.645,.75),around(22,.68,.94),around(22,.76,1.01),around(22,RIM,1)],{both:false})
/** Its inside, with the mattress. */
const lining=()=>sheet([around(22,RIM,1),around(22,.795,.95),around(22,.8,.9),around(22,.8,.01)],{both:false,paint:i=>i>1?1.5:.8})
/** The rolled edge of the cot. */
const piping=()=>sheet([around(22,RIM-.012,1,.004),around(22,RIM+.004,1,.007),around(22,RIM-.01,.95)],{both:false,paint:()=>.62})
/** The hood hangs over four bows and sags between them. Its front edge has a darker band. */
const hood=()=>sheet([...steps(6),1.06].map((t,i)=>{
  const lean=1.62-1.92*t,tall=i===0?.8:i%2&&i<7?.965:1
  return steps(12).map(u=>{
    const a=pi*u,r=.3*power(Math.sin(a),.85)*tall
    return [.204*power(Math.cos(a),.8)*(i%2&&i<7?.985:1),RIM-.01+r*Math.cos(lean),-.79+r*Math.sin(lean)] as const
  })
}),{paint:i=>i===7?.55:i%2?1:.86})
/** The cover over the feet, held at the rim, with its upper edge turned up. */
const cover=()=>sheet([0,.14,.45,.8,.97,1].map((t,i)=>{
  const z=-1.288+.215*t,up=[0,.024,.045,.056,.072,.092][i]
  return steps(10).map(u=>{
    const s=1-2*u,w=wide(z)-.002
    return [-s*w,RIM-.004+up*(1-Math.abs(s)**2.6)+.004*Math.sin(9*s+7*t),z-(i===5?.012:0)] as const
  })
}),{both:false,paint:i=>i>3?.72:.94})
/** A blanket over somebody small, with the sheet turned down over its edge and tucked in at the sides. */
const blanket=()=>sheet([0,.02,.1,.2,.24,.45,.7,1].map((t,i)=>{
  const z=-.8-.33*t,roll=[-.022,.006,.013,.013,0,0,0,0][i]
  return steps(12).map(u=>{
    const s=1-2*u,body=Math.exp(-((s/.52)**2))*(.066+.012*Math.sin(pi*t))*(i===7?.55:1),arms=.014*Math.exp(-(((Math.abs(s)-.5)/.17)**2))*Math.exp(-(((t-.3)/.3)**2))
    return [s*.186,RIM-.03+.02*(1-s*s)+body+arms+roll+.0045*Math.sin(11*s+13*t+3*Math.sin(5*t))*(1-s*s),z+.012*(1-s*s)*Math.cos(7*s)] as const
  })
}),{both:false,paint:(i,k)=>i<4?1.25:(i+k)%2?1:.93})

/** A sleeping head: where it is, which way the crown and the face point, and its radius. */
const HEAD=new V(0,.915,-.748),CROWN=new V(0,.52,.854),FACE=new V(0,.854,-.52),R=.054
const onHead=(x:number,up:number,out:number)=>new V(x*R,0,0).addScaledVector(CROWN,up*R).addScaledVector(FACE,out*R).add(HEAD)
const point=(v:{x:number;y:number;z:number}):Point=>[v.x,v.y,v.z]
/** The rosy cheeks and nose of somebody asleep in the cold. */
const rosy:Paint=(i,k)=>{const glow=[4,5].includes(i)&&[1,2,10,11].includes(k)?1:i===4&&k%12===0?.6:0;return [1,1-.2*glow,1-.24*glow]}
const head=()=>sheet(steps(8).map(t=>{
  const a=pi*t,up=Math.cos(a),round=Math.sin(a)
  return steps(12).map(u=>{
    const b=-2*pi*u,front=Math.cos(b),x=Math.sin(b)*round*(.93+.1*Math.exp(-(((up+.35)/.3)**2)))
    // Round cheeks, a small chin and a high forehead.
    const cheek=.07*Math.exp(-(((up+.36)/.24)**2))*Math.exp(-(((Math.abs(x)-.45)/.25)**2)),chin=.05*Math.exp(-(((up+.8)/.16)**2))*Math.exp(-((x/.3)**2))
    return point(onHead(x,up*1.03,front*round*.96+Math.max(0,front)*(cheek+chin)))
  })
}),{both:false,paint:rosy})
/** A knitted cap from the back of the head to a rolled edge round the face. */
const cap=()=>sheet([0,.25,.5,.76,.78,.93,.96].map((t,i)=>{
  const a=pi*.72*t,r=[1.09,1.09,1.09,1.09,1.19,1.19,.9][i]
  return steps(14).map(u=>{
    const b=-2*pi*u,low=Math.max(0,-Math.cos(b))
    return point(onHead(Math.sin(b)*Math.sin(a)*r,Math.cos(b)*Math.sin(a)*r*(1-.08*low)+.06,-Math.cos(a)*r))
  })
}),{both:false,tint:0xe9e2d2,paint:(i,k)=>(k%2?1:.9)*(i===3?.75:1)})

const inks=[0x3f566b,0x5c7362,0x8a4f5a,0x3b5a78,0x8a7a62,0x6d7378]
const black=0x24272a,alloy=0xa9aeb0

export type Wheel=ReturnType<Part>
/** A pram with somebody asleep in it, in the frame of whoever pushes it. */
export function prams(part:Part,wheel:Wheel){
  const frame=part(6,({rod,box,add,ball})=>{
    for(const s of sides){
      rod(alloy,new V(s*.225,.93,-.5),new V(s*.225,.17,-1.25),.0115,.0115,6)
      rod(alloy,new V(s*.215,1,-.43),new V(s*.225,.93,-.5),.0115,.0115,6)
      rod(alloy,new V(s*.225,.17,-.74),new V(s*.225,.72,-.98),.0115,.0115,6)
      rod(black,new V(s*.212,.53,-.897),new V(s*.24,.53,-.897),.02,.02,8)
      box(black,s*.216,.73,-.985,.022,.075,.09)
      rod(black,new V(s*.19,.647,-.68),new V(s*.19,.647,-1.16),.012,.012,6)
    }
    rod(black,new V(-.235,1.002,-.43),new V(.235,1.002,-.43),.0175,.0175,8)
    for(const z of [-.74,-1.25])rod(alloy,new V(-.27,.17,z),new V(.27,.17,z),.011,.011,6)
    // A cloth basket between the wheels, with a folded blanket and a bag in it.
    const ring=(y:number,r:number)=>steps(14).map((t):Point=>{const a=2*pi*t;return [power(Math.sin(a),.6)*.212*r,y,-.99-power(Math.cos(a),.6)*.235*r]})
    add(sheet([ring(.375,1),ring(.29,.96),ring(.235,.84),ring(.232,.01)],{tint:0x2c2f33,paint:i=>i?1:.6}))
    box(0xa08b6c,-.03,.33,-1.04,.27,.075,.22,.03,.12,.02)
    // The pillow.
    ball(0xf3efe6,0,.862,-.7,.15,.05,.115)
    add(cap())
    ball(0xe9e2d2,...point(onHead(0,1.2,-.35)),.017,.017,.017)
  })
  const body=part(6,({add})=>{for(const g of [cot(),lining(),piping(),hood(),cover()])add(g)})
  const baby=part(6,({add,ball,rod})=>{
    add(head())
    ball(0xffe2d8,...point(onHead(0,-.12,1.01)),.0078,.0075,.0085)
    for(const s of sides){
      // Closed lids, which bend down.
      const lid=[[.17,.05,.97],[.3,-.01,.955],[.43,.045,.88]].map(([x,up,out])=>onHead(s*x,up,out))
      for(const i of [0,1])rod(0x5b3a2f,lid[i],lid[i+1],.0011,.0011,3)
      rod(0xc99a80,onHead(s*.19,.3,.97),onHead(s*.44,.3,.87),.0012,.0009,3)
    }
    rod(0xcb8379,onHead(-.15,-.47,.94),onHead(.15,-.47,.94),.0028,.0028,4)
    // A fist on the blanket.
    ball(0xffeee8,.052,.921,-.822,.0165,.0135,.018)
  })
  const warm=part(6,({add})=>add(blanket()))
  return (base:Matrix4,id:number,distance:number,skin:number,far:boolean)=>{
    const d=dice(id,5),ink=inks[Math.floor(d()*inks.length)]
    frame(base);body(base,ink)
    if(!far)baby(base,skin)
    warm(base,[0xe9dfc8,0xbfd0d6,0xe3c1b4,0xcdd6b8][Math.floor(d()*4)])
    for(const z of [-.74,-1.25])for(const s of sides)wheel(base,undefined,s*.275,.15,z,-distance/.15,0,0,.3,.15,.15)
  }
}
