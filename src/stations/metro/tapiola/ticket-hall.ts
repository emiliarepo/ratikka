import type {Group,Texture} from 'three'
import type {concourseSigns} from '../../parts/access/concourse-signs.js'
import {point,type Plan} from '../../parts/access/passage.js'
import type {BusConnection,DepartureScreen} from '../../parts/access/street-portal.js'
import {signPanels,ticketMachine} from '../../parts/platforms/finishes.js'
import {fitText,metroRed,signSymbol} from '../../parts/platforms/wayfinding.js'
import {signBlue} from '../../parts/platforms/symbols.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {suspendedClock} from '../west/clock.js'
import {board} from './boards.js'
import {islandLobby} from './layout.js'
import {type eastPassage,type fareLines,hallHeads,hallRail,island,islandAxis,islandLocal,publicProfile} from './public-plan.js'

const hall=publicProfile.hall,ceiling=3.47,axis=islandLobby.axis
const world=([s,h,d]:Point):Point=>point(island(s,d),hall+h)
const ink=0x202126,light=0xf5f9f9,steel=0x939698
const bearing=Math.atan2(islandAxis[1],islandAxis[0])
function bays(services:[string,string,number][]):BusConnection[]{
  return services.map(([route,destination,bay])=>[route,destination,'Laituri '+bay+' · Plattform '+bay])
}
const west=bays([
  ['124','Espoonlahti',1],['125','Espoonlahti',2],['118','Espoon keskus',3],['548','Jupperi',4],
  ['549','Jorvi',5],['113','Leppävaara',6],['111','Otaniemi',7],['116','Pohjois-Tapiola / WeeGee',7],
  ['117','Itäranta / Aarnivalkea',7],['119','Niittykumpu / WeeGee',7],['510','Kivenlahti',7],
  ['523','Westendinasema',7],['554','Westendinasema',7],
])
const east=bays([
  ['111','Matinkylä',11],['116','Sateenkaari',11],['119','Tapionaukio',11],
  ['510','Herttoniemi',11],['523','Leppävaara',11],['554','Itäkeskus',11],
])
export const tapiolaHallScreens:readonly DepartureScreen[]=[
  ...hallHeads.map(({s,k,d})=>({
    at:world([s-k*.56,2.38,d]),bearing:bearing+k*Math.PI/2,width:1.55,wall:true,amber:true,
  } as const)),
  {at:world([-16.8,2.18,-5.17]),bearing:bearing-Math.PI/2,width:1.79,wall:true,connections:west},
  ...[west,east].map((connections,i)=>({
    at:world([105.32+i*1.56,2.25,-3.18]),bearing,width:1.43,roof:hall+ceiling,connections,
  })),
]

const cubicles=[[-1.668,1.008],[-.167,1.014],[1.409,1.258]] as const

function hallGraphics(){
  return signPanels<'wc'|'standard'|'accessible'|'west'|'east'>((c,kind,h)=>{
    if(kind==='west'||kind==='east'){
      const rows=kind==='west'?west:east
      c.fillStyle='#f6fbff';c.fillRect(0,0,1024,h)
      c.fillStyle=signBlue;c.fillRect(0,0,1024,164)
      c.fillStyle='#ffffff';c.textBaseline='middle'
      c.font='bold 84px Arial';c.fillText('Bussit   Bussar',38,82)
      signSymbol(c,'bus',864,7,150)
      const space=(h-282)/Math.max(9,rows.length)
      for(const [i,[line,destination,stop]] of rows.entries()){
        const y=254+i*space
        if(i%2===0){c.fillStyle='#deecf8';c.fillRect(0,y-space/2,1024,space)}
        c.fillStyle=signBlue;c.font='bold 62px Arial'
        c.fillText(line,25,y)
        c.fillStyle='#21334a';c.font='56px Arial'
        fitText(c,destination,166,y,666)
        c.fillText(stop.slice(stop.lastIndexOf(' ')+1),885,y)
      }
      return
    }
    if(kind==='wc'){
      c.fillStyle=metroRed;c.fillRect(0,0,1024,h/2)
      c.fillStyle='#fafafa';c.fillRect(0,h/2,1024,h/2)
      c.textAlign='center';c.textBaseline='middle';c.font='bold '+h*.26+'px Arial'
      for(const [offset] of cubicles){
        const x=512-1024*offset/5.18
        c.fillStyle=signBlue;c.fillRect(x-h/4,h/2,h/2,h/2)
        c.fillStyle='#fff';c.fillText('WC',x,h*.76)
      }
      return
    }
    const steel=c.createLinearGradient(0,0,76,h)
    for(const [at,tint] of [[0,'#4e4c4a'],[.09,'#b5aead'],[.13,'#c7c9cc'],[.19,'#9b9693'],[.7,'#bdbbb5'],[1,'#979389']] as const)
      steel.addColorStop(at,tint)
    c.fillStyle=steel;c.fillRect(0,0,1024,h)
    const size=h*.084
    c.save();c.translate(512,h*.246);c.scale(size/100,size/100)
    c.fillStyle=c.strokeStyle='#191920'
    c.lineWidth=7;c.lineCap='round'
    const accessible=kind==='accessible'
    for(const k of [-1,1]){
      const x=31*k-(accessible?42:0)
      c.beginPath();c.arc(x,-38,9,0,2*Math.PI);c.fill()
      c.fillRect(x-11,-24,22,44)
      for(const d of [-1,1]){
        c.fillRect(x+d*6-4,14,8,33)
        c.beginPath();c.moveTo(x+d*9,-19);c.lineTo(x+d*21,8);c.stroke()
      }
      if(k>0){c.beginPath();c.moveTo(x,-27);c.lineTo(x-21,23);c.lineTo(x+21,23);c.fill()}
    }
    if(accessible){
      c.beginPath();c.arc(47,-39,9,0,2*Math.PI);c.fill()
      c.beginPath();c.arc(47,17,26,.17,4.14);c.stroke()
      c.beginPath();c.moveTo(47,-23);c.lineTo(51,5);c.lineTo(78,5);c.lineTo(90,34);c.lineTo(98,31);c.stroke()
    }
    c.restore()
  })
}

function toilets(b:Batch,panels:ReturnType<typeof hallGraphics>,x:number,d:number,k:1|-1){
  const face=x+k*.109
  b.box(x,0,d,.152,ceiling,5.25,0xc0beba)
  b.box(x+k*.081,2.38,d,.039,.614,5.248,ink)
  panels.face([face,2.409,d+k*2.59],[face,2.409,d-k*2.59],.556,'wc')
  for(const [offset,width] of cubicles){
    const z=d+k*offset,half=k*width/2
    b.box(x+k*.081,0,z,.037,2.156,width+.03,ink)
    panels.face([face,.015,z+half],[face,.015,z-half],2.116,offset>1?'accessible':'standard')
    const edge=z+half*.793*(offset>1?-1:1)
    for(const y of [.873,1.14])b.box(face+k*.04,y,edge,.084,.02,.026,steel)
    b.box(face+k*.085,.87,edge,.024,.299,.025,light)
    const call=z-half-k*.147
    b.box(face,0,call,.033,2.344,.237,0xb8b8b2)
    b.box(face+k*.029,1.84,call,.026,.057,.063,0x53ff92)
    for(const y of [.892,1,1.105])b.box(face+k*.028,y,call,.036,.053,.041,0x424443)
  }
}

export function fireDoors(b:Batch,glass:Batch,maps:Batch,{at,half,width,length}:ReturnType<typeof eastPassage>){
  const edge=half-.36
  const post=(d:number,s:number)=>{
    for(const z of [-.03,.03]){
      b.quad(at(d-.032,0,s+z),at(d+.032,0,s+z),at(d+.032,2.4,s+z),at(d-.032,2.4,s+z),steel,[.43,.67,1,.97])
      b.quad(at(d+z,0,s-.03),at(d+z,0,s+.03),at(d+z,2.4,s+.03),at(d+z,2.4,s-.03),ink)
    }
  }
  function leaf(l:number,r:number,s:number){
    const quad=(mesh:Batch,a:number,h:number,tint:number)=>
      mesh.quad(at(l,a),at(r,a,s),at(r,h,s),at(l,h),tint,[.57,.79,1,.91])
    quad(glass,.091,2.319,0x829e9d)
    quad(b,0,.091,0x515254)
    quad(b,1.023,1.052,steel)
    quad(b,2.319,2.403,steel)
    post(l,0);post(r,s)
  }
  post(0,0)
  const span=half+edge-.04
  for(const k of [-1,1]){
    const s=k*.086
    leaf(width*k,k<0?-edge:half,0)
    leaf((width-.083)*k,(width-.182)*k,.867*k)
    leaf(.065*k,.103*k,.946*k)
    b.quad(at(-edge,2.38,s),at(half,2.38,s),at(half,ceiling,s),at(-edge,ceiling,s),0x242326)
    board(maps,at(.18+k*span/2,2.424,s*1.14),at(.18-k*span/2,2.424,s*1.14),.542,k>0?'toMetro':'toTerminal')
  }
  b.quad(at(-edge,2.38,-.086),at(half,2.38,-.086),at(half,2.38,.086),at(-edge,2.38,.086),ink)
  for(let s=1.42;s<length-1;s+=2.825){
    const strip=(a:number,c:number,h:number,w:number,color:number)=>
      b.quad(at(a,h,s-w),at(c,h,s-w),at(c,h,s+w),at(a,h,s+w),color)
    strip(-edge,half,3.407,.016,steel)
    for(const d of [-1.4,1.4])strip(d-.38,d+.38,3.394,.048,light)
    for(let i=0;i<16;i++){
      const p=(j:number,r:number,h:number)=>at(Math.sin(j*Math.PI/8)*r,h,s+.72+Math.cos(j*Math.PI/8)*r)
      const centre=p(0,0,3.405)
      b.quad(p(i,.235,3.405),p(i+1,.235,3.405),p(i+1,.179,3.377),p(i,.179,3.377),steel)
      b.quad(p(i,.179,3.377),p(i+1,.179,3.377),centre,centre,ink)
    }
  }
}

export function fareReader(b:Batch,at:ReturnType<typeof fareLines>[number]['at'],offset:number){
  const [x,y,z]=at(offset)
  const p=(u:number,h:number,s:number):Point=>{
    const [a,,c]=at(offset+u,s)
    return [a,y+h,c]
  }
  b.quad(p(-.34,.008,-.25),p(-.34,.008,-.54),p(.34,.008,-.54),p(.34,.008,-.25),0x357ca6)
  b.box(x,y+.011,z,.201,.054,.201,ink)
  b.box(x,y+.065,z,.153,.972,.154,0xc0c0b9)
  b.box(x,y+1.037,z,.169,.035,.163,steel)
  b.box(x,y+1.072,z,.064,.186,.081,ink)
  const lens=(u:number,h:number,d=0)=>p(u,h,-.086+(h-1.09)*.15-d)
  for(const k of [-1,1]){
    const u=k*.096
    b.quad(lens(u,1.091),lens(u,1.383),lens(u,1.383,-.09),lens(u,1.091,-.09),0x123863)
    const h=k<0?1.091:1.383
    b.quad(lens(-.096,h),lens(.096,h),lens(.096,h,-.09),lens(-.096,h,-.09),0x166591)
  }
  const panel=(w:number,l:number,h:number,d:number,tint:number)=>
    b.quad(lens(-w,l,d),lens(w,l,d),lens(w,h,d),lens(-w,h,d),tint,[.64,.8,1,.96])
  panel(.096,1.091,1.383,-.09,0x125489)
  panel(.096,1.091,1.383,0,0x151c24)
  panel(.078,1.224,1.359,.004,0x034e8e)
  panel(.06,1.296,1.31,.006,0xd4f4ff)
  panel(.051,1.268,1.28,.006,0xb4e3ff)
  panel(.033,1.126,1.17,.004,light)
  panel(.021,1.133,1.161,.006,0x22588a)
  panel(.029,1.196,1.201,.004,0x96edb8)
}

export function upperGate(b:Batch,glass:Batch,maps:Batch,pt:(s:number,h:number,d:number)=>Point,w:number,west:boolean){
  const half=w/2
  const face=(s:number,l:number,r:number,y:number,h:number,tint:number)=>
    b.quad(pt(s,y,l),pt(s,y,r),pt(s,h,r),pt(s,h,l),tint,[.57,.57,.97,.97])
  const mat=(l:number,r:number,h:number,tint:number)=>
    b.quad(pt(-1.88,h,l),pt(-1.88,h,r),pt(-.012,h,r),pt(-.012,h,l),tint)
  mat(-half-.29,half+.29,.006,0x353639)
  for(let i=-23;i<=23;i++)for(let j=0;j<3;j++){
    const d=i*.081,s=-1.829+j*.083
    b.quad(pt(s,.013,d),pt(s,.013,d+.027),pt(s+.027,.013,d+.027),pt(s+.027,.013,d),0xaaa79c)
  }
  for(const z of [-half,0,half]){
    mat(z-.012,z+.012,.011,steel)
    face(-.054,z-.056,z+.056,0,2.4,ink)
    face(-.058,z-.043,z+.039,.011,2.406,0xb7bdbe)
  }
  for(const k of [-1,1]){
    for(const z of [.082,half-.053]){
      const a=(h:number)=>pt(-.046,h,z*k)
      const c=(h:number)=>pt(.612,h,(z+(z>.5?-.064:.064))*k)
      glass.quad(a(.13),c(.13),c(2.326),a(2.326),0x92b7b3)
      for(const h of [.05,2.31])b.quad(a(h),c(h),c(h+.072),a(h+.072),steel)
    }
  }
  const span=2.108
  face(-.067,-span,span,2.375,3.012,ink)
  face(-.068,-span,span,3.012,ceiling,0x858886)
  board(maps,pt(-.076,2.414,-span+.038),pt(-.076,2.414,span-.038),.556,west?'westGate':'eastGate')
}

const unit={front:-12.729,back:hallHeads[0].s,near:4.603,far:8.616}
export const shopWidth=unit.back-unit.front

export function shopCorner([x,,z]:Point){
  const [s,d]=islandLocal([x,z])
  return s>unit.front-.08&&s<unit.back+.08&&d>unit.near-.08&&d<unit.far+.08
}

function kiosk(b:Batch,glass:Batch){
  const {front,back,near,far}=unit
  const x=(front+back)/2,z=(near+far)/2,w=back-front,depth=far-near
  b.box(x,-.088,z,w,.1,depth,0x928670)
  b.box(back,.01,z,.092,ceiling,depth,0xc0c1b4)
  b.box(back-.051,0,z,.016,.096,depth,0x78736b)
  b.box(x,2.573,z,w,ceiling+.02-2.573,depth,0x353639)
  b.box(x,2.587,z,w+.077,.397,depth+.079,0xe1e0cf)
  b.box(x,2.578,z,w+.104,.035,depth+.103,0xf5f2e7)
  const frame=0x5d6160
  for(const height of [.008,2.488]){
    b.box(front,height,z,.093,.092,depth,frame)
    for(const d of [near,far])b.box(x,height,d,w,.092,.093,frame)
  }
  for(let i=0;i<=4;i++)b.box(front,0,near+depth*i/4,.086,2.54,i===2?.124:.083,frame)
  glass.quad([front,.059,near],[front,.059,far],[front,2.51,far],[front,2.51,near],0x758986)
  for(let i=0;i<4;i++){
    const a=near+i*depth/4+.057,c=a+depth/4-.114
    glass.quad([front-.012,2.104,a],[front-.012,2.213,c],[front-.012,2.309,c],[front-.012,2.254,a],0xdfcbc8)
    glass.quad([front-.012,2.258,a],[front-.012,2.316,c],[front-.012,2.404,c],[front-.012,2.412,a],0xcf5851)
    b.box(front-.062,2.732,a+.287,.018,.028,.399,light)
  }
  for(const d of [near,far]){
    for(const s of [x,back])b.box(s,0,d,.076,2.573,.098,frame)
    glass.quad([front,.059,d],[back,.059,d],[back,2.51,d],[front,2.51,d],0x7d9392)
    glass.quad([front+.045,1.34,d],[x-.155,1.38,d],[x-.155,1.504,d],[front+.045,1.52,d],0xd4e7e9)
    b.box(x,2.548,(z+d)/2,w-.4,.02,.081,light)
  }
  for(const d of [z-.164,z+.164]){
    for(const h of [.88,1.225])b.box(front-.059,h,d,.122,.021,.022,steel)
    b.box(front-.124,.883,d,.023,.358,.023,steel)
  }
}

export function ticketHalls(group:Group,labels:Texture,signs:ReturnType<typeof concourseSigns>,walkable:(p:Point)=>boolean){
  const solid=new Batch(world),maps=new Batch(world,labels),glass=new Batch(world)
  const panels=hallGraphics()
  const clocks=hallHeads.map(({s,k,d})=>{
    const sign=s-.22*k,width=5.34
    const direction:Plan=[islandAxis[0]*k,islandAxis[1]*k]
    solid.box(sign,2.388,axis,.146,.659,width+.066,ink)
    for(const z of [-1,1])solid.box(sign,3.04,axis+z*2,.031,.43,.037,ink)
    signs.face(island(sign-.078*k,axis),direction,hall+2.42,width,.591,'platform')
    const exit=k>0?['A–D','AINOA · Heikintori','Laiturit / Plattformar 1–7','↑'] as const:
      ['E–I','Itätuulenkuja · Helmakuja','Laiturit / Plattformar 10–11','↑'] as const
    signs.face(island(sign+.078*k,axis),[-direction[0],-direction[1]],hall+2.42,width,.591,exit)
    solid.box(s-k*.239,0,d,.61,ceiling,1.716,0xa0a2a3)
    const face=s-k*.55
    solid.box(face,.068,d,.022,.121,1.721,0x57595b)
    solid.box(face,.784,d,.044,1.202,1.662,0x41444a)
    for(const a of [-1,1]){
      const z=d+a*.407
      solid.box(face-k*.028,.809,z,.031,1.147,.793,0xbcc3ca)
      const edge=(u:number):Point=>[face-k*.054,.839,z+u*k*.382]
      if(a===k)board(maps,edge(-1),edge(1),1.087,'guide')
      else panels.face(edge(-1),edge(1),1.087,k>0?'west':'east')
    }
    for(const z of [axis-hallRail.offset,axis+hallRail.offset]){
      const span=hallRail.length,x=s-k*span/2
      solid.box(x,0,z,span,.111,.083,steel)
      solid.box(x,.948,z,span,.047,.049,steel)
      solid.box(s-k*(span-.02),0,z,.04,.983,.049,steel)
      glass.box(x,.109,z,span-.08,.825,.021,0x9eb7b4)
    }
    const length=k>0?7.53:6.35
    const guide=k>0?6.0:3.58
    solid.box(s-k*(guide+1.63)/2,.009,axis,guide-1.63,.008,.328,0xeeeae0)
    if(k>0)solid.box(s-guide+.164,.009,axis-.804,.328,.008,1.28,0xeeeae0)
    for(const n of [-1,1]){
      const z=axis+n*2.507
      solid.box(s-k*length/2,3.406,z,length,.03,.127,0x48494a)
      solid.box(s-k*length/2,3.395,z,length,.014,.078,light)
    }
    return suspendedClock([s-k*4.97,3.115,axis],solid,world,group)
  })

  toilets(solid,panels,-21.097,5.77,1)
  toilets(solid,panels,108.193,-4.85,-1)
  kiosk(solid,glass)
  ticketMachine(solid,106.34,-7.43)
  signs.face(island(106.34,-7.015),[islandAxis[1],-islandAxis[0]],hall+1.754,.845,.129,'tickets')
  solid.box(104.7,.068,-7.813,1.843,2.117,.133,0x697077)
  for(const [i,name] of (['west','east'] as const).entries()){
    const x=104.266+.873*i
    solid.box(x,.705,-7.736,.867,1.33,.047,0xe3492a)
    panels.face([x-.423,.784,-7.706],[x+.423,.784,-7.706],1.186,name)
    solid.box(x,.066,-7.714,.83,.622,.04,steel)
  }
  for(const [s,k,d] of [[-8.172,1,-5.08],[100.44,-1,-5.3]]){
    const toward:Plan=[islandAxis[0]*k,islandAxis[1]*k]
    signs.hanging(island(s,d),toward,hall,2.585,'lift','platform',ceiling)
    for(const z of [-1.59,1.59]){
      solid.box(s+k*3.47,3.407,d+z,8.05,.043,.115,ink)
      for(let j=0;j<5;j++)solid.box(s+k*(j*1.628+.165),3.39,d+z,.918,.028,.068,light)
    }
  }

  for(const [x0,x1,z0,z1] of [[-20.95,-9.13,-2.61,4.52],[-20.96,-12.78,4.52,10.22],[101.64,108.19,-7.76,8.52]]){
    for(let x=x0+.72;x<x1-.47;x+=1.44){
      for(let a=z0;a<z1;a+=2.78){
        const b=Math.min(z1,a+2.78)
        if(!walkable(world([x,0,a]))||!walkable(world([x,0,b])))continue
        solid.box(x,3.432,(a+b)/2,.026,.023,b-a,0x101315)
        const z=a+.79
        if(z>b-.35)continue
        solid.box(x,3.407,z,.085,.043,.658,ink)
        solid.box(x,3.398,z,.067,.017,.577,light)
      }
    }
  }
  const release=[solid.finish(group),glass.finish(group,.29),maps.finish(group),panels.finish(group,world)]
  return {
    update(t:number){for(const clock of clocks)clock.update(t)},
    dispose(){for(const clock of clocks)clock.dispose();for(const f of release)f()},
  }
}
