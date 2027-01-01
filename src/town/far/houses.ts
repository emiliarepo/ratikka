import * as T from 'three'
import type {Node} from 'three/webgpu'
import {attribute,exp,float,floor,fract,fwidth,hash,max,min,mix,positionGeometry,positionWorld,smoothstep,step,texture,transformNormalToView,varying,vec2,vec3} from 'three/tsl'
import {finite,list,numbers,record} from '../../core/rc.js'
import {burning} from '../../render/lit-windows.js'
import {LitMaterial} from '../../render/gpu/lit.js'
import {number,pair,steady} from '../../render/gpu/nodes.js'
import {mainsAt} from '../../render/mains.js'
import type {SkyUniforms} from '../../render/weather.js'
import {stillThere} from '../../render/standing.js'

type F=Node<'float'>
/** Steps of the picture for the light of one lamp right below it. The root of it is stored, so that a dark street keeps its shades. */
export const LIT=150
/** What the city itself has at the same place comes first, by some thousandths of the way to the eye. */
export const BEHIND={polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:20000} as const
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

/** Metres that a far house sinks into the ground while the years go back. */
const sunk=(seed:Node<'float'>)=>stillThere(seed).oneMinus().mul(DEPTH)
/** Walls by the kind of a house, for one without a colour of its own. */
const PLASTER:Readonly<Record<string,readonly number[]>>={
  classic:[0xe2cf9f,0xd9b98a,0xcfc2a5,0xe6d9bb,0xc9a27c],jugend:[0xd8c39a,0xc2b393,0xb5a37f,0xdccfae,0xa8a08c],functional:[0xe3dccb,0xd9cda9,0xcfc7b4,0xe8dfc6],
  brick:[0x9a5a44,0xa8674e,0x8c4f3d,0xb77c5e],timber:[0xd9c58c,0xb7bfa9,0xa9533c,0xe2ddcf,0xc9b27a],
}
const PLAIN=[0xd6c6b1,0xb6977a,0xe1d8ce,0xa8745f,0xcbac8f,0xd3c6b5,0xbfb8aa],ROOFS=[0x4d5052,0x5d5a56,0x3d4043,0x6b6a68,0x55443c]
/** Where people work, and leave the light on. */
const OFFICES=['office','campus','civic','modern','station']
/** Houses narrower than so many metres go first, once they shrink below a point of the picture or two. */
const SIZES=[46,30,21,14,9,0]
/** Deeper than the tallest house is high. */
const DEPTH=160
const linear=new T.Color()

interface Part {walls:T.Mesh<T.InstancedBufferGeometry>;roofs:T.Mesh<T.BufferGeometry>;steps:{walls:number;corners:number}[];sphere:T.Sphere}

/** All houses of the region as solid shapes with roofs and lit windows. */
export class FarHouses {
  readonly group=new T.Group()
  /** Houses closer to `middle` than `inner` are drawn by the city itself. They come in over `soft` metres. */
  private readonly middle=pair()
  private readonly inner=number(0)
  private readonly soft=number(1)
  private readonly outer=number(1e6)
  private readonly thin=number(1)
  private readonly parts=new Map<HouseSquare,Part>()
  private readonly wall:LitMaterial
  private readonly roof:LitMaterial
  private readonly quad=new T.BufferAttribute(new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]),3)
  private readonly corners=new T.BufferAttribute(new Uint16Array([0,2,1,0,3,2]),1)
  count=0
  private readonly corner:Node<'vec2'>
  private readonly span:Node<'vec2'>
  /** `light` is the picture of the ground within these bounds, whose alpha has the light of the lamps. Without it no lamp lights the walls. */
  constructor(private readonly u:Pick<SkyUniforms,'night'|'snow'|'awake'|'shutter'|'skyMid'>,private readonly light?:T.Texture,[left,top,right,bottom]:readonly number[]=[0,0,1,1]){
    this.corner=vec2(left,top)
    this.span=vec2(right-left,bottom-top)
    this.wall=steady(this.walls(),...light?[light]:[])
    this.roof=steady(this.roofs())
    this.group.name='Far houses'
  }
  private walls(){
    const {u}=this,ends=attribute<'vec4'>('ends','vec4'),own=attribute<'vec4'>('own','vec4'),paint=attribute<'vec4'>('paint','vec4')
    const run=ends.zw.sub(ends.xy),long=max(run.length(),.01),tall=own.y.sub(own.x),out=vec3(run.y.negate(),0,run.x).div(long)
    const m=new LitMaterial(),at=mix(ends.xy,ends.zw,positionGeometry.x)
    // A skirt goes into the ground, as the far ground is coarser than the real one.
    m.positionNode=vec3(at.x,mix(own.x.sub(4),own.y,positionGeometry.y).sub(sunk(paint.w)),at.y)
    m.normalNode=transformNormalToView(varying(out)).normalize()
    const bays=max(1,floor(long.div(3.3).add(.5))),levels=max(1,floor(tall.div(3.3)))
    const st=varying(vec2(positionGeometry.x.mul(bays),positionGeometry.y.mul(tall.add(4)).sub(4).div(tall).mul(levels)))
    const seed=varying(paint.w.mul(255).add(own.z)).setInterpolation('flat','first'),blind=varying(own.w).setInterpolation('flat','first')
    const aa=max(fwidth(st),vec2(.001)).toVar(),glassy=blind.sub(1).abs().lessThan(.5).select(float(0),float(1)).mul(step(0,st.y)).toVar()
    // Each house has its own evening: many are nearly dark, a few are bright. An office burns by whole floors and cool, homes one by one and warm.
    const lot=hash(seed.mul(3.7).add(own.x.mul(5)).add(1e4)),lively=varying(mix(float(.16),float(1.7),lot.pow(2.2))).setInterpolation('flat','first')
    const office=step(1.5,blind)
    const place=floor(st),within=fract(st),home=hash(place.x.add(place.y.mul(131)).add(seed.mul(77)).add(9000)).toVar(),storey=hash(place.y.mul(17).add(seed.mul(31)).add(3e4))
    const share=u.awake.x.mul(.38),lit=mix(burning(home,u.night,share.mul(lively)),burning(storey,u.night,share.mul(.75)),office)
    const soft=aa.min(.5),pane=smoothstep(soft.mul(-.6),soft.mul(.6),mix(vec2(.24,.29),vec2(.46,.27),office).sub(within.sub(vec2(.5,.54)).abs()))
    const warm=mix(mix(vec3(1,.5,.2),vec3(1,.72,.42),fract(home.mul(513))),vec3(.72,.86,1),office)
    // The stairs of a block of flats are one thin line of light from the door to the roof.
    const bay=varying(bays).setInterpolation('flat','first'),stairs=bay.greaterThan(4.5).and(place.x.sub(floor(bay.mul(.5))).abs().lessThan(.5)).select(float(1),float(0)).mul(office.oneMinus())
    const flight=smoothstep(soft.x.mul(-.6),soft.x.mul(.6),float(.1).sub(within.x.sub(.5).abs())).mul(stairs).mul(u.night)
    const detail=mix(warm.mul(lit).mul(pane.x.mul(pane.y)).mul(fract(home.mul(77)).mul(.9).add(.45)),vec3(1,.8,.5).mul(.5),flight)
    // From high above a house is one brightness and one colour. Single windows would only glitter.
    const tint=varying(mix(mix(vec3(1,.5,.2),vec3(1,.72,.42),lot),vec3(.72,.86,1),office)).setInterpolation('flat','first')
    const mean=tint.mul(u.night).mul(share).mul(lively).mul(mix(float(.42),float(.36),office))
    const fine=smoothstep(.75,.28,max(aa.x,aa.y)),shine=mix(mean,detail,fine).toVar()
    const inside=vec2(.24,.29).sub(within.sub(vec2(.5,.54)).abs()).div(aa).add(.5).clamp(0,1)
    const glass=mix(float(.27),inside.x.mul(inside.y),fine).mul(glassy).toVar()
    // The lamps of the street light the lowest floors.
    const plaster=mix(varying(paint.rgb),vec3(.05,.066,.08),glass.mul(.66)).toVar(),foot=exp(max(varying(positionGeometry.y.mul(tall.add(4)).sub(4)),0).mul(-.17))
    const pool=!this.light?float(0):(texture(this.light,positionWorld.xz.add(varying(out).xz.mul(5)).sub(this.corner).div(this.span)).level(float(0)) as unknown as Node<'vec4'>).a.mul(255/LIT).pow2()
    m.colorNode=plaster
    const current=mainsAt(positionWorld.xz).toVar()
    m.emissiveNode=shine.mul(current).mul(glassy).mul(u.night).mul(u.shutter).mul(.75).add(u.skyMid.mul(glass).mul(.09)).add(vec3(1,.66,.32).mul(plaster.add(.03)).mul(pool.min(1.6)).mul(foot).mul(current).mul(u.night).mul(u.shutter).mul(.3))
    this.fade(m)
    return m
  }
  private roofs(){
    const {u}=this,m=new LitMaterial(),{xyz:paint,w:seed}=attribute<'vec4'>('paint','vec4')
    m.positionNode=positionGeometry.sub(vec3(0,sunk(seed),0))
    m.normalNode=transformNormalToView(vec3(0,1,0))
    // Hatches, seams and tar give a flat roof some grain, until that is finer than a point of the picture.
    const grain=hash(floor(positionWorld.x.div(5)).add(floor(positionWorld.z.div(5)).mul(977)).add(4e5)),fine=smoothstep(6,1.5,max(fwidth(positionWorld.x),fwidth(positionWorld.z)))
    m.colorNode=mix(varying(paint).mul(mix(float(1),grain.mul(.5).add(.72),fine)),vec3(.73,.803,.86),u.snow.mul(.9))
    this.fade(m)
    return m
  }
  /** Leave out what the city around the eye has, with a grain that nobody sees as an edge. */
  private fade(m:LitMaterial){
    m.setValues(BEHIND)
    const away=positionWorld.xz.sub(this.middle).length() as unknown as F
    m.maskNode=min(away.sub(this.inner).div(this.soft),this.outer.sub(away).div(this.thin)).greaterThan(hash(floor(positionWorld.x.mul(2)).add(floor(positionWorld.z.mul(2)).mul(613)).add(1e6))) as unknown as Node<'bool'>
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
      const roof=ink(s.roof[h],ROOFS,seed*7+3),tin=(roof.r+roof.g+roof.b)/3,tops=[roof.r,roof.g,roof.b].map(v=>255*.62*(roof.b>roof.r?tin:v))
      // A roof that the survey calls blue or green is dark tin or old copper, and wet most of the year.
      const contour:T.Vector2[]=[],blind=high-low<4.5&&n>8||kind==='garage'||kind==='works'?1:OFFICES.includes(kind)?2:0
      for(let k=0;k<n;k++,e++){
        const j=first+(k+1)%n,x=s.x+s.ring[2*e]*unit,z=s.z+s.ring[2*e+1]*unit
        ends.set([x,z,s.x+s.ring[2*j]*unit,s.z+s.ring[2*j+1]*unit],4*e)
        own.set([low,high,h%509,blind],4*e)
        paint.set(bytes,4*e);paint[4*e+3]=seed
        roofAt.set([x,high,z],3*e)
        roofPaint.set(tops,4*e);roofPaint[4*e+3]=seed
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
    this.parts.set(s,part)
    this.count+=s.houses
  }
  /** Let go of the houses of one square again. */
  remove(square:HouseSquare){
    const part=this.parts.get(square)
    if(!part)return
    const {walls,roofs}=part
    this.group.remove(walls,roofs)
    // All squares hang on one pane. Let go of together with the first of them, it would take the others out of every picture.
    walls.geometry.deleteAttribute('position').setIndex(null)
    for(const {geometry} of [walls,roofs])geometry.dispose()
    this.parts.delete(square)
    this.count-=square.houses
  }
  /** Leave out what is too small to see from here. A point of the picture covers `pixel` metres at one metre. */
  look(eye:T.Vector3,pixel:number,fine=1){
    for(const {walls,roofs,steps,sphere} of this.parts.values()){
      const least=Math.max(0,eye.distanceTo(sphere.center)-sphere.radius)*pixel*1.6/fine
      let i=0
      while(i<SIZES.length-1&&SIZES[i]>least)i++
      walls.geometry.instanceCount=steps[i].walls
      roofs.geometry.setDrawRange(0,steps[i].corners)
      walls.visible=roofs.visible=steps[i].walls>0
    }
  }
  /** The city itself stands within `inner` metres of a place, and the next `soft` of them belong to both. The last houses end at `outer`, and come in over the `thin` metres before it. */
  leave(x:number,z:number,inner:number,soft=1,outer=1e6,thin=1){
    this.outer.value=outer
    this.thin.value=Math.max(1,thin)
    this.middle.value.set(x,z)
    this.inner.value=inner
    this.soft.value=Math.max(1,soft)
  }
  dispose(){
    for(const square of [...this.parts.keys()])this.remove(square)
    this.wall.dispose()
    this.roof.dispose()
    this.group.clear()
  }
}
