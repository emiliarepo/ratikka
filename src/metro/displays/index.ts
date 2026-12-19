import {fitText} from '../stations/wayfinding.js'
import {CanvasTexture,Group,SRGBColorSpace} from 'three'
import {dwell,type Adjustments,type MetroRoute,type MetroService} from '../service.js'
import {Batch,stationFrame} from '../stations/frame.js'

export function departures(route:MetroRoute,index:number,clock:number,changes?:Adjustments){
  const first=route.next(index,clock,changes)
  const second=route.next(index,first.depart+.001,changes)
  return [first,second].map(({trip,depart,run})=>({
    line:trip.line,fi:trip.fi,sv:trip.sv,depart,
    last:route.runs[run.order+1]?.trip.date!==trip.date,
    minutes:depart-clock<=dwell?0:Math.ceil((depart-clock)/60)
  }))
}

export function clockDial(c:CanvasRenderingContext2D,x:number,y:number,r:number,minute:number){
  const unit=r/100
  c.fillStyle='#f7fbff'
  c.beginPath()
  c.arc(x,y,r,0,2*Math.PI)
  c.fill()
  c.strokeStyle='#122235'
  c.lineCap='round'
  function hand(angle:number,start:number,end:number,width:number){
    const dx=Math.sin(angle)*unit,dy=-Math.cos(angle)*unit
    c.beginPath()
    c.lineWidth=width*unit
    c.moveTo(x+dx*start,y+dy*start)
    c.lineTo(x+dx*end,y+dy*end)
    c.stroke()
  }
  for(let i=0;i<60;i++)hand(i*Math.PI/30,i%5?89:77,94,i%5?2:6)
  hand(minute*Math.PI/360,-10,52,10)
  hand(minute*Math.PI/30,-13,72,6)
}

function paint(c:CanvasRenderingContext2D,rows:ReturnType<typeof departures>,minute:number){
  c.fillStyle='#111820'
  c.fillRect(0,0,1024,256)
  clockDial(c,124,128,100,minute)
  c.textBaseline='middle'
  for(const [i,row] of rows.entries()){
    const y=68+i*119
    c.fillStyle=i?'#174b85':'#145797'
    c.fillRect(250,y-58,766,116)
    c.fillStyle='#f5fbff'
    c.textAlign='left'
    c.font='bold 54px Arial'
    fitText(c,row.line,267,y,94)
    fitText(c,row.fi,368,y-20,row.last?250:422)
    c.font='38px Arial'
    c.fillStyle='#d2eaff'
    fitText(c,row.sv,368,y+28,row.last?250:422)
    if(row.last){
      c.font='bold 32px Arial'
      fitText(c,'Viimeinen',630,y-21,148)
      c.fillText('Sista',630,y+22)
    }
    c.textAlign='right'
    c.font='bold 68px Arial'
    c.fillStyle='#fff'
    fitText(c,String(row.minutes),912,y+2,112)
    c.font='36px Arial'
    c.fillText('min',991,y+11)
  }
}

function board(route:MetroRoute,index:number,quality:'light'|'high'){
  const station=route.stations[index],deck=station.platforms
  const {length,world,half}=stationFrame(station)
  // Even ceiling bays carry the static exit and direction signs.
  const bays=Math.round(length/4),bay=2*Math.round((bays/2-1.5)/2)+1
  const x=(bay+.5)*length/bays
  const compact=station.id==='1000110'?{bays:[31,66,97,128],offset:1.26,width:1.93,roof:3.46}:
    station.id==='1000108'?{bays:[6,30,54,78],offset:1.52,width:2.53,roof:3.42}:undefined
  const width=compact?.width??Math.min(3.38,deck?2*half(x)-1.5:half(x)-1.95)
  const z=deck?0:(route.id===0?1:-1)*(compact?.offset??half(x)-1.81-width/2)
  const group=new Group(),canvas=document.createElement('canvas')
  group.name=station.fi+'/'+route.id
  canvas.width=quality==='high'?1024:512
  canvas.height=canvas.width/4
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/1024,canvas.width/1024)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const shell=new Batch(world),faces=new Batch(world,map)
  const height=(width-.14)/4+.1
  const roof=compact?.roof??(deck?4.59:3.84)
  for(const at of compact?.bays??[x]){
    shell.box(at,2.4,z,.19,height,width,0x293037)
    for(const k of [-1,1]){
      const hanger=z+k*(compact?width*.28:width/2-.47)
      shell.box(at,2.4+height,hanger,.05,roof-2.4-height,.05,0x767a80)
      const u=at-k*.1,a=z-k*(width/2-.07),b=z+k*(width/2-.07)
      faces.quad([u,2.45,a],[u,2.45,b],[u,2.35+height,b],[u,2.35+height,a],0xffffff)
    }
  }
  const release=[shell.finish(group),faces.finish(group)]
  const [a,b,d]=world([x,2.85,z])
  let lastTime=NaN,lastText=''
  group.visible=false
  return {group,update(eye:{x:number;y:number;z:number},clock:number,changes?:Adjustments){
    group.visible=Math.abs(eye.y-b)<14&&Math.hypot(eye.x-a,eye.z-d)<100
    if(!group.visible)return
    // Unmodified services only change on whole seconds. A handoff can
    // change the next departure by a fraction of a second.
    const time=changes?.size?NaN:Math.ceil(clock)
    if(time===lastTime)return
    lastTime=time
    const rows=departures(route,index,clock,changes)
    const minute=Math.floor(clock/60)
    const key=minute+rows.map(r=>[r.line,r.fi,r.sv,r.last,r.minutes].join('/')).join('|')
    if(key===lastText)return
    lastText=key
    paint(c,rows,minute)
    map.needsUpdate=true
  },dispose(){
    for(const free of release)free()
    map.dispose()
    group.clear()
  }}
}

export function createDisplays(service:MetroService,quality:'light'|'high'){
  const group=new Group()
  const boards=service.routes.flatMap(route=>route.stations.map((_,i)=>board(route,i,quality)))
  group.add(...boards.map(b=>b.group))
  return {group,update(eye:{x:number;y:number;z:number},clock:number,changes?:Adjustments){
    for(const b of boards)b.update(eye,clock,changes)
  },dispose(){
    for(const b of boards)b.dispose()
    group.removeFromParent()
    group.clear()
  }}
}
