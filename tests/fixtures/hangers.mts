import {Mesh,Vector3,type Object3D} from 'three'

type Triangle=readonly number[]
export interface Hanger {
  x:number;z:number;
  /** Its sides along x and z. */
  size:readonly [number,number]
  floor:number;bottom:number;top:number
  /** Metres of air between its top and the next thing above it. */
  gap:number
  /** Heights where it passes through something else. */
  through:number[]
}

const cell=2,key=(x:number,z:number)=>Math.floor(x/cell)+'_'+Math.floor(z/cell)

/** The height of a triangle over a point, or nothing beside it or on its edge-on side. */
function over([ax,ay,az,bx,by,bz,cx,cy,cz]:Triangle,x:number,z:number){
  const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz)
  if(Math.abs(d)<1e-7)return
  const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d
  if(u< -1e-4||v< -1e-4||u+v>1.0001)return
  return u*ay+v*by+(1-u-v)*cy
}

/** Every thin upright rod with a clear drop below it, and what it reaches. */
export function hangers(roots:readonly Object3D[]):Hanger[]{
  const cells=new Map<string,Triangle[]>(),thin:Triangle[]=[],v=new Vector3()
  for(const root of roots){
    root.updateMatrixWorld(true)
    root.traverse(o=>{
      if(!(o instanceof Mesh))return
      const p=o.geometry.getAttribute('position'),index=o.geometry.index
      if(!p)return
      for(let i=0,n=index?index.count:p.count;i<n;i+=3){
        const t:number[]=[]
        for(let k=0;k<3;k++){
          v.fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld)
          t.push(v.x,v.y,v.z)
        }
        const x0=Math.min(t[0],t[3],t[6]),x1=Math.max(t[0],t[3],t[6]),z0=Math.min(t[2],t[5],t[8]),z1=Math.max(t[2],t[5],t[8])
        const y0=Math.min(t[1],t[4],t[7]),y1=Math.max(t[1],t[4],t[7])
        if(Math.hypot(x1-x0,z1-z0)<.12){
          if(y1-y0>.1)thin.push(t)
          else continue
        }
        for(let a=Math.floor(x0/cell);a<=Math.floor(x1/cell);a++)for(let b=Math.floor(z0/cell);b<=Math.floor(z1/cell);b++){
          const k=a+'_'+b,list=cells.get(k)
          if(list)list.push(t)
          else cells.set(k,[t])
        }
      }
    })
  }
  const rods=new Map<string,{x0:number;x1:number;z0:number;z1:number;bottom:number;top:number}>()
  for(const t of thin){
    const x=(Math.min(t[0],t[3],t[6])+Math.max(t[0],t[3],t[6]))/2,z=(Math.min(t[2],t[5],t[8])+Math.max(t[2],t[5],t[8]))/2
    const bottom=Math.min(t[1],t[4],t[7]),top=Math.max(t[1],t[4],t[7])
    const near=[-1,0,1].flatMap(a=>[-1,0,1].map(b=>[Math.round(x/.12)+a,Math.round(z/.12)+b,Math.round(top/.02),Math.round(bottom/.02)].join('_')))
    const found=near.map(k=>rods.get(k)).find(Boolean)
    const rod=found??{x0:x,x1:x,z0:z,z1:z,bottom,top}
    if(!found)rods.set(near[4],rod)
    rod.x0=Math.min(rod.x0,x);rod.x1=Math.max(rod.x1,x);rod.z0=Math.min(rod.z0,z);rod.z1=Math.max(rod.z1,z)
  }
  const found:Hanger[]=[]
  for(const {x0,x1,z0,z1,bottom,top} of rods.values()){
    const x=(x0+x1)/2,z=(z0+z1)/2,near=cells.get(key(x,z))??[]
    let floor=-Infinity,above=Infinity
    const through:number[]=[]
    for(const t of near){
      const y=over(t,x,z)
      if(y===undefined)continue
      const wide=Math.max(Math.hypot(t[0]-t[3],t[2]-t[5]),Math.hypot(t[3]-t[6],t[5]-t[8]),Math.hypot(t[6]-t[0],t[8]-t[2]))
      const area=Math.abs((t[3]-t[0])*(t[8]-t[2])-(t[6]-t[0])*(t[5]-t[2]))
      if(y<bottom+.05&&area/wide>.4)floor=Math.max(floor,y)
      if(y>bottom+.1&&y<top-.12)through.push(y)
      if(y>=top-.12)above=Math.min(above,y)
    }
    // Where a rod ends flush with a ceiling, the ceiling is cut out over it. Its edge is right beside the rod.
    for(const a of [x0-.02,x1+.02])for(const b of [z0-.02,z1+.02])for(const t of cells.get(key(a,b))??[]){
      const y=over(t,a,b)
      if(y!==undefined&&Math.abs(y-top)<.03)above=Math.min(above,y)
    }
    if(bottom-floor<1.8)continue
    found.push({x,z,size:[x1-x0,z1-z0],floor,bottom,top,gap:above-top,through})
  }
  return found
}
