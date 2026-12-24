import {MeshBasicMaterial,DoubleSide,SRGBColorSpace} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {touch} from '../parts/platforms/frame.js'
import {signSymbol} from '../parts/platforms/symbols.js'

// All that is printed at Lentoasema shares one picture. Places are in points of a sheet of this size.
const SIZE=2048
type Cell=readonly [x:number,y:number,w:number,h:number]
const cells={
  names:[0,0,2048,150],lineP:[0,152,2048,150],lineI:[0,304,2048,150],
  airport:[0,460,928,160],road:[930,460,928,160],lifts:[0,622,928,160],trains:[930,622,928,160],
  wall:[0,790,1400,500],wallEnd:[1404,790,160,500],tickets:[1568,790,226,500],pickup:[1798,790,114,500],
  hall:[0,1296,1100,150],enclosure:[1104,1296,944,64],one:[1104,1364,80,80],two:[1188,1364,80,80],
  noCases:[0,1450,300,224],useLift:[304,1450,300,224],grating:[610,1450,512,224],
  gate:[0,1680,1664,134],kiosk:[1130,1450,420,224],
} satisfies Record<string,Cell>
export type Print=keyof typeof cells
/** The corners of a print in the picture: lower left, lower right, upper right and upper left. */
export function printed(name:Print,from=0,to=1){
  const [x,y,w,h]=cells[name],l=(x+w*from+1)/SIZE,r=(x+w*to-1)/SIZE,top=1-(y+1)/SIZE,low=1-(y+h-1)/SIZE
  return [[l,low],[r,low],[r,top],[l,top]] as const
}

const NAVY='#141b52',SIGN='#0b3fd0'
const stopsP=['Lentoasema','Leinelä','Hiekkaharju','Tikkurila','Puistola','Tapanila','Malmi','Pukinmäki','Oulunkylä','Käpylä','Pasila','Helsinki']
const stopsI=['Lentoasema','Aviapolis','Kivistö','Vehkala','Vantaankoski','Martinlaakso','Louhela','Myyrmäki','Malminkartano','Kannelmäki','Pohjois-Haaga','Huopalahti','Ilmala','Pasila','Helsinki']

function plane(c:CanvasRenderingContext2D,x:number,y:number,size:number){
  c.save()
  c.translate(x,y)
  c.scale(size/100,size/100)
  c.fillStyle='white'
  c.beginPath()
  c.moveTo(50,4)
  for(const [u,v] of [[57,16],[57,38],[96,62],[96,71],[57,60],[57,80],[69,89],[69,95],[50,90],[31,95],[31,89],[43,80],[43,60],[4,71],[4,62],[43,38],[43,16]])c.lineTo(u,v)
  c.fill()
  c.restore()
}

/** Everything that is lit from behind or painted by hand. */
export function airportPrints(){
  const scale=touch?.matches?.5:.75
  const map=drawnPicture(SIZE*scale,SIZE*scale,c=>{
    c.scale(scale,scale)
    const at=(name:Print,ground:string,draw:(w:number,h:number)=>void)=>{
      const [x,y,w,h]=cells[name]
      c.save()
      c.beginPath();c.rect(x,y,w,h);c.clip()
      c.translate(x,y)
      c.fillStyle=ground
      c.fillRect(0,0,w,h)
      draw(w,h)
      c.restore()
    }
    const text=(words:string,x:number,y:number,size:number,most?:number,weight='')=>{
      c.font=`${weight} ${size}px Arial`
      c.fillText(words,x,y,most)
    }
    const band='#e9ebee'
    at('names',band,()=>{
      c.fillStyle='#3f86d6'
      for(const [i,name] of ['Lentoasema','Flygplatsen','Airport'].entries()){
        c.save();c.transform(1,0,-.16,1,0,0)
        text(name,170+i*690,102,86)
        c.restore()
      }
    })
    for(const [cell,stops,line] of [['lineP',stopsP,'P'],['lineI',stopsI,'I']] as const)at(cell,band,(w,h)=>{
      c.strokeStyle='#1b6bc4';c.lineWidth=9
      c.fillStyle='#fbfcfd'
      c.beginPath();c.roundRect(60,8,w-120,h-16,16);c.fill();c.stroke()
      const from=200,step=(w-400)/(stops.length-1)
      c.strokeStyle='#8c4799';c.lineWidth=11
      c.beginPath();c.moveTo(from-70,92);c.lineTo(from+step*(stops.length-1),92);c.stroke()
      c.fillStyle='#8c4799'
      text(line,86,108,46,undefined,'bold')
      c.textAlign='center'
      for(const [i,stop] of stops.entries()){
        const x=from+i*step
        c.fillStyle='white';c.lineWidth=5
        c.beginPath();c.arc(x,92,i?9:13,0,7);c.fill();c.stroke()
        c.fillStyle='#22272b'
        text(stop,x,56,23,step-6,i?'':'bold')
      }
      c.textAlign='left'
    })
    const three=(words:readonly string[],x:number,most:number)=>{
      c.fillStyle='white'
      for(const [i,word] of words.entries())text(word,x,52+i*44,40,most)
    }
    const exit=['Ulos','Ut','Exit']
    const way=(name:Print,arrow:'↑'|'←'|'→',words:readonly string[],symbol?:'plane'|'lift')=>at(name,SIGN,w=>{
      signSymbol(c,arrow,14,16,128)
      c.fillStyle=SIGN
      signSymbol(c,'escape',156,16,128)
      three(exit,304,110)
      c.fillStyle='rgba(255,255,255,.8)';c.fillRect(424,18,4,124)
      let x=446
      if(symbol==='plane'){plane(c,x,18,124);x+=146}
      else if(symbol==='lift')for(const s of ['lift','access'] as const){signSymbol(c,s,x,16,128);x+=142}
      if(symbol==='lift')plane(c,x,18,124)
      three(words,x,w-x-12)
    })
    way('airport','↑',['Lentoasema','Flygplatsen','Airport'],'plane')
    way('road','↑',['Tietotie','Datavägen'])
    way('lifts','↑',[],'lift')
    at('trains',SIGN,()=>{
      signSymbol(c,'↓',14,16,128)
      signSymbol(c,'rail',156,16,128)
      three(['Rautatieasema','Järnvägsstation','Railway station'],312,590)
    })
    at('gate',SIGN,w=>{
      signSymbol(c,'↑',40,8,118);signSymbol(c,'escape',176,8,118)
      c.save();c.translate(0,-8);three(exit,316,120);c.restore()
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
    for(const [name,n] of [['one','1'],['two','2']] as const)at(name,SIGN,w=>{
      c.fillStyle='white';c.textAlign='center'
      text(n,w/2,64,66,undefined,'bold')
      c.textAlign='left'
    })
    at('wall',NAVY,(w,h)=>{
      c.fillStyle='#0c1138'
      for(const x of [350,700,1050])c.fillRect(x,0,3,h)
      c.fillStyle='white'
      text('Lentoasema',420,92,72);text('Flygplatsen',850,92,52);text('Airport',1180,92,52)
      // Departures of trains and of aeroplanes.
      for(const x of [90,270]){
        c.fillStyle='#050713';c.fillRect(x,150,166,250)
        for(let j=0;j<17;j++){
          c.fillStyle=j%5===3?'#f0c65a':'#bcd4f4'
          c.fillRect(x+10,162+j*14,28,5);c.fillRect(x+48,162+j*14,44+(j*23)%46,5)
        }
      }
      for(let k=0;k<4;k++){
        const x=480+k*196
        c.fillStyle='#f3f6f8';c.fillRect(x,150,172,250)
        c.fillStyle=['#c8323c','#2c7cc4','#2c7cc4','#8c4799'][k];c.fillRect(x,150,172,30)
        if(k===0||k===3){
          c.fillStyle='#8a979f'
          for(let j=0;j<13;j++)c.fillRect(x+14,196+j*15,60+(j*31+k*17)%84,6)
        }else{
          // A map of the city with its rail lines.
          c.fillStyle='#cfe3ee';c.fillRect(x+6,186,160,208)
          c.fillStyle='#e8efd8';c.fillRect(x+6,186,160,120)
          c.lineWidth=5
          for(const [ink,p] of [['#8c4799',[20,200,60,250,90,380]],['#8c4799',[140,205,120,280,92,380]],['#e8731f',[14,340,90,372,158,330]],['#2c7cc4',[60,250,140,270]]] as const){
            c.strokeStyle=ink
            c.beginPath();c.moveTo(x+p[0],p[1])
            for(let j=2;j<p.length;j+=2)c.lineTo(x+p[j],p[j+1])
            c.stroke()
          }
        }
      }
    })
    at('wallEnd',NAVY,()=>{
      c.fillStyle='white'
      c.beginPath();c.arc(80,86,44,0,7);c.fill()
      c.fillStyle=NAVY;c.textAlign='center'
      text('i',80,114,80,undefined,'bold')
      c.textAlign='left'
      signSymbol(c,'tickets',44,160,72);signSymbol(c,'access',44,250,72)
    })
    at('tickets','#0f8a3c',(w)=>{
      c.fillStyle='#e9f1ea';c.fillRect(14,16,w-28,84)
      c.fillStyle='#0a6b2e'
      text('VR',26,60,42,undefined,'bold');text('Junalippuja',26,90,24,w-52)
      c.fillStyle='#0b1418';c.fillRect(24,122,w-48,190)
      const sky=c.createLinearGradient(0,130,0,300)
      sky.addColorStop(0,'#5aa9d8');sky.addColorStop(.6,'#cfe4ea');sky.addColorStop(.62,'#4b7a45');sky.addColorStop(1,'#29512b')
      c.fillStyle=sky;c.fillRect(32,130,w-64,174)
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
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  return new MeshBasicMaterial({map,vertexColors:true,side:DoubleSide})
}
