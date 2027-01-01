import {MeshBasicMaterial,type MeshBasicMaterial as Lit} from 'three'
import type {Steps} from '../../core/works.js'
import {Batch,group,paint} from '../../render/mesh.js'
import {tracedRooms} from '../../render/optics/rooms.js'
import {initialLevel} from '../../render/levels.js'
import {roomLight} from '../../render/room-light.js'
import {eastTables,westTables,type Dining} from '../../town/landmarks/asema/dining-plan.js'
import {diningTop,furnished,hallFloor as F,rooms,type Area} from '../../town/landmarks/asema/hall-plan.js'
import {BOARDS,diningDaylight,lampShine,polished,polishedStone} from './hall-light.js'
import {lakeland,lettering,painting} from './hall-art.js'
import * as has from './hall-furniture.js'
import {busCart,highChairs,laidTable,longTable,menuStand,trayStation} from './hall-things.js'
import {Printed,Skin,at,dice,fit,grain,lampsOn,lightUp,sheetOf,yard,type RoomLamp} from './hall-kit.js'
import {diningLit,traceIn} from './hall-rooms.js'
import {StationBatch,glowing} from './station-batch.js'

const TOP=diningTop,oak=0x8a5a30,oakDark=0x5a381f,brass=0xb9904e,iron=0x232527
const west=rooms.westDining,east=rooms.eastDining

/**
 * The two restaurants beside the entrance hall: the former ticket hall in the west, and the hall with the great painting in the east.
 * They are drawn on `own`, which leaves the light of their lamps in its colours. Their windows go into `sky`, which is as bright as the day outside. The entrance hall draws the wall with the arch.
 */
export function* diningRooms(own:StationBatch,sky:Batch,lit:Lit,disposables:{dispose():void}[]):Steps<ReturnType<typeof group>>{
  const root=group('Aseman ravintolat'),floor=new Skin(1.68),walls=new Skin(3.1),print=new Printed(),view=new Printed(),light:RoomLamp[]=[]
  const box=(u:number,v:number,h:number,w:number,d:number,t:number,ink:number)=>own.axis(yard,u,h,-v,w,t,d,ink)
  const lamp=(room:Area,u:number,v:number,h:number,power:number)=>{light.push({u,v,h,power,room})}
  const art=sheetOf([lakeland,painting(12),painting(16),painting(20)],2,initialLevel.compact?1024:2048,initialLevel.compact?320:640)
  const names=sheetOf([lettering('Ravintola Hidas Juna','#1d332b','#e8d3a0'),lettering('Ravintola Vaaran Laella','#6d3d22','#f6e3bd')],1,1024,96)

  function shell(room:Area,wall:number,ground:number,over:number,inner:'east'|'west'){
    floor.flat(room,F,ground)
    // Worn pale where everybody walks: in from the hall, and along the bar.
    // Each step is a little paler and narrower, so that no edge shows.
    for(let i=0;i<5;i++){
      const pale=ground+0x030202*(i+1),edge=i*.16,h=F+.003+i*.0008
      floor.flat({u0:room.u0+1.2+edge*3,u1:room.u1-1.2-edge*3,v0:-21.3+edge,v1:-18.8-edge},h,pale,false);floor.flat({u0:room.u0+2.6+edge*3,u1:room.u1-1.7-edge*3,v0:-32.6+edge*.6,v1:-31.2-edge*.6},h,pale,false)
    }
    walls.flat(room,TOP,over)
    const windows=Array.from({length:5},(_,i)=>room.u0+(room.u1-room.u0)*(i+.5)/5)
    // Five tall windows of oak towards Kaivokatu.
    walls.wall(room.u0,room.v1,room.u1,room.v1,F,TOP,wall,windows.map(u=>({from:u-1.15-room.u0,to:u+1.15-room.u0,low:F+1,high:9.3})))
    for(const u of windows){
      const v=room.v1+.06
      sky.quad(at(u-1.15,v,F+1),at(u+1.15,v,F+1),at(u+1.15,v,9.3),at(u-1.15,v,9.3),0xffffff)
      for(const d of [-1.12,-.38,.38,1.12])box(u+d,room.v1+.02,(F+10.3)/2,.09,.2,8.3-F,oak)
      for(const h of [F+1.03,F+2.5,F+3.9,9.27])box(u,room.v1+.02,h,2.3,.18,.09,oak)
      box(u,room.v1-.1,F+.96,2.7,.34,.07,oakDark)
      light.push({u,v:room.v1-1.1,h:F+3.4,power:2.6,room,window:true})
    }
    walls.wall(room.u0,room.v0,room.u1,room.v0,F,TOP,wall)
    const side=inner==='east'?room.u0:room.u1
    walls.wall(side,room.v0,side,room.v1,F,TOP,wall)
    for(let u=room.u0+1.4;u<room.u1;u+=2.8)box(u,(room.v0+room.v1)/2,TOP-.22,.42,room.v1-room.v0,.44,over)
    for(const v of [room.v0,room.v1])box((room.u0+room.u1)/2,v+(v===room.v0?.1:-.1),TOP-.55,room.u1-room.u0,.2,.24,over)
    return windows
  }
  /** A wide drum of cloth with a brass rim, on a rod. */
  function drum(room:Area,u:number,v:number,r:number,shade:number){
    const f=fit(own,u,v,F)
    f.soft.box(0,3.75,0,.03,TOP-F-3.75,.03,brass);f.soft.post(0,3.2,0,r,.5,shade,r,24);f.glow.post(0,3.19,0,r*.96,.02,glowing,r*.9,24)
    for(const y of [3.18,3.7])f.soft.post(0,y,0,r+.015,.04,brass,r+.015,18)
    lamp(room,u,v,F+3.1,9)
  }

  /** Tables, sofas and guests' things by the plan, with a low lamp over every other table. */
  function lay(room:Area,plan:Dining,kind:'marble'|'oak',inks:readonly number[],cloth:number,shade:number,seed:number){
    const d=dice(seed),rich=furnished
    plan.tables.forEach(({u,v,yaw,chairs,places,setting,long},i)=>{
      const f=fit(own,u,v,F,yaw),turn=(at:number)=>Math.sin(at),ink=d.pick(inks),low=!long&&i%3===0&&!plan.lamps.some(([a,b])=>Math.hypot(a-u,b-v)<.9)
      if(long)longTable(f,kind)
      else has.tableTop(f,kind,low,seed+i,rich)
      if(rich)laidTable(fit(own,u,v,F),[...places,...chairs].map(s=>[s.u-u,s.v-v] as const),setting,!!long,low,seed+i)
      for(const c of chairs){
        // Chairs stand as the last guests left them, a hand's breadth out of line.
        // Whoever has just gone has pushed the chair back.
        const off=rich&&setting==='left'?.16:0
        const g=fit(own,c.u+(long?0:(c.u-u)*off)+d.between(-.04,.04),c.v+(c.v-v)*off+d.between(-.04,.04),F,(long?c.yaw+Math.PI:Math.atan2(u-c.u,v-c.v))+(off?.5:.16)*turn(i*7+c.u))
        has.chair(g,0,0,0,kind==='marble'?'velvet':'cane',has.near(ink,d,.05))
      }
    })
    for(const {u,v,length,faces} of plan.sofas)if(!plan.dividers.some(p=>Math.abs(p.u-u)<.01&&Math.abs(p.v-v)<.5))has.banquette(fit(own,u,v,F,faces),length,cloth,seed+(u|0))
    for(const {u,v,length} of plan.dividers)has.divider(fit(own,u,v+.37,F,'south'),fit(own,u,v-.37,F,'north'),length,cloth,seed+(u|0))
    for(const [u,v] of plan.lamps){
      has.pendant(fit(own,u,v,F),0,0,TOP-F,1.72,shade,rich?.2:.17)
      lamp(room,u,v,F+1.62,1.5)
    }
    has.hostDesk(fit(own,...plan.desk,F,plan.desk[0]>-47.5?'west':'east'),oakDark)
    for(const {kind:what,u,v,faces} of plan.things){
      const f=fit(own,u,v,F,faces)
      if(what==='menu')menuStand(f)
      else if(what==='trays')trayStation(f,cloth,seed+71)
      else if(what==='buscart')busCart(f,seed+72)
      else highChairs(f,4)
    }
    plan.cases.forEach(([u,v,yaw],i)=>has.wheeledCase(fit(own,u,v,F,yaw),0,0,[0x7c2f35,0x2f4a63,0x3f4a3a,0x1f2a33][i%4],i%2?.5:.62))
    plan.coats.forEach(([u,v],i)=>has.coatStand(fit(own,u,v,F),seed+i))
  }
  /** Panels of wood up to the height of a door along a wall, with a rail on top. */
  function panelled(u0:number,v0:number,u1:number,v1:number,s:number,ink:number,high:number,skip?:(d:number)=>boolean){
    const length=Math.hypot(u1-u0,v1-v0),n=Math.round(length/1.15),w=length/n,along=u0!==u1,d=dice(77)
    for(let i=0;i<n;i++){
      const t=(i+.5)*w,u=u0+(along?t:0),v=v0+(along?0:t)
      if(skip?.(t))continue
      const slab=(out:number,h:number,wide:number,tall:number,deep:number,c:number)=>box(u+(along?0:s*out),v+(along?s*out:0),F+h,along?wide:deep,along?deep:wide,tall,c)
      slab(.02,high/2,w,high,.04,ink);slab(.046,high/2+.05,w-.2,high-.42,.014,has.near(ink,d,.07));slab(.05,high+.03,w,.06,.1,oakDark);slab(.035,.07,w,.14,.07,iron)
    }
  }

  // ---- West: green pilasters, velvet chairs and a long bar
  {
    const a=west,d=dice(301),windows=shell(a,0xcdc2a4,0x5a4636,0xb9ac8c,'east')
    for(const u of [a.u0+.3,...windows.slice(1).map((u,i)=>(u+windows[i])/2),a.u1-.35])for(const [v,s] of [[a.v1,-1],[a.v0,1]] as const){
      box(u,v+s*.12,(F+TOP-.7)/2,.62,.24,TOP-.7-F,0x24483b)
      for(let k=0;k<8;k++)box(u,v+s*.245,F+.5+k*.72,.63,.012,.018,0x16302a)
      box(u,v+s*.15,TOP-.78,.78,.3,.2,brass);box(u,v+s*.14,F+.12,.72,.28,.24,iron)
    }
    // Ribs in the plaster of the north wall and the end wall.
    for(let u=a.u0+1;u<a.u1-.8;u+=.34)box(u,a.v0+.02,(F+3.4+TOP-.8)/2,.05,.05,TOP-4.2-F,0xdacfb1)
    const bar=-74.4
    has.counter(fit(own,bar,a.v0+2.5,F,'south'),10.4,{ink:0x9b7a42,top:0xb4b8b8,high:1.1})
    const back=fit(own,bar,a.v0+.12,F,'south')
    back.hard.box(0,0,.3,10.4,1,.55,0x24483b)
    has.shelves(back,9.8,[1.1,1.55,2,2.45],[0x5b2f16,0x2d5a34,0xb98a2f,0xd8d2c0,0x8c2f2a,0x23404f,0x6f8f5a],303,0x4a3120)
    has.espresso(back,3.8,1,.36)
    for(let i=0;i<9;i++)has.stool(fit(own,bar-4.5+i*1.1,a.v0+3.35,F),0,0,0x2f5b4c)
    for(let i=0;i<7;i++){has.pendant(fit(own,bar-4.4+i*1.47,a.v0+2.6,F),0,0,TOP-F,2.35,0xb9904e,.15);lamp(a,bar-4.4+i*1.47,a.v0+2.6,F+2.3,2.8)}
    // Three paintings between lamps of brass over the long sofa.
    for(let i=0;i<4;i++){
      const v=-31+i*4,f=fit(own,a.u0,v,F,'east')
      f.soft.box(0,2.5,.05,.12,.5,.08,brass);for(const y of [2.46,2.9])f.glow.post(0,y,.16,.07,.2,glowing,.05,10)
      lamp(a,a.u0+.5,v,F+2.8,3)
      if(i===3)continue
      box(a.u0+.04,v+2,F+2.75,.08,2.7,1.8,brass);art.hang(view,i+1,a.u0+.09,v+2,F+2.75,2.5,1.6,'east')
    }
    lay(a,westTables,'marble',[0x2f5b4c,0x8a4a37,0x8f7a3f],0x2f5b4c,0x24483b,310)
    panelled(a.u0,a.v0,a.u0,a.v1,1,0x5a4430,1.35);panelled(a.u1,a.v0,a.u1,-24.8,-1,0x5a4430,1.35);panelled(a.u1,-15.6,a.u1,a.v1,-1,0x5a4430,1.35)
    for(const [u,v] of [[-78,-28.9],[-66.8,-28.9],[-72.6,-20.2],[-78.6,-18.4],[-66.4,-18.4]] as const)drum(a,u,v,.8,0xd9c49a)
    has.plant(fit(own,a.u1-.8,-26.2,F),2.4,351);has.plant(fit(own,a.u1-.75,-14.8,F),2.3,352);has.plant(fit(own,a.u0+.8,-33.4,F),2.2,353)
    names.hang(print,0,bar,a.v0+.3,F+3.35,6.2,.58,'south')
  }
  yield
  // ---- East: the painting over a timber opening, a bar in orange-brown tiles, cane chairs
  {
    const a=east,d=dice(401),windows=shell(a,0xd8c7a6,0x8a5f3c,0xa88f68,'west'),mid=-24.6
    for(const u of [a.u0+.35,...windows.slice(1).map((u,i)=>(u+windows[i])/2),a.u1-.3])for(const [v,s] of [[a.v1,-1],[a.v0,1]] as const){
      box(u,v+s*.1,(F+TOP-.7)/2,.56,.2,TOP-.7-F,0xb99a6c);box(u,v+s*.13,F+.65,.66,.26,1.3,oakDark);box(u,v+s*.13,TOP-.78,.7,.26,.2,oak)
    }
    box((a.u0+a.u1)/2,a.v0+.03,F+.65,a.u1-a.u0,.06,1.3,oakDark)
    box(a.u1-.03,(a.v0+a.v1)/2,F+.65,.06,a.v1-a.v0,1.3,oakDark)
    // Eight metres of lake and pines in a frame of oak.
    box(a.u1-.06,mid,F+3.55,.12,8.5,5.15,oak);art.hang(view,0,a.u1-.14,mid,F+3.55,8,4.7,'west')
    for(const s of [-1,1])box(a.u1-.12,mid+s*4.2,F+3.55,.2,.16,5.2,oakDark)
    for(const y of [F+.98,F+6.12])box(a.u1-.12,mid,y,.2,8.6,.18,oakDark)
    for(const k of [-2.6,0,2.6]){box(a.u1-.4,mid+k,F+6.4,.5,.05,.05,brass);fit(own,a.u1-.62,mid+k,F+6.33).glow.box(0,0,0,.08,.03,.8,glowing);lamp(a,a.u1-1.3,mid+k,F+5.4,5)}
    // The bar.
    const bar=-22.4,f=fit(own,bar,a.v0+2.6,F,'south')
    has.counter(f,8.6,{ink:0xa85a2c,top:0x3a2c22,ribs:false,high:1.1})
    for(let i=0;i<43;i++)for(let k=0;k<5;k++)f.soft.box(-4.2+i*.2,.13+k*.18,.345,.19,.17,.014,has.near(k%2?0xb8622f:0xa9552a,d,.16))
    const back=fit(own,bar,a.v0+.14,F,'south')
    back.hard.box(0,0,.3,8.6,1,.55,0x7a4526);has.shelves(back,8.2,[1.1,1.55,2],[0x5b2f16,0x2d5a34,0xb98a2f,0xd8d2c0,0x8c2f2a,0x4c6b70],403,oakDark);has.espresso(back,-2.9,1,.36)
    for(let i=0;i<7;i++)has.stool(fit(own,bar-3.6+i*1.2,a.v0+3.45,F),0,0,0x7a4a2c)
    for(let i=0;i<6;i++){has.pendant(fit(own,bar-3.6+i*1.45,a.v0+2.7,F),0,0,TOP-F,2.3,0xa8622f,.2);lamp(a,bar-3.6+i*1.45,a.v0+2.7,F+2.2,3)}
    names.hang(print,1,bar,a.v0+.32,F+3.1,5.6,.52,'south')
    lay(a,eastTables,'oak',[0xb8894f,0xa8743c,0x7a4a2c],0x7a4426,0x8c4a24,430)
    panelled(a.u0,a.v0,a.u0,-24.8,1,0x6a4226,1.9);panelled(a.u0,-15.6,a.u0,a.v1,1,0x6a4226,1.9);panelled(a.u1,a.v0,a.u1,-29,-1,0x6a4226,1.9);panelled(a.u1,-20.2,a.u1,a.v1,-1,0x6a4226,1.9)
    for(const [u,v] of [[-29.6,-28.9],[-18.6,-28.9],[-24.2,-20.2],[-29.4,-18.4],[-18.4,-18.4]] as const)drum(a,u,v,.72,0xe2cfa6)
    for(const [u,v,k] of [[a.u0+.8,-26.2,1],[a.u0+.75,-14.8,2],[a.u1-.6,-33.4,3]] as const)has.plant(fit(own,u,v,F),2.2+.1*k,480+k)
  }
  yield
  const stone=grain('planks'),trowel=grain('plaster'),polish=initialLevel.stations==='high',day=polish?diningDaylight:undefined
  yield* lightUp(floor,light,.16);yield* lightUp(walls,light,.2);yield* lightUp(own,light,.24,true)
  const ground=polished(roomLight(paint({map:stone}),40,.62,3,.2,polish?light=>{diningDaylight(light);light.directSpecular.addAssign(polishedStone(stone,F).mul(tracedRooms.oneMinus()).mul(.4).add(lampShine(stone,.6,BOARDS)))}:undefined,'baked'),stone,BOARDS),plaster=roomLight(paint({map:trowel}),40,.6,3,.12,day,'baked'),plain=roomLight(paint(),40,.6,3,.16,day,'baked')
  const inks=[new MeshBasicMaterial({map:art.map}),new MeshBasicMaterial({map:names.map})]
  disposables.push(stone,trowel,ground,plaster,plain,...inks,art.map,names.map)
  const laid=floor.hang(root,ground,'Ravintoloiden lattia'),stands=walls.hang(root,plaster,'Ravintoloiden seinät')
  yield* lampsOn(laid?.geometry,light,.16);yield* lampsOn(stands?.geometry,light,.2)
  yield
  const mesh=yield* own.meshing(plain,'Ravintoloiden kalusteet')
  yield* lampsOn(mesh?.geometry,light,.24,true)
  if(mesh)root.add(mesh)
  traceIn(root,diningLit(light,TOP),disposables)
  print.hang(root,inks[1],'Ravintoloiden kyltit');view.hang(root,inks[0],'Ravintolan maalaus')
  own.glow.add(root,lit,'Ravintoloiden valaisimet')
  own.clear();own.glow.clear()
  return root
}
