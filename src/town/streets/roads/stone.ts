import {BufferAttribute,BufferGeometry,Mesh} from 'three'
import type {Node} from 'three/webgpu'
import {attribute,cameraViewMatrix,dFdx,dFdy,float,floor,length,min,mix,normalWorldGeometry,normalize,positionWorld,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {lampLit,nightLight,sunWay} from '../../../render/lamplight.js'
import {grain} from '../../../render/gpu/grain.js'
import {grit} from '../../../render/grit.js'
import {SNOW,lying,surfaceWater} from '../../../render/materials.js'
import type {Tile} from '../../ground/spatial.js'
import {cornered,kerbRuns,lengthOf} from '../../ground/edges/runs.js'
import {STONE,behindFront,stoneOf,uprightLean} from '../../ground/kerb.js'
import {ground} from './record.js'

type V2=Node<'vec2'>
type StoneTile=Pick<Tile,'x'|'z'|'h'|'ground'|'dim'|'factor'> & {kerbRuns?:unknown}

/** Metres that the front edge is worn round, and how deep the stone goes into the ground. */
const ROUND=.024,SUNK=.02
/** The kerbs that the map brings itself, as raised stones on Ultra. They are as wide as those that the ground paints beside them, of the same stone, and begin at the
 * same line. For each corner `stone` holds the metres along the row, across it from the front, up its face, and to the nearest end. */
export function stoneShape(tile:StoneTile){
  const runs=kerbRuns(tile.kerbRuns)
  if(!runs.length)return
  const position:number[]=[],normal:number[]=[],stone:number[]=[],index:number[]=[]
  for(const run of runs.map(own=>cornered(own,runs,STONE))){
    const total=lengthOf(run),count=Math.max(1,Math.round(total))
    // A row begins and ends in the middle between two joints, so no sliver is left over.
    let s=0,before=-1
    for(let i=0;i<run.length;i++){
      const [x,z,high]=run[i],a=run[i-1]??run[i],b=run[i+1]??run[i],long=Math.hypot(b[0]-a[0],b[1]-a[1])
      if(i)s+=Math.hypot(x-a[0],z-a[1])
      if(!long)break
      const nx=-(b[1]-a[1])/long,nz=(b[0]-a[0])/long,first=position.length/3
      // Around the stone: across, up, and how far the light sees it lean back.
      const around:readonly (readonly [across:number,up:number,flat:number])[]=[
        [0,-SUNK,0],[0,Math.max(.002,high-ROUND),0],[ROUND*.29,high-ROUND*.29,.707],[ROUND,high,1],[STONE,high,1],[STONE,high,2],[STONE,-SUNK,2]]
      for(const [across,up,flat] of around){
        const u=x+nx*across,v=z+nz*across,out=flat===2?1:-Math.sqrt(1-flat*flat)
        position.push(tile.x+u,ground(tile,u,v)+up,tile.z+v)
        normal.push(nx*out,flat===2?0:flat,nz*out)
        stone.push(.5+s*count/total,across,up/high,Math.min(s,total-s))
      }
      if(before>=0)for(let j=0;j<around.length-1;j++)if(j!==4)index.push(before+j,before+j+1,first+j+1,before+j,first+j+1,first+j)
      before=first
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(position),3))
  g.setAttribute('normal',new BufferAttribute(new Float32Array(normal),3))
  g.setAttribute('stone',new BufferAttribute(new Float32Array(stone),4))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}
let material:ReturnType<typeof lampLit>|undefined
function granite(){
  if(material)return material
  const at=attribute<'vec4'>('stone','vec4'),across=at.y,up=at.z.clamp(0,1),face=step(across,ROUND*.5).mul(step(.02,normalWorldGeometry.y.oneMinus()))
  const chance=(uv:V2)=>texture(grit,floor(uv).add(.5).div(256)).level(float(0)).y
  const place=positionWorld,p=mix(place.xz,vec2(at.x,place.y),step(.7,normalWorldGeometry.y).oneMinus()),pixel=length(dFdx(place)).max(length(dFdy(place))).max(.0015)
  const ahead=dFdx(at.x).abs().add(dFdy(at.x).abs()),speck=grain(p.mul(6.2)),patina=grain(place.xz.mul(.9))
  const crystals=texture(grit,p.mul(340/256)).rgb,clouds=texture(grit,p.mul(97/256)).rgb
  const {paint}=stoneOf({along:at.x,row:floor(place.x.add(place.z).div(256)),chance,ahead,behind:across.sub(STONE),pixel,end:at.w})
  const dry=paint({up,face,speck,patina,crystals,clouds}).mul(surfaceWater.mul(-.28).add(1))
  material=lampLit({vertexColors:false})
  material.colorNode=mix(dry,vec3(...SNOW),lying.mul(smoothstep(.3,.8,normalWorldGeometry.y)).mul(min(1,speck.mul(.6).add(.6))))
  material.roughnessNode=mix(.74,.3,surfaceWater)
  // The upright side gets the light of the street as the painted stones do.
  const lean=uprightLean(nightLight()??float(0)),n=normalWorldGeometry,tilted=normalize(n.add(vec3(0,float(1).div(lean),0).mul(n.y.clamp(0,1).oneMinus())))
  material.normalNode=cameraViewMatrix.transformDirection(tilted)
  // As the front looks up, the sun behind the stone would reach it.
  const sun=sunWay(),front=sun&&behindFront(n.xz.negate(),sun).mul(smoothstep(.3,.7,n.y).oneMinus())
  if(front)Object.assign(material,{receivedShadowNode:(shadow:Node<'vec3'>)=>shadow.mul(front.oneMinus())})
  return material
}
export function kerbstones(tile:StoneTile){
  const shape=stoneShape(tile)
  if(!shape)return
  const mesh=new Mesh(shape,granite())
  mesh.name='kerbstones'
  mesh.receiveShadow=true
  mesh.userData.dispose=()=>shape.dispose()
  return mesh
}
