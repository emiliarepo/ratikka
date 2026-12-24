import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cos,exp,float,floor,fract,fwidth,hash,max,min,mix,positionGeometry,positionWorld,sin,smoothstep,step,varying,vec2,vec3} from 'three/tsl'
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
  /** Height and a number of its own from 0 to 1 for each wall. */
  own:Float32Array<ArrayBuffer>
  roofs:Float32Array<ArrayBuffer>
  index:Uint32Array<ArrayBuffer>
  /** Walls and roof corners of the houses that reach each of `SIZES`. */
  steps:{walls:number;corners:number}[]
  sphere:T.Sphere
}

/** The shapes of a piece of the city, largest houses first. */
export function district(shells:readonly Shell[],smallest=SMALLEST):District|undefined{
  const houses=shells.flatMap(([base,top,,flat])=>{
    const ring:[number,number][]=[]
    for(let i=0;i+1<flat.length;i+=2)ring.push([flat[i],flat[i+1]])
    const height=Math.min(140,top-base)
    if(ring.length<3||!(height>2))return []
    const area=ringArea(ring)
    if(area<smallest)return []
    let outline:Ring=simplify(ring,TOLERANCE)
    if(outline.length<3)outline=ring
    return [{outline,height,size:Math.max(height,Math.sqrt(area)),seed:Math.abs(Math.sin(flat[0]*12.9898+flat[1]*78.233)*43758.5453)%1}]
  }).sort((a,b)=>b.size-a.size)
  if(!houses.length)return
  const walls:number[]=[],own:number[]=[],roofs:number[]=[],index:number[]=[],steps:District['steps']=[]
  const box=new T.Box3(),corner=new T.Vector3()
  for(const {outline,height,size,seed} of houses){
    while(steps.length<SIZES.length&&size<SIZES[steps.length])steps.push({walls:own.length/2,corners:index.length})
    let turn=0
    outline.forEach(([x,z],i)=>{const [a,c]=outline[(i+1)%outline.length];turn+=x*c-a*z})
    // Every outline runs the same way round, so that one side of each wall is its outside.
    const ring=turn<0?[...outline].reverse():outline,first=roofs.length/3
    ring.forEach(([x,z],i)=>{
      const [a,c]=ring[(i+1)%ring.length]
      walls.push(x,z,a,c)
      own.push(height,seed)
      roofs.push(x,height,z)
      box.expandByPoint(corner.set(x,height,z))
    })
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring.map(([x,z])=>new T.Vector2(x,z)),[]))index.push(first+a,first+c,first+b)
  }
  while(steps.length<SIZES.length)steps.push({walls:own.length/2,corners:index.length})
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
  const wall=attribute<'vec4'>('wall','vec4'),own=attribute<'vec2'>('own','vec2')
  const run=wall.zw.sub(wall.xy),length=run.length(),height=own.x
  const material=new MeshBasicNodeMaterial()
  const at=mix(wall.xy,wall.zw,positionGeometry.x)
  material.positionNode=vec3(at.x,positionGeometry.y.mul(height),at.y)
  // Whole windows on every wall, however long.
  const bays=max(1,floor(length.div(BAY))),storeys=max(1,floor(height.div(STOREY)))
  const st=varying(vec2(positionGeometry.x.mul(bays),positionGeometry.y.mul(storeys))),seed=varying(own.y).setInterpolation('flat','first')
  const facing=varying(run.x.mul(.36).add(run.y.mul(.93)).div(max(length,.01)))
  const corner=varying(wall.x.mul(3.1).add(wall.y.mul(7.7)).abs()).setInterpolation('flat','first')
  const cell=floor(st),own2=fract(st)
  const id=hash(cell.x.add(cell.y.mul(131)).max(0).add(floor(corner)).add(floor(seed.mul(4096))))
  // Somebody comes home or goes to bed. Each window has its own moment within some minutes.
  const shift=floor(u.time.div(210).add(id)),luck=hash(id.mul(9973).add(shift.mul(17)).add(cell.y))
  // In some houses nearly all sleep, and in others many are awake.
  const awake=mix(float(.1),float(.62),hash(seed.mul(7919)))
  const lit=step(luck,awake)
  const aa=max(fwidth(st),vec2(.001)),half=vec2(.27,.3)
  const inside=smoothstep(aa.mul(-.6),aa.mul(.6),half.sub(own2.sub(vec2(.5,.52)).abs()))
  const warm=mix(vec3(1,.43,.13),vec3(1,.66,.34),hash(id.mul(513)))
  const pane=mix(warm,vec3(.5,.68,1),step(.955,hash(id.mul(331)))).mul(mix(float(.35),float(1),hash(id.mul(77))))
  const near=pane.mul(lit).mul(inside.x).mul(inside.y)
  // Windows smaller than a pixel would sparkle as the camera moves. Far walls get the light of all of them.
  const far=vec3(.62,.34,.145).mul(awake).mul(.42)
  const blur=smoothstep(.8,2.4,max(aa.x,aa.y))
  const wallColour=vec3(.0065,.0085,.017).add(vec3(.034,.006,.01).mul(facing.max(0))).add(vec3(.055,.027,.01).mul(exp(positionWorld.y.mul(-.22))))
  material.colorNode=inAir(wallColour.add(mix(near.mul(1.5),far,blur)) as Node<'vec3'>)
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
  private readonly parts:{sides:T.InstancedBufferGeometry;tops:T.BufferGeometry;steps:District['steps'];sphere:T.Sphere}[]=[]
  constructor(private readonly fine=1){}
  add({walls,own,roofs,index,steps,sphere}:District){
    const sides=new T.InstancedBufferGeometry(),tops=new T.BufferGeometry()
    sides.setAttribute('position',this.quad)
    sides.setIndex(this.corners)
    sides.setAttribute('wall',new T.InstancedBufferAttribute(walls,4))
    sides.setAttribute('own',new T.InstancedBufferAttribute(own,2))
    sides.instanceCount=own.length/2
    tops.setAttribute('position',new T.BufferAttribute(roofs,3))
    tops.setIndex(new T.BufferAttribute(index,1))
    sides.boundingSphere=tops.boundingSphere=sphere
    for(const [shape,material] of [[sides,this.wall],[tops,this.roof]] as const){
      const mesh=new T.Mesh(shape,material)
      mesh.renderOrder=5
      this.group.add(mesh)
    }
    this.parts.push({sides,tops,steps,sphere})
  }
  /** Leave out what is too small to see from here. */
  look(eye:T.Vector3,pixel:number){
    for(const {sides,tops,steps,sphere} of this.parts){
      const step=steps[stepAt(Math.max(0,eye.distanceTo(sphere.center)-sphere.radius),pixel,this.fine)]
      sides.instanceCount=step.walls
      tops.setDrawRange(0,step.corners)
    }
  }
  get walls(){return this.parts.reduce((n,{steps})=>n+steps[steps.length-1].walls,0)}
  dispose(){
    for(const {sides,tops} of this.parts){sides.dispose();tops.dispose()}
    this.wall.dispose()
    this.roof.dispose()
  }
}
