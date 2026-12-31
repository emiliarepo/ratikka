import {MeshBasicMaterial,type MeshBasicMaterial as Lit} from 'three'
import type {Steps} from '../../core/works.js'
import {Batch,group,paint} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {roomLight} from '../../render/room-light.js'
import {hallFloor as F,rooms,type Area} from '../../town/landmarks/asema/hall-plan.js'
import {lakeland,lettering,painting} from './hall-art.js'
import * as has from './hall-furniture.js'
import {Printed,Skin,at,dice,fit,grain,lightUp,sheetOf,yard,type RoomLamp} from './hall-kit.js'
import {StationBatch,glowing} from './station-batch.js'

const TOP=10.4,oak=0x8a5a30,oakDark=0x5a381f,brass=0xb9904e,iron=0x232527
const west=rooms.westDining,east=rooms.eastDining

/**
 * The two restaurants beside the entrance hall: the former ticket hall in the west, and the hall with the great painting in the east.
 * They are drawn on `own`, which leaves the light of their lamps in its colours. Their windows go into `sky`, which is as bright as the day outside. The entrance hall draws the wall with the arch.
 */
export function* diningRooms(own:StationBatch,sky:Batch,lit:Lit,disposables:{dispose():void}[]):Steps<ReturnType<typeof group>>{
  const root=group('Aseman ravintolat'),floor=new Skin(2.3),walls=new Skin(3.1),print=new Printed(),view=new Printed(),light:RoomLamp[]=[]
  const box=(u:number,v:number,h:number,w:number,d:number,t:number,ink:number)=>own.axis(yard,u,h,-v,w,t,d,ink)
  const lamp=(room:Area,u:number,v:number,h:number,power:number)=>{light.push({u,v,h,power,room})}
  const art=sheetOf([lakeland,painting(12),painting(16),painting(20)],2,initialLevel.compact?1024:2048,initialLevel.compact?320:640)
  const names=sheetOf([lettering('Ravintola Hidas Juna','#1d332b','#e8d3a0'),lettering('Ravintola Vaaran Laella','#6d3d22','#f6e3bd')],1,1024,96)

  function shell(room:Area,wall:number,ground:number,over:number,inner:'east'|'west'){
    floor.flat(room,F,ground);walls.flat(room,TOP,over)
    const windows=Array.from({length:5},(_,i)=>room.u0+(room.u1-room.u0)*(i+.5)/5)
    // Five tall windows of oak towards Kaivokatu.
    walls.wall(room.u0,room.v1,room.u1,room.v1,F,TOP,wall,windows.map(u=>({from:u-1.15-room.u0,to:u+1.15-room.u0,low:F+1,high:9.3})))
    for(const u of windows){
      const v=room.v1+.06
      sky.quad(at(u-1.15,v,F+1),at(u+1.15,v,F+1),at(u+1.15,v,9.3),at(u-1.15,v,9.3),0xffffff)
      for(const d of [-1.12,-.38,.38,1.12])box(u+d,room.v1+.02,(F+10.3)/2,.09,.2,8.3-F,oak)
      for(const h of [F+1.03,F+2.5,F+3.9,9.27])box(u,room.v1+.02,h,2.3,.18,.09,oak)
      box(u,room.v1-.1,F+.96,2.7,.34,.07,oakDark)
      lamp(room,u,room.v1-1.1,F+3.4,2.6)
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
    f.soft.box(0,4.7,0,.035,TOP-F-4.7,.035,brass);f.soft.post(0,3.95,0,r,.62,shade,r,18);f.glow.post(0,3.93,0,r*.96,.02,glowing,r*.9,18)
    for(const y of [3.93,4.55])f.soft.post(0,y,0,r+.015,.04,brass,r+.015,18)
    lamp(room,u,v,F+3.7,15)
  }

  // ---- West: green pilasters, velvet chairs and a long bar
  {
    const a=west,d=dice(301),windows=shell(a,0xcdc2a4,0x3b3d3f,0xb9ac8c,'east')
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
    has.banquette(fit(own,a.u0+.36,-25,F,'east'),14.4,0x2f5b4c,305)
    for(let i=0;i<7;i++){has.table(fit(own,a.u0+1.25,-31+i*2,F,Math.PI/2),{kind:'marble',chairs:1,lamp:true,ink:0x8a4a37,seed:310+i});lamp(a,a.u0+1.2,-31+i*2,F+1.15,.7)}
    for(let i=0;i<5;i++)for(const v of [-29.4,-26.4,-23.4,-16.4]){
      const u=-79.2+i*3.7+d.between(-.25,.25)
      if(v>-24&&v< -22&&i===4)continue
      has.table(fit(own,u,v+d.between(-.2,.2),F,d.between(0,3)),{kind:'marble',chairs:d.next()<.3?2:d.next()<.7?3:4,lamp:d.next()<.55,ink:d.pick([0x2f5b4c,0x8a4a37,0x8f7a3f]),seed:330+i*10+(v|0)})
    }
    for(const [u,v] of [[-78,-28],[-71.8,-28],[-65.6,-28],[-78,-19.4],[-71.8,-19.4],[-65.6,-19.4]] as const)drum(a,u,v,.85,0xd9c49a)
    has.plant(fit(own,a.u1-1,-25.4,F),2.4,351);has.plant(fit(own,a.u1-1,-15,F),2.5,352);has.plant(fit(own,a.u0+.8,-33.4,F),2.2,353)
    names.hang(print,0,bar,a.v0+.3,F+3.35,6.2,.58,'south')
    fit(own,a.u1-1.3,-22.1,F,'east').hard.box(0,0,0,.6,1.12,.5,oakDark)
  }
  yield
  // ---- East: the painting over a timber opening, a bar in orange-brown tiles, cane chairs
  {
    const a=east,d=dice(401),windows=shell(a,0xd8c7a6,0x6a4c34,0xa88f68,'west'),mid=-24.6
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
    for(let i=0;i<4;i++)for(const v of [-29.2,-26,-23,-16.4]){
      const u=-30.6+i*4.1+d.between(-.25,.25)
      has.table(fit(own,u,v+d.between(-.2,.2),F,d.next()*.5),{kind:'oak',chairs:d.next()<.5?4:2,lamp:d.next()<.6,ink:d.pick([0xb8894f,0xa8743c,0x7a4a2c]),seed:430+i*10+(v|0)})
    }
    has.banquette(fit(own,a.u1-.42,mid,F,'west'),8.2,0x7a4426,405)
    for(let i=0;i<4;i++)has.table(fit(own,a.u1-1.3,mid-3+i*2,F,-Math.PI/2),{kind:'oak',chairs:1,lamp:true,ink:0xb8894f,seed:470+i})
    for(const [u,v] of [[-29.4,-27.6],[-23.6,-27.6],[-17.8,-27.6],[-29.4,-19.4],[-23.6,-19.4],[-17.8,-19.4]] as const)drum(a,u,v,.75,0xe2cfa6)
    for(const [u,v,k] of [[a.u0+1,-25.4,1],[a.u0+1,-15,2],[a.u1-.8,-30.2,3],[a.u1-.8,-15.2,4]] as const)has.plant(fit(own,u,v,F),2.2+.1*k,480+k)
    fit(own,a.u0+1.3,-22.1,F,'west').hard.box(0,0,0,.6,1.12,.5,oakDark)
  }
  yield
  const stone=grain('terrazzo'),trowel=grain('plaster')
  yield* lightUp(floor,light,.16);yield* lightUp(walls,light,.2);yield* lightUp(own,light,.24,true)
  const ground=roomLight(paint({map:stone}),40,.62,3,.2),plaster=roomLight(paint({map:trowel}),40,.6,3,.12),plain=roomLight(paint(),40,.6,3,.16)
  const inks=[new MeshBasicMaterial({map:art.map}),new MeshBasicMaterial({map:names.map})]
  disposables.push(stone,trowel,ground,plaster,plain,...inks,art.map,names.map)
  floor.hang(root,ground,'Ravintoloiden lattia');walls.hang(root,plaster,'Ravintoloiden seinät')
  yield
  const mesh=yield* own.meshing(plain,'Ravintoloiden kalusteet')
  if(mesh)root.add(mesh)
  print.hang(root,inks[1],'Ravintoloiden kyltit');view.hang(root,inks[0],'Ravintolan maalaus')
  own.glow.add(root,lit,'Ravintoloiden valaisimet')
  own.clear();own.glow.clear()
  return root
}
