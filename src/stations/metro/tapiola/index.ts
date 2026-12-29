import {complete} from '../../../core/works.js'
import {platformLightSteps} from '../../parts/platforms/illumination.js'
import {plazaFront} from './plaza.js'
import {eastHallFront,eastPassage,liftOutline,publicPlan,publicDoors,publicLifts,outside,fareLines} from './public-plan.js'
import {ainoaFloor,ainoaGallery} from './ainoa.js'
import {fareReader,fireDoors,shopCorner,shopWidth,ticketHalls,upperGate} from './ticket-hall.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {board,printSigns} from './boards.js'
import {Texture,Group} from 'three'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {Batch,stationFrame,type Point,type Station} from '../../parts/platforms/frame.js'
import {islandEntrance,liftSurrounds,streetRails,vestibules} from './landings.js'
import {eastWall,galleryLights,gallerySide,galleryEdge} from './gallery.js'
import {finishes,paint} from '../../parts/platforms/finishes.js'
import {galleryCells,slabPanels} from './cells.js'
import {bankWidth,mitredSections,tapiolaId,tapiolaPlan,type TapiolaProfile} from './layout.js'
import {eastGlass,escalatorCanopy,islandFinishes} from './lighting.js'
import {tapiolaPlatform} from './platform.js'
import {sammonsilta} from './sammonsilta.js'
import {H_POINT,isTapiolaH,upperHRoute,lowerHRoute} from './h-route.js'
import {helmakujaFront,helmakujaLift,helmakujaEastThreshold} from './h-architecture.js'

const nativeHRooms=new WeakMap<object,{station:Station;group:Group}>()
export function exactNativeTapiolaRoom(source:object|undefined,station:Station){
  const owned=source&&nativeHRooms.get(source)
  return owned?.station===station&&owned.group.children.length?owned.group:undefined
}

const white=0xe6e1d8, steel=0x9ea5a8, ink=0x2d3237
const daylight=[1.57,1.57,1.57,1.57]
const LERP=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const magnitude=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const yPlus=([x,y,z]:Point,d:number):Point=>[x,y+d,z]

export function createTapiola(...args:Parameters<typeof tapiolaSteps>){
  return complete(tapiolaSteps(...args))
}

export function* tapiolaSteps(station:Station,quality:'light'|'high',profile:TapiolaProfile,nativeDepth=false,connectPublic=nativeDepth){
  if(station.id!==tapiolaId||station.platform[0]?.[1]!==profile.platform)throw Error('Missing matching Tapiola berth')
  const activeH=isTapiolaH(station),publicRoom=nativeDepth&&activeH&&connectPublic
  const plan=publicRoom?publicPlan():{...tapiolaPlan(profile),openings:[]}
  if(activeH&&!publicRoom){
    plan.rooms.push(
      {id:'helmakujaEntrance',kind:'vestibule',waypoints:[...upperHRoute],half:1.52,source:[737205992,672296134]},
      {id:'helmakujaLiftL',kind:'landing',waypoints:lowerHRoute.slice(0,7),half:1.48,source:[474426729]},
    )
  }
  const {cells,boundary,walkable,cut}=galleryCells(plan.rooms,plan.openings)
  const group=new Group(),maps=typeof document==='undefined'?
    {floor:new Texture(),stone:new Texture(),tactile:new Texture()}:finishes(),labels=printSigns()
  const frame=stationFrame(station), plain=new Batch(p=>p),glass=new Batch(p=>p),name=new Batch(p=>p,labels)
  const deck=new Batch(frame.world),island=islandFinishes(frame,maps.stone,plan.rooms.find(r=>r.kind==='overlook')!.waypoints[0]),studs=new Batch(frame.world,maps.tactile)
  const terrazzo=island.hall
  const ceilingMap=typeof document==='undefined'?new Texture():paint(128,128,c=>{
    c.fillStyle='#414243';c.fillRect(0,0,128,128)
    c.fillStyle='#212226'
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)c.fillRect(i*8,j*8,7,7)
  })
  const ceilingGrid=new Batch(p=>p,ceilingMap,undefined,([x,,z])=>[x-.26578*z,z+.26578*x])
  const rock=new Batch(p=>p,maps.stone)
  const screenMap=typeof document==='undefined'?new Texture():paint(128,128,c=>{
    c.fillStyle='#cecfc9';c.fillRect(0,0,128,128)
    c.beginPath();c.arc(64,64,39,0,Math.PI*2);c.fillStyle='#647571';c.fill()
    c.beginPath();c.arc(64,69,34,0,Math.PI*2);c.fillStyle='#465343';c.fill()
  })
  const screen=new Batch(p=>p,screenMap)
  const trim=new Batch(frame.world,labels),high=quality==='high'
  const overlook=publicRoom?plan.rooms.find(r=>r.kind==='overlook'):undefined
  const obstacles=tapiolaPlatform(station,high,deck,island,trim,studs,nativeDepth?plan.banks:[],overlook)

  function facingBox(a:Point,b:Point,low:number,high:number,c:number,lit=false){
    plain.quad(yPlus(a,low),yPlus(b,low),yPlus(b,high),yPlus(a,high),c,lit?daylight:undefined)
  }
  function strip(a:Point,b:Point,half:number,c:number,at:number,batch=plain){
    const [[l,p],[r,q]]=mitredSections([yPlus(a,at),yPlus(b,at)],half)
    batch.quad(l,r,q,p,c)
  }
  function cap(polygon:Point[],height:number,c:number,batch=plain){
    for(let i=1;i<polygon.length-1;i++){
      const a=yPlus(polygon[0],height), b=yPlus(polygon[i],height),d=yPlus(polygon[i+1],height)
      batch.quad(a,b,d,d,c,undefined,magnitude(a,b)*.72,magnitude(b,d)*.72)
    }
  }

  yield
  const mall=publicRoom?ainoaGallery(plain,glass,walkable):undefined
  const directions=concourseSigns(plain,'Tapiola','Hagalund')
  let releasePane:(()=>void)|undefined
  yield
  const tickets=publicRoom?ticketHalls(group,labels,directions,walkable):undefined
  if(publicRoom){
    fireDoors(plain,glass,name,eastPassage(plan.rooms))
    liftSurrounds(plain,name,ceilingGrid)
    vestibules(plain,glass)
    streetRails(plain,screen)
    for(const {threshold,label,name} of publicDoors){
      if(label==='H'){
        const {point:[x,y,z],outward}=threshold
        const a=x-1.446*Math.cos(outward),b=z-1.446*Math.sin(outward)
        plain.box(a,y+2.94,b,.086,.36,.086,steel)
        plain.box(a,y+3.263,b,.65,1.04,.65,0xd91f20)
        for(const axis of [[1,0],[0,1],[-1,0],[0,-1]] as const)
          directions.face([a-axis[0]*.329,b-axis[1]*.329],axis,y+3.65,.65,.65,'metro')
        continue
      }
      const {point:[,y],outward}=threshold,[x,,z]=outside(threshold,-2)
      const [fi,sv]=name.split(' · ')
      directions.hanging([x,z],[Math.sin(outward),-Math.cos(outward)],y,2.96,
        [label,fi,sv,'↑'],'platform',3.47)
    }
    for(const {cx,cz,stops,yaw,cab} of publicLifts)for(const {y,side} of stops){
      const s=Math.sin(yaw)*side,c=Math.cos(yaw)*side
      const x=cx+s*1.35,z=cz+c*1.35
      if(y!==profile.platform&&!eastHallFront(cab,y))directions.face([x,z],[-s,-c],y+2.39,1.94,.31,'lift')
    }
    for(const {id,high:[x,y,z],low:[a,,b],kind} of plan.banks){
      const length=Math.hypot(x-a,z-b),u=(x-a)/length,v=(z-b)/length
      if(kind==='platform')continue
      const way=id==='eastUpper'?['G H','Laiturit 10–11','Plattformar 10–11']:
        id==='Sammon'?['B','Sammonsilta','Sampobron']:
        id==='Tuulikki'?['C D','Länsituuli','Västanvinden']:
        id==='AINOA south'?['F I','Merituulentori','Havsvindstorget']:['A B','Laiturit 1–7','Plattformar 1–7']
      directions.hanging([x+u*.36,z+v*.36],[u,v],y,3.04,[way[0],way[1],way[2],'↑'],'platform',3.44)
    }
    for(const [id,i,letter,reverse,front] of [
      ['terminalWest',1,'A',false,'platform'],['Tuulikki turn',2,'C',true,'platform'],
      ['AINOA north',2,'D',false,'lift'],['E',2,'E',false,'lift'],
      ['F',2,'F',false,'platform'],['terminalEast',2,'G',true,'platform'],
      ['helmakujaLiftL',2,'H',false,'platform'],['bus south',1,'I',false,'platform'],
      ['east link',0,'I',false,'platform'],
    ] as const){
      const {waypoints,half}=plan.rooms.find(r=>r.id===id)!
      const a=waypoints[i],b=waypoints[i+1],d=magnitude(a,b)*(reverse?-1:1)
      const [x,y,z]=LERP(a,b,.5)
      const [fi,sv]=publicDoors.find(d=>d.label===letter)!.name.split(' · ')
      directions.hanging([x,z],[(b[0]-a[0])/d,(b[2]-a[2])/d],y,Math.min(3.02,2*half-.21),
        front,[letter,fi,sv,'↑'],3.47)
    }
    const [start,end]=overlook!.waypoints
    const {p,length}=galleryEdge(start,end)
    for(const t of [.261,.5,.739]){
      const [x,,z]=p(t*length,0)
      directions.hanging([x,z],[(end[0]-start[0])/length,(end[2]-start[2])/length],profile.hall,3.2,
        ['E–I','Itätuulenkuja','Östanvindsgränden','↑'],['A–D','Heikintori','Heikstorget','↑'],3.13)
    }
  }
  // The cut floor polygons also partition the roof without overlapping at
  // junctions. Keep the dark grille on the inside and cap lift heads once.
  const roofTop=3.68,roofColour=0x849194
  if(publicRoom)for(const car of publicLifts){
    const [y]=car.levels
    if(y>=profile.terminal)cap(liftOutline(car).map(([x,z])=>[x,y,z]),roofTop,roofColour)
  }
  for(const {room,cover} of cells){
    const hub=room.kind==='east'||room.kind==='west'
    const warm=room.kind==='terminal'||room.waypoints[0][1]===profile.terminal
    const ceiling=room.kind==='overlook'?3.13:3.47
    const lobby=publicRoom&&room.kind!=='overlook'&&room.waypoints[0][1]===profile.hall
    for(const poly of cover.flatMap(slabPanels)){
      cap(poly,0,warm?0xc7bca9:lobby?0xeeeae4:0xe2d8be,lobby?island.lobby:terrazzo)
      // The mezzanine has a dark metal soffit over the platform, not the
      // visible underside of its top terrazzo. Offset a physical slab.
      if(room.kind==='overlook' || hub)cap(poly,-.128,0x353b42)
      if(publicRoom&&poly[0][1]>=profile.terminal)cap(poly,roofTop,room.id==='bus south'?0xb3ada0:roofColour)
      if(mall&&ainoaFloor(room))cap(poly,ceiling,warm?0xe9e8e4:0xf6ede4)
      else cap(poly,ceiling,0xffffff,ceilingGrid)
      if(publicRoom&&room.kind==='overlook'){
        poly.forEach((v,i)=>facingBox(v,poly[(i+1)%poly.length],ceiling,3.47,0x303136))
      }
    }
  }

  const portals=plan.banks.flatMap(b=>[
    {p:b.low,b:b.high,w:bankWidth(b.lanes)/2}, {p:b.high,b:b.low,w:bankWidth(b.lanes)/2},
  ])
  if(publicRoom){
    for(const {threshold,label} of publicDoors)if(label!=='H')
      portals.push({p:threshold.point,b:outside(threshold,-1),w:threshold.halfWidth})
  }
  if(activeH){
    portals.push({p:upperHRoute[0],b:upperHRoute[1],w:1.04},
      {p:upperHRoute.at(-1)!,b:upperHRoute.at(-2)!,w:1.0},
      {p:lowerHRoute[0],b:lowerHRoute[1],w:1.0})
  }
  for(const {room,a,b} of boundary){
    const length=magnitude(a,b)
    if(length<.01)continue
    if(publicRoom&&room.kind==='west'&&shopCorner(a)&&shopCorner(b))continue
    const side=publicRoom?eastWall(room,a,b):undefined
    if(side==='glass'){
      releasePane=eastGlass(group,labels,a,b,eastPassage(plan.rooms))
      continue
    }
    if(room.kind==='overlook'||side==='rock'){
      const begin=publicRoom&&room.kind==='overlook'&&shopCorner(a)?LERP(a,b,shopWidth/length):a
      gallerySide(plain,rock,glass,begin,b,station.platform,room.kind==='east')
      continue
    }
    const vertical=3.47
    const y=a[1]
    if(publicRoom&&y>=profile.terminal){
      if(room.id==='bus south'){
        facingBox(a,b,vertical,3.59,0x554f49)
        facingBox(a,b,3.59,roofTop,0xbab5a8)
      }else facingBox(a,b,vertical,roofTop,0xcacbc6)
      facingBox(a,b,-.32,0,0x646e70)
    }
    const isGlazed=publicRoom&&y>7.5&&length>1.3&&room.id!=='helmakujaEntrance'
    const toPortal=portals.filter(o=>o.p[1]===y).find(({p,b:q})=>{
      const interval=(p[0]-a[0])*(b[0]-a[0])+(p[2]-a[2])*(b[2]-a[2])
      const f=interval/(length*length)
      const distance=magnitude(p,LERP(a,b,f))
      const axial=Math.abs((q[0]-p[0])*(b[0]-a[0])+(q[2]-p[2])*(b[2]-a[2]))/(length*magnitude(p,q))
      return f>=-3/length&&f<=1+3/length&&distance<.58&&axial<.35
    })
    if(toPortal){
      // Door openings are *removed* from the wall, not drawn as closed
      // silhouettes above a collision path.
      const f=((toPortal.p[0]-a[0])*(b[0]-a[0])+(toPortal.p[2]-a[2])*(b[2]-a[2]))/(length*length)
      const l=LERP(a,b,Math.max(0,Math.min(1,f-toPortal.w/length))),r=LERP(a,b,Math.max(0,Math.min(1,f+toPortal.w/length)))
      for(const [x,z] of [[a,l],[r,b]])if(magnitude(x,z)>.01)facingBox(x,z,0,vertical,white)
      continue
    }
    if(mall?.wall(room,a,b))continue
    const bays=Math.max(1,Math.ceil(length/1.53))
    for(let i=0;i<bays;i++){
      const q=LERP(a,b,i/bays),r=LERP(a,b,(i+1)/bays)
      facingBox(q,r,0,.115,ink)
      const {p,length:span}=galleryEdge(q,r)
      if(isGlazed){
        if(room.id==='B'){
          screen.quad(p(0,.1,-.078),p(span,.1,-.078),p(span,2.669,-.078),p(0,2.669,-.078),
            0xf7f9ef,[.44,.52,.97,.99],Math.round(span/.306),9)
        }else{
          plain.quad(p(0,.115,-.04),p(span,.115,-.04),p(span,2.65,-.04),p(0,2.65,-.04),0x6a8a91,[.31,.48,.96,.79])
          plain.quad(p(0,2.27,-.015),p(span,2.27,-.015),p(span,2.33,-.015),p(0,2.33,-.015),0xc9d2cd)
          glass.quad(p(.08,.14,.012),p(.23,.14,.012),p(span,2.64,.012),p(span-.15,2.64,.012),0xb8cdda)
        }
        glass.quad(yPlus(q,.12),yPlus(r,.12),yPlus(r,2.65),yPlus(q,2.65),0xa7c3c1)
        facingBox(q,r,1.08,1.125,steel)
        facingBox(q,r,2.64,vertical,ink)
        plain.box(q[0],q[1]+.09,q[2],.062,2.55,.062,steel)
      }else{
        const front=room.id==='helmakujaEntrance',end=span*.991
        const hue=front?0xe1ded6:0xf0f0ed
        const panel=(low:number,top:number,l:number,h:number)=>
          plain.quad(p(0,low),p(end,low),p(end,top),p(0,top),hue,[l*.91,l,h,h*.91])
        panel(.115,.267,.47,.77)
        panel(.267,2.85,.77,.71)
        panel(2.85,vertical,.71,1.34)
        plain.quad(p(end,.115),p(span,.115),p(span,vertical),p(end,vertical),0xaba9a4)
        if((room.kind==='terminal'||room.id.startsWith('bus '))&&span>.85){
          const tint=i%3===0?0x577577:0x769797
          plain.quad(p(.016,.14,.02),p(end,.14,.02),p(end,2.69,.02),p(.016,2.69,.02),tint,[.36,.51,.86,.92])
          for(const h of [.14,1.112,2.656])plain.quad(p(0,h,.031),p(end,h,.031),
            p(end,h+.033,.031),p(0,h+.033,.031),steel)
          glass.quad(p(.123,.14,.027),p(.312,.14,.027),p(end,2.69,.027),p(end-.19,2.69,.027),0xc7d4da)
        }
        if((room.id==='G'||room.id==='helmakujaEntrance'||!publicRoom&&(room.kind==='east'||room.kind==='west'))&&
           length>2.51&&i===Math.floor(bays/2)){
          const l=span*.5-.416,h=span*.5+.416
          plain.quad(p(l-.037,.69,.031),p(h+.037,.69,.031),p(h+.037,2.071,.031),p(l-.037,2.071,.031),ink)
          board(name,p(l,.73,.041),p(h,.73,.041),1.301,'guide')
        }
      }
    }
  }
  for(const r of plan.rooms){
    if(r.kind==='overlook'){galleryLights(plain,r);continue}

    for(let i=1;i<r.waypoints.length;i++){
      const l=r.waypoints[i-1],q=r.waypoints[i],span=magnitude(l,q)
      if(r.kind==='east'&&span>12){
        if(publicRoom){
          const {at,setback,length}=eastPassage(plan.rooms)
          const joint=at(-.506,0,-setback)
          strip(i===1?l:joint,i===1?joint:at(-.506,0,length),.19,0xf5f2ea,.012)
        }else strip(l,q,.19,0xf5f2ea,.012)
      }
      if(publicRoom&&r.kind==='east'&&i===2)continue
      if(mall&&ainoaFloor(r)==='mall'){mall.ceiling(r,l,q);continue}
      const terminal=publicRoom&&l[1]===profile.terminal
      if(!terminal&&(r.kind==='east'||r.kind==='west'||r.kind==='terminal'||publicRoom&&l[1]>=1)){
        const tx=(q[0]-l[0])/span,tz=(q[2]-l[2])/span
        const n=Math.ceil(r.half/(high?.16:.26))
        for(let k=-n;k<=n;k++){
          const d=k*r.half* .95/n
          const a:Point=[l[0]-tz*d,l[1],l[2]+tx*d],b:Point=[q[0]-tz*d,q[1],q[2]+tx*d]
          // Dark metal slats, with narrow illuminated linear fixtures.
          if(walkable(a)&&walkable(b)&&!cut(LERP(a,b,.5))){
            strip(a,b,.014,0x404446,3.456)
            if(k===Math.round(n*.65)||k===-Math.round(n*.65))strip(a,b,.034,0xfffcf1,3.44)
          }
        }
      }
      if(publicRoom&&(r.kind==='west'||r.kind==='east'&&i===1))continue
      for(let d=1.5;d<span-.21;d+=3.8){
        const p=LERP(l,q,d/span)
        if(cut(p))continue
        const U=3.412
        const dx=(q[0]-l[0])/span,dz=(q[2]-l[2])/span
        const a:Point=[p[0]-dz*r.half*.83,p[1],p[2]+dx*r.half*.83]
        const b:Point=[p[0]+dz*r.half*.83,p[1],p[2]-dx*r.half*.83]
        if(terminal){
          if(!walkable(a)||!walkable(b)||span-d<1.17)continue
          strip(a,b,.092,0x353639,U+.009)
          for(const [from,to] of [[.06,.31],[.69,.94]])strip(LERP(a,b,from),LERP(a,b,to),.05,0xf6f8ff,U)
        }else{
          const [[u,v],[w,m]]=mitredSections([yPlus(a,U),yPlus(b,U)],.049)
          plain.quad(u,v,m,w,0xf5eddc,daylight)
        }
      }
    }
  }

  for(const {at} of fareLines(plan.rooms)){
    strip(at(-2.66),at(2.66),.046,0xd19332,.008)
    for(const k of [-1,1]){
      fareReader(plain,at,k*2.35)
      const l=at(k*2.54),r=at(k*3.1)
      glass.quad(yPlus(l,.125),yPlus(r,.125),yPlus(r,1.08),yPlus(l,1.08),0x6c9eac)
      facingBox(l,r,1.08,1.124,steel)
    }
  }

  yield
  const escalators=plan.banks.map(b=>{
    const run=magnitude(b.low,b.high),rise=b.high[1]-b.low[1],w=bankWidth(b.lanes)
    const model=createEscalator({run,rise,width:w,lanes:b.lanes,quality})
    // Shared three-lane hardware is centred on its inner aisle,
    // with an extra positive-side lane. Centre its outer footprint on
    // this fixture's traced bank axis so the casing doesn't cut a tread.
    const inset=b.lanes===3?w/(2*b.lanes):0
    model.group.position.set(
      b.low[0]+inset*(b.high[2]-b.low[2])/run,b.low[1],
      b.low[2]-inset*(b.high[0]-b.low[0])/run
    )
    model.group.rotation.y=Math.PI/2-Math.atan2(b.high[0]-b.low[0],b.low[2]-b.high[2])
    group.add(model.group)
    const tall=publicRoom&&b.kind==='platform',sammon=b.id==='Sammon'
    const tx=(b.high[0]-b.low[0])/run,tz=(b.high[2]-b.low[2])/run
    const base=(s:number)=>escalatorHeight(s,run,rise)
    const roof=(s:number)=>3.47+(tall?rise:base(s))
    const pt=(s:number,h:number,d:number):Point=>[b.low[0]+tx*s-tz*d,b.low[1]+h,b.low[2]+tz*s+tx*d]
    const wing=w/2+.065
    if(publicRoom&&b.kind==='upper'&&b.low[1]===profile.hall)upperGate(plain,glass,name,pt,w,b.id==='westUpper2')
    if(b.kind==='platform'){
      const panel=(left:number,right:number,low:number,top:number,d:number,c:number,batch=plain)=>
        batch.quad(pt(d,low,left),pt(d,low,right),pt(d,top,right),pt(d,top,left),c,[.65,.78,1,.9])
      if(tall){
        const mat=(l:number,r:number,h:number,c:number)=>{
          const p=(s:number,d:number)=>pt(run+s,rise+h,d)
          plain.quad(p(.04,l),p(.04,r),p(1.63,r),p(1.63,l),c)
        }
        mat(-2.61,2.61,.008,0x434547)
        for(const z of [-1.75,0,1.75])mat(z-.012,z+.012,.011,0xe6e1d2)
        islandEntrance(plain,glass,ceilingGrid,name,island.entranceGlass,island.gloss,pt,b.id==='westLower',roof(0))
      }else{
        panel(-wing,wing,2.68,3.349,-.063,ink)
        board(name,pt(-.078,2.707,-2.671),pt(-.078,2.707,2.671),.606,b.id==='westLower'?'west':'east')
      }
    }
    const discs=publicRoom&&(b.id==='eastUpper'||b.id==='westUpper'||b.id==='westUpper2')
    const panels=Math.ceil(run/(discs?1.26:1.53))
    for(let i=0;i<panels;i++){
      const a=i*run/panels,e=(i+1)*run/panels
      const ceiling=(s:number,d:number,h=0)=>pt(s,roof(s)-h,d)
      ceilingGrid.quad(ceiling(a,-wing),ceiling(e,-wing),ceiling(e,wing),ceiling(a,wing),0xf3eeee)
      if(discs)escalatorCanopy(plain,ceiling,a,e,high)
      for(const k of [-1,1]){
        const d=(wing-(discs?.061:tall?.13:.23))*k
        plain.quad(ceiling(a,d-.038,.055),ceiling(e,d-.038,.055),ceiling(e,d+.038,.055),ceiling(a,d+.038,.055),0xf5f8ff)
        if(!discs)for(const [u,v] of [[.06,.53],[.89,1.21]]){
          const m=(a+e)/2
          plain.quad(ceiling(m-.029,u*k,.035),ceiling(m+.029,u*k,.035),ceiling(m+.029,v*k,.035),ceiling(m-.029,v*k,.035),0xe3e4e6)
        }
        const side=(s:number,d:number)=>pt(s,base(s)+d,k*wing)
        const panel=(low:number,top:number,c:number,from:number,to:number)=>
          plain.quad(side(a,low),side(e,low),side(e,top),side(a,top),c,[from,from,to,to])
        const abuts=(h:number)=>publicRoom&&[a,(a+e)/2,e].some(s=>walkable(pt(s,h,k*(wing+.01))))
        if(publicRoom&&b.kind==='upper'&&b.low[1]===profile.hall&&abuts(0)){
          const cladding=(s:number,h:number)=>pt(s,h,k*(wing+.014))
          for(const [low,top,color,l,u] of [[0,.078,ink,.68,1],[.078,2.95,0xe0e0de,.59,.78],[2.95,3.47,white,.78,1.3]]){
            plain.quad(cladding(a,low),cladding(e,low),cladding(e,top),cladding(a,top),color,[l,l,u,u])
          }
        }
        if(abuts(0)){
          const toe=(s:number)=>pt(s,Math.min(0,base(s)-.35),k*wing)
          plain.quad(toe(a),toe(e),side(e,.17),side(a,.17),0x4e5053,[.39,.39,.69,.69])
        }else panel(-.35,.17,0x4e5053,.39,.69)
        if(!tall&&abuts(rise)){
          const top=(s:number)=>pt(s,3.47+rise,k*wing)
          plain.quad(ceiling(a,k*wing),ceiling(e,k*wing),top(e),top(a),0xe9e9e5,[.62,.62,.85,.85])
        }
        panel(.17,1.06,0xaaa6a4,.41,.76)
        const at=(s:number)=>pt(s,roof(s)-.108,k*wing)
        if(discs){
          const cove=(s:number,depth:number)=>ceiling(s,k*wing,depth)
          const line=(u:number,v:number,tint:number,l:number,h:number)=>
            plain.quad(cove(a,u),cove(e,u),cove(e,v),cove(a,v),tint,[l,l,h,h])
          line(.108,.29,0xf4fbff,1.53,.81)
          line(.29,1.22,0xd4d8d6,.98,.67)
          line(1.22,2.29,0xc0c4c1,.87,.51)
          line(2.29,2.41,0xbcc4c5,.95,.56)
        }else if(sammon&&k===1){
          screen.quad(side(a,1.06),side(e,1.06),at(e),at(a),0xabbccc,[.59,.67,1,.92],5,8)
        }else{
          const colour=sammon?0xd59371:tall?0xc1c5b6:0xe9e9e5
          const cladding=tall?island.gloss:plain
          cladding.quad(side(a,1.06),side(e,1.06),at(e),at(a),colour,[.57,.58,.84,.88])
        }
        const l=pt(a,base(a)+.17,k*(wing-.005))
        plain.quad(l,pt(a+.011,l[1]-b.low[1],k*(wing-.005)),ceiling(a+.011,k*(wing-.005)),ceiling(a,k*(wing-.005)),0x999998)
        plain.quad(at(a),at(e),ceiling(e,k*wing),ceiling(a,k*wing),ink)
      }
      plain.quad(pt(a,base(a)-.34,-wing),pt(e,base(e)-.34,-wing),
        pt(e,base(e)-.34,wing),pt(a,base(a)-.34,wing),ink)
    }
    return model
  })

  const bPath=plan.ledges.find(l=>l.label==='B')?.path
  const westDoor=bPath?sammonsilta(bPath[1],bPath[2]):undefined
  if(westDoor)group.add(westDoor.group)
  const HFront=activeH?helmakujaFront():undefined,lift=activeH&&!publicRoom?helmakujaLift():undefined
  const HGlass=activeH&&!publicRoom?helmakujaEastThreshold():undefined
  if(HFront)group.add(HFront.group)
  if(HGlass)group.add(HGlass.group)
  if(lift)group.add(lift.group)
  // Level 1/2 proof pieces. A model does not make these a gameplay link.
  for(const link of plan.ledges){
    if(activeH&&link.label==='H')continue
    for(let i=1;i<link.path.length;i++){
      const a=link.path[i-1],b=link.path[i]
      // The visually modelled B room owns its top floor (also y=0). A
      // shallow lower backing makes joined geometry without z-fighting.
      strip(a,b,1.55,0xa7aaa7,link.label==='B'?-.042:0)
      for(const s of [-1,1]){
        const section=mitredSections([a,b],1.53), d=s<0?0:1
        const l=section[0][d],r=section[1][d]
        glass.quad(yPlus(l,.04),yPlus(r,.04),yPlus(r,1.19),yPlus(l,1.19),0x86b9b5)
        facingBox(l,r,1.177,1.239,steel)
      }
    }
  }
  yield
  const frontage=publicRoom?plazaFront(group,plain,screen,boundary):undefined
  const release:(()=>void)[]=[]
  for(const batch of [plain,deck,studs,name,trim,ceilingGrid,rock,screen])release.push(yield* batch.finishing(group))
  if(frontage)release.push(frontage)
  if(mall)release.push(mall.finish(group))
  release.push(island.finish(group,labels),yield* directions.finishing(group),yield* glass.finishing(group,.19))
  const lamps=yield* platformLightSteps(group,frame,maps.stone,'diffuse',maps.tactile)
  if(lamps)release.push(lamps)
  function updateStreet(eye:{x:number;y:number;z:number},time:number,tiles:ReadonlyMap<string,unknown>){
    const near=Math.hypot(eye.x-H_POINT[0],eye.z-H_POINT[2])<180&&eye.y<25
    // Keep the entire public assembly while any cut station tile is loaded.
    // The animation radius alone misses west entrances and elevated cameras.
    group.visible=near||publicRoom&&(tiles.has('-41_-3')||tiles.has('-42_-3')||tiles.has('-41_-4')||tiles.has('-42_-4'))
    if(result.streetGroup)result.streetGroup.visible=group.visible
    if(near)result.update(time)
  }
  const result={group,plan,walkable,obstacles,updateStreet,streetGroup:undefined as Group|undefined,moveLift:lift?.move,update(t:number){tickets?.update(t);for(const b of escalators)b.update(t)},
    dispose(){tickets?.dispose();releasePane?.();HFront?.dispose();HGlass?.dispose();lift?.dispose();westDoor?.dispose();for(const b of escalators)b.dispose(); for(const f of release)f(); for(const t of Object.values(maps))t.dispose()
      nativeHRooms.delete(result);labels.dispose();ceilingMap.dispose();screenMap.dispose();group.clear()}}
  if(nativeDepth&&activeH)nativeHRooms.set(result,{station,group})
  return result
}
