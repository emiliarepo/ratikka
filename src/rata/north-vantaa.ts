import type {Group} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../metro/escalator/index.js'
import {Batch,paint,xyz,type LinePose,type Point} from '../view/mesh.js'
import {accessDeck} from './access.js'
import {islandSigns} from './rail-signs.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'

type Entrance=LinePose & {exit:string,street:number,run:number}
type Station={ids:string[],name:string,sv:string,entries:Entrance[],shells:string[]}
function entrance(exit:string,x:number,z:number,y:number,tx:number,tz:number,run:number,street:number):Entrance{
  const length=Math.hypot(tx,tz)
  return {exit,x,z,y,tx:tx/length,tz:tz/length,run,street}
}
export const kivistoEntries=[
  entrance('Vantaankoskentie',-5542.9,-16047.8,48.46,-.74,.673,16,56),
  entrance('Topaasiaukio',-5449.4,-16133.3,48.46,-.74,.673,13,55.75),
  entrance('Keimolantie',-5362.7,-16211.2,48.46,.74,-.673,13,55.3)
]
export const stations:Station[]=[
  {ids:['w479872576','w89890674'],name:'Vantaankoski',sv:'Vandaforsen',shells:['218121306','218121962','218119986'],entries:[
    entrance('Martinkyläntie',-5371.1,-12863,36.67,.389,.921,25,43.6),
    entrance('Monsaksenraitti',-5432.45,-13020,37.05,-.36,-.933,20,44.1)]},
  {ids:['w462393193','w311774580'],name:'Vehkala',sv:'Veckal',shells:[],entries:[
    entrance('Härkähaantie · Sanomatie',-5638,-13978,40.68,.176,.984,19,32.62),
    entrance('Härkähaantie · Sanomatie',-5626.3,-13911.1,40.77,-.176,-.984,19,32.62)]},
  {ids:['w462399265','w322325718'],name:'Leinelä',sv:'Lejle',shells:['322325720','1556193488','1556193489'],entries:[
    entrance('Leineläntie',5083.9,-17057.5,34.27,-.924,-.382,22,41.45),
    entrance('Leinelän puistotie',5273.3,-16978.5,34.54,.924,.382,20,41.65)]},
  {ids:['w320317137','w462050776'],name:'Kivistö',sv:'Kivistö',shells:['320317131','320317134','452947236'],entries:kivistoEntries}
]
const stationFor=(ids:string[])=>stations.find(s=>s.ids.some(id=>ids.includes(id)))
export function northOpenings(ids:string[]){
  const station=stationFor(ids)
  if(station?.name!=='Vehkala')return
  const pose=station.entries[0]
  const holes=station.entries.flatMap(p=>{
    const sign=p===pose?1:-1
    const s=(p.x-pose.x)*pose.tx+(p.z-pose.z)*pose.tz
    const r=(p.z-pose.z)*pose.tx-(p.x-pose.x)*pose.tz
    return [{s:s+sign*p.run/2,r:r-sign*1.25,w:2.45,l:p.run},
      {s:s+sign*(p.run-2),r:r+sign*1.35,w:2.1,l:2.6}]
  })
  return {pose,holes,colour:0xb4afa4}
}
type Island={ids:string[],points:Point[],seams?:number[],faces?:number[][]}
export function northIsland(island:Island,islands:Island[]){
  const {ids,points,seams}=island
  const station=stationFor(ids)
  if(!station)return island
  const other=islands.find(row=>row.ids!==ids&&stationFor(row.ids)===station)
  if(!other)return island
  const shared=new Set(seams)
  // The compiler samples the two sides at different intervals, even on a common edge.
  const boundary=points.map(([x,,z])=>other.points.some(([u,,v],i)=>{
    if(!i)return false
    const [a,,b]=other.points[i-1],dx=u-a,dz=v-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    return Math.hypot(x-a-t*dx,z-b-t*dz)<.01
  }))
  for(let i=1;i<points.length;i++){
    if(boundary[i-1]&&boundary[i])shared.add(i-1)
  }
  return {...island,seams:[...shared]}
}

type Walker={x:number,y:number,z:number}
export function northVantaa(ids:Set<string>,m:Batch,root:Group){
  const walks:ReturnType<typeof accessDeck>[]=[],lifts:StationLift[]=[],shells:string[]=[]
  const banks:ReturnType<typeof createEscalator>[]=[],rides:((w:Walker,dt:number)=>void)[]=[]
  const cuts:Entrance[]=[]
  const benches:LinePose[]=[]
  function seats(p:LinePose,s:number){
    const [x,y,z]=xyz(p,0,0,s)
    benches.push({...p,x,y,z})
    for(const side of [-1,1]){
      for(const end of [-1,1])m.axis(p,side*.32,.23,s+end*1.14,.11,.46,.12,0x535a5c)
      for(let j=-2;j<=2;j++){
        m.axis(p,side*.35,.46,s+j*.58,.56,.08,.54,0xa7abad)
        m.axis(p,side*.12,.72,s+j*.58,.08,.53,.54,0x878e91)
      }
    }
  }
  const steel=0x46525b,light=0xfff6d8
  const glass=new Batch()
  let clock=0
  for(const station of stations){
    if(!station.ids.some(id=>ids.has(id)))continue
    const {name,sv,entries}=station
    shells.push(...station.shells.map(id=>'bw'+id))
    if(name==='Kivistö'){
      for(const s of [-26,-56,46,74])seats(entries[1],s)
    }
    if(name==='Vehkala'){
      const p=entries[0],signs=islandSigns(name,sv,root,m)
      m.axis(p,0,4.52,34,10.25,.18,100,steel)
      for(const side of [-1,1]){
        m.axis(p,side*4.86,4.38,34,.16,.22,100,0x686f75)
        m.axis(p,side*3.85,4.4,34,.15,.06,99,light)
        for(let s=-14;s<=82;s+=8){
          m.post(xyz(p,side*2.85,0,s),.093,4.5,steel)
          m.beam(xyz(p,side*2.85,3.15,s),xyz(p,side*4.64,4.42,s),.12,.14,steel)
          m.axis(p,side*2.85,4.26,s,.21,.23,8,steel)
        }
      }
      for(const s of [-10,34,78])seats(p,s)
      for(const s of [-9,33,78]){
        const [x,y,z]=xyz(p,0,0,s)
        signs({...p,x,y,z},4.51)
      }
    }
    for(const [index,p] of entries.entries()){
      const {run,street,exit,tx,tz}=p,rise=street-p.y,down=rise<0,hall=name==='Kivistö'
      const id=name+' '+exit+' '+index
      const at=(r:number,s:number,h=0)=>xyz(p,r,h,s)
      function link(a:Point,b:Point,width:number,steps=0){
        walks.push(accessDeck({id,points:[a,b],width,steps,covered:false},m))
      }
      const stair=hall?0:-1.25,shaft=down?run-2:run+4,cross=down?run+15:shaft+3
      link(at(stair,0),at(stair,run,rise),hall?1.5:2.45,Math.ceil(Math.abs(rise)/.16))
      if(down||hall)cuts.push(p)
      if(hall){
        for(const side of [-1,1]){
          const r=side*1.52,bank=createEscalator({run,rise,width:1.42,quality:'light',lanes:1,singleDirection:side===1?1:-1})
          bank.group.position.set(...at(r,0))
          bank.group.rotation.y=Math.atan2(-tz,tx)
          banks.push(bank)
          root.add(bank.group)
          const speed=escalatorSpeed(run,rise)*side
          function lane(x:number,z:number,y:number){
            const s=(x-p.x)*tx+(z-p.z)*tz
            if(s<0||s>run||Math.abs((z-p.z)*tx-(x-p.x)*tz-r)>.71)return
            if(Math.abs(y-p.y-escalatorHeight(s,run,rise))<.62)return s
          }
          walks.push((x,z,y)=>{
            const s=lane(x,z,y)
            return s===undefined?null:{x,z,y:p.y+escalatorHeight(s,run,rise),blocked:false,kind:'steps',id,object:p}
          })
          rides.push((w,dt)=>{
            const s=lane(w.x,w.z,w.y)
            if(s===undefined)return
            const ds=dt*speed
            w.x+=tx*ds
            w.z+=tz*ds
            w.y=p.y+escalatorHeight(Math.min(run,Math.max(0,s+ds)),run,rise)
          })
        }
      }
      const cars=hall?[-1.28,1.28]:[1.35]
      for(const r of cars){
        const [x,,z]=at(r,shaft)
        lifts.push({id:id+' '+r,center:[x,z],direction:down?[-tx,-tz]:[tx,tz],
          levels:down?[p.y,street]:[street,p.y],hint:name,destinations:down?['1 · 2',exit]:[exit,'1 · 2']})
      }
      if(name==='Vantaankoski'||name==='Leinelä'){
        link(at(1.35,-1),at(1.35,shaft-1.24),2.65)
        link(at(stair,-2),at(stair,0),2.45)
      }
      if(hall){
        link(at(0,run,rise),at(0,shaft-1.3,rise),7.8)
        for(const side of [-1,1])link(at(side*3.1,run+1,rise),at(side*3.1,cross,rise),1.6)
      }else link(at(stair,run,rise),at(stair,cross,rise),2.45)
      for(const r of cars)link(at(r,shaft+1.24,rise),at(r,cross,rise),2.4)
      const reach=hall?(index===2?16:11):down?25:20
      if(!down||index===0)link(at(-reach,cross,rise),at(reach,cross,rise),4)
      if(!down&&!hall){
        const ends=name==='Vantaankoski'?(index?[[30,43.8],[45,43.6]]:[[27,43.4],[29,43.7]]):
          (index?[[61,42.2],[38,39.8]]:[[24,40.7],[44,36]])
        for(const side of [-1,1]){
          const [distance,height]=ends[side<0?0:1]
          const a=side*reach,b=side*distance
          const stairs=name==='Leinelä'&&!index&&side===1
          link(at(a,cross,rise),at(b,cross,height-p.y),4,stairs?34:0)
          for(const edge of [-1,1]){
            if(stairs&&edge===1)continue
            const s=cross+edge*1.94
            m.beam(at(a,s,rise+1.12),at(b,s,height-p.y+1.12),.08,.08,steel)
            for(let d=0;d<distance-reach;d+=2){
              m.post(at(a+side*d,s,rise+(height-street)*d/(distance-reach)),.045,1.12,steel)
            }
          }
        }
        if(name==='Leinelä'&&!index){
          const [x,,z]=at(20,cross+3.6)
          lifts.push({id:'Leinelä Leineläntori',center:[x,z],direction:[-tx,-tz],
            levels:[street,36.3],hint:'Leinelä',destinations:['1 · 2','Leineläntori']})
          link(at(20,cross+1.6,rise),at(20,cross+2.36,rise),2.8)
          link(at(20,cross+4.84,36.3-p.y),at(20,cross+10,36.3-p.y),2.8)
        }
      }
      const accent=hall?[0x993822,0x346458,0x88503a][index]:name==='Leinelä'?0x257561:steel
      if(!down){
        for(const edge of [-1,1]){
          const r=edge*2.7
          const end=hall?run+.25:run+5
          for(let s=0;s<end;s+=hall?.42:3){
            const h=hall?rise:rise*s/(run+5)
            m.axis(p,r,h+1.94,s,.095,3.88,.12,accent)
          }
          glass.quad(at(r,0,hall?rise:0),at(r,0,hall?rise+3.85:3.85),at(r,end,rise+3.85),at(r,end,rise),0x6e9fa8)
          m.beam(at(r,0,hall?rise+3.9:3.9),at(r,run+5,rise+3.9),.22,.23,accent)
          if(!hall){
            const s=cross+edge*1.94
            for(const side of [-1,1]){
              const start=edge<0?2.7:0
              const end=name==='Leinelä'&&!index&&side===1&&edge===1?18.6:reach
              for(const h of [.48,1.12])m.beam(at(side*start,s,rise+h),at(side*end,s,rise+h),.073,.073,steel)
              for(let d=start;d<end;d+=2)m.post(at(side*d,s,rise),.046,1.12,steel)
              m.axis(p,side*13,rise/2-1,s,.65,rise+2,.65,0xa9a7a1)
            }
          }
        }
        if(hall){
          for(const side of [-1,1]){
            m.axis(p,side*2.7,rise-.83,run/2,.18,1.66,run,0x9b9792)
            m.axis(p,side*2.6,rise+3.72,run/2,.13,.09,run,light)
            for(const end of [0,run+5])m.post(at(side*2.7,end,rise),.095,4,steel)
          }
          m.axis(p,0,rise+3.5,run+5,5.75,.46,.21,accent)
          platformBoard(root,m,p,0,rise+3.34,run+5.15,'J',name,exit)
        }
        m.beam(at(0,0,hall?rise+4:4),at(0,run+5,rise+4),5.65,.18,steel)
      }
      if(down){
        for(const r of [-4,4]){
          m.axis(p,r,rise/2,run+8,1,-rise,10,0x9c9b95)
          for(let j=0;j<7;j++)m.axis(p,r,rise+1.4,run+3.5+j*1.5,1.04,2.8,.26,0x558284)
        }
        m.axis(p,0,rise+3.7,run+8,7.2,.3,10,0x838388)
        for(const r of [-2,2])m.axis(p,r,rise+3.52,run+8,.12,.08,9.8,light)
      }
      for(const r of [-1.4,1.4])m.post(at(r,cross+1.78,rise),.045,3.27,steel)
      for(const r of [-2.6,2.6])m.post(at(r,-1),.065,3.4,steel)
      m.axis(p,0,3.36,-1,5.4,.15,.22,steel)
      m.axis(p,0,3.26,-1,4.9,.04,.16,light)
      platformBoard(root,m,p,0,2.86,-1,'↑',exit,name)
      platformBoard(root,m,p,0,rise+2.9,cross+1.78,'1·2',name,sv)
    }
  }
  const glazing=paint({transparent:true,opacity:.32,depthWrite:false})
  glass.add(root,glazing,'Asemien lasiseinät')
  return {lifts,shells,
    blocked(x:number,z:number){
      return benches.some(p=>Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)<1.53&&Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)<.75)
    },
    surface(x:number,z:number,y:number){
      for(const walk of walks){
        const hit=walk(x,z,y)
        if(hit)return hit
      }
    },
    cut(x?:number,z?:number,size=0){
      let out=''
      for(const p of cuts){
        if(x!==undefined&&z!==undefined&&(x>p.x+50||x+size<p.x-50||z>p.z+50||z+size<p.z-50))continue
        const down=p.street<p.y
        out+=`{vec2 d=worldPos.xz-vec2(${p.x},${p.z}),a=vec2(${p.tx},${p.tz});
          float s=dot(d,a),r=abs(dot(d,vec2(-a.y,a.x)));
          if(s>0.0&&s<${(p.run+6).toFixed(1)}&&r<2.6${down?'||abs(s-34.0)<2.0&&r<32.0':''})discard;}`
      }
      return out
    },
    advance(w:Walker,dt:number){
      clock+=dt
      for(const bank of banks)if(Math.abs(w.z-bank.group.position.z)<60)bank.update(clock)
      for(const ride of rides)ride(w,dt)
    },
    dispose(){glazing.dispose();for(const bank of banks)bank.dispose()}
  }
}
