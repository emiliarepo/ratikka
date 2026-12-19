import {CanvasTexture,Group,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import type {Deck,Tile} from '../../core/spatial.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,type Plan} from '../access/passage.js'
import type {StationContact} from '../access/walk-surface.js'
import {hakaniemiTramStops,marketFinishes,marketBoards,marketShops,marketEntrances} from './hakaniemi-market-finish.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'

const steel=0x323941, aluminium=0xb6b9b8
type Coord=[number,number]

// Hakaniemi uses a continuous two-colour strip, rather than a cube at
// head height. Keep the existing M texture in the upper part of the atlas.
export function paintStationStrip(c:CanvasRenderingContext2D,label:string,fi:string,sv:string){
  c.fillStyle='#ed351a'
  c.fillRect(0,1024,1024,132)
  c.fillStyle='#f9f8f2'
  c.fillRect(0,1156,1024,124)
  c.font='bold 101px Arial'
  c.fillText('M',19,1125)
  c.font='90px Arial'
  c.fillText(fi,123,1122,436)
  c.fillText(sv,617,1122,376)
  c.fillStyle='#006da9'
  c.fillRect(733,1156,95,124)
  c.fillRect(912,1156,112,124)
  c.fillStyle='#fff'
  c.font='bold 91px Arial'
  c.fillText('↘',738,1253,83)
  c.fillText(label,935,1253,75)
  c.fillStyle='#de4125'
  c.beginPath()
  c.moveTo(837,1262);c.lineTo(907,1262);c.lineTo(872,1173)
  c.fill()
}

export function hakaniemiFront(frame:Batch,faces:Batch,bottom:number,north:boolean){
  const y=(h:number)=>h-bottom
  const head=north?2.36:2.56, top=north?5.82:3.74
  const height=north?.45:.54, half=north?2.7:2.06
  const floor=north?.055:.29
  const box=(x:number,t:number,z:number,w:number,h:number,d:number,c:number)=>
    frame.box(x,y(t),z,w,h,d,c)
  // Mesh the corner in plan, preserving the parallel walk along the glass.
  // The packed pedestrian axis is 1.55 m off the original wall.
  function corner(x:number){
    return north?-.06-.8*Math.sqrt(Math.max(0,1-(x/half)**2)):-.03
  }
  function panel(l:number,r:number,b:number,t:number,k:number,c:number,tone?:number[]){
    frame.quad([l,y(b),corner(l)-k],[r,y(b),corner(r)-k],
      [r,y(t),corner(r)-k],[l,y(t),corner(l)-k],c,tone)
  }
  function name(l:number,r:number){
    const t=head+.074,k=north?.25:.136
    panel(l,r,t-.04,t+height+.03,k-.01,steel)
    faces.quad([r,y(t),corner(r)-k],[l,y(t),corner(l)-k],
      [l,y(t+height),corner(l)-k],[r,y(t+height),corner(r)-k],0xffffff,undefined,1,.195,.003)
  }
  function blade(x:number,z:number,h:number,size:number){
    const d=size/2
    box(x,h,z,size,size*1.72,size,0xcf281b)
    const corners:Coord[]=[[x+d,z-d],[x-d,z-d],[x-d,z+d],[x+d,z+d]]
    for(let i=0;i<4;i++){
      const [a,u]=corners[i],[b,v]=corners[(i+1)%4]
      const dx=.01*Math.sign(a+b-2*x), dz=.01*Math.sign(u+v-2*z)
      const l=y(h+size*.7),t=l+size
      faces.quad([a+dx,l,u+dz],[b+dx,l,v+dz],[b+dx,t,v+dz],[a+dx,t,u+dz],0xffffff,undefined,1,.795,.202)
    }
  }

  const n=north?8:6,w=half*2/n
  for(let i=0;i<n;i++){
    const l=i*w-half,r=l+w
    const centre=(l+r)/2,door=Math.abs(centre)<1.17
    // Stronger sky reflection at the head; alternate reflected buildings
    // across the curved northern facade. Darken under the header and plinth.
    const glass=door&&north?0xc1b59d:door?0x808684:0x7094a1
    panel(l,r,-.31,floor,.01,aluminium,[.18,.18,.62,.62])
    panel(l,r,floor,head,.01,glass,[.12,.16,.47,.29])
    panel(l,r,head,top,.01,i%3===0?0x81979d:0x7290a5,[.16,.19,1.14,.91])
    for(const [b,t,k] of [[floor+.07,head-.03,0x939f96],[head+.57,top-.09,0x688190]]){
      const d=((i+1)%3)*w*.17+l+.03
      panel(d,d+w*.15,b,t,.027,k,[.095,.11,.73,.68])
      panel(d+w*.156,d+w*.207,b,t,.03,aluminium,[.08,.12,.87,.61])
    }
    const a=corner(l)-.046, b=corner(r)-.046
    frame.quad([l,y(1.33),a],[r,y(1.36),b],[r,y(1.66),b],[l,y(1.62),a],0x758890,[.28,.21,.17,.13])
    frame.quad([l,y(1.96),a],[r,y(2.07),b],[r,y(2.09),b],[l,y(1.98),a],0xd4dedb,[.38,.42,.49,.33])
    for(const h of [floor,head,top-.12])panel(l,r,h,h+.117,.076,steel)
    if(north)panel(l,r,4.59,4.65,.076,steel)
    const dz=corner(l)
    box(l,-.12,dz-.062,.053,top+.12,.091,steel)
    box(l-.02,floor,dz-.113,.012,head-floor,.023,aluminium)
    if(door){
      box(centre*.23,.84,corner(centre*.23)-.134,.034,.72,.041,aluminium)
      for(let j=0;j<4;j++){
        const x=l+.075+j*w*.24
        box(x,1.56,corner(x)-.096,.037,.036,.012,0xf5edd7)
      }
    }
  }
  box(half,-.12,corner(half)-.06,.062,top+.12,.098,steel)
  if(north){
    name(-2.16,-.016)
    name(.016,2.16)
    // The lightboxes have a dark return on the two streetward edges.
    for(const k of [-1,1]){
      const x=k*2.16
      box(x,head+.034,corner(x)-.096,.04,height+.07,.301,steel)
    }
    const a=1.42
    panel(a,a+.54,.92,1.81,.135,steel)
    panel(a+.03,a+.51,.95,1.76,.141,0xd7d8c6)
    panel(a+.03,a+.51,1.67,1.79,.154,0x1d7197)
    for(let i=0;i<5;i++)panel(a+.07,a+.47,1.03+.134*i,1.06+.134*i,.148,i===3?0xb9573a:0x708184)
    box(.32,3.55,-.89,.12,1.05,.51,steel)
    blade(.32,-1.23,3.45,.65)
    // Toinen linja: narrow rounded corner glazing grows into Lyyra above.
    for(const side of [-1,1])box(half*side,-.08,.12,.14,top+.08,.43,steel)
    box(0,.01,-.65,2.1,.063,1.45,0x8e9193)
  }else{
    // Siltasaarenkatu: the low square pavilion is on the raised island.
    // The street sign has its own post on the right, outside the approach.
    name(-1.72,1.72)
    box(-2.31,.24,-.26,.105,4.42,.105,aluminium)
    blade(-2.31,-.26,4.58,.69)
    box(0,top-.08,3.27,half*2+.09,.12,6.83,steel)
    for(const k of [-1,1]){
      const x=k*half
      box(x,-.3,3.31,.135,.62,6.65,0x8e887d)
      for(let j=0;j<5;j++){
        const d=1.328*j
        frame.quad([x,y(.315),d],[x,y(.315),d+1.328],[x,y(top),d+1.328],[x,y(top),d],
          0x65818b,[.087,.13,.69,.49])
        box(x,.31,d,.102,top-.31,.05,steel)
        box(x,2.63,d+.664,.083,.061,1.328,steel)
      }
    }
    box(0,-.27,6.64,half*2,top+.27,.06,0x37484e)
    faces.quad([-1.72,y(2.63),6.69],[1.72,y(2.63),6.69],[1.72,y(3.17),6.69],
      [-1.72,y(3.17),6.69],0xffffff,undefined,1,.195,.003)
    frame.quad([-1.01,y(.003),-1.6],[1.01,y(.003),-1.6],[1.01,y(.324),-.101],[-1.01,y(.324),-.101],0x9b9b92)
  }
}

// The station fascia and market-side pavilion remain where they are. Add
// dated service wayfinding rather than closing an operating retail door.
export function hakaniemiMarketNotice(site:Group,bottom:number){
  const c=document.createElement('canvas')
  c.width=768;c.height=256
  const g=c.getContext('2d')!
  g.fillStyle='#ffdf39';g.fillRect(0,0,c.width,c.height)
  g.fillStyle='#252525';g.font='bold 43px Arial'
  g.fillText('Ei kulkua metroon',32,55)
  g.fillText('Ingen passage till metron',32,111)
  g.fillText('Metro: A / B',32,181)
  g.font='30px Arial'
  g.fillText('Liiketilat · Affärslokaler',32,226)
  const map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
  const board=new Batch(([x,y,z])=>[x,y-bottom,z],map)
  board.quad([-.04,1.58,-.165],[-1.26,1.58,-.165],[-1.26,2,-.165],[-.04,2,-.165],0xffffff)
  const release=board.finish(site)
  return ()=>{release();map.dispose()}
}

const shopY=-2.4,soffit=shopY+3.05,dY=2.86,eY=2.95
const d=[236.18,239.82,-1061,-1072.6] as const
const e=[194.1,196.47,-1051.9,-1063.47] as const
const belt=passage([[200.12,e[2]],[e[1],e[2]]],[[200.12,e[3]],[e[1],e[3]]],eY,shopY,{lanes:[-1,1],skirt:'glass'})
const marketPlan:Plan[]=[
  [194.1,e[3]],[194.1,-1068.7],[210.4,-1082],[210.4,-1086],[227,-1086],
  [227,-1080.9],[265,-1080.9],[265,d[3]],[d[1],d[3]],[d[0],d[3]],[215.1,d[3]],
  [203.64,e[3]],[202.27,e[3]],[202.27,-1054.23],[200.12,-1054.23],[200.12,e[3]],
]
const liftX=201.23,liftZ=-1053.18
const marketShell=(tile:Tile)=>cutStreetShell(tile,{
  owner:'b741113',tile:'0_-6',sourceFaces:114,
  sourceSha256:'628e2d679c0197f30c69c86f56d71eb41a07a286db96b0a90cdcf60f47e4b7e7',
  boxes:[
    [[202.22,2.88,-1049.24],[203.48,5.51,-1045.32]],
    [[194.10,2.16,-1061.25],[200.12,2.22,-1051.9]],
    [[200.12,2.16,-1054.24],[202.27,2.22,-1051.9]],
  ],
})

type Footprint=readonly [number,number,number,number]
const streetCuts:Footprint[]=[
  [d[0],d[1],-1070.2,d[2]],
  [e[0],203.23,e[2]-.01,-1044.65],
  [e[0],200.12,-1061.25,e[2]],
  [200.12,202.27,-1054.23,e[2]],
]
function holes(shader:string,footprints:Footprint[]){
  const f=(t:number)=>t.toFixed(3)
  return 'if('+footprints.map(([a,b,c,d])=>
    '('+shader+'.x>'+f(a)+'&&'+shader+'.x<'+f(b)+'&&'+shader+'.z>'+f(c)+'&&'+shader+'.z<'+f(d)+')').join('||')+')discard;'
}
const openings=holes('worldPos',streetCuts)
const sea=holes('vSurface',[
  [194,227.1,-1086.1,-1063.4],[227,265.1,-1081,-1072.58],
  [d[0],d[1],d[3],-1065],[e[0],202.27,e[3],-1051.85],
])
function marketTerrainCut(x?:number,z?:number,size=0){
  return x!==undefined&&z!==undefined&&(x>240||x+size<194||z>-1044||z+size< -1071)?'':openings
}

export function createHakaniemiMarket(quality:'high'|'light'){
  const group=new Group(),q=new Batch(p=>p),signs=concourseSigns(q,'Hakaniemi','Hagnäs')
  group.name='Hakaniemi · Hakaniementori D / Siltasaarenkatu E'
  const car=createLiftCar({cx:liftX,cz:liftZ,width:.86,depth:1.05,door:.554,levels:[eY,shopY],upperSide:1,travel:6,
    name:'Hakaniemi E · Siltasaarenkatu 16',cab:'E',hint:'Lift · shops',destinations:['To Siltasaarenkatu','To shops']})
  const box=q.box.bind(q)
  const flat=(x:number,u:number,z:number,v:number,y:number,color:number)=>
    q.quad([x,y,z],[u,y,z],[u,y,v],[x,y,v],color)
  const wall=(a:Plan,b:Plan,y:number,h:number,color:number)=>
    q.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],color,[.49,.52,1,.96])
  const stone=0x948f88,tile=0xb3ada4
  const finish=marketFinishes()
  const {slab,roof}=finish
  const lined=(a:Plan,b:Plan,y:number,h:number)=>{
    const p=(u:Plan,t:number):Point=>[u[0],t,u[1]]
    const len=Math.hypot(a[0]-b[0],a[1]-b[1])
    finish.tile.quad(p(a,y),p(b,y),p(b,h),p(a,h),0xf3f1e9,[.38,.46,.91,.94],len/2.5,(h-y)/2.75)
    const dx=b[0]-a[0],dz=b[1]-a[1]
    const offset=([x,z]:Plan):Plan=>[x-.008*dz/len,z+.008*dx/len]
    wall(offset(a),offset(b),y,y+.12,steel)
  }
  const p=(i:number,y:number):Point=>[marketPlan[i][0],y,marketPlan[i][1]]
  for(const [a,b,c] of ShapeUtils.triangulateShape(marketPlan.map(([x,z])=>new Vector2(x,z)),[]))
    for(const [y,batch] of [[shopY,slab],[soffit,roof]] as const)batch.quad(p(a,y),p(b,y),p(c,y),p(c,y),0xffffff)
  for(const [i,a] of marketPlan.entries()){
    if(i===5||i===7||i===8||i===9||i===13||i===15)continue
    const b=marketPlan[(i+1)%marketPlan.length]
    if(i===3||i===6)wall(a,b,shopY,soffit,steel)
    else lined(a,b,shopY,soffit)
  }
  marketShops(q,finish,shopY)
  marketEntrances(q,finish,signs,dY,eY)
  for(const x of [200.12,202.27])box(x,shopY,-1053.065,.08,eY-shopY+3,2.33,steel)
  box(liftX,shopY+2.45,-1054.22,2.15,.6,.11,steel)
  box(liftX,eY+2.45,-1052.13,2.15,.6,.11,steel)
  flat(200.12,202.27,-1052.13,-1051.9,eY,stone)
  for(const [h,batch] of [[eY,slab],[eY+3.05,roof]] as const)
    batch.quad([194.1,h,e[2]],[203.32,h,e[2]],[203.32,h,-1044.65],[194.1,h,-1044.65],0xffffff)
  lined([194.1,e[2]],[194.1,-1044.65],eY,eY+3.05)
  lined([194.1,-1044.65],[203.32,-1044.65],eY,eY+3.05)
  box(202.79,eY,e[2],1.05,3.05,.12,tile)
  for(const [a,b] of [[-1051.9,-1049.14],[-1045.42,-1044.65]])box(203.19,eY,(a+b)/2,.28,3.05,b-a,steel)
  box(203.19,eY+2.48,-1047.28,.28,.57,3.75,steel)

  flat(d[0],d[1],d[2],-1058.85,dY,stone)
  box(238,dY+3.49,-1064.58,3.85,.13,11.44,steel)
  box(238,dY+2.43,-1059,3.78,1.08,.22,steel)

  for(const x of [236.18,239.82]){
    box(x,dY-.18,-1064.6,.128,.48,11.2,0x928982)
    box(x+(238-x)*.12,dY-.08,-1059,.49,2.51,.18,steel)
  }
  box(238,2.37,-1070.2,3.76,.86,.1,0x5a5b5e)
  finish.glass.quad([236.18,3.22,-1070.2],[239.82,3.22,-1070.2],[239.82,6.37,-1070.2],[236.18,6.37,-1070.2],0x526576)
  function stairs(footprint:Footprint,y:number,n:number){
    const [l,r,top,end]=footprint
    const landing=1.94,tread=(top-end-landing)/n,rise=(y-shopY)/n
    let a=top,h=y
    for(let i=0;i<=n;i++){
      const rest=i===n/2,b=a-(rest?landing:tread),low=h-(rest?0:rise)
      slab.quad([l,h,a],[r,h,a],[r,h,b],[l,h,b],0xc6c1b8)
      if(!rest){
        wall([l,b],[r,b],low,h,0x6a6661)
        flat(l,r,b,b+.044,h+.002,steel)
      }
      for(const x of [l+.115,r-.115]){
        const besideEscalator=footprint===e&&x>l+.5
        if(i%4===0){
          const side=x>l+.5?.12:-.12
          box(x+side*.5,h+.71,a,.15,.033,.033,steel)
          box(x,h+.735,a,.036,.226,.036,steel)
          if(besideEscalator)box(x+side*.66,h-.013,a,.047,.76,.047,steel)
        }
        if(besideEscalator){
          const p=(z:number,y:number):Point=>[x+.085,y,z]
          finish.glass.quad(p(a,h),p(b,low),p(b,low+.76),p(a,h+.76),0x526576)
        }
        q.quad([x,h+.94,a],[x,low+.94,b],[x,low+1,b],[x,h+1,a],aluminium)
        q.quad([x-.033,h+1,a],[x-.033,low+1,b],[x+.033,low+1,b],[x+.033,h+1,a],0xdfdfda)
      }
      a=b;h=low
    }
  }
  stairs(d,dY,32);stairs(e,eY,32)
  for(const [l,r,top,end,head,cap,y] of [
    [d[0],d[1],d[2],d[3],-1070.2,2.43,dY],
    [e[0],200.12,e[2],e[3],e[2],eY+3.05,eY],
  ]){
    for(const x of [l,r]){
      if(head<top)lined([x,top],[x,head],shopY,y)
      finish.tile.quad([x,shopY,head],[x,shopY,end],[x,soffit,end],[x,cap,head],0xebe9e1,[.34,.51,.89,.83],(head-end)/2.5,2)
    }
    roof.quad([l,cap,head],[r,cap,head],[r,soffit,end],[l,soffit,end],0xffffff)
  }
  signs.hanging([206.85,-1071.36],[.78,-.626],shopY,3.26,[...hakaniemiTramStops,'↑'],['E','Siltasaarenkatu','Broholmsgatan','↑'],3.05)
  signs.hanging([224.7,-1076.67],[1,0],shopY,3.26,[...hakaniemiTramStops,'↑'],['E','Siltasaarenkatu','Broholmsgatan','↑'],3.05)
  signs.hanging([238,-1076.84],[1,0],shopY,3.26,[...hakaniemiTramStops,'→'],[...hakaniemiTramStops,'←'],3.05)
  const boards=marketBoards(group,q,shopY,dY,eY),materials=finish.finish(group)
  const release=q.finish(group),mesh=eastMeshProbe(group)
  const panels=signs.finish(group),ramps=passageEscalators(group,[belt],quality)
  group.add(car.group)
  const onBelt=(x:number,z:number)=>inPassage(belt,[x,z])
  const contact:StationContact={
    ...car.contact,
    floor(from,x,z){
      const carY=car.contact.floor(from,x,z)
      if(carY!==undefined)return carY
      if(onBelt(x,z)){
        const y=passageFloor(belt,[x,z])
        return y!==undefined&&Math.abs(from[1]-y)<.205?y:undefined
      }
      return mesh.renderedFloor(from,x,z)
    },
    carry:([x,y,z])=>onBelt(x,z)&&Math.abs(y-(passageFloor(belt,[x,z])??Infinity))<.2?passageCarry(belt,[x,z]):undefined,
    obstructed:(from,to)=>car.contact.obstructed(from,to)||mesh.body(from,to),
  }
  const area=(x:number,z:number)=>x>=193.7&&x<=265.4&&z>=-1086.4&&z<=-1044.2
  function inside(x:number,z:number,y:number){
    return y<.25||x>d[0]&&x<d[1]&&z< -1058.85&&z>=d[2]||
      x>203.22&&x<203.32&&z< -1044.65&&z>e[2]||
      streetCuts.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d)
  }
  function streetMove(from:Point,x:number,z:number){
    const [u,y,v]=from
    if(!area(x,z)||y>3.18||y<shopY-.25)return
    if(!inside(x,z,y)&&!inside(u,v,y)){
      if(Math.hypot(x-240.17,z+1058.85)<.31)return false
      return
    }
    const floor=contact.floor(from,x,z)
    if(contact.obstructed(from,[x,floor??y,z]))return false
    return floor??(inside(x,z,y)?false:undefined)
  }
  function streetSurface(x:number,z:number,y=NaN):Deck|undefined{
    if(!area(x,z)||!Number.isFinite(y)||!inside(x,z,y))return
    const h=contact.floor([x,y,z],x,z)
    if(h!==undefined)return {x,y:h,z,blocked:false,kind:'pavement'}
  }
  return {group,contact,streetMove,streetSurface,fitTile:marketShell,terrainCut:marketTerrainCut,
    seaCut:()=>sea,
    update(clock:number){ramps.update(clock);car.update()},
    dispose(){release();panels();boards();materials();car.dispose();ramps.dispose();group.clear()},
  }
}
