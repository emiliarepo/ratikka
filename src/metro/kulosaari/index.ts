import {exitBoard,stationName} from '../stations/wayfinding.js'
import {kulosaariSoffit} from '../east/platforms.js'
import {Group} from 'three'
import {Batch,stationFrame,type Station,type Point,type Obstacle} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {departureBoard} from './panels.js'

const iron=0x293740,steel=0x91a0a5,concrete=0x747476,light=0xfff7dc

// Four metres of granite paving. The outside edge is the bottom of the canvas.
function granite(c:CanvasRenderingContext2D){
  c.fillStyle='#726f68'
  c.fillRect(0,0,800,664)
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    const v=(j<6?153:202)+(i*7+j*3)%11
    c.fillStyle=`rgb(${v},${v-1},${v-5})`
    c.fillRect(i*100+1,j*83+1,98,81)
  }
  c.fillStyle='#eebb61'
  c.fillRect(0,504,800,21)
  for(let i=0;i<32000;i++){
    c.fillStyle=i%3?'#131a210f':'#fcf9e921'
    c.fillRect(i*17%800,(i*31+Math.floor(i/800)*43)%664,1,1)
  }
  const shade=c.createLinearGradient(0,0,0,664)
  shade.addColorStop(0,'#141e2c70')
  shade.addColorStop(.58,'#141e2c41')
  shade.addColorStop(.76,'#141e2c00')
  c.fillStyle=shade
  c.fillRect(0,0,800,664)
  // Soft shadow under each transverse steel beam.
  const beam=c.createLinearGradient(0,0,800,0)
  beam.addColorStop(0,'#1b24333b')
  beam.addColorStop(.045,'#1b243300')
  beam.addColorStop(.955,'#1b243300')
  beam.addColorStop(1,'#1b24333b')
  c.fillStyle=beam
  c.fillRect(0,0,800,664)
  c.fillStyle='#24273536'
  c.beginPath()
  c.moveTo(198,445);c.lineTo(232,445);c.lineTo(326,664);c.lineTo(292,664);c.fill()
}

export function createKulosaari(station:Station,quality:'light'|'high',nativeA=false){
  const group=new Group(),obstacles:Obstacle[]=[]
  group.name=station.fi
  const {world,length,half,centre}=stationFrame(station)
  const rows=['','2    Itäkeskus    Östra centrum','1    Keskusta    Centrum',
    '','','Hissi    Hiss','Ei kulkua    Ej genomgång','','','','','','']
  const atlas=typeof document==='undefined'?undefined:paint(1024,128*rows.length,c=>{
    rows.forEach((text,i)=>{
      if(!i)return stationName(c,0,128,station.fi,station.sv)
      if(i===3||i===4)return exitBoard(c,i*128,128,['A','Ukko-Pekan porras','Ukko-Pekkas trappstig'],i===3?'↓':'↑')
      if(i===7||i===8)return departureBoard(c,128*i,1024,128,i===7?
        ['M1   Vuosaari / Nordsjö','M2   Mellunmäki / Mellungsbacka']:
        ['M1   Kivenlahti / Stensvik','M2   Tapiola / Hagalund'],true)
      if(i===9||i===10)return exitBoard(c,128*i,128,['A','Hissi','Hiss'],i===9?'←':'→')
      if(i===11||i===12){
        c.fillStyle=i===11?'#098050':'#b22121';c.fillRect(0,i*128,1024,128)
        c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle'
        c.font='bold 85px Arial'
        c.fillText(i===11?'↑   ULOS    UT':'SOS    112',512,i*128+65)
        return
      }
      c.font='bold 76px Arial'
      c.textAlign='center'
      c.textBaseline='middle'
      c.fillStyle='#f5faff'
      c.fillRect(0,i*128,1024,128)
      c.fillStyle='#152e44'
      c.fillText(text,512,i*128+66,960)
    })
  })
  const floor=typeof document==='undefined'?undefined:paint(800,664,granite)
  const solid=new Batch(world),glass=new Batch(world),deck=new Batch(world,floor),letters=new Batch(world,atlas)
  const box=solid.box.bind(solid)
  function label(x:number,y:number,z:number,dx:number,dz:number,w:number,h:number,row:number){
    const p=(u:number,v:number):Point=>[x+dx*u*w,y+h*v,z+dz*u*w]
    letters.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[1.35,1.35,1.35,1.35],
      1,.98/rows.length,1-(row+.99)/rows.length)
  }
  // The mapped outer edge stays at deck level. Recess the supporting concrete.
  box(length/2,-1.32,0,length,1.31,6.6,concrete)
  const west=-12,east=100,mid=(east+west)/2,span=east-west
  box(mid,3.54,0,span,.34,4.35,iron)
  kulosaariSoffit(solid,west,east,quality==='high')
  for(const s of [-1,1]){
    deck.quad([0,0,half(0)*s],[length,0,half(length)*s],[length,0,0],[0,0,0],0xffffff,undefined,23)
    box(length/2,-.18,s*3.23,length,.175,.18,0xc0bdb4)
    // The full-length windbreak stands beyond the conductor. Skylights project over it.
    const z=s*7.85
    box(mid,-3.6,z,span,3.57,.23,concrete)
    glass.quad([west,0,z],[east,0,z],[east,3.8,z],[west,3.8,z],0x8dbdc7,[.55,.55,1.2,1.2])
    const wing=(x:number,d:number):Point=>[x,3.84+(d-2)*.079,s*d]
    glass.quad(wing(west,2),wing(east,2),wing(east,8.6),wing(west,8.6),0xcbe4e5,[1.6,1.6,1,1])
    for(const h of [0,1.25,2.5,3.75])box(mid,h,z,span,.055,.12,steel)
    for(const d of [2.14,3.64,5.1,6.6,8.6])box(mid,wing(0,d)[1]-.062,s*d,span,.103,.071,steel)
    for(let x=west;x<=east;x+=4){
      box(x,-.06,z,.13,3.86,.15,iron)
      box(x,3.39,s*5.35,.15,.4,6.45,iron)
      box(x,3.08,s*2.48,.235,.316,.242,steel)
      solid.quad([x-.09,3.076,s*2.39],[x+.09,3.076,s*2.39],
        [x+.09,3.076,s*2.57],[x-.09,3.076,s*2.57],light,[1.9,1.9,1.9,1.9])
      box(x,3.79,s*7.84,.113,.52,.094,steel)
      solid.quad([x,3.79,s*2],[x,3.79,s*8.57],wing(x,8.57),wing(x,2),steel,[.36,.6,.86,1])
      if(quality==='high'){
        if(x<east)for(const k of [1,2,3]){
          const a=x+k-.02,b=x+k+.02
          solid.quad(wing(a,2.1),wing(b,2.1),wing(b,8.58),wing(a,8.58),steel)
        }
        for(const h of [1.25,2.5])box(x,h-.046,z,.28,.093,.23,iron)
      }
    }
    for(let x=0;x<length;x+=2){
      const polygon=(i:number,r:number):Point=>[x+r*Math.cos(i*Math.PI/6),3.431,s*.61+r*Math.sin(i*Math.PI/6)]
      for(let j=0;j<12;j++){
        solid.quad(polygon(j,.14),polygon(j+1,.14),polygon(j+1,.089),polygon(j,.089),iron)
        solid.quad(polygon(j,.089),polygon(j+1,.089),polygon(j+1,0),polygon(j,0),x%4?light:0x57534c)
      }
    }
  }

  function block(x:number,radius:number){
    const [px,,pz]=world([x,0,0])
    obstacles.push({stationId:station.id,x:px,z:pz,radius})
  }
  function bin(x:number){
    block(x,.25)
    for(let j=0;j<16;j++){
      const rim=(k:number,h:number,r:number):Point=>[x+r*Math.cos(k*Math.PI/8),h,r*Math.sin(k*Math.PI/8)]
      const shade=.68+.25*Math.sin(j*1.41)
      solid.quad(rim(j,.49,.21),rim(j+1,.49,.21),rim(j+1,.97,.23),rim(j,.97,.23),0xc3c5bf,[shade*.61,shade*.72,shade,shade])
      solid.quad(rim(j,.97,.23),rim(j+1,.97,.23),rim(j+1,.98,.179),rim(j,.98,.179),0xe2e1da)
      solid.quad(rim(j,.98,.179),rim(j+1,.98,.179),rim(j+1,.98,0),rim(j,.98,0),0x212526)
    }
  }
  function bench(x:number){
    for(let i=-2;i<=2;i++)block(x+i*.46,.425)
    for(const k of [-1,1]){
      box(x+k*.93,.04,0,.099,.36,.78,steel)
      box(x+k*.93,.4,0,.075,.49,.087,steel)
      for(let i=0;i<4;i++)box(x,.414,k*(.086+i*.108),2.41,.054,.097,0xc08652)
      for(let i=0;i<3;i++)box(x,.57+i*.104,k*.059,2.41,.091,.042,0xb87a45)
    }
  }
  for(const x of [24,40,56,72])bench(x)
  for(const x of [20,44,68]){
    box(x+.68,.049,0,1.17,1.119,.476,steel)
    box(x+.68,1.17,0,1.21,.046,.494,iron)
    for(const k of [-1,1]){
      block(x+.68+k*.31,.31)
      box(x+.68,.11,k*.24,.021,1.031,.02,iron)
      label(x+.68,.75,k*.26,k,0,.69,.198,12)
      box(x+.68,2.73,k*1.54,.119,.286,.791,iron)
      box(x+.68,3.016,k*1.54,.06,.47,.064,steel)
      label(x+.61,2.747,k*1.54,0,1,.756,.248,11)
    }
  }
  // Paired uprights in the centre of the island, clear of the landing and both door aisles.
  for(let x=12;x<length;x+=8){
    for(const s of [-1,1])box(x,0,s*.14,.12,3.55,.085,iron)
    for(const y of [.12,1,2.42,3.3])box(x,y,0,.12,.115,.26,iron)
    block(x,.2)
    if((x-20)%24)bin(x+.29)
    if((x-12)%24===0){
      box(x+3,2.49,0,3.64,.77,.145,iron)
      for(const s of [-1,1]){
        label(x+3,2.88,s*.079,s,0,3.575,.346,0)
        label(x+3,2.516,s*.079,s,0,3.575,.36,s>0?9:10)
      }
      for(const d of [1.53,4.47])box(x+d,3.26,0,.05,.25,.05,steel)
    }
  }
  for(const x of [6,30,54,78]){
    for(const k of [-1,1]){
      box(x,2.43,k*1.52,.16,.555,2.53,iron)
      for(const s of [-1,1]){
        label(x+s*.089,2.462,k*1.52,0,-s,2.464,.494,k>0?7:8)
        box(x,2.985,k*1.52+s*.92,.038,.434,.038,steel)
      }
    }
  }

  if(!nativeA){
  // Upper escalator mouths and adjacent lift. The transfer to street level is discrete.
  box(-6,-1.35,0,11.98,.14,6.25,iron)
  box(-6,2.61,0,11.98,.92,6.18,0xb6aea1)
  box(-11.94,-1.21,0,.12,3.82,6.18,0x21343d)
  box(-6,-1.21,2.21,11.98,3.82,1.76,0xb6aea1)
  box(-6,-1.21,-2.93,11.98,3.82,.32,0xb6aea1)
  for(const z of [-2.7,-1.32,.06,1.44,2.84])box(.04,0,z,.12,2.65,.095,steel)
  // Two escalators and a stair disappear behind the rail bed. Stop the visible run
  // above the shared formation and close the sightline with a dark return.
  box(-2.87,-1.21,-.65,.12,3.82,4.14,0x243741)
  for(const z of [-2,-.64,.74]){
    box(-1.51,2.55,z,2.95,.06,.12,light)
    for(let i=0;i<8;i++){
      box(-.17-i*.34,-.16-i*.15,z,.34,.15,1.25,steel)
      box(-.025-i*.34,-.023-i*.15,z,.05,.016,1.25,i?iron:0xfabf2e)
    }
    for(const d of [-.61,.61]){
      const a=z+d
      solid.quad([.12,0,a],[-2.8,-1.2,a],[-2.8,-.25,a],[.12,.95,a],steel,[.5,.2,.4,1])
      solid.quad([.12,.92,a],[-2.8,-.28,a],[-2.8,-.2,a],[.12,1,a],iron)
      box(.12,0,a,.13,.98,.08,steel)
      box(.19,.74,a,.02,.08,.05,0x71edb7)
    }
  }
  box(.015,.01,2.12,.05,2.53,1.45,iron)
  for(const z of [1.82,2.47])box(.056,.02,z,.04,2.2,.62,steel)
  label(.08,2.27,2.13,0,-1,1.25,.31,5)
  box(.03,2.67,0,.19,.76,5.92,iron)
  label(.14,2.72,0,0,-1,5.82,.66,4)
  }
  // Guard the east end in front of the mapped emergency stair.
  for(const z of [-3,-1,1,3])box(length-.1,0,z,.08,1.19,.08,steel)
  for(const h of [.15,.67,1.17])box(length-.1,h,0,.08,.06,6,steel)
  box(length-.1,.69,0,.1,.4,2.24,iron)
  label(length-.16,.72,0,0,1,2.18,.34,6)

  const release=[solid.finish(group),deck.finish(group),letters.finish(group),glass.finish(group,.26)]
  return {group,centre,obstacles,dispose(){
    group.removeFromParent()
    for(const free of release)free()
    group.clear()
    floor?.dispose()
    atlas?.dispose()
  }}
}
