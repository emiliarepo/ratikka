/* A tree of boxes over triangles, so that a ray of light finds what it meets among a million of them in some forty steps. */

/** Rows of four numbers for a pair of branches: low corner and name of the first, high corner and name of the second, low and high corner of the second. */
export const BRANCH=4
/** Rows for a triangle: a corner with its colour, and the two sides that leave it. */
export const SHAPE=3
/** Triangles in a leaf at most, and boxes in which their middles are sorted along an axis. */
const LEAF=4,BINS=12
/** A leaf is named below zero by its first triangle and their number from 1 to `NAMES`, a branch by its place. A float is exact up to 2^24, which is enough for
 * four million triangles. */
export const NAMES=LEAF
/** The first triangle of a leaf and their number, from its name. */
export const leafOf=(name:number)=>{
  const first=Math.floor((-name-1)/NAMES)
  return {first,many:-name-first*NAMES}
}

/** Sorts `count` triangles of nine numbers each, or anything else that reaches over three such corners. `order` says which of them stands at each place, and
 * `leaf` how many share one. */
export function growTree(corners:Float32Array,count:number,leaf=LEAF){
  const low=new Float32Array(count*3),high=new Float32Array(count*3),middle=new Float32Array(count*3),order=new Uint32Array(count)
  for(let i=0;i<count;i++){
    order[i]=i
    for(let k=0;k<3;k++){
      const a=corners[i*9+k],b=corners[i*9+3+k],c=corners[i*9+6+k],l=Math.min(a,b,c),h=Math.max(a,b,c)
      low[i*3+k]=l
      high[i*3+k]=h
      middle[i*3+k]=(l+h)/2
    }
  }
  const rows=new Float32Array(Math.max(1,count)*BRANCH*4)
  let used=0
  const bounds=(from:number,to:number)=>{
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(let i=from;i<to;i++)for(let k=0;k<3;k++){
      const t=order[i]*3+k
      if(low[t]<box[k])box[k]=low[t]
      if(high[t]>box[3+k])box[3+k]=high[t]
    }
    return box
  }
  const size=(b:ArrayLike<number>,o=0)=>{
    const x=b[o+3]-b[o],y=b[o+4]-b[o+1],z=b[o+5]-b[o+2]
    return x<0?0:x*y+y*z+z*x
  }
  const boxes=new Float64Array(BINS*6),counts=new Uint32Array(BINS),costs=new Float64Array(BINS)
  /** Where to part the triangles so that a ray meets as few as possible, or 0 for a leaf. */
  function part(from:number,to:number,box:readonly number[]){
    let least=(to-from)*size(box),axis=-1,edge=0,start=0,scale=0
    for(let k=0;k<3;k++){
      let a=Infinity,b=-Infinity
      for(let i=from;i<to;i++){
        const m=middle[order[i]*3+k]
        if(m<a)a=m
        if(m>b)b=m
      }
      if(!(b-a>1e-6))continue
      const by=BINS*(1-1e-6)/(b-a)
      counts.fill(0)
      for(let i=0;i<BINS;i++)for(let c=0;c<3;c++){boxes[i*6+c]=Infinity;boxes[i*6+3+c]=-Infinity}
      for(let i=from;i<to;i++){
        const t=order[i]*3,o=Math.floor((middle[t+k]-a)*by)*6
        counts[o/6]++
        for(let c=0;c<3;c++){
          if(low[t+c]<boxes[o+c])boxes[o+c]=low[t+c]
          if(high[t+c]>boxes[o+3+c])boxes[o+3+c]=high[t+c]
        }
      }
      const run=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
      const take=(i:number)=>{for(let c=0;c<3;c++){run[c]=Math.min(run[c],boxes[i*6+c]);run[3+c]=Math.max(run[3+c],boxes[i*6+3+c])}}
      let n=0
      for(let i=BINS-1;i>0;i--){
        take(i)
        n+=counts[i]
        costs[i]=n*size(run)
      }
      run.fill(Infinity,0,3).fill(-Infinity,3)
      n=0
      for(let i=1;i<BINS;i++){
        take(i-1)
        n+=counts[i-1]
        const cost=n*size(run)+costs[i]+size(box)*.6
        if(cost<least&&n&&n<to-from){least=cost;axis=k;edge=i;start=a;scale=by}
      }
    }
    if(axis<0){
      // Many in one spot, or a heap that no plane parts well.
      if(to-from<=leaf)return 0
      return from+to>>1
    }
    let i=from,j=to-1
    while(i<=j){
      if(Math.floor((middle[order[i]*3+axis]-start)*scale)<edge)i++
      else{const t=order[i];order[i]=order[j];order[j--]=t}
    }
    return i
  }
  const name=(from:number,to:number)=>-(from*NAMES+to-from)
  const grow=(from:number,to:number,box:readonly number[]):number=>{
    const at=part(from,to,box)
    if(!at)return name(from,to)
    const own=used++,sides=[[from,at],[at,to]] as const,o=own*BRANCH*4
    sides.forEach(([a,b],i)=>{
      const inner=bounds(a,b),row=o+i*8
      for(let k=0;k<3;k++){rows[row+k]=inner[k];rows[row+4+k]=inner[3+k]}
      rows[o+3+i*4]=b-a>1?grow(a,b,inner):name(a,b)
    })
    return own
  }
  if(count){
    const all=bounds(0,count),root=grow(0,count,all)
    // A single leaf still needs a branch above it.
    if(root<0){
      for(let k=0;k<3;k++){rows[k]=all[k];rows[4+k]=all[3+k];rows[8+k]=rows[12+k]=1e9}
      rows[3]=root
      rows[7]=root
      used=1
    }
  }
  return {rows:rows.subarray(0,used*BRANCH*4),order}
}

/** The rows of the triangles in the order of the tree. `colours` holds one number for each, from `inkOf`. */
export function layShapes(corners:Float32Array,colours:Float32Array,order:Uint32Array){
  const out=new Float32Array(order.length*SHAPE*4)
  order.forEach((from,i)=>{
    const a=from*9,o=i*SHAPE*4
    for(let k=0;k<3;k++){
      out[o+k]=corners[a+k]
      out[o+4+k]=corners[a+3+k]-corners[a+k]
      out[o+8+k]=corners[a+6+k]-corners[a+k]
    }
    out[o+3]=colours[from]
  })
  return out
}

/** A colour as one whole number: square roots in 0 to 255, for finer steps in the dark. */
export const inkOf=(r:number,g:number,b:number)=>{
  const of=(v:number)=>Math.round(Math.sqrt(Math.min(1,Math.max(0,v)))*255)
  return of(r)+of(g)*256+of(b)*65536
}
