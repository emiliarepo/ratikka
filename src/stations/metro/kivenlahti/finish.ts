import {random} from '../../../core/random.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'

export const white=0xf2f1e9,stone=0xc8c3ba,black=0x252629,steel=0x82898c

/** The drawn stone, ceiling, screens and gravel. The last two are only outside. */
export function kivenlahtiFinish(outside:boolean){
  const stoneMap=typeof document==='undefined'?undefined:batchArtwork(256,256,c=>{
    c.fillStyle='#b9b8b5'
    c.fillRect(0,0,256,256)
    for(let i=0;i<16;i++){
      const v=244+(i*7)%11
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(i%4*64,Math.floor(i/4)*64,63,63)
    }
  })
  const ceilingMap=typeof document==='undefined'?undefined:batchArtwork(512,512,c=>{
    c.fillStyle='#fff'
    c.fillRect(0,0,512,512)
    const noise=random(711)
    c.fillStyle='#27272b'
    for(let i=0;i<640;i++){
      c.beginPath()
      c.arc(6+500*noise(),6+500*noise(),1+5*noise()**2,0,2*Math.PI)
      c.fill()
    }
  })
  // ALA's photograph 2143 shows dark sheets with rows of round holes thinning towards the ground.
  const perforated=typeof document==='undefined'||!outside?undefined:batchArtwork(1024,512,c=>{
    c.fillStyle='#26343d'
    c.fillRect(0,0,1024,512)
    const noise=random(2143)
    for(let i=0;i<8;i++){
      const end=230+150*noise()
      for(let y=10;y<end;){
        const rows=1+Math.floor(5*noise()),radius=noise()>.35?3.6:1.9
        for(let k=0;k<rows&&y<end;k++,y+=11){
          c.fillStyle='#8f9a94'
          for(let x=8;x<126;x+=11){
            c.beginPath()
            c.arc(i*128+x,y,radius,0,2*Math.PI)
            c.fill()
          }
        }
        y+=5+11*Math.floor(2.4*noise())
      }
      c.fillStyle='#161f25'
      c.fillRect(i*128,0,2,512)
      c.fillRect(i*128,395+30*(i%3),128,1.5)
    }
  })
  const gravel=typeof document==='undefined'||!outside?undefined:batchArtwork(256,256,c=>{
    c.fillStyle='#c9c6bf'
    c.fillRect(0,0,256,256)
    const noise=random(925)
    for(let i=0;i<5200;i++){
      const tone=Math.floor(150+90*noise())
      c.fillStyle=`rgba(${tone},${tone-3},${tone-9},.6)`
      c.fillRect(256*noise(),256*noise(),1+2*noise(),1+2*noise())
    }
  })
  return {stoneMap,ceilingMap,perforated,gravel}
}
