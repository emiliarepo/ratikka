import {Color,Group,InstancedMesh,Matrix4,Vector3} from 'three'
import {Batch,footprint} from '../../render/mesh.js'
import {contactShade} from '../../render/dress.js'
import type {SkyUniforms} from '../../render/weather.js'
import {random} from '../../core/random.js'
import {atlas,type Season} from './atlas.js'
import { seasonal, growth } from './seasons.js'
import {floraMaterial,floraUniforms} from './shader.js'
import { crown, species, model, geometry, distant } from './trees.js'

export type Plant=readonly [x:number,y:number,z:number,height:number,species:string,seed:number,id?:string]
export interface FloraFrame {time?:number;season?:Season;wind?:number}

const far=species.length-1
const woody=(id:number)=>id<4||id>=7

export function createFlora(sky?:SkyUniforms) {
  const shade=contactShade()
  let season:Season='summer',fine=false
  const models=species.map((_,i)=>model(i)),uniforms=floraUniforms(sky)
  const map=atlas(models,()=>season,()=>fine)
  const materials=([0,1,2] as const).map(level=>floraMaterial(map,level,uniforms))
  const near=floraMaterial(map,0,uniforms,'out')
  const proxy=floraMaterial(map,2,uniforms,'in')
  const small=floraMaterial(map,2,uniforms,'shrub')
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
    const cell=level===2&&(id===7||id===14)?7:crown[id]
    // Bit 3 selects the pruned pair within the same atlas cell.
    const projection=level===2&&id>=12?cell+8:cell
    out.setRGB(level?Math.min(1.97,red)+projection*2:red,light*sg,light*(.92+r()*.33)*sb)
  }

  function makeTile(plants:readonly Plant[],level=0,blend:boolean|'small'=false,roots=false) {
    const group=new Group(), buckets=new Map<number,[Plant,number][]>()
    const patches=roots?new Batch():undefined
    for(const plant of plants) {
      const id=species.indexOf(plant[4] as typeof species[number])
      if(id<0 || !(plant[3]>0)) continue
      if(patches&&woody(id)){
        const [x,y,z,h]=plant,r=Math.min(1.7,.45+h*.074)
        footprint(patches,matrix.makeTranslation(x,y,z),r,r,.21)
      }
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
        // Neighbours share growing conditions. Leave low gaps between thickets
        // without moving a mapped root or adding instances to a tile.
        const patch=id===4?.73+.19*Math.sin(x*.52+z*.31)+.08*Math.sin(z*.93-x*.24):1
        const w=base*g[0]*patch,d=base*(.86+r()*.28)*g[2]*patch
        const angle=r()*Math.PI*2
        const a=level?0:angle
        matrix.makeRotationY(a).scale(scale.set(w,h*g[1]*patch,level?w:d)).setPosition(x,y,z)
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
    const contact=patches?.add(group,shade,'Tree roots')
    const disposeTile=()=>{
      if(!tiles.delete(group)) return
      for(const [mesh] of meshes) mesh.dispose()
      contact?.geometry.dispose()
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
      uniforms.autumn.value=next==='autumn'?1:0
      uniforms.broadleaf.value=next==='winter'?0:1
      season=next
      map.needsUpdate=true
      for(const tile of tiles.values()) tile.recolour()
    }
  }

  /** High and Ultra draw every leaf and twig, and let more light through them. */
  function detail(on:boolean) {
    if(on===fine)return
    fine=on
    for(const material of [...materials,near,proxy,small])material.detail(on)
    map.needsUpdate=true
  }

  function dispose() {
    for(const tile of [...tiles.values()]) tile.dispose()
    for(const resource of [...shapes,...materials,near,proxy,small,map,shade]) resource.dispose()
  }
  return {makeTile,update,detail,dispose,canopyLight:uniforms.canopyLight,depth:uniforms.depth,eye:(x:number,z:number,radius:number,shrubRadius=0)=>{uniforms.eye.value.set(x,radius,z);uniforms.shrubRadius.value=shrubRadius}}
}
