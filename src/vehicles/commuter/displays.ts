import type {Object3D} from 'three'
import type {TrainStock} from '../train-type.js'
import type {VehicleState} from '../artic/index.js'
import {gauge} from '../desk/dials.js'
import {screens,type Face,type Pen} from '../desk/screens.js'
import type {Desk} from '../desk/well.js'

const white='#e9ece8',grey='#8b9391',dim='#2a2f2e',black='#08090a',amber='#f0a62e',green='#6fd08c',red='#e0483a',blue='#0d2138',ivory='#e6e0c8'
/** What the displays show, rounded to what can be read. */
type Shown=ReturnType<typeof read>
function read({speed=0,limit=0,nextStop='',distance=0,doors=0,doorSide=0,traction=0,brake=0,clock=0,line=''}:VehicleState,cars:readonly number[],seconds:boolean){
  const kph=Math.round(Math.abs(speed)*3.6)
  return {kph,limit,nextStop,line,cars,metres:Math.round(distance),open:doors>0,doorSide,effort:Math.round(20*(traction-brake)),over:limit>0&&kph>limit,
    time:new Date(Math.floor(clock/(seconds?1:60))*(seconds?1e3:6e4)).toISOString().slice(11,seconds?19:16)}
}
/** One instrument: where its middle is on the panel, its size in metres and in points of the drawing, and what it shows. A `dial` has a chrome ring of this radius, in points. */
export interface Instrument {
  u:number;h:number;w:number;size:readonly [w:number,h:number]
  dial?:readonly (readonly [x:number,y:number,r:number])[]
  /** Keys around a screen: their colour, how many above and below, and how many beside it. */
  keys?:readonly [colour:number,across:number,beside:number]
  paint:(pen:Pen,shown:Shown)=>void
}
const state=({open,doorSide}:Shown)=>open?doorSide===1?'OVET OIKEA':'OVET VASEN':'AJO ETEEN'
/** The four cars from above, with the doors that are open. */
function train({rect,text,c}:Pen,{cars,open,doorSide}:Shown,x:number,y:number,w:number,names:string,ink=white,ground='#d7dedd'){
  const long=w/cars.length
  for(const [i,doors] of cars.entries()){
    c.fillStyle=ground
    c.beginPath()
    c.roundRect(x+i*long+2,y,long-4,56,8)
    c.fill()
    text(names[i],x+(i+.5)*long,y+36,24,ink,long,'center',600)
    for(let j=0;j<doors;j++)for(const side of [-1,1]){
      const on=open&&side===doorSide
      rect(x+(i+(j+.5)/doors)*long-(on?13:8),y+(side<0?-5:49),on?26:16,12,on?red:'#18834a')
    }
  }
}
const names=(cars:readonly number[])=>cars.length===2?'BA':'BCDA'

const sm2:readonly Instrument[]=[
  // The strip of signal lamps over the two dials of the pressure and the speed.
  {u:0,h:.248,w:.36,size:[480,44],dial:[],paint({rect,text},s){
    rect(0,0,480,44,black)
    for(const [i,label] of ['OVET','SEIS','AJO','JKV','MG','R'].entries()){
      const on=[s.open,s.effort<0,s.effort>0,s.over,false,false][i]
      rect(5+i*79,5,74,34,on?[amber,red,green,red,amber,ivory][i]:'#3a372f')
      text(label,42+i*79,30,21,on?black:'#a79f88',66,'center',600)
    }
  }},
  {u:-.082,h:.134,w:.165,size:[256,256],dial:[[128,128,118]],paint(pen,s){
    pen.rect(0,0,256,256,black)
    gauge(pen,[128,128,118],s.kph,150,'km/h',{digits:s.over?red:amber,steps:5})
  }},
  {u:.092,h:.134,w:.14,size:[208,208],dial:[[104,104,94]],paint(pen,s){
    pen.rect(0,0,208,208,black)
    gauge(pen,[104,104,94],5+.08*Math.min(0,s.effort),10,'bar')
  }}
]
const sm4:readonly Instrument[]=[
  {u:-.2,h:.135,w:.2,size:[368,264],keys:[0xd09a28,9,6],paint({rect,text},s){
    rect(0,0,368,264,blue)
    text('SEURAAVA',18,38,20,grey)
    text(s.time,350,38,24,white,150,'right')
    rect(18,52,332,1.5,'#3a5270')
    text(s.nextStop||'—',18,112,48,white,332,'left',600)
    text(s.metres+' m',18,176,48,amber,332)
    rect(18,196,332,50,s.open?'#7c4210':'#11493e')
    text(state(s),184,232,30,white,310,'center',600)
  }},
  {u:-.505,h:.135,w:.2,size:[368,264],keys:[0xd09a28,9,6],paint(pen,s){
    const {rect,text}=pen
    rect(0,0,368,264,blue)
    text('JUNAN TILA',18,38,20,grey)
    text('LINJA '+s.line,350,38,24,white,150,'right')
    rect(18,52,332,1.5,'#3a5270')
    train(pen,s,18,72,332,names(s.cars),black)
    text('JKV',18,182,20,grey)
    text(s.limit||'—',18,238,58,s.over?red:amber,120,'left',600)
    text(s.effort<0?'JARRU':s.effort>0?'VETO':'VAPAA',350,182,20,s.effort<0?amber:grey,150,'right')
    rect(170,200,180,26,'#1a324e')
    rect(260,200,90*s.effort/20,26,s.effort<0?amber:green)
    rect(259,194,2,38,grey)
  }},
  {u:.018,h:.135,w:.165,size:[256,256],dial:[[128,128,118]],paint(pen,s){
    pen.rect(0,0,256,256,'#101213')
    gauge(pen,[128,128,118],s.kph,260,'km/h',{digits:s.over?red:amber,steps:13})
  }},
  {u:.42,h:.198,w:.088,size:[128,128],dial:[[64,64,58]],paint(pen,s){
    pen.rect(0,0,128,128,black)
    gauge(pen,[64,64,58],5+.08*Math.min(0,s.effort),10,'bar')
  }},
  {u:.52,h:.198,w:.088,size:[128,128],dial:[[64,64,58]],paint(pen,s){
    pen.rect(0,0,128,128,black)
    gauge(pen,[64,64,58],.19*Math.max(0,-s.effort),10,'bar')
  }}
]
const sm5:readonly Instrument[]=[
  {u:-.66,h:.135,w:.21,size:[384,264],keys:[0x596065,10,6],paint({rect,text},s){
    rect(0,0,384,264,blue)
    text('SEURAAVA  /  NÄSTA',192,42,24,'#9dcbe7',350,'center')
    text(s.nextStop||'—',192,128,58,white,356,'center',600)
    text(s.metres+' m',192,222,64,amber,340,'center',600)
  }},
  {u:-.432,h:.17,w:.17,size:[312,176],keys:[0x596065,8,0],paint({rect,text},s){
    rect(0,0,312,176,'#16212a')
    text('LINJA   '+s.line,156,36,27,white,290,'center')
    text(s.time,156,94,58,green,290,'center',600)
    rect(16,110,280,1.5,'#3c4a52')
    text(s.nextStop||'—',156,152,34,white,284,'center')
  }},
  // A red readout between two columns of small keys.
  {u:-.27,h:.135,w:.074,size:[118,304],paint({rect,text},s){
    rect(0,0,118,304,black)
    for(const x of [5,97])for(let i=0;i<9;i++)rect(x,44+i*28,16,18,i%3?'#5d1c1a':'#8a2620')
    text('JKV',59,32,26,white,80,'center')
    rect(27,42,64,252,'#2a0d0c')
    text(s.limit||'—',59,86,40,s.over?white:'#ff5a40',60,'center',700)
    text(s.time.slice(0,5),59,116,21,'#ff5a40',58,'center')
    for(let i=0;i<10;i++)rect(33,130+i*16,52,10,9-i<Math.ceil(s.kph/20)?red:'#4d1a18')
  }},
  {u:-.095,h:.148,w:.165,size:[256,256],dial:[[128,128,118]],paint(pen,s){
    pen.rect(0,0,256,256,black)
    gauge(pen,[128,128,118],s.kph,200,'km/h',{digits:s.over?red:white,steps:10})
  }},
  {u:.107,h:.2,w:.088,size:[128,128],dial:[[64,64,58]],paint(pen,s){
    pen.rect(0,0,128,128,black)
    gauge(pen,[64,64,58],5+.08*Math.min(0,s.effort),10,'bar')
  }},
  {u:.207,h:.2,w:.088,size:[128,128],dial:[[64,64,58]],paint(pen,s){
    pen.rect(0,0,128,128,black)
    gauge(pen,[64,64,58],.19*Math.max(0,-s.effort),10,'bar')
  }},
  {u:.155,h:.098,w:.14,size:[224,144],paint({rect,text},s){
    rect(0,0,224,144,black)
    for(const [i,label] of ['V','J'].entries()){
      const on=Math.max(0,i?-s.effort:s.effort)/2
      text(label,56+i*112,28,24,white,50,'center')
      for(let j=0;j<10;j++)rect(22+i*112,128-j*10,68,7,j<on?i?amber:green:dim)
    }
  }},
  {u:-.135,h:.034,w:.15,size:[240,48],paint({rect,text},s){
    rect(0,0,240,48,black)
    text(state(s),120,36,32,s.open?amber:green,228,'center',600)
  }},
  {u:.45,h:.135,w:.22,size:[440,264],keys:[0x596065,10,6],paint(pen,s){
    const {rect,text}=pen
    rect(0,0,440,264,'#c7d4d7')
    text('JUNAN TILA',220,42,26,black,400,'center')
    train(pen,s,16,88,408,names(s.cars),black,'#edf6f5')
    text(s.open?s.doorSide===1?'OVET OIKEA':'OVET VASEN':'LUKITTU',220,222,44,s.open?'#a32a1c':black,400,'center',600)
  }}
]
const sm7:readonly Instrument[]=[
  {u:-.52,h:.135,w:.33,size:[600,264],keys:[0x53626f,12,7],paint({rect,text},s){
    rect(0,0,600,264,blue)
    text(s.line,24,74,68,green,110,'left',700)
    text(s.time,576,68,50,white,260,'right')
    rect(24,96,552,1.5,'#3a5270')
    text('SEURAAVA PYSÄKKI',24,128,22,grey)
    text(s.nextStop||'—',24,190,62,white,552,'left',600)
    text(s.metres+' m',24,244,44,amber)
  }},
  {u:-.128,h:.135,w:.2,size:[368,264],keys:[0x667582,8,7],paint({rect,text,ring},s){
    rect(0,0,368,264,blue)
    // A band of light for the speed. The amber mark follows the limit of the line.
    const angle=(kph:number)=>Math.PI*(.77+1.46*Math.min(200,kph)/200)
    for(let i=0;i<=50;i++)ring(184,142,i%5?108:104,angle(i*4)-.014,angle(i*4)+.014,i%5?10:18,i*4<=s.kph?'#5adcee':'#46607a')
    for(let i=0;i<=5;i++)text(i*40,184+82*Math.cos(angle(i*40)),149+82*Math.sin(angle(i*40)),18,grey,40,'center')
    if(s.limit)ring(184,142,108,angle(s.limit)-.035,angle(s.limit)+.035,26,amber)
    text(s.kph,184,166,76,s.over?red:white,130,'center',600)
    text('km/h',184,196,21,'#9ccde2',90,'center')
    text(s.limit||'—',184,244,36,amber,100,'center',600)
  }},
  {u:.135,h:.135,w:.2,size:[368,264],keys:[0x667582,8,7],paint({rect,text},s){
    rect(0,0,368,264,blue)
    rect(16,16,336,46,'#244965')
    text(s.time,184,51,32,white,300,'center')
    text(s.nextStop||'—',184,112,40,white,336,'center',600)
    text(s.metres+' m',184,172,52,amber,336,'center',600)
    rect(16,196,336,52,s.open?'#8f4e12':'#12574d')
    text(state(s),184,233,32,white,320,'center',600)
  }},
  {u:.5,h:.135,w:.31,size:[568,264],keys:[0x53626f,12,7],paint(pen,s){
    const {rect,text}=pen
    rect(0,0,568,264,blue)
    text('OVET',24,44,26,grey)
    text(s.effort<0?'JARRU':s.effort>0?'VETO':'VAPAA',544,44,26,s.effort<0?amber:grey,200,'right')
    train(pen,s,20,84,528,names(s.cars),black,'#b3c2ca')
    text(s.open?s.doorSide===1?'OIKEA AUKI':'VASEN AUKI':'KIINNI',24,226,44,s.open?amber:green,330,'left',600)
    text(s.limit||'—',544,226,54,s.over?red:white,120,'right',600)
  }}
]
export const instrumentsOf:Record<TrainStock,readonly Instrument[]>={sm2,sm4,sm5,sm7}

/** The screens and dials of a train, side by side in one drawing. `cars` has the doors on one side of each car. */
export function trainDisplays(parent:Object3D,desk:Pick<Desk,'place'|'lean'>,stock:TrainStock,cars:readonly number[]){
  const own=instrumentsOf[stock],faces:Face[]=[]
  let wide=0,high=0
  for(const {u,h,w,size:[across,up],dial} of own){
    const {at:[x,y,z],turn}=desk.place(u,h),{lean}=desk,lift=.0072
    faces.push({at:[x+lift*Math.sin(turn)*Math.cos(lean),y+lift*Math.sin(lean),z+lift*Math.cos(turn)*Math.cos(lean)],lean,turn,w,h:w*up/across,from:[wide,0,across,up],dial:!!dial})
    wide+=across+4
    high=Math.max(high,up)
  }
  const pen=screens(parent,faces,wide,high)
  return {
    refresh(vehicle:VehicleState){
      const shown=read(vehicle,cars,stock==='sm5')
      pen.show(JSON.stringify(shown),vehicle.night??0,()=>{
        for(const [i,{paint,size:[w,h]}] of own.entries()){
          pen.c.save()
          pen.c.translate(faces[i].from[0],0)
          pen.c.beginPath()
          pen.c.rect(0,0,w,h)
          pen.c.clip()
          paint(pen,shown)
          pen.c.restore()
        }
      })
    },
    copy:pen.copy,dispose:pen.dispose
  }
}
