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

function paint(c:CanvasRenderingContext2D,rows:ReturnType<typeof departures>){
  c.fillStyle='#100f0c'
  c.fillRect(0,0,1024,256)
  c.fillStyle='#523618'
  c.fillRect(16,127,992,2)
  c.textBaseline='middle'
  for(const [i,row] of rows.entries()){
    const y=65+i*128
    c.fillStyle='#ffae35'
    c.fillRect(16,y-44,125,86)
    c.fillStyle='#21180d'
    c.font='bold 70px Arial'
    c.textAlign='center'
    c.fillText(row.line,78,y+2)
    c.textAlign='left'
    c.fillStyle='#ffbe50'
    c.font='bold 66px Arial'
    c.fillText(row.fi,164,y-22,row.last?365:572)
    c.font='45px Arial'
    c.fillStyle='#eda345'
    c.fillText(row.sv,166,y+31,row.last?365:572)
    if(row.last){
      c.fillStyle='#ffdc93'
      c.font='bold 43px Arial'
      c.fillText('Viimeinen',545,y-22,196)
      c.fillText('Sista',545,y+29)
    }
    c.textAlign='right'
    c.font='bold 90px Arial'
    c.fillStyle='#ffca60'
    c.fillText(String(row.minutes),912,y+4,165)
    c.font='42px Arial'
    c.fillText('min',1002,y+17)
  }
}

function board(route:MetroRoute,index:number,quality:'light'|'high'){
  const station=route.stations[index],deck=station.platforms
  const {length,world,half}=stationFrame(station)
  // Even ceiling bays carry the static exit and direction signs.
  const bays=Math.round(length/4),bay=2*Math.round((bays/2-1.5)/2)+1
  const x=(bay+.5)*length/bays
  // Keep the outer end over the walking strip. On narrow islands the
  // two boards share the same bay and must fit on their own half.
  // At REDI each track has a full deck under a 4.59 m skylight.
  const width=Math.min(3.38,deck?2*half(x)-1.5:half(x)-1.95)
  const z=deck?0:(route.id===0?1:-1)*(half(x)-1.81-width/2)
  const group=new Group(),canvas=document.createElement('canvas')
  group.name=station.fi+'/'+route.id
  canvas.width=quality==='high'?1024:512
  canvas.height=canvas.width/4
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/1024,canvas.width/1024)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const shell=new Batch(world),faces=new Batch(world,map)
  shell.box(x,2.4,z,.19,.91,width,0x293037)
  for(const k of [-1,1]){
    shell.box(x,3.31,z+k*(width/2-.47),.05,deck?1.28:.53,.05,0x767a80)
    const u=x-k*.1,a=z-k*(width/2-.07),b=z+k*(width/2-.07)
    faces.quad([u,2.45,a],[u,2.45,b],[u,3.26,b],[u,3.26,a],0xffffff)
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
    const key=rows.map(r=>[r.line,r.fi,r.sv,r.last,r.minutes].join('/')).join('|')
    if(key===lastText)return
    lastText=key
    paint(c,rows)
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
