import {SIGN,printSheet,type Cell} from './print-sheet.js'
import {signSymbol} from '../parts/platforms/symbols.js'

// All that is printed at Kivistö shares one picture.
const cells={
  west:[0,0,928,160],middle:[930,0,928,160],east:[0,162,928,160],trains:[930,162,928,160],
  one:[1862,0,160,160],two:[1862,162,160,160],
  A:[0,324,80,80],B:[82,324,80,80],C:[164,324,80,80],D:[246,324,80,80],E:[328,324,80,80],
  name:[412,324,400,110],lifts:[816,324,560,110],
  wall:[0,440,1400,500],tickets:[1404,440,226,500],panes:[1632,440,414,564],wallEnd:[0,942,160,250],
} satisfies Record<string,Cell>
export type KivistoPrint=keyof typeof cells

export const kivistoPrints=printSheet<KivistoPrint>([2048,1200],cells,({c,at,text,way,numbers,three,infoWall})=>{
  way('west','↑',['Vantaankoskentie','Vandaforsvägen'])
  way('middle','↑',['Topaasiaukio','Topasplatsen'])
  way('east','↑',['Keimolantie','Käinbyvägen'])
  at('trains',SIGN,w=>{
    signSymbol(c,'↓',14,16,128)
    signSymbol(c,'rail',156,16,128)
    three(['Raiteet','Spår','Tracks'],330,240)
    c.fillStyle='white'
    text('1, 2',w-330,122,124,undefined,'bold')
  })
  for(const [name,n] of [['one','1'],['two','2']] as const)at(name,'#1c6cf0',w=>{
    c.fillStyle='white';c.textAlign='center'
    text(n,w/2,124,130,undefined,'bold')
    c.textAlign='left'
  })
  numbers([['A','A'],['B','B'],['C','C'],['D','D'],['E','E']])
  at('name',SIGN,w=>{
    c.fillStyle='white';c.textAlign='center'
    text('Kivistö',w/2,80,76,undefined,'bold')
    c.textAlign='left'
  })
  at('lifts',SIGN,()=>{
    signSymbol(c,'lift',12,10,90);signSymbol(c,'access',112,10,90)
    c.fillStyle='white'
    text('Hissi · Hiss · Lift',222,70,40,320)
  })
  infoWall('wall','wallEnd',[['Kivistö',500,84]])
  at('tickets','#0b5aa8',w=>{
    c.fillStyle='#f3f6f8';c.fillRect(14,16,w-28,84)
    c.fillStyle='#0b5aa8'
    text('HSL',26,58,40,undefined,'bold');text('Liput · Biljetter',26,88,22,w-52)
    c.fillStyle='#0b1418';c.fillRect(24,122,w-48,170)
    c.fillStyle='#e8f1f7';c.fillRect(32,130,w-64,154)
    // Tickets by zone on the screen.
    for(const [k,ink] of ['#0b84c6','#64be14','#8c4799','#dc0451'].entries()){
      c.fillStyle=ink;c.beginPath();c.roundRect(42+k%2*74,166+Math.floor(k/2)*56,64,46,8);c.fill()
      c.fillStyle='white';text(['BC','CD','ABC','D'][k],52+k%2*74,196+Math.floor(k/2)*56,20,46,'bold')
    }
    c.fillStyle='#0b2d4d';text('Valitse vyöhykkeet',42,152,17)
    c.fillStyle='#101517';c.fillRect(140,320,60,70);c.fillRect(30,334,84,12)
    c.fillStyle='#f0f3f0';c.fillRect(150,330,40,24)
    c.fillStyle='#64be14';c.fillRect(60,410,106,40)
  })
  // Dark frosted glass in steel frames. It blurs the lamps and the train across from it.
  at('panes','#3f4340',(w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#3a3a37');sky.addColorStop(.42,'#6d706a');sky.addColorStop(.6,'#585c58');sky.addColorStop(1,'#2d302f')
    c.fillStyle=sky;c.fillRect(0,0,w,h)
    for(const [x,y,r,ink] of [[70,270,60,'235,240,235'],[200,300,46,'220,228,228'],[345,268,58,'235,240,235'],[120,430,80,'150,160,158'],[300,440,70,'130,140,140']] as const){
      const glow=c.createRadialGradient(x,y,2,x,y,r)
      glow.addColorStop(0,`rgba(${ink},.42)`);glow.addColorStop(1,`rgba(${ink},0)`)
      c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r)
    }
    c.fillStyle='#8f9390'
    for(let k=0;k<3;k++)c.fillRect(k*w/3,0,5,h)
    c.fillRect(0,214,w,6);c.fillRect(0,0,w,5);c.fillRect(0,h-6,w,6)
    c.fillStyle='rgba(20,22,22,.6)'
    for(let k=0;k<3;k++)c.fillRect(k*w/3+5,0,2,h)
    c.fillRect(0,220,w,2)
  })
})
