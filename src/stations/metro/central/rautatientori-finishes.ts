import {Batch,finishEach,type Point} from '../../parts/platforms/frame.js'
import {adverts} from '../../parts/adverts/index.js'
import {paint} from '../../parts/platforms/finishes.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {exitBanks,metroRed,stationName,platformStrip} from '../../parts/platforms/wayfinding.js'

const white=0xffffff
type Paint=CanvasRenderingContext2D

function glaze(c:Paint){
  c.fillStyle='#85796e'
  c.fillRect(0,0,512,512)
  for(let i=0;i<32;i++)for(let j=0;j<20;j++){
    const v=224+Math.round(11*Math.cos(23*i+38*j)+8*Math.sin(i*81+j*5))
    const y=j*25.6
    c.fillStyle='rgb('+v+','+(v-4)+','+(v-11)+')'
    c.fillRect(i*16,y,15,24.8)
    c.fillStyle='rgba(255,255,255,.52)'
    c.fillRect(i*16+1,y+1,3,23)
    c.fillStyle='rgba(54,44,37,.14)'
    c.fillRect(i*16+13,y,2,24.8)
  }
}

function ribs(c:Paint){
  for(let i=0;i<32;i++)for(const [j,color] of [0x62,0x71,0xe7,0xfc,0xcc,0xb3,0x90,0x66].entries()){
    c.fillStyle='rgb('+color+','+color+','+color+')'
    c.fillRect(i*8+j,0,1,16)
  }
}

function guide(c:Paint,{station,line}:PlatformInterior){
  function rect(x:number,y:number,w:number,h:number,tone:string){
    c.fillStyle=tone
    c.fillRect(x,y,w,h)
  }
  function disc(x:number,y:number,r:number,tone:string){
    c.fillStyle=tone
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  const blue='#086597',ink='#153147',paper='#fbfaf5'
  rect(0,0,1024,256,paper)
  rect(0,0,192,256,blue)
  disc(95,102,72,paper)
  c.textAlign='center'
  c.fillStyle=blue
  c.font='bold 142px Georgia'
  c.fillText('i',96,149)
  c.fillStyle=paper
  c.font='bold 23px Arial'
  c.fillText('Rautatientori',96,218,170)
  rect(203,0,821,39,metroRed)
  c.fillStyle=paper
  c.textAlign='left'
  c.fillText('M     Metro    ·    Rautatientori    Järnvägstorget    Central Railway Station',219,28,776)
  const dx=771/line.length
  rect(229+dx/2,135,771-dx,6,metroRed)
  for(const [i,s] of line.entries()){
    const x=229+(i+.5)*dx,y=i%2?184:86,here=s.id===station.id
    disc(x,138,here?15:9,here?ink:metroRed)
    disc(x,138,5,paper)
    c.fillStyle=ink
    c.textAlign='center'
    c.font='bold 14px Arial';c.fillText(s.fi,x,y,dx*1.95)
    c.font='13px Arial';c.fillText(s.sv,x,y+14,dx*1.95)
  }
  rect(203,221,821,35,blue)
  c.fillStyle=paper;c.font='bold 19px Arial'
  c.fillText('Ulos  A–S       Rautatieasema       Järnvägsstation       Railway station',613,244)
}

export function finishes(room:PlatformInterior){
  const {world}=room.frame
  const ceramic=paint(512,512,glaze),metal=paint(256,16,ribs),map=paint(1024,256,c=>guide(c,room))
  const names=paint(1536,256,c=>{
    const [exit]=exitBanks(room.station)
    for(const dir of [0,1]){
      const y=dir*128
      stationName(c,y,64,room.station.fi,room.station.sv,1536,29)
      platformStrip(c,y+64,64,exit,undefined,dir===1,1536,14.5)
    }
  })
  const tile=new Batch(world,ceramic),flute=new Batch(world,metal)
  const signs=new Batch(world,names),post=new Batch(world,map),ads=adverts(world,room.station.id)
  const paving=Batch.platformFloor(world,room.maps.floor,([x,,z])=>[x/2.4,z/2.4])
  function ribbon(a:Point,b:Point,right:boolean,h=.56,shade=1){
    const top=(p:Point):Point=>[p[0],p[1]+h,p[2]]
    signs.quad(a,b,top(b),top(a),white,Array(4).fill(shade),1,126/256,(right?1:129)/256)
  }
  function guideBoard(a:Point,b:Point,h:number,shade=1){
    post.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],white,Array(4).fill(shade),1,254/256,1/256)
  }
  function* finishing(){
    const dispose=yield* finishEach([tile,flute,signs,post,paving],room.group),papers=yield* ads.finishing(room.group)
    return ()=>{
      papers()
      for(const d of dispose)d()
      for(const t of [ceramic,metal,names,map])t.dispose()
    }
  }
  return {tile,flute,ribbon,guideBoard,advert:ads.frame,paving,finishing}
}
