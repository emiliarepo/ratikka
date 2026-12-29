import {BufferGeometry,Float32BufferAttribute,type Matrix4} from 'three'
import type {Look} from './body/look.js'
import {seed,V,type Part} from './kit.js'

const inks=[0x1b1d22,0x1b1d22,0x1b1d22,0x222b3d,0x222b3d,0x5a1f26,0x2f4338,0x59626b,0xc3a23d,0x9c3d4f]
/** Who carries an umbrella. Nobody opens one over a child, a raincoat or a costume. */
export const umbrellaOf=(id:number,{age,top,hat,suit}:Look)=>age>15&&top!=='raincoat'&&top!=='work'&&hat!=='hood'&&!suit&&seed(id+3067)%100<58

const RIBS=8,HANDLE=.69
/** Cloth between eight ribs, seen from above and from below. */
function canopy(){
  const at:number[]=[],index:number[]=[],rows=[[.02,.17],[.27,.135],[.42,.06],[.5,-.03]]
  for(const [j,[r,y]] of rows.entries())for(let i=0;i<RIBS*2;i++){
    // The hem hangs lower at the ribs than between them.
    const a=i*Math.PI/RIBS,sag=i%2*j/3
    at.push(r*(1-.045*sag)*Math.sin(a),y+.018*sag,r*(1-.045*sag)*Math.cos(a))
  }
  const n=RIBS*2,points=at.length/3
  for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
    const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n,c=a+n,d=b+n
    index.push(a,c,b,b,c,d)
    // The other side has corners of its own. Daylight comes through the cloth, less at the ribs.
    index.push(points+a,points+b,points+c,points+b,points+d,points+c)
  }
  at.push(...at)
  const g=new BufferGeometry(),tone=at.map((_,i)=>i<points*3?1:Math.floor(i/3)%2?.72:.4)
  g.setAttribute('position',new Float32BufferAttribute(at,3))
  g.setAttribute('color',new Float32BufferAttribute(tone,3))
  g.setIndex(index)
  g.computeVertexNormals()
  // So it is lit from above, like the side that it is the back of.
  const normal=g.getAttribute('normal')
  for(let i=0;i<points;i++)normal.setXYZ(points+i,normal.getX(i),normal.getY(i),normal.getZ(i))
  return g
}
export function umbrellas(part:Part){
  const cloth=part(16,({add})=>add(canopy()))
  const shaft=part(16,({rod})=>{
    rod(0x2a2c30,new V(0,-.13,0),new V(0,-.02,0),.013,.013,6)
    rod(0x8b9196,new V(0,-.02,0),new V(0,HANDLE+.2,0),.0045,.0045,5)
  })
  /** `hand` is where the right palm is, in metres in the person's frame. */
  return (base:Matrix4,id:number,[x,y,z]:readonly [number,number,number],open:number)=>{
    // The shaft leans back towards the shoulder and in over the head.
    const lot=seed(id+3067),lean=.03+.016*((lot>>>8)%8),side=.15,wide=.12+.88*open
    shaft(base,undefined,x,y,z,lean,0,side)
    cloth(base,inks[(lot>>>12)%inks.length],x-Math.sin(side)*HANDLE,y+Math.cos(side)*Math.cos(lean)*HANDLE,z+Math.cos(side)*Math.sin(lean)*HANDLE,
      lean,0,side,wide,1.9-.9*open,wide)
  }
}
