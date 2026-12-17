import {CanvasTexture,SRGBColorSpace} from 'three'
import type {TicketHall} from '../passage/hall.js'
import type {Batch} from '../stations/frame.js'

export const compassSize={length:27.8,halfWidth:15.3}
const plan=(h:TicketHall)=>h.hasCompass?compassSize:{length:h.end-h.start,halfWidth:h.halfWidth}

export function pave(tiles:Batch,hall:TicketHall){
  const {length,halfWidth:w}=plan(hall)
  const e=hall.end,a=e-length
  tiles.quad([a,0,-w],[e,0,-w],[e,0,w],[a,0,w],0xffffff)
}

// One light bake per active hall. Area lighting, contact shadows, stone
// joints and the floor compass share a surface; no coplanar decals. All
// positions are relative to the lip of the bank, independent of entrance.
export function concourseStone(hall:TicketHall,high:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=high?1024:512
  const {length,halfWidth:w}=plan(hall)
  const c=canvas.getContext('2d')!
  const uni=hall.stationId==='1000104',rail=hall.hasCompass
  const west=hall.stationId==='1000102'&&hall.activeExit==='A'
  c.translate(canvas.width,canvas.height/2)
  c.scale(-canvas.width/length,-canvas.height/(2*w))
  c.fillStyle=west?'#a29e96':'#968d84'
  c.fillRect(0,-w,length,2*w)
  const pitch=west?1.12:rail?.43:.37
  const gap=west?.008:.011
  for(let i=0;i<length/pitch;i++)for(let j=-Math.ceil(w/pitch);j<w/pitch;j++){
    const v=183+Math.round(7*Math.sin(42*i+7*j)*Math.cos(49*j-i*9))
    c.fillStyle='rgb('+(v+(west?8:4))+','+(v+(uni?5:1))+','+(v-(uni?6:11))+')'
    c.fillRect(i*pitch,j*pitch,pitch-gap,pitch-gap)
  }
  if(rail){
    const spoke=(a:number,r:number)=>[11.3+Math.cos(a)*r,Math.sin(a)*r] as const
    const radius=3.09
    c.strokeStyle='#7f7973';c.lineWidth=.024
    c.beginPath();c.arc(11.3,0,radius,0,Math.PI*2);c.stroke()
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8
      for(const k of [-1,1]){
        c.fillStyle=k===1?'#555250':'#8c8985'
        c.beginPath();c.moveTo(...spoke(a,.88))
        c.lineTo(...spoke(a+k*Math.PI/16,.88))
        c.lineTo(...spoke(a+k*Math.PI/16,1.93))
        c.lineTo(...spoke(a,i%2?2.45:3.48));c.fill()
        c.fillStyle=i%2?'#98928e':'#d4cfc5'
        c.beginPath();c.moveTo(11.3,0);c.lineTo(...spoke(a,.89))
        c.lineTo(...spoke(a+k*Math.PI/16,.89));c.fill()
      }
      if(!(i%4)){
        c.fillStyle='#504f50'
        c.beginPath();c.moveTo(...spoke(a,4.27))
        c.lineTo(...spoke(a+.07,3.98));c.lineTo(...spoke(a,3.68))
        c.lineTo(...spoke(a-.07,3.98));c.fill()
      }
    }
  }else if(uni){
    c.fillStyle='#78927e'
    for(let x=0;x<length;x+=pitch*4)c.fillRect(x,-w,pitch*.68,w*2)
    c.beginPath();c.moveTo(length,-3.3);c.lineTo(0,2.1)
    c.strokeStyle='#3c3637';c.lineWidth=.23;c.stroke()
  }else{
    c.fillStyle=west?'#625b51':'#7d7a71'
    for(const k of [-1,1]){
      c.fillRect(0,k*1.72,length,.29)
      c.fillStyle='#e7d7a2';c.fillRect(0,k*1.72+.29,length,.022)
      c.fillStyle=west?'#625b51':'#7d7a71'
    }
  }
  function spill(x:number,y:number,rx:number,ry:number,colour:string,intensity:number){
    c.save();c.translate(x,y);c.scale(rx,ry)
    const gradient=c.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,'rgba('+colour+','+intensity+')')
    gradient.addColorStop(1,'rgba('+colour+',0)')
    c.fillStyle=gradient;c.fillRect(-1,-1,2,2);c.restore()
  }
  const shade='24,23,26',lamp='255,250,231'
  for(const k of [-1,1]){
    spill(length*.5,w*k,length*1.05,rail?4:1.75,shade,.53)
    if(rail){
      spill(5.2,k*10.45,7,3.5,shade,.73)
      spill(8.7,k*10.45,3.5,1.13,'62,214,177',.27)
      spill(23.1,k*6,7.3,8.5,lamp,.63)
      spill(23.5,k*6,1.35,6.1,lamp,.36)
      spill(2.4,k*2,4.5,3.1,'126,170,215',.29)
    }
    for(const d of rail?[3.7,11.38]:[1.46,w-1.08]){
      for(let x=1;x<length;x+=rail?3.9:1.46){
        spill(x,k*d,rail?2.1:1,rail?2.3:.88,lamp,rail?.26:.19)
        spill(x,k*d,.22,rail?1.08:.18,lamp,west?.34:.15)
      }
    }
  }
  if(!rail){
    spill(1.7,0,1.43,4.1,'240,122,98',.19)
    spill(2,0,.2,3.9,lamp,.28)
  }
  for(const o of hall.obstacles){
    const x=hall.end-o.s
    spill(x,o.offset,o.halfS*2.9,o.halfOffset*2.9,shade,.53)
    spill(x,o.offset,o.halfS*1.33,o.halfOffset*1.33,shade,.67)
  }
  const texture=new CanvasTexture(canvas)
  texture.colorSpace=SRGBColorSpace
  texture.anisotropy=high?8:2
  return texture
}
