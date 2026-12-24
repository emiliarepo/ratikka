import type {Timetable} from '../../travel/service.js'
import type {Platform} from './berths.js'

/** One train on a departure board. Times are game clock seconds. */
export interface Departure {
  line:string
  to:readonly [fi:string,sv:string]
  scheduled:number,expected:number
  track:string
  cancelled:boolean
}
/** The next trains from a platform, soonest first. Every station board reads its trains here. */
export type Departures=(platform:Platform,clock:number,count?:number)=>readonly Departure[]

/** Trains as the stored timetable runs them. */
export const timetabled=(table:Pick<Timetable,'next'>):Departures=>({calls,track},clock,count=1)=>
  calls.flatMap(({key,index,code,line,to,onward})=>table.next(key,index,clock,count,code).map(({scheduled,departure,run:{trip}})=>
    ({line:trip.name??line,to:onward&&trip.town||to,scheduled,expected:departure,track,cancelled:false})))
    .sort((a,b)=>a.expected-b.expected).slice(0,count)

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

/** Draw a platform's next train in a row of the station's picture. */
export function drawBoard(c:CanvasRenderingContext2D,y:number,{track:number,calls:[first]}:Platform,train:Departure|undefined){
  const {line,to:[fi,sv]}=train??first,track=train?.track??number,long=line.length>2,x=long?212:142
  c.fillStyle=navy;c.fillRect(0,y,WIDTH,ROW)
  c.fillStyle='#fff';c.fillRect(10,y+18,66,92)
  c.fillStyle=navy;c.textAlign='center';c.font='700 72px Arial';c.fillText(track,43,y+90,56)
  c.fillStyle=amber;c.font='700 '+(long?40:78)+'px Arial';c.fillText(line,long?144:108,y+(long?78:91),long?122:50)
  c.fillStyle='#fff';c.textAlign='left'
  c.font='600 45px Arial';c.fillText(fi,x,y+60,358-x)
  c.font='400 34px Arial';c.fillText(sv,x,y+102,358-x)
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

/** The next trains from all tracks of a station, on a screen at a way in. */
export const LINES=5,LIST=320
const HEAD=40,LINE=56
export function drawList(c:CanvasRenderingContext2D,y:number,trains:readonly Departure[]){
  c.fillStyle=navy;c.fillRect(0,y,WIDTH,LIST)
  c.fillStyle='#24407e';c.fillRect(0,y,WIDTH,HEAD)
  const text=(font:string,colour:string,words:string,x:number,y:number,width:number)=>{
    c.font=font+'px Arial';c.fillStyle=colour;c.fillText(words,x,y,width)
  }
  const titles=['Aika Tid','Juna Tåg','Määränpää Destination','Raide Spår']
  const columns=[[12,86],[106,78],[192,232],[440,62]] as const
  c.textAlign='left'
  columns.forEach(([x,width],i)=>{text('600 20','#cfe0f5',titles[i],x,y+27,width)})
  trains.slice(0,LINES).forEach((train,i)=>{
    const {time,struck}=status(train),top=y+HEAD+i*LINE,[[at],[line],[to,width],[track]]=columns
    if(i%2){c.fillStyle='#1b3268';c.fillRect(0,top,WIDTH,LINE)}
    if(struck){
      text('400 21','#fff',time,at,top+22,80)
      c.fillRect(at,top+14,Math.min(80,c.measureText(time).width),2)
      if(!train.cancelled)text('700 28',amber,timeOf(train.expected),at,top+48,86)
    }else text('700 30','#fff',time,at,top+39,86)
    text('700 '+(train.line.length>2?24:34),amber,train.line,line,top+39,78)
    text('600 28','#fff',train.to[0],to,top+27,width)
    if(train.cancelled)text('700 21',red,'Peruttu · Inställt',to,top+49,width)
    else text('400 21','#cfe0f5',train.to[1],to,top+49,width)
    text('700 34','#fff',train.track,track,top+40,62)
  })
}
/** The next trains from these platforms, soonest first. Several of them can be on one track and know the same train. */
export function listed(platforms:readonly Platform[],departures:Departures,clock:number){
  const trains=new Map<string,Departure>()
  for(const platform of platforms)for(const train of departures(platform,clock,LINES))
    trains.set([train.scheduled,train.line,train.to[0],train.track].join(),train)
  return [...trains.values()].sort((a,b)=>a.scheduled-b.scheduled).slice(0,LINES)
}

/** The large board of a station hall: its size in pixels, and how many trains it lists. */
export const HALL_LINE=44,HALL_WIDE=1024,HALL_TRAINS=6,HALL_HIGH=HALL_LINE*(HALL_TRAINS+1)
/** Draw the next trains of a whole station at the top of a picture. */
export function drawHallBoard(c:CanvasRenderingContext2D,trains:readonly Departure[]){
  function row(y:number,cells:readonly [string,string,string,string],colour:string){
    c.fillStyle=colour
    for(const [i,x] of [16,190,290,870].entries())c.fillText(cells[i],x,y,[160,92,560,140][i])
  }
  c.fillStyle='#0b1f45';c.fillRect(0,0,HALL_WIDE,HALL_HIGH)
  c.fillStyle='#123a7a';c.fillRect(0,0,HALL_WIDE,HALL_LINE)
  c.textAlign='left';c.font='600 25px Arial'
  row(31,['Aika · Tid','Juna','Määränpää · Destination','Raide · Spår'],'#cfe0f5')
  trains.slice(0,HALL_TRAINS).forEach((train,i)=>{
    const {struck,notes}=status(train),y=(i+1)*HALL_LINE+33
    c.font='600 31px Arial'
    row(y,[timeOf(train.scheduled),train.line,train.to.join(' · '),train.track],'#fff')
    if(!struck)return
    c.fillRect(16,y-11,84,3)
    c.fillStyle=train.cancelled?'#ff9a86':'#ffd25a'
    c.fillText(notes[0],train.cancelled?700:104,y,train.cancelled?150:84)
  })
}
