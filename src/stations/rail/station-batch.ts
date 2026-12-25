import {Color} from 'three'
import type {Lamp} from '../../render/optics/lamps.js'
import {Batch,lerp3,xyz,type Ink,type LinePose,type Point,type Vertex} from '../../render/mesh.js'
import {DrawnSolids} from '../../town/ground/drawn-solids.js'

/** Draw a fitting in this colour to make it glow and light the floor at night. */
export const glowing=new Color(0xfff4da)
// Metres between the lamps along one glowing, and between tubes that share a lamp.
const STEP=8,SHARED=6.5

/** Station geometry, with its light fittings kept apart from the painted parts. */
export class StationBatch extends Batch {
  readonly glow=new Batch()
  /** What people walk on outside. It is paved like the platforms. */
  readonly floor=new Batch()
  readonly lamps:Lamp[]=[]
  /** Draw here what people walk around: the drawing is also what stops them. */
  readonly solid=new DrawnSolids(this)
  /** Where the station's own seats stand. Its platform then gets no shared benches. */
  readonly seats:Point[]=[]
  /** Where name boards hang. Departure boards keep away from them. */
  readonly names:Point[]=[]
  lamp(at:Point,reach:number,power:number){
    const [x,y,z]=at
    if(this.lamps.some(l=>Math.hypot(l[0]-x,(l[1]-y)*1.6,l[2]-z)<SHARED))return
    this.lamps.push([x,y,z,reach,power,1,.9,.74])
  }
  private row(a:Vertex,b:Vertex){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),n=Math.max(1,Math.round(length/STEP))
    for(let i=0;i<n;i++){
      const [x,y,z]=lerp3(a,b,(i+.5)/n)
      this.lamp([x,y-.12,z],9.5,42)
    }
  }
  axis(p:LinePose,x:number,y:number,z:number,width:number,height:number,depth:number,color:Ink){
    if(color!==glowing){super.axis(p,x,y,z,width,height,depth,color);return}
    this.glow.axis(p,x,y,z,width,height,depth,color)
    if(width>depth)this.row(xyz(p,x-width/2,y,z),xyz(p,x+width/2,y,z))
    else this.row(xyz(p,x,y,z-depth/2),xyz(p,x,y,z+depth/2))
  }
  beam(a:Vertex,b:Vertex,w:number,h:number,color:Ink){
    if(color!==glowing){super.beam(a,b,w,h,color);return}
    this.glow.beam(a,b,w,h,color)
    this.row(a,b)
  }
  post(a:Vertex,r:number,height:number,color:Ink,topR=r,n=8){
    if(color!==glowing){super.post(a,r,height,color,topR,n);return}
    this.glow.post(a,r,height,color,topR,n)
    this.lamp([a[0],a[1],a[2]],11,50)
  }
}
