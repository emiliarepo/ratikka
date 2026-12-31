import * as T from 'three'
import {snowMaterial} from './banks.js'

const THICK=.2
type Surface=Pick<T.BufferGeometry,'index'|'getAttribute'>

/**
 * Give the snow on roofs an edge. Walk the open edges of every roof and hang a
 * rounded lip of snow over them. Returns positions and heights in the lip.
 */
export function roofLip(geometry:Surface,x0:number,z0:number){
  const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),type=geometry.getAttribute('houseInfo')
  const index=geometry.index,count=index?.count??position.count,corner=(n:number)=>index?index.getX(n):n
  const points=new Map<number,number>(),edges=new Map<number,number>()
  const point=(v:number)=>{
    // Centimetres within the tile fit one exact integer.
    const key=(Math.round((position.getX(v)-x0)*50)+20000)*4e8+(Math.round((position.getZ(v)-z0)*50)+4000)*2e4+Math.round(position.getY(v)*50)+2000
    let id=points.get(key)
    if(id===undefined)points.set(key,id=points.size)
    return id
  }
  for(let n=0;n<count;n+=3){
    const a=corner(n)
    if(type.getX(a)>=0||normal.getY(a)<.55)continue
    const ids=[point(a),point(corner(n+1)),point(corner(n+2))]
    for(let e=0;e<3;e++){
      const p=ids[e],q=ids[(e+1)%3],key=Math.min(p,q)*4194304+Math.max(p,q)
      edges.set(key,edges.has(key)?-1:n+e)
    }
  }
  const at:number[]=[],up:number[]=[],rise:number[]=[],faces:number[]=[]
  for(const found of edges.values()){
    if(found<0)continue
    const tri=found-found%3,e=found%3,a=corner(found),b=corner(tri+(e+1)%3),c=corner(tri+(e+2)%3)
    const ax=position.getX(a),ay=position.getY(a),az=position.getZ(a)
    const dx=position.getX(b)-ax,dy=position.getY(b)-ay,dz=position.getZ(b)-az,l=Math.hypot(dx,dz)
    if(l<.7)continue
    let ox=dz/l,oz=-dx/l
    const cx=position.getX(c)-ax,cz=position.getZ(c)-az
    if(ox*cx+oz*cz>0){ox=-ox;oz=-oz}
    // Follow the slope inwards, so the lip runs out on the roof.
    const nx=normal.getX(a),ny=normal.getY(a),nz=normal.getZ(a),fall=(ox*nx+oz*nz)/ny
    const parts=Math.max(1,Math.min(12,Math.round(l/2.6)))
    for(let s=0;s<=parts;s++){
      const t=s/parts,x=ax+dx*t,y=ay+dy*t,z=az+dz*t
      const h=THICK*(.72+.6*(.5+.5*Math.sin(x*1.9+z*2.7)*Math.cos(z*1.1-x*.7)))
      const base=at.length/3
      for(const [out,lift,ny2,r] of [[.05,-.05,-.2,0],[.13,h*.45,.25,.5],[.02,h,.85,1],[-.6,.015+.6*fall,1,.8]] as const){
        at.push(x+ox*out,y+lift,z+oz*out)
        const w=Math.sqrt(1-Math.min(1,ny2*ny2))
        up.push(ox*w,ny2,oz*w)
        rise.push(r)
      }
      if(s)for(let j=0;j<3;j++){
        const p=base-4+j,q=base+j
        faces.push(p,q,p+1,p+1,q,q+1)
      }
    }
  }
  return {position:new Float32Array(at),normal:new Float32Array(up),rise:new Float32Array(rise),index:faces}
}

/** Snow on the roof edges of nearby blocks, one block at a time. */
export function createRoofs(shared:Record<string,T.IUniform<unknown>>){
  const group=new T.Group(),lips=new Map<string,{source:T.BufferGeometry;mesh:T.Mesh|null}>()
  group.name='Räystäslumi'
  let material:T.Material|undefined
  function drop(key:string){
    const lip=lips.get(key)
    lip?.mesh?.removeFromParent()
    lip?.mesh?.geometry.dispose()
    lips.delete(key)
  }
  return {
    group,
    update(eye:{x:number;z:number},active:ReadonlyMap<string,{tile:{x:number;z:number};house?:T.Mesh|null}>,on:boolean,simple:boolean,share=1){
      group.visible=on&&share>0
      // It grows out of the roof.
      group.position.y=-.32*(1-share)
      const reach=simple?70:170
      const away=(tile:{x:number;z:number})=>Math.hypot(Math.max(0,Math.abs(tile.x+96-eye.x)-96),Math.max(0,Math.abs(tile.z+96-eye.z)-96))
      for(const [key,lip] of lips){
        const row=active.get(key)
        if(!on||!row||row.house?.geometry!==lip.source||away(row.tile)>reach+60)drop(key)
      }
      if(!on)return
      let next:string|undefined,best=reach
      for(const [key,{tile,house}] of active)if(house&&!lips.has(key)&&away(tile)<best){best=away(tile);next=key}
      const row=next===undefined?undefined:active.get(next)
      if(next===undefined||!row?.house)return
      const {position,normal,rise,index}=roofLip(row.house.geometry,row.tile.x,row.tile.z)
      let mesh:T.Mesh|null=null
      if(index.length){
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.BufferAttribute(position,3))
        g.setAttribute('normal',new T.BufferAttribute(normal,3))
        g.setAttribute('rise',new T.BufferAttribute(rise,1))
        g.setIndex(index)
        g.computeBoundingSphere()
        mesh=new T.Mesh(g,material??=snowMaterial(shared,false))
        mesh.receiveShadow=true
        mesh.matrixAutoUpdate=false
        group.add(mesh)
      }
      lips.set(next,{source:row.house.geometry,mesh})
    },
    dispose(){for(const key of [...lips.keys()])drop(key);material?.dispose()}
  }
}
