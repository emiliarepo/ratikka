interface Actor {id:number;x:number;y:number;z:number;yaw:number;speed:number;aboard?:boolean}
interface Spot {x:number;y:number;z:number;yaw:number;speed:number;seen:number}

const turn=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))

/** Even motion for actors that are updated in every second frame. The update
 * draws them halfway from their last pose, and the frame after it moves the same
 * instances the rest of the way. Nobody overshoots, so whoever stops, stops.
 *
 * People inside a tram must stay with it, and the tram is drawn where it is now.
 * They are drawn at their own pose and then carried on by half a step. */
export class Glide {
  /** The move that instances added now will make, or -1. */
  slot=-1
  private halves=false
  private elapsed=0
  private round=0
  private moves:number[]=[]
  private spots={car:new Map<number,Spot>(),person:new Map<number,Spot>()}

  /** Start an update. `halves` says that the next frame will not have one. */
  begin(elapsed:number,halves:boolean){
    this.elapsed=elapsed
    this.halves=halves&&elapsed>0&&elapsed<=1
    this.round++
    this.moves.length=0
    this.slot=-1
    if(this.round%64===0)for(const spots of Object.values(this.spots))
      for(const [id,s] of spots)if(s.seen<this.round-1)spots.delete(id)
  }

  /** Where to draw this actor in the frame of the update. */
  place<A extends Actor>(kind:'car'|'person',a:A):A{
    const {x,y,z,yaw,speed,id}=a,spots=this.spots[kind],last=spots.get(id)
    this.slot=-1
    if(!last){
      spots.set(id,{x,y,z,yaw,speed,seen:this.round})
      return a
    }
    const dx=x-last.x,dy=y-last.y,dz=z-last.z,spin=turn(last.yaw,yaw)
    // A new place that speed cannot explain is a jump, so show it at once.
    const pace=a.aboard?25:Math.max(Math.abs(speed),Math.abs(last.speed))
    const steady=this.halves&&last.seen===this.round-1&&(dx||dy||dz||spin)&&
      Math.hypot(dx,dy,dz)<=pace*this.elapsed*1.5+.1&&Math.abs(spin)<.6
    Object.assign(last,{x,y,z,yaw,speed,seen:this.round})
    if(!steady)return a
    const at=a.aboard?a:{...a,x:x-dx/2,y:y-dy/2,z:z-dz/2,yaw:yaw-spin/2}
    this.slot=this.moves.length
    this.moves.push(at.x,at.z,Math.sin(spin/2),Math.cos(spin/2),dx/2,dy/2,dz/2)
    return at
  }

  /** What is left of a move: metres, then the cosine and sine of the turn. */
  rest(slot:number):readonly number[]{
    const {moves}=this
    return [moves[slot+4],moves[slot+5],moves[slot+6],moves[slot+3],moves[slot+2]]
  }

  /** Make the move on one instance matrix, about the actor's own middle. */
  move(m:ArrayLike<number>&{[i:number]:number},o:number,slot:number){
    const {moves}=this,px=moves[slot],pz=moves[slot+1],s=moves[slot+2],c=moves[slot+3]
    for(let k=o;k<o+12;k+=4){
      const x=m[k],z=m[k+2]
      m[k]=c*x+s*z
      m[k+2]=c*z-s*x
    }
    const x=m[o+12]-px,z=m[o+14]-pz
    m[o+12]=px+c*x+s*z+moves[slot+4]
    m[o+13]+=moves[slot+5]
    m[o+14]=pz+c*z-s*x+moves[slot+6]
  }
}
