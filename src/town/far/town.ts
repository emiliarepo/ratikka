import {Group,Vector3} from 'three'
import {createLampDots} from '../../render/optics/lamp-dots.js'
import type {SkyUniforms} from '../../render/weather.js'
import type {FarGround} from '../ground/far-ground.js'
import {FarHouses,type HouseList,type HouseSquare} from './houses.js'

/** The far city ends here, just before the end of the camera's sight at 8 km. */
export const TOWN_ENDS=7200
/** Its last houses come in over so many metres. */
const THIN=900
/** Houses this tall, or whose roofs lie this high above the sea, stand out over a city of six floors. */
const TALL=27,HIGH=44
/** Buildings from this height carry red lamps for aircraft. */
const LAMPED=45
/** Directions that the eye looks in, and metres between two rings around it. */
const TURNS=240,RING=512,RINGS=Math.ceil((TOWN_ENDS+2200)/RING)
/** What stands closer than this moves too much with each step to hide anything for long. */
const NEAR=250
/** Streets and yards leave gaps, so a block hides only what lies below this share of its height. */
const SOLID=.7
const MOVED=64
/** Houses in a square that go up in one picture. */
const DENSE=400

type Heights=Pick<FarGround,'hills'|'step'|'bounds'|'columns'|'rows'>

/** Reads the ground and its houses or woods from the relief, in metres. */
export function cover({hills,step,bounds:[west,north],columns,rows}:Heights){
  const cell=step*4,wide=Math.ceil(columns/4),high=Math.ceil(rows/4)
  return (x:number,z:number)=>{
    const c=Math.round((x-west)/cell),r=Math.round((z-north)/cell)
    if(c<0||r<0||c>=wide||r>=high)return 0
    const k=(r*wide+c)*2,on=hills[k+1]
    return hills[k]?hills[k]*.5-8+(on>128?on-128:on)*SOLID:0
  }
}

/** How steeply one has to look up to see over everything as far as each ring, in all directions. */
export function skylineFrom(top:ReturnType<typeof cover>,x:number,y:number,z:number,out:Float32Array=new Float32Array(TURNS*RINGS)){
  for(let turn=0;turn<TURNS;turn++){
    const a=turn/TURNS*2*Math.PI,dx=Math.cos(a),dz=Math.sin(a)
    let steep=-Infinity,d=NEAR
    for(let ring=0;ring<RINGS;ring++){
      out[turn*RINGS+ring]=steep
      for(;d<(ring+1)*RING;d+=32)steep=Math.max(steep,(top(x+dx*d,z+dz*d)-y)/d)
    }
  }
  return out
}

interface Piece {square:HouseSquare;x:number;z:number;reach:number;top:number;tall:boolean;up:boolean}

/** The part of a square whose houses pass, in the same order. */
export function pick(s:HouseSquare,step:number,tall:boolean,passes:(house:number)=>boolean):Piece|undefined{
  const houses:number[]=[],ring:number[]=[],count:number[]=[]
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,top=-Infinity
  for(let h=0,e=0;h<s.houses;e+=s.count[h++]){
    if(!passes(h))continue
    houses.push(h)
    count.push(s.count[h])
    top=Math.max(top,(s.base[h]+s.height[h])*step)
    for(let k=e;k<e+s.count[h];k++){
      const x=s.ring[2*k],z=s.ring[2*k+1]
      ring.push(x,z)
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,z);b=Math.max(b,z)
    }
  }
  if(!houses.length)return
  const wide=(a:Int16Array)=>Int16Array.from(houses,h=>a[h]),thin=(a:Uint8Array)=>Uint8Array.from(houses,h=>a[h])
  return {square:{x:s.x,z:s.z,houses:houses.length,corners:ring.length/2,base:wide(s.base),height:wide(s.height),count:Uint8Array.from(count),
    kind:thin(s.kind),seed:thin(s.seed),wall:thin(s.wall),roof:thin(s.roof),ring:Int16Array.from(ring)},
  x:s.x+(l+r)/2*step,z:s.z+(t+b)/2*step,reach:Math.hypot(r-l,b-t)/2*step,top,tall,up:false}
}

/** Whether something of this size and height shows over what stands before it. `spare` widens the view. */
export function shows(steep:Float32Array,{x,z,reach,top}:Pick<Piece,'x'|'z'|'reach'|'top'>,eye:Vector3,spare=0){
  const dx=x-eye.x,dz=z-eye.z,d=Math.hypot(dx,dz),near=Math.max(1,d-reach)
  if(near<RING*2)return true
  const ring=Math.min(RINGS-1,Math.floor(near/RING)),middle=Math.atan2(dz,dx)/(2*Math.PI)*TURNS,half=Math.asin(Math.min(1,reach/d))/(2*Math.PI)*TURNS
  // From below its nearest wall is the steepest, and from above its farthest one.
  const up=(top-eye.y)/(top>eye.y?near:d+reach)+spare
  for(let i=Math.floor(middle-half);i<=Math.ceil(middle+half);i++)if(up>=steep[((i%TURNS+TURNS)%TURNS)*RINGS+ring])return true
  return false
}

/** The true houses beyond the skyline of the loaded city, for an eye anywhere from the street to the air.
 * What stands out over the roofs is always there. The rest comes only where the ground and the houses before it leave it in view. */
export function farTown(list:HouseList,land:Heights,u:Pick<SkyUniforms,'night'|'snow'|'awake'|'shutter'|'skyMid'|'haze'>){
  const group=new Group(),houses=new FarHouses(u),pieces:Piece[]=[],top=cover(land),lamps=createLampDots(512,u.haze)
  const from=new Vector3(Infinity,0,0),eye=new Vector3()
  group.name='Far town'
  group.add(houses.group,lamps.mesh)
  // Sorting a hundred thousand houses takes a third of a second, so it goes square by square.
  const sorted=function*():Generator<void,void>{
    lamps.begin()
    for(const s of list.squares){
      const tall=(h:number)=>s.height[h]*list.step>=TALL||(s.base[h]+s.height[h])*list.step>=HIGH
      // A dense square goes up in quarters, so that no picture waits for it.
      const half=list.square/list.step/2,quarter=new Uint8Array(s.houses)
      if(s.houses>DENSE)for(let h=0,e=0;h<s.houses;e+=s.count[h++])quarter[h]=(s.ring[2*e]<half?0:1)+(s.ring[2*e+1]<half?0:2)
      for(const high of [true,false])for(let q=0;q<(s.houses>DENSE?4:1);q++){
        const piece=pick(s,list.step,high,h=>quarter[h]===q&&tall(h)===high)
        if(piece)pieces.push(piece)
        yield
      }
      for(let h=0,e=0;h<s.houses;e+=s.count[h++])if(s.height[h]*list.step>=LAMPED){
        const y=(s.base[h]+s.height[h])*list.step+1.5
        for(const k of [0,Math.floor(s.count[h]/2)])lamps.add([s.x+s.ring[2*(e+k)]*list.step,y,s.z+s.ring[2*(e+k)+1]*list.step,1,1,2.6,.17,.09])
      }
    }
    lamps.end()
  }()
  let steep:Float32Array|undefined,queue:Piece[]=[],ready=false,sorting=true
  return {group,
    /** The houses that one sees from here are all built. */
    get ready(){return ready},
    /** Builds what comes into view for some milliseconds. A point of the picture covers `pixel` metres at one metre. */
    update({x,y,z}:Vector3,pixel:number,budget=2){
      const end=performance.now()+budget
      while(sorting){
        sorting=!sorted.next().done
        if(performance.now()>=end)return
      }
      if(Math.hypot(x-from.x,z-from.z)>MOVED||Math.abs(y-from.y)>6){
        from.set(x,y,z)
        eye.set(x,Math.max(y,2)+3,z)
        steep=skylineFrom(top,eye.x,eye.y,eye.z,steep)
        queue=[]
        for(const piece of pieces){
          const d=Math.hypot(piece.x-x,piece.z-z)-piece.reach,view=steep
          if(piece.up){
            if(d<=TOWN_ENDS+600&&(piece.tall||shows(view,piece,eye,.01)))continue
            piece.up=false
            houses.remove(piece.square)
          }else if(d<=TOWN_ENDS&&(piece.tall||shows(view,piece,eye)))queue.push(piece)
        }
        const far=(p:Piece)=>Math.hypot(p.x-x,p.z-z)-p.reach-(p.tall?1500:0)
        queue.sort((a,b)=>far(b)-far(a))
      }
      while(queue.length&&performance.now()<end){
        const piece=queue.pop()!
        houses.add(list,piece.square)
        piece.up=true
      }
      ready||=!queue.length
      lamps.night.value=u.night.value
      houses.look(eye.set(x,y,z),pixel)
    },
    /** The loaded city reaches `inner` metres from a place, and both share the next `soft`. */
    leave(x:number,z:number,inner:number,soft:number){houses.leave(x,z,inner,soft,TOWN_ENDS,THIN)},
    /** What is up now, for checks. */
    count(){return {houses:houses.count,pieces:pieces.filter(p=>p.up).length}},
  }
}
