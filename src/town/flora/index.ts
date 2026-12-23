import {Color,Group,InstancedMesh,Matrix4,Vector3} from 'three'
import { atlas, random, type Season } from './atlas.js'
import { seasonal, growth } from './seasons.js'
import {floraMaterial,floraUniforms,softenEdges} from './shader.js'
import { crown, species, model, geometry, distant } from './trees.js'

export type Plant=readonly [x:number,y:number,z:number,height:number,species:string,seed:number,id?:string]
export interface FloraFrame {time?:number;season?:Season;wind?:number}

const far=species.length-1
const woody=(id:number)=>id<4||id>=7

/** `plain` leaves out what only High shows. */
export function createFlora(plain=false) {
  let season:Season='summer'
  const models=species.map((_,i)=>model(i)),uniforms=floraUniforms()
  const map=atlas(models,()=>season,()=>uniforms.fine.value>0)
  const materials=([0,1,2] as const).map(level=>floraMaterial(map,level,uniforms,undefined,plain))
  const near=floraMaterial(map,0,uniforms,'out',plain)
  const proxy=floraMaterial(map,2,uniforms,'in',plain)
  const small=floraMaterial(map,2,uniforms,'shrub',plain)
  const shapes=[...models.map(geometry),distant(true),distant(false)]
  const tiles=new Map<Group,{dispose:()=>void,recolour:()=>void}>()

  const matrix=new Matrix4(),tint=new Color(),scale=new Vector3()
  // Samples are consumed in a fixed order so tint, size and season stay
  // reproducible at every level of detail.
  function colour(seed:number,id:number,level:number,out:Color) {
    const r=random(Math.imul(seed,2654435761))
    for(let i=0;i<3;i++) r()
    const light=.87+r()*.28
    const [sr,sg,sb]=seasonal(id,season,seed)
    // Red also carries the atlas cell at distance, so keep it below 2.
    const red=light*(.86+r()*.41)*sr
    out.setRGB(level?Math.min(1.97,red)+crown[id]*2:red,light*sg,light*(.92+r()*.33)*sb)
  }

  function makeTile(plants:readonly Plant[],level=0,blend:boolean|'small'=false) {
    const group=new Group(), buckets=new Map<number,[Plant,number][]>()
    for(const plant of plants) {
      const id=species.indexOf(plant[4] as typeof species[number])
      if(id<0 || !(plant[3]>0)) continue
      const key=level?far+level:id
      const bucket=buckets.get(key)
      if(bucket) bucket.push([plant,id])
      else buckets.set(key,[[plant,id]])
    }
    // Pack per-instance species IDs (1B) and seeds (4B) instead of retaining
    // full JS Plant tuple arrays for hundreds of thousands of resident crowns.
    const meshes:[InstancedMesh,Uint8Array,Int32Array][]=[]
    for(const [key,items] of buckets) {
      const count=items.length
      // Far trees turn towards whoever looks, so towards the sun they cast a whole crown.
      const card=level===2&&blend!=='small'
      const mesh=new InstancedMesh(shapes[key],blend==='small'?small:blend?(level===0?near:proxy):materials[level],count)
      const ids=new Uint8Array(count),seeds=new Int32Array(count)
      mesh.castShadow=card || level===0 && (woody(key)||key===4)
      mesh.receiveShadow=level===0
      for(let i=0;i<count;i++){
        const [plant,id]=items[i]
        const [x,y,z,h,,seed]=plant
        ids[i]=id
        seeds[i]=seed
        const r=random(Math.imul(seed,2654435761))
        const g=growth(id,seed)
        const base=h*(.84+r()*.33)*(level?models[id].width:1)
        // Consume the same samples at every level to preserve tree colour.
        const w=base*g[0],d=base*(.86+r()*.28)*g[2]
        const angle=r()*Math.PI*2
        const a=level?0:angle
        matrix.makeRotationY(a).scale(scale.set(w,h*g[1],level?w:d)).setPosition(x,y,z)
        mesh.setMatrixAt(i,matrix)
      }
      mesh.computeBoundingSphere()
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=2
      group.add(mesh)
      meshes.push([mesh,ids,seeds])
    }
    const recolour=()=>{
      for(const [mesh,ids,seeds] of meshes) {
        for(let i=0;i<ids.length;i++){colour(seeds[i],ids[i],level,tint);mesh.setColorAt(i,tint)}
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
    recolour()
    const disposeTile=()=>{
      if(!tiles.delete(group)) return
      for(const [mesh] of meshes) mesh.dispose()
      group.clear()
    }
    tiles.set(group,{dispose:disposeTile,recolour})
    group.userData.dispose=disposeTile
    return group
  }

  function update({time,season:next,wind}:FloraFrame={}) {
    if(typeof time==='number'&&Number.isFinite(time)) uniforms.time.value=time
    if(typeof wind==='number'&&Number.isFinite(wind)) uniforms.wind.value=wind
    if(next && next!==season) {
      uniforms.broadleaf.value=next==='winter'?0:1
      season=next
      map.needsUpdate=true
      for(const tile of tiles.values()) tile.recolour()
    }
  }

  /** High draws every leaf and twig, and lets more light through them. */
  function detail(on:boolean) {
    if(on===uniforms.fine.value>0)return
    uniforms.fine.value=on?1:0
    for(const material of [...materials,near,proxy,small])softenEdges(material,on)
    map.needsUpdate=true
  }

  function dispose() {
    for(const tile of [...tiles.values()]) tile.dispose()
    for(const resource of [...shapes,...materials,near,proxy,small,map]) resource.dispose()
  }
  return {makeTile,update,detail,dispose,canopyLight:uniforms.canopyLight,depth:uniforms.depth,eye:(x:number,z:number,radius:number,shrubRadius=0)=>{uniforms.eye.value.set(x,radius,z);uniforms.shrubRadius.value=shrubRadius}}
}
