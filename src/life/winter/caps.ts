import * as T from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,attribute,dot,cameraViewMatrix,float,mix,modelWorldMatrix,normalGeometry,normalWorldGeometry,normalize,positionLocal,positionWorld,select,smoothstep,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Work} from '../../core/works.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {grit} from '../../render/grit.js'
import {streetLight} from '../../render/lamplight.js'
import {SNOW} from '../../render/materials.js'
import {laidBy,laden} from '../../render/winter-day.js'
import {blizzard} from '../../render/blizzard.js'
import {initialLevel} from '../../render/levels.js'
import {settledOn} from '../../render/stir/settled.js'
import type {Loose,Source} from '../../render/loose.js'
import type {Cover} from '../../render/optics/cover.js'

type V2=Node<'vec2'>
type F=Node<'float'>
/** How far a face has to look up to hold snow, and the narrowest and widest ledge that gets a cap, in metres and square metres. The ground and the
 * decks of bridges have snow of their own. */
const LEVEL=.62,NARROW=.012,BROAD=60
/** The most snow on a wide top, in metres, how much of its width a narrow one can hold, and what stays even on an edge. */
const DEEP=.13,HOLDS=.8,LEAST=.016
/** A top this wide keeps the snow off what stands so many metres below it. Metres of a cell in which that is looked up. */
const ROOF=.8,BELOW=.45,CELL=.3
/** Two points this near are one, in metres. */
const WELD=.004
/** The rounded edge from its foot to the top: how far it bulges and how high it stands as shares of the thickness, how far in it lies as a share of the
 * rim, and which way it looks. */
const EDGE=[[.04,-.05,0,.94,-.34],[.17,.3,0,.97,.24],[.06,.74,.3,.72,.69],[0,1,1,.16,.987]] as const

/** What the wind takes from the side it meets and adds to the other, as shares of the thickness, and how far the snow hangs over there. */
const SWEPT=.5,HEAPED=.14,LIP=.45

export interface Capping {
  /** The height of the ground below a place. What lies on it gets nothing. */
  ground?:(x:number,y:number,z:number)=>number
  /** Metres. Shapes are measured from here. */
  origin?:Readonly<{x:number;y:number;z:number}>
  /** The most snow that stays there, in metres. */
  most?:number
}

/** One name for three whole numbers. Up to half a kilometre from the origin it is a number, which is found much sooner than text. */
const SPAN=2**17
const keyOf=(x:number,y:number,z:number)=>Math.abs(x)<SPAN&&Math.abs(y)<SPAN/2&&Math.abs(z)<SPAN?((x+SPAN)*2*SPAN+z+SPAN)*SPAN+y+SPAN/2:x+','+y+','+z

const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
const moves=(g:T.BufferGeometry)=>{
  const {position}=g.attributes
  return !(position instanceof T.BufferAttribute)||position.usage!==T.StaticDrawUsage
}

/** Whether a face of a shape that stands so in the city may look up far enough. It lets a few through that just do not. */
function leaning({elements:e}:T.Matrix4){
  const xx=e[5]*e[10]-e[9]*e[6],xy=e[9]*e[2]-e[1]*e[10],xz=e[1]*e[6]-e[5]*e[2],yx=e[8]*e[6]-e[4]*e[10],yy=e[0]*e[10]-e[8]*e[2],yz=e[4]*e[2]-e[0]*e[6],
    zx=e[4]*e[9]-e[8]*e[5],zy=e[8]*e[1]-e[0]*e[9],zz=e[0]*e[5]-e[4]*e[1]
  return (p:ArrayLike<number>,i:number,j:number,k:number)=>{
    const ux=p[j]-p[i],uy=p[j+1]-p[i+1],uz=p[j+2]-p[i+2],vx=p[k]-p[i],vy=p[k+1]-p[i+1],vz=p[k+2]-p[i+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const up=yx*nx+yy*ny+yz*nz
    if(up<=0)return false
    const east=xx*nx+xy*ny+xz*nz,south=zx*nx+zy*ny+zz*nz
    return up*up>LEVEL*LEVEL*.98*(east*east+up*up+south*south)
  }
}

/** What a snowfall leaves on everything that looks up: each top gets a pillow with a round edge, as thick as its width can hold. `cap` carries which
 * way a point moves out, how much it rises, and how thick the snow is there. The shader makes it thinner as it ages. */
export function* capSteps(sources:readonly Source[],{ground,origin={x:0,y:0,z:0},most=DEEP}:Capping={}):Work<T.BufferGeometry|undefined>{
  const points:number[]=[],corners:number[]=[],names=new Map<number|string,number>(),root:number[]=[]
  const find=(i:number)=>{while(root[i]!==i)i=root[i]=root[root[i]];return i}
  const point=(p:T.Vector3)=>{
    const key=keyOf(Math.round(p.x/WELD),Math.round(p.y/WELD),Math.round(p.z/WELD))
    let i=names.get(key)
    if(i===undefined){
      names.set(key,i=root.length)
      root.push(i)
      points.push(p.x,p.y,p.z)
    }
    return i
  }
  let done=0
  for(const {geometry,matrix} of sources){
    if(moves(geometry))continue
    const {position}=geometry.attributes,{index}=geometry,count=index?.count??position.count
    const read=(to:T.Vector3,k:number)=>to.fromBufferAttribute(position,index?index.getX(k):k)
    // Most faces of a street are upright or look down, and the numbers of the shape itself tell that without moving a single point.
    const list=position instanceof T.BufferAttribute&&!position.normalized&&position.itemSize===3?position.array:undefined,order=index?.array,upward=leaning(matrix)
    for(let k=0;k+2<count;k+=3){
      if(++done%6000===0)yield
      if(list&&!upward(list,3*(order?order[k]:k),3*(order?order[k+1]:k+1),3*(order?order[k+2]:k+2)))continue
      read(a,k);read(b,k+1);read(c,k+2)
      a.applyMatrix4(matrix);b.applyMatrix4(matrix);c.applyMatrix4(matrix)
      const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z
      const ny=uz*vx-ux*vz
      if(ny<=1e-9)continue
      const nx=uy*vz-uz*vy,nz=ux*vy-uy*vx
      if(ny*ny<LEVEL*LEVEL*(nx*nx+ny*ny+nz*nz))continue
      a.sub(origin as T.Vector3);b.sub(origin as T.Vector3);c.sub(origin as T.Vector3)
      const i=point(a),j=point(b),l=point(c)
      if(i===j||j===l||i===l)continue
      corners.push(i,j,l)
      const r=find(i)
      root[find(j)]=r
      root[find(l)]=r
    }
  }
  if(!corners.length)return
  yield
  // Every sheet of faces that hang together is one top. An edge that only one of its faces has is its rim.
  const edges=new Map<number,number>(),size=root.length
  for(let k=0;k<corners.length;k+=3)for(let s=0;s<3;s++){
    const i=corners[k+s],j=corners[k+(s+1)%3],key=Math.min(i,j)*size+Math.max(i,j)
    edges.set(key,edges.has(key)?-1:k+s)
  }
  yield
  const area=new Float64Array(size),around=new Float64Array(size),sum=new Float64Array(size*3),shares=new Float64Array(size)
  for(let k=0;k<corners.length;k+=3){
    a.fromArray(points,corners[k]*3);b.fromArray(points,corners[k+1]*3);c.fromArray(points,corners[k+2]*3)
    const own=n.subVectors(b,a).cross(c.sub(a)).length()/2,r=find(corners[k])
    area[r]+=own
    for(let s=0;s<3;s++)for(let d=0;d<3;d++)sum[r*3+d]+=points[corners[k+s]*3+d]*own/3
  }
  /** Which way is out at each point of a rim. */
  const out=new Float64Array(size*2),rim=new Uint8Array(size),lips:number[]=[]
  for(const at of edges.values()){
    if(at<0)continue
    const k=at-at%3,s=at%3,i=corners[at],j=corners[k+(s+1)%3],dx=points[j*3]-points[i*3],dz=points[j*3+2]-points[i*3+2],long=Math.hypot(dx,dz)
    around[find(i)]+=Math.hypot(long,points[j*3+1]-points[i*3+1])
    rim[i]=rim[j]=1
    lips.push(i,j)
    if(long<1e-6)continue
    // Faces that look up run the other way round when seen from above.
    for(const p of [i,j]){out[p*2]-=dz/long;out[p*2+1]+=dx/long;shares[p]++}
  }
  yield
  const deep=new Float32Array(size),wide=new Float32Array(size),roofs=new Map<number,number>(),cell=(x:number,z:number)=>Math.floor(x/CELL)*2**26+Math.floor(z/CELL)
  for(let r=0;r<size;r++)if(area[r]&&around[r]){
    const w=wide[r]=2*area[r]/around[r]
    if(w>NARROW&&area[r]<BROAD)deep[r]=Math.min(most,LEAST+HOLDS*w)
  }
  for(let k=0;k<corners.length;k+=3)if(wide[find(corners[k])]>ROOF){
    a.fromArray(points,corners[k]*3);b.fromArray(points,corners[k+1]*3);c.fromArray(points,corners[k+2]*3)
    const steps=Math.min(400,Math.max(1,Math.ceil(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))/CELL*1.4)))
    for(let u=0;u<=steps;u++)for(let v=0;u+v<=steps;v++){
      const s=u/steps,t=v/steps,key=cell(a.x+(b.x-a.x)*s+(c.x-a.x)*t,a.z+(b.z-a.z)*s+(c.z-a.z)*t),y=a.y+(b.y-a.y)*s+(c.y-a.y)*t
      if(y>(roofs.get(key)??-Infinity))roofs.set(key,y)
    }
  }
  yield
  for(let r=0;r<size;r++)if(deep[r]){
    const x=sum[r*3]/area[r],y=sum[r*3+1]/area[r],z=sum[r*3+2]/area[r]
    if((roofs.get(cell(x,z))??-Infinity)>y+BELOW||ground&&y+origin.y-ground(x+origin.x,y+origin.y,z+origin.z)<.16)deep[r]=0
  }
  yield
  const at:number[]=[],up:number[]=[],cap:number[]=[],index:number[]=[],tops=new Int32Array(size).fill(-1),inner=new Float32Array(size)
  const add=(i:number,x:number,z:number,ny:number,ox:number,oz:number,rise:number,thick:number)=>{
    at.push(points[i*3],points[i*3+1],points[i*3+2])
    up.push(x,ny,z)
    cap.push(ox,oz,rise,thick)
    return at.length/3-1
  }
  // The point of the rim that stands `k` steps from its foot. The top hangs on the last one.
  const EDGES=EDGE.length,feet=new Int32Array(size).fill(-1)
  const foot=(i:number)=>{
    if(feet[i]>=0)return feet[i]
    const r=find(i),thick=deep[r],long=Math.hypot(out[i*2],out[i*2+1]),x=long?out[i*2]/long:0,z=long?out[i*2+1]/long:0
    // A corner moves further than its sides, so that both keep their width.
    const mitre=long?Math.min(1.6,shares[i]/long):0
    inner[i]=Math.min(thick*.95,wide[r]*.42)*mitre
    feet[i]=at.length/3
    for(const [bulge,rise,inward,side,ny] of EDGE){
      const far=bulge*thick*mitre-inward*inner[i]
      add(i,x*side,z*side,ny,x*far,z*far,rise*thick,thick)
    }
    return feet[i]
  }
  for(let k=0;k<lips.length;k+=2){
    if(!deep[find(lips[k])])continue
    const p=foot(lips[k]),q=foot(lips[k+1])
    for(let e=0;e<EDGES-1;e++)index.push(p+e,q+e,p+e+1,q+e,q+e+1,p+e+1)
  }
  yield
  for(let k=0;k<corners.length;k+=3){
    const thick=deep[find(corners[k])]
    if(!thick)continue
    for(let s=0;s<3;s++){
      const i=corners[k+s]
      index.push(rim[i]?foot(i)+EDGES-1:tops[i]>=0?tops[i]:tops[i]=add(i,0,0,1,0,0,thick,thick))
    }
  }
  if(!index.length)return
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(at,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(up,3))
  g.setAttribute('cap',new T.Float32BufferAttribute(cap,4))
  g.setIndex(index)
  g.computeBoundingSphere()
  if(g.boundingSphere)g.boundingSphere.radius+=DEEP
  return g
}

/** What roofs of the city keep the snow off. The picture brings it once it has one. */
let shelter:Pick<Cover,'open'>|undefined
export const shelteredBy=(cover:Pick<Cover,'open'>|undefined)=>{shelter=cover}

const kept=new Map<boolean,SheenMaterial>()
/** Snow on caps. On what `rides` the wind of the ride has taken some, and no roof of the street counts. */
export function capSnow(rides=false){
  const known=kept.get(rides)
  if(known)return known
  const thick=varyingProperty('float','capThick'),read=(p:V2)=>texture(grit).sample(p) as unknown as Node<'vec4'>,far=(p:V2)=>(texture(grit) as TextureNode).sample(p).level(float(0)) as unknown as Node<'vec4'>
  const material=new SheenMaterial(streetLight())
  material.positionNode=Fn(()=>{
    const cap=attribute<'vec4'>('cap','vec4'),place=(rides?positionLocal:modelWorldMatrix.mul(vec4(positionLocal,1)).xyz).toVar(),spot=place.xz.add(place.y.mul(.31)).toVar()
    // It lies in soft waves, and old snow has gone from whole stretches of a ledge.
    const wide=far(spot.mul(1.9/256)).toVar(),fine=far(spot.mul(11/256))
    const wave=wide.x.mul(.55).add(fine.y.mul(.25)).add(.62),stays=smoothstep(.08,.3,laden.add(wide.z.mul(.6)).sub(.38))
    const open:F=!rides&&shelter?shelter.open(place.add(vec3(0,.35,0))):float(1)
    const full=laden.mul(rides?.8:1).mul(wave).mul(stays).mul(open).mul(blizzard.deep.mul(3.4).add(1)).toVar()
    const blown=vec2(0).toVar()
    // Trams that go by lay their powder on benches and bins.
    if(!rides&&initialLevel.passes===3)full.addAssign(settledOn(place).mul(wide.x.mul(.5).add(.7)).mul(open).mul(.9))
    if(!rides){
      // Points inside a top have no way out and stay as they are.
      const lee=dot(normalGeometry.xz.div(normalGeometry.xz.length().max(.001)),laidBy).toVar(),row=cap.z.div(cap.w.max(.001))
      const hangs=smoothstep(-.05,.6,row).mul(smoothstep(.74,1,row).mul(-.6).add(1))
      // It hangs over in tongues, not in one even shelf.
      full.mulAssign(lee.mul(select(lee.lessThan(0),float(SWEPT),float(HEAPED))).add(1))
      blown.assign(laidBy.mul(lee.max(0)).mul(hangs).mul(cap.w).mul(full.min(1)).mul(wide.y.mul(.8).add(.6)).mul(LIP))
    }
    thick.assign(full.mul(cap.w))
    // Without any snow the cap folds into the ledge below it.
    return positionLocal.add(vec3(cap.x,cap.z,cap.y).mul(vec3(full.min(1),full,full.min(1)))).add(vec3(blown.x,select(full.lessThan(.03),float(-.03),float(0)),blown.y))
  })()
  material.colorNode=Fn(()=>{
    const p=positionWorld.xz.add(positionWorld.y.mul(.31)),coarse=read(p.mul(9/256)),fine=read(p.mul(61/256))
    return vec3(...SNOW).mul(coarse.x.mul(.13).add(fine.x.mul(.09)).add(.88)).mul(mix(.86,1,smoothstep(0,.02,thick)))
  })()
  material.normalNode=Fn(()=>{
    const p=positionWorld.xz.add(positionWorld.y.mul(.31)),bump=read(p.mul(9/256)).xy.sub(.5).mul(.15).add(read(p.mul(61/256)).xy.sub(.5).mul(.07))
    return normalize(cameraViewMatrix.mul(vec4(normalize(normalWorldGeometry.add(vec3(bump.x,0,bump.y))),0)).xyz)
  })()
  Object.assign(material,{name:rides?'Snow on a roof that rides':'Snow on ledges',roughness:1,metalness:0})
  kept.set(rides,steady(material))
  return material
}

/** Metres within which things get their caps, and those after which they lose them again. */
const REACH=110,GONE=170
/** Seconds between two looks around, and milliseconds of a picture that go into new caps. */
const LOOK=.7,SPEND=1.6
/** Metres above the rails where the roof of a tram begins, and how near one has to be. */
const EAVES=2.6,NEAR=75
export interface Rider {sections:readonly {group:T.Object3D}[]}
interface Making {steps:Work<T.BufferGeometry|undefined>;done(g:T.BufferGeometry|undefined):void;source:object}

const solid=(m:T.Material|T.Material[]):m is T.Material=>!Array.isArray(m)&&!m.transparent&&!(m as {positionNode?:unknown}).positionNode
/** Every part of a shape that stands in many places. */
function placesOf(mesh:T.Mesh):Source[]{
  mesh.updateWorldMatrix(true,false)
  const {geometry,matrixWorld}=mesh
  if(!(mesh instanceof T.InstancedMesh))return [{geometry,matrix:matrixWorld.clone()}]
  return Array.from({length:mesh.count},(_,i)=>{
    const matrix=new T.Matrix4()
    mesh.getMatrixAt(i,matrix)
    return {geometry,matrix:matrix.premultiply(matrixWorld)}
  })
}

/** Snow on all that stands along the streets, and on the roofs of the trams. `ground` finds the ground below a place. */
export function createCaps(ground:(x:number,z:number,y:number)=>{readonly y:number}){
  const group=new T.Group(),caps=new Map<T.Mesh,T.Mesh|null>(),roofs=new Map<T.Object3D,T.Mesh|null>(),others=new Map<Loose,T.Mesh|null>(),sphere=new T.Sphere(),at=new T.Vector3()
  group.name='Lumi esineillä'
  /** What still waits for its snow, the farthest first. */
  let waiting:{far:number;start():void}[]=[]
  let wait=0,making:Making|undefined
  function drop<K>(from:Map<K,T.Mesh|null>,key:K){
    const mesh=from.get(key)
    mesh?.removeFromParent()
    mesh?.geometry.dispose()
    from.delete(key)
  }
  const away=(mesh:T.Mesh,eye:T.Vector3)=>{
    if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
    const own=mesh instanceof T.InstancedMesh?mesh.boundingSphere:mesh.geometry.boundingSphere
    return own?sphere.copy(own).applyMatrix4(mesh.matrixWorld).distanceToPoint(eye):Infinity
  }
  function lay(g:T.BufferGeometry|undefined,rides:boolean,name:string){
    if(!g)return null
    const mesh=new T.Mesh(g,capSnow(rides))
    mesh.name=name
    mesh.receiveShadow=true
    mesh.userData.late=rides
    return mesh
  }
  function look(eye:T.Vector3,layers:readonly T.Object3D[],trams:Iterable<Rider>,loose:Iterable<Loose>){
    const seen=new Set<T.Object3D>(),riding=new Set<T.Object3D>(),here=new Set<Loose>()
    waiting=[]
    const visit=(o:T.Object3D,shown:boolean)=>{
      shown&&=o.visible
      if(o instanceof T.Mesh){
        // What is hidden for a while keeps its cap out of sight. Made anew it would come long after its thing.
        const cap=caps.get(o)
        if(cap)cap.visible=shown
        if((shown||cap!==undefined)&&solid(o.material)&&(!(o instanceof T.InstancedMesh)||o.name.startsWith('railings'))){
          const far=away(o,eye)
          if(far<GONE)seen.add(o)
          if(shown&&far<REACH&&cap===undefined&&making?.source!==o)waiting.push({far,start:()=>{if(o.parent)stand(o)}})
        }
      }
      for(const child of o.children)visit(child,shown)
    }
    for(const layer of layers)visit(layer,true)
    for(const {sections} of trams)for(const {group} of sections){
      const far=group.getWorldPosition(at).distanceTo(eye)
      if(far<NEAR*1.5)riding.add(group)
      if(far<NEAR&&!roofs.has(group)&&making?.source!==group)waiting.push({far,start:()=>{if(group.parent)begin(group)}})
    }
    for(const one of loose){
      const far=Math.hypot(one.x-eye.x,one.z-eye.z)
      if(far<NEAR*1.3)here.add(one)
      if(far<NEAR&&!others.has(one)&&making?.source!==one)waiting.push({far,start:()=>loosen(one)})
    }
    for(const key of [...others.keys()])if(!here.has(key))drop(others,key)
    for(const key of [...caps.keys()])if(!seen.has(key))drop(caps,key)
    for(const key of [...roofs.keys()])if(!riding.has(key))drop(roofs,key)
    waiting.sort((a,b)=>b.far-a.far)
  }
  function stand(mesh:T.Mesh){
    const sources=placesOf(mesh),{elements:e}=sources[0]?.matrix??mesh.matrixWorld,own=mesh.geometry.boundingSphere?.center
    // Large numbers lose their millimetres on the graphics card.
    const origin=own&&!(mesh instanceof T.InstancedMesh)?own.clone().applyMatrix4(mesh.matrixWorld):new T.Vector3(e[12],e[13],e[14])
    making={source:mesh,steps:capSteps(sources,{origin,ground:(x,y,z)=>ground(x,z,y).y}),done(g){
      const cap=lay(g,false,'snow on '+mesh.name)
      caps.set(mesh,cap)
      settle(cap,origin)
    }}
  }
  function settle(cap:T.Mesh|null,origin:T.Vector3){
    if(!cap)return
    cap.position.copy(origin)
    cap.updateMatrix()
    cap.matrixAutoUpdate=false
    group.add(cap)
  }
  function loosen(one:Loose){
    const sources=one.sources(),e=sources[0]?.matrix.elements,origin=new T.Vector3(one.x,e?.[13]??0,one.z)
    making={source:one,steps:capSteps(sources,{origin,most:one.most}),done(g){
      const cap=lay(g,false,'snow on a thing')
      others.set(one,cap)
      settle(cap,origin)
    }}
  }
  function begin(section:T.Object3D){
    section.updateWorldMatrix(true,true)
    const back=section.matrixWorld.clone().invert(),sources:Source[]=[]
    const visit=(o:T.Object3D)=>{
      if(!o.visible||o.name==='Collector')return
      if(o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&solid(o.material))sources.push({geometry:o.geometry,matrix:o.matrixWorld.clone().premultiply(back)})
      o.children.forEach(visit)
    }
    visit(section)
    making={source:section,steps:capSteps(sources,{ground:(_,y)=>y>EAVES?-Infinity:y}),done(g){
      const cap=lay(g,true,'snow on a roof')
      roofs.set(section,cap)
      if(cap)section.add(cap)
    }}
  }
  return {group,
    /** One picture. `on` in the winter. */
    update(seconds:number,on:boolean,eye:T.Vector3,layers:readonly T.Object3D[],trams:()=>Iterable<Rider>,loose:()=>Iterable<Loose>=()=>[]){
      group.visible=on
      if(!on){
        making=undefined
        waiting=[]
        for(const key of [...caps.keys()])drop(caps,key)
        for(const key of [...roofs.keys()])drop(roofs,key)
        for(const key of [...others.keys()])drop(others,key)
        return
      }
      wait-=seconds
      if(wait<=0){
        wait=LOOK
        look(eye,layers,trams(),loose())
      }
      const until=performance.now()+SPEND
      // Looking around takes longer than most caps, so one look serves many.
      while((making||waiting.length)&&performance.now()<until){
        if(!making)waiting.pop()?.start()
        const step=making?.steps.next()
        if(!making||!step?.done)continue
        making.done(step.value)
        making=undefined
      }
    },
    /** Until everything that the last look around found has its cap. */
    get busy(){return !!making||waiting.length>0},
    dispose(){for(const key of [...others.keys()])drop(others,key);for(const key of [...caps.keys()])drop(caps,key);for(const key of [...roofs.keys()])drop(roofs,key)},
  }
}
