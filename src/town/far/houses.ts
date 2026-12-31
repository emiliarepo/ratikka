import * as T from 'three'
import type {Node} from 'three/webgpu'
import {attribute,exp2,float,floor,fract,fwidth,hash,log2,max,mix,positionGeometry,positionWorld,smoothstep,step,transformNormalToView,varying,vec2,vec3} from 'three/tsl'
import {finite,list,numbers,record} from '../../core/rc.js'
import {burning} from '../../render/lit-windows.js'
import {LitMaterial} from '../../render/gpu/lit.js'
import {number,pair,steady} from '../../render/gpu/nodes.js'
import type {SkyUniforms} from '../../render/weather.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** The houses of one square, the largest first. Corners count from its north-west corner, in steps. */
export interface HouseSquare {
  x:number;z:number;houses:number;corners:number
  base:Int16Array;height:Int16Array;count:Uint8Array;kind:Uint8Array;seed:Uint8Array;wall:Uint8Array;roof:Uint8Array
  /** x and z of all corners, one house after another. */
  ring:Int16Array
}
export interface HouseList {square:number;step:number;kinds:readonly string[];inks:readonly (readonly number[])[];squares:HouseSquare[]}

/** Read `houses.rc`, which `compiler/far_houses.py` describes. */
export function readHouses(data:ArrayBuffer):HouseList {
  const bytes=new Uint8Array(data),text=new TextDecoder()
  if(bytes.length<8||text.decode(bytes.subarray(0,4))!=='RCH1')throw Error('Invalid houses.rc')
  let at=8+new DataView(data).getUint32(4,true)
  const head:unknown=JSON.parse(text.decode(bytes.subarray(8,at)))
  if(!record(head)||head.version!==1||!finite(head.square)||!finite(head.step)||!list(head.kinds)||!head.kinds.every((k):k is string=>typeof k==='string')||
    !list(head.inks)||!head.inks.every(numbers)||!list(head.squares)||!head.squares.every(numbers))throw Error('Invalid houses.rc')
  const {square,step,kinds,inks}=head,rows=head.squares
  const houses=rows.reduce((n,r)=>n+r[2],0),corners=rows.reduce((n,r)=>n+r[3],0)
  const wide=(n:number)=>{const v=new Int16Array(data,at,n);at+=2*n;return v},thin=(n:number)=>{const v=bytes.subarray(at,at+n);at+=n;return v}
  const base=wide(houses),height=wide(houses),count=thin(houses),kind=thin(houses),seed=thin(houses),wall=thin(houses),roof=thin(houses)
  at+=at%2
  const dx=wide(corners),dz=wide(corners)
  if(at!==data.byteLength)throw Error('Invalid houses.rc')
  let h=0,c=0
  return {square,step,kinds,inks,squares:rows.map(([i,k,n,m])=>{
    const part=<A extends Int16Array|Uint8Array>(a:A)=>a.subarray(h,h+n) as A,ring=new Int16Array(2*m),own=part(count)
    for(let j=0,e=0;j<n;j++){
      let x=0,z=0
      for(const end=e+own[j];e<end;e++,c++){
        x+=dx[c];z+=dz[c]
        ring[2*e]=x;ring[2*e+1]=z
      }
    }
    const made={x:i*square,z:k*square,houses:n,corners:m,base:part(base),height:part(height),count:own,kind:part(kind),seed:part(seed),wall:part(wall),roof:part(roof),ring}
    h+=n
    return made
  })}
}

/** Walls by the kind of a house, for one without a colour of its own. */
const PLASTER:Readonly<Record<string,readonly number[]>>={
  classic:[0xe2cf9f,0xd9b98a,0xcfc2a5,0xe6d9bb,0xc9a27c],jugend:[0xd8c39a,0xc2b393,0xb5a37f,0xdccfae,0xa8a08c],functional:[0xe3dccb,0xd9cda9,0xcfc7b4,0xe8dfc6],
  brick:[0x9a5a44,0xa8674e,0x8c4f3d,0xb77c5e],timber:[0xd9c58c,0xb7bfa9,0xa9533c,0xe2ddcf,0xc9b27a],
}
const PLAIN=[0xd6c6b1,0xb6977a,0xe1d8ce,0xa8745f,0xcbac8f,0xd3c6b5,0xbfb8aa],ROOFS=[0x4d5052,0x5d5a56,0x3d4043,0x6b6a68,0x55443c]
/** Houses narrower than so many metres go first, once they shrink below a point of the picture or two. */
const SIZES=[46,30,21,14,9,0]
const linear=new T.Color()

interface Part {walls:T.Mesh<T.InstancedBufferGeometry>;roofs:T.Mesh<T.BufferGeometry>;steps:{walls:number;corners:number}[];sphere:T.Sphere}

/** All houses of the region as solid shapes with roofs and lit windows. */
export class FarHouses {
  readonly group=new T.Group()
  /** Houses closer to `middle` than `inner` are drawn by the city itself. They come in over `soft` metres. */
  private readonly middle=pair()
  private readonly inner=number(0)
  private readonly soft=number(1)
  private readonly parts:Part[]=[]
  private readonly wall:LitMaterial
  private readonly roof:LitMaterial
  private readonly quad=new T.BufferAttribute(new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]),3)
  private readonly corners=new T.BufferAttribute(new Uint16Array([0,2,1,0,3,2]),1)
  count=0
  constructor(private readonly u:Pick<SkyUniforms,'night'|'snow'|'awake'|'shutter'|'skyMid'>){
    this.wall=steady(this.walls())
    this.roof=steady(this.roofs())
    this.group.name='Far houses'
  }
  private walls(){
    const {u}=this,ends=attribute<'vec4'>('ends','vec4'),own=attribute<'vec4'>('own','vec4'),paint=attribute<'vec4'>('paint','vec4')
    const run=ends.zw.sub(ends.xy),long=max(run.length(),.01),tall=own.y.sub(own.x),out=vec3(run.y.negate(),0,run.x).div(long)
    const m=new LitMaterial(),at=mix(ends.xy,ends.zw,positionGeometry.x)
    // A skirt goes into the ground, as the far ground is coarser than the real one.
    m.positionNode=vec3(at.x,mix(own.x.sub(4),own.y,positionGeometry.y),at.y)
    m.normalNode=transformNormalToView(varying(out)).normalize()
    const bays=max(1,floor(long.div(3.3).add(.5))),levels=max(1,floor(tall.div(3.3)))
    const st=varying(vec2(positionGeometry.x.mul(bays),positionGeometry.y.mul(tall.add(4)).sub(4).div(tall).mul(levels)))
    const seed=varying(paint.w.mul(255).add(own.z)).setInterpolation('flat','first'),blind=varying(own.w).setInterpolation('flat','first')
    const aa=max(fwidth(st),vec2(.001)).toVar(),glassy=blind.oneMinus().mul(step(0,st.y)).toVar()
    // Windows smaller than a point of the picture would melt into brown or sparkle as the camera moves. Farther away one
    // light stands for four, then for sixteen: fewer and brighter, so that a house gives as much light at every distance.
    const level=max(0,log2(max(aa.x,aa.y).mul(2.6))).min(6).toVar(),whole=floor(level)
    const lamps=(k:F)=>{
      const size=exp2(k),cell=st.div(size),place=floor(cell),within=fract(cell)
      const home=hash(place.x.add(place.y.mul(131)).add(seed.mul(77)).add(k.mul(4099)).add(9000)).toVar()
      const lit=burning(home,u.night,u.awake.x.mul(.38))
      const soft=aa.div(size).min(.5),pane=smoothstep(soft.mul(-.6),soft.mul(.6),vec2(.24,.29).sub(within.sub(vec2(.5,.54)).abs()))
      const warm=mix(mix(vec3(1,.5,.2),vec3(1,.72,.42),fract(home.mul(513))),vec3(.62,.8,1),step(.94,fract(home.mul(331))))
      return warm.mul(lit).mul(pane.x.mul(pane.y)).mul(fract(home.mul(77)).mul(.9).add(.45)) as unknown as V3
    }
    const shine=mix(lamps(whole),lamps(whole.add(1)),smoothstep(.4,1,level.fract())).toVar()
    const fine=smoothstep(.9,.3,max(aa.x,aa.y)),inside=vec2(.24,.29).sub(fract(st).sub(vec2(.5,.54)).abs()).div(aa).add(.5).clamp(0,1)
    const glass=mix(float(.27),inside.x.mul(inside.y),fine).mul(glassy).toVar()
    m.colorNode=mix(varying(paint.rgb),vec3(.05,.066,.08),glass.mul(.66))
    m.emissiveNode=shine.mul(glassy).mul(u.night).mul(u.shutter).mul(.75).add(u.skyMid.mul(glass).mul(.09))
    this.fade(m)
    return m
  }
  private roofs(){
    const {u}=this,m=new LitMaterial(),paint=attribute<'vec3'>('paint','vec3')
    m.normalNode=transformNormalToView(vec3(0,1,0))
    // Hatches, seams and tar give a flat roof some grain, until that is finer than a point of the picture.
    const grain=hash(floor(positionWorld.x.div(5)).add(floor(positionWorld.z.div(5)).mul(977)).add(4e5)),fine=smoothstep(6,1.5,max(fwidth(positionWorld.x),fwidth(positionWorld.z)))
    m.colorNode=mix(varying(paint).mul(mix(float(1),grain.mul(.5).add(.72),fine)),vec3(.73,.803,.86),u.snow.mul(.9))
    this.fade(m)
    return m
  }
  /** Leave out what the city around the eye has, with a grain that nobody sees as an edge. */
  private fade(m:LitMaterial){
    const away=positionWorld.xz.sub(this.middle).length() as unknown as F
    m.maskNode=away.sub(this.inner).div(this.soft).greaterThan(hash(floor(positionWorld.x.mul(2)).add(floor(positionWorld.z.mul(2)).mul(613)).add(1e6))) as unknown as Node<'bool'>
  }
  add({kinds,inks,step:unit}:HouseList,s:HouseSquare){
    const ends=new Float32Array(4*s.corners),own=new Float32Array(4*s.corners),paint=new Uint8Array(4*s.corners)
    const roofAt=new Float32Array(3*s.corners),roofPaint=new Uint8Array(4*s.corners),index:number[]=[],steps:Part['steps']=[],box=new T.Box3(),p=new T.Vector3()
    const ink=(at:number,rows:readonly number[],seed:number)=>{
      if(at){const [r,g,b]=inks[at-1];linear.setRGB(r/15,g/15,b/15,T.SRGBColorSpace)}
      else linear.setHex(rows[seed%rows.length])
      return linear
    }
    for(let h=0,e=0;h<s.houses;h++){
      const n=s.count[h],low=s.base[h]*unit,high=low+s.height[h]*unit,seed=s.seed[h],kind=kinds[s.kind[h]],first=e
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
      const wall=ink(s.wall[h],PLASTER[kind]??PLAIN,seed),bytes=[wall.r*255,wall.g*255,wall.b*255]
      const roof=ink(s.roof[h],ROOFS,seed*7+3),tops=[roof.r*255,roof.g*255,roof.b*255]
      const contour:T.Vector2[]=[],blind=high-low<4.5&&n>8||kind==='industrial'||kind==='works'?1:0
      for(let k=0;k<n;k++,e++){
        const j=first+(k+1)%n,x=s.x+s.ring[2*e]*unit,z=s.z+s.ring[2*e+1]*unit
        ends.set([x,z,s.x+s.ring[2*j]*unit,s.z+s.ring[2*j+1]*unit],4*e)
        own.set([low,high,h%509,blind],4*e)
        paint.set(bytes,4*e);paint[4*e+3]=seed
        roofAt.set([x,high,z],3*e)
        roofPaint.set(tops,4*e)
        contour.push(new T.Vector2(x,z))
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,z);b=Math.max(b,z)
        box.expandByPoint(p.set(x,high,z))
      }
      const size=Math.max(high-low,Math.sqrt((r-l)*(b-t)))
      while(steps.length<SIZES.length&&size<SIZES[steps.length])steps.push({walls:first,corners:index.length})
      for(const [i,j,k] of T.ShapeUtils.triangulateShape(contour,[]))index.push(first+i,first+k,first+j)
    }
    while(steps.length<SIZES.length)steps.push({walls:s.corners,corners:index.length})
    const sides=new T.InstancedBufferGeometry(),tops=new T.BufferGeometry()
    sides.setAttribute('position',this.quad)
    sides.setIndex(this.corners)
    sides.setAttribute('ends',new T.InstancedBufferAttribute(ends,4))
    sides.setAttribute('own',new T.InstancedBufferAttribute(own,4))
    sides.setAttribute('paint',new T.InstancedBufferAttribute(paint,4,true))
    sides.instanceCount=s.corners
    tops.setAttribute('position',new T.BufferAttribute(roofAt,3))
    tops.setAttribute('paint',new T.BufferAttribute(roofPaint,4,true))
    tops.setIndex(new T.BufferAttribute(new Uint32Array(index),1))
    box.min.y=-4
    const sphere=sides.boundingSphere=tops.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const part={walls:new T.Mesh(sides,this.wall),roofs:new T.Mesh(tops,this.roof),steps,sphere}
    for(const mesh of [part.walls,part.roofs]){mesh.matrixAutoUpdate=false;this.group.add(mesh)}
    this.parts.push(part)
    this.count+=s.houses
  }
  /** Leave out what is too small to see from here. A point of the picture covers `pixel` metres at one metre. */
  look(eye:T.Vector3,pixel:number,fine=1){
    for(const {walls,roofs,steps,sphere} of this.parts){
      const least=Math.max(0,eye.distanceTo(sphere.center)-sphere.radius)*pixel*1.6/fine
      let i=0
      while(i<SIZES.length-1&&SIZES[i]>least)i++
      walls.geometry.instanceCount=steps[i].walls
      roofs.geometry.setDrawRange(0,steps[i].corners)
      walls.visible=roofs.visible=steps[i].walls>0
    }
  }
  /** The city itself stands within `inner` metres of a place, and the last `soft` of them belong to both. */
  leave(x:number,z:number,inner:number,soft=1){
    this.middle.value.set(x,z)
    this.inner.value=inner
    this.soft.value=Math.max(1,soft)
  }
  dispose(){
    for(const {walls,roofs} of this.parts){walls.geometry.dispose();roofs.geometry.dispose()}
    this.wall.dispose()
    this.roof.dispose()
    this.group.clear()
  }
}
