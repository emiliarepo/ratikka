import {random} from '../../../core/random.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

export const bronze=0x625b58,dark=0x2c2829,light=0xfff1d4,roof=4.19,lowerRoof=3.12

type Hall={local(x:number,z:number):[number,number]}

// Compare the operator's ticket hall and Hagerlund's landing photographs.
export function soukkaFinishes(){
  const noise=random(2000109)
  const art=(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void)=>
    typeof document==='undefined'?undefined:batchArtwork(w,h,draw)
  // One sheet runs from skirting to ceiling, with a soft reflection of the lamps.
  const sheet=art(128,512,c=>{
    const glow=c.createLinearGradient(0,0,0,512)
    for(const [at,tone] of [[0,'#d6d0ca'],[.14,'#fff6ea'],[.3,'#b4afab'],[.7,'#8f8d8c'],[1,'#bfbcb8']] as const)
      glow.addColorStop(at,tone)
    c.fillStyle=glow
    c.fillRect(0,0,128,512)
    for(let x=0;x<128;x++){
      c.fillStyle=noise()>.5?'#fff':'#000'
      c.globalAlpha=.025*noise()
      c.fillRect(x,0,1,512)
    }
    c.globalAlpha=1
    c.fillStyle='#4a413e'
    c.fillRect(0,0,2,512)
  })
  const ceiling=art(512,512,c=>{
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const tone=Math.floor(168+80*noise())
      c.fillStyle=`rgb(${tone},${Math.floor(tone*.95)},${Math.floor(tone*.88)})`
      c.fillRect(i*128,j*256,127,254)
    }
  })
  const paving=art(512,512,c=>{
    for(let i=0;i<4;i++)for(let j=0;j<8;j++){
      const tone=Math.floor(236+14*noise())
      c.fillStyle=`rgb(${tone},${tone},${tone-2})`
      c.fillRect(i*128,j*64,127,63)
    }
    for(let i=0;i<3400;i++){
      c.fillStyle=noise()>.45?'rgba(60,58,56,.16)':'rgba(255,255,255,.4)'
      c.fillRect(512*noise(),512*noise(),1+1.6*noise(),1+noise())
    }
  })
  // Joints follow whichever hall is being drawn.
  let hall:Hall|undefined
  const across=(pitch:number)=>([x,,z]:Point):[number,number]=>{
    const [u,v]=hall?.local(x,z)??[x,z]
    return [u/pitch,v/pitch]
  }
  return {
    lay(next:Hall){hall=next},
    walls:new Batch(p=>p,sheet),
    ceiling:new Batch(p=>p,ceiling,undefined,across(5.6)),
    floor:new Batch(p=>p,paving,undefined,across(4.8)),
    dispose(){for(const map of [sheet,ceiling,paving])map?.dispose()},
  }
}
