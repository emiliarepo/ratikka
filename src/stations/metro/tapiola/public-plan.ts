import {add,normal,passage,point,section,unit,type Plan} from '../../parts/access/passage.js'
import type {StreetThreshold} from '../../parts/access/street-portal.js'
import type {MiddleStop} from '../../parts/access/vertical-lift.js'
import type {Point} from '../../parts/platforms/frame.js'
import {hApproachThreshold} from './h-approach.js'
import {H_HALL_Y,H_PLATFORM_Y,H_POINT,lowerHRoute,upperHRoute,tapiolaH} from './h-route.js'
import {hShaftCentre,hShaftWorld,hShaftYaw} from './h-shaft-optics.js'
import {bankWidth,islandLift,islandLobby,mitredSections,tapiolaPlan,type Gallery} from './layout.js'

const T=1,L=H_HALL_Y,M=H_PLATFORM_Y,one=H_POINT[1],two=12.8
export const publicProfile={platform:M,hall:L,westHalf:-9,terminal:T}
function opening(x:number,y:number,z:number,outward:number):StreetThreshold{
  return {point:[x,y,z],outward,halfWidth:1.28}
}
export const publicDoors=[
  {label:'H',id:tapiolaH,name:'Helmakuja · Fållgränden',threshold:hApproachThreshold},
  {label:'A',id:'n5002657888',name:'AINOA · 1–7',threshold:opening(-7944.514,T,-593.331,-.255)},
  {label:'B',id:'n4104748835',name:'Sammonsilta · Sampobron',threshold:opening(-7954.182,two,-584.29,-1.847)},
  {label:'C',id:'tapiola-c',name:'Tuulikinsilta · Tuulikkibron',threshold:opening(-7802,one,-632,0)},
  {label:'D',id:'tapiola-d',name:'Länsituuli · Västanvinden',threshold:opening(-7852,one,-631,0)},
  {label:'E',id:'tapiola-e',name:'Merituulentori · Havsvindstorget',threshold:opening(-7972,one,-549,-Math.PI/2)},
  {label:'F',id:'tapiola-f',name:'Merituulentori · Havsvindstorget',threshold:opening(-7958,one,-525,-Math.PI/2)},
  {label:'G',id:'n6295234700',name:'Itätuulenkuja · Östanvindsgränden',threshold:opening(-7837.517,T,-546.073,Math.PI/2)},
  {label:'I',id:'tapiola-i',name:'Merituulentori · Havsvindstorget',threshold:opening(-7958,one,-518,-Math.PI/2)},
]
export function outside({point:[x,y,z],outward}:StreetThreshold,d:number):Point{
  return point(add([x,z],[Math.sin(outward),-Math.cos(outward)],d),y)
}

function lift(name:string,cx:number,cz:number,levels:[number,number],upperSide:1|-1,
              destinations:[string,string],yaw=0,intermediate?:MiddleStop&{upperSide?:boolean}){
  const stops=(intermediate?[...levels,intermediate.y]:levels).map((y,i)=>({y,side:i===0||i===2&&intermediate?.upperSide?upperSide:-upperSide}))
  return {cx,cz,levels,upperSide,stops,intermediate,travel:Math.max(4,(levels[0]-levels[1])/2),name,cab:name,
    destinations,yaw,depth:1.18,width:.99,door:.75}
}
export const eastLiftSpan=2.44
const [gx,,gz]=hShaftWorld(-eastLiftSpan,L,0)
const [hx,,hz]=hShaftCentre
export const baySevenStairs=passage(section([-7782,-629],[0,1],1.45),section([-7782,-615],[0,1],1.45),one,T)
const westEnd:Plan=[-7931.257,-573.674]
export const islandAxis=unit(westEnd,[-7844.505,-597.633])
export const island=(s:number,d:number)=>add(add(westEnd,islandAxis,s),normal(islandAxis),d)
const liftYaw=Math.atan2(-islandAxis[0],-islandAxis[1])
const westCars=islandLift.west.map((d,i)=>lift('Länsi · Väst '+(i+1),...island(islandLift.inset,d),[T,M],1,
  ['T · A · 1–7','M · Laituri / Plattform'],liftYaw,{y:L,names:['buses','platform','ticket hall'],upperSide:true}))

export const publicLifts=[
  lift('Helmakuja',hx,hz,[one,L],1,['1 · H','L · Lippuhalli / Biljetthall'],hShaftYaw,{y:T,names:['street','ticket hall','buses']}),
  lift('Itätuulenkuja',gx,gz,[T,L],1,['G · 10–11','L · Lippuhalli / Biljetthall'],hShaftYaw),
  ...westCars,
  lift('Itä · Öst',...island(90-islandLift.inset,islandLift.east[0]),[L,M],-1,['L · E–I','M · Laituri / Plattform'],liftYaw),
  lift('Sammonsilta',-7949,-589,[two,T],1,['2 · B','A · 1–7']),
  lift('Merituulentori',-7952,-520,[one,T],-1,['1 · F I','G · 10–11']),
  lift('Tuulikinsilta',-7812,-620,[one,T],-1,['1 · C D','A · 1–7']),
  lift('Heikintori',-7958,-588,[one,T],1,['1 · E','A · 1–7']),
  lift('Tuulikinsilta · 7',-7786,-621,[one,T],-1,['1 · Tuulikinsilta','T · 7']),
]

export const hallRail={length:1.16,offset:2.658}
export const hallHeads=[{s:-8.97,k:1,d:-3.21},{s:101.54,k:-1,d:3.89}] as const
export function islandLocal(p:Plan):Plan{
  const u=p[0]-westEnd[0],v=p[1]-westEnd[1]
  return [u*islandAxis[0]+v*islandAxis[1],v*islandAxis[0]-u*islandAxis[1]]
}

export function hallObstacle(p:Plan){
  const [x,z]=islandLocal(p)
  if(x>103.54&&x<105.85&&z< -7.46&&z> -8.12||x>=105.65&&x<107.05&&z> -8.12&&z< -6.79)return true
  if(x>107.857&&x<108.54&&z> -7.705&&z< -1.997)return true
  if(x> -21.54&&x< -20.83&&z>2.91&&z<8.65||x> -13.1&&x< -12.44&&z>4.38&&z<8.61)return true
  return hallHeads.some(({s,k,d})=>{
    const a=(s-x)*k
    return a>-.24&&a<.78&&Math.abs(z-d)<1.073||
      a>-.21&&a<hallRail.length+.22&&Math.abs(Math.abs(z-islandLobby.axis)-hallRail.offset)<.24
  })
}

export function islandWall(p:Plan){
  const [x,z]=islandLocal(p)
  if(x<-.1||x>90.1||z< -8.3||z>islandLobby.axis-islandLobby.half+.21||Math.min(x,90-x)>islandLift.front+.2)return false
  const cars=x<45?islandLift.west:islandLift.east
  return !cars.some(centre=>Math.abs(z-centre)<.711)
}

export function eastHallFront(name:string,y:number){
  return y===L&&(name==='Helmakuja'||name==='Itätuulenkuja')
}

export function liftOutline({cx,cz,width,depth,yaw}:typeof publicLifts[number],margin=0):Plan[]{
  const c=Math.cos(yaw),s=Math.sin(yaw),w=width+margin,d=depth+margin
  return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[cx+c*u+s*v,cz-s*u+c*v])
}

export function fareLines(rooms:Gallery[]){
  return rooms.filter(r=>r.kind==='west'||r.kind==='east').map(r=>{
    const west=r.kind==='west'
    const [[x,y,z],[a,,b]]=r.waypoints.slice(1)
    const axis:Plan=west?unit([x,z],[a,b]):[-islandAxis[0],-islandAxis[1]],side=normal(axis)
    const middle=west?add([x,z],axis,4.6):island(hallHeads[1].s+1.6,islandLobby.axis)
    const at=(d:number,s=0)=>point(add(add(middle,side,d),axis,s),y)
    return {middle,axis,side,at,west}
  })
}
export function eastPassage(rooms:Gallery[]){
  const {waypoints:[,a,b],half}=rooms.find(r=>r.kind==='east')!
  const start:Plan=[a[0],a[2]],end:Plan=[b[0],b[2]]
  const axis=unit(start,end),side=normal(axis),setback=3.46
  const middle=add(start,axis,setback)
  const at=(d:number,h:number,s=0)=>point(add(add(middle,side,d),axis,s),L+h)
  return {at,axis,side,middle,half,setback,width:2.08,length:Math.hypot(b[0]-a[0],b[2]-a[2])-setback}
}

export const eastScreen={middle:[-7823.90,-566.38] as Plan,axis:unit([0,0],[.266,.964])}

export function publicPlan(){
  const plan=tapiolaPlan(publicProfile)
  const gallery=plan.rooms.find(r=>r.kind==='overlook')!
  gallery.half=1.76
  const at=(s:number,d:number,y=L)=>point(island(s,d),y)
  gallery.waypoints=[at(-17,10.38),at(101.55,10.38)]
  const west=plan.banks.find(b=>b.id==='westLower')!,east=plan.banks.find(b=>b.id==='eastLower')!
  west.low=at(islandLobby.westFoot,islandLobby.axis,M)
  west.high=at(hallHeads[0].s,islandLobby.axis)
  east.low=at(islandLobby.eastFoot,islandLobby.axis,M)
  east.high=at(hallHeads[1].s,islandLobby.axis)
  const rise=plan.banks.find(b=>b.id==='westUpper')!
  rise.high=at(-4.4,-9.36,T)
  const westHall=plan.rooms.find(r=>r.kind==='west')!,eastHall=plan.rooms.find(r=>r.kind==='east')!
  westHall.waypoints=[gallery.waypoints[0],at(-16.87,islandLobby.axis),west.high]
  westHall.half=4.26
  eastHall.waypoints=[at(104.9,-7.95),at(104.9,10.38),...eastHall.waypoints.slice(2)]
  plan.rooms.find(r=>r.id==='eastLowerApron')!.waypoints=[east.high,at(103.2,islandLobby.axis)]
  plan.rooms.find(r=>r.id==='terminalWest')!.waypoints.pop()
  function room(id:string,y:number,half:number,path:Plan[],kind:Gallery['kind']='vestibule'){
    plan.rooms.push({id,waypoints:path.map(p=>point(p,y)),half,kind,source:[]})
  }
  plan.rooms.push(
    {id:'helmakujaEntrance',kind:'vestibule',waypoints:[...upperHRoute],half:1.52,source:[737205992,672296134]},
    {id:'helmakujaLiftL',kind:'landing',waypoints:lowerHRoute.slice(0,7),half:1.48,source:[474426729]})
  function door(label:string,half:number,...tail:Plan[]){
    const {threshold}=publicDoors.find(d=>d.label===label)!
    const [x,y,z]=threshold.point,[a,,b]=outside(threshold,-3)
    room(label,y,half,[[x,z],[a,b],...tail])
  }
  door('B',2.57,[-7949,-585.76],[-7944,-585.76])
  room('switchback',-9,2.4,[[-7965,-574],[-7969,-573],[-7967,-565.6],[-7964.831,-566.362]],'landing')
  room('B lift',two,1.52,[[-7949,-585.76],[-7949,-589]])
  const square:Plan=[-7958,-549],atrium:Plan=[-7910,-590],north:Plan=[-7852,-625]
  door('E',3,square,[-7958,-576],[-7958,-588])
  door('F',2.9,[-7952,-525],[-7952,-549],square)
  door('I',2.8,[-7947,-518],[-7947,-525],[-7952,-525])
  room('I lift',one,2.4,[[-7952,-525],[-7952,-520]])
  room('AINOA west',one,4.2,[[-7958,-576],[-7946,-576],[-7938,-581],[-7930,-581],atrium])
  room('Sammon landing',one,3.8,[[-7933,-585.76],[-7930,-585.76],[-7930,-581]])
  room('east link',one,4.2,[[-7947,-525],[-7908,-540],[-7896,-558],[-7898,-572],atrium])
  room('AINOA north',one,4.5,[atrium,[-7890,-604],[-7863,-614],north,[-7802,-625]])
  door('C',2.6,[-7802,-625],[-7812,-625],[-7812,-620])
  door('D',2.6,north)
  room('bus west',T,2.75,[[-7943.389,-589.016],[-7946,-589.68],[-7949,-592],[-7958,-592],[-7962,-592],[-7962,-581],[-7957,-581]])
  room('bus north',T,3.2,[[-7943.389,-589.016],[-7935,-592],[-7853,-613],[-7812,-616]])
  room('AINOA lift',T,2.45,[island(-2,-15),island(-3.05,-5.08),island(islandLift.inset,-5.08)])
  room('west lift',L,2.47,[island(-16.87,-5.08),island(islandLift.inset,-5.08)])
  room('island east lift',L,2.72,[island(90-islandLift.inset,-5.3),island(103.5,-5.3)])
  room('H terminal lift',T,1.52,[...lowerHRoute.slice(0,3).map(([x,,z]):Plan=>[x,z]),[-7842.8,-548.609],[-7844,-548.609]])
  const facade=(u:number,v:number):Plan=>{
    const [x,,z]=hShaftWorld(u,L,v)
    return [x,z]
  }
  room('east lift',L,2.77,[facade(-eastLiftSpan/2,-1.02),facade(-eastLiftSpan/2,-4.43)])
  room('bay 7',T,3.2,[[-7812,-616],[-7786,-613],[-7780,-613]])
  room('bay 7 lift',T,1.82,[[-7786,-613],[-7786,-621]])
  room('Tuulikinsilta',one,2.35,[[-7802,-628],[-7797,-631],[-7780,-631]])
  room('bay 7 bridge lift',one,1.82,[[-7786,-631],[-7786,-621]])
  room('Tuulikinsilta lift',T,1.8,[[-7812,-616],[-7812,-620]])
  room('bay 1',T,1.8,[[-7949,-592],[-7949,-589]])
  room('Heikintori lift',T,1.8,[[-7958,-592],[-7958,-588]])
  room('bus south',T,2.68,[[-7952,-520],[-7952,-515],[-7894,-534],[-7881.954,-548.333]])
  door('G',1.9,[-7844,-546.073],[-7844,-548.609],facade(-eastLiftSpan,2.32),[gx,gz])
  for(const [id,a,b,low,high] of [
    ['Sammon',[-7933,-585.76],[-7944,-585.76],one,two],
    ['Heikintori',[-7957,-581],[-7942,-581],T,one],
    ['Tuulikki',[-7825,-613.95],[-7825,-598],T,one],
    ['AINOA south',[-7896,-537],[-7896,-554],T,one],
  ] as const)plan.banks.push({id,low:point(a,low),high:point(b,high),kind:'upper',lanes:2,source:0})
  room('bay 10 turn',one,4.2,[[-7896,-554],[-7896,-558]])
  room('bay 10 apron',T,2,[[-7896,-534],[-7896,-537]])
  room('Tuulikki turn',one,3.8,[[-7825,-598],[-7825,-595],[-7814,-595],[-7806,-604],[-7802,-625]])
  const openings:Point[][]=[]
  for(const {low,high,lanes} of plan.banks){
    const [[a,b],[d,c]]=mitredSections([low,high],bankWidth(lanes)/2+.065)
    for(const y of [low[1],high[1]])openings.push([a,b,c,d].map(([x,,z])=>[x,y,z]))
  }
  for(const y of [one,T])openings.push(baySevenStairs.poly.map(p=>point(p,y)))
  for(const car of publicLifts)for(const {y} of car.stops)
    openings.push(liftOutline(car).map(p=>point(p,y)))
  return {...plan,openings}
}
