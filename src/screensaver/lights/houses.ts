import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cos,exp,exp2,float,floor,fract,fwidth,hash,log2,max,min,mix,positionGeometry,positionWorld,pow,sin,smoothstep,step,varying,vec2,vec3} from 'three/tsl'
import {ringArea,simplify,type Ring} from '../../town/buildings/solid/outline.js'
import {inAir,u} from './look.js'

/** A house of the skyline: its foot and top in metres, and its outline as x, z, x, z. */
export type Shell=readonly [base:number,top:number,kind:string,ring:readonly number[],...rest:unknown[]]
/** Houses smaller than this many metres both ways are left out from the first distance where they shrink to a pixel or two. */
const SIZES=[40,26,18,13,9,0]
const TOLERANCE=2.2,SMALLEST=45,BAY=3.6,STOREY=3.3

export interface District {
  /** x and z of both ends of each wall. */
  walls:Float32Array<ArrayBuffer>
  /** Height, a number of its own from 0 to 1, and how much floodlight it has, for each wall. */
  own:Float32Array<ArrayBuffer>
  roofs:Float32Array<ArrayBuffer>
  index:Uint32Array<ArrayBuffer>
  /** Walls and roof corners of the houses that reach each of `SIZES`. */
  steps:{walls:number;corners:number}[]
  sphere:T.Sphere
}

/** The shapes of a piece of the city, largest houses first. */
export function district(shells:readonly Shell[],smallest=SMALLEST):District|undefined{
  const houses=shells.flatMap(([base,top,kind,flat])=>{
    const ring:[number,number][]=[]
    for(let i=0;i+1<flat.length;i+=2)ring.push([flat[i],flat[i+1]])
    const height=Math.min(140,top-base)
    if(ring.length<3||!(height>2))return []
    const area=ringArea(ring)
    if(area<smallest)return []
    let outline:Ring=simplify(ring,TOLERANCE)
    if(outline.length<3)outline=ring
    return [{outline,height,size:Math.max(height,Math.sqrt(area)),seed:Math.abs(Math.sin(flat[0]*12.9898+flat[1]*78.233)*43758.5453)%1,
      flood:kind==='landmark'?1:Math.min(.6,Math.max(0,(height-42)/80))}]
  }).sort((a,b)=>b.size-a.size)
  if(!houses.length)return
  const walls:number[]=[],own:number[]=[],roofs:number[]=[],index:number[]=[],steps:District['steps']=[]
  const box=new T.Box3(),corner=new T.Vector3()
  for(const {outline,height,size,seed,flood} of houses){
    while(steps.length<SIZES.length&&size<SIZES[steps.length])steps.push({walls:own.length/3,corners:index.length})
    let turn=0
    outline.forEach(([x,z],i)=>{const [a,c]=outline[(i+1)%outline.length];turn+=x*c-a*z})
    // Every outline runs the same way round, so that one side of each wall is its outside.
    const ring=turn<0?[...outline].reverse():outline,first=roofs.length/3
    ring.forEach(([x,z],i)=>{
      const [a,c]=ring[(i+1)%ring.length]
      walls.push(x,z,a,c)
      own.push(height,seed,flood)
      roofs.push(x,height,z)
      box.expandByPoint(corner.set(x,height,z))
    })
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring.map(([x,z])=>new T.Vector2(x,z)),[]))index.push(first+a,first+c,first+b)
  }
  while(steps.length<SIZES.length)steps.push({walls:own.length/3,corners:index.length})
  box.min.y=0
  return {walls:new Float32Array(walls),own:new Float32Array(own),roofs:new Float32Array(roofs),index:new Uint32Array(index),steps,
    sphere:box.getBoundingSphere(new T.Sphere())}
}

/** Which step of the sizes to draw at a distance. A pixel covers `pixel` metres at one metre. */
export function stepAt(distance:number,pixel:number,fine=1){
  const least=distance*pixel*2.2/fine
  let i=0
  while(i<SIZES.length-1&&SIZES[i]>least)i++
  return i
}

function wallMaterial(){
  const wall=attribute<'vec4'>('wall','vec4'),own=attribute<'vec3'>('own','vec3')
  const run=wall.zw.sub(wall.xy),length=run.length(),height=own.x
  const material=new MeshBasicNodeMaterial()
  const at=mix(wall.xy,wall.zw,positionGeometry.x)
  material.positionNode=vec3(at.x,positionGeometry.y.mul(height),at.y)
  // Whole windows on every wall, however long.
  const bays=max(1,floor(length.div(BAY))),storeys=max(1,floor(height.div(STOREY)))
  const st=varying(vec2(positionGeometry.x.mul(bays),positionGeometry.y.mul(storeys))),seed=varying(own.y).setInterpolation('flat','first')
  const facing=varying(run.x.mul(.36).add(run.y.mul(.93)).div(max(length,.01)))
  const corner=varying(wall.x.mul(3.1).add(wall.y.mul(7.7)).abs()).setInterpolation('flat','first')
  const house=floor(corner).add(floor(seed.mul(4096)))
  // In some houses nearly all sleep, and in others many are awake.
  const awake=mix(float(.1),float(.62),hash(seed.mul(7919))),aa=max(fwidth(st),vec2(.001))
  // Windows smaller than a pixel would melt into brown or sparkle as the camera moves. Farther away
  // one light stands for four, then for sixteen: fewer, brighter, and always large enough to see.
  const level=max(0,log2(max(aa.x,aa.y).mul(3.4))).min(7),whole=floor(level)
  const lights=(k:Node<'float'>)=>{
    const size=exp2(k),at=st.div(size),cell=floor(at),within=fract(at)
    const id=hash(cell.x.add(cell.y.mul(131)).max(0).add(house).add(k.mul(65537)))
    // Somebody comes home or goes to bed. Each window has its own moment within some minutes.
    const shift=floor(u.time.div(210).add(id)),luck=hash(id.mul(9973).add(shift.mul(17)).add(cell.y))
    const lit=step(luck,awake.mul(pow(.82,k)))
    const soft=aa.div(size).min(.5),inside=smoothstep(soft.mul(-.6),soft.mul(.6),vec2(.27,.3).sub(within.sub(vec2(.5,.52)).abs()))
    const warm=mix(vec3(1,.4,.11),vec3(1,.64,.3),hash(id.mul(513)))
    const pane=mix(warm,vec3(.5,.68,1),step(.955,hash(id.mul(331)))).mul(mix(float(.4),float(1.1),hash(id.mul(77))))
    return pane.mul(lit).mul(inside.x).mul(inside.y).mul(k.mul(.16).add(1.5))
  }
  const windows=mix(lights(whole),lights(whole.add(1)),smoothstep(.55,1,level.fract())).add(vec3(.85,.42,.13).mul(awake).mul(smoothstep(0,3,level)).mul(.07))
  const flood=varying(own.z).setInterpolation('flat','first')
  // Lamps on the ground light a landmark from below, and its bells or its clock have a light of their own under each roof.
  const landmark=step(.9,flood),up=positionWorld.y,below=varying(height).sub(up),post=st.x.fract().sub(.5).abs()
  const raised=exp(up.mul(-.06)).mul(1.15).add(exp(up.mul(-.02)).mul(.16)).mul(facing.mul(.3).add(.8)).mul(smoothstep(.5,.4,post).mul(.25).add(.75))
  const bells=smoothstep(.31,.24,post).mul(smoothstep(2.2,2.9,below)).mul(smoothstep(8.2,7.2,below)).mul(step(30,varying(height)))
  const lamps=mix(vec3(.048,.0324,.0162).mul(flood).mul(exp(up.mul(-.012)).mul(.7).add(.3)),vec3(.5,.3,.125).mul(raised).add(vec3(1.3,.8,.34).mul(bells)),landmark)
  const wallColour=vec3(.0065,.0085,.017).add(vec3(.034,.006,.01).mul(facing.max(0))).add(vec3(.055,.027,.01).mul(exp(positionWorld.y.mul(-.22))))
  material.colorNode=inAir(wallColour.add(lamps).add(windows.mul(step(flood,.9)).mul(flood.mul(.5).add(1))) as Node<'vec3'>)
  return material
}
function roofMaterial(){
  const material=new MeshBasicNodeMaterial()
  const grain=sin(positionWorld.x.mul(.021)).mul(cos(positionWorld.z.mul(.017))).mul(.12).add(1)
  material.colorNode=inAir(vec3(.0085,.0115,.023).mul(grain).mul(min(positionWorld.y.mul(.02).add(.75),1.5)) as Node<'vec3'>)
  return material
}

/** Every house of the city as a dark block with lit windows. */
export class Houses {
  readonly group=new T.Group()
  private readonly wall=wallMaterial()
  private readonly roof=roofMaterial()
  private readonly quad=new T.BufferAttribute(new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]),3)
  private readonly corners=new T.BufferAttribute(new Uint16Array([0,2,1,0,3,2]),1)
  private readonly parts:{sides:T.InstancedBufferGeometry;tops:T.BufferGeometry;steps:District['steps'];sphere:T.Sphere;meshes:T.Mesh[]}[]=[]
  constructor(private readonly fine=1){}
  add({walls,own,roofs,index,steps,sphere}:District){
    const sides=new T.InstancedBufferGeometry(),tops=new T.BufferGeometry()
    sides.setAttribute('position',this.quad)
    sides.setIndex(this.corners)
    sides.setAttribute('wall',new T.InstancedBufferAttribute(walls,4))
    sides.setAttribute('own',new T.InstancedBufferAttribute(own,3))
    sides.instanceCount=own.length/3
    tops.setAttribute('position',new T.BufferAttribute(roofs,3))
    tops.setIndex(new T.BufferAttribute(index,1))
    sides.boundingSphere=tops.boundingSphere=sphere
    const meshes=[new T.Mesh<T.BufferGeometry>(sides,this.wall),new T.Mesh(tops,this.roof)]
    for(const mesh of meshes){
      mesh.renderOrder=5
      this.group.add(mesh)
    }
    this.parts.push({sides,tops,steps,sphere,meshes})
  }
  /** Leave out what is too small to see from here. */
  look(eye:T.Vector3,pixel:number){
    for(const {sides,tops,steps,sphere,meshes} of this.parts){
      const step=steps[stepAt(Math.max(0,eye.distanceTo(sphere.center)-sphere.radius),pixel,this.fine)]
      sides.instanceCount=step.walls
      tops.setDrawRange(0,step.corners)
      for(const mesh of meshes)mesh.visible=step.walls>0
    }
  }
  get walls(){return this.parts.reduce((n,{steps})=>n+steps[steps.length-1].walls,0)}
  dispose(){
    for(const {sides,tops} of this.parts){sides.dispose();tops.dispose()}
    this.wall.dispose()
    this.roof.dispose()
  }
}
