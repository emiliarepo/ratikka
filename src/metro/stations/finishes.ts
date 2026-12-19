import {CanvasTexture,RepeatWrapping,SRGBColorSpace} from 'three'
import {HAKANIEMI} from '../east/hakaniemi-access.js'
import {platformStrip,exitBanks,exitBoard,stationName} from './wayfinding.js'
import type {Station} from './frame.js'

export function paint(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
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

export function destinationList(c:CanvasRenderingContext2D,y:number,w:number,h:number,lines:string[]){
  const pane=c.createLinearGradient(0,y,0,y+h)
  pane.addColorStop(0,'#1c3465');pane.addColorStop(.24,'#0c2255');pane.addColorStop(1,'#081638')
  c.fillStyle=pane;c.fillRect(0,y,w,h)
  c.fillStyle='#d7edff';c.textAlign='left';c.textBaseline='middle'
  const step=h/lines.length
  c.font='bold '+Math.round(step*.66)+'px Arial'
  lines.forEach((s,i)=>c.fillText(s,w*.025,y+(i+.5)*step,w*.94))
}

export function nameplate(fi:string,sv:string){
  if(typeof document!=='undefined')return paint(1024,96,c=>stationName(c,0,96,fi,sv))
}

export function terrazzo(){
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
  return {stone,noise}
}

export function finishes(){
  const {stone,noise}=terrazzo()
  const floor=paint(512,512,c=>{
    c.fillStyle='#b9b9b9'
    c.fillRect(0,0,512,512)
    for(let x=0;x<512;x+=64)for(let y=0;y<512;y+=64){
      const v=Math.floor(243+noise()*12)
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
  c.fillStyle='#f6fafc'
  c.fillRect(0,y,1024,160)
  c.textAlign='left'
  c.textBaseline='middle'
  termini[direction].forEach(([fi,sv],index)=>{
    const at=y+43+index*74
    c.fillStyle='#ce391b'
    c.fillRect(12,at-33,107,66)
    c.fillStyle='#fff'
    c.font='bold 59px Arial'
    c.fillText('M'+(index+1),22,at+3,88)
    c.fillStyle='#182a3d'
    c.fillText(fi,144,at+3,398)
    c.fillStyle='#34526c'
    c.font='53px Arial'
    c.fillText(sv,560,at+3,446)
  })
}

export function signs(station:Station,line:readonly Station[]){
  const [first,second]=exitBanks(station)
  const shared=station.id===HAKANIEMI&&second
  const left=1+station.entrances.length,right=left+1
  const eastbound=right+1,westbound=eastbound+1,diagram=eastbound+2
  const combined=diagram+1,stripLeft=combined+1,stripRight=stripLeft+1,rows=stripRight+1
  const at=(row:number)=>(rows-row-1)*160
  const map=paint(1024,rows*160,c=>{
    stationName(c,at(0),160,station.fi,station.sv)
    station.entrances.forEach(({label},i)=>{
      const bank=second?.[0].includes(label)?second:first
      exitBoard(c,at(i+1),160,[label,bank[1],bank[2]],'↑')
    })
    function landing(y:number,height:number,arrow:'←'|'→'|'↑'){
      if(!shared)return exitBoard(c,y,height,first,arrow)
      exitBoard(c,y,height,first,arrow,0,512,51.2,true)
      exitBoard(c,y,height,shared,arrow,512,512,51.2,true)
    }
    for(const [row,arrow] of [[left,'←'],[right,'→'],[combined,'↑']] as const)
      landing(at(row),160,arrow)
    for(const [row,reverse] of [[stripLeft,false],[stripRight,true]] as const){
      const y=at(row)
      stationName(c,y,80,station.fi,station.sv,1024,20)
      if(shared)landing(y+80,80,reverse?'→':'←')
      else platformStrip(c,y+80,80,first,second,reverse)
    }
    serviceBoard(c,at(eastbound),0)
    serviceBoard(c,at(westbound),1)
    const y=at(diagram)
    c.fillStyle='#f7f9fa'
    c.fillRect(0,y,1024,160)
    c.fillStyle='#df4220'
    const margin=512/line.length
    c.fillRect(margin,y+76,1024-2*margin,8)
    c.textAlign='center'
    c.font=line.length>8?'bold 23px Arial':'bold 32px Arial'
    line.forEach((stop,j)=>{
      const x=(j+.5)*1024/line.length,here=stop.id===station.id
      c.fillStyle=here?'#ba2713':'#24354a'
      c.beginPath()
      c.arc(x,y+80,here?13:9,0,Math.PI*2)
      c.fill()
      c.fillText(stop.fi,x,y+(j%2?122:40),Math.min(2048/line.length-10,2*Math.min(x,1024-x)-12))
      c.fillStyle='#faf9ed'
      c.fillRect(x-4,y+76,8,8)
    })
  })
  function ribbon(side:number,x:number,landing:number){
    const towardEnd=(!second||shared)&&x<landing
    return (side>0)!==towardEnd?stripRight:stripLeft
  }
  return {map,rows,left,right,eastbound,westbound,diagram,combined,ribbon}
}
