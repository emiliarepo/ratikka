import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,ShapeUtils,Vector2} from 'three'
import type {Point} from '../../parts/platforms/frame.js'

type Feature={id:number;points:Point[]}&({width:number}|{height:number})
export interface Surroundings {
  ground:{x:number;z:number;step:number;heights:number[][];holes:number[]}
  features:Feature[]
}

export function groundMesh({ground,features}:Surroundings){
  const group=new Group(),positions:number[]=[],colors:number[]=[],indices:number[]=[]
  const {x,z,step,heights}=ground
  const cols=heights[0].length,holes=new Set(ground.holes)
  function vertex(p:Point,c:Color){
    positions.push(...p)
    colors.push(c.r,c.g,c.b)
  }
  function quad(a:Point,b:Point,c:Point,d:Point,color:Color){
    const i=positions.length/3
    for(const p of [a,b,c,d])vertex(p,color)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  const sea=new Color(0x688da1),grass=new Color(0x7f925f),rock=new Color(0x86867a)
  for(const [j,row] of heights.entries())for(const [i,y] of row.entries()){
    const k=j*cols+i
    const slope=Math.abs(y-(row[i+1]??y))+Math.abs(y-(heights[j+1]?.[i]??y))
    vertex([x+i*step,y,z+j*step],y<.45&&x+i*step>8850&&x+i*step<9480?sea:slope>2?rock:grass)
    if(i&&j&&!holes.has((j-1)*(cols-1)+i-1))indices.push(k-cols-1,k-cols,k,k,k-1,k-cols-1)
  }
  // Back the cut cells below rail level. Never span a portal with the
  // original high corner of a road embankment.
  for(const cell of holes){
    const j=Math.floor(cell/(cols-1)),i=cell%(cols-1)
    const a=x+i*step,b=z+j*step
    const h=Math.min(heights[j][i],heights[j][i+1],heights[j+1][i],heights[j+1][i+1])-.05
    quad([a,h,b],[a+step,h,b],[a+step,h,b+step],[a,h,b+step],rock)
    if(a<8880)continue
    const corners:Point[]=[[a,heights[j][i],b],[a+step,heights[j][i+1],b],
      [a+step,heights[j+1][i+1],b+step],[a,heights[j+1][i],b+step]]
    for(const [k,offset] of [1-cols,1,cols-1,-1].entries()){
      if(holes.has(cell+offset))continue
      const p=corners[k],q=corners[(k+1)%4]
      quad(p,q,[q[0],h,q[2]],[p[0],h,p[2]],rock)
    }
  }
  const road=new Color(0x515356),path=new Color(0xb7b5af),roof=new Color(0x626669)
  const walls=[0xc4b49e,0xd4cdc1,0x966d5c,0xa9a59e].map(c=>new Color(c))
  for(const f of features){
    const points=f.points
    if('height' in f){
      const top=points.slice(0,-1).map(([a,b,c]):Point=>[a,b+f.height,c])
      const offset=positions.length/3
      for(const p of top)vertex(p,roof)
      for(const triangle of ShapeUtils.triangulateShape(top.map(([x,,z])=>new Vector2(x,z)),[]))
        indices.push(...triangle.map(i=>i+offset))
      for(let i=0;i<top.length;i++){
        const color=walls[f.id%walls.length].clone()
        const [a,,b]=points[i],[c,,d]=points[i+1]
        color.multiplyScalar(.6+.32*Math.abs(c-a)/(Math.hypot(c-a,d-b)||1))
        quad(points[i],points[i+1],top[(i+1)%top.length],top[i],color)
      }
    }else{
      for(let i=1;i<points.length;i++){
        const [a,h,b]=points[i-1],[c,k,d]=points[i]
        const scale=f.width/(2*Math.hypot(c-a,d-b))
        if(!Number.isFinite(scale))continue
        const u=(b-d)*scale,v=(c-a)*scale
        quad([a+u,h,b+v],[c+u,k,d+v],[c-u,k,d-v],[a-u,h,b-v],f.width===2?path:road)
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  group.add(new Mesh(geometry,new MeshBasicMaterial({side:DoubleSide,vertexColors:true})))
  return group
}
