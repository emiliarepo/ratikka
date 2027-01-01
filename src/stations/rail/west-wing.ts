import {Color,DoubleSide,MeshBasicMaterial,type Group,type MeshBasicMaterial as Lit} from 'three'
import type {Lamp} from '../../render/optics/lamps.js'
import {Batch,group,paint} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {roomLight} from '../../render/room-light.js'
import {floorHeight,hallFloorAt,hallLocal,hallWorld,type Area} from '../../town/landmarks/asema/hall-plan.js'
import {eastBays,squareBays,squareDoors,underpassWay,wing,wingBenches,wingColumns,wingDoors,wingFloor as F,wingGaps,wingPanes,wingShops,wingTop,type Gap} from '../../town/landmarks/asema/wing-plan.js'
import {shopRooms,type Trade} from '../parts/passage/shops.js'
import {Batch as Panels} from '../parts/platforms/frame.js'
import type {Steps} from '../../core/works.js'
import {ROW,drawDial} from './departures.js'
import {stationPrint} from './slabs.js'
import {chalk,lettering,mural,painting,poster,timetable} from './hall-art.js'
import * as has from './hall-furniture.js'
import {Printed,Skin,at,dice,fit,grain,lampsOn,lightUp,sheetOf,shopsByDay,yard,type Facing,type Hole,type RoomLamp} from './hall-kit.js'
import {traceIn,wingRooms} from './hall-rooms.js'
import {wetWays} from './hall-wet.js'
import {imageShare,lampShine,polished,polishedStone,shopGlass,wingDaylight} from './hall-light.js'
import {StationBatch,glowing} from './station-batch.js'

/** Walls, and what they are made of. */
const cream=0xe8dec8,moulding=0xefe5cf,dado=0x6d645a,granite=0x77706a,ceiling=0x5b5d5f,terrazzo=0x7a7672,oak=0x9a6a3a,oakDark=0x6f4726
const bronze=0x43362a,iron=0x232527,steel=0xa7abac,brass=0xb9904e,matt=0x2c2d2e
type Side='north'|'south'|'west'|'east'
const sides:readonly Side[]=['north','south','west','east']
const inward:Record<Side,Facing>={north:'south',south:'north',west:'east',east:'west'}
/** The line of a wall, and how a place on it is counted from its western or northern end. */
const line=(a:Area,side:Side)=>({north:a.v0,south:a.v1,west:a.u0,east:a.u1})[side]
const start=(a:Area,side:Side)=>side==='north'||side==='south'?a.u0:a.v0

// Names are ours. The real shops change, and their names are trademarks.
const signs=['↑  Raiteet · Spår · Tracks  1–19','↑  Raiteet · Spår  12–19    WC  ↑','←  Raiteet · Spår  12–19      ↑  1–11','Raiteet · Spår  1–11  →',
  '↑  Elielinaukio · Elielplatsen','Lokerot · Skåp · Lockers    WC','↑  Metro    Kaivokatu · Brunnsgatan','Kauppakuja · Butiksgränden',
  '↓  Kellari · Källare','Löytötavarat · Hittegods','Matkapalvelu · Resetjänst','Vuoronumero · Könummer'] as const
const names:readonly (readonly [string,string,string])[]=[
  ['Baari Laituri Nolla','#3a231b','#f2cf8e'],['Mitä me unohdimme · museo','#efe9dc','#2b2d33'],['Apteekki Yskä & Kuume','#1f6b4f','#ffffff'],
  ['Kahvila Pysäkki 1','#33463c','#f4e3b5'],['Matkapalvelu Perille','#22344f','#ffffff'],['Autovuokraamo Neljä Pyörää','#c9542b','#ffffff'],
  ['Portaat  A–B · Trappor','#4a3a28','#f1e6cf'],['WC  2 €','#14305c','#ffffff']
]

/** Metres round the eye within which the wing is drawn, and built a little earlier. */
const SEEN=75,EARLY=170,AT_ONCE=9
/** The rooms are lit already, so lamps that move with the crowd only add a little warmth. */
const SOFT=.12

/** The dial of a clock, drawn anew every minute. */
function face(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=ROW
  const c=canvas.getContext('2d')
  if(!c)throw Error('A station clock requires a 2D canvas context')
  const map=stationPrint(canvas)
  return {map,draw(time:number){drawDial(c,0,0,time);map.needsUpdate=true}}
}

/** The west wing of Helsinki Central: Postihalli, the open gateway, the shopping hallway with its rooms, and the two halls across it. */
export function westWing(parent:Group,lit:Lit,lamps:Lamp[]){
  const root=group('Päärautatieaseman länsisiipi'),front=group('Länsisiiven ikkunat'),m=new StationBatch(),wet=wetWays(),disposables:{dispose():void}[]=[]
  const reflected:Group['children']=[]
  let job:Steps|undefined,ready=false,minute=-1,dial:ReturnType<typeof face>|undefined
  const far=new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),day=new Color(0x8f979a),night=new Color(0xffffff)
  let shut:Group['children'][number]|null=null,shopLight:ReturnType<typeof shopsByDay>|undefined
  disposables.push(far)

  /** Frames of the real windows. Behind them lies a dim picture of a lit room, for as long as the rooms are not drawn. */
  function windows(){
    const bars=new Batch(),panes=new Batch(),d=dice(11)
    const bay=(side:'west'|'east',v:number,u:number,half:number,low:number,high:number,door=false)=>{
      const s=side==='west'?-1:1
      const box=(dv:number,h:number,w:number,t:number,deep:number,ink:number,out=0)=>bars.axis(yard,u+s*out,h,-(v+dv),deep,t,w,ink)
      if(!door){
        for(let i=0;i<=3;i++)box(-half+i*half*2/3,(low+high)/2,i%3?.06:.12,high-low,.12,bronze)
        for(const h of [low+.05,low+(high-low)*.66,high-.05])box(0,h,half*2,.08,.11,bronze)
        box(0,low-.07,half*2+.16,.12,.26,0xcbb7a4,.08)
      }
      const a=door?low:low+.1
      for(let k=0;k<3;k++){
        const ink=new Color([0xf0c98a,0xe4b06e,0xcfa77c,0x8d7259][Math.floor(d.next()*4)]).multiplyScalar(.55+.3*d.next()),x=v-half+k*half*2/3
        panes.quad(at(u-s*.05,x,a),at(u-s*.05,x+half*2/3,a),at(u-s*.05,x+half*2/3,high),at(u-s*.05,x,high),ink)
      }
    }
    for(const v of eastBays.windows)bay('east',v,-82.42,1.42,4.27,8.61)
    for(const v of eastBays.doors)bay('east',v,-82.42,1.42,4.2,8.61,true)
    for(const v of squareBays)bay('west',v,-104.38,1.4,4.64,7.02)
    for(const v of squareDoors){bay('west',v,-104.6,1.22,4.2,7.2,true);bay('west',v,-104.6,1.22,8.01,13.17)}
    bars.add(front,roomLight(paint(),-10),'Länsisiiven ikkunoiden puitteet')
    shut=panes.add(front,far,'Länsisiiven ikkunat kaukaa')
    parent.add(front)
  }
  windows()

  function* build():Steps{
    const floor=new Skin(2.3),walls=new Skin(3.1),glass=new Batch(),print=new Printed(),art=new Printed(),dials=new Printed(),light:RoomLamp[]=[]
    const box=(u:number,v:number,h:number,w:number,d:number,t:number,ink:number)=>m.axis(yard,u,h,-v,w,t,d,ink)
    const hard=(u:number,v:number,h:number,w:number,d:number,t:number,ink:number)=>m.solid.axis(yard,u,h,-v,w,t,d,ink)
    const sheet=(u0:number,v0:number,u1:number,v1:number,low:number,high:number,ink=0xc9dde0)=>glass.quad(at(u0,v0,low),at(u1,v1,low),at(u1,v1,high),at(u0,v0,high),ink)
    const lamp=(room:Area,u:number,v:number,h:number,power:number)=>{light.push({u,v,h,power:power*(room===wing.bar?2.4:1),room})}
    /** Somebody who walks here carries the light of a real lamp. */
    const real=(u:number,v:number,h:number,reach:number,power:number)=>m.lamp(at(u,v,h),reach,power*SOFT)
    const wide=initialLevel.compact?1024:2048
    const board=sheetOf([...signs.map(t=>lettering(t)),...names.map(([t,back,ink])=>lettering(t,back,ink)),
      lettering('Liput · Biljetter · Tickets','#1c5a3c'),lettering('Juomat · Drycker · Drinks','#6e1f1f')],2,1024,64)
    const pictures=sheetOf([mural(1),mural(2),mural(3),mural(4),...Array.from({length:10},(_,i)=>painting(i)),
      painting(10),painting(11),
      poster(['Hiljaa hyvä tulee','kunhan tulee ennen lähtöä'],'#2d5a52','#f6e6bd',1),poster(['Pulla lämmin','juna myöhässä'],'#a8442f','#fff2d6',2),
      poster(['Talviaika','mutta kello käy'],'#2b3a5f','#f4d98c',3),poster(['Kuka jätti sateenvarjon?','Kysy löytötavaroista'],'#e3c15a','#33281a',4),
      chalk(['Tänään','lohikeitto','ja ruisleipä','jonoa: jonkin verran','juna odottaa?','ei odota'],'#20241f','#efe9d8'),chalk(['Yskä?','kuume?','molemmat?','ota numero','ja istu','Hyvää uutta vuotta'],'#17503b','#f2f6ea')],4,wide,wide/8)
    // The murals are metres wide and people walk right past them, so they have a sheet of their own. Phones keep the small ones.
    const murals=initialLevel.compact?undefined:sheetOf([mural(1,3),mural(2,3),mural(3,3),mural(4,3)],2,3072,768),large=new Printed()
    const onWall:typeof pictures.hang=(into,i,...rest)=>murals&&i<4?murals.hang(large,i,...rest):pictures.hang(into,i,...rest)
    const sign=(i:number,u:number,v:number,h:number,w:number,facing:Facing,hung=false)=>{
      const t=w/8,side=facing==='north'||facing==='south',s=facing==='south'||facing==='east'?1:-1
      box(u,v,h,side?w+.08:.09,side?.09:w+.08,t+.08,iron)
      board.hang(print,i,u+(side?0:s*.055),v+(side?s*.055:0),h,w,t,facing)
      if(hung)for(const k of [-.4,.4])box(u+(side?k*w:0),v+(side?0:k*w),h+t/2+.5,.02,.02,1,iron)
    }
    const times=sheetOf([timetable('Lähtevät · Avgående · Departures','#14305c',1),timetable('Saapuvat · Ankommande · Arrivals','#b5522d',2,11)],2,wide,wide/3),tables=new Printed()
    /** A timetable in its case, half as wide again as it is tall. */
    const timesAt=(i:0|1,u:number,v:number,h:number,w:number,facing:Facing)=>{
      const side=facing==='north'||facing==='south',s=facing==='south'||facing==='east'?1:-1,t=w/1.5
      box(u+(side?0:s*.03),v+(side?s*.03:0),h,side?w+.12:.06,side?.06:w+.12,t+.12,iron)
      times.hang(tables,i,u+(side?0:s*.066),v+(side?s*.066:0),h,w,t,facing)
    }
    /** A framed picture on a wall. */
    const hang=(i:number,u:number,v:number,h:number,w:number,t:number,facing:Facing,frame=oakDark)=>{
      const side=facing==='north'||facing==='south',s=facing==='south'||facing==='east'?1:-1
      box(u+(side?0:s*.02),v+(side?s*.02:0),h,side?w+.1:.04,side?.04:w+.1,t+.1,frame)
      onWall(art,i,u+(side?0:s*.045),v+(side?s*.045:0),h,w,t,facing)
    }

    /** A square clock. They all show the same minute, so they share a dial. */
    const clock=(u:number,v:number,h:number,size:number,facing:Facing)=>{
      const f=fit(m,u,v,h,facing),s=size/2-.05
      f.soft.box(0,-size/2,.04,size,size,.08,iron)
      dials.sheet([f.p(-s,-s,.085),f.p(s,-s,.085),f.p(s,s,.085),f.p(-s,s,.085)],[0,0,1,0,1,1,0,1])
    }
    /** A machine with its name over the screen. */
    function machine(u:number,v:number,facing:Facing,ink:number,kind:'tickets'|'drinks',seed:number){
      const h=floorHeight(u,v),deep=kind==='tickets'?.225:.4,{p}=fit(m,u,v,h,facing),[x,,z]=p(0,0,deep),q=hallLocal(x,z)
      has.machine(fit(m,u,v,h,facing),ink,kind,seed)
      board.hang(print,kind==='tickets'?20:21,q.u,q.v,h+(kind==='tickets'?1.58:1.8),kind==='tickets'?.56:.8,kind==='tickets'?.07:.1,facing)
    }

    // ---- Openings of the plan in the walls that they go through
    const panes={west:wingPanes.west,east:wingPanes.east}
    const crossing=(a:Area,side:Side)=>(g:Pick<Gap,'along'|'at'|'from'|'to'>)=>{
      const across=side==='north'||side==='south',x=line(a,side),low=Math.min(g.from,g.to),high=Math.max(g.from,g.to),from=across?a.u0:a.v0,to=across?a.u1:a.v1
      return (g.along==='v')===across&&x>=low&&x<=high&&g.at>from&&g.at<to
    }
    function holes(a:Area,side:Side,base:number):Hole[]{
      const from=start(a,side),goes=crossing(a,side),list:Hole[]=[]
      for(const g of wingGaps)if(goes(g)){
        // A wall of glass stands across the whole hallway.
        const half=g.leaves==='glass'?1.8:g.half
        list.push({from:g.at-half-from,to:g.at+half-from,low:base,high:base+(g.head??3)})
      }
      for(const d of wingDoors)if(goes(d))list.push({from:d.at-d.half-from,to:d.at+d.half-from,low:base,high:base+2.85})
      const x=line(a,side)
      if(Math.abs(x+94.6)<.2)for(const [v0,v1] of panes.west)if(v0>a.v0-.5&&v1<a.v1+.5)list.push({from:v0-from,to:v1-from,low:base+.42,high:base+3})
      if(Math.abs(x+90.7)<.2)for(const [v0,v1] of panes.east)if(v0>a.v0-.5&&v1<a.v1+.5)list.push({from:v0-from,to:v1-from,low:base+.42,high:base+3})
      if(side==='east'&&x===wing.travel.u1)for(const v of eastBays.windows)if(v>a.v0+1&&v<a.v1-1)list.push({from:v-1.38-from,to:v+1.38-from,low:4.5,high:8.2})
      if(side==='west'&&x===wing.bar.u0)for(const v of squareBays)if(v>a.v0+1&&v<a.v1-1)list.push({from:v-1.38-from,to:v+1.38-from,low:4.72,high:6.95})
      return list
    }
    interface Look {top:number;ink:number;floor:number;ceiling:number;dado?:number;high?:number;skip?:readonly Side[];base?:number;level?:boolean;
      /** A hole in the floor, from the north wall southwards. */
      cut?:Area}
    /** Floor, ceiling and four walls of a room, with every opening of the plan in them, a skirting and a rail over the tiles. */
    function room(a:Area,{top,ink,floor:ground,ceiling:over,dado:tiles,high=1.7,skip=[],base=F,level=true,cut:open}:Look){
      const pieces=open?[{...a,u1:open.u0},{...a,u0:open.u1},{...a,u0:open.u0,u1:open.u1,v0:open.v1},{...a,u0:open.u0,u1:open.u1,v1:open.v0}]:[a]
      for(const piece of pieces)floor.flat(piece,base,ground,!open,level?undefined:(u,v)=>floorHeight(u,v))
      walls.flat(a,top,over)
      for(const side of sides){
        if(skip.includes(side))continue
        // Two rooms that meet in one line have a wall each. They stand a hair apart, or their paint would flicker.
        const s=side==='north'||side==='west'?1:-1,x=line(a,side)+s*.004,from=start(a,side),long=side==='north'||side==='south',length=long?a.u1-a.u0:a.v1-a.v0,cut=holes(a,side,base)
        const low=base-(level?0:.1)
        if(tiles===undefined)long?walls.wall(a.u0,x,a.u1,x,low,top,ink,cut):walls.wall(x,a.v0,x,a.v1,low,top,ink,cut)
        else{
          const lower=cut.map(h=>({...h,high:Math.min(h.high,base+high)})).filter(h=>h.low<base+high),upper=cut.map(h=>({...h,low:Math.max(h.low,base+high)})).filter(h=>h.high>base+high)
          for(const [l,h,c,q,e] of [[low,base+high,tiles,lower,{foot:true}],[base+high,top,ink,upper,{head:true}]] as const)
            if(long)walls.wall(a.u0,x,a.u1,x,l,h,c,q,e)
            else walls.wall(x,a.v0,x,a.v1,l,h,c,q,e)
        }
        // Skirting and rail between the openings. The rail also stops at the frame of a mural.
        const murals=long||s<0?[]:wingBenches.filter(b=>Math.abs(b.u0-x)<.2&&b.v0>=a.v0&&b.v1<=a.v1).map(b=>({from:b.v0-from,to:b.v1-from,low:F+1.1,high:F+3}))
        const strip=(h:number,t:number,deep:number,c:number)=>{
          let from0=0
          const run=(p:number,q:number)=>{if(q-p>.03){const mid=from+(p+q)/2;long?box(mid,x+s*deep/2,h,q-p,deep,t,c):box(x+s*deep/2,mid,h,deep,q-p,t,c)}}
          for(const o of [...cut,...murals].filter(o=>o.low<h&&o.high>h).sort((p,q)=>p.from-q.from)){run(from0,o.from);from0=Math.max(from0,o.to)}
          run(from0,length)
        }
        strip(base+.06,.12,.03,tiles===undefined?0x4a4038:0x3c3833)
        if(tiles!==undefined)strip(base+high+.02,.06,.045,moulding)
      }
    }
    /** The sides and the lintel of an opening, between the walls of the two rooms. */
    function lining(g:Gap,ink:number){
      // Only the rooms that it joins. A room beside them that ends a little earlier would give it a lining in the plane of their walls.
      const edges=[...Object.values(wing),{u0:-103.6,u1:-82.25,v0:-51.6,v1:-38.2}].filter(a=>g.along==='v'?g.at>a.u0&&g.at<a.u1:g.at>a.v0&&g.at<a.v1)
        .flatMap(a=>g.along==='v'?[a.v0,a.v1]:[a.u0,a.u1]).filter(x=>x>=g.from&&x<=g.to)
      const a=Math.min(...edges),b=Math.max(...edges),half=g.leaves==='glass'?1.8:g.half,head=g.head??3
      const middle=(a+b)/2,h=g.along==='v'?floorHeight(g.at,middle):F
      if(b-a<.02)return {a,b,h,head}
      // It reaches a little under both rooms, so that no slit is left.
      const c=a-.03,d=b+.03,strip=g.along==='v'?{u0:g.at-half,u1:g.at+half,v0:c,v1:d}:{u0:c,u1:d,v0:g.at-half,v1:g.at+half}
      floor.flat(strip,h+.002,matt,false)
      for(const s of [-1,1]){
        const x=g.at+s*half
        g.along==='v'?walls.wall(x,a,x,b,h,h+head,ink,[],{foot:true}):walls.wall(a,x,b,x,h,h+head,ink,[],{foot:true})
      }
      walls.flat(strip,h+head,ink,false)
      return {a,b,h,head}
    }
    yield

    // ---- The rooms
    const {post,gate,porchSouth,south,hall,porchEast,north,porchNorth,end,bar,services,travel,alcove,museum,pharmacy,cafe}=wing
    const hallway={top:wingTop.rooms,ink:cream,floor:terrazzo,ceiling,dado}
    const shopFronts=(a:Area,side:'west'|'east')=>Object.values(wingShops).filter(s=>s.v0>a.v0-1&&s.v1<a.v1+1&&(s.u0<-95)===(side==='west'))
    room(post,{...hallway,level:false,skip:['south','west','east']})
    room(porchSouth,{...hallway,skip:[]})
    room(south,hallway)
    room(north,{...hallway,skip:['west','east']})
    room(porchNorth,{...hallway,level:false})
    yield
    // Where a shop stands behind its own glass, the hallway has no wall below its lintel.
    for(const [a,side] of [[post,'west'],[post,'east'],[north,'west'],[north,'east']] as const){
      const x=line(a,side),cut=[...holes(a,side,F),...shopFronts(a,side).map(s=>({from:s.v0-a.v0,to:s.v1-a.v0,low:F,high:F+3.02}))]
      const lower=cut.map(h=>({...h,high:Math.min(h.high,F+1.7)})).filter(h=>h.low<F+1.7),upper=cut.map(h=>({...h,low:Math.max(h.low,F+1.7)})).filter(h=>h.high>F+1.7)
      walls.wall(x,a.v0,x,a.v1,F-.05,F+1.7,dado,lower,{foot:true})
      walls.wall(x,a.v0,x,a.v1,F+1.7,wingTop.rooms,cream,upper,{head:true})
    }
    room(bar,{top:wingTop.rooms,ink:0x66765f,floor:0x7d6042,ceiling:0x6c645a,dado:0x3d2a1e,high:1.15})
    room(services,{top:7.6,ink:0xdfe3e1,floor:0x9a9891,ceiling:0xe6e6e2,dado:0x7d94a3,high:1.3})
    room(travel,{top:wingTop.rooms,ink:0xe4e4df,floor:0x8d8578,ceiling:0xd9d9d4})
    yield
    room(alcove,{top:7.4,ink:cream,floor:terrazzo,ceiling:0xcfc9bb,dado})
    room(museum,{top:wingTop.rooms,ink:0xf0ede6,floor:0x8b7a63,ceiling:0x33353a})
    room(pharmacy,{top:wingTop.rooms,ink:0xeef1ee,floor:0xb4b3ac,ceiling:0xe9ebe9})
    room(cafe,{top:wingTop.rooms,ink:0xd9c9a8,floor:0x75593d,ceiling:0x4a4039,dado:0x33463c,high:1.2})
    yield
    room(hall,{top:wingTop.hall,ink:cream,floor:0x6d6a68,ceiling:0xcabf9f,dado:granite,high:.95})
    room(porchEast,{top:8.4,ink:0xcbb79c,floor:matt,ceiling:0xb9a98e,dado:granite,high:.95})
    room(end,{top:wingTop.end,ink:cream,floor:terrazzo,ceiling:0xc9c2b2,dado:granite,high:1.1,base:4.1,cut:underpassWay})
    room(gate,{top:wingTop.gate,ink:0x8b857b,floor:0x7c7873,ceiling:0x55585c,dado:0x94897f,high:.9,skip:['west','east']})
    yield
    for(const g of wingGaps){
      const {a,b,h,head}=lining(g,g.leaves==='oak'?oakDark:g.leaves==='glass'?iron:moulding),s=g.along==='v'
      if(g.half<1.7&&!g.leaves){
        // Oak round the openings of the rooms.
        for(const x of [a,b])for(const k of [-1,1]){
          box(s?g.at+k*(g.half+.05):x,s?x:g.at+k*(g.half+.05),h+head/2,s?.12:.07,s?.07:.12,head,oak)
          if(k>0)box(s?g.at:x,s?x:g.at,h+head+.06,s?g.half*2+.24:.08,s?.08:g.half*2+.24,.14,oak)
        }
      }
      if(g.leaves==='oak'){
        // Leaves with panes stand open against the sides.
        const mid=(a+b)/2,f=fit(m,s?g.at:mid,s?mid:g.at,h,s?'south':'east')
        f.hard.box(0,head-.02,0,g.half*2+.2,.14,.3,oakDark)
        for(const k of [-1,1]){
          const x=k*(g.half-.05)
          f.hard.box(x,.02,.48,.05,head-.1,.86,oak)
          for(let i=0;i<4;i++)f.soft.box(x-k*.028,.45+i*.55,.48,.006,.42,.56,i?0xb7a27a:oakDark)
          f.soft.box(x-k*.05,.95,.84,.03,.5,.03,brass)
        }
      }
      if(g.leaves==='glass'){
        const mid=(a+b)/2,f=fit(m,g.at,mid,h,'south')
        f.hard.box(0,head-.14,0,3.62,.16,.2,iron)
        for(const k of [-1,1]){
          f.hard.box(k*1.32,0,0,.06,head-.1,.1,iron);f.soft.box(k*1.79,0,0,.05,head-.1,.1,iron)
          f.hard.box(k*1.55,0,0,.44,.1,.06,iron);f.soft.box(k*1.55,.95,0,.44,.05,.05,steel)
          // The leaf has slid open behind the fixed pane.
          f.soft.box(k*1.36,.02,.09,.04,head-.2,.04,iron);f.soft.box(k*1.56,1,.09,.42,.04,.03,steel)
          sheet(g.at+k*1.34,mid,g.at+k*1.78,mid,h+.1,h+head-.14)
        }
        f.glow.box(0,head-.22,.11,.24,.05,.02,0x68d07a)
      }
    }
    // Frames and glass of the windows to the hallway.
    for(const [list,u,face] of [[panes.west,-94.62,1],[panes.east,-90.72,-1]] as const)for(const [v0,v1] of list){
      const n=Math.max(1,Math.round((v1-v0)/1.25)),mid=(v0+v1)/2
      hard(u,mid,F+.21,.34,v1-v0,.42,bronze);box(u,mid,F+.45,.4,v1-v0+.06,.05,oak);box(u,mid,F+3,.38,v1-v0+.16,.12,oak);box(u,mid,F+2.42,.1,v1-v0,.07,oak)
      for(let i=0;i<=n;i++)box(u,v0+(v1-v0)*i/n,F+1.7,i%n?.09:.3,i%n?.07:.12,2.6,oak)
      sheet(u+face*.01,v0,u+face*.01,v1,F+.46,F+2.95)
    }
    yield

    // ---- Lamps, ceilings and trim of the hallway
    const middle=(south.u0+south.u1)/2
    for(const a of [post,porchSouth,south,north,porchNorth]){
      const n=Math.max(1,Math.round((a.v1-a.v0)/3.35)),step=(a.v1-a.v0)/n
      for(let i=0;i<n;i++){
        const v=a.v0+(i+.5)*step,f=fit(m,middle,v,wingTop.rooms)
        f.soft.post(0,-.72,0,.13,.72,0xe9e8e4,.13,12);f.glow.post(0,-.735,0,.115,.02,glowing,.115,12)
        lamp(a,middle,v,wingTop.rooms-1,5.6)
        if(i%2===0)real(middle,v,wingTop.rooms-1,8,60)
        if(i)box(middle,v-step/2,wingTop.rooms-.17,a.u1-a.u0,.42,.34,moulding)
      }
      // Pipes and a cable tray run along the dark ceiling.
      for(const [u,r] of [[a.u0+.35,.06],[a.u0+.55,.04],[a.u1-.4,.05]] as const)m.beam(at(u,a.v0,wingTop.rooms-.42),at(u,a.v1,wingTop.rooms-.42),r*2,r*2,0x4b4e51)
      // Dark bands let into the stone, and a lighter way worn by feet.
      for(const u of [a.u0+.42,a.u1-.42])floor.flat({u0:u-.07,u1:u+.07,v0:a.v0,v1:a.v1},F+.004,0x4b3a33,false,(x,v)=>floorHeight(x,v)+.004)
      floor.flat({u0:middle-.75,u1:middle+.75,v0:a.v0,v1:a.v1},F+.003,0x85817c,false,(x,v)=>floorHeight(x,v)+.003)
    }
    sign(0,middle,-55.2,F+2.95,3,'south',true);sign(6,middle,-55.2,F+2.95,3,'north',true)
    sign(1,middle,-79.4,F+2.95,3,'south',true);sign(6,middle,-79.6,F+2.95,3,'north',true)
    sign(5,middle,-109.2,F+3.1,2.8,'south',true);sign(5,middle,-109.4,F+3.1,2.8,'north',true)
    sign(1,middle,-145.7,F+2.95,3,'south',true);sign(0,middle,-160.6,F+2.95,3,'north',true)
    yield
    // Murals over wavy benches, in niches of the west wall.
    wingBenches.forEach((b,i)=>{
      const v=(b.v0+b.v1)/2,length=b.v1-b.v0,f=fit(m,south.u0+.33,v,F,'east')
      has.waveBench(f,length,i+3)
      const w=length-.1
      box(south.u0+.05,v,F+3.02,.1,w+.3,.14,moulding);box(south.u0+.04,v,F+1.12,.08,w+.24,.08,oak)
      for(const k of [-1,1])box(south.u0+.05,v+k*(w/2+.1),F+2.05,.1,.14,1.95,moulding)
      onWall(art,i,south.u0+.03,v,F+2.05,w,1.8,'east')
      for(const k of [-1,0,1]){
        const x=south.u0+.62,y=v+k*w*.32
        fit(m,x,y,F+3.5).soft.post(0,0,0,.045,.12,iron,.045,8);fit(m,x,y,F+3.49).glow.post(0,0,0,.035,.012,glowing,.035,8)
        box(south.u0+.3,y,F+3.62,.66,.02,.02,iron)
        lamp(south,x,y,F+3.2,2.6);light.push({u:x,v:y,h:F+3.2,power:2.6,room:north})
      }
    })
    // What stands along the way.
    has.bin(fit(m,-88.6,-96.6,F,'west'),'round')
    has.machine(fit(m,-88.55,-98.2,F,'west'),0x57606a,'photo',1)
    machine(-90.62,-158.9,'west',0x2f7d56,'tickets',2)
    for(const [u,v,turn,back,cell] of [[-94.22,-79.05,.25,0x26231f,20],[-91.2,-137.9,-.2,0x1f6b4f,21]] as const){
      const f=fit(m,u,v,F,turn)
      has.aBoard(f,back)
      // Written on both sides.
      for(const s of [-1,1])pictures.lay(art,cell,[f.p(-s*.23,.13,s*.284),f.p(s*.23,.13,s*.284),f.p(s*.23,.95,s*.09),f.p(-s*.23,.95,s*.09)])
    }
    has.bin(fit(m,-91.12,-116,F,'west'),'sorted')
    for(const [u,v,facing] of [[south.u0,-99.6,'east'],[south.u1,-108.2,'west'],[north.u1,-143.5,'west'],[post.u1,-53.4,'west']] as const)has.extinguisher(fit(m,u,v,F,facing))
    for(const [u,v,facing] of [[south.u0,-101.6,'east'],[north.u0,-133.4,'east'],[south.u1,-98.85,'west'],[north.u1,-151,'west']] as const)has.vent(fit(m,u,v,F+3.6,facing),.7,.35)
    // Two lifts with doors of brushed steel.
    for(const v of [-109.4,-111.9]){
      const f=fit(m,south.u1,v,F,'west')
      f.soft.box(0,0,.02,1.5,2.42,.05,bronze)
      for(const k of [-1,1])f.soft.box(k*.31,.02,.05,.6,2.2,.02,has.near(0xa9adae,dice(v|0),.05))
      f.soft.box(.95,1,.03,.12,.26,.03,steel);f.glow.box(.95,1.17,.048,.03,.03,.01,0xffc56e);f.glow.box(0,2.28,.05,.24,.08,.01,0xf0b060)
    }
    sign(5,-90.93,-110.65,F+2.75,2.2,'west')
    // The way to the upper floors is for the staff.
    has.doubleDoor(fit(m,north.u0+.02,-131.6,F,'east'),1.6,2.6,oak,0x8c8064)
    yield

    // ---- Postihalli and the gateway
    machine(post.u0+.24,-56.8,'east',0x2f7d56,'tickets',3);machine(post.u0+.24,-55.9,'east',0x2f7d56,'tickets',4)
    timesAt(0,post.u0,-53.2,F+1.75,1.8,'east')
    const under=(gate.v0+gate.v1)/2
    for(let i=0;i<5;i++){
      const u=gate.u0+2.2+i*4.4
      box(u,under,wingTop.gate-.05,1.5,.2,.1,iron);fit(m,u,under,wingTop.gate-.115).glow.box(0,0,0,1.4,.02,.13,glowing)
      lamp(gate,u,under,wingTop.gate-.5,15);if(i%2===0)real(u,under,wingTop.gate-.4,9,110)
      if(i)box(u-2.2,under,wingTop.gate-.14,.36,gate.v1-gate.v0,.28,0x4d4a45)
    }
    for(const [v,s] of [[gate.v0,1],[gate.v1,-1]] as const){
      for(const u of [-103.4,-99,-88.8,-84.6]){
        box(u,v+s*.07,(F+wingTop.gate)/2,.5,.14,wingTop.gate-F,0x6b645c);box(u,v+s*.09,F+.3,.6,.18,.6,granite)
      }
      for(const [i,u] of [[14,-101.2],[16,-86.7]] as const){
        const facing=s>0?'south':'north'
        if(i===14)timesAt(s>0?0:1,u,v,F+1.75,2.25,facing)
        else{box(u,v+s*.05,F+1.75,2.3,.1,1.6,iron);pictures.hang(art,s>0?16:17,u,v+s*.11,F+1.75,2.16,1.46,facing)}
        fit(m,u,v+s*.2,F+2.62).glow.box(0,0,0,1.9,.03,.05,glowing);lamp(gate,u,v+s*.5,F+2.5,1.6)
      }
      hard(-94.9,v+s*.09,F+.95,.12,.18,.06,brass)
    }
    has.bin(fit(m,-98.1,gate.v1-.32,F,'north'),'sorted');has.bin(fit(m,-83.4,gate.v0+.34,F,'south'),'round')
    sign(2,-104.42,under,F+2.72,3,'west');sign(4,-81.72,under,F+2.95,3,'east')
    sign(7,(post.u0+post.u1)/2,gate.v1-.12,F+3.05,2.6,'north');sign(7,(post.u0+post.u1)/2,gate.v0+.12,F+3.05,2.6,'south')
    yield

    // ---- The west hall across the wing
    const {hall:top}=wingTop,centre=(hall.v0+hall.v1)/2
    for(const v of [hall.v0,hall.v1])for(const u of [-102.6,-97.8,-95.05,-90.3,-87.5]){
      const s=v===hall.v0?1:-1
      box(u,v+s*.12,(F+top-1)/2,.72,.24,top-1-F,has.near(0x8a5d47,dice(u|0),.05));box(u,v+s*.15,F+.48,.84,.3,.96,granite);box(u,v+s*.15,top-1.1,.9,.3,.24,moulding)
    }
    for(const u of [hall.u0,hall.u1])for(const v of [-128.3,-124.8,-120.74,-116.9,-114.5]){
      const s=u===hall.u0?1:-1
      box(u+s*.12,v,(F+top-1)/2,.24,.66,top-1-F,has.near(0x8a5d47,dice(v|0),.05));box(u+s*.15,v,F+.48,.3,.78,.96,granite)
      if(v> -127&&v< -115&&v!==-120.74)for(const [y,h] of [[7.05,.3],[7.42,.3]] as const){
        const f=fit(m,u+s*.36,v,y);f.soft.box(0,0,0,.16,h,.16,brass);f.glow.box(0,y<7.2?-.012:h,0,.13,.012,.13,glowing)
        lamp(hall,u+s*.5,v,y<7.2?6.9:8,3)
      }
    }
    for(let u=hall.u0+1.6;u<hall.u1;u+=2.6)box(u,centre,top-.28,.4,hall.v1-hall.v0,.56,moulding)
    for(let v=hall.v0+1.5;v<hall.v1;v+=2.9)box((hall.u0+hall.u1)/2,v,top-.2,hall.u1-hall.u0,.34,.4,moulding)
    box((hall.u0+hall.u1)/2,hall.v0+.17,top-.75,hall.u1-hall.u0,.34,.3,moulding);box((hall.u0+hall.u1)/2,hall.v1-.17,top-.75,hall.u1-hall.u0,.34,.3,moulding)
    // Blind arches keep the upper walls from being bare.
    for(const [v,s] of [[hall.v0,1],[hall.v1,-1]] as const)for(const u of [-100.2,-92.7]){
      box(u,v+s*.04,10.2,2.5,.08,3.6,0xd8caab)
      for(let i=0;i<8;i++){const a=Math.PI*i/8,b=Math.PI*(i+1)/8;m.beam(at(u-1.32*Math.cos(a),v+s*.08,12+.6*Math.sin(a)),at(u-1.32*Math.cos(b),v+s*.08,12+.6*Math.sin(b)),.16,.14,moulding)}
    }
    // Two white columns carry the bridge of the upper floor.
    for(const [u,v] of wingColumns){
      const f=fit(m,u,v,F)
      f.hard.post(0,0,0,.36,.12,bronze,.33,20);f.hard.post(0,.12,0,.27,.5,brass,.25,20);f.hard.post(0,.62,0,.235,3.5,0xd9d3c6,.235,28);f.soft.post(0,4.1,0,.24,.16,brass,.34,20)
    }
    const bridge=-91.8
    box(bridge,centre,F+4.42,2.9,hall.v1-hall.v0,.34,0xefece4)
    for(const s of [-1,1]){
      box(bridge+s*1.38,centre,F+4.78,.05,hall.v1-hall.v0,.38,0xdfdbd0);box(bridge+s*1.38,centre,F+5.72,.06,hall.v1-hall.v0,.05,brass)
      sheet(bridge+s*1.38,hall.v0,bridge+s*1.38,hall.v1,F+4.96,F+5.7,0xb9d0d2)
      for(let v=hall.v0+1.2;v<hall.v1;v+=1.8)box(bridge+s*1.38,v,F+5.3,.03,.05,.86,steel)
    }
    for(let v=hall.v0+1.3;v<hall.v1;v+=2.4)for(const s of [-.75,.75]){
      fit(m,bridge+s,v,F+4.235).glow.post(0,0,0,.09,.012,glowing,.09,10);lamp(hall,bridge+s,v,F+4.1,2.6)
    }
    for(const [u,v] of [[-99,-117.8],[-99,-125],[-95.6,-121.4]] as const){
      box(u,v,(top+10.2)/2,.03,.03,top-10.2,iron);const f=fit(m,u,v,9.4)
      f.soft.post(0,.5,0,.34,.3,brass,.1,14);f.glow.post(0,.12,0,.36,.38,glowing,.32,14);f.soft.post(0,.08,0,.37,.05,brass,.37,14)
      lamp(hall,u,v,9.3,17);real(u,v,8.6,14,120)
    }
    lamp(porchEast,-84.7,-118.9,7.6,7);lamp(porchEast,-84.7,-122.5,7.6,7);for(const v of [-118.9,-122.5])fit(m,-84.7,v,7.7).glow.post(0,0,0,.16,.2,glowing,.16,12)
    clock(-95.05,hall.v0+.24,F+5.1,1,'south');clock(middle,porchSouth.v1-.02,F+3.55,.6,'north')
    sign(4,hall.u0+.34,-120.74,F+3.35,3.4,'east');sign(3,hall.u1-.34,-120.74,F+3.5,3.2,'west')
    sign(1,middle,hall.v0+.3,F+3.72,3,'south');sign(6,middle,hall.v1-.3,F+3.72,3,'north')
    timesAt(0,-98.9,hall.v1,F+1.85,1.9,'north');timesAt(1,-101.05,hall.v1,F+1.85,1.9,'north');hang(17,-100,hall.v0+.06,F+1.95,2.6,1.4,'south',iron)
    has.hallBench(fit(m,-99.7,hall.v0+.75,F,'south'),3.2,5);has.hallBench(fit(m,-88.9,hall.v0+.6,F,'south'),2.2,6)
    has.radiator(fit(m,-102.3,hall.v0+.95,F,'east'),1.2);has.radiator(fit(m,-102.3,hall.v1-1.1,F,'east'),1.2)
    has.plant(fit(m,-102.2,-120.74,F),2.1,8);has.bin(fit(m,-96.4,hall.v1-.34,F,'north'),'sorted')
    /** Ribs of rubber in a steel frame, with what shoes have left between them. */
    const doormat=(a:Area,h:number)=>{
      const long=a.u1-a.u0,deep=a.v1-a.v0,u=(a.u0+a.u1)/2,v=(a.v0+a.v1)/2,ribs=Math.round(long/(initialLevel.compact?.2:.05))
      floor.flat(a,h+.006,0x55504a,false)
      for(let i=0;i<ribs;i++){
        // The middle is trodden paler by grit.
        const t=(i+.5)/ribs,worn=1-Math.abs(2*t-1),ink=[0x4c4b49,0x5b5853,0x6a655d][Math.min(2,Math.floor(worn*2.2+.35*Math.abs(Math.sin(i*12.9))))]
        box(a.u0+long*t,v,h+.011,long/ribs*.55,deep-.06,.008,ink)
      }
      for(const s of [-1,1]){box(u+s*(long/2-.015),v,h+.009,.03,deep,.014,steel);box(u,v+s*(deep/2-.015),h+.009,long,.03,.014,steel)}
    }
    for(const d of wingDoors){
      const half=d.half,h=d.floor,mid=d.outside,s=Math.sign(d.to-d.from),f=fit(m,mid-s*.35,d.at,h,s>0?'east':'west')
      // Wooden leaves stand open to the street, with a mat before them.
      f.hard.box(0,2.8,0,half*2+.3,.16,.4,oakDark)
      for(const k of [-1,1]){f.hard.box(k*(half+.03),0,0,.1,2.8,.34,oakDark);f.hard.box(k*(half-.03),.02,-.62,.05,2.7,.9,oak);for(let i=0;i<4;i++)f.soft.box(k*(half-.06),.5+i*.55,-.62,.006,.42,.56,0xb7a27a)}
      const wall=[hall.u0,porchEast.u1,end.u0,end.u1].reduce((a,b)=>Math.abs(b-d.from)<Math.abs(a-d.from)?b:a),u0=Math.min(wall,d.to),u1=Math.max(wall,d.to)
      floor.flat({u0,u1,v0:d.at-half,v1:d.at+half},h+.003,0x7d766d,false)
      const v0=d.at-.85,v1=d.at+.85,u=wall-s*1.5
      // The stairs to the underpass begin close to the doors on that side.
      doormat({u0:v1<underpassWay.v1&&u>underpassWay.u0?Math.max(u-.9,underpassWay.u1+.12):u-.9,u1:u+.9,v0,v1},h)
      walls.flat({u0:Math.min(mid,wall),u1:Math.max(mid,wall),v0:d.at-half,v1:d.at+half},h+2.85,oakDark,false)
      for(const k of [-1,1])walls.wall(Math.min(mid,wall),d.at+k*half,Math.max(mid,wall),d.at+k*half,h,h+2.85,moulding,[],{foot:true})
    }
    yield

    // ---- The north hall and the stairs to the underpass
    const e=end,edge=4.1
    for(let v=e.v0+1.4;v<e.v1;v+=2.8)box((e.u0+e.u1)/2,v,wingTop.end-.25,e.u1-e.u0,.4,.5,moulding)
    for(const u of [-100.2,-91.8])for(const v of [-168.2,-172.6,-177.6]){
      const f=fit(m,u,v,8);box(u,v,9.42,.03,.03,1.96,iron);f.soft.post(0,.2,0,.26,.24,brass,.1,14);f.glow.post(0,-.06,0,.27,.26,glowing,.26,14);lamp(e,u,v,7.9,11)
      if(u< -95)real(u,v,7.4,12,100)
    }
    for(const [u,s] of [[e.u0,1],[e.u1,-1]] as const)for(const v of [-181,-178.6,-174.2,-171.2,-166.9])box(u+s*.1,v,(edge+wingTop.end-.5)/2,.2,.6,wingTop.end-.5-edge,moulding)
    sign(3,e.u1-.12,-170.6,edge+3.35,2.6,'west');sign(4,e.u0+.12,-170.6,edge+3.35,2.6,'east')
    // Timetables, a clock and the way to the lockers fill the north wall over the stairs.
    timesAt(0,-97.4,e.v0,edge+3,3.6,'south');timesAt(1,-93.45,e.v0,edge+3,3.6,'south')
    for(const [i,v] of [[17,-176.4],[19,-179.8]] as const){hang(i,e.u1-.05,v+1.7,edge+2.3,2,1.3,'west',iron)}
    hang(16,e.u0+.05,-179.1,edge+2.5,2.2,1.4,'east',iron);hang(3,e.u0+.05,-170.2,edge+3.6,3.8,2,'east')
    sign(5,-96.4,e.v0+.12,edge+4.7,4.6,'south')
    clock(-101.2,e.v0,edge+3.9,1.1,'south')
    timesAt(1,-98.8,e.v1,edge+1.85,2,'north');hang(19,-101.4,e.v1-.05,edge+1.85,1.7,1.2,'north',iron)
    has.hallBench(fit(m,-102.1,-172.6,edge,'east'),2.4,9);has.bin(fit(m,-102.3,-179.6,edge,'east'),'sorted')
    machine(-101.6,-181.33,'south',0x2f7d56,'tickets',5);machine(-100.3,-181.15,'south',0x8a2f2f,'drinks',6)
    yield

    // ---- What the weather leaves inside the doors, and signs of use
    // The doors by the stairs down leave no room for it.
    for(const d of wingDoors)if(!d.id.startsWith('north-track'))wet.add(d.from,d.at,Math.sign(d.from-d.to),0,d.id.startsWith('north')?3:4.6,3,(u,v)=>hallFloorAt(u,v)??d.floor)
    wet.add(gate.u0,under,1,0,7,4,()=>F);wet.add(gate.u1,under,-1,0,7,4,()=>F)
    has.ladder(fit(m,-96.45,hall.v0+.28,F,'south'))
    // Trolleys and shoes have marked the foot of the walls, wherever there is a wall.
    const marks=dice(203)
    for(const a of [post,south,north])for(const [u,s] of [[a.u0,1],[a.u1,-1]] as const)for(let v=a.v0+.4;v<a.v1-.4;v+=.35+1.1*marks.next()){
      const wide=.08+.32*marks.next()
      if([-.5,0,.5].some(k=>hallFloorAt(u-s*.7,v+k)!==undefined))continue
      if([...panes.west,...panes.east].some(([p,q])=>v>p-.4&&v<q+.4)||Object.values(wingShops).some(p=>v>p.v0-.4&&v<p.v1+.4&&(p.u0<-95)===(s>0)))continue
      box(u+s*.004,v,F+.14+.22*marks.next(),.008,wide,.012+.02*marks.next(),has.near(0x35302c,marks,.3))
    }
    // Cables run in ducts, from a box by the ceiling down to a socket.
    for(const [u,v,facing] of [[south.u1,-104.3,'west'],[north.u0,-140.2,'east'],[post.u0,-60.6,'east'],[north.u1,-153.4,'west']] as const){
      const f=fit(m,u,v,F,facing)
      f.soft.box(0,.42,.018,.045,wingTop.rooms-F-.5,.036,0xcfc8b8);f.soft.box(0,.3,.03,.14,.14,.05,0xd9d3c4);f.soft.box(.02,2.1,.03,.2,.28,.06,0xc4bdad)
    }
    // ---- The café and bar on the west side
    {
      const a=bar,d=dice(21)
      for(const [u,v] of [[-95.6,-87.6],[-95.6,-83.9]] as const){hard(u,v,(F+wingTop.rooms)/2,.42,.42,wingTop.rooms-F,0x7d5a3a);box(u,v,F+.5,.48,.48,1,0x4a3222);box(u,v,wingTop.rooms-.5,.6,.6,.14,brass)}
      has.counter(fit(m,-98.1,-95.6,F,'south'),5.4,{ink:0x7a3f24,top:0x2d2b2a})
      for(let i=0;i<6;i++)has.stool(fit(m,-100.3+i*.86,-94.75,F),0,0,0x7c3a2a)
      const back=fit(m,-98.6,-98.3,F,'south')
      has.shelves(back,5.6,[1.05,1.5,1.95,2.4],[0x5b2f16,0x2d5a34,0xb98a2f,0xd8d2c0,0x8c2f2a,0x23404f],7,0x2f2018)
      back.hard.box(0,0,.3,5.6,1,.5,0x4a2f1f);has.espresso(back,1.9,1,.35);has.foodCase(fit(m,-99.6,-95.6,F,'south'),0,1.02,1.5,4)
      back.soft.box(0,3.05,.06,5.6,.5,.05,0x201a16);board.hang(print,12,-98.6,-98.18,F+3.3,4,.5,'south')
      for(let i=0;i<5;i++){has.pendant(fit(m,-100.4+i*1.15,-95.5,F),0,0,wingTop.rooms-F,2.35,0x6b4a26);lamp(a,-100.4+i*1.15,-95.5,F+2.3,2.6)}
      has.banquette(fit(m,-102.8,-87.1,F,'east'),9.6,0x5b3328,8)
      for(let i=0;i<5;i++){
        has.table(fit(m,-101.95,-91+i*1.95,F,d.between(-.2,.2)),{kind:i%2?'oak':'marble',chairs:1,lamp:i%2===0,ink:0x2f5b4c,seed:30+i})
        lamp(a,-101.9,-91+i*1.95,F+2.2,1.7)
      }
      for(const [u,v,k] of [[-99.2,-91.6,3],[-97,-90.3,2],[-99.4,-88.3,4],[-97.3,-86,3],[-99.3,-84.8,2],[-97.2,-81,2]] as const){
        has.table(fit(m,u,v,F,d.between(0,3)),{kind:k===4?'oak':'marble',chairs:k,ink:d.pick([0x2f5b4c,0x8c4a34,0x3b4a66]),seed:50+(v|0)})
        has.pendant(fit(m,u,v,F),0,0,wingTop.rooms-F,2.5,0x26231f,.22);lamp(a,u,v,F+2.4,3.4)
      }
      has.plant(fit(m,-95.5,-90.6,F),1.9,31);has.plant(fit(m,-102.5,-77.9,F),2.3,32);has.plant(fit(m,-95.4,-78.1,F),1.7,33)
      hang(4,-100.4,a.v1-.05,F+2.1,1.5,1,'north');hang(9,-98.3,a.v1-.05,F+2.1,1.1,.9,'north');hang(6,-96.4,a.v1-.05,F+2.2,1.4,1.1,'north')
      board.hang(print,12,south.u0+.2,-94,F+3.32,3.6,.45,'east');box(south.u0+.1,-94,F+3.32,.16,3.8,.6,iron)
      lamp(a,-99,-79,F+3.4,7);lamp(a,-96.5,-93,F+3.4,4)
    }
    yield
    // ---- Lockers, toilets and lost property
    {
      const a=services,wall=-105.3
      has.lockers(fit(m,a.u0+.42,-109.3,F,'east'),8,1);has.lockers(fit(m,-100.4,a.v0+.42,F,'south'),7,2)
      hard(-101.2,wall,F+1.7,4,.14,3.4,0xdfe3e1);hard(-96.2,wall,F+1.7,2.9,.14,3.4,0xdfe3e1);box(-98.4,wall,F+3,1.6,.14,.8,0xdfe3e1)
      for(const s of [-1,1])box(-98.4+s*.8,wall,F+1.3,.08,.2,2.6,steel)
      board.hang(print,19,-98.4,wall-.09,F+2.95,1.5,.19,'north');board.hang(print,5,-101,wall-.09,F+2.75,2.6,.33,'north')
      // Inside: basins with mirrors, and cubicles.
      for(let i=0;i<4;i++)has.basin(fit(m,-102.9,-104.3+i*1.05,F,'east'),0)
      for(let i=0;i<5;i++){
        const u=-101.1+i*1.18
        hard(u+.59,-100.1,F+1.1,.05,1.6,2,0x4f6f84);hard(u+.02,-100.95,F+1.12,.94,.05,1.95,has.near(0x5b8099,dice(i),.05))
        box(u+.36,-100.99,F+1.1,.05,.05,.12,steel);fit(m,u+.2,-100.99,F+1.25).glow.box(0,0,0,.05,.03,.02,i===2?0xe25440:0x58d06a)
      }
      // Whoever lost an umbrella asks here.
      has.counter(fit(m,-96.3,-106.9,F,'north'),2.6,{ink:0x4d6577,ribs:false});board.hang(print,9,-96.3,wall-.09,F+2.6,2.4,.3,'north')
      const store=fit(m,-96.3,wall-.2,F,'north'),d=dice(77)
      store.soft.box(0,.1,.06,2.5,1.75,.04,0x6f7a80);for(const y of [.55,1.05,1.55])store.soft.box(0,y,.15,2.5,.03,.3,steel)
      for(const y of [.58,1.08,1.58])for(let x=-1.1;x<1.15;x+=.36){const t=.2+.16*d.next();store.soft.box(x,y,.15,.26,t,.18,d.pick([0x7b3a34,0x2f4a63,0x3c3c3e,0x9a7a3c,0x53683f]));store.soft.box(x,y+t,.15,.1,.03,.03,iron)}
      has.doubleDoor(fit(m,-95.02,-109.2,F,'west'),1.5,2.4,0x6d7376,0xaab6ba,3);board.hang(print,8,-95.1,-109.2,F+2.75,1.6,.2,'west')
      has.hallBench(fit(m,-100.7,-108.7,F,'west'),1.8,12);has.bin(fit(m,-95.2,-107.6,F,'west'),'round')
      for(const [u,v] of [[-101,-111.6],[-97.6,-111.6],[-101,-108],[-97.4,-108],[-101.3,-102.8],[-97.6,-102.8]] as const){
        fit(m,u,v,7.58).glow.box(0,0,0,1.2,.02,.16,glowing);lamp(a,u,v,7.4,7.5)
      }
      real(-99,-110,7,9,90)
      board.hang(print,5,south.u0+.2,-112.1,F+3.3,2.4,.3,'east');box(south.u0+.1,-112.1,F+3.3,.16,2.5,.4,iron)
    }
    yield
    // ---- The travel desk and the car hire desk, where the railway used to serve its customers
    {
      const a=travel,d=dice(41)
      for(const [i,v] of [-93.6,-91.2,-88.8].entries()){
        const f=fit(m,-84.6,v,F,'west');has.counter(f,1.7,{ink:0xd7cfbf,top:0x6f4726,ribs:false,high:1.05});f.soft.box(0,.3,.36,1.5,.05,.01,0x2b4f86)
        f.soft.box(0,2.45,.1,.7,.34,.06,iron);f.glow.box(0,2.5,.14,.56,.24,.01,0xffa63a);f.soft.box(.06*i,2.54,.147,.05,.16,.004,0x5a2b08)
        has.chair(f,0,-.75,0,'bent',0x2f4058)
      }
      has.counter(fit(m,-84.7,-80,F,'west'),2.6,{ink:0xc9542b,top:0x2c2d2e,ribs:false})
      board.hang(print,17,a.u1-.06,-82,F+3.95,2.6,.33,'west')
      has.machine(fit(m,-89.4,-88.4,F,'south'),0x22344f,'numbers',3);board.hang(print,11,-86.6,a.v0+.05,F+3.1,2.6,.33,'south')
      for(const v of [-91.6,-93.8])has.hallBench(fit(m,-88.2,v,F,'east'),1.9,v|0)
      has.rack(fit(m,-87.2,a.v0+.12,F,'south'),[0x2f64a5,0xc8372d,0xe5a62b,0x3f8e4c,0xe9e6de],3);has.rack(fit(m,-86.1,a.v0+.12,F,'south'),[0x2f64a5,0xe8812e,0x5d3f86,0x3f8e4c],4)
      hang(1,-87,a.v1-.05,F+2.3,3.4,1.9,'north',iron);has.plant(fit(m,-83.2,-85.4,F),2,41);has.plant(fit(m,-90,-77.9,F),1.6,42)
      // Models of cars on a low shelf.
      const f=fit(m,-88.6,-80,F,'east');f.hard.box(0,0,0,2.2,.5,.5,0xe6e2d9)
      for(let i=0;i<4;i++){const ink=d.pick([0xb5271f,0x23405f,0xd9d9d6,0x2f5b3c]),x=-.8+i*.53;f.soft.box(x,.53,0,.4,.07,.17,ink);f.soft.box(x-.02,.6,0,.22,.06,.15,0x20262a);for(const k of [-.13,.13])f.soft.box(x+k,.5,0,.07,.07,.19,iron)}
      for(let v=a.v0+1.6;v<a.v1;v+=2.9)for(const u of [-88.6,-84.8]){fit(m,u,v,wingTop.rooms-.05).glow.box(0,0,0,.18,.02,1.3,glowing);lamp(a,u,v,wingTop.rooms-.25,8)}
      board.hang(print,16,south.u1-.2,-86.4,F+3.32,2.8,.35,'west');box(south.u1-.1,-86.4,F+3.32,.16,2.95,.46,iron)
    }
    yield
    // ---- The museum: one room, white walls, a bench in the middle
    {
      const a=museum
      for(const [i,u] of [-89.4,-87.5,-85.6,-83.8].entries()){hang(4+i,u,a.v0+.05,F+1.7,1.25,.95+.15*(i%2),'south',i%2?iron:0xd9d3c6);hang(8+i,u,a.v1-.05,F+1.7,1.3,1,'north',i%2?0xd9d3c6:iron)}
      hang(12,a.u1-.05,-103.06,F+1.8,1.5,1.3,'west',iron)
      for(const [v,z] of [[a.v0+1.3,1],[a.v1-1.3,-1]] as const){
        box(-86.6,v,F+3.5,7.2,.05,.05,iron)
        for(const u of [-89.4,-87.5,-85.6,-83.8]){m.beam(at(u,v,F+3.42),at(u,v-z*.18,F+3.26),.1,.1,iron);fit(m,u,v-z*.19,F+3.2).glow.post(0,0,0,.04,.015,glowing,.04,8);lamp(a,u,v-z*.55,F+2.9,2.9)}
      }
      has.hallBench(fit(m,-86.4,-103.2,F,'south'),2,13)
      for(const [u,v,i] of [[-88.7,-101.5,0],[-84.6,-104.9,1]] as const){
        const f=fit(m,u,v,F,.3);f.hard.box(0,0,0,.5,1.02,.5,0xf1efe9)
        if(i)for(let k=0;k<9;k++)f.soft.box(.06*Math.sin(k),1.02+k*.05,0,.2-.012*k,.048,.16,k%2?0x3f7f86:0xd8573f)
        else{f.soft.post(0,1.02,0,.12,.2,0xb9904e,.05,14);f.soft.post(0,1.22,0,.05,.22,0xc99a55,.16,14)}
      }
      board.hang(print,13,south.u1-.2,-103.2,F+3.32,2.8,.35,'west');box(south.u1-.1,-103.2,F+3.32,.16,2.95,.46,0xe4ddcf)
    }
    yield
    // ---- The pharmacy
    {
      const a=pharmacy,inks=[0xf3f3f0,0x3f9a72,0xd9e4ec,0x4d86b8,0xe2b84a,0xc75b5b],levels=[.3,.72,1.14,1.56,1.98]
      has.counter(fit(m,-86.8,-141.6,F,'south'),5.2,{ink:0xf0f1ee,top:0x2f7d5a,ribs:false});has.shelves(fit(m,-86.6,a.v0+.1,F,'south'),7.2,[.95,1.35,1.75,2.15,2.55],inks,61,0xe6e8e4)
      for(const v of [-138.6,-134.9])has.shelves(fit(m,a.u1-.1,v+.2,F,'west'),.9,levels,inks,(v|0)+99,0xe6e8e4)
      has.shelves(fit(m,-86.4,a.v1-.1,F,'north'),7,levels,inks,63,0xe6e8e4)
      for(const [u,v] of [[-87.4,-137.6],[-87.4,-134.6],[-84.9,-136],[-87.4,-131.7]] as const)for(const [k,face] of ['north','south'].entries())
        has.shelves(fit(m,u,v+(k?.03:-.03),F,face as Facing),2,[.2,.55,.9],inks,(v*3+k)|0,0xdfe2de)
      has.machine(fit(m,-90,-139.3,F,'south'),0x1f6b4f,'numbers',5);has.hallBench(fit(m,-90.1,-141.8,F,'east'),1.6,15)
      const cross=(u:number,v:number,h:number,facing:Facing)=>{const f=fit(m,u,v,h,facing);f.soft.box(0,-.33,0,.26,.66,.05,0x1d4a36);f.soft.box(0,-.13,0,.66,.26,.05,0x1d4a36);f.glow.box(0,-.29,0,.18,.58,.07,0x3fd48a);f.glow.box(0,-.09,0,.58,.18,.068,0x3fd48a)}
      cross(-86.6,a.v0+.35,F+3.5,'south');cross(-91.35,-133.9,F+2.6,'south')
      for(let v=a.v0+1.5;v<a.v1;v+=2.8)for(const u of [-88.6,-84.8]){fit(m,u,v,wingTop.rooms-.04).glow.box(0,0,0,1.2,.02,.6,0xf4f8ff);light.push({u,v,h:wingTop.rooms-.3,power:9.5,room:a,ink:[.95,1,1]})}
      board.hang(print,14,north.u1-.2,-136,F+3.32,3,.375,'west');box(north.u1-.1,-136,F+3.32,.16,3.15,.48,iron)
    }
    yield
    // ---- The small café near the north end
    {
      const a=cafe
      has.counter(fit(m,-99,-149.4,F,'south'),4.4,{ink:0x33463c,top:0xb98a55});const back=fit(m,-99,a.v0+.1,F,'south');has.shelves(back,4.6,[1.05,1.5,1.95],[0xe9e2d2,0xb98a56,0x7a4a2c,0x33463c],71,0x5b4028)
      back.hard.box(0,0,.27,4.6,.98,.44,0x33463c);has.espresso(back,1.2,.98,.32);has.foodCase(fit(m,-99.9,-149.4,F,'south'),0,1.02,1.8,9)
      back.soft.box(0,2.6,.06,4.6,.7,.04,0x26231f);board.hang(print,15,-99,a.v0+.19,F+2.95,3.6,.45,'south')
      has.banquette(fit(m,-99.4,a.v1-.38,F,'north'),6.2,0x7a5a3c,72)
      for(let i=0;i<4;i++){has.table(fit(m,-101.8+i*1.6,a.v1-1.2,F,Math.PI),{kind:'oak',chairs:1,ink:0xb8894f,seed:80+i,lamp:i%2===0});has.pendant(fit(m,-101.8+i*1.6,a.v1-1.2,F),0,0,wingTop.rooms-F,2.2,0x8c5a2c,.2);lamp(a,-101.8+i*1.6,a.v1-1.2,F+2.1,2.8)}
      for(const v of [-148.9,-147.2])has.stool(fit(m,-102.5,v,F),0,0,0x7a5a3c)
      hard(-102.95,-148,F+1.02,.4,2.4,.05,oak)
      for(let i=0;i<4;i++){has.pendant(fit(m,-100.6+i*1.1,-149.3,F),0,0,wingTop.rooms-F,2.3,0x33463c);lamp(a,-100.6+i*1.1,-149.2,F+2.2,2.9)}
      hang(18,-96,a.v1-.05,F+2.3,1.4,.9,'north');has.plant(fit(m,-95.4,-149.9,F),1.8,73);lamp(a,-97.5,-147.3,F+3.5,6)
      board.hang(print,15,north.u0+.2,-147.3,F+3.32,2.6,.325,'east');box(north.u0+.1,-147.3,F+3.32,.16,2.75,.43,iron)
    }
    yield

    // ---- Shops behind their own glass
    const shopWindow=shopGlass(F)
    disposables.push(shopWindow)
    const shops=shopRooms(F,3.02,!initialLevel.compact,2.5,0x7d5530,shopWindow),frames=new Panels(q=>q)
    const stock:Record<keyof typeof wingShops,readonly [string,Trade,number]>={lunch:['Leivän väli','bakery',0x3f6b3a],kiosk:['Vielä ehtii','kiosk',0x9c2a26],
      repairs:['Korko ja avain','cobbler',0x7a4a2c],gifts:['Tuliaisia kotiin','beauty',0x8a4a63],books:['Lakritsi & Lehti','sweets',0x2f74b5]}
    for(const key of ['lunch','kiosk','repairs','gifts','books'] as const){
      const {u0,u1,v0,v1}=wingShops[key],[name,trade,tone]=stock[key],west=u0< -95,near=west?south.u0-.06:south.u1+.06,back=west?u0+.1:u1-.1
      const p=(u:number,v:number)=>{const {x,z}=hallWorld(u,v);return [x,z] as const}
      shops.add({name,trade,tone,front:[p(near,v0),p(near,v1)],back:[p(back,v1),p(back,v0)]})
    }
    const release=[shops.solid(frames,root),frames.finish(root)]
    const first=root.children.length
    release.push(yield* shops.finishing(root))
    shopLight=shopsByDay(root,first)
    disposables.push(...release.map(dispose=>({dispose})))
    yield

    // ---- One mesh of each kind
    const stone=grain('terrazzo'),trowel=grain('plaster'),polish=initialLevel.stations==='high'
    yield* lightUp(floor,light,.2);yield* lightUp(walls,light,.24);yield* lightUp(m,light,.27,true)
    const shine=polished(roomLight(paint({map:stone}),40,.62,3,.2,polish?light=>{
      wingDaylight(light)
      light.directSpecular.addAssign(polishedStone(stone,F).mul(imageShare).mul(.4).add(lampShine(stone,1,undefined,.05)))
    }:undefined,'baked'),stone),day=polish?wingDaylight:undefined
    const plaster=roomLight(paint({map:trowel}),40,.6,3,.12,day,'baked'),plain=roomLight(paint(),40,.6,3,.16,day,'baked')
    const clear=paint({transparent:true,opacity:.13,depthWrite:false}),ink=new MeshBasicMaterial({map:board.map}),pictured=new MeshBasicMaterial({map:pictures.map,color:0xd9d2c6}),timed=new MeshBasicMaterial({map:times.map,color:0xd2cec6})
    disposables.push(stone,trowel,shine,plaster,plain,clear,ink,pictured,timed,board.map,pictures.map,times.map)
    const pavement=floor.hang(root,shine,'Länsisiiven lattia')
    const stands=walls.hang(root,plaster,'Länsisiiven seinät')
    yield* lampsOn(pavement?.geometry,light,.2);yield* lampsOn(stands?.geometry,light,.24)
    const trodden=wet.hang(root,'Länsisiiven märkä lattia',disposables)
    yield
    const mesh=yield* m.meshing(plain,'Länsisiiven kalusteet')
    yield* lampsOn(mesh?.geometry,light,.27,true)
    if(mesh)root.add(mesh)
    traceIn(root,wingRooms(light),disposables)
    dial=face()
    const dialled=new MeshBasicMaterial({map:dial.map})
    disposables.push(dialled,dial.map)
    dials.hang(root,dialled,'Länsisiiven kellot');print.hang(root,ink,'Länsisiiven kyltit');tables.hang(root,timed,'Länsisiiven aikataulut');art.hang(root,pictured,'Länsisiiven kuvat')
    if(murals){
      const painted=new MeshBasicMaterial({map:murals.map,color:0xd9d2c6})
      disposables.push(painted,murals.map)
      large.hang(root,painted,'Länsisiiven seinämaalaukset')
    }
    glass.add(root,clear,'Länsisiiven lasit');m.glow.add(root,lit,'Länsisiiven valaisimet')
    reflected.push(...root.children.filter(child=>child!==pavement&&child!==trodden))
    lamps.push(...m.lamps)
    m.clear();m.glow.clear()
    root.updateMatrixWorld(true)
    ready=true
    if(shut)shut.visible=false
  }

  function complete(){
    if(ready)return
    job??=build()
    while(!ready)job.next()
    job=undefined
    parent.add(root)
  }
  const away=(u:number,v:number)=>Math.hypot(Math.max(-104-u,0,u+82),Math.max(-182-v,0,v+51.6))
  return {
    complete,solid:m.solid,
    get floor(){return ready&&root.visible?{floor:F,objects:reflected}:null},
    update(u:number,v:number,dark:number,until:number,time:number){
      const d=away(u,v)
      if(!ready&&d<EARLY){
        if(d<AT_ONCE)complete()
        else{
          job??=build()
          do if(job.next().done){job=undefined;parent.add(root);break}
          while(performance.now()<until)
        }
      }
      root.visible=d<SEEN
      if(shut)shut.visible=!ready||!root.visible
      const now=Math.floor(time/60)
      if(dial&&root.visible&&now!==minute){minute=now;dial.draw(time)}
      wet.update()
      shopLight?.(Math.min(1,dark))
      far.color.lerpColors(day,night,Math.min(1,dark*1.4))
    },
    dispose(){
      for(const g of [root,front]){g.removeFromParent();(g.userData as {dispose():void}).dispose()}
      for(const item of disposables)item.dispose()
    }
  }
}
