import {Color,Group,InstancedMesh,Matrix4,type InstancedBufferAttribute} from 'three'
import {bareTree,evergreen,habits,kindOf} from './habits.js'
import {foliage,type Rgb} from './seasons.js'
import type {Season} from './atlas.js'
import {bareReach} from './shader.js'
import {SHADE} from '../../render/shadows.js'
import {initialLevel} from '../../render/levels.js'
import {RINGS,sparing} from './timber.js'
import type {WoodMaterial} from './wood.js'

/** The trees of one species in a tile. `mesh` holds where they stand. */
export interface Stand {mesh:InstancedMesh;id:number;seeds:Int32Array}
/** The far copy of a tree throws the shadow of all of them. */
const CAST=3,STEP=3,WHITE=new Color(1,1,1)
/** Three shares of a colour in two numbers: red before the point and blue after it, and then green. */
const packed=([r,g,b]:Rgb):[number,number]=>[Math.round(r*255)+Math.min(.99,b),g]

/** Trees around the eye, with all of their twigs and leaves nearby and fewer of them further away. */
export function createGrove(material:WoodMaterial){
  const group=new Group(),stands=new Set<Stand>(),matrix=new Matrix4()
  const drawn=new Map<string,InstancedMesh>()
  let season:Season='summer',grown=false,stale=true,lastX=Infinity,lastZ=Infinity
  group.name='Grown trees'
  /** What a tree shows in this season. Leaves hide the last twigs in summer. */
  function dress(mesh:InstancedMesh,id:number){
    const {geometry}=mesh,{twigs,wood}=geometry.userData as {twigs:number;wood:number}
    if(!evergreen(id))geometry.setDrawRange(season==='summer'?twigs:0,season==='winter'?wood:Infinity)
  }
  group.matrixAutoUpdate=false
  /** Room for `count` trees of a species in a ring. */
  function room(id:number,ring:number,count:number){
    const key=id+':'+ring,old=drawn.get(key)
    if(old&&old.instanceMatrix.count>=count)return old
    let size=8
    while(size<count)size*=2
    if(old){group.remove(old);old.dispose()}
    const mesh=new InstancedMesh(bareTree(id)[Math.min(ring,2)],material,size)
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
  function follow(x:number,z:number){
    if(!grown||!stale&&(x-lastX)**2+(z-lastZ)**2<STEP*STEP)return
    lastX=x;lastZ=z;stale=false
    const most=bareReach()+STEP,found=new Map<string,[Stand,number][]>()
    for(const stand of stands){
      // A tile hangs in the city a little after it was made.
      if(!stand.mesh.parent?.parent){stale=true;continue}
      const {array}=stand.mesh.instanceMatrix
      for(let i=0;i<stand.seeds.length;i++){
        const d=Math.hypot(array[i*16+12]-x,array[i*16+14]-z)
        if(d>most)continue
        for(const ring of [initialLevel.deep&&d<RINGS[1]?0:d*sparing()<RINGS[2]?1:2,CAST]){
          const key=stand.id+':'+ring,list=found.get(key)
          if(list)list.push([stand,i])
          else found.set(key,[[stand,i]])
        }
      }
    }
    for(const [key,mesh] of drawn)if(!found.has(key)){mesh.count=0;mesh.visible=false}
    for(const [key,list] of found){
      const [id,ring]=key.split(':').map(Number),mesh=room(id,ring,list.length),tints=mesh.instanceColor as InstancedBufferAttribute
      for(const [n,[stand,i]] of list.entries()){
        mesh.setMatrixAt(n,matrix.fromArray(stand.mesh.instanceMatrix.array,i*16))
        tints.setXYZ(n,kindOf(id)+.43+(Math.imul(stand.seeds[i],2654435761)>>>24)/255*.14,...packed(foliage(id,season,stand.seeds[i])))
      }
      mesh.count=list.length
      mesh.visible=true
      mesh.instanceMatrix.needsUpdate=tints.needsUpdate=true
    }
  }
  function swap(){
    for(const {mesh} of stands)mesh.visible=!grown
    for(const [key,mesh] of drawn)dress(mesh,parseInt(key))
    group.visible=grown
    stale=true
  }
  swap()
  let growing:Promise<void>|undefined
  /** Grow all kinds, one after the other, so that no picture has to wait for more than one of them. */
  const grow=()=>growing??=(async()=>{
    for(const id of Object.keys(habits)){
      bareTree(Number(id))
      await new Promise(done=>setTimeout(done))
    }
    grown=true
    swap()
  })()
  return {group,follow,
    plant(stand:Stand){
      stands.add(stand)
      stand.mesh.visible=!grown
      stale=true
      return ()=>{stands.delete(stand);stale=true}
    },
    /** Put on the leaves of a season, or none. */
    wear(next:Season):Promise<void>{
      season=next
      swap()
      return grow()
    },
    dispose(){
      for(const mesh of drawn.values())mesh.dispose()
      drawn.clear()
      group.clear()
    }}
}
