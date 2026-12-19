import {signSymbol,stationName} from '../stations/wayfinding.js'
import {paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'

function pattern(surface:'water'|'gneiss'|'floor'){
  if(typeof document==='undefined')return
  const size=512,water=surface==='water',wall=surface==='gneiss'
  return paint(size,size,c=>{
    let seed=341
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const cells=Array.from({length:64},rand)
    const im=c.createImageData(size,size)
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=4*(y*size+x),u=2*Math.PI*x/size,v=2*Math.PI*y/size
      const curl=Math.sin(4*u-2*v)+Math.cos(5*v-3*u)+Math.sin(7*u+v)*.6
      const vein=Math.sin(3*u+6*v+curl)+Math.cos(6*u-8*v+curl)
      if(water){
        const tide=7*v-2*u+.36*Math.sin(10*u+v)+.17*vein+1.15*curl
        const a=.43*Math.cos(tide)+.23*Math.sin(tide*3)+.21*vein+.27*curl
        const value=Math.floor(2*Math.min(2,Math.max(0,1+a)))/4
        const glow=13*Math.cos(u-2*v)+6*Math.sin(4*v)
        im.data[i]=241-112*value+glow
        im.data[i+1]=247-70*value+glow
        im.data[i+2]=253-27*value+glow
      }else{
        const col=(x+(wall&&y%128<64?64:0))%512
        const joint=col%128<2||y%64<2
        const striae=10*Math.sin(48*v+4*u+8*vein)+9*Math.cos(21*v+7*curl)
        const sparkle=(rand()-.5)*38+17*cells[(col>>7)+4*(y>>6)]
        const a=Math.max(0,vein-.5)
        const tone=joint?wall?42:99:wall?72+striae+sparkle+7*a:148+sparkle+5*curl+3*vein
        im.data[i]=tone+(wall?18*a:7)
        im.data[i+1]=tone+(wall?7*a:1)
        im.data[i+2]=tone+(wall?5:-3)
      }
      im.data[i+3]=255
    }
    c.putImageData(im,0,0)
  })
}

export function sotkatieMaterials(world:(q:Point)=>Point){
  const floor=pattern('floor'),wall=pattern('gneiss'),wave=pattern('water')
  const paving=new Batch(world,floor,undefined,([s,,d])=>[d/4.2,s/3.6])
  const stone=new Batch(world,wall,undefined,([s,y,d])=>[(s+d)/3.3,y/3.3])
  const water=new Batch(world,wave,undefined,([s,y])=>[s/6.3,y/4.4])
  const board=typeof document==='undefined'?undefined:paint(1024,128,c=>{
    stationName(c,0,64,'Koivusaari','Björkholmen')
    c.fillStyle='#f9fbff';c.fillRect(0,64,1024,64)
    signSymbol(c,'←',0,64,64,64)
    signSymbol(c,'→',960,64,64,64)
    c.fillStyle='#162d40'
    c.textAlign='left';c.font='bold 28px Arial';c.fillText('Vuosaari · Mellunmäki',76,81)
    c.font='25px Arial';c.fillText('Nordsjö · Mellungsbacka',76,112)
    c.textAlign='right';c.font='bold 28px Arial';c.fillText('Tapiola · Kivenlahti',948,81)
    c.font='25px Arial';c.fillText('Hagalund · Stensvik',948,112)
  })
  const directions=new Batch(world,board)
  return {paving,stone,water,directions,dispose(){floor?.dispose();wall?.dispose();wave?.dispose();board?.dispose()}}
}
