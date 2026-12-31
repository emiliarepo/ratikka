import {BufferGeometry,Float32BufferAttribute} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Discard,Fn,attribute,cameraViewMatrix,dot,float,floor,fract,instanceColor,mix,normalLocal,normalWorldGeometry,normalize,positionLocal,positionWorld,select,smoothstep,texture,varyingProperty,vec3,vec4} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {grit} from '../../render/grit.js'
import {streetLight} from '../../render/lamplight.js'
import {SNOW} from '../../render/materials.js'
import {blizzard} from '../../render/blizzard.js'
import {laidBy,fresh} from '../../render/winter-day.js'
import {coachGlass,coachwork,type Coachwork} from './coachwork.js'

/** Metres between two points of the blanket, how far its rounded rim reaches, how steep a panel may be before snow slides off it, and the
 * height below which there are only sills and bumpers. */
const MESH=.075,RIM=.17,STEEP=.95,SILL=.55
/** How far the snow leans outwards at the sides of a car. */
const CROWN=.35

/** The highest point of the body over each place of a grid, or -1 beside it. */
function roofline(car:Coachwork,wide:number,long:number){
  const high=new Float32Array(wide*long).fill(-1),x0=-(wide-1)/2*MESH,z0=-(long-1)/2*MESH
  for(const shape of [coachwork(car),coachGlass(car)]){
    const {position}=shape.attributes,index=shape.index!
    for(let t=0;t<index.count;t+=3){
      const [a,b,c]=[0,1,2].map(k=>{const i=index.getX(t+k);return [(position.getX(i)-x0)/MESH,position.getY(i),(position.getZ(i)-z0)/MESH] as const})
      const area=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2])
      if(Math.abs(area)<1e-9)continue
      const edge=(of:0|2,round:typeof Math.floor,pick:typeof Math.min,last:number)=>Math.min(last,Math.max(0,round(pick(a[of],b[of],c[of]))))
      for(let k=edge(2,Math.ceil,Math.min,long);k<=edge(2,Math.floor,Math.max,long-1);k++)for(let i=edge(0,Math.ceil,Math.min,wide);i<=edge(0,Math.floor,Math.max,wide-1);i++){
        const u=((i-a[0])*(c[2]-a[2])-(c[0]-a[0])*(k-a[2]))/area,v=((b[0]-a[0])*(k-a[2])-(i-a[0])*(b[2]-a[2]))/area
        if(u<-1e-6||v<-1e-6||u+v>1+1e-6)continue
        const y=a[1]+(b[1]-a[1])*u+(c[1]-a[1])*v
        if(y>high[k*wide+i])high[k*wide+i]=y
      }
    }
    shape.dispose()
  }
  return high
}

/** What a snowfall leaves on a car that stands: one blanket over bonnet, glass, roof and boot, with a round rim wherever a panel falls away.
 * `lie` is how thick it is there, from 0 to 1, and 1 on the glass that a driver scrapes clean. */
export function blanket(car:Coachwork){
  const wide=2*Math.ceil(car.w/MESH)+1,long=2*Math.ceil(car.l/MESH)+1,high=roofline(car,wide,long),near=[1,-1,wide,-wide]
  const steep=high.map((y,n)=>{
    const i=n%wide,k=Math.floor(n/wide)
    return y<SILL||!i||!k||i===wide-1||k===long-1?9:Math.max(...near.map(d=>Math.abs(high[n+d]-y)/MESH))
  })
  const reach=Math.ceil(RIM/MESH),lie:number[]=[],place:number[]=[],index:number[]=[]
  let thick=new Float32Array(high.length)
  for(let n=0;n<high.length;n++){
    const i=n%wide,k=Math.floor(n/wide),z=(k-(long-1)/2)*MESH
    let rim=RIM
    if(steep[n]>STEEP)rim=0
    else for(let a=-reach;a<=reach;a++)for(let b=-reach;b<=reach;b++)
      if((steep[n+a*wide+b]??9)>STEEP)rim=Math.min(rim,Math.hypot(a,b)*MESH)
    thick[n]=Math.sqrt(1-(1-rim/RIM)**2)*(1-.55*Math.min(1,Math.max(0,(steep[n]-.3)/.6)))
    place.push((i-(wide-1)/2)*MESH,high[n],z)
    lie.push(0,z>car.foot+.04&&z<car.front-.05||z>car.back+.05&&z<car.tail?1:0)
  }
  // The squares of the grid would show as steps along its rim.
  for(let round=0;round<2;round++)thick=thick.map((_,n)=>[0,...near].reduce((sum,d)=>sum+(thick[n+d]??0)*(d?.16:.36),0))
  for(const [n,own] of thick.entries())lie[n*2]=Math.max(0,own*1.3-.3)
  for(let k=1;k<long;k++)for(let i=1;i<wide;i++){
    const q=[k*wide+i-wide-1,k*wide+i-wide,k*wide+i,k*wide+i-1],held=q.filter(n=>lie[n*2]>0)
    // A corner beside the car lies as high as the snow next to it.
    if(!held.length||q.some(n=>high[n]<0))continue
    index.push(q[0],q[3],q[1],q[1],q[3],q[2])
  }
  const g=new BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new Float32BufferAttribute(place.map((v,n)=>n%3===1?v+.12*lie[(n-1)/3*2]:v),3))
  g.computeVertexNormals()
  // It is a little higher along the middle. The wind also reads from this which side of the car a point is on.
  const {normal}=g.attributes
  for(let n=0;n<high.length;n++)normal.setXYZ(n,normal.getX(n)+CROWN*place[n*3]/car.w,normal.getY(n),normal.getZ(n)+CROWN*place[n*3+2]/car.l)
  g.setAttribute('position',new Float32BufferAttribute(place,3))
  g.setAttribute('lie',new Float32BufferAttribute(lie,2))
  return g
}

/** Snow on the cars that stand. It follows the instances of their bodies, whose colour carries the number plate, and that decides how long
 * a car has not moved: one in five came home today, and every other driver has scraped the glass. */
export function blanketSnow(){
  const thick=varyingProperty('float','blanketThick'),read=(p:Node<'vec2'>)=>texture(grit).sample(p) as unknown as Node<'vec4'>
  const material=new SheenMaterial(streetLight())
  material.positionNode=Fn(()=>{
    const code=floor(instanceColor.mul(.5)).toVar(),dice=(k:number)=>fract(dot(code,vec3(.6180339,.7548776,.5698402)).mul(k)),lie=attribute<'vec2'>('lie','vec2')
    const stood=dice(1),depth=select(stood.lessThan(.2),0,stood.mul(.11).add(.03)).add(fresh.mul(.05)).add(blizzard.deep.mul(.55))
    const rolls=((texture(grit) as TextureNode).sample(positionLocal.xz.mul(1.7/256)).level(float(0)) as unknown as Node<'vec4'>).x
    const scraped=lie.y.mul(select(dice(7).lessThan(.5),fresh.oneMinus(),0))
    // Glass and rims that face the wind keep little, and behind the car it hangs over. The normal already stands as the car does.
    const lee=dot(normalLocal.xz,laidBy).clamp(-.4,.4).toVar(),lip=lee.max(0).mul(2.4).toVar()
    const over=lie.x.mul(depth).mul(select(lee.lessThan(0),lee.mul(1.9),lee.mul(1.1)).add(1)).mul(rolls.mul(.5).add(.72)).mul(scraped.oneMinus()).toVar()
    thick.assign(over)
    instanceColor.assign(vec3(1))
    return positionLocal.add(vec3(laidBy.x.mul(over).mul(lip),over.sub(smoothstep(0,.02,over).oneMinus().mul(.03)),laidBy.y.mul(over).mul(lip)))
  })()
  material.colorNode=Fn(()=>{
    const p=positionWorld.xz,coarse=read(p.mul(9/256)).toVar(),fine=read(p.mul(61/256)).toVar()
    Discard(thick.lessThan(coarse.y.mul(.012).add(.002)))
    return vec3(...SNOW).mul(coarse.x.mul(.16).add(fine.x.mul(.1)).add(.85)).mul(mix(.8,1,smoothstep(0,.05,thick)))
  })()
  material.normalNode=Fn(()=>{
    const p=positionWorld.xz,bump=read(p.mul(9/256)).xy.sub(.5).mul(.3).add(read(p.mul(61/256)).xy.sub(.5).mul(.22))
    return normalize(cameraViewMatrix.mul(vec4(normalize(normalWorldGeometry.add(vec3(bump.x,0,bump.y))),0)).xyz)
  })()
  return steady(Object.assign(material,{roughness:.88,metalness:0}))
}
