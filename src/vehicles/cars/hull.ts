import * as T from 'three'
import type {Coachwork} from './coachwork.js'

// Light instanced bodies for every vehicle past the few detailed ones.
// White surfaces take the paint of the car. The front faces -z.
export type P=readonly [number,number,number]
export const white=0xffffff,rubber=0x15171b,chassis=0x23262b,grey=0x8d9498
/** As dark as a window of a round body looks behind its glass. */
export const glass=0x151c22

export class Hull {
  readonly p:number[]=[]
  readonly n:number[]=[]
  readonly c:number[]=[]
  private ink=new T.Color()
  face(points:readonly P[],color:number){
    // From all its corners: the first three can lie almost in one line, and would tilt the whole side.
    let x=0,y=0,z=0
    points.forEach((a,i)=>{
      const b=points[(i+1)%points.length]
      x+=(a[1]-b[1])*(a[2]+b[2]);y+=(a[2]-b[2])*(a[0]+b[0]);z+=(a[0]-b[0])*(a[1]+b[1])
    })
    // A nose and a tail bulge, so that they show the street. A flat one that leans back would show nothing but sky.
    if(Math.abs(y)<.4*Math.abs(z))y=0
    const d=Math.hypot(x,y,z)||1
    this.ink.set(color)
    for(let i=2;i<points.length;i++)for(const q of [points[0],points[i-1],points[i]]){
      this.p.push(...q);this.n.push(x/d,y/d,z/d);this.c.push(this.ink.r,this.ink.g,this.ink.b)
    }
  }
  // A side view, given as z, y and half width, clockwise from the front
  // bumper up over the roof to the rear, extruded across the vehicle.
  side(row:readonly P[],color:number,colors:readonly (number|undefined)[]=[]){
    this.face(row.map(([z,y,w])=>[-w,y,z] as const).reverse(),color)
    this.face(row.map(([z,y,w])=>[w,y,z] as const),color)
    for(let i=1;i<row.length;i++){
      const [z,y,w]=row[i-1],[Z,Y,W]=row[i]
      this.face([[w,y,z],[-w,y,z],[-W,Y,Z],[W,Y,Z]],colors[i-1]??color)
    }
  }
  box(z0:number,z1:number,y0:number,y1:number,w:number,color:number){
    this.side([[z0,y0,w],[z0,y1,w],[z1,y1,w],[z1,y0,w]],color)
  }
  wheel(z:number,w:number,r:number){
    for(const s of [-1,1]){
      const rim:P[]=[]
      for(let i=0;i<8;i++)rim.push([s*w,r+r*Math.sin(i*Math.PI/4+.39),z-s*r*Math.cos(i*Math.PI/4+.39)])
      this.face(rim,rubber)
      this.face(rim.map(([x,y,q])=>[x+s*.008,r+(y-r)*.55,z+(q-z)*.55]),grey)
    }
  }
  // The dark road under a vehicle, which stands in for its shadow.
  ground(z:number,w:number,a=-z){this.face([[w,.05,a],[-w,.05,a],[-w,.05,z],[w,.05,z]],0x0b0c0e)}
  geometry(){
    const g=new T.BufferGeometry()
    for(const [name,row] of [['position',this.p],['normal',this.n],['color',this.c]] as const)
      g.setAttribute(name,new T.Float32BufferAttribute(row,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(this.p.length/3*2).fill(-1),2))
    return g
  }
}

/** A car of some 150 triangles, or of 40 without wheels and trim. */
export function lightCar({l,w,belt,roof,foot,front,back,tail,taxi,van}:Pick<Coachwork,'l'|'w'|'belt'|'roof'|'foot'|'front'|'back'|'tail'|'taxi'|'van'>,near:boolean,window=glass,ground=true){
  const h=new Hull(),top=w-(van?.135:.2)
  h.side([[-l+.05,.2,w-.08],[-l,.42,w-.05],[-l+.06,.68,w-.02],[foot,belt,w-.02],[tail,belt,w-.02],[l-.05,belt-.06,w-.04],[l,.42,w-.05],[l-.05,.2,w-.08]],white)
  h.side([[foot,belt-.01,w-.07],[front,roof-.05,top],[back,roof-.05,top],[tail,belt-.01,w-.07]],van?white:window,[window,white,van?white:window])
  if(van)for(const s of [-1,1]){
    const x=s*(w-.055),u=s*(top+.015)
    h.face([[x,belt,foot+.09],[x,belt,.04],[u,roof-.09,.04],[u,roof-.09,front+.08]],window)
    const row=(t:number):P[]=>[.08,top-.12].map(q=>[s*q,belt+(roof-.05-belt)*t,tail+(back-tail)*t+.012])
    h.face([...row(.25),...row(.75).reverse()],window)
  }
  if(taxi)h.box(.09,.23,roof-.045,roof+.077,.18,0xffbd30)
  if(!near)return h.geometry()
  h.side([[front-.03,roof-.07,top+.02],[front+.12,roof,top-.06],[back-.1,roof,top-.06],[back+.03,roof-.07,top+.02]],white)
  for(const z of [-l*.63,l*.61])h.wheel(z,w+.005,.32)
  for(const z of [front+.62,back-.12])for(const s of [-1,1])
    h.face([[s*(w-.055),belt,z-.05*s],[s*(w-.055),belt,z+.05*s],[s*(top+.015),roof-.06,z+.04*s],[s*(top+.015),roof-.06,z-.04*s]],white)
  h.box(-l-.015,-l+.1,.3,.46,w*.63,rubber)
  h.box(-l-.03,-l,.49,.59,.24,0xe9ebe5)
  h.box(foot-.03,foot+.1,belt-.02,belt+.06,w-.16,rubber)
  // What shows of the round body from far away: the dark lower edge, the tyres seen from behind and in front, and the number plates.
  h.box(l-.1,l+.015,.26,.41,w*.66,rubber)
  for(const z of [-l*.63,l*.61])for(const s of [-1,1])for(const d of [-1,1]){
    const x=s*(w-.11),k=d*.11
    h.face([[x-k,.02,z+d*.2],[x+k,.02,z+d*.2],[x+k,.34,z+d*.3],[x-k,.34,z+d*.3]],rubber)
  }
  h.box(l,l+.03,.58,.68,.24,0xe9ebe5)
  if(ground)h.ground(l,w)
  return h.geometry()
}
