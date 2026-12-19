import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {core} from './harbour-gallery.js'
import type {PlatformInterior} from '../stations/interior.js'

function shotcrete(n:number){
  return paint(n,n,c=>{
    let seed=427
    const sample=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
    const stone=c.createImageData(n,n),grain=new Float32Array(n*n)
    for(let grid=4;grid<=n/2;grid*=2){
      const noise=Float32Array.from({length:grid*grid},sample)
      const q=(i:number,j:number)=>noise[(i%grid)+(j%grid)*grid]
      const s=n/grid,scale=grid===4?96:grid===8?66:grid<64?43:32
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const a=Math.floor(x/s),b=Math.floor(y/s),u=x/s-a,v=y/s-b
        const l=q(a,b)*(1-u)+q(a+1,b)*u,h=q(a,b+1)*(1-u)+q(a+1,b+1)*u
        grain[y*n+x]+=scale*(l*(1-v)+h*v)
      }
    }
    for(let i=0;i<grain.length;i++){
      const v=169+grain[i]+sample()*60
      stone.data[i*4]=v+grain[i]*.15
      stone.data[i*4+1]=v
      stone.data[i*4+2]=v-grain[i]*.16
      stone.data[i*4+3]=255
    }
    c.putImageData(stone,0,0)
  })
}

export function harbourVault({frame:{length,half,world},group,high,solid}:PlatformInterior,centre:number,west:number,east:number){
  const texture=shotcrete(high?512:256)
  const roof=new Batch(world,texture,undefined,([x,y,z])=>[x/8,(z+Math.sign(z)*Math.max(0,6-y))/8])
  const distance=new WeakMap<Point,number>()
  let stitched=0
  const flank=new Batch(world,texture,undefined,p=>[distance.get(p)!,p[1]/5.6])
  const cols=high?28:17,rows=Math.ceil(length/(high?.94:1.75))
  const cuts=[west,east,...Array.from({length:rows+1},(_,i)=>i*length/rows)].sort((a,b)=>a-b)
  const rough=(x:number,z:number)=>.13*Math.sin(.94*x+.37*z)+.08*Math.sin(1.47*z-.4*x)+.07*Math.sin(3.21*x+1.19*z)
  const crown=(x:number,j:number,s:number):Point=>{
    const t=j/cols*Math.PI/2,r=half(x)+4.7,z=s*r*Math.sin(t)
    const rise=3.21+.75*Math.sin(2*t)**2-.56*Math.exp(-((x-centre+11.7)**2)/14)
    return [x,3.04+(rise+rough(x,z))*Math.sqrt(Math.cos(t)),z]
  }
  const shade=([x,y,z]:Point)=>{
    const aisle=Math.exp(-((Math.abs(z)-13)**2)/20)
    const lobby=Math.exp(-((x-centre)**2)/86)
    const grey=.124+.069*Math.sin(x*.67+z*.43)+.094*rough(x,z)
    return Math.max(.048,grey+.43*aisle+.43*lobby+.075*Math.cos(x*1.35+z)**2-.062*Math.max(0,5-y))
  }
  const tint=([x,,z]:Point)=>Math.abs(z)<10?0x879699:Math.abs(x-centre)<8?0x807777:0xb39f89
  for(const s of [-1,1]){
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i]
      for(let j=0;j<cols;j++){
        const p=crown(a,j,s),q=crown(b,j,s),r=crown(b,j+1,s),t=crown(a,j+1,s)
        if((b<=west||a>=east)&&Math.abs(t[2])<core)continue
        roof.quad(p,q,r,t,[tint(p),tint(q),tint(r),tint(t)],[p,q,r,t].map(shade))
      }
    }
    for(const x of [0,length])for(let j=0;j<cols;j++){
      const p=crown(x,j,s),q=crown(x,j+1,s)
      solid.quad(p,q,[x,3.03,q[2]],[x,3.03,p[2]],0x26262b,[.33,.33,.79,.79])
    }
  }
  type Plan=[number,number]
  function spring(a:Plan,b:Plan,v:Plan,w:Plan){
    function at([x,z]:Plan,[dx,dz]:Plan,t:number):Point{
      const k=(3.94+1.56*rough(x,z))*t**3.61
      return [x+k*dx,2.77+4.23*t,z+k*dz]
    }
    const l=([x,y,z]:Point)=>{
      const lobby=Math.exp(-((x-centre)**2)/105)
      const uplight=.29+.58*Math.cos(x+z)**4+.27*Math.cos(.67*z-x)**6
      return (.032+.052*lobby+uplight*(y-2.77)*(.074+.58*lobby))*(.79+.31*Math.cos(x*.6-z)**2)
    }
    const step=Math.hypot(a[0]-b[0],a[1]-b[1])/5.6
    for(let i=0;i<8;i++){
      const p=at(a,v,i/8),q=at(b,w,i/8),r=at(b,w,(i+1)/8),t=at(a,v,(i+1)/8)
      distance.set(p,stitched).set(t,stitched).set(q,stitched+step).set(r,stitched+step)
      flank.quad(p,q,r,t,[tint(p),tint(q),tint(r),tint(t)],[p,q,r,t].map(l))
    }
    stitched+=step
  }
  const freeRoof=roof.finish(group)
  return {spring,finish(){
    const free=flank.finish(group)
    return ()=>{free();freeRoof();texture.dispose()}
  }}
}
