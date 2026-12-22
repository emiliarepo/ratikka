import {createLiftCar} from '../../parts/access/lift-car.js'
import {inclinedLift} from '../../parts/access/inclined-lift.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {footprint} from '../../parts/access/footprint.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {citycenterArcade,eastCompassHalf} from './kompass-atrium.js'
import {arcadeWindow} from './paving.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import {add,inPassage,passage,passageCarry,passageEscalators,passageFloor,point,section,type Plan,type Section} from '../../parts/access/passage.js'

import {Group} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

// Follow the node order and incline=down on OSM ways 193449883 / 193449885.
// Both west mezzanine landings descend east into the compass atrium; this
// agrees with the as-built floor plan in Ark-byroo 2025, pp. 76 and 80.
// Width and elevations are model fits; the lateral pair is not a survey.
export const compassSideBanks={
  A:{source:193449883,head:[-310.9674,-.8,-70.1667],foot:[-305.416,-4.2,-70.3623]},
  B:{source:193449885,head:[-311.802,-.8,-49.6559],foot:[-304.5852,-4.2,-49.772]},
} as const satisfies Record<'A'|'B',{source:number,foot:Point,head:Point}>
export type CompassSide=keyof typeof compassSideBanks
const half=1.8,pad=1.46,stone=0xb8a99b

export function compassSideFrame(side:CompassSide){
  const {foot,head,source}=compassSideBanks[side]
  const dx=head[0]-foot[0],dz=head[2]-foot[2],rise=head[1]-foot[1]
  const run=Math.hypot(dx,dz),tx=dx/run,tz=dz/run
  const world=([s,y,d]:Point):Point=>[foot[0]+s*tx-d*tz,foot[1]+y,foot[2]+s*tz+d*tx]
  function local([x,y,z]:Point):Point{
    const a=x-foot[0],b=z-foot[2]
    return [a*tx+b*tz,y-foot[1],-a*tz+b*tx]
  }
  const contains=(p:Point)=>{
    const [s,y,d]=local(p)
    return s>=-pad&&s<=run+pad&&Math.abs(d)<=half+.04&&
      Math.abs(y-escalatorHeight(Math.max(0,Math.min(s,run)),run,rise))<.25
  }
  return {foot,head,source,run,rise,tx,tz,world,local,contains}
}

export function litBalustrades(batch:Batch,run:number,rise:number,edges:number[]){
  const n=Math.ceil(run/.28)
  for(const d of edges)for(let i=0;i<n;i++){
    const p=(j:number,h:number):Point=>{
      const s=.24+(run-.48)*j/n
      return [s,escalatorHeight(s,run,rise)+h,d]
    }
    const l=.81+Math.cos(i*.43)*.13,r=.81+Math.cos((i+1)*.43)*.13
    for(const [a,b,u,v] of [[.23,.33,.31,.89],[.33,.68,.89,1.16],[.68,.88,1.16,.47]])
      batch.quad(p(i,a),p(i+1,a),p(i+1,b),p(i,b),0x168663,[l*u,r*u,r*v,l*v])
  }
}

export function createCompassSideBank(side:CompassSide,quality:'light'|'high'){
  const frame=compassSideFrame(side)
  const {foot,head,run,rise,tx,tz,world,local}=frame
  const group=new Group(),batch=new Batch(world)
  group.name='Rautatientori · west compass bank '+side
  const belt=createEscalator({run,rise,width:2*half,quality,lanes:2})
  belt.group.position.set(foot[0],foot[1],foot[2])
  belt.group.rotation.y=Math.atan2(-tz,tx)
  group.add(belt.group)
  const apron=(a:number,b:number,y:number)=>
    batch.quad([a,y,-half],[b,y,-half],[b,y,half],[a,y,half],stone)
  apron(-pad,.008,0)
  // The mezzanine tiles lie on this landing. At the same height the two would flicker.
  apron(run-.008,run+pad,rise-.008)
  // Low stone kerbs flank both narrow public banks. The centre divider and
  // handrails belong to the moving escalator assembly.
  const n=Math.ceil(run/.35)
  for(const d of [-half,half])for(let i=0;i<n;i++){
    const a=i*run/n,b=(i+1)*run/n
    const u=escalatorHeight(a,run,rise),v=escalatorHeight(b,run,rise)
    const shade=(s:number)=>.9+.34*Math.cos(3*s)+.17*Math.sin(6.7*s)
    const p=(s:number,h:number,t:number):Point=>[s,-.03+t*(h+.22),d]
    for(const [lo,hi,tone,r,t] of [[0,.18,0x646565,.34,1.15],[.18,.57,0xa9a6a6,.83,1.32],
      [.57,.76,0xaea49f,1.29,.56],[.76,1,0x898581,.62,.91]]){
      const l=shade(a),m=shade(b)
      batch.quad(p(a,u,lo),p(b,v,lo),p(b,v,hi),p(a,u,hi),tone,[l*r,m*r,m*t,l*t])
    }
  }
  litBalustrades(batch,run,rise,[-1.72,-.08,.08,1.72])
  const dispose=batch.finish(group),probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      const p:Point=[x,from[1],z]
      if(!frame.contains(p))return
      const [s,,d]=local(p),[, ,old]=local(from)
      if(s>0&&s<run){
        if(Math.abs(Math.abs(d)-.9)>.52||Math.abs(old)<half&&Math.sign(d)!==Math.sign(old))return
        const y=foot[1]+escalatorHeight(s,run,rise)
        return Math.abs(y-from[1])<=.204?y:undefined
      }
      const y=probe.contact(from,x,z)
      return y!==undefined&&s>=run?head[1]:y
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      const [s,,d]=local(p)
      if(s<=.48||s>=run-.48||Math.abs(Math.abs(d)-.9)>.52)return
      const speed=escalatorSpeed(run,rise)*Math.sign(d)
      return {x:tx*speed,z:tz*speed}
    },
  }
  return {group,contact,frame,renderedFloor:probe.renderedFloor,
    update(clock:number){belt.update(clock);group.updateMatrixWorld(true)},
    dispose(){dispose();belt.dispose();group.removeFromParent();group.clear()}}
}

// Ark-byroo 2025 pp. 76, 82 and 84. The fixed centre flight is flanked
// by two opposed belts. The far landing meets the measured K1 perimeter.
export {eastCompassHalf}
export const eastCompassStart=20,eastCompassHead=7.6,eastCompassLanding=12.5
export function createEastCompass(quality:'light'|'high',foot:Plan,axis:Plan,top:Section,south=false){
  const group=new Group(),art=new Batch(p=>p)
  group.name='Kompassitaso · Asematunneli'
  const at=(s:number)=>add(foot,axis,s)
  const cut=(s:number)=>section(at(s),[-axis[0],-axis[1]],eastCompassHalf)
  const stairs=passage(cut(eastCompassHead),cut(.4),-.8,-4.2,{lanes:[-1,0,0,0,0,1],open:7.2})
  const gallery=passage(top,cut(eastCompassLanding),-.8,-.8,{walls:[false,true]})
  const upper=passage(cut(eastCompassLanding),cut(eastCompassHead),-.8,-.8,{walls:[false,!south]})
  const landing=passage(cut(.4),cut(0),-4.2,-4.2,{open:.4,kind:'landing'})
  const mall=citycenterArcade(group,art,foot,axis)
  const sections=[stairs,gallery,landing,upper,...mall.sections]
  const finish=passageFinish(art,{stone:0xe9e5e0,walls:0xb09080,ceiling:0x938a7e,way:0xbeac84},3.33)
  finish.finish(gallery)
  finish.finish(upper)
  const retail=arcadeWindow()
  const [a,,,b]=gallery.poly
  retail.wall(point(b,-.8),point(a,-.8),2.73,art)
  art.quad(point(a,1.93),point(b,1.93),point(b,2.53),point(a,2.53),0xa29585,[.92,.85,.58,.67])
  finish.finish(stairs)
  finish.finish(landing)
  for(const section of mall.sections)finish.finish(section,undefined,section.len)
  const cross=(s:number,d:number,h:number)=>point(add(at(s),[-axis[1],axis[0]],d),h)
  const roof=2.53,w=eastCompassHalf,edge=2*stairs.laneWidth
  art.quad(cross(0,-w,roof),cross(7.6,-w,roof),cross(7.6,w,roof),cross(0,w,roof),0x6a6867)
  const granite=passage(section(at(7.6),axis,edge),section(at(.4),axis,edge),-.8,-4.2)
  const lit=new Batch(([s,h,d])=>cross(.4+s,d,h-4.2))
  for(const k of [-1,1]){
    for(let i=0;i<8;i++){
      const a=i*.95,b=a+.95
      const frame=(u:number,h:number)=>cross(u,k*w,h)
      art.quad(frame(a,-4.3),frame(b,-4.3),frame(b,-.8),frame(a,-.8),0x956f60,[.38,.42,.98,.85])
      for(let j=0;j<7;j++){
        const h=-4.2+j*.48
        if(h+1< -4.2+3.4*a/7.6)continue
        const pane=(u:number,y:number)=>cross(u,k*(w-.009),y)
        art.quad(pane(a,h),pane(b-.009,h),pane(b-.009,h+.47),pane(a,h+.47),0xa7806d,[.71,.66,.91,.85])
      }
      if(k<0||south){
        const edge=(u:number,h:number)=>cross(u,k*w,h)
        art.quad(edge(a,2.08),edge(b,2.08),edge(b,roof),edge(a,roof),0x9e9589)
        continue
      }
      const top=(u:number,y:number)=>cross(u,k*(w-.016),y)
      art.quad(top(a,-.8),top(b-.018,-.8),top(b-.018,1.88),top(a,1.88),0x4c4949,[.31,.23,1.09,1.47])
      art.quad(top(a,1.88),top(b,1.88),top(b,2.52),top(a,2.52),0xccc6be)
      for(const h of [-.68,.22,.29,1.81]){
        const stripe=(u:number,y:number)=>cross(u,k*(w-.021),y)
        art.quad(stripe(a,h),stripe(b,h),stripe(b,h+.036),stripe(a,h+.036),0xaba7a0)
      }
    }
    litBalustrades(lit,7.2,3.4,[(w-.08)*k,(edge+.08)*k])
    const wall=(u:number,d:number,h:number)=>cross(.4+u*7.2,d*k,-4.2+u*3.4+h)
    for(const d of [edge-.14,edge-.025]){
      art.quad(wall(0,d,0),wall(1,d,0),wall(1,d,.82),wall(0,d,.82),0xa77b6c,[.39,.57,1.18,.92])
      art.quad(wall(0,d,.82),wall(1,d,.82),wall(1,d,.87),wall(0,d,.87),0xc7c8c0)
    }
    art.quad(wall(0,edge-.14,.87),wall(1,edge-.14,.87),wall(1,edge-.025,.87),wall(0,edge-.025,.87),0xddd4c6)
    for(let i=0;i<6;i++){
      const a=i*1.25+.49,b=a+.37
      const panel=(s:number,d:number)=>cross(s,d*k,roof-.047)
      art.quad(panel(a,.43),panel(b,.43),panel(b,w-.46),panel(a,w-.46),0xfffdfb)
    }
    for(let i=0;i<37;i++){
      const a=i*.21
      art.quad(cross(a,0,roof-.02),cross(a+.028,0,roof-.02),cross(a+.028,k*w,roof-.02),cross(a,k*w,roof-.02),0xa7a39c)
    }
  }
  for(const s of [.4,4,7.6]){
    const [x,z]=at(s)
    art.box(x,-4.2+(s-.4)*3.4/7.2,z,.06,1.04,.06,0x939699)
  }
  for(let i=0;i<24;i++){
    const p=(j:number,y:number)=>cross(4+.28*Math.sin(j*Math.PI/12),.28*Math.cos(j*Math.PI/12),y)
    const v=(j:number)=>.86+.25*Math.cos(j*Math.PI/12)
    art.quad(p(i,-2.83),p(i+1,-2.83),p(i+1,roof),p(i,roof),0xd6c6b0,[.61*v(i),.61*v(i+1),v(i+1),v(i)])
  }
  const [colX,colZ]=at(4)
  art.box(colX,-1.42,colZ,.66,1.31,.65,0x1e2631)
  for(const y of [-1.45,-.11])art.box(colX,y,colZ,.68,.045,.67,0x9b9792)
  const rail=(s:number,h:number)=>point(at(s),-4.2+(s-.4)*3.4/7.2+h)
  art.quad(rail(.4,.99),rail(7.6,.99),rail(7.6,1.055),rail(.4,1.055),0x6a6867)
  const signs=concourseSigns(art,'Rautatientori','Järnvägstorget')
  signs.face(add(at(4),axis,.36),[-axis[0],-axis[1]],-1.09,.61,.61,'metro')
  signs.face(add(at(4),axis,.36),[-axis[0],-axis[1]],-1.32,.61,.17,'name')
  signs.hanging(at(gallery.len+eastCompassLanding-1),axis,-.8,4.6,['J K L','Päärautatieasema','Centralstationen','↑'],'platform',3.33)
  const dry=footprint(sections.map(s=>s.poly),-.8,2.53)
  const belts=passageEscalators(group,sections,quality)
  for(const k of [-1,1]){
    signs.hanging(add(at(10.47),[-axis[1],axis[0]],k*3.47),axis,-.8,2.29,
      ['J K L','Päärautatieasema','Centralstationen','↑'],'platform',3.33)
  }
  const dispose=[mall.dispose,retail.finish(group),lit.finish(group),art.finish(group),finish.disposeWith(group),signs.finish(group)]
  const find=(x:number,z:number)=>sections.find(p=>inPassage(p,[x,z]))
  const contact:StationContact={
    floor(from,x,z){
      const p=find(x,z)
      if(!p)return
      const d=(z-foot[1])*axis[0]-(x-foot[0])*axis[1]
      const y=p===stairs&&Math.abs(d)<edge-.33
        ?passageFloor(granite,[x,z])
        :passageFloor(p,[x,z])
      if(y!==undefined&&Math.abs(y-from[1])<.205)return y
    },
    obstructed(from,to){
      if(!inPassage(stairs,[to[0],to[2]]))return false
      const d=(to[2]-foot[1])*axis[0]-(to[0]-foot[0])*axis[1]
      return Math.abs(d)<.21||Math.hypot(to[0]-colX,to[2]-colZ)<.47
    },
    carry([x,,z]){if(inPassage(stairs,[x,z]))return passageCarry(stairs,[x,z])}
  }
  return {group,contact,water:dry.water,contains:([x,y,z]:Point)=>y>=-4.42&&y<-.51&&!!find(x,z),update:belts.update,
    dispose(){belts.dispose();dispose.forEach(f=>f());group.removeFromParent();group.clear()}}
}

export const compassLiftGap=[.87,3.14] as const
const aLiftX=-319.65,bLiftX=-315.7
const head:Point=[bLiftX,4.2,-28.75],toe:Point=[bLiftX,-4.2,-41.15]
const names=['street','Metro','station tunnel'] as const
const middle={y:-.8,side:1,names} as const
export const bMiddleZ=head[2]+(toe[2]-head[2])*(head[1]-middle.y)/(head[1]-toe[1])
const bLift=inclinedLift({head,toe,middle,
  name:'Kaivotalo B',upper:'Kaivokatu',lower:'Kompassitaso'})
export const bLiftWater=bLift.water

export function createCompassLifts(world:(s:number,d:number)=>Point){
  const group=new Group(),art=new Batch(p=>p)
  group.name='Asema-aukio · Kaivotalo · Kompassitaso'
  const finish=passageFinish(art,{stone:0xf4eee2,ceiling:0x9b9792,walls:0x96796b,way:0xb6aca7},2.86)
  const signs=concourseSigns(art,'Rautatientori','Järnvägstorget')
  const a=createLiftCar({cx:aLiftX,cz:-86.35,depth:1.04,width:.85,door:.55,upperSide:-1,levels:[4.14,-4.2],
    intermediate:{y:-.8,names},travel:7.2,name:'Asema-aukio A',cab:'Hissi A',
    destinations:['Asema-aukio · Stationsplatsen','Kompassitaso · Kompassplanet']})
  const b=bLift.create()
  signs.hanging([aLiftX,-76.64],[0,-1],middle.y,1.72,'lift',['E S','Sokos','Sokos','←'],2.83)
  signs.hanging([-317.83,-73.72],[-1,0],middle.y,1.99,'lift',['E S','Sokos','Sokos','→'],2.83)
  signs.face([-320.57,-73.77],[-1,0],middle.y+1.49,1.88,.36,['A','Asema-aukio','Stationsplatsen','→'])
  signs.hanging([-315.6,-71.14],[0,-1],middle.y,2.75,['A','Asema-aukio','Stationsplatsen','←'],
    ['E S','Sokos','Sokos','→'],2.82)
  const corridor=(side:-1|1,x:number,door:number,z:number)=>{
    const [left,right]=compassLiftGap.map(s=>world(s,side*13.2))
    const [l,r]=[left[0],right[0]],v=(r-l)*.5
    const end:Section=[[l,left[2]],[r,right[2]]]
    const first:Section=[[x-.93,door],[x+.93,door]]
    const turn:Section=[[x-v,z-side*v],[x+v,z+side*v]]
    const last:Section=[[l,z-side*v],[r,z+side*v]]
    signs.hanging([(x+l)*.5,z],[1,0],-4.2,2.1,'platform',side<0?
      ['A','Asema-aukio','Stationsplatsen','↑']:['B','Kaivokatu','Brunnsgatan','↑'])
    return [passage(first,turn,-4.2),passage(turn,last,-4.2),passage(last,end,-4.2)]
  }
  signs.hanging([aLiftX,-80.22],[0,-1],-4.2,1.77,'lift','platform',2.86)
  const gallery=[...corridor(-1,aLiftX,-85.31,-79),...corridor(1,bLiftX,-42.12,-44.45)]
  const lobby=passage([[-310.64,-27.56],[-310.64,-26.24]],[[-316.71,-27.78],[-316.71,-26.24]],4.2,4.2,{walls:[false,true]})
  finish.wall([-310.64,-27.56],[-314.69,-27.71],4.2,4.2)
  finish.wall([-316.71,-27.78],[-316.71,-26.24],4.2,4.2)
  signs.hanging([-311.64,-26.92],[-1,0],4.2,1.3,'lift',['B','Kaivokatu','Brunnsgatan','↑'],2.86)
  gallery.push(lobby)
  gallery.forEach(p=>finish.finish(p))
  const dispose=[art.finish(group),finish.disposeWith(group),signs.finish(group)]
  const probe=eastMeshProbe(group)
  group.add(a.group,b.group)
  const at=([x,y,z]:Point)=>gallery.find(p=>Math.abs(p.y-y)<.2&&inPassage(p,[x,z]))
  const contact:StationContact={
    floor:(from,x,z)=>at([x,from[1],z])?.y,
    obstructed:(from,to)=>probe.body(from,to,false)
  }
  return {group,contact:joinStationContact(joinStationContact(a.contact,b.contact),contact),
    contains:(p:Point)=>!!at(p)||a.contains(p)||b.contains(p),update:a.update,
    dispose(){a.dispose();b.dispose();dispose.forEach(f=>f());group.removeFromParent();group.clear()}}
}
