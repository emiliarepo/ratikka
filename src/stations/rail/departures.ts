import type {Timetable} from '../../travel/service.js'
import type {Berth} from './berths.js'

/** One train on a departure board. Times are game clock seconds. */
export interface Departure {
  line:string
  to:readonly [fi:string,sv:string]
  scheduled:number,expected:number
  track:string
  cancelled:boolean
}
/** The next trains from a berth, soonest first. Every station board reads its trains here. */
export type Departures=(berth:Berth,clock:number,count?:number)=>readonly Departure[]

/** Trains as the stored timetable runs them. */
export const timetabled=(table:Pick<Timetable,'next'>):Departures=>({keys,index,line,to,track},clock,count=1)=>
  keys.flatMap(key=>table.next(key,index,clock,count)).sort((a,b)=>a.departure-b.departure).slice(0,count).map(({scheduled,departure})=>({line,to,scheduled,expected:departure,track,cancelled:false}))

export const ROW=128,WIDTH=512
const navy='#132758',amber='#ffd25a',red='#ff9a86'
export const timeOf=(clock:number)=>{
  const minutes=Math.floor((clock%86400+86400)%86400/60)
  return Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0')
}
/** What the right-hand side of a board says about a train. */
export function status({scheduled,expected,cancelled}:Departure){
  const time=timeOf(scheduled)
  if(cancelled)return {time,struck:true,notes:['Peruttu','Inställt']}
  return expected-scheduled<60?{time,struck:false,notes:[]}:{time,struck:true,notes:[timeOf(expected)]}
}

/** Draw a clock face, with hands when the time is given. */
export function drawDial(c:CanvasRenderingContext2D,x:number,y:number,clock?:number){
  c.fillStyle='#22282c';c.fillRect(x,y,ROW,ROW)
  c.translate(x+ROW/2,y+ROW/2)
  c.fillStyle='#f7f6ef';c.beginPath();c.arc(0,0,58,0,7);c.fill()
  c.fillStyle='#16191b'
  const hand=(turn:number,half:number,from:number,length:number)=>{
    c.save();c.rotate(turn*Math.PI*2);c.fillRect(-half,-from-length,half*2,length);c.restore()
  }
  for(let i=0;i<12;i++)hand(i/12,3,i%3?43:37,i%3?11:17)
  if(clock!==undefined){
    const minute=Math.floor(clock/60)
    hand(minute/720,4,-8,42)
    hand(minute/60,2.6,-8,58)
  }
  c.setTransform(1,0,0,1,0,0)
}

/** Draw a berth's next train in a row of the station's picture. */
export function drawBoard(c:CanvasRenderingContext2D,y:number,berth:Berth,train:Departure|undefined){
  const {line,to:[fi,sv],track}=train??berth
  c.fillStyle=navy;c.fillRect(0,y,WIDTH,ROW)
  c.fillStyle='#fff';c.fillRect(10,y+18,66,92)
  c.fillStyle=navy;c.textAlign='center';c.font='700 72px Arial';c.fillText(track,43,y+90,56)
  c.fillStyle=amber;c.font='700 78px Arial';c.fillText(line,108,y+91,50)
  c.fillStyle='#fff';c.textAlign='left'
  c.font='600 45px Arial';c.fillText(fi,142,y+60,216)
  c.font='400 34px Arial';c.fillText(sv,142,y+102,216)
  if(!train)return
  const {time,struck,notes}=status(train)
  c.textAlign='right'
  if(!struck){
    c.font='700 52px Arial';c.fillText(time,500,y+82,126)
    return
  }
  c.font='400 34px Arial';c.fillText(time,500,y+38,126)
  const width=Math.min(126,c.measureText(time).width)
  c.fillRect(500-width,y+25,width,3)
  c.fillStyle=train.cancelled?red:amber
  if(notes.length>1)notes.forEach((note,i)=>{c.font='700 32px Arial';c.fillText(note,500,y+76+i*36,126)})
  else{c.font='700 50px Arial';c.fillText(notes[0],500,y+96,126)}
}
