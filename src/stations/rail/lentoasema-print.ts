import {signSymbol} from '../parts/platforms/symbols.js'
import {EXIT,NAVY,SIGN,plane,printSheet,type Cell} from './print-sheet.js'

// All that is printed at Lentoasema shares one picture.
const cells={
  names:[0,0,2048,150],lineP:[0,152,2048,150],lineI:[0,304,2048,150],
  airport:[0,460,928,160],road:[930,460,928,160],lifts:[0,622,928,160],trains:[930,622,928,160],
  wall:[0,790,1400,500],wallEnd:[1404,790,160,500],tickets:[1568,790,226,500],pickup:[1798,790,114,500],
  hall:[0,1296,1100,150],enclosure:[1104,1296,944,64],one:[1104,1364,80,80],two:[1188,1364,80,80],
  noCases:[0,1450,300,224],useLift:[304,1450,300,224],grating:[610,1450,512,224],
  gate:[0,1680,1664,134],kiosk:[1130,1450,420,224],
} satisfies Record<string,Cell>
export type Print=keyof typeof cells
const stopsP=['Lentoasema','Leinelä','Hiekkaharju','Tikkurila','Puistola','Tapanila','Malmi','Pukinmäki','Oulunkylä','Käpylä','Pasila','Helsinki']
const stopsI=['Lentoasema','Aviapolis','Kivistö','Vehkala','Vantaankoski','Martinlaakso','Louhela','Myyrmäki','Malminkartano','Kannelmäki','Pohjois-Haaga','Huopalahti','Ilmala','Pasila','Helsinki']

export const airportPrints=printSheet<Print>([2048,2048],cells,({c,at,text,three,way,trains,line,infoWall,numbers})=>{
  at('names','#e9ebee',()=>{
    c.fillStyle='#3f86d6'
    for(const [i,name] of ['Lentoasema','Flygplatsen','Airport'].entries()){
      c.save();c.transform(1,0,-.16,1,0,0)
      text(name,170+i*690,102,86)
      c.restore()
    }
  })
  line('lineP',stopsP,'P')
  line('lineI',stopsI,'I')
  way('airport','↑',['Lentoasema','Flygplatsen','Airport'],'plane')
  way('road','↑',['Tietotie','Datavägen'])
  way('lifts','↑',[],'lift')
  trains('trains')
  at('gate',SIGN,w=>{
    signSymbol(c,'↑',40,8,118);signSymbol(c,'escape',176,8,118)
    c.save();c.translate(0,-8);three(EXIT,316,120);c.restore()
    signSymbol(c,'escalator',470,8,118)
    plane(c,610,8,118)
    c.save();c.translate(0,-8);three(['Lentoasema','Flygplatsen','Airport'],756,w-780);c.restore()
  })
  at('hall','#15181a',(w,h)=>{
    c.fillStyle='white'
    c.textAlign='center'
    text('HELSINKI AIRPORT',w/2,h/2+40,112,w-30,'bold')
    c.textAlign='left'
  })
  at('enclosure',NAVY,()=>{
    c.fillStyle='white'
    text('Lentoasema',40,47,44);text('Flygplatsen',370,47,44);text('Airport',710,47,44)
  })
  numbers([['one','1'],['two','2']])
  infoWall('wall','wallEnd',[['Lentoasema',420,72],['Flygplatsen',850,52],['Airport',1180,52]])
  at('tickets','#0f8a3c',(w)=>{
    c.fillStyle='#e9f1ea';c.fillRect(14,16,w-28,84)
    c.fillStyle='#0a6b2e'
    text('VR',26,60,42,undefined,'bold');text('Junalippuja',26,90,24,w-52)
    c.fillStyle='#0b1418';c.fillRect(24,122,w-48,190)
    for(const [ink,y,h] of [['#5aa9d8',130,45],['#8fc4e0',175,35],['#cfe4ea',210,25],['#4b7a45',235,30],['#29512b',265,39]] as const){
      c.fillStyle=ink;c.fillRect(32,y,w-64,h)
    }
    c.fillStyle='white';text('Aloita uusi',46,236,24);text('junamatka',46,264,24)
    c.fillStyle='#101517';c.fillRect(140,336,60,70);c.fillRect(30,350,84,12)
    c.fillStyle='#f0f3f0';c.fillRect(150,346,40,24)
  })
  at('pickup','#e8eaeb',w=>{
    c.fillStyle=SIGN;c.fillRect(0,0,w,190)
    signSymbol(c,'access',21,16,72)
    c.fillStyle='white'
    for(const [i,s] of ['Kutsupiste','Träffpunkt','Pick-up point'].entries())text(s,8,116+i*26,19,w-14)
    c.fillStyle='#8b9296'
    for(let j=0;j<7;j++)c.fillRect(14,220+j*13,50+(j*17)%34,4)
  })
  const sticker=(name:Print,ground:string,wide:boolean)=>at(name,ground,(w,h)=>{
    c.fillStyle=c.strokeStyle='white'
    c.lineWidth=7;c.lineCap=c.lineJoin='round'
    if(wide){
      c.beginPath();c.moveTo(44,120);c.lineTo(44,34);c.moveTo(22,58);c.lineTo(44,34);c.lineTo(66,58);c.stroke()
      text('40 m',84,82,58,undefined,'bold')
      signSymbol(c,'lift',206,26,76)
    }else{
      // A big suitcase tumbles down the steps.
      c.beginPath();c.moveTo(150,128);c.lineTo(186,128);c.lineTo(186,104);c.lineTo(222,104);c.lineTo(222,80);c.lineTo(262,80);c.stroke()
      c.save();c.translate(174,58);c.rotate(-.5);c.fillRect(-32,-24,64,46);c.restore()
      c.beginPath();c.arc(66,42,13,0,7);c.fill()
      c.beginPath();c.moveTo(66,60);c.lineTo(86,96);c.lineTo(66,124);c.moveTo(86,96);c.lineTo(112,118);c.moveTo(70,66);c.lineTo(118,50);c.stroke()
    }
    for(const [i,line] of ['Suurten matkalaukkujen kanssa','ei saa mennä liukuportaisiin.','Large suitcases are not allowed','on the escalators. Use the lift.'].entries())text(line,16,h-66+i*19,17,w-32)
  })
  sticker('noCases','#c4232c',false)
  sticker('useLift','#1c3f94',true)
  at('grating','#1c1f21',(w,h)=>{
    c.fillStyle='#8d9496'
    for(let y=3;y<h;y+=14)c.fillRect(0,y,w,5)
    c.fillStyle='#737a7c'
    for(let x=0;x<w;x+=32)c.fillRect(x,0,4,h)
    c.fillStyle='#4d5355'
    c.fillRect(0,0,6,h);c.fillRect(w/2-3,0,6,h)
  })
  at('kiosk','#2a2d2f',(w,h)=>{
    c.fillStyle='#1d1f21'
    for(let x=0;x<w;x+=105)c.fillRect(x,0,3,h)
    c.fillRect(0,112,w,3)
    c.fillStyle='#0e8a4c';c.fillRect(24,24,60,56)
    c.fillStyle='white';text('SOS',32,60,24,undefined,'bold')
    c.fillStyle='#efb81e';c.fillRect(24,126,60,70)
    c.fillStyle='#c4232c';c.fillRect(128,60,44,44);c.fillRect(178,60,44,44)
    c.fillStyle='white';c.fillRect(146,70,8,26);c.fillRect(194,74,12,20)
  })
})
