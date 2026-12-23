import {stationRoom,type Site} from '../../room.js'
import {crossedStreetPortal} from '../../parts/access/street-portal.js'
import {wallStreet} from '../../parts/access/street-walls.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {Group} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import {eastHall,eastTerrainCut} from './c.js'
import {slopeHeight,streetHall} from './street.js'
import {registerHallDoors} from '../west/registration.js'
import {Batch,type Point,type Station} from '../../parts/platforms/frame.js'

const urheilupuisto='2000104'
export const shells=['bw396699873']
export const sea=()=>'if(vSurface.x > -9226.0 && vSurface.x < -9209.0 && vSurface.z > -547.5 && vSurface.z < -534.4)discard;'+
  'if(vSurface.x > -9075.2 && vSurface.x < -9073.3 && vSurface.z > -540.1 && vSurface.z < -536.48)discard;'
const hall=3.74,deck=-20,top=-9225.58,bottom=-9187.58
const exits=[
  {x:-9205.993,z:-557.193,side:1,letter:'B',id:'n4104506147'},
  {x:-9234.83,z:-558.37,side:-1,letter:'A',id:'n3995242872'},
]
const banks=[[-9218.514,-545.67],[-9218.528,-541.559]] as const
const slope=(x:number)=>(x-top)/(bottom-top)
const run=Math.hypot(bottom-top,.55),rise=hall-deck
const elevation=(x:number)=>deck+escalatorHeight((1-slope(x))*run,run,rise)
const axis=(x:number)=>-537.25+.55*slope(x)
const lanes=[-1.42,0,1.42]
const landing:Point=[-9173.1559,deck,-540.507]
const edge=(z:number)=>landing[0]-(z-landing[2])*.8726/16.0574

function approach({id,letter,x,z,side}:typeof exits[number]){
  return {station:urheilupuisto,entrance:id,label:letter,x:x+side*1.24,y:hall,z,bearing:side*Math.PI/2,key:'15-0'}
}

export function urheiluCut(x?:number,z?:number,size=0){
  const east=eastTerrainCut(x,z,size)
  if(x!==undefined&&z!==undefined&&(x> -9216||x+size< -9238||z> -534||z+size< -549))return east
  return east+`if((worldPos.x > -9225.62 && worldPos.x < -9216.4 && worldPos.z > -539.5 && worldPos.z < -534.8)
    || (worldPos.x > -9219.75 && worldPos.x < -9217.24 && worldPos.z > -547.1 && worldPos.z < -540.25))discard;`
}

export function registeredWestHall(stations:readonly Station[],quality:'light'|'high',ground:Ground){
  registerHallDoors(stations,urheilupuisto,exits.map(({id,letter,x,z})=>({id,label:letter,x,y:hall,z,landing})))
  return {...westHall(ground,quality),points:exits.map(approach)}
}

export async function open({stations,quality,ground}:Site){
  const room=registeredWestHall(stations,quality,ground)
  // The glass beside the doors of A.
  const release=wallStreet(ground,room.points.filter(p=>p.label==='A').map(({x,y,z,bearing})=>
    ({door:[x,y,z],outward:bearing,walls:[[[-1.2,-3.44],[-1.2,-1.69]]]})))
  return stationRoom({...room,street:{cut:urheiluCut},dispose(){release();room.dispose()}})
}

export function westHall(ground:Ground,quality:'light'|'high'){
  const group=new Group(),art=new Batch(p=>p),glass=new Batch(p=>p)
  group.name='Urheilupuisto · A/B · C'
  const signs=concourseSigns(art,'Urheilupuisto','Idrottsparken')
  const east=eastHall(art,glass,signs)
  const lifts=banks.map(([x,z])=>orientedLift({
    cx:0,cz:0,width:1.04,depth:1.2,door:.77,levels:[hall,deck],upperSide:-1,travel:16,
    name:'Urheilupuisto · Hissi',cab:'Hissikori',destinations:['A / B','Metro'],atBottom:true,
  },[x,z],[1,0]))
  lifts.push(...east.lifts)
  for(const lift of lifts)group.add(lift.group)
  const contains=(p:Point)=>p[0]<edge(p[2])+.65||east.contains(p)
  const walk:MappedStationWalk={contains,contact:{
    ownsFloor:contains,
    canSave:()=>false,
    floor(from,x,z){
      const [u,y,v]=from
      for(const lift of lifts){
        const support=lift.contact.floor(from,x,z)
        if(support!==undefined)return support
      }
      if(east.contains([x,y,z]))return east.floor(y,x,z)
      if(x>=top&&x<=bottom&&lanes.some(d=>Math.abs(z-axis(x)-d)<.47)&&Math.abs(y-elevation(x))<.15)
        return elevation(x)
      if(Math.abs(y-deck)<.15){
        if(x>=-9217.32&&x<=edge(z)+.66&&z> -547.1&&z< -539.65)return deck
        if(x>=bottom&&x<=edge(z)+.66&&z>=-539.65&&z< -534.86)return deck
      }
      if(Math.abs(y-hall)>=.18)return
      if(x> -9234.5&&x< -9206.32&&z> -560.18&&z< -555.48)return hall
      if(x> -9236.1&&x< -9225.9&&z>=-555.48&&z< -535.47&&
        (z> -554.55||x> -9234.5))return hall
      if(x>=-9225.9&&x< -9219.71&&z> -547.1&&z< -539.77)return hall
      if(x>=-9225.9&&x<top&&z>=-539.77&&z< -535.47)return hall
      for(const door of exits){
        const d=(x-door.x)*door.side
        if(Math.abs(z-door.z)>1.12)continue
        if(d>=-.4&&d<.85)return hall
        if(d>=.85&&d<1.8){
          const p={x:u,y,z:v}
          if(ground.move(p,x-u,z-v)&&Math.abs(p.y-hall)<.17)return p.y
        }
      }
    },
    obstructed:(p,q)=>lifts.some(l=>l.contact.obstructed(p,q))||
      q[2]< -559.78&&q[0]> -9222.68&&q[0]< -9220.12,
    advanceSupport(p,dt){
      let support:number|undefined
      for(const lift of lifts)support=lift.contact.advanceSupport!(p,dt)??support
      return support
    },
    interaction(p,apply){
      for(const lift of lifts){
        const cue=lift.contact.interaction!(p,apply)
        if(cue)return cue
      }
    },
    carry([x,y,z]){
      if(x<=top||x>=bottom||Math.abs(y-elevation(x))>.1)return
      const lane=lanes.find(d=>Math.abs(z-axis(x)-d)<.47)
      if(lane===undefined)return
      const speed=(lane<=0?-1:1)*escalatorSpeed(run,rise)*38/run
      return {x:speed,z:speed*.55/38}
    },
  }}
  const blue=0x343381,metal=0xa8b5bd,ink=0x282e36,white=0xf5f2ea
  const box=art.box.bind(art)
  function slab(a:number,b:number,l:number,r:number,y:number,color:number){
    art.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color,[.8,1,.95,.82])
  }
  function wall(a:number,b:number,z:number,y:number,h:number,c:number){
    box((a+b)/2,y,z,b-a,h,.12,c)
  }
  const lobby=4.3
  // Opposed street doors and the perpendicular ticket hall.
  slab(-9234.83,-9205.993,-560.55,-555.1,hall,0xb7b6b5)
  slab(-9238.2,-9225.55,-555.1,-547.5,hall,0xb7b6b5)
  slab(-9238.2,-9219.71,-547.5,-539.5,hall,0xb7b6b5)
  slab(-9238.2,top,-539.5,-534.8,hall,0xb7b6b5)
  slab(-9234.83,-9205.993,-560.55,-555.1,hall+4.4,ink)
  wall(-9234.83,-9205.993,-560.55,hall,4.4,metal)
  wall(-9225.55,-9205.993,-555.1,hall,4.4,blue)
  box(-9225.55,hall,-551.27,.12,slopeHeight(-9225.55)-.25,7.66,blue)
  for(const {x,z,side,letter} of exits){
    for(let i=0;i<18;i++){
      const along=-560.43+i*.3
      if(Math.abs(along-z)>1.53)box(x+side*.095,hall,along,.11,4.35,.043,white)
      box(x+side*.52,hall+3.01,along,1.27,.1,.26,i%3?0x9caeaf:0xc2d6d7)
    }
    slab(x-.84,x+.84,z-1.42,z+1.42,hall-.015,metal)
    signs.entrance({point:[x,hall,z],outward:side*Math.PI/2,halfWidth:1.46},letter)
    for(const [a,b] of [[-560.55,z-1.46],[z+1.46,-555.1]])
      box(x,hall,(a+b)/2,.14,4.4,b-a,metal)
    box(x,hall+2.94,z,.14,1.46,2.92,ink)
    signs.hanging([x-side*1.1,z],[side,0],hall,2.68,{letter},'platform',4.79)
  }
  // Granite joints line up between the wing, the glazed hall and the deep passage.
  function joints(a:number,b:number,l:number,r:number,y:number){
    for(let x=Math.ceil(a/1.2)*1.2;x<b;x+=1.2)box(x,y+.001,(l+r)/2,.014,.002,r-l,0x8d8e90)
    for(let z=Math.ceil(l/.6)*.6;z<r;z+=1.2)box((a+b)/2,y+.001,z,b-a,.002,.014,0x8d8e90)
  }
  joints(-9234.7,-9206.1,-560.5,-555.1,hall)
  joints(-9237.9,-9225.7,-555.1,-535,hall)
  joints(-9225.7,-9219.8,-547.4,-539.6,hall)
  joints(-9217.2,bottom,-547.4,-539.4,deck)
  joints(bottom,-9173.8,-547.2,-534.7,deck)
  // Pale ceiling panels on dark joints above the ticket hall.
  for(let i=0;i<29;i++)for(let j=0;j<6;j++){
    const a=-9234.8+i*.99,b=-560.5+j*.89,k=(i*3+j*5)%7*.035
    art.quad([a+k,hall+4.32,b],[a+.94,hall+4.32,b+.06],[a+.91-k,hall+4.32,b+.84],
      [a+.03,hall+4.32,b+.77],white)
  }
  for(const x of [-9222,-9220.8]){
    box(x,hall,-560.31,.88,1.96,.4,ink)
    box(x,hall+.98,-560.1,.69,.66,.04,0x297ea4)
    box(x,hall+.77,-560.08,.54,.08,.08,metal)
    box(x,hall+.48,-560.1,.36,.15,.04,blue)
  }
  signs.face([-9221.4,-560.43],[0,-1],hall+2.18,2.4,.37,'tickets')
  signs.hanging([-9228.8,-557.86],[1,0],hall,3.54,['B','Jousenpuisto','Bågparken','↑'],['A','Koivu-Mankkaan tie','Björkmankansvägen','↑'],4.79)
  for(let i=0;i<14;i++){
    box(-9233.4+2*i,hall+4.26,-557.8,.12,.04,3.8,white)
    box(-9233.4+2*i,hall+.006,-558.1,1.95,.002,.07,0xd7d3bf)
  }
  signs.hanging([-9230.2,-555.5],[0,1],hall,3.3,'platform',['A B','','','↑'],4.79)
  wall(-9225.55,-9216.4,-547.5,hall,lobby,blue)
  box(-9216.4,hall,-543.5,.12,lobby,8,ink)
  box(-9219.72,hall+4,-543.4,.11,lobby-4,8.2,ink)
  wall(top,-9216.4,-539.5,hall,lobby,blue)
  for(let i=0;i<9;i++){
    box(-9236.95,hall+.002,-554+2.2*i,.56,.006,2.14,metal)
  }
  signs.hanging([-9225.2,-543.7],[1,0],hall,3.15,'liftPair','name',lobby)
  // The tube rises above the lower lift lobby at the head of the escalators.
  slab(-9225.6,-9216.35,-547.5,-539.5,hall+lobby,white)
  const crown=slopeHeight(top)-.25
  box(-9225.55,hall+lobby,-543.5,.12,crown-lobby,8,blue)
  streetHall(art,glass,hall,exits)
  // Through lifts open east at platform level and west at street level.
  for(const [x,y] of [[-9219.72,hall],[-9217.31,deck]]){
    for(const [a,b] of [[-547.5,-546.71],[-544.63,-542.6],[-540.52,-539.3]])
      box(x,y,(a+b)/2,.1,4,b-a,ink)
    box(x,y+2.7,-543.4,.11,1.3,8.2,metal)
  }
  slab(-9217.32,bottom,-547.5,-539.3,deck,0xb7b6b5)
  slab(-9217.32,bottom,-547.5,-539.3,deck+4,white)
  wall(-9217.32,bottom,-547.5,deck,4,metal)
  wall(-9217.32,bottom,-539.3,deck,4,blue)
  // The north bore converges on the passage at the skew platform end.
  const north=-547.35
  for(const y of [deck,deck+4]){
    const p=(z:number):Point=>[edge(z),y,z]
    art.quad([bottom,y,-547.5],p(north),p(-534.5),[bottom,y,-534.5],y===deck?0xb7b6b5:white)
  }
  art.quad([bottom,deck,-547.5],[edge(north),deck,north],[edge(north),deck+4,north],[bottom,deck+4,-547.5],blue)
  // The platform hall's opening is wider than the passage. Turn the wall back to its jamb.
  const jamb=(z:number,h:number):Point=>[edge(z)-.04,deck+h,z]
  art.quad(jamb(north,-.1),jamb(north-.7,-.1),jamb(north-.7,4.3),jamb(north,4.3),blue)
  wall(bottom,edge(-534.5),-534.5,deck,4,blue)
  // The escalators run slightly askew. This post fills the slot from their side to the passage wall.
  box(bottom-.03,deck-.1,-539.095,.12,4.1,.55,0x545e68)
  signs.hanging([-9175,-540.6],[-1,0],deck,4.1,['A B','','','↑'],'platform',4)
  signs.hanging([-9185,-536.9],[-1,0],deck,3.45,['A B','','','↑'],'platform',4)
  for(let i=0;i<22;i++){
    box(-9216+2*i,deck+.002,-544.5,1.97,.003,.085,0xdedbc8)
    const x=-9216+2*i
    const z=x<bottom?-547.43:-547.48+(north+547.5)*(x-bottom)/(edge(north)-bottom)
    box(x,deck+.18,z,.04,3.74,.026,metal)
  }
  for(let i=0;i<10;i++)box(-9215+i*4.4,deck+3.94,-543.6,.24,.05,4,white)
  const point=(x:number,h:number,d:number):Point=>[x,elevation(x)+h,axis(x)+d]
  for(const d of [-2.2,2.2]){
    if(d>0)art.quad(point(top,-1.6,d),point(bottom,-1.6,d),point(bottom,4,d),point(top,4,d),blue)
    else{
      art.quad(point(top,-1.6,d-.1),point(bottom,-1.6,d-.1),point(bottom,4,d-.1),point(top,4,d-.1),0x545e68)
      for(let i=0;i<19;i++){
        const a=top+2*i,b=a+2
        glass.quad(point(a,0,d),point(b,0,d),point(b,4,d),point(a,4,d),0x92b7cc)
        art.quad(point(a,0,d),point(a+.09,0,d),point(a+.09,4,d),point(a,4,d),metal)
        art.quad(point(a,2.32,d),point(b,2.32,d),point(b,2.42,d),point(a,2.42,d),metal)
      }
    }
    art.quad(point(top,3.56,d),point(bottom,3.56,d),point(bottom,3.63,d),point(top,3.63,d),white)
  }
  // Funnel the tall street volume into the deeper passage below grade.
  // The side walls run straight between landings, unlike the eased step line.
  const cover=-9216.4,shoulder=hall-slope(cover)*rise+4-elevation(cover)
  for(const [a,b] of [[[top,crown],[cover,shoulder]],[[cover,shoulder],[bottom,4]]]){
    art.quad(point(a[0],a[1],-2.3),point(b[0],b[1],-2.3),point(b[0],b[1],2.2),point(a[0],a[1],2.2),0x524e9b,
      a[0]===top?[1,.7,.7,1]:[.8,.8,.8,.8])
    if(a[0]===top)for(const d of [-2.3,2.2])art.quad(point(a[0],3.9,d),point(b[0],b[1]-.1,d),point(b[0],b[1],d),point(a[0],a[1],d),blue,[.8,.7,.75,1])
  }
  const stairs=lanes.map(d=>{
    const unit=createEscalator({run,rise,width:1.42,quality,lanes:1,singleDirection:d<=0?1:-1})
    unit.group.position.set(bottom,deck,axis(bottom)+d)
    unit.group.rotation.y=Math.atan2(.55,top-bottom)
    group.add(unit.group)
    return unit
  })
  const release=[art.finish(group),glass.finish(group,.32),signs.finish(group)]
  // Cross on the first clear paving beyond the packed wall, retaining
  // the current eye, heading and velocity in either direction.
  function crossing(from:Point,to:{x:number;y:number;z:number},inward:boolean){
    return exits.find(exit=>{
      const {x,y,z,bearing}=approach(exit)
      return crossedStreetPortal({point:[x,y,z],outward:bearing,halfWidth:1.34},from,[to.x,to.y,to.z],inward)
    })
  }
  return {station:urheilupuisto,group,walk,crossing,openings:east.openings,
    streetSight:([,y]:Point)=>y>1,
    // The escalators rise into a glazed hall.
    skylit:([x]:Point)=>x<landing[0],
    update(eye:{x:number;z:number},seconds:number){
      group.visible=Math.hypot(eye.x+9200,eye.z+545)<270
      if(group.visible)for(const unit of stairs)unit.update(seconds)
    },
    dispose(){
      group.removeFromParent()
      for(const unit of [...lifts,...stairs])unit.dispose()
      for(const free of release)free()
    },
  }
}
