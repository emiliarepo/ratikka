import {list,numbers} from '../../core/rc.js'

/** Height of the bridge or road model at a place, near the height asked for. */
export type Level=(x:number,z:number,y:number)=>number|undefined

/** Walls are checked in pieces of this length, this far in front of their line. */
const PIECE=.5,FRONT=1
/** Nobody falls off a lower step than this, and a deck this far above the top still meets a railing. */
const DROP=.7,OVER=1.1
/** A top that stands out of the road by less than this goes just below it. */
const SILL=.3,SINK=.06
/** Metres of railing between two bridges that hold nobody back. */
const STUB=2

interface Run {points:number[];met:boolean;length:number;lower:number}

/** The walls of a tile. Where a bridge goes on from the top of one, it has no railing and ends below the road. */
export function abutments(rows:readonly unknown[],level:Level):unknown[]{
  return rows.flatMap(row=>{
    if(!list(row)||!numbers(row[1])||row[1].length<8||row[1].length%4)return [row]
    const p=row[1],runs:Run[]=[]
    for(let i=0;i+4<p.length;i+=4){
      const a=p.slice(i,i+4),b=p.slice(i+4,i+8),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
      if(!l)continue
      const n=Math.ceil(l/PIECE),at=(t:number)=>a.map((v,k)=>v+(b[k]-v)*t)
      for(let j=0;j<n;j++){
        const [x,z,,top]=at((j+.5)/n),y=level(x-dz/l*FRONT,z+dx/l*FRONT,top)
        const met=y!==undefined&&top-y<DROP&&y-top<OVER,end=at((j+1)/n)
        let run=runs[runs.length-1]
        if(run?.met!==met)runs.push(run={points:at(j/n),met,length:0,lower:0})
        // Points along a straight piece add nothing.
        if(j&&run.points.length>4)run.points.splice(-4)
        run.points.push(...end)
        run.length+=l/n
        if(y!==undefined&&met&&top-y<SILL)run.lower=Math.max(run.lower,top-y+SINK)
      }
    }
    if(!runs.some(run=>run.met))return [row]
    return runs.map(({points,met,length,lower},i)=>{
      const stub=i>0&&i<runs.length-1&&length<STUB
      return [row[0],lower?points.map((v,k)=>k%4===3?Math.max(points[k-1],v-lower):v):points,...met||stub?[]:row.slice(2)]
    })
  })
}
