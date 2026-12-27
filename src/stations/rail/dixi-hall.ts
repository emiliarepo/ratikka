import {initialLevel} from '../../render/levels.js'
import {BufferAttribute,CanvasTexture,MeshBasicMaterial,SRGBColorSpace,type Group} from 'three'
import {Batch,group,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {Batch as Panels} from '../parts/platforms/frame.js'
import {signSymbol,type SignSymbol} from '../parts/platforms/symbols.js'
import {adverts} from '../parts/adverts/index.js'
import {shopRooms,type ShopRoom,type Trade} from '../parts/passage/shops.js'
import type {Work} from '../../core/works.js'
import type {Berth} from './berths.js'
import {FIRST,westWell} from './dixi-ways.js'
import type {Tiles,TileSheets} from './passages.js'
import {layBricks} from './platform-bricks.js'
import {HALL_HIGH,HALL_TRAINS,HALL_WIDE,drawHallBoard,type Departures} from './departures.js'
import {printSheet,type Cell} from './print-sheet.js'
import {glowing,type StationBatch} from './station-batch.js'

type Flat=readonly [r:number,s:number]
type Face='east'|'west'|'south'|'north'
const slat=0x1c1c1d,black=0x232425,wood=0x9a6234,steel=0x9ba3a6,yellow=0xf2dc3c,ceiling=0x37332f

/** The shops and the information wall stand in two rows south of the lifts. Wide ways lead round them to the platforms. */
const SOUTH=-7.6,NORTH=-2.4,HIGH=3.3
export const dixiIslands=[{r:[-18.8,-7.4],info:-18.8},{r:[.2,11.2],info:.2}] as const
/** The posts of the hall reach this height over its floor, where the ribbed ceilings begin. */
const RIBS=5.35

// Trades, names and colours are ours. The real shops change, and their names are trademarks.
const shops:readonly [string,Trade,number,number,number,boolean][]=[
  ['Makea Hetki','kiosk',0xd8407a,-17.4,-12.6,false],['Kahvila Kolmonen','cafe',0x5a4032,-12.4,-7.5,true],
  ['Vaihtopulla','bakery',0xb0702f,1.6,6.3,false],['Viimeinen Vagon-eväs','grocer',0x3f7d3a,6.5,11.1,true]
]

const cells={
  platforms:[0,0,1200,190],east:[0,200,1200,190],west:[0,400,1200,190],maps:[0,600,1200,330],
  green:[1210,0,200,240],blue:[1210,250,200,240]
} as const satisfies Record<string,Cell>
const sheet=printSheet([1420,940],cells,({c,at,text})=>{
  type Way=readonly [icons:readonly SignSymbol[],fi:string,sv:string]
  const sign=(name:'platforms'|'east'|'west',ways:readonly Way[])=>at(name,'#1c3fc0',w=>{
    const wide=w/ways.length
    ways.forEach(([icons,fi,sv],i)=>{
      const x=i*wide
      icons.forEach((icon,k)=>signSymbol(c,icon,x+18+k*100,48,94))
      const from=x+30+icons.length*100
      c.fillStyle='white'
      if(i)c.fillRect(x-2,24,4,142)
      text(fi,from,88,56,wide+x-from-14,'bold')
      text(sv,from,148,46,wide+x-from-14)
    })
  })
  sign('platforms',[[['↑','rail'],'Raiteet 2–6','Spår 2–6'],[['↑'],'Jokiniemi','Ånäs']])
  sign('east',[[['↑'],'Jokiniemi','Ånäs'],[['↑','rail'],'Raide 6','Spår 6']])
  sign('west',[[['↑','bus','taxi'],'Ratatie','Banvägen'],[['↑','rail'],'Raide 1','Spår 1']])
  at('maps','#1f63a8',(w,h)=>{
    const wide=(w-24)/5
    for(let k=0;k<5;k++){
      const x=16+k*wide,l=wide-16
      c.fillStyle='#36b0c9';c.fillRect(x,12,l,34)
      c.fillStyle='white';text(['Verkko','Linjat','Tikkurila','Bussit','Vyöhykkeet'][k],x+10,38,24,l-20,'bold')
      c.fillStyle=k===3?'#f6f7f2':'#dfeef0';c.fillRect(x,50,l,h-66)
      if(k===3){
        c.fillStyle='#54707c'
        for(let j=0;j<15;j++){c.fillRect(x+12,64+j*16,22,7);c.fillRect(x+46,64+j*16,60+(j*37)%90,7)}
        continue
      }
      c.fillStyle=k===2?'#e7dfcd':'#dcebc9';c.fillRect(x+6,56,l-12,170)
      c.lineWidth=k===2?9:5
      for(const [ink,line] of [['#8c4799',[20,250,70,190,110,120,130,60]],['#8c4799',[20,250,45,150,110,120,200,90]],['#e8731f',[10,220,90,232,205,200]],['#2c7cc4',[40,90,95,150,190,240]]] as const){
        c.strokeStyle=k===2?'#fbfaf5':ink
        c.beginPath();c.moveTo(x+line[0],50+line[1]-30)
        for(let j=2;j<line.length;j+=2)c.lineTo(x+line[j],50+line[j+1]-30)
        c.stroke()
      }
      c.fillStyle='#d2343c';c.beginPath();c.arc(x+110,140,8,0,7);c.fill()
    }
  })
  for(const [name,ground,head] of [['green','#eef6ef','Junaliput'],['blue','#e9f2fb','Matkaliput']] as const)at(name,ground,w=>{
    c.fillStyle=name==='green'?'#1c7a45':'#1762ad';c.fillRect(0,0,w,54)
    c.fillStyle='white';text(head,14,38,32,w-28,'bold')
    c.fillStyle=name==='green'?'#1c7a45':'#1762ad'
    for(let j=0;j<4;j++)c.fillRect(16,72+j*42,w-32,30)
  })
})

/** The yellow track numbers, as strokes in a box one wide and two high. */
const digits:Record<string,readonly (readonly [number,number])[]>={
  2:[[.02,1.55],[.12,1.82],[.35,1.98],[.65,1.98],[.9,1.8],[.98,1.5],[.88,1.18],[.02,.02],[1,.02]],
  3:[[.02,1.6],[.15,1.86],[.4,1.98],[.7,1.94],[.93,1.72],[.93,1.4],[.72,1.14],[.42,1.07],[.75,1],[.98,.75],[.98,.4],[.78,.1],[.45,.02],[.15,.12],[.01,.4]],
  4:[[.76,.02],[.76,1.98],[.02,.62],[1.04,.62]],
  5:[[.92,1.98],[.18,1.98],[.08,1.1],[.35,1.25],[.68,1.2],[.94,.95],[.98,.6],[.85,.22],[.55,.02],[.22,.06],[.02,.3]],
  6:[[.85,1.98],[.45,1.5],[.12,.95],[.02,.55],[.15,.18],[.45,.02],[.78,.12],[.98,.42],[.95,.8],[.7,1.08],[.38,1.08],[.12,.85]]
}

/** What stands and hangs in the hall over the tracks at Tikkurila, from the photographs in docs/ring-stations.md. */
export function* dixiHall(p:LinePose,floor:number,half:number,m:StationBatch,root:Group,berths:readonly Berth[]):Work<{update:(near:boolean,clock:number,departures?:Departures)=>void,dispose:()=>void}>{
  const details=group('Tikkurilan asemahalli'),print=new Batch(),uv:number[]=[],screens=new Batch(),screenUv:number[]=[]
  const base=p.y+floor
  /** The corners of an upright panel, from the lower left as people see it. */
  function corners(face:Face,r:number,s:number,h:number,w:number,t:number):[Point,Point,Point,Point]{
    const across=face==='south'?1:face==='north'?-1:0,along=face==='east'?1:face==='west'?-1:0
    const at=(u:number,v:number)=>xyz(p,r+across*u*w/2,floor+h+v*t/2,s+along*u*w/2)
    return [at(-1,-1),at(1,-1),at(1,1),at(-1,1)]
  }
  function show(name:keyof typeof cells,face:Face,r:number,s:number,h:number,w:number,t:number){
    print.quad(...corners(face,r,s,h,w,t),0xffffff)
    for(const corner of sheet.printed(name))uv.push(...corner)
  }

  // Dark ribs run the whole length of the hall under both ceilings.
  for(const side of [-1,1]){
    for(let k=0;k<30;k++)m.axis(p,0,floor+RIBS-.07,side*(2.72+k*.157),2*half,.13,.05,ceiling)
    for(let r=-half+3.3;r<half;r+=6.6)m.axis(p,r,floor+RIBS-.02,side*5,.16,.1,4.6,black)
  }

  yield

  /** A number of thin yellow tube, which can be read from both sides. */
  function number(n:string,r:number,s:number,h:number,across:boolean){
    const place=([u,v]:readonly [number,number])=>xyz(p,r+(across?0:u*.72-.36),floor+h+v*.72,s+(across?.36-u*.72:0))
    digits[n].slice(1).forEach((b,i)=>m.beam(place(digits[n][i]),place(b),.075,.075,yellow))
    m.axis(p,r,(floor+h+floor+RIBS)/2+.7,s,.03,RIBS-h-1.4,.03,black)
  }

  const posters=adverts(q=>q,'2')
  const art=new Panels(q=>q),rooms=shopRooms(base,HIGH,!initialLevel.compact,2.45,slat)
  const plan=([r,s]:Flat):[number,number]=>{const [x,,z]=xyz(p,r,0,s);return [x,z]}
  for(const {r:[a,b],info} of dixiIslands){
    // People walk round the whole row.
    const mid=(a+b)/2,wide=NORTH-SOUTH
    m.solid.axis(p,mid,floor+HIGH+.02,(SOUTH+NORTH)/2,b-a+.1,.12,wide+.1,slat)
    m.solid.axis(p,info+.6,floor+HIGH/2,(SOUTH+NORTH)/2,1.2,HIGH,wide,slat)
    for(let s=SOUTH+.06;s<NORTH;s+=.12)m.axis(p,info-.02,floor+HIGH/2,s,.05,HIGH,.05,black)
    // Slats of wood stand beside the maps.
    for(let h=.12;h<2.3;h+=.12)m.axis(p,info-.05,floor+h,NORTH-.55,.06,.06,1.05,wood)
    m.axis(p,info-.07,floor+1.42,-5.35,.08,1.32,4.24,0x1f63a8)
    show('maps','west',info-.12,-5.35,1.42,4.14,1.14)
    // Two screens list the next trains.
    for(const [i,s] of [[0,-6.25],[1,-3.75]] as const){
      const w=2.3,t=w*HALL_HIGH/HALL_WIDE
      m.axis(p,info-.08,floor+2.68,s,.12,t+.1,w+.1,0x0b0c0d)
      screens.quad(...corners('west',info-.15,s,2.68,w,t),0xffffff)
      const y=1-i*.5
      screenUv.push(0,y-.5,1,y-.5,1,y,0,y)
    }
    m.lamp(xyz(p,info-1.4,floor+3,-5),8,40)
  }
  for(const [name,trade,tone,a,b,corner] of shops){
    const front:Flat[]=corner?[[a,NORTH],[b,NORTH],[b,SOUTH],[a+1,SOUTH]]:[[a,NORTH],[b,NORTH]],
      back:Flat[]=corner?[[a,SOUTH]]:[[b,SOUTH],[a,SOUTH]]
    const room:ShopRoom={name,trade,tone,front:front.map(plan),back:back.map(plan)}
    rooms.add(room)
    m.lamp(xyz(p,(a+b)/2,floor+2.9,NORTH+1),7,34)
    // Lit posters hang on the closed wall towards the southern glass.
    if(!corner)for(const u of [.2,.5,.8]){
      const at=a+(b-a)*u,wide=1.16
      m.axis(p,at,floor+1.55,SOUTH-.07,wide+.14,wide*1.5+.14,.07,black)
      posters.frame(xyz(p,at-wide/2,floor+1.55-wide*.75,SOUTH-.12),xyz(p,at+wide/2,floor+1.55-wide*.75,SOUTH-.12),wide*1.5)
    }
    // Black slats close the row above the glass and behind the shops.
    const slats=(from:number,to:number,s:number,low:number)=>{
      m.axis(p,(from+to)/2,floor+(low+HIGH)/2,s,to-from,HIGH-low,.03,slat)
      for(let r=from;r<=to;r+=.12)m.axis(p,r,floor+(low+HIGH)/2,s+Math.sign(s-SOUTH-1)*.03,.05,HIGH-low,.05,black)
    }
    slats(a-.1,b+.1,NORTH+.09,2.95)
    if(corner){
      slats(a-.1,a+1,SOUTH-.09,0)
      slats(a+1,b+.1,SOUTH-.09,2.95)
      m.axis(p,b+.09,floor+(2.95+HIGH)/2,(SOUTH+NORTH)/2,.03,HIGH-2.95,NORTH-SOUTH+.2,slat)
    }else slats(a-.1,b+.1,SOUTH-.03,0)
  }
  yield
  const [first,second]=dixiIslands
  for(const [n,r,s,across] of [['3',first.info-.3,NORTH+.1,true],['2',first.info-.3,SOUTH-.1,true],['4',second.info-.3,NORTH+.1,true],
    ['5',second.info-.3,SOUTH-.1,true],['6',11.7,NORTH+.6,true]] as const)number(n,r,s,3.05,across)

  // Blue signs hang across the hall, for people from the west and from the east.
  for(const [r,west,east] of [[-23.4,'platforms','west'],[-5.6,'platforms','west'],[13,'east','west'],[27,'east','west']] as const){
    const w=4.7,t=w*190/1200,h=4.35
    m.axis(p,r,floor+h,2.2,.1,t+.05,w+.05,0x18348f)
    show(west,'west',r-.06,2.2,h,w,t)
    show(east,'east',r+.06,2.2,h,w,t)
    for(const e of [-1.9,1.9])m.axis(p,r,floor+(h+t/2+RIBS+.4)/2,2.2+e,.04,RIBS+.4-h-t/2,.04,black)
  }

  // Ticket machines by the north wall: green ones for the trains, blue ones for the whole region.
  for(const [i,r] of [-35.4,-34.2,-33,-31.2,-30].entries()){
    const name=i<3?'green':'blue',tone=i<3?0x1c7a45:0x1762ad,s=12.35
    m.solid.axis(p,r,floor+.95,s,.84,1.9,.62,tone)
    m.axis(p,r,floor+1.95,s,.88,.1,.66,0xdfe4e4)
    m.axis(p,r,floor+.72,s-.33,.5,.14,.05,0x15191a)
    show(name,'south',r,s-.33,1.35,.56,.67)
  }
  // Benches of wood along the glass.
  for(const [r,s] of [[-15,12.3],[-10.5,12.3],[1.5,12.3],[6,12.3],[-14,-12.3],[5,-12.3]] as const)m.solid.whole(()=>{
    for(let k=0;k<4;k++)m.solid.axis(p,r,floor+.45,s-.2+k*.13,3,.05,.11,wood)
    for(let k=0;k<3;k++)m.solid.axis(p,r,floor+.62+k*.13,s+Math.sign(s)*.27,3,.1,.04,wood)
    for(const e of [-1.2,1.2])m.solid.axis(p,r+e,floor+.22,s,.08,.44,.5,steel)
  })
  // Lamps shine in pairs from the steel arches. They light the floor between the two strips as well.
  for(let r=-half+4.9;r<half;r+=9.9)m.lamps.push([...xyz(p,r,floor+6,0),17,230,1,.9,.74])
  for(let r=-half+4.9;r<half;r+=9.9)for(const s of [-2.1,2.1]){
    for(const e of [-.35,.35])m.glow.axis(p,r+e,floor+6.3,s,.3,.12,.3,glowing)
  }

  yield
  // Inside Dixi pale walls stand beside the escalators, under panels of yellow perforated steel.
  const landing=FIRST-p.y,west=-48.1
  function gold(from:number,to:number,low:number,high:number,at:number,facing:'east'|'west'){
    const out=facing==='east'?.05:-.05
    m.axis(p,at,(low+high)/2,(from+to)/2,.08,high-low,to-from,0xb98d1e)
    for(let s=from+.15;s<to;s+=.3)m.axis(p,at+out,(low+high)/2,s,.05,high-low,.07,0xe0b63a)
    for(let h=low;h<=high;h+=(high-low)/2)m.axis(p,at+out*1.3,h,(from+to)/2,.06,.06,to-from,0x8a6816)
  }
  for(const s of [westWell.s[0]-.06,westWell.s[1]+.06])m.axis(p,(westWell.r[1]-36.5)/2,(landing+floor)/2,s,westWell.r[1]+36.5,floor-landing,.1,0xc9cbcf)
  gold(-12.4,westWell.s[0]-.1,landing+2.7,floor-.05,-36.6,'west')
  gold(westWell.s[1]+.1,13.2,landing+2.7,floor-.05,-36.6,'west')
  m.axis(p,west,landing+1.35,4,.1,2.7,33,0xc4c6ca)
  gold(-12.4,20.5,landing+2.7,floor+3.4,west,'east')
  m.axis(p,west+.2,landing-.1,4,.9,.2,33,0xc1bdb5)
  for(const s of [-9.5,-7,2.2,4.7,12,14.5]){
    const wide=1.16
    m.axis(p,west+.09,landing+1.5,s,.07,wide*1.5+.14,wide+.14,black)
    posters.frame(xyz(p,west+.14,landing+1.5-wide*.75,s-wide/2),xyz(p,west+.14,landing+1.5-wide*.75,s+wide/2),wide*1.5)
  }
  for(let s=-9;s<20;s+=7)m.axis(p,-44.5,floor-.95,s,3,.05,.16,glowing)

  yield
  const board=document.createElement('canvas')
  board.width=HALL_WIDE;board.height=HALL_HIGH*2
  const map=new CanvasTexture(board)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  const lit=new MeshBasicMaterial({map}),printed=sheet.material()
  const release=[rooms.solid(art,details),art.finish(details)]
  yield
  release.push(rooms.finish(details))
  yield
  print.add(details,printed,'Tikkurilan kyltit')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  screens.add(details,lit,'Tikkurilan näytöt')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(screenUv),2))
  const paper=posters.finishing(details)
  let hung=paper.next()
  for(;!hung.done;hung=paper.next())yield
  release.push(hung.value)
  root.add(details)
  let minute=-1,source:Departures|undefined
  return {
    update(near:boolean,clock:number,departures?:Departures){
      details.visible=near
      const now=Math.floor(clock/60)
      if(!near||now===minute&&departures===source)return
      minute=now;source=departures
      const known=new Set<string>(),trains=berths.flatMap(berth=>departures?.(berth,clock,3)??[]).sort((a,b)=>a.scheduled-b.scheduled)
        .filter(t=>{const key=[t.scheduled,t.line,t.to[0],t.track].join();return !known.has(key)&&!!known.add(key)})
      const c=board.getContext('2d')
      if(!c)return
      for(const part of [0,1]){
        c.save()
        c.translate(0,part*HALL_HIGH)
        drawHallBoard(c,trains.slice(part*HALL_TRAINS))
        c.restore()
      }
      map.needsUpdate=true
    },
    dispose(){
      for(const free of release)free()
      for(const item of [printed.map,printed,map,lit])item?.dispose()
    }
  }
}

const brick=(rows:readonly string[],joint:string):Tiles=>({size:[.21,.105],joint,rows,grain:22})
const grey=brick(['#a39e96','#99948c','#a8a39b'],'#837e77'),red=brick(['#80605a','#785751','#8a6961'],'#665049')
/** Grey stones beside the tracks and red ones behind them. Narrow sheets follow the slight ridge of a platform. */
const rows=[[.95,2,grey],...[2,3,4,5,6].map(d=>[d,d+1,red] as const)] as const
/** The middle of each platform across the tracks, and how far from it the sides at the tracks are. */
const middles:readonly {ids:readonly string[],r:number,out:number}[]=[
  {ids:['w395613886'],r:-38.6,out:2},{ids:['w91325243'],r:-21.6,out:3},
  {ids:['w479885611','w462157300'],r:-3.7,out:2.2},{ids:['w479885609'],r:12,out:2.4}
]
export function* dixiPaving(p:LinePose,decks:readonly {ids:readonly string[],points:readonly Point[]}[],
  height:(x:number,z:number)=>number|undefined,m:Batch,sheets:TileSheets):Work<void>{
  for(const {ids,r,out} of middles)for(const {points} of decks.filter(d=>d.ids.some(id=>ids.includes(id)))){
    yield
    const flat=(s:number):[number,number]=>{const [x,,z]=xyz(p,r,0,s);return [x,z]}
    yield* layBricks({decks:ids,axis:[flat(-200),flat(230)],out,rows},[points],height,[],m,sheets)
  }
}
