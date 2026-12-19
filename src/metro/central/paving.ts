import {CanvasTexture,SRGBColorSpace,type Group} from 'three'
import type {TicketHall} from '../passage/hall.js'
import {Batch} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'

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
    // The short points emerge from a grey stone disc, not a second star
    // of equal weight. The longer points reach the hairline of the ring.
    const disc=(r:number,ink:string)=>{
      c.fillStyle=ink
      c.beginPath();c.arc(11.3,0,r,0,Math.PI*2);c.fill()
    }
    disc(3.13,'#968f89')
    disc(3.08,'#c7c1bc')
    disc(3.03,'#bab5ae')
    disc(2.36,'#999694')
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=a+Math.PI/8
      for(const k of [-1,1]){
        c.fillStyle=k===1?'#716d6b':'#9a948d'
        c.beginPath();c.moveTo(...spoke(b,2.22))
        c.lineTo(...spoke(b+k*.11,2.31))
        c.lineTo(...spoke(b,2.81));c.fill()
        c.fillStyle=k===1?'#686563':'#8c8987'
        c.beginPath();c.moveTo(...spoke(a,1.08))
        c.lineTo(...spoke(a+k*Math.PI/8,1.55))
        c.lineTo(...spoke(a,3.11));c.fill()
      }
      if(!(i%2)){
        c.fillStyle='#625f5c'
        c.beginPath();c.moveTo(...spoke(a,4.27))
        c.lineTo(...spoke(a+.043,3.54));c.lineTo(...spoke(a,3.21))
        c.lineTo(...spoke(a-.043,3.54));c.fill()
      }
    }
    disc(1.13,'#d1cbc3')
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2
      c.fillStyle='#8c8984'
      c.beginPath();c.moveTo(11.3,0);c.arc(11.3,0,1.13,a,a+Math.PI/4);c.fill()
    }
  }else if(uni){
    c.fillStyle='#a1ae92'
    for(let x=3.15;x<10.9;x+=1.38)c.fillRect(x,-4.62+(x-3.15)*.024,.253,9.24)
    c.fillStyle='#c8b49a'
    c.beginPath();c.ellipse(12.99,.53,2.55,4.17,0,0,Math.PI*2);c.fill()
    c.beginPath();c.moveTo(length,-2.16);c.lineTo(12.92,-.9)
    c.strokeStyle='#62584e';c.lineWidth=.145;c.stroke()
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
      spill(9.03,k*10.45,3.5,1.63,'63,213,167',.33)
      spill(10.03,k*10.45,1.8,1.83,'255,199,80',.29)
      for(const d of [1.71,3.88]){
        spill(3.65,k*d,3.1,.52,'147,202,251',.24)
        spill(4.44,k*d,1.03,.22,'62,119,166',.37)
      }
      spill(4.79,k*1.72,4.22,.47,'249,136,106',.22)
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
  if(uni){
    spill(13.14,.44,3.26,5.65,'255,226,234',.54)
    spill(8.97,-5.7,4.78,1.92,'249,210,137',.35)
    spill(10.47,6.1,3.1,1.2,'211,143,190',.22)
    spill(6.11,-7.2,3.18,2.83,'249,218,156',.42)
  }
  if(rail){
    spill(22.7,-8.4,6.21,4.19,'255,249,210',.59)
    spill(19.2,-6.8,3.45,1.83,'255,245,197',.3)
    for(const z of [3.91,9.18]){
      spill(25.24,z,2.4,3.15,'173,57,38',.37)
      spill(25.31,z,.81,3.17,shade,.81)
    }
    spill(24.68,-7.41,.84,3.49,shade,.47)
    for(const z of [-.35,-1.89,-3.43]){
      spill(25.6,z,2.16,1.28,shade,.67)
      spill(23.51,z,1.17,.77,shade,.75)
    }
  }else{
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

export function balconyTiles(){
  const grid=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#ada6a0'
    c.fillRect(0,0,256,256)
    for(let i=0;i<64;i++){
      const v=235+i*17%11
      c.fillStyle='rgb('+v+','+(v-4)+','+(v-11)+')'
      c.fillRect(i%8*32,Math.floor(i/8)*32,31.54,31.54)
    }
  })
  const floor=new Batch(p=>p,grid,undefined,([x,,z])=>[x/2.4,z/2.4])
  return {floor,finish(group:Group){
    const dispose=floor.finish(group)
    return ()=>{dispose();grid?.dispose()}
  }}
}
