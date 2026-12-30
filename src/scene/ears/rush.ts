import type {Object3D} from 'three'
import {DECK,streetsOf} from '../../town/streets/roads/record.js'
import {SIZE,type Tile} from '../../town/ground/spatial.js'
import type {Slim} from '../clearance.js'
import type {Happen} from './happenings.js'
import type {Spot} from './survey.js'

/** Something long that drives on the street: its middle, the way it points, half its length and half its width, and how much air it pushes. */
export interface Hull extends Spot {id:number|string;tx:number;tz:number;half:number;wide:number;big:number}
/** Metres to the side within which something that passes is felt, and from the ears to the side of the own car. */
const BESIDE=5.5,SKIN=1.25
/** Metres a second at which a push has its full strength, and the weakest one that is worth a sound. */
const FULL=14,LEAST=.07
/** Metres of a square of the map, and seconds until the bridges are asked again, which are built as one comes near. */
const CELL=16,AGAIN=2
/** Metres above the eye within which a deck closes the street. */
const LOW=.8,HIGH=9
const bushes=new Set(['bush','grass','flower'])
type Cells=Map<number,Slim[]>
const keyOf=(x:number,z:number)=>Math.floor(x/CELL)+65536*Math.floor(z/CELL)
function put(cells:Cells,post:Slim){
  const key=keyOf(post.x,post.z),list=cells.get(key)
  if(list)list.push(post)
  else cells.set(key,[post])
}
const standing=new WeakMap<Tile,Cells>(),decks=new WeakMap<Tile,readonly (readonly [x:number,y:number,z:number,half:number])[]>()
function standsOn(tile:Tile){
  let cells=standing.get(tile)
  if(cells)return cells
  standing.set(tile,cells=new Map())
  for(const [kind,x,y,z,,size] of tile.props){
    if(kind==='light')put(cells,{x,y,z,top:y+8*Math.max(size,.65),r:.12})
    else if(kind==='signal')put(cells,{x,y,z,top:y+3.6,r:.2})
    else if(kind==='sign')put(cells,{x,y,z,top:y+2.9,r:.3})
  }
  for(const [x,y,z,height,kind] of tile.plants)if(height>2.5&&!bushes.has(kind))put(cells,{x,y,z,top:y+height*.4,r:.12+height*.012})
  return cells
}
/** The middle of every two metres of a street on a bridge. */
function decksOf(tile:Tile){
  let list=decks.get(tile)
  if(list)return list
  const out:[number,number,number,number][]=[]
  for(const street of streetsOf(tile.streets))if(street.flags&DECK)for(let s=1;s<street.length;s+=2){
    const p=street.at(s),middle=(p.right-p.left)/2
    if(p.y!==undefined)out.push([tile.x+p.x+p.nx*middle,p.y,tile.z+p.z+p.nz*middle,(p.left+p.right)/2])
  }
  decks.set(tile,list=out)
  return list
}

/** What passes the window of a car close by pushes the air against it once: a mast softly and high, a shelter or a pier deeper, and an oncoming tram
 * for as long as it is long. `stands` are masts, signs and shelters, and `bridges` holds what was built with `userData.posts`. */
export function createRush(tiles:ReadonlyMap<string,Tile>,happen:Happen,stands:()=>Iterable<Slim>,bridges?:Object3D){
  let fixed:Cells|undefined,piers:readonly Slim[]=[],due=0,last:Spot|undefined,covered=false
  const before=new Map<Hull['id'],number>(),passing:{at:Spot;side:number;left:number}[]=[]
  /** How strong a push is from something of a size, so many metres away, at a speed. */
  const strength=(big:number,gap:number,speed:number)=>Math.min(1.2,(.7+.3*big)*Math.min(1.5,(speed/FULL)**1.5)/(1+.8*Math.max(0,gap)))
  function built(){
    const found:Slim[]=[]
    for(const group of bridges?.children??[])for(const o of [group,...group.children]){
      const {posts}=o.userData as {posts?:readonly Slim[]}
      if(posts)found.push(...posts)
    }
    return found
  }
  function isUnder({x,y,z}:Spot){
    for(let i=Math.floor((x-12)/SIZE);i<=Math.floor((x+12)/SIZE);i++)for(let k=Math.floor((z-12)/SIZE);k<=Math.floor((z+12)/SIZE);k++){
      const tile=tiles.get(i+'_'+k)
      if(tile)for(const [a,h,b,half] of decksOf(tile))if(h>y+LOW&&h<y+HIGH&&(a-x)**2+(b-z)**2<half*half)return true
    }
    return false
  }
  return {
    /** Whether a street runs over the ears. Known since the last step. */
    get covered(){return covered},
    rest(){last=undefined;covered=false;before.clear();passing.length=0},
    /** One step of a ride. `fx` and `fz` point ahead along the car. */
    step(eye:Spot,fx:number,fz:number,hulls:Iterable<Hull>,dt:number){
      const was=last
      last={...eye}
      if(!(dt>0))return
      const under=isUnder(eye),mx=was?eye.x-was.x:0,mz=was?eye.z-was.z:0,moved=Math.hypot(mx,mz),speed=moved/dt
      // A jump is not a ride.
      const rides=!!was&&moved<4
      if(rides&&under!==covered&&speed>3)
        // The deck shuts the air in all at once, and lets it go again more softly.
        happen('rush',{x:eye.x+mx/dt*.12,y:eye.y+1.6,z:eye.z+mz/dt*.12},strength(1,.3,speed)*(under?1:.7),{long:.45,pace:2.6,own:true})
      covered=under
      if((due-=dt)<0){due=AGAIN;piers=built()}
      if(rides&&speed>3){
        const visit=(p:Slim)=>{
          const a=(p.x-was.x)*fx+(p.z-was.z)*fz,b=(p.x-eye.x)*fx+(p.z-eye.z)*fz,side=(p.z-eye.z)*fx-(p.x-eye.x)*fz
          if(a>0===b>0||Math.abs(side)>BESIDE+p.r||p.top<eye.y-.5||p.y>eye.y+.5)return
          const strong=strength(Math.min(1,p.r/.8),Math.abs(side)-SKIN-p.r,speed)
          if(strong>LEAST)happen('rush',{x:p.x,y:eye.y,z:p.z},strong,{long:(2*p.r+.7)/speed,pace:speed/(2*p.r+.6),own:true})
        }
        if(!fixed){fixed=new Map();for(const post of stands())put(fixed,post)}
        for(const pier of piers)visit(pier)
        const west=Math.floor((eye.x-BESIDE-4)/CELL),east=Math.floor((eye.x+BESIDE+4)/CELL),north=Math.floor((eye.z-BESIDE-4)/CELL),south=Math.floor((eye.z+BESIDE+4)/CELL)
        for(let i=west;i<=east;i++)for(let k=north;k<=south;k++){
          const key=i+65536*k,tile=tiles.get(Math.floor(i*CELL/SIZE)+'_'+Math.floor(k*CELL/SIZE))
          fixed.get(key)?.forEach(visit)
          if(tile)standsOn(tile).get(key)?.forEach(visit)
        }
      }
      for(const {id,x,y,z,tx,tz,half,wide,big} of hulls){
        // Only what drives along beside, not across.
        if(Math.abs(tx*fx+tz*fz)<.8||Math.abs(y-eye.y)>5||(x-eye.x)**2+(z-eye.z)**2>70**2){before.delete(id);continue}
        const ahead=(x-eye.x)*fx+(z-eye.z)*fz-half,side=(z-eye.z)*fx-(x-eye.x)*fz,at=before.get(id)
        before.set(id,ahead)
        if(!rides||at===undefined||at<=0||ahead>0||at-ahead>6||Math.abs(side)>BESIDE+wide)continue
        const meets=(at-ahead)/dt,strong=strength(big,Math.abs(side)-SKIN-wide,meets*.75)
        if(meets<4||strong<LEAST)continue
        const long=Math.min(2.4,2*half/meets),spot={x:eye.x,y:eye.y,z:eye.z}
        passing.push({at:spot,side:Math.sign(side)*2,left:long+.5})
        happen('rush',spot,strong,{long,pace:meets/(2*wide+1),own:true})
      }
      if(before.size>200)before.clear()
      for(let i=passing.length-1;i>=0;i--){
        const one=passing[i]
        // It stays beside the window until its end has passed.
        one.at.x=eye.x-fz*one.side
        one.at.y=eye.y
        one.at.z=eye.z+fx*one.side
        if((one.left-=dt)<0)passing.splice(i,1)
      }
    },
  }
}
