import {Batch,type Point} from '../../parts/platforms/frame.js'
import {complete,type Steps} from '../../../core/works.js'
import {batchArtwork,paint} from '../../parts/platforms/finishes.js'
import {core} from './harbour-gallery.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

export function shotcrete(n:number){
  return paint(n,n,c=>complete(sprayed(c,n)))
}

function* sprayed(c:CanvasRenderingContext2D,n:number):Steps{
  let seed=427
  const sample=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  const stone=c.createImageData(n,n),grain=new Float32Array(n*n)
  for(let grid=4;grid<=n/2;grid*=2){
    const noise=Float32Array.from({length:grid*grid},sample)
    const q=(i:number,j:number)=>noise[(i%grid)+(j%grid)*grid]
    const s=n/grid,scale=grid===4?58:grid===8?38:grid<64?24:21
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      if(!x&&y%32===0)yield
      const a=Math.floor(x/s),b=Math.floor(y/s),tx=x/s-a,ty=y/s-b
      const u=tx*tx*(3-2*tx),v=ty*ty*(3-2*ty)
      const l=q(a,b)*(1-u)+q(a+1,b)*u,h=q(a,b+1)*(1-u)+q(a+1,b+1)*u
      grain[y*n+x]+=scale*(l*(1-v)+h*v)
    }
  }
  for(let i=0;i<grain.length;i++){
    if(i%16384===0)yield
    const slope=grain[(i+n+1)%grain.length]-grain[i]
    const v=173+grain[i]+sample()*37+slope*.61
    stone.data[i*4]=v+grain[i]*.15
    stone.data[i*4+1]=v
    stone.data[i*4+2]=v-grain[i]*.16
    stone.data[i*4+3]=255
  }
  c.putImageData(stone,0,0)
}

export function* harbourVault({frame:{length,half,world},group,high,solid}:PlatformInterior,centre:number,west:number,east:number,bay:number){
  const n=high?512:256,texture=batchArtwork(n,n,c=>sprayed(c,n))
  const springUV=new WeakMap<Point,[number,number]>()
  const roof=new Batch(world,texture,undefined,p=>springUV.get(p)??[p[0]/8,(p[2]+Math.sign(p[2])*Math.max(0,5.7-p[1]))/8])
  const end=new Batch(world,texture,undefined,([,y,z])=>[z/5.6,y/5.6])
  const cols=high?35:20,rows=Math.ceil(length/(high?.89:1.54))
  const cuts=[west,east,...Array.from({length:rows+1},(_,i)=>i*length/rows)].sort((a,b)=>a-b)
  const rough=(x:number,z:number)=>.13*Math.sin(.94*x+.37*z)+.08*Math.sin(1.47*z-.4*x)+.07*Math.sin(3.21*x+1.19*z)
  const crown=(x:number,j:number,s:number):Point=>{
    const t=j/cols*Math.PI/2,r=half(x)+4.7,z=s*r*Math.sin(t)
    const rise=3.27+.68*Math.sin(2*t)**2-.39*Math.exp(-((x-west)**2)/7)
    return [x,3.04+(rise+rough(x,z))*Math.sqrt(Math.cos(t)),z]
  }
  const shade=([x,y,z]:Point)=>{
    const aisle=Math.exp(-((Math.abs(z)-13.6)**2)/13)
    const lobby=Math.exp(-((x-centre)**2)/119)
    const wash=Math.exp(-((x-west-2.03)**2)/8.5-z*z/23)
    const grey=.086+.041*Math.sin(x*.67+z*.43)+.09*rough(x,z)
    const light=grey+.39*aisle+.53*lobby+.92*wash+.079*Math.cos(x*1.35+z)**2-.056*Math.max(0,5-y)
    return Math.max(.073,light)*(.41+.59*Math.min(1,x/9,(length-x)/9))
  }
  const tint=([x,,z]:Point)=>Math.abs(z)<10?0x879ba6:Math.abs(x-centre)<9?0x8d9598:0xa8a098
  for(const s of [-1,1]){
    yield
    for(let i=1;i<cuts.length;i++){
      yield
      const a=cuts[i-1],b=cuts[i]
      for(let j=0;j<cols;j++){
        const p=crown(a,j,s),q=crown(b,j,s),r=crown(b,j+1,s),t=crown(a,j+1,s)
        if((b<=west||a>=east)&&Math.abs(t[2])<core)continue
        if(s>0&&a<bay&&p[2]<core){
          // The lift lobby has a lower ceiling. Rock closes the step up to the vault.
          const foot=([x,,z]:Point):Point=>[x,4.13,z]
          roof.quad(p,q,foot(q),foot(p),[tint(p),tint(q),tint(q),tint(p)],[shade(p),shade(q),.2,.2])
        }
        roof.quad(p,q,r,t,[tint(p),tint(q),tint(r),tint(t)],[p,q,r,t].map(shade))
      }
    }
    for(const x of [0,length])for(let j=0;j<cols;j++){
      yield
      const p=crown(x,j,s),q=crown(x,j+1,s)
      const sill=(z:number)=>2.87+.85*Math.sqrt(Math.max(0,1-((Math.abs(z)-half(x)-1.78)/2.69)**2))
      // The end wall stops below the arch beside the track.
      if(j<6){
        const fill=(i:number,up:boolean):Point=>{
          const z=s*(half(x)-.9+i*.15)
          return [x,up?Math.max(3.05,sill(z)):3.05,z]
        }
        end.quad(fill(j,true),fill(j+1,true),fill(j+1,false),fill(j,false),0x64666c,[.5,.5,.6,.6])
      }
      const a:Point=[x,sill(p[2]),p[2]],b:Point=[x,sill(q[2]),q[2]]
      end.quad(p,q,b,a,0x64666c,[.28,.28,.66,.66])
      const inside=([,y,z]:Point):Point=>[x+(x===0?.34:-.34),y-.1,z]
      solid.quad(a,b,inside(b),inside(a),0x38393d,[.33,.33,.69,.69])
    }
  }
  type Plan=[number,number]
  function spring(a:Plan,b:Plan,v:Plan,w:Plan){
    function at([x,z]:Plan,[dx,dz]:Plan,t:number):Point{
      const k=(3.36+1.35*rough(x,z))*t**3.26
      const p:Point=[x+k*dx,2.77+4.23*t,z+k*dz]
      const inset=.54*Math.max(0,5.7-p[1])
      springUV.set(p,[(p[0]-inset*dx)/8,(p[2]-inset*dz)/8])
      return p
    }
    const l=([x,y,z]:Point)=>{
      const lobby=Math.exp(-((x-centre)**2)/105)
      const uplight=.46+.39*Math.cos(x+z)**4+.18*Math.cos(.67*z-x)**6
      const edge=Math.exp(-((x-west-1.45)**2)/8-z*z/40)
      const base=(.055+.11*lobby+uplight*(y-2.77)*(.067+.55*lobby+1.39*edge))*(.86+.25*Math.cos(x*.6-z)**2)
      const blend=Math.min(1,Math.max(0,(y-4.1)/1.14))
      return base+(shade([x,y,z])-base)*blend
    }
    for(let i=0;i<8;i++){
      const p=at(a,v,i/8),q=at(b,w,i/8),r=at(b,w,(i+1)/8),t=at(a,v,(i+1)/8)
      roof.quad(p,q,r,t,[tint(p),tint(q),tint(r),tint(t)],[p,q,r,t].map(l))
    }
  }
  const freeEnd=yield* end.finishing(group)
  return {spring,*finishing(){
    const free=yield* roof.finishing(group)
    return ()=>{free();freeEnd();texture.dispose()}
  }}
}
