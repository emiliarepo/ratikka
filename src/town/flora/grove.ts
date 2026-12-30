import {Color,Group,type BufferGeometry,InstancedMesh,Matrix4,type InstancedBufferAttribute} from 'three'
import {bareTree,evergreen,formsOf,growAll,habits,kindOf} from './habits.js'
import {foliage,type Rgb} from './seasons.js'
import type {Year} from '../../render/year.js'
import type {Season} from './atlas.js'
import {bareReach,sparing,type FloraUniforms} from './shader.js'
import {SHADE} from '../../render/shadows.js'
import {initialLevel} from '../../render/levels.js'
import {RINGS} from './timber.js'
import type {WoodMaterial} from './wood.js'

/** The trees of one species in a tile. `mesh` holds where they stand. */
export interface Stand {mesh:InstancedMesh;id:number;seeds:Int32Array}
/** The lightest copy of a tree throws the shadow of all of them. */
const CAST=RINGS.length-1,STEP=3,WHITE=new Color(1,1,1)
/** The most that a dense wood spares, and how much that may change in one picture, so that nobody sees it. */
const DENSE=4,EASE=.01
/** Three shares of a colour in two numbers: red before the point and blue after it, and then green. */
const SHADOW:Rgb=[0,-1,0],packed=([r,g,b]:Rgb):[number,number]=>[Math.round(r*255)+Math.min(.99,b),g]

/** Ultra grows several different trees of each kind. */
const formOf=(id:number,seed:number)=>(Math.imul(seed^0x2545f491,2246822519)>>>16)%formsOf(id,initialLevel.deep?3:1)
/** The order in which they grow. Those that stand along the streets come first, and other trees of the same kinds last. */
const nursery=()=>{
  const ids=Object.keys(habits).map(Number).sort((a,b)=>b-a),deep=initialLevel.deep?3:1
  return [0,1,2].flatMap(form=>ids.filter(id=>form<formsOf(id,deep)).map(id=>[id,form] as const))
}

/** Trees around the eye, with all of their twigs and leaves nearby and fewer of them further away. */
/** `close` is the material of the copy nearby. */
export function createGrove(material:WoodMaterial,close:WoodMaterial,{reach,sparing:spare}:Pick<FloraUniforms,'reach'|'sparing'>){
  const group=new Group(),stands=new Set<Stand>(),matrix=new Matrix4()
  const drawn=new Map<string,InstancedMesh>()
  const grown=new Set<string>()
  /** How much further than usual grown trees stand while a year goes by, as a flat picture cannot shed its leaves. */
  let year:Year|undefined,tinted=NaN
  /** Triangles that all of them may have. In a dense wood each tree gets fewer, and they end earlier. */
  const most=()=>(initialLevel.deep?4.5e6:1e6)*(year?2:1),end=()=>year?Math.max(150,bareReach()):bareReach()
  let season:Season='summer',stale=true,lastX=Infinity,lastZ=Infinity,wanted=sparing(),built=0
  group.name='Grown trees'
  /** What a tree shows in this season. Leaves hide the last twigs in summer. */
  function dress({geometry}:InstancedMesh,id:number){geometry.setDrawRange(...range(id,geometry))}
  function range(id:number,{userData,index}:BufferGeometry):[start:number,count:number]{
    const {twigs,wood}=userData as {twigs:number;wood:number},start=season==='summer'&&!year&&!evergreen(id)?twigs:0
    return [start,((year?!year.leaves:season==='winter')&&!evergreen(id)?wood:index?.count??0)-start]
  }
  group.matrixAutoUpdate=false
  const triangles=(id:number,ring:number)=>range(id,bareTree(id)[ring])[1]/3
  /** Room for `count` trees of one form in a ring. */
  function room(id:number,form:number,ring:number,count:number){
    const key=id+':'+form+':'+ring,old=drawn.get(key)
    if(old&&old.instanceMatrix.count>=count)return old
    let size=8
    while(size<count)size*=2
    if(old){group.remove(old);old.dispose()}
    const mesh=new InstancedMesh(bareTree(id,form)[ring],ring?material:close,size)
    mesh.setColorAt(0,WHITE)
    // It goes with the eye, and the eye is always among the trees that it holds.
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    if(ring===CAST){
      mesh.castShadow=true
      mesh.layers.set(SHADE)
    }
    mesh.matrixAutoUpdate=false
    drawn.set(key,mesh)
    dress(mesh,id)
    group.add(mesh)
    return mesh
  }
  /** Which copy a tree shows at a distance. */
  const copy=(d:number,k:number)=>initialLevel.deep&&d*k<RINGS[1]?0:d*k<RINGS[2]?1:d*k<RINGS[3]?2:3
  /** Never so near that a flat picture stands among the trees beside the eye. */
  const endOf=(k:number)=>Math.max(initialLevel.deep?54:0,end()*(sparing()/k)**.7)
  /** How much to spare so that these trees, by species and distance, do not have too many triangles. */
  function spared(trees:readonly (readonly [id:number,d:number])[]){
    let k=sparing()
    for(;k<DENSE*sparing();k*=1.12){
      let sum=0
      for(const [id,d] of trees)if(d<endOf(k)+STEP)sum+=triangles(id,copy(d,k))+triangles(id,CAST)
      if(sum<most())break
    }
    return k
  }
  /** The leaves of one tree. While a year goes by they are those of summer until they are down, and then young ones that grow up. */
  function colour(id:number,seed:number):Rgb{
    if(!year)return foliage(id,season,seed)
    const old=foliage(id,'summer',seed),new_=foliage(id,'spring',seed),own=((Math.imul(seed,1640531527)>>>24)/255-.5)*.3,k=Math.max(0,Math.min(1,year.young*(1.3)-.15+(year.young>0&&year.young<1?own:0)))
    return [old[0]+(new_[0]-old[0])*k,old[1]+(new_[1]-old[1])*k,old[2]+(new_[2]-old[2])*k]
  }
  function follow(x:number,z:number){
    if(!grown.size)return
    const far=(x-lastX)**2+(z-lastZ)**2
    spare.value+=Math.max(-EASE,Math.min(EASE,wanted-spare.value))
    reach.value=endOf(spare.value)
    if(!stale&&far<STEP*STEP&&Math.abs(spare.value-built)<EASE*5)return
    lastX=x;lastZ=z;stale=false
    const near:[Stand,number,number][]=[],trees:[number,number][]=[]
    for(const stand of stands){
      if(!grown.has(stand.id+':0'))continue
      // A tile hangs in the city a little after it was made.
      if(!stand.mesh.parent?.parent){stale=true;continue}
      const {array}=stand.mesh.instanceMatrix
      for(let i=0;i<stand.seeds.length;i++){
        const d=Math.hypot(array[i*16+12]-x,array[i*16+14]-z)
        if(d>end()+STEP)continue
        near.push([stand,i,d])
        trees.push([stand.id,d])
      }
    }
    wanted=spared(trees)
    // Nobody sees the change after a jump to another place.
    if(!(far<40**2)){spare.value=wanted;reach.value=endOf(wanted)}
    built=spare.value
    const found=new Map<string,[Stand,number][]>()
    for(const [stand,i,d] of near){
      if(d>reach.value+STEP)continue
      const own=formOf(stand.id,stand.seeds[i]),form=grown.has(stand.id+':'+own)?own:0
      for(const ring of [copy(d,built),CAST]){
        const key=stand.id+':'+form+':'+ring,list=found.get(key)
        if(list)list.push([stand,i])
        else found.set(key,[[stand,i]])
      }
    }
    for(const [key,mesh] of drawn)if(!found.has(key)){mesh.count=0;mesh.visible=false}
    for(const [key,list] of found){
      const [id,form,ring]=key.split(':').map(Number),mesh=room(id,form,ring,list.length),tints=mesh.instanceColor as InstancedBufferAttribute
      for(const [n,[stand,i]] of list.entries()){
        mesh.setMatrixAt(n,matrix.fromArray(stand.mesh.instanceMatrix.array,i*16))
        tints.setXYZ(n,kindOf(id)+.43+(Math.imul(stand.seeds[i],2654435761)>>>24)/255*.14,...packed(ring===CAST?SHADOW:colour(id,stand.seeds[i])))
      }
      mesh.count=list.length
      mesh.visible=true
      mesh.instanceMatrix.needsUpdate=tints.needsUpdate=true
    }
  }
  function swap(){
    for(const {mesh,id} of stands)mesh.visible=!grown.has(id+':0')
    for(const [key,mesh] of drawn)dress(mesh,parseInt(key))
    group.visible=grown.size>0
    stale=true
  }
  swap()
  let growing:Promise<void>|undefined
  /** Until one tree of every kind stands. The others come later and nobody waits for them. */
  const grow=()=>growing??=new Promise(done=>{
    const all=nursery(),needed=new Set(all.filter(([,form])=>!form).map(([id])=>id))
    growAll(all,(id,form)=>{
      grown.add(id+':'+form)
      swap()
      needed.delete(id)
      if(!needed.size)done()
    })
  })
  return {group,follow,
    plant(stand:Stand){
      stands.add(stand)
      stand.mesh.visible=!grown.has(stand.id+':0')
      stale=true
      return ()=>{stands.delete(stand);stale=true}
    },
    /** Put on the leaves of a season, or none. */
    wear(next:Season):Promise<void>{
      season=next
      swap()
      return grow()
    },
    /** Let a year go by, or end it. */
    pass(next?:Year){
      const began=!year!==!next,bare=!year?.leaves!==!next?.leaves
      year=next
      if(began){lastX=Infinity;swap()}
      else if(bare)for(const [key,mesh] of drawn)dress(mesh,parseInt(key))
      if(next&&next.young!==tinted){tinted=next.young;stale=true}
    },
    dispose(){
      for(const mesh of drawn.values())mesh.dispose()
      drawn.clear()
      group.clear()
    }}
}
