import {printSheet,type Cell} from './print-sheet.js'

// All that is printed at Aviapolis shares one picture.
const cells={
  south:[0,0,928,160],north:[930,0,928,160],lifts:[0,162,928,160],trains:[930,162,928,160],
  one:[1862,0,80,80],two:[1944,0,80,80],B:[1862,82,80,80],C:[1944,82,80,80],D:[1862,164,80,80],E:[1944,164,80,80],
  wall:[0,324,1400,500],wallEnd:[1404,324,160,500],tickets:[1568,324,226,500],bin:[1798,324,114,240],doors:[1798,566,114,258],
  lineP:[0,826,2048,150],lineI:[0,978,2048,150],names:[0,1130,2048,150],
  louvres:[0,1282,420,250],mesh:[424,1282,512,250],frosted:[940,1282,512,250],panels:[1456,1282,178,250],
} satisfies Record<string,Cell>
export type AviapolisPrint=keyof typeof cells
const stopsP=['Aviapolis','Lentoasema','Leinelä','Hiekkaharju','Tikkurila','Puistola','Tapanila','Malmi','Pukinmäki','Oulunkylä','Käpylä','Pasila','Helsinki']
const stopsI=['Aviapolis','Kivistö','Vehkala','Vantaankoski','Martinlaakso','Louhela','Myyrmäki','Malminkartano','Kannelmäki','Pohjois-Haaga','Huopalahti','Ilmala','Pasila','Helsinki']

export const aviapolisPrints=printSheet<AviapolisPrint>([2048,1536],cells,({c,at,text,way,trains,line,infoWall,numbers})=>{
  way('south','↑',['Tikkurilantie','Dickursbyvägen'])
  way('north','↑',['Aviabulevardi','Aviabulevarden'])
  way('lifts','↑',[],'lift')
  trains('trains')
  numbers([['one','1'],['two','2'],['B','B'],['C','C'],['D','D'],['E','E']])
  infoWall('wall','wallEnd',[['Aviapolis',500,84]])
  line('lineP',stopsP,'P')
  line('lineI',stopsI,'I')
  at('names','#e9ebee',()=>{
    c.fillStyle='#2f3437'
    for(let k=0;k<4;k++)text('Aviapolis',150+k*512,102,72)
  })
  at('tickets','#0b5aa8',w=>{
    c.fillStyle='#f3f6f8';c.fillRect(14,16,w-28,84)
    c.fillStyle='#0b5aa8'
    text('HSL',26,58,40,undefined,'bold');text('Liput · Biljetter',26,88,22,w-52)
    c.fillStyle='#0b1418';c.fillRect(24,122,w-48,170)
    c.fillStyle='#e8f1f7';c.fillRect(32,130,w-64,154)
    // Tickets by zone on the screen.
    for(const [k,ink] of ['#0b84c6','#64be14','#8c4799','#dc0451'].entries()){
      c.fillStyle=ink;c.beginPath();c.roundRect(42+k%2*74,166+Math.floor(k/2)*56,64,46,8);c.fill()
      c.fillStyle='white';text(['AB','BC','ABC','D'][k],52+k%2*74,196+Math.floor(k/2)*56,20,46,'bold')
    }
    c.fillStyle='#0b2d4d';text('Valitse vyöhykkeet',42,152,17)
    c.fillStyle='#101517';c.fillRect(140,320,60,70);c.fillRect(30,334,84,12)
    c.fillStyle='#f0f3f0';c.fillRect(150,330,40,24)
    c.fillStyle='#64be14';c.fillRect(60,410,106,40)
  })
  at('bin','#a7acae',(w,h)=>{
    c.fillStyle='#24282b';c.fillRect(18,26,w-36,34)
    c.fillStyle='#8b9194';for(const x of [0,w/2-1,w-3])c.fillRect(x,0,3,h)
    c.fillStyle='#3d4346';c.beginPath();c.arc(w/2,118,15,0,7);c.fill()
  })
  at('doors','#b9bec0',(w,h)=>{
    c.fillStyle='#7d8486';c.fillRect(w/2-1,0,3,h);c.fillRect(0,0,w,4)
    c.fillStyle='#d4d8d9';c.fillRect(8,6,20,h);c.fillRect(66,6,14,h)
  })
  // A cabinet has fine slats between grey posts, and at its ends two doors under an air grille.
  at('louvres','#3d4349',(w,h)=>{
    c.fillStyle='#1e2226';c.fillRect(0,8,w,h-14)
    c.fillStyle='#4d545b';for(let y=10;y<h-8;y+=7)c.fillRect(0,y,w,3)
    c.fillStyle='#434a50';for(let x=0;x<w;x+=70)c.fillRect(x-3,0,6,h)
  })
  at('panels','#434a50',(w,h)=>{
    c.fillStyle='#22262a';for(let y=12;y<42;y+=6)c.fillRect(8,y,w-16,3)
    c.fillRect(0,50,w,2);c.fillRect(w/2-1,50,2,h);c.fillRect(0,116,w,2);c.fillRect(0,182,w,2)
    c.fillStyle='#5a6269';c.fillRect(0,0,w,3);c.fillRect(0,0,3,h);c.fillRect(w-3,0,3,h)
    c.fillStyle='#b9bec0';c.fillRect(8,128,4,8);c.fillRect(w-12,164,4,8)
  })
  // Pierced steel below, and glass printed with fine lines above it.
  at('mesh','#3a3f41',(w,h)=>{
    c.fillStyle='#8d9496'
    for(let y=3;y<h;y+=9)for(let x=y%18<9?0:4;x<w;x+=9)c.fillRect(x,y,5,5)
    c.fillStyle='#55595a';for(let x=0;x<w;x+=128)c.fillRect(x,0,5,h)
  })
  at('frosted','#5d6b6c',(w,h)=>{
    for(let y=0;y<h;y+=6){
      c.fillStyle=`rgba(222,232,230,${(.15+.75*(y/h)**1.4).toFixed(3)})`
      c.fillRect(0,y,w,4)
    }
    c.fillStyle='#33383a';for(let x=0;x<w;x+=128)c.fillRect(x,0,5,h)
  })
})
