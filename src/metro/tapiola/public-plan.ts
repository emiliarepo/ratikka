import {add,normal,point,unit,type Plan} from '../access/passage.js'
import type {StreetThreshold} from '../access/street-portal.js'
import type {Point} from '../stations/frame.js'
import {hApproachThreshold} from './h-approach.js'
import {H_HALL_Y,H_PLATFORM_Y,H_POINT,lowerHRoute,upperHRoute,tapiolaH} from './h-route.js'
import {hShaftYaw} from './h-shaft-optics.js'
import {bankWidth,mitredSections,tapiolaPlan,type Gallery} from './layout.js'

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
              destinations:[string,string],yaw=0,intermediate?:{y:number;label:string}){
  const stops=(intermediate?[...levels,intermediate.y]:levels).map((y,i)=>({y,side:i===0?upperSide:-upperSide}))
  return {cx,cz,levels,upperSide,stops,intermediate,travel:Math.max(4,(levels[0]-levels[1])/2),name,cab:name,hint:'Tapiola · Hagalund',
    destinations,yaw,depth:1.18,width:.99,door:.75}
}
export const publicLifts=[
  lift('Helmakuja',-7845.486,-550.409,[one,L],1,['1 · H','L · Lippuhalli / Biljetthall'],hShaftYaw,{y:T,label:'T · G · 10–11'}),
  lift('Itätuulenkuja',-7848.5,-550.409,[T,L],1,['G · 10–11','L · Lippuhalli / Biljetthall']),
  lift('AINOA',-7946,-585,[T,L],-1,['A · 1–7','L · Lippuhalli / Biljetthall']),
  lift('Länsi · Väst',-7923,-574.4,[L,M],1,['L · A–D','M · Laituri / Plattform']),
  lift('Itä · Öst',-7848,-595,[L,M],1,['L · E–I','M · Laituri / Plattform']),
  lift('Sammonsilta',-7949,-589,[two,T],1,['2 · B','A · 1–7']),
  lift('Merituulentori',-7952,-520,[one,T],-1,['1 · F I','G · 10–11']),
  lift('Tuulikinsilta',-7812,-620,[one,T],-1,['1 · C D','A · 1–7']),
  lift('Heikintori',-7958,-588,[one,T],1,['1 · E','A · 1–7']),
]

export function fareLines(rooms:Gallery[]){
  return rooms.filter(r=>r.kind==='west'||r.kind==='east').map(r=>{
    const west=r.kind==='west'
    const [[x,y,z],[a,,b]]=r.waypoints.slice(1)
    const axis=unit([x,z],[a,b]),side=normal(axis)
    const middle=add([x,z],axis,west?4.6:18)
    const at=(d:number,s=0)=>point(add(add(middle,side,d),axis,s),y)
    return {middle,axis,side,at,west}
  })
}
export const eastScreen={middle:[-7823.90,-566.38] as Plan,axis:unit([0,0],[.266,.964])}

export function publicPlan(){
  const plan=tapiolaPlan(publicProfile)
  const gallery=plan.rooms.find(r=>r.kind==='overlook')!
  gallery.half=1.76
  gallery.waypoints=gallery.waypoints.map(([x,y,z])=>[x+.129,y,z+.483])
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
  door('E',3,[-7958,-549],[-7958,-584],[-7958,-588])
  door('F',2.5,[-7952,-525],[-7952,-549],[-7958,-549])
  door('I',1.8,[-7952,-518],[-7949,-518],[-7949,-526],[-7952,-526])
  room('I lift',one,1.56,[[-7952,-525],[-7952,-520]])
  room('AINOA west',one,3.8,[[-7958,-576],[-7940,-576],[-7940,-581],[-7930,-581],[-7930,-585.76],[-7933,-585.76]])
  room('AINOA north',one,3.6,[[-7930,-581],[-7852,-617],[-7852,-625],[-7802,-625]])
  door('C',2.6,[-7802,-625],[-7812,-625],[-7812,-620])
  door('D',2.6,[-7852,-625])
  room('east link',one,2.4,[[-7949,-525],[-7901,-541.3],[-7901,-557],[-7890,-557],
    [-7890,-562],[-7884,-565],[-7884,-589],[-7877,-605]])
  room('bus west',T,2.75,[[-7943.389,-589.016],[-7946,-589.68],[-7947.35,-590.95],[-7949,-592],[-7958,-592],[-7962,-592],[-7962,-581],[-7957,-581]])
  room('bus north',T,3.2,[[-7943.389,-589.016],[-7935,-592],[-7853,-613],[-7812,-616]])
  room('AINOA lift',T,1.6,[[-7943.389,-589.016],[-7946,-588],[-7946,-585]])
  room('west lift',L,1.54,[[-7946,-585],[-7946,-572]])
  room('west island lift',L,1.62,[[-7923,-574.4],[-7923,-571.5]])
  room('east island lift',L,1.62,[[-7848,-595],[-7848,-591]])
  room('H terminal lift',T,1.52,[...lowerHRoute.slice(0,3).map(([x,,z]):Plan=>[x,z]),[-7842.8,-548.609],[-7844,-548.609]])
  room('east lift',L,1.48,[[-7848.5,-550.409],[-7848.5,-552.728],[-7846.112,-552.728]])
  room('Tuulikinsilta lift',T,1.8,[[-7812,-616],[-7812,-620]])
  room('bay 1',T,1.8,[[-7949,-592],[-7949,-589]])
  room('Heikintori lift',T,1.8,[[-7958,-592],[-7958,-588]])
  room('bus south',T,2.68,[[-7952,-520],[-7952,-515],[-7894,-534],[-7881.954,-548.333]])
  door('G',1.9,[-7844,-546.073],[-7844,-548.609],[-7848.5,-548],[-7848.5,-550.409])
  for(const [id,a,b,low,high] of [
    ['Sammon',[-7933,-585.76],[-7944,-585.76],one,two],
    ['Heikintori',[-7957,-581],[-7942,-581],T,one],
    ['Tuulikki',[-7825,-613.95],[-7825,-598],T,one],
    ['AINOA south',[-7896,-537],[-7896,-554],T,one],
  ] as const)plan.banks.push({id,low:point(a,low),high:point(b,high),kind:'upper',lanes:2,source:0})
  room('bay 10 turn',one,2,[[-7896,-554],[-7896,-557]])
  room('bay 10 apron',T,2,[[-7896,-534],[-7896,-537]])
  room('Tuulikki turn',one,2.5,[[-7825,-598],[-7825,-595],[-7802,-595],[-7802,-625]])
  const openings:Point[][]=[]
  for(const {low,high,lanes} of plan.banks){
    const [[a,b],[d,c]]=mitredSections([low,high],bankWidth(lanes)/2+.065)
    for(const y of [low[1],high[1]])openings.push([a,b,c,d].map(([x,,z])=>[x,y,z]))
  }
  for(const {cx,cz,stops,yaw,width,depth} of publicLifts){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    for(const {y} of stops)openings.push([[-width,-depth],[width,-depth],[width,depth],[-width,depth]]
      .map(([u,v])=>[cx+c*u+s*v,y,cz-s*u+c*v]))
  }
  return {...plan,openings}
}
