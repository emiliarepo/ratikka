import {spreadOut} from '../../render/gpu/spread.js'
import {Color,Frustum,Group,type BufferGeometry,InstancedMesh,Matrix4,type Camera,type InstancedBufferAttribute} from 'three'
import {MOST,formOf as formed} from './nursery.js'
import {bareTree,evergreen,formsOf,growAll,habits,kindOf} from './habits.js'
import {foliage,type Rgb} from './seasons.js'
import type {Year} from '../../render/year.js'
import type {Season} from './atlas.js'
import {bareReach,sparing,type FloraUniforms} from './shader.js'
import {GLIMPSED,SHADE} from '../../render/shadows.js'
import {initialLevel} from '../../render/levels.js'
import {BESIDE,CAST,CASTS,CAST_FAR,RINGS,SMALL} from './timber.js'
import type {WoodMaterial} from './wood.js'
import {PortraitMaterial,createAlbum,easel} from './far.js'

/** The trees of one species in a tile. `mesh` holds where they stand. */
export interface Stand {mesh:InstancedMesh;id:number;seeds:Int32Array}
/** Trees of all kinds in a tile as pictures. `simple` stands in for `mesh` until the pictures are there. */
export interface Row {mesh:InstancedMesh;simple:InstancedMesh;ids:Uint8Array;seeds:Int32Array;trades:boolean}
const STEP=3,/** From this number on come the copies that panes and puddles show: those of the farthest trees, of which every tree has one. */GLIMPSE=RINGS.length,/** Slices of the street around the eye, each with copies of its own. What mirrors is drawn in narrow strips, and a strip needs only the trees on its side. */SLICES=8,WHITE=new Color(1,1,1),tint=new Color()
/** The most that a dense wood spares, and how much that may change in one picture, so that nobody sees it. */
const DENSE=4,EASE=.01
/** Three shares of a colour in two numbers: red before the point and blue after it, and then green. */
const SHADOW:Rgb=[0,-1,0],packed=([r,g,b]:Rgb):[number,number]=>[Math.round(r*255)+Math.min(.99,b),g]

/** Metres that wind, leaves and snow add to the outline of a tree. */
const ROOM=1.5
/** One tree in a copy: where it stands, how tall it is and how far its boughs reach. */
interface Grown {stand:Stand;i:number;x:number;y:number;z:number;tall:number;wide:number}
/** How far the boughs of a form reach to a side, before a tree gets its size. */
const spans=new WeakMap<BufferGeometry,number>()
function spanOf(shape:BufferGeometry){
  let span=spans.get(shape)
  if(span===undefined){
    const {position}=shape.attributes
    span=0
    for(let i=0;i<position.count;i++)span=Math.max(span,position.getX(i)**2+position.getZ(i)**2)
    spans.set(shape,span=Math.sqrt(span))
  }
  return span
}
const planes=new Frustum(),both=new Matrix4()
/** Whether any of a tree can be in the picture. An upright column stands for it. */
const inView=({x,y,z,tall,wide}:Grown)=>planes.planes.every(({normal:n,constant})=>
  n.x*x+n.y*y+n.z*z+constant+(n.y>0?n.y*(tall+ROOM):-n.y*ROOM)+Math.hypot(n.x,n.z)*(wide+ROOM)>=0)

/** On which side of the eye a tree stands. */
const sliceOf=(at:ArrayLike<number>,i:number,x:number,z:number)=>Math.floor((Math.atan2(at[i*16+14]-z,at[i*16+12]-x)/Math.PI+1)*SLICES/2)%SLICES

/** How light a tree is, in the part of its kind behind the point. */
const lightOf=(seed:number)=>.43+(Math.imul(seed,2654435761)>>>24)/255*.14

/** Ultra grows several different trees of each kind. */
const formOf=(id:number,seed:number)=>formed(id,seed,initialLevel.deep?MOST:1)
/** The order in which they grow. Those that stand along the streets come first, and other trees of the same kinds last. */
export const nursery=()=>{
  const ids=Object.keys(habits).map(Number).sort((a,b)=>b-a),deep=initialLevel.deep?MOST:1
  return Array.from({length:MOST},(_,form)=>form).flatMap(form=>ids.filter(id=>form<formsOf(id,deep)).map(id=>[id,form] as const))
}

/** Trees around the eye, with all of their twigs and leaves nearby and fewer of them further away. */
/** `close` is the material of the copy nearby. */
export function createGrove(material:WoodMaterial,close:WoodMaterial,u:FloraUniforms){
  const {reach,sparing:spare}=u,places=new Map(nursery().map(([id,form],i)=>[id+':'+form,i])),album=createAlbum(places.size),sheet=easel()
  const pictures=[new PortraitMaterial(u,album,false),new PortraitMaterial(u,album,true)] as const,rows=new Set<Row>(),painted=new Set<string>()
  /** Those of them that the graphics card has. */
  let shown=new Set<string>()
  let worn:Season|undefined
  const group=new Group(),glimpse=new Group(),stands=new Set<Stand>(),matrix=new Matrix4()
  const drawn=new Map<string,InstancedMesh>()
  const grown=new Set<string>()
  let year:Year|undefined,tinted=NaN
  /** Triangles that all of them may have. In a dense wood each tree gets fewer, and they end earlier. */
  const most=()=>initialLevel.deep?4.5e6:1e6
  /** Copies for close by that cannot be drawn yet. */
  let owed:InstancedMesh[]=[]
  let season:Season='summer',stale=true,lastX=Infinity,lastZ=Infinity,wanted=sparing(),built=0
  group.name='Grown trees'
  glimpse.name='Grown trees in panes'
  /** The trees of each copy, those in the picture first. */
  const within=new Map<InstancedMesh,{key:string;all:Grown[]}>()
  /** What a tree shows in this season. Leaves hide the last twigs in summer. */
  function dress({geometry}:InstancedMesh,id:number){geometry.setDrawRange(...range(id,geometry))}
  function range(id:number,{userData,index}:BufferGeometry):[start:number,count:number]{
    const {twigs,wood}=userData as {twigs:number;wood:number},start=season==='summer'&&!year&&!evergreen(id)?twigs:0
    return [start,((year?!year.leaves:season==='winter')&&!evergreen(id)?wood:index?.count??0)-start]
  }
  group.matrixAutoUpdate=glimpse.matrixAutoUpdate=false
  const triangles=(id:number,ring:number)=>range(id,bareTree(id)[ring])[1]/3
  /** Room for `count` trees of one form in a ring. */
  function room(id:number,form:number,ring:number,count:number){
    const key=id+':'+form+':'+ring,old=drawn.get(key)
    if(old&&old.instanceMatrix.count>=count)return old
    // Trees change their slice all the time, and a larger copy would need its shader again.
    let size=ring>=GLIMPSE?32:8
    while(size<count)size*=2
    if(old){old.removeFromParent();within.delete(old);old.dispose()}
    const mesh=new InstancedMesh(bareTree(id,form)[ring>=GLIMPSE?CAST-1:ring],ring?material:close,size)
    mesh.setColorAt(0,WHITE)
    // It goes with the eye, and the eye is always among the trees that it holds.
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    if(ring===CAST||ring===CAST_FAR){
      mesh.castShadow=true
      mesh.layers.set(SHADE)
    }
    if(ring>=GLIMPSE){
      mesh.layers.set(GLIMPSED)
      // Wind bends the boughs, and from afar the shader makes leaves larger.
      spreadOut(mesh,4)
    }
    mesh.matrixAutoUpdate=false
    drawn.set(key,mesh)
    dress(mesh,id)
    ;(ring>=GLIMPSE?glimpse:group).add(mesh)
    return mesh
  }
  /** Which copy a tree shows at a distance. Beside the eye it is the finest, however dense the wood. */
  const copy=(d:number,k:number)=>initialLevel.deep&&(d*k<RINGS[1]||d<BESIDE+STEP)?0:d*k<RINGS[2]?1:d*k<RINGS[3]?2:3
  /** Which copy throws its shadow. The shader thins that of the far ones a step earlier, so that none is ever thinner than it should be. */
  const caster=(d:number)=>d<CASTS+STEP+1?CAST:CAST_FAR
  /** Never so near that a flat picture stands among the trees beside the eye. */
  const endOf=(k:number)=>Math.max(initialLevel.deep?54:0,bareReach()*(sparing()/k)**.7)
  /** How much to spare so that these trees, by species, distance and how much coarser a small one may be, do not have too many triangles. */
  function spared(trees:readonly (readonly [id:number,d:number,fine:number])[]){
    let k=sparing()
    for(;k<DENSE*sparing();k*=1.12){
      let sum=0
      for(const [id,d,fine] of trees)if(d<endOf(k)+STEP)sum+=triangles(id,copy(d,k*fine))+triangles(id,caster(d))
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
  /** `able` tells whether a copy can be drawn now, and gets it ready if not. */
  function follow(x:number,z:number,able:(mesh:InstancedMesh)=>boolean=()=>true){
    if(!grown.size)return
    if(owed.length&&owed.every(able))stale=true
    const far=(x-lastX)**2+(z-lastZ)**2
    spare.value+=Math.max(-EASE,Math.min(EASE,wanted-spare.value))
    reach.value=endOf(spare.value)
    if(!stale&&far<STEP*STEP&&Math.abs(spare.value-built)<EASE*5)return
    lastX=x;lastZ=z;stale=false
    const near:[Stand,number,number,number][]=[],trees:[number,number,number][]=[]
    for(const stand of stands){
      if(!grown.has(stand.id+':0'))continue
      // A tile hangs in the city a little after it was made.
      if(!stand.mesh.parent?.parent){stale=true;continue}
      const {array}=stand.mesh.instanceMatrix
      for(let i=0;i<stand.seeds.length;i++){
        const d=Math.hypot(array[i*16+12]-x,array[i*16+14]-z)
        if(d>bareReach()+STEP)continue
        const fine=Math.min(2.5,Math.max(1,SMALL/Math.max(1,Math.hypot(array[i*16+4],array[i*16+5],array[i*16+6]))))
        near.push([stand,i,d,fine])
        trees.push([stand.id,d,fine])
      }
    }
    wanted=spared(trees)
    // Nobody sees the change after a jump to another place.
    if(!(far<40**2)){spare.value=wanted;reach.value=endOf(wanted)}
    built=spare.value
    const found=new Map<string,[Stand,number][]>()
    for(const [stand,i,d,fine] of near){
      if(d>reach.value+STEP)continue
      const own=formOf(stand.id,stand.seeds[i]),form=grown.has(stand.id+':'+own)?own:0
      for(const ring of initialLevel.deep?[copy(d,built*fine),caster(d),GLIMPSE+sliceOf(stand.mesh.instanceMatrix.array,i,x,z)]:[copy(d,built*fine),caster(d)]){
        const key=stand.id+':'+form+':'+ring,list=found.get(key)
        if(list)list.push([stand,i])
        else found.set(key,[[stand,i]])
      }
    }
    // The shader of the copies close by may come seconds after a jump. Until then those trees show the next copy, or only their shadow would be there.
    owed=[]
    for(const [key,list] of [...found]){
      const [id,form,ring]=key.split(':').map(Number)
      if(ring)continue
      const mesh=room(id,form,ring,list.length)
      if(able(mesh))continue
      owed.push(mesh)
      const next=id+':'+form+':1'
      found.set(next,[...found.get(next)??[],...list])
    }
    for(const [key,mesh] of drawn)if(!found.has(key)){mesh.count=0;mesh.visible=false;within.delete(mesh)}
    for(const [key,list] of found){
      const [id,form,ring]=key.split(':').map(Number),mesh=room(id,form,ring,list.length),span=ring<CAST?spanOf(mesh.geometry):0
      const all=list.map(([stand,i]):Grown=>{
        const {array:a}=stand.mesh.instanceMatrix,k=i*16
        return {stand,i,x:a[k+12],y:a[k+13],z:a[k+14],tall:Math.hypot(a[k+4],a[k+5],a[k+6]),wide:Math.hypot(a[k],a[k+1],a[k+2])*span}
      })
      place(mesh,key,all)
      mesh.count=all.length
      mesh.visible=!owed.includes(mesh)
      if(ring<CAST)within.set(mesh,{key,all})
    }
  }
  function place(mesh:InstancedMesh,key:string,all:readonly Grown[]){
    const [id,,ring]=key.split(':').map(Number),tints=mesh.instanceColor as InstancedBufferAttribute
    for(const [n,{stand,i}] of all.entries()){
      const [red,green]=packed(ring===CAST||ring===CAST_FAR?SHADOW:colour(id,stand.seeds[i]))
      mesh.setMatrixAt(n,matrix.fromArray(stand.mesh.instanceMatrix.array,i*16))
      tints.setXYZ(n,kindOf(id)+lightOf(stand.seeds[i]),red,ring>=GLIMPSE?-1-Math.max(green,1/255):green)
    }
    mesh.instanceMatrix.needsUpdate=tints.needsUpdate=true
  }
  /** Draw only the trees that `camera` sees. Any other view, such as the one on the water, has them all. */
  function seen<T>(camera:Camera,draw:()=>T){
    planes.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth)
    for(const [mesh,row] of within){
      const there=row.all.map(inView),count=there.reduce((n,yes)=>n+Number(yes),0)
      if(there.indexOf(false)>=0&&there.lastIndexOf(true)>=count){
        row.all=[...row.all.filter((_,n)=>there[n]),...row.all.filter((_,n)=>!there[n])]
        place(mesh,row.key,row.all)
      }
      mesh.count=count
    }
    try{return draw()}
    finally{for(const [mesh,{all}] of within)mesh.count=all.length}
  }
  function swap(){
    for(const {mesh,id} of stands)mesh.visible=!grown.has(id+':0')
    for(const [key,mesh] of drawn)dress(mesh,parseInt(key))
    group.visible=glimpse.visible=grown.size>0
    stale=true
  }
  swap()
  /** Hang the pictures of the season that they show. */
  function hang({mesh,simple,ids,seeds}:Row){
    // Until those of a new season are there, the simple ones show it. A crown of summer would stand among bare trees.
    mesh.visible=worn===season
    simple.visible=!mesh.visible
    if(!worn||worn!==season)return
    for(let i=0;i<ids.length;i++){
      const id=ids[i],own=id+':'+formOf(id,seeds[i]),place=places.get(shown.has(own)?own:id+':0')??0
      mesh.setColorAt(i,tint.setRGB(place*8+kindOf(id)+lightOf(seeds[i]),...packed(foliage(id,worn,seeds[i]))))
    }
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  /** The pictures while a year goes by: every tree in summer, and then every bare one. */
  let turning:{pictures:readonly [PortraitMaterial,PortraitMaterial];album:ReturnType<typeof createAlbum>;left:number;whole:boolean}|undefined
  const wearing=(trades:boolean)=>(turning?.whole?turning.pictures:pictures)[trades?1:0]
  function undress(){
    const count=places.size,wide=createAlbum(count,true),own:NonNullable<typeof turning>={album:wide,pictures:[new PortraitMaterial(u,wide,false,true),new PortraitMaterial(u,wide,true,true)],left:count,whole:false}
    turning=own
    growAll(nursery(),'winter',(id,form,picture)=>{
      if(turning!==own)return
      wide.put(places.get(id+':'+form)??0,picture,true)
      own.left--
      join()
    })
  }
  /** Once all pictures of both kinds are there. */
  function join(){
    if(!turning||turning.whole||turning.left||painted.size<places.size||worn!=='summer')return
    turning.album.take(album)
    turning.album.show()
    turning.whole=true
    for(const row of rows)row.mesh.material=wearing(row.trades)
  }
  function clothed(){
    const old=turning
    turning=undefined
    for(const row of rows)row.mesh.material=wearing(row.trades)
    for(const picture of old?.pictures??[])picture.dispose()
    old?.album.dispose()
  }
  let growing:Promise<void>|undefined,asked:Season|undefined
  /** Until one tree of every kind stands and has its picture. The others come later and nobody waits for them. */
  function grow(){
    if(growing&&asked===season)return growing
    const now=asked=season
    painted.clear()
    return growing=new Promise(done=>{
      const all=nursery(),needed=new Set(all.filter(([,form])=>!form).map(([id])=>id))
      let left=all.length
      growAll(all,now,(id,form,picture)=>{
        if(!grown.has(id+':'+form)){
          grown.add(id+':'+form)
          swap()
        }
        if(now!==season)return done()
        const waited=needed.size
        album.put(places.get(id+':'+form)??0,picture)
        painted.add(id+':'+form)
        needed.delete(id)
        // They go to the graphics card twice: with the first tree of each kind, and with all.
        if(!--left||waited&&!needed.size){
          album.show()
          shown=new Set(painted)
          worn=now
          for(const row of rows)hang(row)
          join()
        }
        if(!needed.size)done()
      })
    })
  }
  return {group,glimpse,follow,seen,
    /** What the trees of a tile hang on while they are far away. With `trades` they go where the grown ones stand. */
    row(simple:InstancedMesh,ids:Uint8Array,seeds:Int32Array,trades:boolean){
      const mesh=new InstancedMesh(sheet,wearing(trades),ids.length),row={mesh,simple,ids,seeds,trades}
      mesh.instanceMatrix=simple.instanceMatrix
      mesh.castShadow=true
      mesh.computeBoundingSphere()
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=2
      mesh.setColorAt(0,WHITE)
      rows.add(row)
      hang(row)
      return {mesh,end(){rows.delete(row);mesh.dispose()}}
    },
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
      for(const row of rows)hang(row)
      return grow()
    },
    /** Let a year go by, or end it. */
    pass(next?:Year){
      const began=!year!==!next,bare=!year?.leaves!==!next?.leaves
      year=next
      if(began){
        lastX=Infinity
        swap()
        if(next)undress()
        else clothed()
      }
      else if(bare)for(const [key,mesh] of drawn)dress(mesh,parseInt(key))
      if(next&&next.young!==tinted){tinted=next.young;stale=true}
    },
    /** Whether every tree has its bare picture too. */
    get passes(){return !!turning?.whole},
    dispose(){
      if(turning)clothed()
      for(const mesh of drawn.values())mesh.dispose()
      drawn.clear()
      within.clear()
      for(const picture of pictures)picture.dispose()
      sheet.dispose()
      album.dispose()
      group.clear()
      glimpse.clear()
    }}
}
