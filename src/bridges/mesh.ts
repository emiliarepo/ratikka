import type {Group,Material,ColorRepresentation} from 'three'
import type {Point} from '../core/route.js'
import {BufferGeometry, Float32BufferAttribute, Color, Mesh, Vector3, CanvasTexture,
  RepeatWrapping, SRGBColorSpace} from 'three'

type Part='plain'|'grain'|'pave'|'stone'|'fins'|'tower'|'pier'|'beacon'|'lamp'
type Buffers={pos:number[];rgb:number[];idx:number[];tex:number[];lit:number[]}
export type UV=[number,number,number,number,number,number,number,number]
export type Lights=[number,number,number,number]
export type BridgeBatch=ReturnType<typeof batch>

export {frame} from './frame.js'

// Repeatable metre-scale surface grain. Tileable mortar with an alternating
// stretcher bond, and a separate alpha-tested, bevel-shaded steel fin screen.
export function texture(kind:'glow'|'wash'|'fins'|'grain'|'pave'|'stone') {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('Bridge texture requires a 2D context')
  let seed=34140075
  function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
  const grey=(v:number)=>'rgb('+v+','+v+','+v+')'
  if(kind==='glow'){
    // Channel 1 stores distance from the nearest illuminated handrail.
    const g=ctx.createLinearGradient(0,0,512,0)
    for(const [d,v] of [[0,46],[.045,68],[.105,255],[.24,182],[.54,76],[1,0]])
      g.addColorStop(d,grey(v))
    ctx.fillStyle=g;ctx.fillRect(0,0,512,512)
  } else if(kind==='wash'){
    const g=ctx.createLinearGradient(0,512,0,0)
    for(const [h,v] of [[0,52],[.16,132],[.27,255],[.52,237],[.8,160],[1,84]])
      g.addColorStop(h,grey(v))
    ctx.fillStyle=g;ctx.fillRect(0,0,512,512)
  } else if(kind==='fins'){
    for(let i=0;i<8;i++){
      const x=i*64, g=ctx.createLinearGradient(x,0,x+19,0)
      g.addColorStop(0,'#939799');g.addColorStop(.55,'#acb0b3')
      g.addColorStop(.62,'white');g.addColorStop(1,'#eee')
      ctx.fillStyle=g;ctx.fillRect(x,0,19,512)
    }
  } else {
    ctx.fillStyle=kind==='grain'?'#f7f7f7':'#6e6c6a'
    ctx.fillRect(0,0,512,512)
    if(kind!=='grain'){
      const h=kind==='pave'?32:64, w=h*2
      for(let y=0;y<512;y+=h) for(let x=-(y/h%2)*w/2;x<512;x+=w){
        const inset=kind==='pave'?1:2
        ctx.fillStyle='#fff';ctx.fillRect(x,y,w-inset,h-inset)
        ctx.fillStyle=grey(Math.floor(208+random()*43));ctx.fillRect(x+1,y+1,w-inset-1,h-inset-1)
      }
    }
    const pixels=ctx.getImageData(0,0,512,512), data=pixels.data
    for(let i=0;i<data.length;i+=4){
      const noise=(random()-.5)*36-(random()<.035?40:0)
      for(let k=0;k<3;k++)data[i+k]+=noise
    }
    ctx.putImageData(pixels,0,0)
  }
  const map=new CanvasTexture(canvas)
  if(kind==='glow')map.channel=1
  else map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4;map.colorSpace=SRGBColorSpace
  return map
}

export function batch(name:string,group:Group,materials:Record<Part,Material>,origin:Point) {
  const parts=new Map<Part,Buffers>(), tint=new Color()
  function quad(a:Point,b:Point,c:Point,d:Point,color:ColorRepresentation,key:Part='plain',uv?:UV|null,light?:Lights) {
    let part=parts.get(key)
    if(!part)parts.set(key,part={pos:[],rgb:[],idx:[],tex:[],lit:[]})
    const {pos,rgb,idx,tex,lit}=part, i=pos.length/3
    pos.push(...a,...b,...c,...d)
    idx.push(i,i+1,i+2,i,i+2,i+3)
    if(uv)tex.push(...uv)
    if(key==='pave' || key==='grain'){
      for(const d of light||[6,6,6,6])lit.push(d/6,.5)
    }
    if(key==='tower')for(const [x,y,z] of [a,b,c,d])
      tex.push(.5,Math.min(.995,Math.max(.005,(y+.39*(x-origin[0])+.27*(z-origin[2]))/136)))
    tint.set(color)
    for(let j=0;j<4;j++)rgb.push(tint.r,tint.g,tint.b)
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
  function box(p:(x:number,y:number,z:number)=>Point,r:number,y:number,z:number,w:number,h:number,l:number,color:ColorRepresentation,key?:Part){
    const ring=(v:number)=>[p(r-w/2,v,z-l/2),p(r+w/2,v,z-l/2),p(r+w/2,v,z+l/2),p(r-w/2,v,z+l/2)]
    loft(ring(y-h/2),ring(y+h/2),color,key)
  }
  function tube(a:Point,b:Point,r:number,color:ColorRepresentation,n=8,key:Part='plain',r2=r){
    const dir=new Vector3().subVectors(new Vector3(...b),new Vector3(...a)).normalize()
    const u=new Vector3().crossVectors(dir,Math.abs(dir.y)>.96?new Vector3(1,0,0):new Vector3(0,1,0)).normalize()
    const v=new Vector3().crossVectors(dir,u)
    const ring=(p:Point,r:number)=>Array.from({length:n},(_,i)=>{
      const t=2*Math.PI*i/n
      return new Vector3(...p).addScaledVector(u,r*Math.sin(t)).addScaledVector(v,r*Math.cos(t)).toArray()
    })
    loft(ring(a,r),ring(b,r2),color,key)
  }
  function finish(){
    for(const [key,{pos,rgb,idx,tex,lit}] of parts){
      const g=new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(pos,3))
      g.setAttribute('color',new Float32BufferAttribute(rgb,3))
      if(lit.length)g.setAttribute('uv1',new Float32BufferAttribute(lit,2))
      if(tex.length)g.setAttribute('uv',new Float32BufferAttribute(tex,2))
      g.setIndex(idx);g.computeVertexNormals()
      const mesh=new Mesh(g,materials[key])
      mesh.name=name+' / '+key;mesh.receiveShadow=true
      group.add(mesh)
    }
  }
  return {quad,loft,box,tube,finish}
}
