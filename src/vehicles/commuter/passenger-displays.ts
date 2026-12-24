import {tramConnection} from './transfers.js'
import * as T from 'three'
import type {VehicleState} from '../artic/index.js'
import type {TrainInterior} from './interior.js'

// One texture for the counter-facing ceiling indicators, TFTs and WC plaque.
export function passengerDisplays({centres,doors,wc:shift}:TrainInterior){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=512
  const c=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false})
  function plate(w:number,h:number,x:number,y:number,width:number,height:number){
    const geometry=new T.PlaneGeometry(w,h),uv=geometry.getAttribute('uv')
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,(x+uv.getX(i)*width)/1024,1-(y+(1-uv.getY(i))*height)/512)
    return geometry
  }
  const ceiling=plate(.943,.143,0,0,1024,152)
  const screen=plate(.391,.292,0,160,464,348)
  const plaque=plate(.236,.104,480,160,420,184)
  function attach(room:T.Mesh,i:number){
    for(const door of doors)if(door.section===i&&door.side===1){
      const z=door.z-centres[i]
      for(const d of [-1,1]){
        const sign=new T.Mesh(ceiling,material)
        sign.position.set(.13,2.978,z+d*.795)
        sign.rotation.y=d>0?0:Math.PI
        room.add(sign)
        const monitor=new T.Mesh(screen,material)
        monitor.position.set(-.904,2.106,z-d*.789)
        monitor.rotation.y=d>0?Math.PI:0
        room.add(monitor)
      }
    }
    if(shift!==undefined&&i===centres.length/2){
      const wc=new T.Mesh(plaque,material)
      wc.position.set(-.029,2.64,8.65+shift-centres[i])
      wc.rotation.y=Math.PI/2
      room.add(wc)
    }
  }
  function text(label:string,x:number,y:number,size:number,width:number,ink:string){
    c.fillStyle=ink
    c.font='bold '+size+'px Arial'
    c.fillText(label,x,y,width)
  }
  c.fillStyle='#132237'
  c.fillRect(480,160,420,184)
  text('WC',499,292,117,185,'white')
  c.lineWidth=12
  c.strokeStyle='white'
  c.beginPath()
  c.arc(785,271,48,-.17,Math.PI*1.41)
  c.stroke()
  c.beginPath()
  c.arc(777,198,16,0,Math.PI*2)
  c.fill()
  c.beginPath()
  c.moveTo(779,218)
  c.lineTo(787,260)
  c.lineTo(834,260)
  c.lineTo(853,299)
  c.lineTo(870,292)
  c.stroke()
  let previous=''
  function draw({nextStop='',nextStopSV,nextStopCode,line='',destination='',clock=0}:VehicleState){
    const sv=nextStopSV||nextStop
    const name=Math.floor(clock/4)%2?sv:nextStop
    const time=new Date(Math.floor(clock)*1000).toISOString().slice(11,16)
    const key=[name,nextStop,sv,nextStopCode,line,destination,time].join('|')
    if(previous===key)return
    previous=key
    c.fillStyle='#bcbeb6'
    c.fillRect(0,0,1024,152)
    c.fillStyle='#101311'
    c.fillRect(9,9,1006,134)
    c.textAlign='center'
    text(name.toUpperCase(),512,114,106,943,'#ffd991')
    c.fillStyle='#161813'
    for(let x=14;x<1014;x+=6)c.fillRect(x,10,1.5,131)
    for(let y=14;y<142;y+=6)c.fillRect(10,y,1004,1.5)
    c.textAlign='left'
    c.fillStyle='#edf5f2'
    c.fillRect(0,160,464,348)
    c.fillStyle='#006da9'
    c.fillRect(0,160,464,75)
    c.fillStyle='#00a28a'
    c.beginPath()
    c.arc(45,197,31,0,Math.PI*2)
    c.fill()
    text(line,38,214,44,28,'white')
    text(destination,94,212,41,354,'white')
    text('Seuraava  /  Nästa',80,289,26,365,'#39616e')
    text(nextStop,80,349,45,366,'#132b44')
    text(sv,80,395,35,366,'#405f71')
    c.fillStyle='#006da9'
    c.fillRect(38,235,8,189)
    c.beginPath()
    c.arc(42,335,19,0,Math.PI*2)
    c.fill()
    c.fillStyle='white'
    c.beginPath()
    c.arc(42,335,11,0,Math.PI*2)
    c.fill()
    if(tramConnection(nextStopCode)){
      c.fillStyle='#008f92'
      c.fillRect(19,441,68,54)
      text('15',31,481,36,49,'white')
      text('Ratikka / Spårvagn',98,478,24,226,'#132b44')
    }
    text(time,342,488,33,111,'#132b44')
    texture.needsUpdate=true
  }
  return {attach,draw,dispose(){
    for(const item of [ceiling,screen,plaque,texture,material])item.dispose()
  }}
}
