import {fitText} from '../platforms/wayfinding.js'
import {clock as timeOfDay} from '../../../core/route.js'
import {wideShow} from '../../../town/adverts/wide-show.js'
import {CanvasTexture,Group,Mesh,PlaneGeometry,RepeatWrapping,SRGBColorSpace,type Object3D} from 'three'
import {tapiolaId,tapiolaScreens} from '../../metro/tapiola/layout.js'
import {dropOffOnly,dwell,type Adjustments,type MetroRoute,type MetroService} from '../../../travel/metro/service.js'
import type {BusConnection,DepartureScreen,StreetPortal} from '../access/street-portal.js'
import {Batch,stationFrame,type Station,type Point} from '../platforms/frame.js'
import {complete,works} from '../../../core/works.js'
import {hang,Rods} from './overhead.js'
import {initialLevel} from '../../../render/levels.js'

/** On Ultra a clock and the next trains are in sight from everywhere on the long platforms of the east. */
const along:Record<string,readonly number[]>=initialLevel.passes===3?{
  '1000112':[26,74,110],'1000113':[8,50,92,122],'1000114':[26,74,122],
  '1000115':[20,68,116],'1000116':[24,72,110],'1000117':[66,98,134]}:{}

export function departures(route:MetroRoute,index:number,clock:number,changes?:Adjustments,count=2){
  let from=clock
  return Array.from({length:count},()=>{
    const {trip,depart,run}=route.next(index,from,changes)
    from=depart+.001
    return {
      line:trip.line,fi:trip.fi,sv:trip.sv,depart,dropOff:dropOffOnly(run,index),
      last:route.runs[run.order+1]?.trip.date!==trip.date,
      minutes:depart-clock<=dwell?0:Math.ceil((depart-clock)/60)
    }
  })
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

const clockShare=312/1024
function paint(c:CanvasRenderingContext2D,rows:ReturnType<typeof departures>,minute:number,platform:number){
  c.fillStyle='#10121b';c.fillRect(0,0,1024,256)
  c.fillStyle='#1b202b';c.fillRect(22,33,275,190)
  clockDial(c,164,128,79,minute)
  c.textAlign='left';c.textBaseline='middle'
  c.font='bold 34px Arial';c.fillStyle='#fff'
  c.fillText(String(platform),42,68)
  c.fillStyle='#075cb2';c.fillRect(329,32,678,192)
  for(const [i,row] of rows.entries()){
    const y=65+i*64
    const notices=row.dropOff?['Pääteasema','Slutstation']:row.last?['Viimeinen','Sista']:undefined
    c.fillStyle='#fff';c.font='bold 39px Arial';c.textAlign='left'
    fitText(c,row.fi+' / '+row.sv,342,y,notices?327:498)
    if(notices){
      c.font='bold 23px Arial'
      fitText(c,notices[0],687,y-13,151)
      fitText(c,notices[1],687,y+13,151)
    }
    c.textAlign='right';c.font='bold 40px Arial'
    fitText(c,row.minutes>=60?timeOfDay(row.depart):row.minutes+' min',993,y,142)
  }
}

type Rows=ReturnType<typeof departures>
function paintHall(c:CanvasRenderingContext2D,station:Station,next:{station:Station;track:number}[],rows:Rows,minute:number){
  c.fillStyle='#005ba3';c.fillRect(0,0,1024,576)
  c.fillStyle='#044e8e';c.fillRect(715,0,309,576)
  c.fillStyle='#e2f6ff';c.fillRect(710,0,5,576)
  c.textBaseline='middle'
  c.fillStyle='#f0faff';c.fillRect(547,13,143,53)
  c.textAlign='left';c.fillStyle='#003e72';c.font='bold 41px Arial'
  c.fillText(timeOfDay(minute*60),562,42)
  c.fillStyle='#fff';c.font='bold 32px Arial'
  fitText(c,station.fi+'   '+station.sv,13,40,509)
  c.font='23px Arial'
  c.fillText('Linja',13,86);c.fillText('Määränpää   Destination',161,86);c.fillText('Min',638,86)
  for(const [i,row] of rows.entries()){
    const top=108+i*117
    c.fillStyle='#b9e8ff';c.fillRect(0,top,710,2)
    c.fillStyle='#fff';c.font='bold 71px Arial'
    fitText(c,row.line,12,top+63,127)
    c.textAlign='right';fitText(c,String(row.minutes),687,top+63,112)
    c.textAlign='left';c.font='bold 47px Arial'
    fitText(c,row.fi,161,top+38,405)
    c.font='37px Arial'
    fitText(c,row.sv,161,top+84,405)
  }
  c.textAlign='center';c.font='bold 29px Arial'
  c.fillText('Seuraava asema',869,43)
  c.fillText('Nästa station',869,81)
  for(const [i,{station:s,track}] of next.entries()){
    const y=next.length===1?227:122+i*212
    c.fillStyle='#b9e8ff';c.fillRect(730,y,276,2)
    c.font='bold 27px Arial';fitText(c,'Laituri '+track+'   Plattform '+track,869,y+43,275)
    c.fillStyle='#fff';c.font='bold 35px Arial'
    fitText(c,s.fi,869,y+98,278)
    c.font='31px Arial';fitText(c,s.sv,869,y+147,278)
  }
}

function paintAmber(c:CanvasRenderingContext2D,rows:Rows,minute:number,swedish:boolean){
  c.fillStyle='#111114'
  c.fillRect(0,0,1024,576)
  c.textBaseline='middle'
  c.fillStyle='#ffc45c'
  c.textAlign='right';c.font='bold 54px monospace'
  c.fillText(timeOfDay(minute*60),943,64)
  for(const [i,row] of rows.entries()){
    const top=149+i*80
    c.fillStyle='#282220';c.fillRect(35,top,954,63)
    c.fillStyle='#ffb741';c.font='bold 58px monospace';c.textAlign='left'
    fitText(c,row.minutes<10?row.minutes+' min':timeOfDay(row.depart),53,top+34,230)
    fitText(c,swedish?row.sv:row.fi,320,top+34,650)
  }
}

function paintConnections(c:CanvasRenderingContext2D,links:readonly BusConnection[],minute:number){
  c.fillStyle='#087db5';c.fillRect(0,0,1024,576)
  c.fillStyle='#045486';c.fillRect(0,0,1024,72)
  c.fillStyle='#fff';c.font='bold 40px Arial';c.textBaseline='middle'
  c.textAlign='left';c.fillText('Bussit   Bussar',21,38)
  c.textAlign='right';c.fillText(timeOfDay(minute*60),1000,38)
  const columns=links.length<4?1:2,w=1024/columns
  const rows=Math.ceil(links.length/columns),h=504/Math.max(4,rows)
  if(columns===2)c.fillRect(510,72,4,504)
  for(const [i,[line,destination,stop]] of links.entries()){
    const row=i%rows,x=i<rows?0:w,y=72+row*h
    c.fillStyle=row%2?'#09699c':'#087db5';c.fillRect(x+2,y,w-4,h)
    c.textAlign='left';c.fillStyle='#fff';c.font='bold '+h*.55+'px Arial'
    fitText(c,line,x+15,y+h*.51,115)
    c.font='bold '+h*.4+'px Arial'
    fitText(c,destination,x+148,y+h*.3,w-165)
    c.fillStyle='#d5f7ff';c.font=h*.34+'px Arial'
    fitText(c,stop,x+148,y+h*.75,w-165)
  }
}

function paintDirection(c:CanvasRenderingContext2D,direction:0|1,rows:Rows,swedish:boolean){
  c.fillStyle='#0084c4'
  c.fillRect(0,0,768,1024)
  c.textBaseline='middle'
  c.textAlign='left'
  c.fillStyle='#fff'
  c.font='bold 59px Arial'
  const east=swedish?'Österut':'Itään',west=swedish?'Västerut':'Länteen'
  c.fillText('M  '+(direction+1),22,64)
  c.fillText(direction?west:east,197,64)
  c.textAlign='right'
  c.fillText('min',741,64)
  for(const [i,row] of rows.entries()){
    const top=128+i*178
    c.fillStyle='#b9e8ff';c.fillRect(18,top,732,4)
    c.fillStyle='#fff';c.font='bold 78px Arial'
    fitText(c,String(row.minutes),741,top+90,125)
    c.textAlign='left'
    fitText(c,row.line,22,top+90,135)
    c.font='bold 61px Arial'
    fitText(c,swedish?row.sv:row.fi,190,top+90,410)
    c.textAlign='right'
  }
}

interface Screen {canvas:HTMLCanvasElement;draw():CanvasRenderingContext2D;rest():void}
/** Every station has screens, and only those near the player hold a picture. */
function screenOf(width:number,height:number,scale:number):Screen{
  const canvas=document.createElement('canvas')
  let context:CanvasRenderingContext2D|undefined
  function rest(){
    canvas.width=canvas.height=0
    context=undefined
  }
  rest()
  return {canvas,rest,draw(){
    if(!context){
      canvas.width=width*scale
      canvas.height=height*scale
      context=canvas.getContext('2d')!
      context.scale(scale,scale)
    }
    return context
  }}
}

function monitor(group:Group,map:CanvasTexture,screen:Screen,[a,b,d]:Point,release:(()=>void)[],
    next:(clock:number,changes?:Adjustments)=>Rows,draw:(rows:Rows,minute:number,swedish:boolean)=>void,alternate=false,rods?:Rods){
  let lastTime=NaN,lastText=''
  group.visible=false
  // There is nothing to upload before the first drawing.
  Object.assign(map,{version:0})
  return {group,rods,update(eye:{x:number;y:number;z:number},clock:number,changes?:Adjustments){
    group.visible=Math.abs(eye.y-b)<14&&Math.hypot(eye.x-a,eye.z-d)<100
    if(!group.visible){
      if(lastText){
        lastText=''
        lastTime=NaN
        screen.rest()
      }
      return
    }
    const time=changes?.size||Number.isInteger(clock)?NaN:Math.floor(clock)
    if(time===lastTime)return
    lastTime=time
    const rows=next(clock,changes)
    const minute=Math.floor(clock/60)
    const swedish=alternate&&Math.floor(clock/8)%2!==0
    const key=minute+(swedish?'sv':'fi')+rows.map(r=>[r.line,r.fi,r.sv,r.last,r.dropOff,r.minutes,Math.floor(r.depart/60)].join('/')).join('|')
    if(key===lastText)return
    lastText=key
    draw(rows,minute,swedish)
    map.needsUpdate=true
  },dispose(){
    rods?.dispose()
    for(const free of release)free()
    map.dispose()
    group.removeFromParent();group.clear()
  }}
}

export type DepartureRoom=Pick<StreetPortal,'station'|'group'|'departureScreens'|'wideScreen'>

function wideBoard(room:DepartureRoom,{at,bearing,width,height}:NonNullable<DepartureRoom['wideScreen']>){
  let show:ReturnType<typeof wideShow>|undefined,panel:Mesh|undefined
  function dispose(){
    panel?.removeFromParent()
    panel?.geometry.dispose()
    show?.dispose()
    panel=show=undefined
  }
  return {dispose,update(eye:{x:number;y:number;z:number},clock:number){
    const [x,y,z]=at
    if(Math.abs(eye.y-y)>10||(eye.x-x)**2+(eye.z-z)**2>60**2){
      if(show)dispose()
      return
    }
    if(!show||!panel){
      show=wideShow({shape:height/width,fade:.5})
      panel=new Mesh(new PlaneGeometry(width,height),show.material)
      panel.position.set(...at)
      panel.rotation.y=-bearing
      room.group.add(panel)
      panel.updateMatrixWorld(true)
    }
    show.update(clock,0)
    panel.visible=show.ready
  }}
}

function hallBoard(service:MetroService,room:DepartureRoom,screen:DepartureScreen,quality:'light'|'high'){
  const {direction,connections,amber}=screen
  const calls=service.corridors.flat().flatMap(route=>{
    if(direction!==undefined&&route.id!==direction)return []
    const index=route.stations.findIndex(s=>s.id===room.station)
    return index<0?[]:[{route,index}]
  })
  if(!calls.length)return
  const station=calls[0].route.stations[calls[0].index]
  const next=calls.flatMap(({route,index})=>{
    const station=route.stations[index+1]
    return station?[{station,track:route.id+1}]:[]
  })
  const {at:[x,y,z],width,bearing}=screen
  const dx=Math.cos(bearing),dz=Math.sin(bearing)
  const world=([s,h,d]:Point):Point=>{
    const v=screen.wall?d+.077:d
    return [x+s*dx-v*dz,y+h,z+s*dz+v*dx]
  }
  const group=new Group()
  room.group.add(group)
  group.name=station.fi+(connections?' · buses':' · departures')
  const portrait=direction!==undefined&&!amber&&!screen.landscape
  const w=portrait?768:1024,h=portrait?1024:576
  const scale=quality==='high'?1:.5
  const picture=screenOf(w,h,scale),context=picture.draw
  const map=new CanvasTexture(picture.canvas)
  map.colorSpace=SRGBColorSpace
  const shell=new Batch(world),faces=new Batch(world,map),height=width*h/w
  shell.box(0,-.045,0,width+.09,height+.09,.15,0x211f20)
  for(const k of screen.wall?[1]:[-1,1]){
    const w=width*.5*k,v=k*.078
    faces.quad([-w,0,v],[w,0,v],[w,height,v],[-w,height,v],0xffffff)
  }
  const release=[shell.finish(group),faces.finish(group)]
  const rods=screen.wall?undefined:new Rods(group,world,[1,0],[-1,1].map(k=>({foot:[k*width*.34,height+.045,0],width:.039})),0x323234)
  if(connections)return monitor(group,map,picture,screen.at,release,()=>[],(_,minute)=>paintConnections(context(),connections,minute),false,rods)
  if(portrait)return monitor(group,map,picture,screen.at,release,
    (clock,changes)=>departures(calls[0].route,calls[0].index,clock,changes,5),
    (rows,_,sv)=>paintDirection(context(),direction,rows,sv),true,rods)
  const count=amber?5:4
  return monitor(group,map,picture,screen.at,release,
    (clock,changes)=>calls.flatMap(({route,index})=>departures(route,index,clock,changes,count))
      .filter(r=>!r.dropOff).sort((a,b)=>a.depart-b.depart).slice(0,count),
    (rows,minute,sv)=>amber?paintAmber(context(),rows,minute,sv):paintHall(context(),station,next,rows,minute),amber,rods)
}

function board(routes:MetroRoute[],index:number,quality:'light'|'high'){
  const route=routes[0],station=route.stations[index],deck=station.platforms
  const {length,world,half}=stationFrame(station)
  // Even ceiling bays carry the static exit and direction signs.
  const bays=Math.round(length/4),bay=2*Math.round((bays/2-1.5)/2)+1
  const x=(bay+.5)*length/bays
  const compact=station.id==='1000102'?{bays:[24.5,53,76],offset:13.45,width:2.98}:
    station.id==='1000110'?{bays:[31,66,97,128],offset:1.26,width:1.93}:
    station.id==='1000108'?{bays:[6,30,54,78],offset:1.52,width:2.53}:undefined
  const width=compact?.width??Math.min(3.38,deck?2*half(x)-1.5:half(x)-1.95)
  const z=deck?0:(route.id===0?1:-1)*(compact?.offset??half(x)-1.81-width/2)
  const group=new Group()
  group.name=station.fi+'/'+route.id
  const picture=screenOf(1024,256,quality==='high'?1:.5),context=picture.draw
  const map=new CanvasTexture(picture.canvas)
  map.colorSpace=SRGBColorSpace
  const shell=new Batch(world),faces=new Batch(world,map)
  map.wrapS=RepeatWrapping
  const height=(width-.14)/4+.1
  const mounts=station.id===tapiolaId?tapiolaScreens:compact?.bays??along[station.id]??[x]
  for(const at of mounts){
    shell.box(at,2.4,z,.19,height,width,0x141519)
    for(const k of [-1,1]){
      const u=at-k*.1,a=z-k*(width/2-.07),b=z+k*(width/2-.07)
      const start=k===(route.id===0?1:-1)?0:clockShare
      faces.quad([u,2.45,a],[u,2.45,b],[u,2.35+height,b],[u,2.35+height,a],0xffffff,undefined,start+1,1,0,start)
    }
  }
  const release=[shell.finish(group),faces.finish(group)]
  const rods=new Rods(group,world,[0,1],mounts.flatMap(at=>[-1,1].map(k=>
    ({foot:[at,2.4+height,z+k*(compact?width*.28:width/2-.47)],width:.05}))),0x767a80)
  return monitor(group,map,picture,world([x,2.85,z]),release,
    (clock,changes)=>routes.flatMap(r=>departures(r,index,clock,changes,3)).sort((a,b)=>a.depart-b.depart).slice(0,3),
    (rows,minute)=>paint(context(),rows,minute,route.id+1),false,rods)
}

/** `roots` hold the halls that the screens hang in, as far as they are built. */
export function createDisplays(service:MetroService,quality:'light'|'high',rooms:readonly DepartureRoom[]=[],roots:readonly Object3D[]=[]){
  const group=new Group()
  const boards=service.routes.flatMap(({id,stations})=>stations.flatMap((_,i)=>{
    const routes=service.corridors.map(pair=>pair[id])
    return routes.every(r=>r.stations[i].id===stations[i].id)?[board(routes,i,quality)]:routes.map(r=>board([r],i,quality))
  }))
  group.add(...boards.map(b=>b.group))
  const adverts:ReturnType<typeof wideBoard>[]=[]
  function furnish(rooms:readonly DepartureRoom[]){
    const start=boards.length
    for(const room of rooms)if(room.wideScreen)adverts.push(wideBoard(room,room.wideScreen))
    for(const room of rooms)for(const screen of room.departureScreens??[]){
      const hall=hallBoard(service,room,screen,quality)
      if(hall)boards.push(hall)
    }
    return boards.slice(start)
  }
  furnish(rooms)
  // A hall is searched once, as part of building it and before the graphics chip takes its shapes.
  const rods=boards.flatMap(b=>b.rods??[]),screens=new Set<Object3D>([group,...boards.map(b=>b.group)])
  const built=(room:Object3D)=>hang(room,rods,screens)
  for(const root of roots)complete(built(root))
  works.built.add(built)
  return {group,
    /** The screens of stations that were built later, and the halls that they hang in. */
    add(rooms:readonly DepartureRoom[],roots:readonly Object3D[]){
      for(const b of furnish(rooms)){
        screens.add(b.group)
        rods.push(...[b.rods??[]].flat())
      }
      for(const root of roots)complete(built(root))
    },
    update(eye:{x:number;y:number;z:number},clock:number,changes?:Adjustments){
    for(const b of boards)b.update(eye,clock,changes)
    for(const ad of adverts)ad.update(eye,clock)
  },dispose(){
    works.built.delete(built)
    for(const b of boards)b.dispose()
    for(const ad of adverts)ad.dispose()
    group.removeFromParent()
    group.clear()
  }}
}
