import type {Group,Material,ColorRepresentation} from 'three'
import {Slim,holdsThin,slimmed} from '../../render/slim.js'
import {WireRibbons} from '../track/wires/index.js'
import type {Strip} from './profile.js'
import type {Point} from '../../core/route.js'
import {Box3, BufferAttribute, BufferGeometry, Float32BufferAttribute, Color, Mesh, Vector3, DataTexture,
  RGBAFormat, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace} from 'three'

type Part='plain'|'fine'|'stay'|'hull'|'grain'|'pave'|'stone'|'fins'|'tower'|'pier'|'beacon'|'lamp'|'strip'
type Buffers={slim:Slim;pos:number[];rgb:number[];tex:number[];lit:number[]}
export type UV=[number,number,number,number,number,number,number,number]
export type Lights=[number,number,number,number]
export type BridgeBatch=ReturnType<typeof batch>

export {frame} from './frame.js'

const clampByte=(v:number)=>v<0?0:v>255?255:Math.round(v)

function sampleStops(stops:readonly (readonly [number,number,number,number])[],t:number){
  if(t<=stops[0][0])return stops[0]
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1], b=stops[i]
    if(t<=b[0]){
      const f=(t-a[0])/(b[0]-a[0])
      return [t, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f, a[3]+(b[3]-a[3])*f] as const
    }
  }
  return stops[stops.length-1]
}

// Repeatable metre-scale surface grain built directly into RGBA DataTextures
// (avoiding 2D canvas getImageData and WebKit canvas backing-store limits).
export function texture(kind:'glow'|'strip'|'fins'|'grain'|'pave'|'stone') {
  const size=512
  // These three change along one side only, so one row or column of pixels says it all.
  const wide=kind==='strip'?1:size, high=kind==='glow'||kind==='fins'?1:size
  const data=new Uint8Array(wide*high*4)
  let seed=34140075
  function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
  if(kind==='glow'){
    // Channel 1 stores distance from the nearest illuminated handrail.
    const stops=[[0,46,46,46],[.045,68,68,68],[.105,255,255,255],[.24,182,182,182],[.54,76,76,76],[1,0,0,0]] as const
    for(let x=0;x<size;x++){
      const [,r,g,b]=sampleStops(stops,x/(size-1))
      // Warm white, as the strip in the rail.
      data.set([clampByte(r),clampByte(g*.91),clampByte(b*.76),255],x*4)
    }
  } else if(kind==='strip'){
    // The lowest 23 of the 74 millimetres that the rail is high. Far away its light spreads over the whole of it.
    data.fill(255,-Math.round(size*23/74)*4)
  } else if(kind==='fins'){
    const stops=[[0,0x93,0x97,0x99],[.55,0xac,0xb0,0xb3],[.62,255,255,255],[1,0xee,0xee,0xee]] as const
    for(let band=0;band<8;band++)for(let dx=0;dx<19;dx++){
      const [,r,g,b]=sampleStops(stops,dx/19)
      data.set([clampByte(r),clampByte(g),clampByte(b),255],(band*64+dx)*4)
    }
  } else {
    const fillRect=(rx:number,ry:number,rw:number,rh:number,r:number,g:number,b:number)=>{
      const x0=Math.max(0,Math.floor(rx)), y0=Math.max(0,Math.floor(ry))
      const x1=Math.min(size,Math.floor(rx+rw)), y1=Math.min(size,Math.floor(ry+rh))
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){
        const i=(y*size+x)*4
        data[i]=r; data[i+1]=g; data[i+2]=b; data[i+3]=255
      }
    }
    if(kind==='grain')fillRect(0,0,size,size,0xf7,0xf7,0xf7)
    else{
      fillRect(0,0,size,size,0x6e,0x6c,0x6a)
      const h=kind==='pave'?32:64, w=h*2, inset=kind==='pave'?1:2
      for(let y=0;y<size;y+=h) for(let x=-(y/h%2)*w/2;x<size;x+=w){
        fillRect(x,y,w-inset,h-inset,255,255,255)
        const v=Math.floor(208+random()*43)
        fillRect(x+1,y+1,w-inset-1,h-inset-1,v,v,v)
      }
    }
    for(let i=0;i<data.length;i+=4){
      const noise=(random()-.5)*36-(random()<.035?40:0)
      data[i]=clampByte(data[i]+noise)
      data[i+1]=clampByte(data[i+1]+noise)
      data[i+2]=clampByte(data[i+2]+noise)
    }
  }
  const map=new DataTexture(data,wide,high,RGBAFormat)
  map.flipY=true
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  if(kind==='glow')map.channel=1
  else map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4;map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  return map
}

// A kilometre-long deck has a bounding sphere that can reach the cab even
// when the whole bridge is behind it. Test the narrow span for each camera.
const worldBox=new Box3()
const inView:Mesh['intersectsFrustum']=function(this:Mesh,frustum){
  const box=this.geometry.boundingBox
  return box?frustum.intersectsBox(worldBox.copy(box).applyMatrix4(this.matrixWorld).expandByScalar(.01)):frustum.intersectsObject(this)
}

/** Railings, cables and bolts thinner than this are fine work. */
const THIN=.25
const between=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const thin=(a:Point,b:Point,c:Point,d:Point)=>Math.min(Math.max(between(a,b),between(c,d)),Math.max(between(b,c),between(d,a)))<THIN

export function batch(name:string,group:Group,materials:Record<Part,Material>&{veil?:Material}) {
  const cables=holdsThin()?new WireRibbons():undefined
  const parts=new Map<Part,Buffers>(), tint=new Color()
  function quad(a:Point,b:Point,c:Point,d:Point,color:ColorRepresentation,key:Part='plain',uv?:UV|null,light?:Lights,lane?:Strip['kind']) {
    if(key==='plain'&&thin(a,b,c,d))key='fine'
    let part=parts.get(key)
    if(!part)parts.set(key,part={slim:new Slim(),pos:[],rgb:[],tex:[],lit:[]})
    const {pos,rgb,tex,lit}=part
    pos.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2])
    if(uv)tex.push(...uv)
    if(key==='pave' || key==='grain'){
      // Handrail light varies only across U. V identifies the strip for
      // the deck shader without adding a vertex stream or a draw call.
      const strip=lane==='track'?1:lane==='cycle'?2:lane==='walk'||lane==='divider'?3:0
      for(const d of light||[6,6,6,6])lit.push(d/6,strip)
    }
    tint.set(color)
    rgb.push(clampByte(tint.r*255),clampByte(tint.g*255),clampByte(tint.b*255))
  }
  function loft(low:Point[],high:Point[],color:ColorRepresentation|ColorRepresentation[],key:Part='plain',caps=true) {
    const n=low.length
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      quad(low[i],low[j],high[j],high[i],Array.isArray(color)?color[i]:color,key)
    }
    if(caps)for(const ring of [low,high]){
      for(let j=1;j<n-1;j+=2)quad(ring[0],ring[j],ring[j+1],ring[(j+2)%n],Array.isArray(color)?color[0]:color,key)
    }
  }
  /** What `draw` draws runs from `a` to `b`. */
  function along(a:Point,b:Point,draw:()=>void,given=false){
    const before=new Map([...parts].map(([key,{pos}])=>[key,pos.length/3]))
    draw()
    for(const [key,{slim,pos}] of parts)slim.note(pos,before.get(key)??0,pos.length/3,a,b,given)
  }
  function box(p:(x:number,y:number,z:number)=>Point,r:number,y:number,z:number,w:number,h:number,l:number,color:ColorRepresentation,key?:Part){
    const ring=(v:number)=>[p(r-w/2,v,z-l/2),p(r+w/2,v,z-l/2),p(r+w/2,v,z+l/2),p(r-w/2,v,z+l/2)]
    const ends:[Point,Point]=h>=w&&h>=l?[p(r,y-h/2,z),p(r,y+h/2,z)]:w>=l?[p(r-w/2,y,z),p(r+w/2,y,z)]:[p(r,y,z-l/2),p(r,y,z+l/2)]
    along(...ends,()=>{loft(ring(y-h/2),ring(y+h/2),color,key)})
  }
  function tube(a:Point,b:Point,r:number,color:ColorRepresentation,n=8,key:Part='plain',r2=r){
    const dir=new Vector3().subVectors(new Vector3(...b),new Vector3(...a)).normalize()
    const u=new Vector3().crossVectors(dir,Math.abs(dir.y)>.96?new Vector3(1,0,0):new Vector3(0,1,0)).normalize()
    const v=new Vector3().crossVectors(dir,u)
    const ring=(p:Point,r:number)=>Array.from({length:n},(_,i)=>{
      const t=2*Math.PI*i/n
      return new Vector3(...p).addScaledVector(u,r*Math.sin(t)).addScaledVector(v,r*Math.cos(t)).toArray()
    })
    // Seen from afar a cable is a filtered line, or the many beside the pylon would break into dashes.
    const far=key==='stay'?cables:undefined
    far?.cable(a,b,r,tint.set(color).getHex())
    along(a,b,()=>{loft(ring(a,r),ring(b,r2),color,key)},!!far)
  }
  function finish(){
    for(const [key,{slim,pos,rgb,tex,lit}] of parts){
      const g=new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(pos,3))
      const quads=pos.length/12
      const colors=new Uint8Array(pos.length)
      const indices=quads*4>65535?new Uint32Array(quads*6):new Uint16Array(quads*6)
      for(let q=0;q<quads;q++){
        const i=q*4,c=q*3
        for(let j=i;j<i+4;j++){
          colors[j*3]=rgb[c]
          colors[j*3+1]=rgb[c+1]
          colors[j*3+2]=rgb[c+2]
        }
        indices.set([i,i+1,i+2,i,i+2,i+3],q*6)
      }
      g.setAttribute('color',new BufferAttribute(colors,3,true))
      if(lit.length)g.setAttribute('uv1',new Float32BufferAttribute(lit,2))
      if(tex.length)g.setAttribute('uv',new Float32BufferAttribute(tex,2))
      g.setIndex(new BufferAttribute(indices,1))
      slimmed(g,slim.corners(pos.length/3))
      g.computeVertexNormals()
      const source=g.attributes.normal.array,normals=new Int8Array(source.length)
      for(let i=0;i<source.length;i++)normals[i]=Math.round(source[i]*127)
      g.setAttribute('normal',new BufferAttribute(normals,3,true))
      g.computeBoundingBox()
      const mesh=new Mesh(g,materials[key])
      mesh.intersectsFrustum=inView
      mesh.name=name+' / '+key;mesh.receiveShadow=true
      mesh.castShadow=key==='hull'
      group.add(mesh)
      if(key!=='fins'||!materials.veil)continue
      const veil=new Mesh(g,materials.veil)
      veil.intersectsFrustum=inView
      veil.name=name+' / veil';veil.receiveShadow=true
      group.add(veil)
    }
    const lines=cables?.finish(name+' / cables')
    if(lines){
      lines.receiveShadow=false
      group.add(lines)
    }
  }
  return {quad,loft,box,tube,along,finish}
}
