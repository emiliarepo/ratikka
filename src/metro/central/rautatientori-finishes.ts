import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import type {PlatformInterior} from '../stations/interior.js'
import {exitBoard,exitBanks,metroRed} from '../stations/wayfinding.js'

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

function prints(c:Paint,{station,line}:PlatformInterior){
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
  rect(0,256,1024,256,'#f8c5a6')
  disc(740,379,84,'#faf2b2')
  rect(0,421,1024,91,'#77424d')
  for(let n=0;n<42;n++){
    const x=n*25,h=18+15*Math.sin(n*.86)**2
    rect(x,419-h,25,h+6,'#401d32')
    if(n%7===1){rect(x+7,356,9,58,'#401d32');disc(x+11,358,8,'#401d32')}
    for(let j=0;j<7;j++)rect(x+13*Math.cos(n+j),430+(31*n+j*29)%80,5+(n*7+j)%26,2,j%2?'#ec9785':'#401d32')
  }
  c.fillStyle='#401d32';c.textAlign='left';c.font='bold 65px Arial'
  c.fillText('Helsinki',28,339)
  rect(0,512,1024,256,'#35375d')
  for(let j=0;j<8;j++){
    const x=64+128*j
    disc(x,600,62,j%2?'#e1a8b7':'#8479bb')
    rect(x-62,600,124,141,j%2?'#e1a8b7':'#8479bb')
    disc(x,600,32,'#35375d')
    rect(x-32,600,64,141,'#35375d')
  }
  rect(0,768,1024,256,'#d7e8d2')
  for(let i=0;i<9;i++){
    const x=68+i*111
    for(let j=0;j<10;j++)disc(x+37*Math.sin(j*.628),891+37*Math.cos(j*.628),18,i%2?'#266372':'#59aaa5')
    disc(x,891,22,'#ffec92')
  }
  rect(0,1024,1024,256,'#b3cbd3')
  for(let i=0;i<38;i++)for(let j=0;j<9;j++){
    const tone=['#485c71','#7b94a6','#a1b1b8','#d8e6e5'][Math.round(i+1.6*Math.sin(j*.88)+4)%4]
    rect(i*27,1028+j*28,26,27,tone)
  }
}

export function finishes(room:PlatformInterior){
  const {world}=room.frame
  const ceramic=paint(512,512,glaze),metal=paint(256,16,ribs),posters=paint(1024,1280,c=>prints(c,room))
  const names=paint(1536,256,c=>{
    c.fillStyle=metroRed;c.fillRect(0,0,1536,256)
    for(const [dir,arrow] of (['←','→'] as const).entries()){
      const y=dir*128
      c.textBaseline='middle'
      c.textAlign='left'
      c.fillStyle='white'
      c.font='bold 47px Arial';c.fillText(room.station.fi,20,y+34,416)
      c.font='47px Arial';c.fillText(room.station.sv,461,y+34,430)
      c.font='italic 46px Arial';c.fillText('Central Railway Station',909,y+34,607)
      c.fillRect(0,y+64,1536,64)
      const [exit]=exitBanks(room.station)
      exitBoard(c,y+64,64,exit,arrow,dir*968,568)
    }
  })
  const tile=new Batch(world,ceramic),flute=new Batch(world,metal)
  const signs=new Batch(world,names),post=new Batch(world,posters)
  const paving=new Batch(world,room.maps.floor,undefined,([x,,z])=>[x/2.4,z/2.4])
  function ribbon(a:Point,b:Point,right:boolean,h=.56,shade=1){
    const top=(p:Point):Point=>[p[0],p[1]+h,p[2]]
    signs.quad(a,b,top(b),top(a),white,Array(4).fill(shade),1,126/256,(right?1:129)/256)
  }
  function poster(a:Point,b:Point,h:number,i:number,shade=1){
    post.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],white,Array(4).fill(shade),1,254/1280,(1025-i*256)/1280)
  }
  function finish(){
    const dispose=[tile,flute,signs,post,paving].map(m=>m.finish(room.group))
    return ()=>{
      for(const d of dispose)d()
      for(const t of [ceramic,metal,names,posters])t.dispose()
    }
  }
  return {tile,flute,ribbon,poster,paving,finish}
}
