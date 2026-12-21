// Look for visible area shared by two triangles in one local coordinate
// system. A common edge or a back-to-back join between solids is legal.
// Works on indexed and unindexed BufferGeometry, including sloping faces.
import {BackSide,Box3,DoubleSide,InstancedMesh,SkinnedMesh,Matrix4,Mesh,Vector3,type BufferGeometry,type Material,type Object3D} from 'three'

type VertexIds=readonly [number,number,number]
type Points=readonly [Vector3,Vector3,Vector3]
type Intersection=[number,number]
type Triangle={
  i:number
  normal:Vector3
  p:Points
  min:Vector3
  max:Vector3
}
type Options={
  epsilon?:number
  include?:(normal:Vector3,ids:VertexIds)=>boolean
  backfaces?:boolean
}

function overlaps(a:Triangle,b:Triangle,epsilon:number):boolean{
  // The separating axes in the plane are perpendicular to the six edges.
  const axis=new Vector3()
  for(const t of [a,b])for(let i=0;i<3;i++){
    axis.subVectors(t.p[(i+1)%3],t.p[i]).cross(t.normal).normalize()
    const x=a.p.map(p=>p.dot(axis)),y=b.p.map(p=>p.dot(axis))
    if(Math.min(Math.max(...x),Math.max(...y))-Math.max(Math.min(...x),Math.min(...y))<=epsilon)return false
  }
  return true
}

export function coplanar(geometry:BufferGeometry,{epsilon=1e-4,include=()=>true,backfaces=false}:Options={}):Intersection[]{
  const pos=geometry.getAttribute('position'),index=geometry.getIndex(),triangles:Triangle[]=[]
  for(let i=0;i<(index??pos).count;i+=3){
    const ids:VertexIds=index?[index.getX(i),index.getX(i+1),index.getX(i+2)]:[i,i+1,i+2]
    const p:Points=[
      new Vector3().fromBufferAttribute(pos,ids[0]),
      new Vector3().fromBufferAttribute(pos,ids[1]),
      new Vector3().fromBufferAttribute(pos,ids[2]),
    ]
    const normal=new Vector3().subVectors(p[1],p[0]).cross(new Vector3().subVectors(p[2],p[0]))
    if(normal.lengthSq()<1e-18)continue
    normal.normalize()
    if(!include(normal,ids))continue
    const min=p[0].clone().min(p[1]).min(p[2]),max=p[0].clone().max(p[1]).max(p[2])
    triangles.push({i:i/3,normal,p,min,max})
  }
  const hits:Intersection[]=[]
  compare(triangles,epsilon,()=>backfaces,(a,b)=>hits.push([a.i,b.i]))
  return hits
}

function compare<T extends Triangle>(triangles:T[],epsilon:number,bothSides:(a:T,b:T)=>boolean,hit:(a:T,b:T)=>void){
  triangles.sort((a,b)=>a.min.x-b.min.x)
  for(const [i,a] of triangles.entries()){
    const d=a.normal.dot(a.p[0])
    for(let j=i+1;j<triangles.length;j++){
      const b=triangles[j]
      if(b.min.x>a.max.x+epsilon)break
      if(a.max.y<b.min.y-epsilon||a.min.y>b.max.y+epsilon||a.max.z<b.min.z-epsilon||a.min.z>b.max.z+epsilon)continue
      const facing=a.normal.dot(b.normal)
      if((bothSides(a,b)?Math.abs(facing):facing)<1-1e-8)continue
      if(b.p.some(p=>Math.abs(a.normal.dot(p)-d)>epsilon))continue
      if(overlaps(a,b,epsilon))hit(a,b)
    }
  }
}

type SceneFace=Triangle & {mesh:Mesh;instance?:number;material:Material}

// Snapshot the assembled static geometry. Compare different batches as well
// as triangles within one draw. Keep the original face IDs for diagnosis.
export function sceneOverlaps(root:Object3D,bounds?:Box3,epsilon=1e-4,include:(mesh:Mesh)=>boolean=()=>true){
  const faces:SceneFace[]=[],hits:[SceneFace,SceneFace][]=[]
  root.updateWorldMatrix(true,true)
  const matrix=new Matrix4(),box=new Box3()
  root.traverseVisible((mesh)=>{
    if(!(mesh instanceof Mesh)||mesh instanceof SkinnedMesh||!include(mesh))return
    const geometry:BufferGeometry=mesh.geometry
    const pos=geometry.getAttribute('position'),index=geometry.index
    if(!pos)return
    const {start,count}=geometry.drawRange
    const groups=Array.isArray(mesh.material)?geometry.groups:[{start:0,count:Infinity,materialIndex:0}]
    const instanced=mesh instanceof InstancedMesh
    for(let n=0;n<(instanced?mesh.count:1);n++){
      if(instanced){
        mesh.getMatrixAt(n,matrix)
        matrix.premultiply(mesh.matrixWorld)
      }else matrix.copy(mesh.matrixWorld)
      if(bounds){
        if(!geometry.boundingBox)geometry.computeBoundingBox()
        if(!box.copy(geometry.boundingBox!).applyMatrix4(matrix).intersectsBox(bounds))continue
      }
      const mirrored=matrix.determinant()<0
      const vertex=(i:number)=>new Vector3().fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(matrix)
      for(const group of groups){
        const material:Material=Array.isArray(mesh.material)?mesh.material[group.materialIndex??0]:mesh.material
        if(!material?.visible||material.transparent||!material.depthTest||!material.depthWrite||
          material.polygonOffset&&(material.polygonOffsetUnits||material.polygonOffsetFactor))continue
        const end=Math.min(start+count,group.start+group.count,(index??pos).count)
        for(let i=Math.max(start,group.start);i+2<end;i+=3){
          const p:Points=[vertex(i),vertex(i+1),vertex(i+2)]
          box.makeEmpty().expandByPoint(p[0]).expandByPoint(p[1]).expandByPoint(p[2])
          if(bounds&&!bounds.intersectsBox(box))continue
          const normal=new Vector3().subVectors(p[1],p[0]).cross(new Vector3().subVectors(p[2],p[0]))
          if(normal.lengthSq()<1e-18)continue
          normal.normalize()
          if((material.side===BackSide)!==mirrored)normal.negate()
          faces.push({i:i/3,mesh,instance:instanced?n:undefined,material,p,normal,min:box.min.clone(),max:box.max.clone()})
        }
      }
    }
  })
  const both=(a:SceneFace,b:SceneFace)=>a.material.side===DoubleSide||b.material.side===DoubleSide
  compare(faces,epsilon,both,(a,b)=>hits.push([a,b]))
  return hits
}
