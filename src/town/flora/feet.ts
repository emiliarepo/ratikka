import {BufferGeometry,Color,CylinderGeometry,Float32BufferAttribute,Group,InstancedMesh,Matrix4,PlaneGeometry,Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,atan,attribute,cameraViewMatrix,dot,exp,float,floor,fract,length,max,min,mix,normalize,positionGeometry,property,referenceAttribute,select,sin,smoothstep,step,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {raised} from '../../render/dress.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {keepTint} from '../../render/gpu/varyings.js'
import {steady} from '../../render/gpu/nodes.js'
import {grit} from '../../render/grit.js'
import {localSurface,surfaceId,SIZE,type Tile} from '../ground/spatial.js'
import type {Plant} from './index.js'
import type {FloraUniforms} from './shader.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Pavement, granite, setts, earth, concrete and the two kinds of asphalt that people walk and cycle on, by their numbers in a tile. */
const PAVED=new Set([6,10,11,12,19,23,24]),EARTH=15
/** Half the width of the square round a trunk, with its rim of setts, and half of what the rim takes. */
const HALF=.94,RIM=.17
/** Metres beside which a street keeps to one kind of square. */
const BLOCK=110
/** Trees up to this height were planted lately and still have their stakes. */
const YOUNG=6.6
/** The roots of a tree higher than this have grown over the hole of a grate. */
const SPREADS=13

const lot=(...parts:number[])=>{
  let h=0x9e3779b9
  for(const v of parts)h=Math.imul(h^v,2654435761)>>>0,h^=h>>>15
  return (h>>>0)/4294967296
}
/** What stands round the foot of a tree: how it is turned, how high its corners lie, whether it has an iron grate and how much its roots push. */
export interface Foot {x:number;y:number;z:number;yaw:number;east:number;south:number;grate:boolean;push:number;staked:boolean;seed:number}

/** Whether a tree stands in paving, and what is round it there. The square lies along the edges of the street. */
export function footOf(tile:Pick<Tile,'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'x'|'z'|'shift'>,[x,y,z,height,kind,seed]:Plant):Foot|undefined {
  if(kind==='pine'||kind==='spruce'||x<tile.x+5||z<tile.z+5||x>tile.x+SIZE-5||z>tile.z+SIZE-5)return
  const at=(u:number,v:number)=>surfaceId(tile,x+u,z+v),own=at(0,0)
  if(own!==EARTH&&!PAVED.has(own))return
  let paved=0
  for(let i=0;i<12;i++)if(PAVED.has(at(1.35*Math.cos(i*Math.PI/6),1.35*Math.sin(i*Math.PI/6))))paved++
  if(paved<11)return
  // The way in which the paving changes least is the way of the street.
  let yaw=0,most=-1
  for(let i=0;i<12;i++){
    const a=i*Math.PI/24,c=Math.cos(a),s=Math.sin(a)
    let same=0
    for(let o=-4.5;o<=4.5;o+=.5){
      const line=(k:number)=>at(c*k-s*o,s*k+c*o),cross=(k:number)=>at(-s*k+c*o,c*k+s*o)
      same+=Number(line(-3)===line(3))+Number(cross(-3)===cross(3))
    }
    if(same>most){most=same;yaw=a}
  }
  const high=(u:number,v:number)=>localSurface(tile,x+u,z+v).y,east=(high(.8,0)-high(-.8,0))/1.6,south=(high(0,.8)-high(0,-.8))/1.6
  // A step or a stair beside the tree is no slope.
  if(Math.hypot(east,south)>.16)return
  const old=Math.max(0,Math.min(1,(height-9)/7))
  return {x,y,z,yaw:-yaw,east,south,grate:height<SPREADS&&lot(Math.floor(x/BLOCK),Math.floor(z/BLOCK))<.55,push:old*old*(.3+.7*lot(seed,3)),staked:height<YOUNG,seed:lot(seed,7)}
}

/** Three poles around a young tree, joined by rails, and the straps that hold it. One metre is one metre. */
function stakes(){
  const position:number[]=[],normal:number[]=[],color:number[]=[]
  const add=(g:BufferGeometry,shade:readonly number[])=>{
    const flat=g.toNonIndexed(),{position:p,normal:n}=flat.attributes
    position.push(...p.array)
    normal.push(...n.array)
    for(let i=0;i<p.count;i++)color.push(...shade)
    flat.dispose()
    g.dispose()
  }
  const foot=Array.from({length:3},(_,i)=>new Vector3(.44*Math.cos(i*2.094),0,.44*Math.sin(i*2.094))),up=new Vector3(0,1,0),turn=new Matrix4(),way=new Vector3()
  const beam=(a:Vector3,b:Vector3,r:number,shade:readonly number[],sides=9)=>{
    const g=new CylinderGeometry(r,r*1.04,a.distanceTo(b),sides,1),mid=a.clone().add(b).multiplyScalar(.5)
    way.copy(b).sub(a).normalize()
    const side=new Vector3().crossVectors(up,way)
    if(side.lengthSq()>.001)g.applyMatrix4(turn.makeRotationAxis(side.normalize(),Math.acos(Math.min(1,up.dot(way)))))
    g.translate(mid.x,mid.y,mid.z)
    add(g,shade)
  }
  const pine=[.36,.27,.17] as const,strap=[.03,.032,.03] as const
  foot.forEach((p,i)=>{
    const top=p.clone().setY(1.72+.04*i),next=foot[(i+1)%3].clone()
    beam(p.clone().setY(-.2),top,.037,pine,11)
    beam(p.clone().setY(1.6),next.setY(1.6),.024,pine)
    // The strap goes from the pole to the trunk and round it.
    beam(p.clone().setY(1.42),new Vector3(-p.z*.12,1.42,p.x*.12),.012,strap,5)
  })
  const all=new BufferGeometry()
  for(const [name,data] of Object.entries({position,normal,color}))all.setAttribute(name,new Float32BufferAttribute(data,3))
  return all
}

/** The squares round street trees, with their iron grates or open earth, and the stakes of young ones. */
export function createFeet(u:FloraUniforms){
  const plate=new PlaneGeometry(2*HALF,2*HALF,14,14).rotateX(-Math.PI/2),poles=stakes()
  const stone=new SheenMaterial(),relief=property('float','footRelief'),shine=property('float','footShine')
  const own=varyingProperty('vec3','footOwn'),up=varyingProperty('vec3','footUp')
  const noise=(p:Node<'vec2'>)=>texture(grit,p.div(256)) as unknown as Node<'vec4'>
  stone.positionNode=Fn(builder=>{
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>,p=positionGeometry.toVar()
    own.assign(referenceAttribute('instanceColor','vec3') as unknown as V3)
    keepTint(builder)
    // Old roots lift the setts, along the lines on which they run out of the trunk.
    const r=length(p.xz),a=atan(p.z,p.x),root=sin(a.mul(3).add(own.y.mul(40))).mul(.5).add(.5).mul(sin(a.mul(5).add(own.y.mul(17))).mul(.3).add(.7))
    const edge=smoothstep(HALF,HALF-.2,max(abs(p.x),abs(p.z)))
    p.y.addAssign(own.z.mul(root).mul(exp(r.mul(-1.3))).mul(edge).mul(.17))
    up.assign(cameraViewMatrix.mul(vec4(normalize(matrix.mul(vec4(0,1,0,0)).xyz),0)).xyz)
    return matrix.mul(vec4(p,1)).xyz
  })()
  stone.colorNode=Fn(()=>{
    const at=positionGeometry.xz,p=vec2(at.x,at.y).toVar(),q=abs(p).toVar(),wide=max(q.x,q.y).toVar(),r=length(p).toVar(),seed=own.y,grate=step(.5,own.x)
    const slow=noise(p.mul(5).add(seed.mul(211))).toVar(),fine=noise(p.mul(150).add(seed.mul(97))).toVar(),mid=noise(p.mul(31).add(seed.mul(53))).toVar()
    // Earth, trodden hard, with moss where nobody steps.
    const earth=vec3(.062,.047,.034).mul(slow.r.mul(.5).add(.72)).mul(fine.r.mul(.5).add(.75)).toVar()
    const pebble=smoothstep(.8,.9,noise(p.mul(70)).g)
    earth.assign(mix(earth,vec3(.17,.16,.15),pebble.mul(.6)))
    const green=vec3(.05,.075,.02).mul(fine.g.mul(.8).add(.55)),moss=smoothstep(.5,.72,slow.g.mul(.6).add(mid.g.mul(.4)).add(smoothstep(.42,.24,r).mul(.18)))
    earth.assign(mix(earth,green,moss.mul(.85)))

    // Four plates of cast iron with arcs of slots around the trunk.
    const ring=r.sub(.35).div(.082).toVar(),k=floor(ring),part=fract(atan(p.y,p.x).div(Math.PI*2).mul(16).add(k.mul(.5))).toVar()
    const across=smoothstep(.2,.27,fract(ring)).mul(smoothstep(.62,.55,fract(ring))),length0=smoothstep(.11,.15,part).mul(smoothstep(.89,.85,part))
    const slot=across.mul(length0).mul(step(.35,r)).mul(smoothstep(.72,.7,wide)).toVar(),seam=smoothstep(.005,.0025,min(q.x,q.y)).mul(step(.33,r))
    const lip=smoothstep(.022,.008,abs(r.sub(.335))),hole=smoothstep(.322,.316,r)
    const iron=mix(vec3(.075,.038,.023),vec3(.15,.076,.044),slow.r.mul(.6).add(mid.r.mul(.4))).mul(fine.r.mul(.3).add(.82)).add(lip.mul(.02)).toVar()
    // Dirt fills some of the slots, and moss grows in it.
    const filth=smoothstep(.4,.62,slow.b.mul(.7).add(mid.b.mul(.3))).toVar()
    iron.assign(mix(iron,mix(vec3(.008),mix(earth,green,.45).mul(.8),filth),max(slot,seam)))
    const plates=mix(iron,earth,hole)
    const inner=mix(earth,plates,grate).toVar()

    // The rim of small granite setts, each with its own grey.
    const long=select(q.x.greaterThan(q.y),p.y,p.x),block=long.add(HALF).div(.157).add(seed).toVar(),cell=floor(block).add(select(q.x.greaterThan(q.y),step(0,p.x),step(0,p.y).add(2)).mul(31)).toVar()
    const tone=noise(vec2(cell.mul(7).add(.5),seed.mul(200))).toVar(),jointed=min(fract(block),fract(block).oneMinus()).mul(.157),sides=min(wide.sub(HALF-RIM),float(HALF).sub(wide))
    const body=smoothstep(.004,.016,min(jointed,sides).add(mid.g.sub(.5).mul(.008))).toVar()
    const sett=mix(vec3(.2,.195,.185),vec3(.245,.2,.18),step(.7,tone.g)).mul(tone.r.mul(.5).add(.68)).mul(fine.b.mul(.35).add(.8)),rim=step(HALF-RIM,wide).toVar()
    const colour=mix(inner,mix(mix(vec3(.05,.045,.038),green,filth.mul(.8)),sett,body),rim).toVar()
    relief.assign(mix(mix(slow.r.mul(.012).add(fine.r.mul(.003)),float(.006).sub(max(slot,seam).mul(.012)).add(lip.mul(.003)),grate.mul(hole.oneMinus())),body.mul(.012).add(fine.g.mul(.002)),rim))
    shine.assign(mix(.95,.62,grate.mul(hole.oneMinus()).mul(rim.oneMinus()).mul(slot.oneMinus())))
    if(u.sky)colour.mulAssign(u.sky.rain.mul(-.42).add(1))
    // Snow stays, but the trunk throws back enough light to melt a ring round itself.
    const white=u.broadleaf.oneMinus().mul(smoothstep(.27,.42,r.add(slow.r.sub(.5).mul(.16)))).mul(smoothstep(.2,.42,slow.g.add(slow.a.mul(.35))))
    colour.assign(mix(colour,vec3(.72,.76,.81).mul(slow.b.mul(.14).add(.88)),white))
    relief.assign(mix(relief,slow.g.mul(.03),white))
    return vec4(colour,1)
  })()
  stone.normalNode=raised(relief,normalize(up))
  stone.roughnessNode=u.sky?mix(shine,.3,u.sky.rain.mul(.6)):shine
  Object.assign(stone,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  steady(stone)

  const timber=new SheenMaterial()
  timber.colorNode=Fn(()=>{
    const p=positionGeometry,grain=texture(grit,vec2(p.x.add(p.z).mul(90),p.y.mul(7)).div(256)).r.mul(.5).add(.72)
    // They go grey where the rain runs down.
    const ink=attribute<'vec3'>('color','vec3'),grey=vec3(dot(ink,vec3(.33)))
    return vec4(mix(ink,grey,smoothstep(.2,1.6,p.y).mul(.55)).mul(grain),1)
  })()
  timber.roughness=.88
  steady(timber)

  const matrix=new Matrix4(),tint=new Color()
  function makeTile(tile:Tile,plants:readonly Plant[]){
    const feet=plants.flatMap(plant=>footOf(tile,plant)??[])
    if(!feet.length)return
    const group=new Group(),squares=new InstancedMesh(plate,stone,feet.length),young=feet.filter(({staked})=>staked)
    group.name='Feet of street trees'
    feet.forEach(({x,y,z,yaw,east,south,grate,push,seed},i)=>{
      matrix.makeRotationY(yaw)
      const e=matrix.elements
      // A shear keeps the square on the slope of the pavement.
      for(const c of [0,8])e[c+1]=e[c]*east+e[c+2]*south
      e[4]=-east;e[6]=-south
      squares.setMatrixAt(i,matrix.setPosition(x,y+.012,z))
      squares.setColorAt(i,tint.setRGB(Number(grate),seed,push))
    })
    squares.receiveShadow=true
    group.add(squares)
    const meshes:InstancedMesh[]=[squares]
    if(young.length){
      const wood=new InstancedMesh(poles,timber,young.length)
      young.forEach(({x,y,z,yaw,seed},i)=>wood.setMatrixAt(i,matrix.makeRotationY(yaw+Math.floor(seed*4)*Math.PI/2).setPosition(x,y,z)))
      wood.castShadow=wood.receiveShadow=true
      group.add(wood)
      meshes.push(wood)
    }
    for(const mesh of meshes)mesh.computeBoundingSphere()
    group.userData.dispose=()=>{
      for(const mesh of meshes)mesh.dispose()
      group.clear()
    }
    return group
  }
  return {makeTile,dispose(){plate.dispose();poles.dispose();stone.dispose();timber.dispose()}}
}
