import {Group,ShapeUtils,Vector2} from 'three'
import type {Deck,Tile} from '../../../town/ground/spatial.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,type Plan} from '../../parts/access/passage.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {hakaniemiTramStops,marketFinishes,marketBoards,marketShops,marketEntrances} from './market-finish.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

const steel=0x323941, aluminium=0xb6b9b8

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
    upright:{faces:161,sha256:'98534a89434a0a7f75519a7d39ff03e044decdaef7af067e1eb482433afaa9e4'},
  boxes:[
    [[202.22,2.88,-1049.24],[203.48,5.51,-1045.32]],
    [[194.10,2.16,-1061.25],[200.12,2.22,-1051.9]],
    [[200.12,2.16,-1054.24],[202.27,2.22,-1051.9]],
  ],
  // The dark panels on both sides of door E.
  screens:[[[202.6,2.88,-1051.95],[203.45,5.9,-1049.24]],[[202.6,2.88,-1045.32],[203.45,5.9,-1044.65]]],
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
    name:'Hakaniemi E · Siltasaarenkatu 16',cab:'E',destinations:['To Siltasaarenkatu','To shops']})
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
    /** The middle of the doors D and E on the street. */
    streetDoors:[{x:238,z:-1059},{x:203.22,z:-1047.28}],
    update(clock:number){ramps.update(clock);car.update()},
    dispose(){release();panels();boards();materials();car.dispose();ramps.dispose();group.clear()},
  }
}
