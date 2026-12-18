import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint,terrazzo} from '../stations/finishes.js'

export function hallMaterials(world:(p:Point)=>Point){
  const stone=typeof document==='undefined'?undefined:terrazzo().stone
  if(stone){
    const c=stone.image.getContext('2d')!
    c.fillStyle='rgba(184,180,171,.47)';c.fillRect(0,0,512,512)
    stone.needsUpdate=true
  }
  const shade=stone&&paint(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'rgba(24,21,20,.75)')
    radial.addColorStop(.38,'rgba(28,26,27,.3)')
    radial.addColorStop(1,'rgba(24,21,20,0)')
    c.fillStyle=radial;c.fillRect(0,0,128,128)
  })
  const shadows=new Batch(world,shade)
  const shadow=(s:number,d:number,h:number,w:number,r=w)=>{
    if(shade)shadows.quad([s-w,h,d-r],[s+w,h,d-r],[s+w,h,d+r],[s-w,h,d+r],0xffffff)
  }
  const grid=stone&&paint(512,512,c=>{
    c.fillStyle='#56594f';c.fillRect(0,0,512,512)
    for(let i=0;i<512;i+=256)for(let j=0;j<512;j+=256){
      c.fillStyle='#faf9f7';c.fillRect(i+2,j+2,252,252)
      c.globalAlpha=.33;c.drawImage(stone.image,i+5,j+5,246,246);c.globalAlpha=1
    }
    c.fillStyle='#707478'
    for(let i=6;i<512;i+=8)for(let j=6;j<512;j+=8)c.fillRect(i,j,3,3)
  })
  const steel=stone&&paint(256,256,c=>{
    c.fillStyle='#faf9f8';c.fillRect(0,0,256,256)
    for(let x=0;x<256;x+=32)for(let y=0;y<256;y+=32){
      c.fillStyle='#979799';c.fillRect(x+5,y+5,23,23)
      c.fillStyle='#292a30';c.fillRect(x+6,y+8,20,19)
    }
  })
  const floor=new Batch(world,stone,undefined,([a,,b])=>[a/2,b/2])
  const ceiling=new Batch(world,grid,undefined,([a,,b])=>[a/1.6,b/1.6])
  const wave=new Batch(world,steel,undefined,([a,,b])=>[a/.56,b/.48])
  function finish(group:Group){
    const cleanup=[floor.finish(group),ceiling.finish(group)]
    if(shade)cleanup.push(shadows.finish(group,.86))
    return ()=>{for(const drop of cleanup)drop();shade?.dispose();stone?.dispose();grid?.dispose();steel?.dispose()}
  }
  return {floor,ceiling,wave,finish,shadow}
}

export function pillar(batch:Batch,s:number,d:number,y:number,r:number){
  for(let i=0;i<24;i++){
    const at=(a:number,h:number,radius:number):Point=>[s+radius*Math.cos(a),y+h,d+radius*Math.sin(a)]
    const a=i*Math.PI/12,b=a+Math.PI/12
    for(const [lo,hi,radius,tint] of [[0,.82,r+.019,0xadb2b4],[.82,3.77,r,0xe4e0d9]]){
      const light=(t:number)=>.63+.23*Math.cos(t)+.41*Math.cos(t*4)**8*(lo===0?1:.1)
      batch.quad(at(a,lo,radius),at(b,lo,radius),at(b,hi,radius),at(a,hi,radius),tint,
        [light(a)*.67,light(b)*.67,light(b),light(a)])
    }
  }
}

export function validator(batch:Batch,s:number,d:number,h:number){
  batch.box(s,h,d,.21,.064,.235,0x757675)
  batch.box(s,h+.064,d,.114,1.055,.128,0xb3b6b5)
  batch.box(s,h+.89,d,.19,.3,.23,0x0065a3)
  for(const side of [-1,1]){
    batch.box(s+.099*side,h+.978,d,.018,.175,.18,0x192a3b)
    batch.box(s+.11*side,h+1.106,d,.007,.026,.13,0x89ecbc)
    batch.box(s+.128*side,h+.915,d,.09,.047,.21,0x1688d2)
  }
}
