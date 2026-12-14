import {DataTexture,type BufferGeometry} from 'three'

const maps=new WeakMap<BufferGeometry,Uint8Array>()
export function openingMap(geometry:BufferGeometry,atlas:number[]){
  const height=Math.ceil(atlas.length/1024)
  const data=new Uint8Array(height*1024)
  data.set(atlas)
  maps.set(geometry,data)
  const map=new DataTexture(data,256,height)
  map.needsUpdate=true
  return map
}

export function openingData(geometry:BufferGeometry){
  return maps.get(geometry)
}

export type Point=readonly [number,number]
export type Triangle=readonly [Point,Point,Point]
interface Edge {x:number;end:number;m:number;b:number}
const eps=1e-8
const at=(e:Edge,x:number)=>e.m*x+e.b

// Between vertices and edge crossings the vertical ordering cannot change.
// Each connected run of the union is a trapezoid. A rectangle crossing a
// strip must fit the same run at both ends, including the lintel and jambs.
export function wallCoverage(triangles:readonly Triangle[]){
  const cuts=new Set<number>(),edges:Edge[]=[]
  const faces:Edge[][]=[]
  for(const tri of triangles){
    const face:Edge[]=[]
    for(let i=0;i<3;i++){
      let [x,y]=tri[i],[end,h]=tri[(i+1)%3]
      cuts.add(x)
      if(x===end)continue
      if(x>end){[x,end]=[end,x];[y,h]=[h,y]}
      const m=(h-y)/(end-x),b=y-m*x
      for(const e of edges){
        if(e.end<=x||end<=e.x||m===e.m)continue
        const u=(e.b-b)/(m-e.m)
        if(u>Math.max(x,e.x)+eps&&u<Math.min(end,e.end)-eps)cuts.add(u)
      }
      const edge={x,end,m,b}
      edges.push(edge)
      face.push(edge)
    }
    faces.push(face)
  }
  const xs=[...cuts].sort((a,b)=>a-b)
  const strips:{x:number;end:number;union:{lo:Edge;hi:Edge}[]}[]=[]
  for(let i=1;i<xs.length;i++){
    const x=xs[i-1],end=xs[i],mid=(x+end)*.5
    if(end-x<eps)continue
    const runs:{lo:Edge;hi:Edge}[]=[]
    for(const face of faces){
      const [a,b]=face.filter(e=>mid>e.x&&mid<e.end)
      if(!b)continue
      runs.push(at(a,mid)<at(b,mid)?{lo:a,hi:b}:{lo:b,hi:a})
    }
    runs.sort((a,b)=>at(a.lo,mid)-at(b.lo,mid))
    const union:typeof runs=[]
    for(const run of runs){
      const prev=union.at(-1)
      if(!prev||at(prev.hi,mid)+eps<at(run.lo,mid))union.push(run)
      else if(at(prev.hi,mid)<at(run.hi,mid))prev.hi=run.hi
    }
    strips.push({x,end,union})
  }
  return (left:number,right:number,bottom:number,top:number)=>{
    if(!strips.length||left<xs[0]-eps||right>xs[xs.length-1]+eps||right<=left||top<=bottom)return false
    for(const {x,end,union} of strips){
      if(x>=right-eps)break
      if(end<=left+eps)continue
      const a=Math.max(x,left),b=Math.min(end,right)
      if(!union.some(({lo,hi})=>Math.max(at(lo,a),at(lo,b))<=bottom+eps&&Math.min(at(hi,a),at(hi,b))>=top-eps))return false
    }
    return true
  }
}

export const openingShader=`
  uniform sampler2D openings;
  vec4 openingAt(int index){
    return texelFetch(openings,ivec2(index%256,index/256),0);
  }
`
