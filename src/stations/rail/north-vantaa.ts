import type {Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {Batch,paint,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck,deckAt,type Walk} from './access.js'
import {islandSigns} from './rail-signs.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'
import {glowing,type StationBatch} from './station-batch.js'
import {coveredBridge,liftTower,slattedStair} from './leinela.js'
import {kivistoEntries} from './kivisto-plan.js'
import {kivistoWays} from './kivisto-ways.js'

type Entrance=LinePose & {exit:string,exitSv:string,street:number,run:number}
type Station={ids:string[],sv:string,shells:string[]} & (
  {name:'Kivistö',entries:typeof kivistoEntries} |
  {name:'Vantaankoski'|'Vehkala'|'Leinelä',entries:Entrance[]}
)
function entrance(exit:string,exitSv:string,x:number,z:number,y:number,tx:number,tz:number,run:number,street:number):Entrance{
  const length=Math.hypot(tx,tz)
  return {exit,exitSv,x,z,y,tx:tx/length,tz:tz/length,run,street}
}
export const stations:Station[]=[
  {ids:['w479872576','w89890674'],name:'Vantaankoski',sv:'Vandaforsen',shells:['218121306','218121962','218119986'],entries:[
    entrance('Martinkyläntie','Mårtensbyvägen',-5371.1,-12863,36.67,.389,.921,25,43.6),
    entrance('Monsaksenraitti','Monsasstråket',-5432.45,-13020,37.05,-.36,-.933,20,44.1)]},
  {ids:['w462393193','w311774580'],name:'Vehkala',sv:'Veckal',shells:[],entries:[
    entrance('Härkähaantie · Sanomatie','Oxhagsvägen · Tidningsvägen',-5638,-13978,40.68,.176,.984,19,32.9),
    entrance('Härkähaantie · Sanomatie','Oxhagsvägen · Tidningsvägen',-5626.3,-13911.1,40.77,-.176,-.984,19,32.9)]},
  {ids:['w462399265','w322325718'],name:'Leinelä',sv:'Lejle',shells:['322325720','1556193488','1556193489'],entries:[
    entrance('Leineläntie','Lejlevägen',5083.9,-17057.5,34.27,-.924,-.382,22,41.45),
    entrance('Leinelän puistotie','Lejleallén',5273.3,-16978.5,34.54,.924,.382,20,41.65)]},
  {ids:['w320317137','w462050776'],name:'Kivistö',sv:'Kivistö',shells:['320317131','320317134','452947236'],entries:kivistoEntries}
]
/** Clear glass, and a warm ceiling that shows from the platform at night. */
const dusk={glass:0xc3cfcd,ceiling:0xe3bf6a,frame:0x7a8187,pane:0xa9bcc0}
const vehkala=['w462393193','w311774580']
export const atVehkala=({ids}:{ids:string[]})=>ids.some(id=>vehkala.includes(id))
/** White slabs, a row of granite and the yellow line beside the pavers. */
export const vehkalaBands=[[0,.95,0xdedcd4],[.95,1.12,0x8f9193],[1.12,1.24,0xe0ab38]] as const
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
  return {pose,holes,colour:0x74757a}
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
export function* northVantaa(ids:Set<string>,m:StationBatch,root:Group,level:(x:number,z:number,y:number)=>number){
  const walks:Walk[]=[],lifts:StationLift[]=[]
  let kivisto:(ReturnType<typeof kivistoWays> extends Generator<unknown,infer T,void>?T:never)|undefined
  const cuts:Cut[]=[]
  function seats(p:LinePose,s:number){
    m.solid.whole(()=>{
      for(const side of [-1,1]){
        for(const end of [-1,1])m.solid.axis(p,side*.32,.23,s+end*1.14,.11,.46,.12,0x535a5c)
        for(let j=-2;j<=2;j++){
          m.solid.axis(p,side*.35,.46,s+j*.58,.56,.08,.54,0xa7abad)
          m.solid.axis(p,side*.12,.72,s+j*.58,.08,.53,.54,0x878e91)
        }
      }
    })
  }
  const steel=0x46525b,light=glowing
  /** The guard between stair and lift ends at the shaft. */
  const shaftEdge=15.7
  const glass=new Batch()
  let clock=0
  const pits:Entrance[]=[]
  /** Vehkala's platform bridges the street. Round piers stand beside the road, and glass guards the stair. */
  function underpass(p:Entrance,rise:number,run:number,first:boolean){
    const concrete=0xb3b2ac,under=0x8f9090
    if(first){
      m.axis(p,0,-1.02,34,9.9,.8,29.6,under)
      for(const s of [26.1,41.9]){
        m.axis(p,0,-1.62,s,8.6,.5,1.1,concrete)
        for(const r of [-3,3])m.post(xyz(p,r,rise-.2,s),.42,-rise-1.5,concrete,.42,14)
      }
      for(const r of [-2.2,2.2])m.axis(p,r,-1.46,34,.14,.08,14,light)
    }
    // The platform goes on beside the stair and the lift.
    for(const side of [-1,1])m.axis(p,side*3.77,-1.02,12.6,2.3,.8,13.2,under)
    m.axis(p,-1.25,-1.02,19.24,2.6,.8,.3,under)
    m.axis(p,1.35,-1.02,10.2,2.5,.8,10.6,under)
    for(const [r,a,b] of [[-2.56,.2,run+.1],[.06,.2,shaftEdge]] as const){
      glass.quad(xyz(p,r,.12,a),xyz(p,r,.12,b),xyz(p,r,1.05,b),xyz(p,r,1.05,a),0x7fae8c)
      m.solid.axis(p,r,1.1,(a+b)/2,.06,.06,b-a,steel)
      for(let i=0;i<=8;i++)m.axis(p,r,.55,a+(b-a)*i/8,.05,1.1,.05,steel)
    }
    glass.quad(xyz(p,-2.56,.12,run+.1),xyz(p,.06,.12,run+.1),xyz(p,.06,1.05,run+.1),xyz(p,-2.56,1.05,run+.1),0x7fae8c)
    m.solid.axis(p,-1.25,1.1,run+.1,2.68,.06,.06,steel)
  }
  yield
  for(const station of stations){
    if(!station.ids.some(id=>ids.has(id)))continue
    const {name,sv,entries}=station
    if(name==='Kivistö'){
      kivisto=yield* kivistoWays(m,root)
      lifts.push(...kivisto.lifts)
      cuts.push(...kivisto.cuts)
      continue
    }
    if(name==='Vehkala'){
      const p=entries[0],signs=islandSigns(name,sv,root,m)
      // Glazed centre and outer wings. Wide folded steel soffits carry the signs.
      const half=5.125,post=2.85,inner=1.65,outer=4.05,ceiling=4.43
      for(const [a,b] of [[-half,-outer],[-inner,inner],[outer,half]]){
        glass.quad(xyz(p,a,4.54,-16),xyz(p,b,4.54,-16),xyz(p,b,4.54,84),xyz(p,a,4.54,84),0xafc9c7)
        for(const r of [a,b])m.axis(p,r,4.5,34,.085,.23,100,steel)
      }
      for(let i=0;i<=50;i++)m.axis(p,0,4.52,-16+i*2,2*half,.09,.07,steel)
      for(const side of [-1,1]){
        const r=side*post
        m.axis(p,r,ceiling+.09,34,outer-inner,.18,100,0x939698)
        m.axis(p,side*3.85,4.4,34,.15,.06,99,light)
        for(let s=-14;s<=82;s+=8){
          const [x,y,z]=xyz(p,r,0,s),base=level(x,z,y)-y
          m.solid.axis(p,r,(ceiling+base)/2,s,.24,ceiling-base,1.05,0x353a41)
          m.axis(p,r,base+.09,s,.26,.18,1.07,0x989d9f)
          m.axis(p,r,ceiling-.12,s,.29,.24,1.14,steel)
        }
      }
      for(let s=-14;s<=82;s+=8)m.axis(p,0,4.37,s,2*inner,.16,.16,steel)
      for(const s of [-10,34,78])seats(p,s)
      for(const s of [-9,33,78]){
        const [x,y,z]=xyz(p,0,0,s)
        signs({...p,x,y,z},ceiling)
      }
    }
    yield
    for(const [index,p] of entries.entries()){
      yield
      const {run,street,exit,tx,tz}=p,rise=street-p.y,down=rise<0
      const id=name+' '+exit+' '+index
      const at=(r:number,s:number,h=0)=>xyz(p,r,h,s)
      function link(a:Point,b:Point,width:number,steps=0){
        walks.push(accessDeck({id,points:[a,b],width,steps,covered:false},m))
      }
      const stair=-1.25,shaft=down?run-2:run+4,cross=down?run+5.2:shaft+3
      link(at(stair,0),at(stair,run,rise),2.45,Math.ceil(Math.abs(rise)/.16))
      if(down)cuts.push({p,s:[0,cross],r:[-2.6,2.6]})
      const [x,,z]=at(1.35,shaft)
      lifts.push({id:id+' 1.35',center:[x,z],direction:down?[-tx,-tz]:[tx,tz],
        levels:down?[p.y,street]:[street,p.y],destinations:down?['1 · 2',exit]:[exit,'1 · 2']})
      if(name==='Vantaankoski'||name==='Leinelä'){
        link(at(1.35,-1),at(1.35,shaft-1.24),2.65)
        link(at(stair,-2),at(stair,0),2.45)
      }
      link(at(down?-1.21:stair,run,rise),at(down?-1.21:stair,cross,rise),down?2.77:2.45)
      link(at(down?1.39:1.35,shaft+1.24,rise),at(down?1.39:1.35,cross,rise),2.4)
      const reach=20
      if(!down)link(at(-reach,cross,rise),at(reach,cross,rise),4)
      if(!down){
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
            m.solid.beam(at(a,s,rise+1.12),at(b,s,height-p.y+1.12),.08,.08,steel)
            for(let d=0;d<distance-reach;d+=2){
              m.post(at(a+side*d,s,rise+(height-street)*d/(distance-reach)),.045,1.12,steel)
            }
          }
        }
        if(name==='Leinelä'&&!index){
          const [x,,z]=at(20,cross+3.6)
          lifts.push({id:'Leinelä Leineläntori',center:[x,z],direction:[-tx,-tz],
            levels:[street,36.3],destinations:['1 · 2','Leineläntori']})
          link(at(20,cross+1.6,rise),at(20,cross+2.36,rise),2.8)
          link(at(20,cross+4.84,36.3-p.y),at(20,cross+10,36.3-p.y),2.8)
        }
      }
      if(!down){
        for(const edge of [-1,1]){
          const r=edge*2.7
          const end=run+5
          if(name!=='Leinelä'){
            const bays=Math.ceil(end/3)
            for(const h of [.12,1.1])m.solid.beam(at(r,0,h),at(r,end,rise+h),.11,.1,steel)
            for(let k=0;k<=bays;k++){
              const s=end*k/bays
              const h=rise*s/end
              m.axis(p,r,h+1.94,s,.095,3.88,.12,steel)
            }
            glass.quad(at(r,0),at(r,0,3.85),at(r,end,rise+3.85),at(r,end,rise),0x6e9fa8)
            m.beam(at(r,0,3.9),at(r,run+5,rise+3.9),.22,.23,steel)
          }
          {
            const s=cross+edge*1.94
            for(const side of [-1,1]){
              const start=edge<0?2.7:0
              const end=name==='Leinelä'&&!index&&side===1&&edge===1?18.6:reach
              for(const h of [.48,1.12])m.solid.beam(at(side*start,s,rise+h),at(side*end,s,rise+h),.073,.073,steel)
              for(let d=start;d<end;d+=2)m.post(at(side*d,s,rise),.046,1.12,steel)
              m.axis(p,side*13,rise/2-1,s,.65,rise+2,.65,0xa9a7a1)
            }
          }
        }
        m.beam(at(0,0,4),at(0,run+5,rise+4),5.65,.18,steel)
        if(name==='Leinelä'){
          slattedStair(p,run+5,rise,2.7,m)
          coveredBridge(p,cross,rise,reach,index?undefined:18.4,m,glass)
          liftTower(p,1.35,shaft,0,rise+4.9,m,glass)
          if(!index)liftTower(p,20,cross+3.6,36.3-p.y,rise+4.6,m,glass)
        }else{
          coveredBridge(p,cross,rise,reach,undefined,m,glass,dusk)
          liftTower(p,1.35,shaft,0,rise+4.9,m,glass,dusk)
        }
      }
      if(down){
        underpass(p,rise,run,index===0)
        pits.push(p)
        for(const r of [-2.5,2.5])m.post(at(r,cross,rise),.06,3.3,steel)
        m.axis(p,0,rise+3.3,cross,5.1,.12,.12,steel)
      }else for(const r of [-1.4,1.4])m.post(at(r,cross+1.78,rise),.045,3.27,steel)
      for(const r of [-2.6,2.6])m.post(at(r,-1),.065,3.4,steel)
      m.axis(p,0,3.36,-1,5.4,.15,.22,steel)
      m.axis(p,0,3.26,-1,4.9,.04,.16,light)
      platformBoard(root,m,p,0,2.86,-1,'↑',exit,p.exitSv)
      platformBoard(root,m,p,0,rise+2.9,down?cross:cross+1.78,'1·2',name,sv)
    }
  }
  const glazing=paint({transparent:true,opacity:.32,depthWrite:false})
  glass.add(root,glazing,'Asemien lasiseinät')
  return {lifts,
    surface(x:number,z:number,y:number){
      const hit=deckAt(walks,x,z,y)
      if(hit)return hit
      // Glass closes the openings in the platform at the sides and the end of the stairs.
      if(pits.some(p=>{
        const s=(x-p.x)*p.tx+(z-p.z)*p.tz,r=(z-p.z)*p.tx-(x-p.x)*p.tz
        return Math.abs(y-p.y)<.5&&s>1&&s<p.run+.1&&r>-2.58&&r<.08
      }))return {x,z,y,blocked:true,kind:'steps',id:'Vehkala'}
      return kivisto?.surface(x,z,y)
    },
    cuts,
    advance(w:Walker,dt:number){
      clock+=dt
      kivisto?.advance(w,dt,clock)
    },
    dispose(){glazing.dispose();kivisto?.dispose()}
  }
}
