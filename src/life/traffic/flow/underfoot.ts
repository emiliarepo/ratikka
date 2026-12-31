import {SIZE,cellKey,type Tile} from '../../../town/ground/spatial.js'
import type {Points} from '../../../core/survey.js'

/** What the wheels of a car feel. */
export interface Underfoot {
  /** 1 on setts, 0 on asphalt. */
  rough(x:number,z:number):number
  /** How many rails a wheel has crossed that came to this place over so many metres. Those along its way do not count. */
  across(x:number,z:number,dx:number,dz:number,way:number):number
}
/** Setts and stones, by the numbers of the compiler. */
const SETTS=new Set([11,13,17,22])
/** Metres of a cell, how far beside it a track still counts, and how many cells are remembered. */
const CELL=6,REACH=4,KEPT=2048
/** Every so many metres of track are filed under where they lie. */
const RUN=48,FIELD=64
/** Half the gauge, and the least angle at which a wheel crosses a rail, as its sine. */
const RAIL=.5,ACROSS=.34
interface Track {x:number;z:number;tx:number;tz:number}
interface Line {points:Points;length:number}

/** Rails and setts under traffic. Both are looked up once for a place, so a car costs no more than a look into a table. */
export function underfoot(tiles:{get(key:string):Pick<Tile,'x'|'z'|'factor'|'dim'|'ground'>|undefined},routes:Readonly<Record<string,Line>>):Underfoot{
  let filed:Map<string,[line:Line,from:number,to:number][]>|undefined
  const cells=new Map<string,readonly Track[]>()
  function file(){
    filed=new Map()
    for(const line of Object.values(routes)){
      const {points}=line,step=line.length/(points.length-1),n=Math.max(2,Math.round(RUN/step))
      for(let i=0;i<points.length-1;i+=n){
        const to=Math.min(points.length-1,i+n),u=points.x(i),v=points.z(i),p=points.x(to),q=points.z(to),keys=new Set<string>()
        // A run is shorter than a field, so its ends name all that it can lie in, but for a corner that it cuts. The reach covers that.
        for(const [x,z] of [[u,v],[p,q],[(u+p)/2,(v+q)/2]])for(const a of [-1,1])for(const b of [-1,1])keys.add(Math.floor((x+a*12)/FIELD)+'_'+Math.floor((z+b*12)/FIELD))
        for(const key of keys){
          const row=filed.get(key)
          if(row)row.push([line,i,to]);else filed.set(key,[[line,i,to]])
        }
      }
    }
    return filed
  }
  /** The tracks near the middle of a cell. Lines that share a street share its rails. */
  function tracks(x:number,z:number){
    const i=Math.floor(x/CELL),k=Math.floor(z/CELL),key=i+'_'+k,known=cells.get(key)
    if(known)return known
    const mx=(i+.5)*CELL,mz=(k+.5)*CELL,found:Track[]=[]
    for(const [{points},from,to] of (filed??file()).get(Math.floor(mx/FIELD)+'_'+Math.floor(mz/FIELD))??[]){
      let best=-1,least=(CELL*.71+REACH)**2
      for(let j=from;j<=to;j++){
        const d=(points.x(j)-mx)**2+(points.z(j)-mz)**2
        if(d<least){least=d;best=j}
      }
      if(best<0)continue
      const a=Math.max(0,best-1),b=Math.min(points.length-1,best+1),dx=points.x(b)-points.x(a),dz=points.z(b)-points.z(a),l=Math.hypot(dx,dz)
      if(!l)continue
      const one={x:points.x(best),z:points.z(best),tx:dx/l,tz:dz/l}
      if(!found.some(o=>Math.abs(o.tx*one.tz-o.tz*one.tx)<.2&&Math.abs((one.x-o.x)*o.tz-(one.z-o.z)*o.tx)<.6))found.push(one)
    }
    if(cells.size>=KEPT)cells.clear()
    cells.set(key,found)
    return found
  }
  return {
    rough(x,z){
      const tile=tiles.get(cellKey(x,z))
      if(!tile)return 0
      const f=tile.factor,last=SIZE*f-1,u=Math.max(0,Math.min(last,Math.floor((x-tile.x)*f))),v=Math.max(0,Math.min(last,Math.floor((z-tile.z)*f)))
      return SETTS.has(tile.ground[(1+v)*tile.dim+u+1])?1:0
    },
    across(x,z,dx,dz,way){
      let count=0
      for(const {x:a,z:b,tx,tz} of tracks(x,z)){
        const turn=dx*tz-dz*tx
        if(Math.abs(turn)<ACROSS)continue
        const off=((x-a)*tz-(z-b)*tx)*Math.sign(turn),before=off-way*Math.abs(turn)
        for(const rail of [-RAIL,RAIL])if(before<rail&&rail<=off)count++
      }
      return count
    },
  }
}
