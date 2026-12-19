import {createLiftCar} from '../access/lift-car.js'
import {inclinedLift} from '../access/inclined-lift.js'
import {joinStationContact} from '../access/street-portal.js'
import {footprint} from '../access/footprint.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {passageFinish} from '../access/passage-finish.js'
import {add,inPassage,passage,passageCarry,passageEscalators,passageFloor,point,section,type Plan,type Section} from '../access/passage.js'

import {Group} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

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

export function createCompassSideBank(side:CompassSide,quality:'light'|'high'){
  const frame=compassSideFrame(side)
  const {foot,run,rise,tx,tz,world,local}=frame
  const group=new Group(),batch=new Batch(world)
  group.name='Rautatientori · west compass bank '+side
  const belt=createEscalator({run,rise,width:2*half,quality,lanes:2})
  belt.group.position.set(foot[0],foot[1],foot[2])
  belt.group.rotation.y=Math.atan2(-tz,tx)
  group.add(belt.group)
  const apron=(a:number,b:number,y:number)=>
    batch.quad([a,y,-half],[b,y,-half],[b,y,half],[a,y,half],stone)
  apron(-pad,.008,0)
  apron(run-.008,run+pad,rise)
  // Low stone kerbs flank both narrow public banks. The centre divider and
  // handrails belong to the moving escalator assembly.
  const n=Math.ceil(run/.6)
  for(const d of [-half,half])for(let i=0;i<n;i++){
    const a=i*run/n,b=(i+1)*run/n
    const u=escalatorHeight(a,run,rise),v=escalatorHeight(b,run,rise)
    batch.quad([a,u-.19,d],[b,v-.19,d],[b,v+.19,d],[a,u+.19,d],0x8e7567)
  }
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
      return probe.contact(from,x,z)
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
export const eastCompassHalf=3.6
export function createEastCompass(quality:'light'|'high',foot:Plan,axis:Plan,top:Section){
  const group=new Group(),art=new Batch(p=>p)
  group.name='Kompassitaso · Asematunneli'
  const at=(s:number)=>add(foot,axis,s)
  const cut=(s:number)=>section(at(s),[-axis[0],-axis[1]],eastCompassHalf)
  const stairs=passage(cut(7.6),cut(.4),-.8,-4.2,{lanes:[-1,0,0,1]})
  const gallery=passage(top,cut(7.6),-.8)
  const landing=passage(cut(.4),cut(0),-4.2)
  const sections=[stairs,gallery,landing]
  const finish=passageFinish(art,{stone:0xf2eee7,walls:0xb09080,ceiling:0x938a7e,way:0xbeac84},3.33)
  finish.finish(gallery,0)
  finish.finish(stairs)
  finish.finish(landing)
  for(const s of [.4,4,7.6]){
    const [x,z]=at(s)
    art.box(x,-4.2+(s-.4)*3.4/7.2,z,.06,1.04,.06,0x939699)
  }
  const rail=(s:number,h:number)=>point(at(s),-4.2+(s-.4)*3.4/7.2+h)
  art.quad(rail(.4,.99),rail(7.6,.99),rail(7.6,1.055),rail(.4,1.055),0x6a6867)
  const signs=concourseSigns(art,'Rautatientori','Järnvägstorget')
  for(const s of [8.6,gallery.len+6.6])
    signs.hanging(at(s),axis,-.8,4.6,['J K L','Päärautatieasema','Centralstationen','↑'],'platform',3.33)
  const dry=footprint(sections.map(s=>s.poly),-.8,2.53)
  const belts=passageEscalators(group,sections,quality)
  const dispose=[art.finish(group),finish.disposeWith(group),signs.finish(group)]
  const find=(x:number,z:number)=>sections.find(p=>inPassage(p,[x,z]))
  const contact:StationContact={
    floor(from,x,z){
      const p=find(x,z)
      if(!p)return
      const y=passageFloor(p,[x,z])
      if(y!==undefined&&Math.abs(y-from[1])<.205)return y
    },
    obstructed(from,to){
      if(!inPassage(stairs,[to[0],to[2]]))return false
      const d=(to[2]-foot[1])*axis[0]-(to[0]-foot[0])*axis[1]
      return Math.abs(d)<.21
    },
    carry([x,,z]){if(inPassage(stairs,[x,z]))return passageCarry(stairs,[x,z])}
  }
  return {group,contact,water:dry.water,contains:([x,y,z]:Point)=>y>=-4.42&&y<-.51&&!!find(x,z),update:belts.update,
    dispose(){belts.dispose();dispose.forEach(f=>f());group.removeFromParent();group.clear()}}
}

export const compassLiftGap=[.87,3.14] as const
const aLiftX=-319.65,bLiftX=-315.7
const head:Point=[bLiftX,4.2,-28.75],toe:Point=[bLiftX,-4.2,-41.15]
const middle={y:-.8,side:1,label:'Asematunneli · Stationstunneln'} as const
export const bMiddleZ=head[2]+(toe[2]-head[2])*(head[1]-middle.y)/(head[1]-toe[1])
const bLift=inclinedLift({head,toe,middle,
  name:'Kaivotalo B',hint:'Vinohissi · Snedhiss',upper:'Kaivokatu',lower:'Kompassitaso'})
export const bLiftWater=bLift.water

export function createCompassLifts(world:(s:number,d:number)=>Point){
  const group=new Group(),art=new Batch(p=>p)
  group.name='Asema-aukio · Kaivotalo · Kompassitaso'
  const finish=passageFinish(art,{stone:0xf4eee2,ceiling:0x9b9792,walls:0x96796b,way:0xb6aca7},2.86)
  const signs=concourseSigns(art,'Rautatientori','Järnvägstorget')
  const a=createLiftCar({cx:aLiftX,cz:-86.35,depth:1.04,width:.85,door:.55,upperSide:-1,levels:[4.14,-4.2],
    intermediate:{y:-.8,label:'Asematunneli · Stationstunneln'},travel:7.2,name:'Asema-aukio A',cab:'Hissi A',hint:'Hissi · Hiss',
    destinations:['Asema-aukio · Stationsplatsen','Kompassitaso · Kompassplanet']})
  const b=bLift.create()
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
