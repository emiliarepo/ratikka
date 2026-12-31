import {localSurface,surfaceId} from '../ground/spatial.js'
import type {Plant,Shoot} from './index.js'
import {species as kinds} from './crowns.js'
import {LIFTED,YOUNG_ONE,formOf} from './nursery.js'
import {sizeOf} from './seasons.js'
import {lot} from './thicket.js'

// How the grown trees of a tile stand to what is around them: the ones along a street show it the side that is pruned for it, no two neighbours are the
// same tree, and at the shore they reach out over the water. The map only knows where a tree is and how high.

/** Asphalt that cars drive on. */
const DRIVEN=new Set([7,23,24])
/** How far from a trunk the road and the water still count, in metres, within how many of them a road is close enough for the saw, and in how many
 * directions it looks. */
const ROAD=15,KERB=6.5,SHORE=9,WAYS=24
/** The map only calls those pruned that stand at the tracks. These kinds are pruned along every road. They lose their lowest boughs there and stay as wide as they are. */
const PRUNED=new Set(['linden','maple']),WIDTHS=[.96,.14] as const
/** One of so many trees of a street was planted later than the others, and how high it is beside them. */
const LATER=9,LOWER=.76
/** Metres between two trees that somebody sees side by side. */
const BESIDE=24
const WAY=Array.from({length:WAYS},(_,i)=>[Math.cos(i*2*Math.PI/WAYS),Math.sin(i*2*Math.PI/WAYS)] as const)

/** Where most of what `is` true for lies around a point, or nothing where it lies nowhere or everywhere. */
function towards(x:number,z:number,far:number,is:(x:number,z:number)=>boolean):readonly [number,number]|undefined{
  let east=0,south=0,all=0
  for(const [a,b] of WAY)for(let d=2;d<=far;d+=1.5)if(is(x+a*d,z+b*d)){
    // The near edge of a road tells more than what lies across it.
    east+=a/d;south+=b/d;all+=1/d
  }
  const long=Math.hypot(east,south)
  return long>all*.25&&all>.4?[east/long,south/long]:undefined
}

/** The tall plants of a tile as they stand there. The same tile always gives the same ones. */
export function stance(tile:Parameters<typeof localSurface>[0],tall:readonly Plant[]):Shoot[]{
  const inside=(x:number,z:number)=>x>=tile.x&&z>=tile.z&&x<tile.x+192&&z<tile.z+192,placed:{x:number;z:number;kind:string;form:number}[]=[]
  return tall.map((plant):Shoot=>{
    const [x,y,z,high,species,seed,id]=plant,needled=species==='pine'||species==='spruce'
    if(species==='bush')return plant
    const driven=(a:number,b:number)=>inside(a,b)&&DRIVEN.has(surfaceId(tile,a,b)),sawn=PRUNED.has(species)&&WAY.some(([a,b])=>[2.5,4.5,KERB].some(d=>driven(x+a*d,z+b*d)))
    const kind=species,street=sawn||kind.startsWith('street ')
    const i=Math.round(x*10),k=Math.round(z*10)
    let own=seed,share=1
    if(!needled){
      // Those that the map calls pruned stand at the tracks, where a lower crown would hang in the way.
      const later=sawn&&lot(i,k,61)*LATER<1
      if(later)share=LOWER
      // The two beside it are other trees, as long as the kind has as many forms.
      const beside=placed.filter(tree=>tree.kind===kind&&Math.hypot(tree.x-x,tree.z-z)<BESIDE).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)).slice(0,2).map(tree=>tree.form)
      const taken=beside.filter(form=>form!==YOUNG_ONE)
      for(let n=0;n<40;n++){
        const next=n?Math.imul(seed+n*7919,2654435761)>>>1:seed,form=formOf(kind,next)
        if(later&&form!==YOUNG_ONE&&n<30||!later&&street&&form===YOUNG_ONE||sawn&&!later&&form<LIFTED||!later&&taken.slice(0,n<20?2:1).includes(form))continue
        own=next
        break
      }
      placed.push({x,z,kind,form:formOf(kind,own)})
    }
    const water=needled?undefined:towards(x,z,SHORE,(a,b)=>inside(a,b)&&localSurface(tile,a,b).y<.12)
    // Those of a row lean this way and that, most of them to the light over the road.
    const road=street?towards(x,z,ROAD,driven):undefined,off=(lot(i,k,65)-.5)*2.6,to=water??(sawn&&road?[road[0]*Math.cos(off)-road[1]*Math.sin(off),road[1]*Math.cos(off)+road[0]*Math.sin(off)]:undefined)
    const lean=water?.05+.09*lot(i,k,62):to?.008+.04*lot(i,k,62)**2:0
    if(!water&&!road&&!sawn&&own===seed)return plant
    // The map keeps the trains clear of the crown that this tree has by its own seed. The other form gets the same size, and gives up width for all of its lean.
    const number=(kinds as readonly string[]).indexOf(kind),[wide,tall]=sizeOf(number,high*share,seed),tallness=high*share*tall/sizeOf(number,high*share,own)[1]
    const wider=wide/sizeOf(number,tallness,own)[0]*(sawn?WIDTHS[0]+WIDTHS[1]*lot(i,k,64):1)*(1-1.6*lean)/(1-1.6*Math.min(.1,lean))
    // The road is at -x of a pruned tree. No gardener saws along a ruler.
    const turn=road?Math.atan2(road[1],-road[0])+(lot(i,k,63)-.5)*.86:undefined
    return [x,y,z,tallness,kind,own,id,to?to[0]*lean:undefined,to?to[1]*lean:undefined,turn,wider]
  })
}
