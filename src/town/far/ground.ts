import * as T from 'three'
import type {Node} from 'three/webgpu'
import {float,floor,hash,max,mix,positionGeometry,positionWorld,smoothstep,texture,transformNormalToView,varying,vec2,vec3} from 'three/tsl'
import {CompactWays,trace} from '../../ui/map/compact.js'
import {LitMaterial} from '../../render/gpu/lit.js'
import {number,pair,steady} from '../../render/gpu/nodes.js'
import type {RegionalRelief} from '../../render/land.js'
import type {SkyUniforms} from '../../render/weather.js'

type F=Node<'float'>
type V4=Node<'vec4'>
/** Metres between two points of a shore, a wood and a street that are kept. */
export const GAPS={sea:5,water:6,green:14,main:5} as const
/** Half the width of a large street, and how far the light of a lamp reaches on the ground. */
const STREET=13,POOL=21
/** Steps of the picture for the light of one lamp right below it. The root of it is stored, so that a dark street keeps its shades. */
export const LIT=150
/** The map has whole metres of height below this, as `hills` in the relief has them: half a metre to a step, from 8 m below the sea. */
const HEIGHT=.5,BELOW=-8
/** So many metres of dark forest and sea lie around the survey, until the haze has them. */
const BEYOND=42000

/** How thick the air is over the city on a clear evening, so that land and sky meet in it some 25 km away, and what of a thicker air in the street is left up there. */
const AIR=6.8e-5,THICK=.42,PLAIN=.0006
/** So many times as far as in the street one sees from high above. `haze` is the one down there. */
export const farSight=(haze:number)=>Math.max(1,haze/(AIR*Math.max(1,haze/PLAIN)**THICK))

/** What lies on the ground of the whole region, as a picture: water, greenery, large streets and the light of lamps. */
export function* paintRegion(ways:CompactWays,bounds:readonly number[],lamps:Iterable<readonly [x:number,z:number,power:number]>,texel:number):Generator<void,T.DataTexture>{
  const [left,top,right,bottom]=bounds,wide=Math.round((right-left)/texel),high=Math.round((bottom-top)/texel)
  const canvas=new OffscreenCanvas(wide,high),ink=canvas.getContext('2d',{willReadFrequently:true})
  if(!ink)throw Error('No picture of the region')
  ink.fillStyle='#000'
  ink.fillRect(0,0,wide,high)
  ink.setTransform(1/texel,0,0,1/texel,-left/texel,-top/texel)
  ink.globalCompositeOperation='lighter'
  ink.lineJoin='round'
  let done=0
  const sea=new Path2D()
  for(const {kind,points,ends} of ways.batches){
    for(let i=0;i<ends.length;i++){
      const from=i?ends[i-1]:0
      if(kind==='sea'){trace(sea,points,from,ends[i],0);sea.closePath();continue}
      const path=new Path2D()
      trace(path,points,from,ends[i],0)
      if(kind==='main'){ink.strokeStyle='#00f';ink.lineWidth=STREET;ink.stroke(path)}
      else{ink.fillStyle=kind==='green'?'#0f0':'#f00';ink.fill(path)}
      if(++done%400===0)yield
    }
  }
  ink.fillStyle='#f00'
  ink.fill(sea,'evenodd')
  yield
  const light=new Float32Array(wide*high),reach=Math.ceil(POOL/texel)+1
  done=0
  for(const [x,z,power] of lamps){
    const u=(x-left)/texel-.5,v=(z-top)/texel-.5,a=Math.round(u),b=Math.round(v)
    for(let j=Math.max(0,b-reach);j<=Math.min(high-1,b+reach);j++)for(let i=Math.max(0,a-reach);i<=Math.min(wide-1,a+reach);i++){
      const far=Math.hypot(i-u,j-v)*texel/POOL
      if(far<1)light[j*wide+i]+=power*(1-far*far)**2
    }
    if(++done%4000===0)yield
  }
  const data=new Uint8Array(4*wide*high),rows=256
  for(let y=0;y<high;y+=rows){
    const n=Math.min(rows,high-y),part=ink.getImageData(0,y,wide,n).data
    for(let i=0,o=4*wide*y,l=wide*y;i<part.length;i+=4,o+=4,l++){
      data[o]=part[i];data[o+1]=part[i+1];data[o+2]=part[i+2]
      data[o+3]=Math.min(255,Math.round(LIT*Math.sqrt(light[l])))
    }
    yield
  }
  const map=new T.DataTexture(data,wide,high)
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.needsUpdate=true
  return map
}

/** The ground of the whole region: the relief of the survey, with that picture on it. */
export class FarLand {
  readonly mesh:T.Mesh<T.BufferGeometry,LitMaterial>
  readonly middle=pair()
  /** The city itself has the ground this close to `middle`. */
  readonly inner=number(0)
  /** How much light the lamps throw on it. */
  readonly lamps=number(1)
  private readonly relief:T.DataTexture
  constructor(readonly map:T.DataTexture,land:RegionalRelief,private readonly u:Pick<SkyUniforms,'night'|'snow'|'shutter'|'skyMid'|'horizon'>,every=2){
    const {hills,step,columns,rows,bounds:[left,top,right,bottom]}=land,wide=Math.ceil(columns/4),high=Math.ceil(rows/4),metres=step*4
    // Trees belong to the height, so that a wood stands over its fields as a dark mass.
    const relief=new Uint8Array(2*wide*high)
    for(let i=0;i<wide*high;i++){relief[2*i]=hills[2*i];relief[2*i+1]=hills[2*i+1]<128?Math.min(255,hills[2*i+1]*14):0}
    this.relief=new T.DataTexture(relief,wide,high,T.RGFormat)
    this.relief.unpackAlignment=1
    this.relief.minFilter=this.relief.magFilter=T.LinearFilter
    this.relief.needsUpdate=true
    const n=Math.floor((wide-1)/every),m=Math.floor((high-1)/every),place=new Float32Array(3*(n+1)*(m+1)),index=new Uint32Array(6*n*m)
    for(let j=0,k=0;j<=m;j++)for(let i=0;i<=n;i++){
      place[k++]=left+i*every*metres+(i===0?-BEYOND:i===n?BEYOND:0);k++;place[k++]=top+j*every*metres+(j===0?-BEYOND:j===m?BEYOND:0)
    }
    for(let j=0,k=0;j<m;j++)for(let i=0;i<n;i++){
      const a=j*(n+1)+i,b=a+n+1
      index.set([a,b,a+1,a+1,b,b+1],k)
      k+=6
    }
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.BufferAttribute(place,3))
    shape.setIndex(new T.BufferAttribute(index,1))
    shape.boundingSphere=new T.Sphere(new T.Vector3((left+right)/2,0,(top+bottom)/2),Math.hypot(right-left,bottom-top)/2+BEYOND*1.5)
    const m2=this.material(vec2(left,top),vec2(wide*metres,high*metres),metres,vec2(right-left,bottom-top))
    this.mesh=new T.Mesh(shape,steady(m2,this.relief,map))
    this.mesh.name='Far land'
    this.mesh.matrixAutoUpdate=false
  }
  private material(corner:Node<'vec2'>,span:Node<'vec2'>,metres:number,whole:Node<'vec2'>){
    const {u}=this,m=new LitMaterial()
    // A sample of the relief lies on the corner of its cell.
    const at=(xz:Node<'vec2'>)=>(texture(this.relief,xz.sub(corner).add(metres/2).div(span)).level(float(0)) as unknown as V4)
    const height=(xz:Node<'vec2'>)=>max(at(xz).r.mul(255*HEIGHT).add(BELOW),.35) as unknown as F
    const spot=positionGeometry.xz
    m.positionNode=vec3(spot.x,height(spot),spot.y)
    // Where the survey ends the lamps go out over some kilometres, and the forest goes on.
    const past=positionWorld.xz.sub(corner.add(whole.mul(.5))).abs().sub(whole.mul(.5)),out=max(past.x,past.y)
    const slope=(way:Node<'vec2'>)=>height(spot.sub(way)).sub(height(spot.add(way))).div(metres*4)
    m.normalNode=transformNormalToView(varying(vec3(slope(vec2(metres*2,0)),1,slope(vec2(0,metres*2))).normalize())).normalize()
    const xz=positionWorld.xz,what=texture(this.map,xz.sub(corner).div(whole)) as unknown as V4
    const water=smoothstep(.42,.58,what.r),kept=smoothstep(-1400,-150,out).oneMinus().toVar(),wood=mix(float(1),at(xz).g,kept).toVar(),green=what.g.mul(kept).toVar(),street=smoothstep(.15,.7,what.b).mul(kept).toVar()
    const cell=floor(xz.div(9)),grain=hash(cell.x.add(cell.y.mul(4001)).add(2e7))
    const lawn=mix(vec3(.105,.125,.062),vec3(.022,.036,.021),max(wood,green.mul(.35)))
    const town=mix(vec3(.17,.168,.15),vec3(.2,.2,.19),grain)
    const plain=mix(vec3(.022,.036,.021),mix(mix(town,lawn,max(green,wood)),vec3(.115,.117,.12),street),kept).mul(grain.mul(.24).add(.88))
    m.colorNode=mix(plain,vec3(.66,.72,.77),u.snow.mul(mix(float(.86),float(.42),wood)).mul(street.mul(.45).oneMinus()))
    // The sea has a plane of its own. A lake is only here, and mirrors the sky.
    const pool=what.a.mul(255/LIT).pow(2).mul(street.mul(.55).add(.42)).mul(kept)
    m.emissiveNode=vec3(1,.66,.32).mul(pool).mul(u.night).mul(this.lamps).mul(u.shutter).mul(mix(plain.add(.05),vec3(.6),u.snow.mul(.7)))
    const away=xz.sub(this.middle).length() as unknown as F
    m.maskNode=away.greaterThan(this.inner).and(water.lessThan(.5)) as unknown as Node<'bool'>
    return m
  }
  dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.relief.dispose();this.map.dispose()}
}
