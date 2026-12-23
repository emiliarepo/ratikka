import {xyz,type Batch,type Ink,type LinePose,type Vertex} from '../../render/mesh.js'

/** Half the width of a person. */
const BODY=.2
/** People step over what ends below their knees, and walk under what begins above their head. */
const KNEE=.3,HEAD=1.7

/** A drawn block seen from above, with its middle height at both ends. */
interface Block {x:number,z:number,tx:number,tz:number,half:number,side:number,from:number,to:number,up:number}

/** Draws on a batch, and stops people at what it drew. Whoever draws a wall, a post or a fence here
 * writes no collision for it, so the two cannot differ. */
export class DrawnSolids {
  private readonly blocks:Block[]=[]
  constructor(private readonly batch:Batch){}
  axis(p:LinePose,x:number,y:number,z:number,width:number,height:number,depth:number,color:Ink){
    this.batch.axis(p,x,y,z,width,height,depth,color)
    const [u,h,v]=xyz(p,x,y,z)
    this.blocks.push({x:u,z:v,tx:p.tx,tz:p.tz,half:depth/2,side:width/2,from:h,to:h,up:height/2})
  }
  beam(a:Vertex,b:Vertex,w:number,h:number,color:Ink){
    this.batch.beam(a,b,w,h,color)
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),x=(a[0]+b[0])/2,z=(a[2]+b[2])/2
    if(l<w){
      const y=(a[1]+b[1])/2
      this.blocks.push({x,z,tx:1,tz:0,half:(l+w)/2,side:(l+w)/2,from:y,to:y,up:Math.abs(b[1]-a[1])/2})
    }else this.blocks.push({x,z,tx:dx/l,tz:dz/l,half:l/2,side:w/2,from:a[1],to:b[1],up:h/2*Math.hypot(1,(b[1]-a[1])/l)})
  }
  post(a:Vertex,r:number,height:number,color:Ink,topR=r,n=8){
    this.batch.post(a,r,height,color,topR,n)
    const y=a[1]+height/2,side=Math.max(r,topR)
    this.blocks.push({x:a[0],z:a[2],tx:1,tz:0,half:side,side,from:y,to:y,up:height/2})
  }
  /** Whether a person with their feet at this height would stand in something. */
  meets(x:number,z:number,y:number){
    return this.blocks.some(b=>{
      const dx=x-b.x,dz=z-b.z,s=dx*b.tx+dz*b.tz
      if(Math.abs(s)>=b.half+BODY||Math.abs(dz*b.tx-dx*b.tz)>=b.side+BODY)return false
      const t=Math.max(0,Math.min(1,.5+s/(2*b.half||1))),h=b.from+t*(b.to-b.from)
      return h+b.up>y+KNEE&&h-b.up<y+HEAD
    })
  }
  /** Whether a step goes into something. A person who already stands in it can always leave. */
  stops([x,y,z]:Vertex,u:number,v:number){return this.meets(u,v,y)&&!this.meets(x,z,y)}
}
