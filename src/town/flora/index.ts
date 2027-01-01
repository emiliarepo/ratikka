import {Color,Group,InstancedMesh,type Camera,Matrix4,Vector3,type Texture} from 'three'
import {texture} from 'three/tsl'
import {Batch,footprint} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {contactShade} from '../../render/dress.js'
import {blankDrawing} from '../../render/gpu/nodes.js'
import type {SkyUniforms} from '../../render/weather.js'
import {DAYS,type Year} from '../../render/year.js'
import {surfaceId,type Tile} from '../ground/spatial.js'
import {random} from '../../core/random.js'
import {atlas,type Season} from './atlas.js'
import { FULL, seasonal, growth } from './seasons.js'
import type {PackedSheets} from './packed.js'
import {grows,floraMaterial,floraUniforms} from './shader.js'
import {createFeet} from './feet.js'
import {createLow} from './low.js'
import {createGrove} from './grove.js'
import {habits} from './habits.js'
import {crowdOf,uncrowd} from './crowd.js'
import {WoodMaterial} from './wood.js'
import { crown, species, model, geometry, distant } from './trees.js'

export type Plant=readonly [x:number,y:number,z:number,height:number,species:string,seed:number,id?:string]
export interface FloraFrame {time?:number;season?:Season;year?:Year}

const woody=(id:number)=>id<4||id>=7

/** How far the top of a tree stands off its foot, as a share of the height. Most hardly lean, a few do. */
function leanOf(seed:number){
  const h=Math.imul(seed^0x5bd1e995,2654435761)>>>0,a=(h&1023)/1023*Math.PI*2,most=((h>>>10&1023)/1023)**2*.05
  return [Math.sin(a)*most,Math.cos(a)*most]
}

/** The last two are the slope that a bush stands on, or how far a young tree leans as a share of its height. */
export type Shoot=readonly [...Plant,east?:number,south?:number,/** Which way a tree along a street is turned about its trunk, where any other just has one of its own. */turn?:number,/** How much wider than usual its crown is. */wide?:number]

// Keep the compiler's root and clearance. Only the anonymous undergrowth
// on woodland and scrub can change habit. Planted beds keep their species.
export function understory(plant:Plant,tile:Pick<Tile,'ground'|'dim'|'factor'|'x'|'z'|'h'>):Shoot {
  const [x,y,z,h,kind,seed,id]=plant
  if(kind!=='bush'||id||h<1)return plant
  const ground=surfaceId(tile,x,z)
  if(ground!==2&&ground!==3)return plant
  const i=Math.max(1,Math.min(191,Math.round(x-tile.x)))
  const j=Math.max(1,Math.min(191,Math.round(z-tile.z))),at=i+j*193
  const east=(tile.h[at+1]-tile.h[at-1])*.005,south=(tile.h[at+193]-tile.h[at-193])*.005
  // North-facing banks and woodland retain moisture. Gaps follow the
  // terrain, with individual shoots breaking up the edges of a stand.
  const shade=Math.min(.35,Math.max(-.25,south*.6+(ground===2?.18:0)))
  const patch=Math.sin(.31*x+.17*z+Math.sin(z*.43))*.31+Math.sin(.57*z-.21*x)*.22
  const pick=(Math.imul(seed,2246822519)>>>0)/4294967296
  const vigour=patch+shade+.34*(pick-.5)
  if(vigour<-.18||pick<.19)return [x,y,z,h*(.34+pick*.34),'grass',seed]
  const foot=Math.min(.19,.08+.17*(Math.abs(east)+Math.abs(south)))
  const age=((Math.imul(seed,3266489917)>>>8)&255)/255
  const size=.57+.49*vigour+.76*age*age
  return [x,y-foot,z,Math.min(2.16,h*size+foot),kind,seed,id,east,south]
}

/** With `packed` sheets nothing is painted, unless one of them does not come. Until the first is here there are no leaves. */
export function createFlora(sky?:SkyUniforms,packed?:PackedSheets) {
  const shade=contactShade()
  let season:Season='summer',fine=false
  const models=species.map((_,i)=>model(i)),uniforms=floraUniforms(sky)
  const paint=()=>atlas(models,()=>season)
  let map:Texture=packed?blankDrawing():paint()
  const leaves=texture(map)
  const whole=floraMaterial(leaves,0,uniforms),card=floraMaterial(leaves,2,uniforms)
  const near=floraMaterial(leaves,0,uniforms,'out')
  const proxy=floraMaterial(leaves,2,uniforms,'in')
  const small=floraMaterial(leaves,2,uniforms,'shrub')
  const timber=grows()?new WoodMaterial(uniforms):undefined,close=grows()?new WoodMaterial(uniforms,true):undefined,grove=timber&&close&&createGrove(timber,close,uniforms),feet=grows()?createFeet(uniforms):undefined,low=initialLevel.deep?createLow(uniforms):undefined
  const materials=[whole,card,near,proxy,small]
  const shapes=[...models.map(geometry),distant()]
  const tiles=new Map<Group,{dispose:()=>void,recolour:()=>void}>()

  const nearby=new Set<(x:number,z:number)=>void>()
  const matrix=new Matrix4(),tint=new Color(),scale=new Vector3()
  // Samples are consumed in a fixed order so tint, size and season stay
  // reproducible at every level of detail.
  function colour(seed:number,id:number,level:number,out:Color) {
    const r=random(Math.imul(seed,2654435761))
    for(let i=0;i<3;i++) r()
    const light=.87+r()*.28
    const [sr,sg,sb]=seasonal(id,season,seed)
    // Red also carries the atlas cell at distance, so keep it below 2.
    const red=light*(.9+r()*.22)*sr
    const cell=level===2&&(id===7||id===14)?7:crown[id]
    // Bit 3 selects the pruned pair within the same atlas cell.
    const projection=level===2&&id>=12?cell+8:cell
    out.setRGB(level?Math.min(1.97,red)+projection*2:red,light*sg,light*(.88+r()*.24)*sb)
  }

  function makeTile(plants:readonly Shoot[],level:0|2=0,blend:boolean|'small'=false,roots=false,bed?:(plant:Shoot)=>boolean,/** The trees that bushes stand among. */among:readonly Shoot[]=[]) {
    const paired=initialLevel.compact&&blend===true
    const group=new Group(), buckets=new Map<number,[Shoot,number][]>()
    const patches=roots?new Batch():undefined
    for(const plant of plants) {
      const id=species.indexOf(plant[4] as typeof species[number])
      if(id<0 || !(plant[3]>0)) continue
      // Leave space between the taller shoots in the mown grass.
      if(blend==='small'&&id===5&&!plant[6]&&(Math.imul(plant[5],2246822519)>>>0)<0x98000000)continue
      if(patches&&woody(id)){
        const [x,y,z,h]=plant,r=Math.min(1.7,.45+h*.074)
        footprint(patches,matrix.makeTranslation(x,y,z),r,r,.21)
      }
      // Those that grow have pictures of their own, from every side.
      const key=level?species.length+(grove&&blend!=='small'&&id in habits?1:0):id
      const bucket=buckets.get(key)
      if(bucket) bucket.push([plant,id])
      else buckets.set(key,[[plant,id]])
    }
    // Pack per-instance species IDs (1B) and seeds (4B) instead of retaining
    // full JS Plant tuple arrays for hundreds of thousands of resident crowns.
    const meshes:[InstancedMesh,Uint8Array,Int32Array,Uint8Array?,Float32Array?][]=[],felled:(()=>void)[]=[]
    // What the wood around a far tree takes from its light. The map of the sun ends before it.
    const shaded=(p:Shoot)=>p[3]>0&&(blend==='small'?p[4]==='bush':woody(species.indexOf(p[4] as typeof species[number])))
    const standing=grove&&level?[...plants.filter(shaded),...among]:[],crowd=new Map(standing.length?[...crowdOf(standing.map(([x,y,z,h])=>[x,y,z,h] as const))].map((v,i)=>[standing[i],v]):[])
    for(const [key,items] of buckets) {
      const count=items.length
      // Far trees turn towards whoever looks, so towards the sun they cast a whole crown.
      const sheet=level===2&&blend!=='small'
      const mesh=new InstancedMesh(shapes[Math.min(key,species.length)],paired?card:blend==='small'?small:blend?(level===0?near:proxy):level?card:whole,count)
      const ids=new Uint8Array(count),seeds=new Int32Array(count),bedded=low&&bed?new Uint8Array(count):undefined
      mesh.castShadow=sheet || level===0 && (woody(key)||key===4)
      mesh.receiveShadow=level===0&&!paired
      for(let i=0;i<count;i++){
        const [plant,id]=items[i]
        const [x,y,z,h,,seed,,east,south,faces,wide=1]=plant
        ids[i]=id
        if(bedded&&bed?.(plant))bedded[i]=1
        seeds[i]=seed
        const r=random(Math.imul(seed,2654435761))
        const g=growth(id,seed)
        const base=h*(.84+r()*.33)*(level?models[id].width:1)
        // Consume the same samples at every level to preserve tree colour.
        // Neighbours share growing conditions. Leave low gaps between thickets
        // without moving a mapped root or adding instances to a tile.
        const herb=blend==='small'&&(id===5||id===6)
        const patch=id===4?.73+.19*Math.sin(x*.52+z*.31)+.08*Math.sin(z*.93-x*.24):herb?.61:1
        const tree=woody(id),lean=!tree?[0,0]:east===undefined||south===undefined?leanOf(seed):[east,south]
        // A tree that leans gives up as much width, so it stays within the reach that the map keeps clear.
        const w=base*g[0]*patch*wide*(1-1.6*Math.min(.1,Math.hypot(lean[0],lean[1])))
        const d=tree?w:base*(.86+r()*.28)*g[2]*patch
        // The far picture of a tree knows by the same rule which side of it faces the eye.
        const chance=(x*.43+z*.29)*1.37,turn=faces??(chance-Math.floor(chance))*Math.PI*2
        matrix.makeRotationY(level?0:turn).scale(scale.set(w,h*g[1]*(tree||east===undefined?patch:.91),level?w:d)).setPosition(x,y,z)
        // The card turns about its root in world space. A shear along
        // both terrain axes keeps its lower edge on the bank at any bearing.
        if(!tree&&east!==undefined&&south!==undefined){
          matrix.elements[1]=w*Math.max(-.8,Math.min(.8,east))
          matrix.elements[9]=w*Math.max(-.8,Math.min(.8,south))
        }
        // Nothing reads the last row of a matrix, so there it tells the far picture how much further than usual a tree is turned.
        if(level&&faces!==undefined)matrix.elements[3]=faces-(chance-Math.floor(chance))*Math.PI*2
        matrix.elements[4]+=h*lean[0]
        matrix.elements[6]+=h*lean[1]
        mesh.setMatrixAt(i,matrix)
      }
      mesh.computeBoundingSphere()
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=2
      // The last row again, where the card has no depth, so that no bound of it moves.
      if(crowd.size&&blend!=='small')for(let i=0;i<count;i++)mesh.instanceMatrix.array[i*16+11]=crowd.get(items[i][0])??0
      group.add(mesh)
      // A bush is a card that no shadow falls on, so its colour has the shade of the wood.
      meshes.push([mesh,ids,seeds,bedded,blend==='small'&&crowd.size?Float32Array.from(items,([plant])=>1-.6*uncrowd(crowd.get(plant)??0).cover):undefined])
      if(grove&&key>species.length){
        const row=grove.row(mesh,ids,seeds,blend===true)
        group.add(row.mesh)
        felled.push(row.end)
      }
      if(grove&&blend===true&&!level&&key in habits)felled.push(grove.plant({mesh,id:key,seeds}))
    }
    const recolour=()=>{
      for(const [mesh,ids,seeds,bedded,dim] of meshes) {
        // The near mesh has no species index in the shader. Mark both
        // halves of a bare tree in the sign of the existing blue tint.
        const winter=blend===true&&!initialLevel.compact&&season==='winter',always=blend===true&&!!grove
        for(let i=0;i<ids.length;i++){
          colour(seeds[i],ids[i],level,tint)
          // Red carries the cell of the sheet as well.
          if(dim){const cell=Math.floor(tint.r/2)*2;tint.setRGB(cell+(tint.r-cell)*dim[i],tint.g*dim[i],tint.b*dim[i])}
          if(winter&&crown[ids[i]]<2||always&&ids[i] in habits||bedded?.[i])tint.b=-tint.b
          // The two signs let the phone draw wood and distant portraits
          // with the same material and the same vertex layout.
          if(paired){
            if(level)tint.b=-tint.b
            else tint.g=-tint.g
          }
          mesh.setColorAt(i,tint)
        }
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
    recolour()
    // Submit only trees whose transition can be seen. Repartition the
    // existing arrays in place, keeping a buffer beyond the fade radius.
    let lastX=Infinity,lastZ=Infinity
    function selectNear(x:number,z:number){
      if((x-lastX)**2+(z-lastZ)**2<16)return
      lastX=x;lastZ=z
      for(const [mesh,ids,seeds] of meshes){
        const transforms=mesh.instanceMatrix,colors=mesh.instanceColor!
        let n=0,changed=false
        for(let i=0;i<ids.length;i++){
          if((transforms.array[i*16+12]-x)**2+(transforms.array[i*16+14]-z)**2>19**2)continue
          if(i!==n){
            // Each mesh holds one species. Its seed follows the transform.
            const seed=seeds[i];seeds[i]=seeds[n];seeds[n]=seed
            matrix.fromArray(transforms.array,n*16)
            transforms.copyAt(n,transforms,i)
            mesh.setMatrixAt(i,matrix)
            mesh.getColorAt(n,tint)
            colors.copyAt(n,colors,i)
            mesh.setColorAt(i,tint)
            changed=true
          }
          n++
        }
        mesh.count=n
        mesh.visible=n>0
        if(changed)transforms.needsUpdate=colors.needsUpdate=true
      }
    }
    if(paired&&!level){
      nearby.add(selectNear)
      selectNear(uniforms.eye.value.x,uniforms.eye.value.z)
    }
    const contact=patches?.add(group,shade,'Tree roots')
    const disposeTile=()=>{
      if(!tiles.delete(group)) return
      nearby.delete(selectNear)
      for(const fell of felled)fell()
      for(const [mesh] of meshes) mesh.dispose()
      contact?.geometry.dispose()
      group.clear()
    }
    tiles.set(group,{dispose:disposeTile,recolour})
    group.userData.dispose=disposeTile
    return group
  }

  /** While a year goes by nothing is painted or built. The flat pictures far away have a bare sheet beside the one that they wear. */
  let bare:Texture|undefined,passing=false,worn:Season='summer'
  function pass(year:Year|undefined){
    grove?.pass(year)
    if(!year){
      if(!passing)return
      passing=false
      uniforms.passing.value=0
      leaves.value=map
      for(const material of materials)material.wear(map)
      uniforms.sheet.value++
      bare?.dispose()
      bare=undefined
      if(worn!==season)turn(worn)
      else dressed(season)
      return
    }
    bare??=atlas(models,()=>'winter')
    if(!passing){
      passing=true
      worn=season
      uniforms.passing.value=1
      if(season!=='summer')turn('summer')
    }
    uniforms.autumn.value=year.turned
    uniforms.broadleaf.value=1-year.snow
    uniforms.leaves.value=year.leaves
    uniforms.leafSize.value=year.leafSize
    const sheet=year.leaves<.35&&year.day<DAYS?bare:map
    if(leaves.value!==sheet){
      leaves.value=sheet
      uniforms.sheet.value++
      for(const material of materials)material.wear(sheet)
    }
  }
  function update({time,season:next,year}:FloraFrame={}) {
    if(typeof time==='number'&&Number.isFinite(time)) uniforms.time.value=time
    if(year||passing)pass(year)
    if(!next||year)return
    if(packed)void load(next)
    else if(next!==season)turn(next)
  }
  function dressed(next:Season){
    uniforms.autumn.value=next==='autumn'?1:0
    uniforms.broadleaf.value=next==='winter'?0:1
    ;[uniforms.leaves.value,uniforms.leafSize.value]=FULL[next]
  }
  function turn(next:Season){
    dressed(next)
    for(const shape of shapes)if(shape.userData.winter!==undefined)
      shape.setDrawRange(0,next==='winter'?shape.userData.winter:Infinity)
    season=next
    if(!packed)map.needsUpdate=true
    for(const tile of tiles.values()) tile.recolour()
    if(grove)loading=grove.wear(next)
  }
  function wear(sheet:Texture){
    const old=map
    leaves.value=map=sheet
    uniforms.sheet.value++
    for(const material of materials)material.wear(sheet)
    old.dispose()
  }

  let wanted:Season|undefined,loading=Promise.resolve()
  /** Fetch the sheet of a season. The trees change with it and not before. */
  function load(next:Season){
    if(!packed&&next!==season)turn(next)
    else if(grove)loading=grove.wear(next)
    if(!packed||next===wanted)return loading
    wanted=next
    return loading=packed(next).then(sheet=>{
      if(next!==wanted)return sheet.dispose()
      wear(sheet)
      turn(next)
    },(fault:unknown)=>{
      if(next!==wanted||!packed)return
      console.warn('The trees are painted here,',fault)
      packed=undefined
      turn(next)
      wear(paint())
    })
  }

  /** Wait for the sheet, but no longer than so many milliseconds. */
  async function ready(patience=Infinity){
    let timer:ReturnType<typeof setTimeout>|undefined
    await Promise.race([loading,new Promise<void>(done=>{if(patience<Infinity)timer=setTimeout(done,patience)})])
    clearTimeout(timer)
  }

  /** High and Ultra draw every leaf and twig, and let more light through them. */
  function detail(on:boolean) {
    if(on===fine)return
    fine=on
    for(const material of materials)material.detail(on)
  }

  function dispose() {
    wanted=undefined
    for(const tile of [...tiles.values()]) tile.dispose()
    for(const resource of [...shapes,...materials,map,shade]) resource.dispose()
    grove?.dispose()
    feet?.dispose()
    low?.dispose()
    timber?.dispose()
    close?.dispose()
  }
  return {/** Whether all trees are ready for a year to go by. */get passes(){return !grove||grove.passes},makeTile,feet,low,grove:grove?.group,/** The trees that panes and puddles show in their place. */glimpse:grove?.glimpse,/** Draws a picture with only those grown trees that its camera sees. */seen:<T>(camera:Camera,draw:()=>T)=>grove?grove.seen(camera,draw):draw(),update,load,ready,detail,dispose,uniforms,canopyLight:uniforms.canopyLight,depth:uniforms.depth,eye:(x:number,z:number,radius:number,shrubRadius=0,able?:(mesh:InstancedMesh)=>boolean)=>{for(const select of nearby)select(x,z);grove?.follow(x,z,able);uniforms.eye.value.set(x,radius,z);uniforms.shrubRadius.value=shrubRadius}}
}
