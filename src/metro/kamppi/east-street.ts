import {terminalLanding} from './terminal.js'
import {hallMaterials,pillar,validator} from './materials.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {CanvasTexture,FrontSide,Group,Mesh,MeshBasicMaterial,Plane,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {paint} from '../stations/finishes.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {createEscalator,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import {joinStationContact,type StreetPortal} from '../access/street-portal.js'
import {eastHallContains,eastHallWithLift,eastLiftAperture,eastLiftFace,eastLiftFits,eastShafts} from './east-lift-fit.js'
import {createNarinkkaMetroLift} from './east-lift.js'
import {finishKamppiEastHall} from './east-finish.js'
import {eastApron,eastDeckJoin,eastDistance,eastHall,eastHead,eastHeight,eastHalf,eastLane,eastLevel,eastPlatform,eastRun,eastToe,
  eastV,eastVestibule,eastVestibuleHalf,kamppiD,kamppiEastPackMatches,kamppiKStair,kamppiStation,narinkkaAxis,narinkkaDoor,
  narinkkaLocal,narinkkaStart,narinkkaWorld,narinkkaYaw} from './east-fit.js'
export {kamppiD,kamppiArchive,kamppiStation} from './east-fit.js'

type XZ=readonly [number,number]
const E=eastLevel,M=eastPlatform,v0=eastV,lip=eastHead,run=eastRun,join=eastDeckJoin
const rim=eastHalf,rail=eastLane,rise=E-M
const stone=0x8d8c86,white=0xe9e6da,iron=0x545759,cyan=0x9caeb1,light=0xfff1da
const stripe=0xf2cb65
const nearLane=(d:number)=>d < -rail*.5?-rail:d>rail*.5?rail:0
const isTread=(d:number)=>d>.26&&d<run-.27
const treadWidth=(d:number)=>Math.abs(nearLane(d)-d)<.51
const openShaft=(d:number,v:number)=>d>=-.36&&d<=join&&Math.abs(v-v0)<rim+.05
// Only the original east end of the underground wall/ceiling can overlap.
function eastRoomCut(){
  const {x,z}=narinkkaAxis
  const [tx,,tz]=narinkkaWorld([eastToe+1.04,M,eastV])
  const a=x*tx+z*tz,b=-z*tx+x*tz
  return [new Plane(new Vector3(x,0,z),-a),new Plane(new Vector3(-x,0,-z),a-4.41),
    new Plane(new Vector3(z,0,-x),b-rim),new Plane(new Vector3(-z,0,x),-b-rim),
    new Plane(new Vector3(0,-1,0),M+.064)]
}

export function createKamppiEastStreet(quality:'high'|'light',station:Station,withLift=false):StreetPortal[]{
  if(!kamppiEastPackMatches(station))return []
  const group=new Group(),lifts=withLift&&eastLiftFits(station)?eastShafts.map(createNarinkkaMetroLift):[]
  const lift=lifts.length>0
  const plan=lift?eastHallWithLift:eastHall
  const inHall=(u:number,v:number)=>eastHallContains(plan,u,v)
  group.name='Kamppi · Narinkka D, E hall and Gekko bank'
  const structural=new Batch(narinkkaWorld),finish=new Batch(narinkkaWorld),glazing=new Batch(narinkkaWorld)
  const free:(()=>void)[]=[]
  const put=(p:XZ,h:number):Point=>[p[0],h,p[1]]
  const face=(b:Batch,p:XZ,q:XZ,lo:number,hi:number,tint:number)=>{
    b.quad(put(p,lo),put(q,lo),put(q,hi),put(p,hi),tint,[.79,.86,.98,.91])
  }
  const flat=(b:Batch,u:number,U:number,v:number,V:number,h:number,tint:number)=>
    b.quad([u,h,v],[U,h,v],[U,h,V],[u,h,V],tint)

  const textures=hallMaterials(narinkkaWorld,'east')
  const ceiling=E+3.77
  for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
    const A=plan[a],B=plan[b],C=plan[c]
    textures.floor.quad(put(A,E),put(B,E),put(C,E),put(C,E),0xaba39a)
    textures.ceiling.quad(put(A,ceiling),put(B,ceiling),put(C,ceiling),put(C,ceiling),0xb4a690)
  }
  const doorA=eastVestibule-eastVestibuleHalf,doorB=eastVestibule+eastVestibuleHalf
  flat(structural,-.17,0,doorA,doorB,E,stone)
  structural.quad([0,E,doorA],[1.17,E-.168,doorA],[1.17,E-.168,doorB],[0,E,doorB],stone)
  for(const d of [-1,1]){
    const v=eastVestibule+d*eastVestibuleHalf
    structural.box(.026,E,v,.18,2.89,.135,iron)
    face(glazing,[0,v],[0,eastVestibule+d*2.38],E+.16,E+2.65,cyan)
    structural.box(.101,E+.055,v,.122,2.733,.036,0xb7b8b2)
    structural.box(.075,E+2.805,eastVestibule+d*1.665,.122,.47,.561,0x293d45)
    for(const h of [.11,1.06,2.53])structural.box(.078,E+h,v+d*.218,.081,.058,.448,0x949695)
    structural.box(.048,E+2.643,eastVestibule+d*.979,.172,.074,1.958,0x252a30)
    flat(finish,.033,.115,eastVestibule+d*.148,eastVestibule+d*1.832,E+2.64,light)
  }
  face(structural,[0,doorA],[0,doorB],E+2.78,ceiling,iron)
  for(let i=1;i<plan.length;i++){
    const a=plan[i],b=plan[(i+1)%plan.length]
    if(a[0]===lip&&b[0]===lip){
      // Cut the E spandrel at the actual rounded portal, not across the three decks.
      continue
    }
    if(a[0]===-46.71&&b[0]===a[0]){
      const {centre,halfWidth}=kamppiKStair
      const l:XZ=[a[0],centre-halfWidth],r:XZ=[a[0],centre+halfWidth]
      face(structural,a,l,E,ceiling,iron)
      face(structural,r,b,E,ceiling,iron)
      face(structural,l,r,E+3.65,ceiling,white)
      continue
    }
    const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2.12)),curve=(t:number):XZ=>
      [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
    const bounds=Array.from({length:n+1},(_,i)=>i/n)
    const shaftWall=lift&&a[1]===eastLiftFace&&b[1]===eastLiftFace
    if(shaftWall)for(const x of eastShafts)for(const u of [x-eastLiftAperture,x+eastLiftAperture]){
      const t=(u-a[0])/(b[0]-a[0]);if(t>0&&t<1)bounds.push(t)
    }
    bounds.sort((a,b)=>a-b)
    for(let k=1;k<bounds.length;k++){
      const p=curve(bounds[k-1]),q=curve(bounds[k])
      if(shaftWall){
        // The paired lift doors sit in one pale pier. Do not lay the
        // extended concourse's decorative stripe on the same wall plane.
        const open=eastShafts.some(x=>Math.abs((p[0]+q[0])*.5-x)<eastLiftAperture)
        face(structural,p,q,open?E+2.262:E-.035,ceiling,0xcdc8ba)
        continue
      }
      face(structural,p,q,E-.035,E+.21,0x6d6e6b)
      face(structural,p,q,E+.21,E+2.63,i<7?0x414e51:[0x928d7e,0xb5ad99,0x777a72,0xbcb5a4][(k+i)%4])
      face(structural,p,q,E+2.63,ceiling,i<7?0x4c5b61:0xa9a79d)
      if(i<7){
        const tint=[0xcfb986,0x657f87,0xc2c4ab][(i+k)%3]
        if(lift){
          const n=Math.hypot(q[0]-p[0],q[1]-p[1]),m=[(p[0]+q[0])*.5,(p[1]+q[1])*.5]
          const x=(p[1]-q[1])/n,z=(q[0]-p[0])/n
          const inset=inHall(m[0]+x*.1,m[1]+z*.1)?.021:-.021
          const offset=([u,v]:XZ):XZ=>[u+x*inset,v+z*inset]
          face(finish,offset(p),offset(q),E+2.32,E+2.40,tint)
        }else face(finish,p,q,E+2.32,E+2.40,tint)
        finish.box(p[0],E+.24,p[1],.056,2.6,.056,iron)
      }
    }
  }
  // Broad bands of mall lighting and the exterior-visible door frame.
  for(const [u,v,y] of [[-3,41,ceiling],[-11.5,41,ceiling],[-19.5,41,ceiling],[-28,41,ceiling],[-36,40.87,ceiling],
     [-39.1,36.55,ceiling],[-42.4,32.54,ceiling],[-46.8,29.1,ceiling],[-49.6,24.10,ceiling],[-49.52,19.45,ceiling]]){
    flat(finish,u-1.53,u+1.53,v-.105,v+.105,y-.026,light)
  }
  for(const [u,v] of [[-9.15,43.73],[-20.4,43.73],[-31.8,43.71],[-46.8,33.66],[-51.7,22.75]]){
    pillar(structural,u,v,E,.195)
    textures.shadow(u,v,E+.017,.72)
  }

  if(lift){
    // Source-backed separation from the local-bus bay side of E.
    // These dark glass-like panels and light strips do not expose
    // an unmodeled bus platform or a new contact surface.
    const seam=(-.0001)
    for(let u=-90.89;u< -39.46;u+=1.18){
      for(const v of [38.16,38.9,39.64,40.38,41.12,41.86,42.60])
        if(inHall(u,v)&&inHall(u+1.13,v+.024)){
          flat(finish,u,u+1.13,v-.012,v+.012,E+.006+seam,0x777b75)
          flat(finish,u-.013,u+.013,v-.008,v+.72,E+.008+seam,0x777b75)
        }
      if(Math.round(u*3)%9===0)flat(finish,u-.5,u+.5,40.17,40.38,ceiling-.032,light)
    }
    for(let v=eastLiftFace+.82;v<39.2;v+=1.65){
      flat(finish,-93.28,-92.48,v-.087,v+.08,ceiling-.028,light)
      for(const u of [-94.2,-91.7])flat(finish,u-.023,u+.023,v-.79,v+.79,E+.013,0xa6a292)
    }
  }

  const k=kamppiKStair
  const left=k.centre-k.halfWidth,right=k.centre+k.halfWidth
  flat(structural,-46.75,k.start,left,right,E-.002,stone)
  flat(structural,-46.75,k.start,left,right,E+3.65,white)
  for(const v of [left,right])face(structural,[-46.73,v],[k.start,v],E,E+3.67,iron)

  const sign=(u:number,v:number,y:number,front:boolean,text:string,sv:string,tint='#ce2e21',half=1.37)=>{
    if(typeof document==='undefined')return
    const canvas=document.createElement('canvas')
    canvas.width=630;canvas.height=126
    const ctx=canvas.getContext('2d');if(!ctx)return
    ctx.fillStyle=tint;ctx.fillRect(0,0,630,76)
    ctx.fillStyle='#f2eee1';ctx.fillRect(0,76,630,50)
    ctx.fillStyle='#fff';ctx.font='bold 38px sans-serif';ctx.fillText(text,20,52,594)
    ctx.fillStyle='#263a3d';ctx.font='bold 26px sans-serif';ctx.fillText(sv,21,111,594)
    const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace
    const p=v+(front?half:-half),q=v+(front?-half:half)
    const geom=new Batch(narinkkaWorld,tex)
    geom.quad([u,y,p],[u,y,q],[u,y+.48,q],[u,y+.48,p],0xffffff)
    const dispose=geom.finish(group),mesh=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
    mesh.material.side=FrontSide
    free.push(()=>{dispose();tex.dispose()})
  }
  sign(.059,eastVestibule,E+2.72,true,'M    Kamppi · Kampen','D   Narinkka / Narinken')
  sign(-.076,eastVestibule,E+2.72,false,'D    Ulos / Utgång','Narinkka / Narinken')
  sign(lip+.23,v0,E+2.68,true,'↑   M    Metro    M   ↓','Metrolaituri / Metroplattform','#46505a',1.11)
  sign(lip-.38,v0,E+2.54,false,'D    Ulos / Utgång','Narinkka  ·  E-taso','#334b5d',1.24)
  sign(k.start-.38,k.centre,E+2.46,false,'K   Kaukoliikenne','Fjärrtrafik · 1–35','#494264',1.74)
  sign(k.end+.45,k.centre,k.deck+2.49,false,'K    1–35','Kaukoliikenne / Fjärrtrafik','#574467',1.64)
  structural.box(k.end+.49,k.deck+2.48,k.centre,.072,.50,3.31,iron)
  for(const s of [-1,1])structural.box(k.end+.49,k.deck+2.98,k.centre+s*1.35,.03,.69,.03,iron)
  sign(k.end+.53,k.centre,k.deck+2.49,true,'E    Metro','Narinkka / Narinken','#0076ab',1.64)

  if(lift){
    sign(-40.8,40.50,E+2.91,true,'M    Hissi / Hiss','E-taso · Matkakeskus','#334b5d',1.74)
    sign(-87.48,40.06,E+2.91,true,'M    Hissi / Hiss','Metrolaituri · Metroplattform','#334b5d',1.75)
  }

  const panels=new Batch(p=>p),signs=concourseSigns(panels,'Kamppi','Kampen')
  const board=(u:number,v:number,across:boolean,w:number,front:Parameters<typeof signs.hanging>[4])=>{
    const [x,,z]=narinkkaWorld([u,E,v]),axis:XZ=across?[narinkkaAxis.z,-narinkkaAxis.x]:[-narinkkaAxis.x,-narinkkaAxis.z]
    signs.hanging([x,z],axis,E,w,front,['D','Narinkka','Narinken','↑'],3.77)
  }
  board(-14.6,41,false,3.8,'platform')
  board(-47.5,26.8,true,3.31,'platform')
  if(lift){
    board(-92.85,33.9,true,3.1,'lift')
    const gates=typeof document==='undefined'?undefined:paint(512,128*15,c=>{
      c.textBaseline='middle'
      for(let i=0;i<15;i++){
        const y=(14-i)*128
        c.fillStyle='#19202e';c.fillRect(0,y,512,128)
        c.fillStyle='#007ac9';c.fillRect(7,y+6,117,116)
        c.fillStyle='#f6fbfb';c.font='bold 80px Arial';c.fillText(String(41+i),17,y+68,96)
        c.font='bold 36px Arial';c.fillText('Lähiliikenne',148,y+43)
        c.font='32px Arial';c.fillText('Närtrafik',148,y+88)
      }
    })
    const gate=new Batch(narinkkaWorld,gates)
    for(let i=0;i<15;i++){
      const u=-87+i*3.2
      const v=43.09+(u+94)*.019
      structural.box(u,E,v,3.17,2.54,.18,0x27323c)
      finish.box(u,E+.093,v-.107,3.02,2.178,.05,[0x415460,0x48515a,0x36434d][i%3])
      for(const x of [u-1.47,u-.84,u,u+.84,u+1.47])finish.box(x,E+.04,v-.156,.059,2.37,.063,0xa69d91)
      for(const h of [.3,.97,2.201])finish.box(u,E+h,v-.175,2.98,.049,.036,0xbcbbb6)
      finish.box(u,E+2.3,v-.098,2.02,.55,.18,0x191c24)
      finish.box(u,E+3.06,v-.131,3.12,.079,.253,0x8e877e)
      const l=v-.201
      gate.quad([u+.945,E+2.333,l],[u-.945,E+2.333,l],[u-.945,E+2.806,l],[u+.945,E+2.806,l],
        0xffffff,undefined,1,.97/15,(i+.015)/15)
      flat(finish,u-1.36,u+1.36,v-.251,v-.133,E+3.049,0xfff8ec)
      for(let j=0;j<12;j++)flat(finish,u-.021,u+.021,v-.37-j*.17,v-.273-j*.17,E+.012,0xbcb8b1)
      if(i%3===0){
        finish.box(u,E+2.453,v-.86,.101,.48,.673,0x161b23)
        finish.box(u,E+2.933,v-.86,.031,.837,.031,0x636468)
        for(const s of [-1,1]){
          const x=u+s*.056
          gate.quad([x,E+2.47,v-.86+s*.31],[x,E+2.47,v-.86-s*.31],
            [x,E+2.917,v-.86-s*.31],[x,E+2.917,v-.86+s*.31],0xffffff,undefined,.247,.97/15,(i+.015)/15)
        }
      }
    }
    const releaseGates=gate.finish(group)
    free.push(()=>{releaseGates();gates?.dispose()})
    for(let v=24;v<37;v+=1.2){
      finish.box(-89.11,E+.13,v,.065,2.71,1.16,0x9a775e)
      for(let j=0;j<10;j++)finish.box(-89.18,E+.18,v-.54+j*.12,.079,2.58,.074,0xcba278)
      finish.box(-89.18,E+2.85,v,.087,.23,1.2,0xce3323)
      finish.box(-89.19,E+3.11,v,.18,.045,1.2,0xfff5dc)
      finish.box(-96.32,E+.32,v,.18,2.3,.07,0xa9aaaa)
      finish.box(-96.32,E+1.4,v,.13,.076,1.2,0xa9aaaa)
    }
    for(const v of [26,30.5,35]){
      textures.shadow(-89.65,v,E+.018,.68,1.7)
      for(let i=0;i<5;i++)structural.box(-89.5-i*.1,E+.45,v,.084,.085,2.27,0xc59769)
      for(const s of [-.89,.89])structural.box(-89.72,E,v+s,.42,.45,.089,0x55595d)
    }
  }
  for(const d of [-1.5,-.5,.5,1.5]){
    const v=v0+d*rail
    structural.box(lip+.19,E,v,.094,2.23,.084,iron)
    structural.box(lip+.24,E+.012,v,.048,2.19,.047,0xbbbbb7)
    if(Math.abs(d)<1){
      validator(structural,lip+.91,v,E)
      textures.shadow(lip+.91,v,E+.015,.48)
    }else structural.box(lip+.77,E+.97,v,1.19,.064,.06,0x93938c)
  }
  structural.box(lip+.19,E+2.21,v0,.114,.082,rim*1.72,iron)
  structural.box(lip+.25,E+2.244,v0,.036,.027,rim*1.72,0xcccac4)
  for(const d of [-1,1]){
    finish.box(lip+.23,E+2.29,v0+d*1.33,.16,.123,.22,0x282f34)
    finish.box(lip+.32,E+2.31,v0+d*1.33,.033,.079,.063,d===1?0xee3d28:0x26ce79)
    structural.box(lip+1.32,E,v0+d*rail*1.5,.087,1.04,.087,0x858681)
  }
  for(const v of [18.43,19.33]){
    structural.box(-53.11,E,v,.71,2.02,.872,0x005cab)
    finish.box(-52.74,E+.097,v,.048,.449,.86,0xd6d9cd)
    finish.box(-52.744,E+.553,v,.042,1.34,.864,0x006fbe)
    finish.box(-52.702,E+.728,v+.12,.057,.089,.51,0x333739)
    finish.box(-52.692,E+1.024,v+.18,.091,.333,.363,0x142232)
    finish.box(-52.642,E+1.05,v+.18,.017,.278,.303,0x47809f)
    for(let i=0;i<3;i++)finish.box(-52.628,E+1.114+i*.071,v+.18,.012,.023,.189,0xa0e6f4)
    finish.box(-52.694,E+.987,v-.217,.057,.223,.126,0x41494b)
    finish.box(-52.671,E+1.069,v-.217,.039,.08,.113,0xb6b8ad)
    sign(-52.684,v,E+1.488,true,'Liput  Biljetter  Tickets','HSL    HRT','#007ac9',.432)
    textures.shadow(-52.723,v,E+.016,.94,.68)
  }
  free.push(panels.finish(group),signs.finish(group))
  const escalator=createEscalator({run,rise,width:rail*3,quality,lanes:3})
  // The stock escalator model has an asymmetric lane origin. This puts
  // its three contacts at the same ±eastLane and centre as the meshes.
  escalator.group.position.set(...narinkkaWorld([eastToe,M,v0-rail*.5]))
  escalator.group.rotation.y=narinkkaYaw
  group.add(escalator.group)
  const arcTop=3.44
  const ring=(d:number,a:number,widen=0):Point=>{
    const v=v0+(rim+widen)*Math.cos(a),u=lip-d
    return [u,eastHeight(d)+(arcTop+widen)*Math.sin(a),v]
  }
  // Pale ribbed lining at both ends, darker exposed rock in the middle.
  // The visible yellow outer ceramic stays at the E mouth only; no source
  // photo or individual artwork panels have been put into the game.
  const grain=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#b8b7b2';c.fillRect(0,0,256,256)
    let seed=217
    for(let i=0;i<40000;i++){
      seed=Math.imul(seed,1664525)+1013904223>>>0
      c.fillStyle=seed%2?'#ffffff45':'#20202538'
      c.fillRect(seed>>>24,seed>>>8&255,1+(i%3),1)
    }
    c.fillStyle='#615c5a62';c.fillRect(0,0,256,2);c.fillRect(0,0,2,256)
  })
  const lining=new Batch(narinkkaWorld,grain)
  const N=quality==='high'?Math.ceil(run/.52):Math.ceil(run/.82)
  for(let i=0;i<N;i++){
    const d=i*run/N,r=(i+1)*run/N,lo=eastHeight(d),hi=eastHeight(r),rock=d>13&&d<32
    for(const side of [-1,1]){
      const v=v0+side*rim
      structural.quad([lip-d,lo-.24,v],[lip-r,hi-.24,v],[lip-r,hi+1.15,v],[lip-d,lo+1.15,v],rock?0x766b55:0x686e6e)
      if(rock&&i%3===0){
        const q=v-v0,t=v0+q*.988
        finish.quad([lip-d,lo+1.22,t],[lip-r,hi+1.26,t],[lip-r,hi+1.35,t],[lip-d,lo+1.33,t],0x89806c)
      }
    }
    for(let j=0;j<18;j++){
      const t=Math.PI*j/18,a=Math.PI*(j+1)/18
      const raw=rock&&j<5||rock&&j>12
      const shade=(angle:number)=>.48+(.84+.16*Math.cos(d*.55))*Math.sin(angle)**2
      const value=raw?0xb5a98b:d<3.1?0xd4d3c8:white
      lining.quad(ring(d,t),ring(r,t),ring(r,a),ring(d,a),value,[shade(t),shade(t),shade(a),shade(a)])
      if(i%3===0)finish.quad(ring(d,t,-.028),ring(d+.064,t,-.028),ring(d+.064,a,-.028),ring(d,a,-.028),0x72695f)
      if(j===3||j===14)finish.quad(ring(d,t,-.038),ring(r,t,-.038),ring(r,t+.035,-.038),ring(d,t+.035,-.038),light)
      if(d<3.1)finish.quad(ring(d,t,.103),ring(r,t,.103),ring(r,a,.103),ring(d,a,.103),[0xb49a52,0xcdb071,0xc1a965][(i+j)%3])
    }
    finish.quad([lip-d,lo+arcTop-.036,v0-.048],[lip-r,hi+arcTop-.036,v0-.048],
      [lip-r,hi+arcTop-.036,v0+.048],[lip-d,lo+arcTop-.036,v0+.048],light)
  }
  const releaseLining=lining.finish(group)
  free.push(()=>{releaseLining();grain?.dispose()})
  for(let i=0;i<24;i++){
    const a=Math.PI*i/24,b=Math.PI*(i+1)/24
    const rimAt=(angle:number,r:number):Point=>[lip+.16,E+(3.44+r)*Math.sin(angle),v0+(rim+r)*Math.cos(angle)]
    for(const [inner,outer,tint] of [[0,.047,0x3f3933],[.047,.212,0x918b82],[.212,.245,0x544e49]])
      structural.quad(rimAt(a,inner),rimAt(b,inner),rimAt(b,outer),rimAt(a,outer),tint,[.64,.72,1,.96])
    structural.quad(ring(0,a),ring(0,b),rimAt(b,0),rimAt(a,0),0x726f68)
  }
  for(let j=0;j<16;j++){
    const angle=Math.asin(2.325/3.44),span=Math.PI-2*angle
    const a=angle+span*j/16,b=angle+span*(j+1)/16
    const A=ring(-.163,a),B=ring(-.163,b)
    glazing.quad(A,B,[B[0],E+2.325,B[2]],[A[0],E+2.325,A[2]],0x586261)
  }
  for(const d of [-1,1]){
    const v=v0+d*rail*1.5
    structural.box(lip+.2,E+.94,v,1.21,.068,.071,iron)
    structural.box(lip+1.53,E+.94,v,1.41,.068,.071,iron)
    structural.box(lip+2.21,E+.012,v,.068,.953,.074,iron)
  }
  flat(structural,lip+.045-.18,lip+.71,v0-rim,v0+rim,E-.009,stone)
  flat(structural,eastToe-3.4,eastToe+.018,v0-rim,v0+rim,M-.013,stone)
  const passageTop=M+3.45
  flat(structural,eastToe-3.4,eastToe,v0-rim,v0+rim,passageTop,0x33373a)
  for(const v of [v0-rim,v0+rim]){
    face(structural,[eastToe,v],[eastToe-3.4,v],M-.079,passageTop,0x303438)
    const side=v<v0?1:-1
    const base=eastToe-3.26
    for(const d of [.051,.131]){
      const z=v+side*d
      face(glazing,[base,z],[base+.91,z],M+.08,M+2.36,0xaac1c6)
      for(const u of [base,base+.91])structural.box(u,M+.025,z,.054,2.36,.047,0xb8b9b1)
      for(const h of [.06,.984,2.31])structural.box(base+.455,M+h,z,.91,.057,.044,0xb3b6b0)
    }
    for(let i=0;i<5;i++){
      const u=eastToe-3.4+i*.68
      finish.box(u+.335,M+.05,v+side*.014,.653,3.36,.018,0x414347)
      finish.box(u+.34,M+.025,v+side*.018,.68,.116,.037,0x9c9b95)
    }
  }
  for(let i=0;i<18;i++){
    const a=ring(run,i*Math.PI/18),b=ring(run,(i+1)*Math.PI/18)
    structural.quad(a,b,[b[0],passageTop,b[2]],[a[0],passageTop,a[2]],0x26282a)
  }
  for(const side of [-1,1])for(const offset of [.58,1.67,2.77]){
    const u=eastToe-offset,v=v0+side*1.63
    finish.box(u,M+3.398,v,.23,.055,.23,iron)
    flat(finish,u-.08,u+.08,v-.08,v+.08,M+3.392,0xfffcf4)
  }

  free.push(textures.finish(group))
  const dispose=structural.finish(group),releaseGlass=glazing.finish(group)
  const glass=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
  glass.material.transparent=true;glass.material.opacity=.29;glass.material.depthWrite=false
  const probe=eastMeshProbe(group,escalator.group)
  const releaseFinish=finish.finish(group),releaseHall=finishKamppiEastHall(group,quality,!!lift)
  for(const car of lifts)group.add(car.group)
  const terminal=terminalLanding(group,quality,lift)
  const stairsContact:StationContact={
    floor(from,x,z){
      const [u,,v]=narinkkaLocal([x,from[1],z]),[u0,,v1]=narinkkaLocal(from)
      const transfer=terminal.support(u,v,from[1])
      if(transfer!==undefined)return transfer
      const d=eastDistance(u),q=v-v0
      // A separate same-level concourse can run alongside this shaft.
      // Its geometry is not a lane of the escalator at the same chainage.
      if(isTread(d)&&Math.abs(q)<rim+.05){
        if(!treadWidth(q)||isTread(eastDistance(u0))&&Math.abs(v1-v0)<rim+.05&&nearLane(q)!==nearLane(v1-v0))return
        const y=eastHeight(d);return Math.abs(from[1]-y)<.205?y:undefined
      }
      if(d>=run-.31&&d<=join&&Math.abs(q)<rim-.18&&Math.abs(from[1]-M)<.204)return M
      if(d>=-.39&&d<=.28&&Math.abs(q)<rim-.18&&Math.abs(from[1]-E)<.204)return E
      const plane=eastApron(u,v)??(inHall(u,v)?E:undefined)
      return plane!==undefined&&Math.abs(from[1]-plane)<.205?plane:undefined
    },
    obstructed(a,b){
      const [u,,v]=narinkkaLocal(a),[q,,w]=narinkkaLocal(b)
      if(Math.abs(a[1]-eastHeight(eastDistance(u)))<.205&&isTread(eastDistance(u))&&isTread(eastDistance(q))&&Math.abs(v-v0)<rim+.05&&Math.abs(w-v0)<rim+.05&&
        nearLane(v-v0)!==nearLane(w-v0))return true
      return terminal.divider(narinkkaLocal(a),narinkkaLocal(b))||probe.body(a,b,false)
    },
    carry(at){
      const [u,y,v]=narinkkaLocal(at),d=eastDistance(u),q=v-v0
      if(u>k.start)return terminal.carry(u,v,y)
      if(d<.43||d>run-.44||!treadWidth(q)||Math.abs(y-eastHeight(d))>.18)return
      const sign=nearLane(q)<0?-1:1,speed=sign*escalatorSpeed(run,rise)
      return {x:narinkkaAxis.x*speed,z:narinkkaAxis.z*speed}
    },
  }
  const contact=lifts.reduceRight((base,car)=>joinStationContact(car.contact,base),stairsContact)
  const contains=(p:Point)=>{
    if(lifts.some(car=>car.contains(p)))return true
    const [u,y,v]=narinkkaLocal(p),d=eastDistance(u),floor=eastApron(u,v)
    return terminal.support(u,v,y)!==undefined||openShaft(d,v)&&Math.abs(y-eastHeight(d))<.27||
      floor!==undefined&&Math.abs(y-floor)<.27||inHall(u,v)&&Math.abs(y-E)<.27
  }
  const fixed=(x:number)=>x.toFixed(8),poly=plan.map(([u,v],i)=>{
    const [a,b]=plan[(i+1)%plan.length]
    return Math.abs(b-v)<1e-7?'':('if((v>'+fixed(v)+')!=(v>'+fixed(b)+')&&u<('+fixed(a-u)+')*(v-('+
      fixed(v)+'))/('+fixed(b-v)+')+'+fixed(u)+')inRoom=!inRoom;')
  }).join('')
  const terrainCut=(x?:number,z?:number,size=0)=>{
    if(x!==undefined&&z!==undefined&&(x> -655||x+size< -737||z>65||z+size<27))return ''
    return '{vec2 p=worldPos.xz-vec2(-682.27,-2.1);float u=dot(p,vec2('+fixed(narinkkaAxis.x)+','+fixed(narinkkaAxis.z)+
      ')),v=dot(p,vec2('+fixed(-narinkkaAxis.z)+','+fixed(narinkkaAxis.x)+'));bool inRoom=false;'+poly+
      'if((inRoom||u>=0.&&u<1.12&&abs(v-41.001)<1.97)&&worldPos.y>10.19&&worldPos.y<14.05)discard;}'
  }
  return [{group,contact,contains,terrainCut,stationRoomCut:eastRoomCut,additionalStationRoomCuts:()=>lifts.map(car=>car.roomCut()),
    threshold:narinkkaDoor,streetStart:narinkkaStart,
    streetStartBearing:narinkkaDoor.outward+Math.PI,entrance:kamppiD,station:kamppiStation,label:'D',surfaceKey:'7-0',
    streetName:'Narinkka',roomName:'Kamppi east · E level',facadeHalfWidth:eastVestibuleHalf+.16,pavementApron:.94,
    streetSight(p){const [u,y,v]=narinkkaLocal(p);return u> -19&&Math.abs(y-E)<.26&&Math.abs(v-eastVestibule)<3.6},
    update(clock){terminal.update(clock);escalator.update(clock);group.updateMatrixWorld(true)},
    dispose(){terminal.dispose();dispose();releaseGlass();releaseFinish();releaseHall();for(const fn of free)fn();escalator.dispose();for(const car of lifts)car.dispose();group.removeFromParent();group.clear()},
  }]
}
