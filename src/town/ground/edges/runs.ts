import {list} from '../../../core/rc.js'
import {contains} from '../../../core/triangles.js'

/** A point of a kerb that the map brings itself: metres from the corner of the tile, and how high the stone stands above the ground there. */
export type RunPoint=readonly [x:number,z:number,high:number]

/** The kerbs of a tile that were surveyed or measured out by the compiler. Each is a list of steps in x, z and height, all in centimetres, along the
 * front edge of the stone with the pavement at (-dz, dx). Whoever draws a kerb asks here, so that none stands twice and none is left out:
 * a list with a fault in it is nobody's kerb. */
export function kerbRuns(value:unknown):RunPoint[][]{
  if(!list(value))return []
  const out:RunPoint[][]=[]
  for(const row of value){
    if(!list(row)||row.length<6||row.length%3||!row.every((n):n is number=>Number.isSafeInteger(n)))continue
    const points:RunPoint[]=[]
    let x=0,z=0,h=0
    for(let i=0;i<row.length;i+=3){
      const [dx,dz]=[row[i],row[i+1]]
      x+=dx;z+=dz;h+=row[i+2]
      if(x<0||x>19200||z<0||z>19200||h<1||h>11||i&&!dx&&!dz)break
      points.push([x*.01,z*.01,h*.01])
    }
    if(points.length*3===row.length)out.push(points)
  }
  return out
}

/** The kerbs or painted dashes of a tile without what lies under a bridge. The register they come from has no levels, so the map of 31 December 2026
 * laid those of the street on a bridge on the road below. A tile at `west` and `north` has the way below as its ground. */
export function besideBridges(value:unknown,west:number,north:number,decks:readonly (readonly (readonly number[])[])[]):unknown{
  if(!list(value))return value
  return value.flatMap((row):unknown[]=>{
    if(!list(row)||row.length%3||!row.every((n):n is number=>Number.isSafeInteger(n)))return [row]
    const pieces:number[][]=[[]],at=[0,0,0]
    let from=[0,0,0],cut=false
    for(let i=0;i<row.length;i+=3){
      for(let k=0;k<3;k++)at[k]+=row[i+k]
      if(decks.some(ring=>contains(west+at[0]*.01,north+at[1]*.01,ring))){
        cut=true
        from=[0,0,0]
        if(pieces[pieces.length-1].length)pieces.push([])
      }else{
        pieces[pieces.length-1].push(...at.map((v,k)=>v-from[k]))
        from=[...at]
      }
    }
    return cut?pieces.filter(piece=>piece.length>3):[row]
  })
}

/** What wheels go on: carriageway, cycle track, tram bed, and those of setts, of asphalt and of slabs. */
const WHEELS=new Set([7,8,13,22,24,25])
/** The kerbs of the map that part a street from what lies beside it. Where the ground has an island wider than the register does, one of them ends up in the middle of its
 * paving. The street already has a kerb at the edge of that paving, so a second one a metre behind it is left out. */
export function standing({kerbRuns:value,ground,factor}:{kerbRuns?:unknown;ground:Uint8Array;factor:number}){
  const n=factor*192+2,wheels=(x:number,z:number)=>WHEELS.has(ground[Math.min(n-1,Math.max(0,Math.floor(x*factor)+1))+n*Math.min(n-1,Math.max(0,Math.floor(z*factor)+1))])
  return kerbRuns(value).filter(run=>{
    let all=0,beside=0
    for(let i=1;i<run.length;i++){
      const [ax,az]=run[i-1],dx=run[i][0]-ax,dz=run[i][1]-az,long=Math.hypot(dx,dz)
      for(let s=.25;s<long;s+=.5){
        const x=ax+dx*s/long,z=az+dz*s/long
        all++
        if([.1,.4,.7].some(out=>wheels(x+dz/long*out,z-dx/long*out)))beside++
      }
    }
    // A stub at the edge of a tile goes on in the next one.
    return beside>all*.4||lengthOf(run)<1
  })
}

/** The place on a run that is nearest to another: how far away, metres along the run, how high the stone is, which way the pavement lies, and whether the run goes on past it. */
export function nearestOn(run:readonly RunPoint[],x:number,z:number){
  let best={away:Infinity,s:0,x:0,z:0,high:0,nx:0,nz:0,inside:false},length=0
  for(let i=0;i<run.length-1;i++){
    const [ax,az]=run[i],dx=run[i+1][0]-ax,dz=run[i+1][1]-az,long=Math.hypot(dx,dz),free=((x-ax)*dx+(z-az)*dz)/(long*long),t=Math.min(1,Math.max(0,free))
    const away=Math.hypot(x-ax-dx*t,z-az-dz*t)
    if(away<best.away)best={away,s:length+t*long,x:ax+dx*t,z:az+dz*t,high:run[i][2]+(run[i+1][2]-run[i][2])*t,nx:-dz/long,nz:dx/long,inside:(i>0||free*long>-.05)&&(i<run.length-2||(free-1)*long<.05)}
    length+=long
  }
  return best
}
export const lengthOf=(run:readonly RunPoint[])=>run.reduce((sum,[x,z],i)=>i?sum+Math.hypot(x-run[i-1][0],z-run[i-1][1]):0,0)
/** The points of a run between two places on it, from the one to the other. */
export function between(run:readonly RunPoint[],from:number,to:number){
  const out:RunPoint[]=[]
  let s=0
  for(let i=0;i<run.length;i++){
    if(i)s+=Math.hypot(run[i][0]-run[i-1][0],run[i][1]-run[i-1][1])
    if(s>Math.min(from,to)+1e-6&&s<Math.max(from,to)-1e-6)out.push(run[i])
  }
  return from<to?out:out.reverse()
}
/** A run that closes a corner goes on below the stone of the next one, to the back of a stone 20 cm wide. This ends it `behind` the front of that one instead. */
export function cornered(run:readonly RunPoint[],runs:readonly (readonly RunPoint[])[],behind:number){
  const out=run.slice()
  for(const last of [false,true]){
    const [end,next]=last?[out.length-1,out.length-2]:[0,1],[x,z,high]=out[end],[u,v,h]=out[next],long=Math.hypot(x-u,z-v)
    const over=runs.some(other=>{
      if(other===run)return false
      const at=nearestOn(other,x,z)
      return at.away>behind+.01&&at.away<.24&&at.nx*(x-at.x)+at.nz*(z-at.z)>0
    })
    const cut=.2-behind
    if(over&&long>cut+.02)out[end]=[x+(u-x)*cut/long,z+(v-z)*cut/long,high+(h-high)*cut/long]
  }
  return out
}
