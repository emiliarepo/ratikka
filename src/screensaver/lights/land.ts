import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {cameraPosition,float,mx_noise_float,positionLocal,positionWorld,pow,vec2,vec3} from 'three/tsl'
import type {CompactWays} from '../../ui/map/compact.js'
import type {Bounds} from '../../ui/map/data.js'
import {STRIDE} from './glow.js'
import {inAir,skyAt,starsAt,u} from './look.js'

type Ring=[number,number][]
/** Beyond the haze. */
const OUT=45000

function* shapes(ways:CompactWays,wanted:string):Generator<Ring>{
  for(const {kind,points,ends} of ways.batches)if(kind===wanted)for(let i=0;i<ends.length;i++){
    const ring:Ring=[]
    for(let j=i?ends[i-1]:0;j<ends[i];j+=2)ring.push([points[j],points[j+1]])
    yield ring
  }
}
const inside=([x,z]:Ring[number],ring:Ring)=>{
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)odd=!odd
  }
  return odd
}

/** Water and its islands from rings in any order. A ring inside an odd number of others is land. */
export function nest(rings:readonly Ring[]){
  const open=rings.map(ring=>{
    const last=ring[ring.length-1]
    return ring.length>1&&ring[0][0]===last[0]&&ring[0][1]===last[1]?ring.slice(0,-1):ring
  }).filter(ring=>ring.length>2)
  const rows=open.map(ring=>{
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
    const box=[xs.reduce((a,b)=>Math.min(a,b)),zs.reduce((a,b)=>Math.min(a,b)),xs.reduce((a,b)=>Math.max(a,b)),zs.reduce((a,b)=>Math.max(a,b))]
    return {ring,box,size:(box[2]-box[0])*(box[3]-box[1])}
  }).sort((a,b)=>b.size-a.size)
  const depth:number[]=[],waters:{ring:Ring;islands:Ring[]}[]=[],own=new Map<number,typeof waters[number]>()
  rows.forEach(({ring,box},i)=>{
    let parent=-1
    // The smallest ring around it is the last one, as they come in order of size.
    for(let j=i-1;j>=0&&parent<0;j--){
      const b=rows[j].box
      if(box[0]>=b[0]&&box[1]>=b[1]&&box[2]<=b[2]&&box[3]<=b[3]&&inside(ring[0],rows[j].ring))parent=j
    }
    depth[i]=parent<0?0:depth[parent]+1
    if(depth[i]%2===0){
      const water={ring,islands:[]}
      waters.push(water)
      own.set(i,water)
    }else own.get(parent)?.islands.push(ring)
  })
  return waters
}

function flat(areas:readonly {ring:Ring;islands:Ring[]}[],y:number){
  const position:number[]=[],index:number[]=[],vector=([x,z]:Ring[number])=>new T.Vector2(x,z)
  for(const {ring,islands} of areas){
    const contour=ring.map(vector),holes=islands.map(island=>island.map(vector)),first=position.length/3
    const faces=T.ShapeUtils.triangulateShape(contour,holes)
    for(const {x,y:z} of [contour,...holes].flat())position.push(x,y,z)
    for(const [a,b,c] of faces)index.push(first+a,first+b,first+c)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(position,3))
  shape.setIndex(new T.BufferAttribute(new Uint32Array(index),1))
  return shape
}

/** Large streets as faint rods on the ground. Their ends hold the metres driven so far in place of a power. */
export function streets(ways:CompactWays){
  const rods:number[]=[]
  let from=0
  for(const way of shapes(ways,'main'))for(let i=1;i<way.length;i++){
    const [x,z]=way[i-1],[a,c]=way[i],to=from+Math.hypot(a-x,c-z)
    rods.push(x,.4,z,from,a,.4,c,to,.02,.0105,.0048,2.1)
    from=to%50000
  }
  if(rods.length%STRIDE)throw Error('Uneven rods')
  return new Float32Array(rods)
}

/** Sky, land, parks and water. All of it is flat and lies below everything else, so none of it asks for depth. */
export function createLand(ways:CompactWays,[left,,right,bottom]:Bounds){
  const group=new T.Group(),shapesMade:T.BufferGeometry[]=[],materials:MeshBasicNodeMaterial[]=[]
  function layer(shape:T.BufferGeometry,colour:Node<'vec3'>,order:number){
    const material=new MeshBasicNodeMaterial({side:T.DoubleSide,depthTest:false,depthWrite:false}),mesh=new T.Mesh(shape,material)
    material.colorNode=colour
    mesh.frustumCulled=false
    mesh.renderOrder=order
    shapesMade.push(shape)
    materials.push(material)
    group.add(mesh)
    return mesh
  }
  const dome=layer(new T.SphereGeometry(100,48,24),skyAt(positionLocal.normalize()).add(starsAt(positionLocal.normalize())) as Node<'vec3'>,0)
  const soil=mx_noise_float(positionWorld.xz.mul(.0011)).mul(.25).add(1)
  const plain=layer(new T.CircleGeometry(OUT*1.6,64).rotateX(-Math.PI/2),inAir(vec3(.0098,.0068,.0066).mul(soil) as Node<'vec3'>),1)
  layer(flat([...shapes(ways,'green')].map(ring=>({ring,islands:[]})),0),inAir(vec3(.0062,.0076,.0052).mul(soil) as Node<'vec3'>),2)
  // The sea goes on where the map ends.
  const sea=[...shapes(ways,'sea')].map(ring=>ring.map(([x,z]):[number,number]=>
    [x>=right-2?x+OUT:x<=left+2?x-OUT:x,z>=bottom-2?z+OUT:z]))
  const lakes=[...shapes(ways,'water')].map(ring=>({ring,islands:[]}))
  const from=positionWorld.sub(cameraPosition).normalize(),drift=vec2(u.time.mul(.012),u.time.mul(.008))
  const far=positionWorld.sub(cameraPosition).length()
  const swell=mx_noise_float(positionWorld.xz.mul(vec2(.011,.023)).add(drift)).add(mx_noise_float(positionWorld.xz.mul(vec2(.047,.031)).sub(drift.mul(3))).mul(.5))
    .mul(float(1).sub(far.div(7000).clamp(0,1)))
  const mirror=skyAt(vec3(from.x,from.y.abs().add(swell.mul(.11)).max(.01),from.z))
  const water=vec3(.0016,.0085,.0215).add(mirror.mul(pow(float(1).sub(from.y.abs().min(1)),4).mul(.55).add(.1)))
  layer(flat([...nest(sea),...lakes],0),inAir(water as Node<'vec3'>),3)
  return {group,
    /** The sky and the plain have no end, wherever the eye goes. */
    follow(eye:T.Vector3){
      dome.position.copy(eye)
      plain.position.set(eye.x,0,eye.z)
    },
    dispose(){
      for(const shape of shapesMade)shape.dispose()
      for(const material of materials)material.dispose()
    }}
}
