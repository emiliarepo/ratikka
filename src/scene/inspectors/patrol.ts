import {angle,approach,clamp} from '../../core/route.js'

/** A place in the vehicle's own frame, in metres. The aisle runs along z. */
export interface Spot {x:number;z:number}
export interface Doorway {z:number;side:number}
/** What the inspectors need to know about a tram, a Metro train or a commuter train. */
export interface Cabin {
  /** The part of the aisle that joins the player's place. */
  readonly reach:readonly [number,number]
  readonly doors:readonly Doorway[]
  /** The other passengers. */
  readonly people:readonly Spot[]
  /** Distance from the centreline to the threshold. */
  readonly half:number
  /** Nearest walkable x to the one wanted. */
  lane(z:number,x:number):number
}
export interface Aboard {
  readonly player:Spot&{speed:number}
  /** The side with open doors at a platform, or 0. */
  readonly open:number
  readonly stop:number
}
export interface Officer extends Spot {yaw:number;speed:number;checking:boolean}
export type Notice='hello'|'ask'|'pockets'|'thanks'|'caught'|'goodbye'
type Phase='boarding'|'working'|'asking'|'holding'|'leaving'|'gone'

const PACE=1.15,LATERAL=.22,PATIENCE=15,POCKETS=9

interface Worker extends Officer {wait:number;list:Spot[];side:number;seen:number;slow:number}

/** Two people work along the aisle. They only notice what is in front of them. */
export class Patrol {
  phase:Phase='boarding'
  readonly officers:readonly [Worker,Worker]
  /** Seconds left to show a ticket. */
  patience=PATIENCE
  /** True when the player was noticed because they sprinted past. */
  sprinted=false
  private readonly direction:number
  private searched=false
  private cleared=false
  private asker=0

  constructor(private readonly cabin:Cabin,now:Aboard,private readonly boarded:number,
    private readonly say:(line:Notice)=>void,private readonly random:()=>number=Math.random){
    const {player}=now
    // Come in at the far door, so the walk through the car takes a while.
    const doors=this.usable(now.open)
    const door=doors.reduce((a,b)=>Math.abs(b.z-player.z)>Math.abs(a.z-player.z)?b:a,doors[0])
    if(!door)throw Error('Inspectors need an open door')
    this.direction=player.z>=door.z?1:-1
    const [lo,hi]=cabin.reach,ahead=cabin.people.filter(p=>p.z>=lo&&p.z<=hi&&this.direction*(p.z-door.z)>-1)
      .sort((a,b)=>this.direction*(a.z-b.z))
    const make=(i:number):Worker=>{
      const side=i?1:-1,mine=ahead.filter(p=>(p.x<0)===(side<0)),step=Math.max(1,Math.ceil(mine.length/11))
      return {x:door.side*(cabin.half+1.1+i*.7),z:door.z+(i?.24:-.24),yaw:door.side*Math.PI/2,speed:0,checking:false,
        wait:i*.7,side,seen:0,slow:1,list:mine.filter((_,k)=>k%step===0)}
    }
    this.officers=[make(0),make(1)]
  }
  private usable(side=0){
    const [lo,hi]=this.cabin.reach
    return this.cabin.doors.filter(d=>d.z>=lo-1&&d.z<=hi+1&&(!side||d.side===side))
  }
  get asking(){return this.phase==='asking'}
  get holding(){return this.phase==='holding'}
  get canSearch(){return this.asking&&!this.searched}

  private step(o:Worker,x:number,z:number,dt:number,pace=PACE){
    const {x:x0,z:z0}=o
    if(Math.abs(z-o.z)>.04)o.z=approach(o.z,z,pace*dt)
    const aisle=this.cabin.lane(o.z,x)
    // Leave through a doorway only once level with it.
    o.x=approach(o.x,Math.abs(z-o.z)>.3?aisle:x,pace*.75*dt)
    const dx=o.x-x0,dz=o.z-z0,moved=Math.hypot(dx,dz)
    o.speed=dt>0?moved/dt:0
    if(o.speed>.2)this.face(o,Math.atan2(-dx,-dz),dt)
    return Math.hypot(x-o.x,z-o.z)<.08
  }
  private face(o:Worker,yaw:number,dt:number){o.yaw+=clamp(angle(o.yaw,yaw),-5*dt,5*dt)}
  private look(o:Worker,p:Spot,dt:number){
    o.speed=0
    this.face(o,Math.atan2(o.x-p.x,o.z-p.z),dt)
  }
  private notices(o:Worker,player:Aboard['player'],dt:number){
    if(this.cleared)return false
    const ahead=this.direction*(player.z-o.z)
    // It takes a moment to place a face, and nobody can do that over a ticket.
    // So a casual stroll past often works. Running down the car does not.
    if(!o.seen)o.slow=.4+.6*this.random()
    o.seen=!o.checking&&ahead>-.1&&ahead<1.6?o.seen+dt:0
    const sprinting=player.speed>3.3&&Math.abs(ahead)<7
    if(o.seen>o.slow||sprinting){this.sprinted=sprinting;return true}
    return false
  }
  private stand(o:Worker,player:Spot,distance:number,dt:number){
    const side=Math.sign(o.z-player.z)||-this.direction,[lo,hi]=this.cabin.reach
    let z=player.z+side*distance
    if(z<lo||z>hi)z=player.z-side*distance
    if(Math.abs(o.z-player.z)>distance+.12||Math.abs(o.z-player.z)<distance*.82)
      this.step(o,this.cabin.lane(z,o.side*LATERAL),z,dt,1.7)
    else this.look(o,player,dt)
  }
  update(dt:number,now:Aboard){
    const {player,open}=now,{officers,cabin}=this
    if(this.phase==='boarding'){
      let inside=0
      for(const o of officers){
        if((o.wait-=dt)>0)continue
        if(this.step(o,cabin.lane(o.z,o.side*LATERAL),o.z,dt))inside++
      }
      if(inside===2){this.phase='working';this.say('hello')}
    }else if(this.phase==='working'){
      let busy=0
      for(const [i,o] of officers.entries()){
        if(this.notices(o,player,dt)){
          this.phase='asking';this.asker=i;this.patience=PATIENCE;this.searched=false
          for(const other of officers)other.checking=false
          this.say('ask')
          return
        }
        const next=o.list[0]
        if(!next){
          // Look all the way to the end of the aisle before giving up.
          const end=this.direction>0?cabin.reach[1]-.5-i*.6:cabin.reach[0]+.5+i*.6
          if(!this.step(o,cabin.lane(end,o.side*LATERAL),end,dt))busy++
          continue
        }
        busy++
        if(o.checking){
          this.look(o,next,dt)
          if((o.wait-=dt)<=0){o.checking=false;o.list.shift()}
        }else if(this.step(o,cabin.lane(next.z,o.side*LATERAL),clamp(next.z-this.direction*.35,...cabin.reach),dt)){
          o.checking=true;o.wait=2.4+2*this.random()
        }
      }
      if(!busy)this.leave()
    }else if(this.phase==='asking'){
      for(const [i,o] of officers.entries())this.stand(o,player,i===this.asker?.85:1.65,dt)
      const asker=officers[this.asker]
      asker.checking=true
      if(Math.abs(asker.z-player.z)<1.3)this.patience-=dt
    }else if(this.phase==='holding'){
      for(const [i,o] of officers.entries())this.stand(o,player,.8+i*.75,dt)
    }else if(this.phase==='leaving'){
      let out=0
      const doors=this.usable(open)
      for(const o of officers){
        const door=(open&&now.stop!==this.boarded?doors:this.usable()).reduce((a,b)=>Math.abs(b.z-o.z)<Math.abs(a.z-o.z)?b:a)
        const leaving=open===door.side&&now.stop!==this.boarded
        const at=clamp(door.z+o.side*.24,...cabin.reach)
        const there=this.step(o,leaving?door.side*(cabin.half+1.2):cabin.lane(at,o.side*LATERAL),at,dt)
        if(there&&leaving)out++
        if(there&&!leaving)this.look(o,{x:0,z:o.z-this.direction},dt)
      }
      if(out===2)this.phase='gone'
    }
  }
  private leave(){
    if(this.phase==='leaving'||this.phase==='gone')return
    for(const o of this.officers)o.checking=false
    this.phase='leaving'
    this.say('goodbye')
  }
  /** Answer the inspector, with a ticket or with nothing. */
  answer(ticket:boolean){
    if(!this.asking)return
    for(const o of this.officers)o.checking=false
    if(ticket){this.cleared=true;this.phase='working';this.say('thanks')}
    else{this.phase='holding';this.say('caught')}
  }
  /** Going through every pocket buys a little time, once. */
  search(){
    if(!this.canSearch)return
    this.searched=true
    this.patience+=POCKETS
    this.say('pockets')
  }
  /** Nothing can be done at this stop, so the inspectors let it go. */
  release(){this.cleared=true;this.leave()}
}
