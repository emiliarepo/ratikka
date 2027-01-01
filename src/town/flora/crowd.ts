/** Metres around a tree in which others take its light, and half the width of a crown as a share of its height. */
const AROUND=12,CROWN=.17
/** Steps of a tree's height in which the top of the wood is kept, and the most of them. */
export const CROWD_STEPS=32
const HIGHEST=7.9
/** How closed the wood around each tree is, from 0 for one that stands alone to nearly 1, and how high it reaches as a share of the height of that tree.
 * Both are in one number: the height before the point and the cover behind it. `trees` are those of one tile. Near its edge only the part of the ring
 * that lies in it counts, or the rim of each tile would be a bright line through a forest. */
export function crowdOf(trees:readonly (readonly [x:number,y:number,z:number,tall:number])[]):Float32Array{
  const out=new Float32Array(trees.length),cells=new Map<string,number[]>(),cell=(v:number)=>Math.floor(v/AROUND)
  const low=[Infinity,Infinity],high=[-Infinity,-Infinity]
  for(const [i,[x,,z]] of trees.entries()){
    const key=cell(x)+' '+cell(z),list=cells.get(key)
    if(list)list.push(i)
    else cells.set(key,[i])
    low[0]=Math.min(low[0],x);low[1]=Math.min(low[1],z);high[0]=Math.max(high[0],x);high[1]=Math.max(high[1],z)
  }
  const inside=(v:number,k:number)=>Math.max(.5,(Math.min(v+AROUND,high[k])-Math.max(v-AROUND,low[k]))/(2*AROUND))
  for(const [i,[x,y,z,tall]] of trees.entries()){
    let cover=0,top=0
    for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const j of cells.get((cell(x)+a)+' '+(cell(z)+b))??[]){
      const [u,v,w,other]=trees[j],away=Math.hypot(u-x,w-z)
      if(j===i||away>AROUND)continue
      const own=Math.min(1,other*CROWN/AROUND)**2
      cover+=own;top+=own*(v+other-y)
    }
    if(!cover)continue
    const reach=Math.max(0,Math.min(HIGHEST,top/cover/tall)),full=Math.min(.99,cover/inside(x,0)/inside(z,1))
    out[i]=Math.floor(reach*CROWD_STEPS)+full
  }
  return out
}
/** What `crowdOf` put into one number. */
export const uncrowd=(packed:number)=>({top:Math.floor(packed)/CROWD_STEPS,cover:packed-Math.floor(packed)})
