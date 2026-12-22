import {Batch, type Ink, type Point, type LinePose} from '../../../render/mesh.js'

// EPSG:3879 offsets from 25496700, 6672800. East, north, pavement N2000.
// Local x increases to the right of a viewer on the street.
export type Corner=readonly [east:number,north:number,ground:number]
export const site:Corner[]=[
  [123.46,7.81,5.87],[120.3,75.08,4.4],[77.61,73.13,4.72],
  [59.49,67.15,5],[32.09,47.09,6.32],[36.49,38.73,6.76],
  [71.37,-7.99,6.93],[89.18,5.34,6.68],[94.86,6.36,6.58]
]
export const brick=0x9b6555,clay=0x87554a,shade=0x573a34,stone=0x978275,
  bronze=0x473b32,brass=0xc99a58,copper=0x4b756e,ink=0x252731,ivory=0xfff1cc

export class Wall {
  readonly pose:LinePose
  readonly length:number
  constructor(readonly shell:Batch,readonly glow:Batch,readonly a:Corner,readonly b:Corner){
    const dx=b[0]-a[0],dz=a[1]-b[1]
    this.length=Math.hypot(dx,dz)
    this.pose={x:a[0]-300,y:0,z:200-a[1],tx:-dz/this.length,tz:dx/this.length}
  }
  point(x:number,y:number,d:number):Point{
    const p=this.pose
    return [p.x+p.tz*x+p.tx*d,y,p.z-p.tx*x+p.tz*d]
  }
  ground(x:number){return this.a[2]+(this.b[2]-this.a[2])*x/this.length}
  panel(x:number,w:number,y:number,h:number,d:number,color:Ink,batch=this.shell){
    const l=x-w/2,r=x+w/2
    batch.quad(this.point(l,y,d),this.point(r,y,d),this.point(r,h,d),this.point(l,h,d),color)
  }
  box(x:number,w:number,y:number,h:number,d:number,back:number,color:Ink,batch=this.shell){
    batch.axis(this.pose,-x,(h+y)/2,(d+back)/2,w,h-y,d-back,color)
  }
  // Mitred return on an open-fronted display or window recess.
  jamb(x:number,y:number,h:number,d:number,back:number,color:Ink){
    this.shell.quad(this.point(x,y,d),this.point(x,y,back),this.point(x,h,back),this.point(x,h,d),color)
  }
}
