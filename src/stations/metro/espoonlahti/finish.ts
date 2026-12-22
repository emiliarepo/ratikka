import {batchArtwork} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

export const shopBays=12

// KUVIO's August 2022 views 083 and 088 show pale baffles over grey stone and lit, crowded windows.
// The displays are generic. No shop name or fit-out is claimed.
export function mallFinishes(local:(p:Point)=>Point){
  let seed=2000110
  const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const pick=<T>(values:readonly T[])=>values[Math.floor(noise()*values.length)]
  const art=(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void)=>
    typeof document==='undefined'?undefined:batchArtwork(w,h,draw)
  const baffles=art(256,64,c=>{
    c.fillStyle='#4b4d50'
    c.fillRect(0,0,256,64)
    for(let i=0;i<4;i++){
      const g=c.createLinearGradient(i*64+8,0,i*64+58,0)
      for(const [at,tone] of [[0,'#a9a9a6'],[.2,'#efeeea'],[.8,'#dddcd7'],[1,'#8f908f']] as const)g.addColorStop(at,tone)
      c.fillStyle=g
      c.fillRect(i*64+8,0,50,64)
    }
  })
  const stone=art(512,512,c=>{
    for(let i=0;i<4;i++)for(let j=0;j<8;j++){
      const tone=Math.floor(232+18*noise())
      c.fillStyle=`rgb(${tone},${tone-1},${tone-4})`
      c.fillRect(i*128,j*64,127,63)
    }
  })
  const shops=art(shopBays*128,256,c=>{
    const goods=[['#b5543c','#d9a441','#6f8f4e','#e4dccb','#3f6d86'],['#33383f','#6b7178','#b8aa98','#8c4a4a','#dcd7cd'],
      ['#7a5636','#caa06c','#e8dcc4','#55703f','#a8683a'],['#dfe8ea','#8fb7bf','#f4f4ef','#6aa08a','#c9d3d6']]
    const walls=['#6a5140','#4c4a4a','#5b4030','#9fb0b2']
    for(let shop=0;shop<4;shop++){
      const x=shop*384,g=c.createLinearGradient(0,0,0,256)
      g.addColorStop(0,'#fff0cf')
      g.addColorStop(.3,walls[shop])
      g.addColorStop(1,'#2d2926')
      c.fillStyle=g
      c.fillRect(x,0,384,256)
      if(shop===1){
        // Clothes hang from two rails.
        for(const y of [62,156]){
          c.fillStyle='#c8c4bb'
          c.fillRect(x+14,y,356,3)
          for(let i=x+18;i<x+362;i+=5+5*noise()){
            c.fillStyle=pick(goods[shop])
            c.fillRect(i,y+4,4+4*noise(),48+24*noise())
          }
        }
      }else for(const y of [70,112,154,196,236]){
        // A cafe keeps its upper wall clear above the counter.
        if(shop===2&&y<150)continue
        for(let i=x+12;i<x+368;){
          const w=6+12*noise(),h=14+18*noise()
          c.fillStyle=pick(goods[shop])
          c.fillRect(i,y-h,w-1,h)
          i+=w
        }
        c.fillStyle='#d8cdb8'
        c.fillRect(x+8,y,366,3)
      }
      for(let i=x+32;i<x+380;i+=64){
        c.fillStyle='rgba(255,241,205,.92)'
        c.beginPath()
        c.arc(i,shop===2?52:12,shop===2?9:5,0,Math.PI*2)
        c.fill()
        if(shop===2)c.fillRect(i-1,0,2,46)
      }
    }
  })
  return {
    ceiling:new Batch(local,baffles,undefined,([u,,w])=>[u/2.4,w/2.4]),
    floor:new Batch(local,stone,undefined,([u,,w])=>[u/4.8,w/4.8]),
    shops:new Batch(local,shops),
    dispose(){for(const map of [baffles,stone,shops])map?.dispose()},
  }
}
