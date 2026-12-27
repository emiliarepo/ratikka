interface Point {x:number;y:number;z:number}
type Rails=(x:number,z:number,radius:number)=>Iterable<{a:Point;b:Point}>

/** Segments come from the same route ownership and bridge cuts as the drawn rails.
 * Keep a short stretch around the front tyre instead of scanning the network on every step. */
export class Grooves{
  private x=Infinity
  private z=Infinity
  private segments:{a:Point;b:Point}[]=[]
  constructor(private readonly rails:Rails){}
  contact(p:Point,heading:number):'groove'|'crossing'|undefined{
    const tx=Math.sin(heading),tz=-Math.cos(heading)
    const x=p.x+.54*tx,z=p.z+.54*tz
    if(Math.max(Math.abs(this.x-x),Math.abs(this.z-z))>5){
      this.x=x
      this.z=z
      this.segments=Array.from(this.rails(x,z,7))
    }
    for(const {a,b} of this.segments){
      const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)
      if(!length)continue
      const u=x-a.x,v=z-a.z,t=(u*dx+v*dz)/(length*length)
      if(t<0||t>1||Math.abs(p.y-a.y-t*(b.y-a.y))>.24)continue
      const across=Math.abs(u*dz-v*dx)/length
      if(Math.abs(across-.5)<.055)return Math.abs(tx*dz-tz*dx)<=length*.23?'groove':'crossing'
    }
  }
}
