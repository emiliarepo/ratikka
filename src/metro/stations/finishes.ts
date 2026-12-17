import {CanvasTexture,RepeatWrapping,SRGBColorSpace} from 'three'
import type {Station} from './frame.js'

function paint(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d')!)
  const map=new CanvasTexture(canvas)
  map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  return map
}

export function finishes(){
  let seed=43
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const stone=paint(512,512,c=>{
    const pixels=c.createImageData(512,512)
    const luminance=new Float32Array(512*512).fill(192)
    for(let size=64;size>=1;size/=2){
      for(let x=0;x<512;x+=size)for(let y=0;y<512;y+=size){
        const shade=(noise()-.5)*(size===1?68:20)
        for(let i=y;i<y+size;i++)for(let j=x;j<x+size;j++)luminance[i*512+j]+=shade
      }
    }
    for(let i=0;i<luminance.length;i++){
      const p=i*4
      pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=luminance[i]
      pixels.data[p+3]=255
    }
    c.putImageData(pixels,0,0)
  })
  const floor=paint(512,512,c=>{
    c.fillStyle='#989898'
    c.fillRect(0,0,512,512)
    for(let x=0;x<512;x+=64)for(let y=0;y<512;y+=64){
      const v=Math.floor(235+noise()*20)
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(x,y,63,63)
    }
    c.globalAlpha=.11
    c.drawImage(stone.image,0,0)
  })
  const tactile=paint(128,64,c=>{
    c.fillStyle='#ebba60'
    c.fillRect(0,0,128,64)
    for(let x=8;x<128;x+=16)for(let y=8;y<64;y+=16){
      c.fillStyle='#987042'
      c.fillRect(x-4,y-3,9,8)
      c.fillStyle='#ffe397'
      c.fillRect(x-4,y-4,8,7)
    }
  })
  return {stone,floor,tactile}
}

// Direction signs name the HSL services rather than the artificial ends
// of the playable segment. The map below still shows only playable stops.
const termini=[
  [['Vuosaari','Nordsjö'],['Mellunmäki','Mellungsbacka']],
  [['Kivenlahti','Stensvik'],['Tapiola','Hagalund']]
] as const

function serviceBoard(c:CanvasRenderingContext2D,y:number,direction:number){
  termini[direction].forEach(([fi,sv],index)=>{
    const at=y+43+index*74
    c.fillStyle='#ce391b'
    c.fillRect(12,at-33,107,66)
    c.fillStyle='#fff'
    c.font='bold 59px Arial'
    c.fillText('M'+(index+1),22,at+3,88)
    c.fillText(fi,144,at+3,398)
    c.fillStyle='#f3e7d2'
    c.font='53px Arial'
    c.fillText(sv,560,at+3,446)
  })
}

export function signs(station:Station,line:readonly Station[]){
  const east=line[line.length-1],west=line[0]
  const exits=station.entrances.map(e=>e.label).join(' · ')+'    Ulos'
  const atJunction=station.id==='1000104'||station.id==='1000106'||station.id==='2000101'
  const turns=atJunction?[['←   '+exits,'Utgång'],['→   '+exits,'Utgång']]:[]
  const left=1+station.entrances.length,right=left+1
  const eastbound=left+turns.length
  const westbound=eastbound+1,diagram=eastbound+2,poster=eastbound+3,combined=eastbound+4
  const rows=[
    [station.fi,station.sv],
    ...station.entrances.map(e=>['↑   '+e.label+'    Ulos','Utgång']),
    ...turns,
    ['Itään  ·  '+east.fi,east.sv],['Länteen  ·  '+west.fi,west.sv],['',''],['',''],
    ['↑   '+exits,'Utgång']
  ]
  const map=paint(1024,rows.length*160,c=>{
    rows.forEach(([fi,sv],i)=>{
      const y=(rows.length-i-1)*160
      if(i===diagram){
        c.fillStyle='#eee9dc'
        c.fillRect(0,y,1024,160)
        c.fillStyle='#242627'
        c.font='bold 24px Arial'
        const westExtension=line.length>8
        if(!westExtension)c.fillText('Metro',30,y+34)
        c.fillStyle='#df4220'
        const margin=512/line.length
        c.fillRect(margin,y+86,1024-2*margin,8)
        c.textAlign='center'
        c.font=westExtension?'bold 27px Arial':'bold 32px Arial'
        line.forEach((stop,j)=>{
          const x=(j+.5)*1024/line.length,here=stop.id===station.id
          c.fillStyle=here?'#ba2713':'#343233'
          c.beginPath()
          c.arc(x,y+90,here?13:9,0,Math.PI*2)
          c.fill()
          const width=westExtension?2048/line.length-10:346
          c.fillText(stop.fi,x,y+(j%2?132:55),Math.min(width,2*Math.min(x,1024-x)-12))
          c.fillStyle='#faf9ed'
          c.fillRect(x-4,y+86,8,8)
        })
        c.textAlign='start'
        return
      }
      if(i===poster){
        c.fillStyle='#adc9ca'
        c.fillRect(0,y,1024,160)
        c.fillStyle='#fff0c2'
        c.beginPath()
        c.ellipse(745,y+60,85,39,0,0,Math.PI*2)
        c.fill()
        for(let j=0;j<25;j++){
          c.fillStyle=['#a7644d','#d29362','#75665e','#5b7682'][j%4]
          const h=30+21*Math.sin(j*27)
          c.fillRect(j*45,y+117-h,48,h)
        }
        c.fillStyle='#284556'
        c.fillRect(0,y+115,1024,45)
        c.fillStyle='#f9deac'
        for(let j=0;j<36;j++)c.fillRect((j*193)%1024,y+119+(j*13)%37,47,2)
        return
      }
      c.fillStyle=i===0?'#c93320':i<eastbound||i===combined?'#124b41':'#18232b'
      c.fillRect(0,y,1024,160)
      c.textBaseline='middle'
      if((atJunction||station.id==='2000102')&&(i===eastbound||i===westbound)){
        serviceBoard(c,y,i-eastbound)
        return
      }
      c.fillStyle='#f8f7ed'
      c.font=i===0?'bold 88px Arial':'bold 78px Arial'
      c.fillText(fi,32,y+85,550)
      c.font=i===0?'62px Arial':'55px Arial'
      c.fillStyle='#f3e7d2'
      c.fillText(sv,610,y+85,386)
    })
  })
  return {map,rows:rows.length,left,right,eastbound,westbound,diagram,poster,combined}
}
