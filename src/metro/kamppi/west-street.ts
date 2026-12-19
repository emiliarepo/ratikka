import {blueGlass,hallMaterials,pillar,validator} from './materials.js'
import {healthCentre} from './health-centre.js'
import {healthBoard,healthHeight} from './graphics.js'
import {paint} from '../stations/finishes.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {busHall} from './bus-hall.js'
import {westLiftGallery} from './west-lift.js'
import {joinStationContact} from '../access/street-portal.js'
import {Group,Mesh,MeshBasicMaterial,Plane,ShapeUtils,Vector2,Vector3} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import {stationStep} from '../access/walk-surface.js'
import type {StreetPortal} from '../access/street-portal.js'
import {busBank,kamppiApron,kamppiDoorFascia,kamppiHallY,kamppiInHall,kamppiLocal,kamppiStation,kamppiThreshold,kamppiWestDoors,kamppiWestHall,
  kamppiWestLower,kamppiWestPackMatches,kamppiWestRun,kamppiWestUpper,kamppiWorld,fitKamppiWestOwner,westU,westV} from './west-fit.js'
export {kamppiArchive,kamppiStation} from './west-fit.js'
type XY=readonly [number,number]
type Door=(typeof kamppiWestDoors)[number]
const run=kamppiWestRun,low=kamppiWestLower,high=kamppiWestUpper,rise=high-low
const lane=2.18,edge=3.405,platformS=run+3.35
// The native island and the authored floor overlap here. At platform level
// the journey selects the authored contact whenever contains() claims a
// candidate, so that claim must stop at the same physical toe as its floor.
const platformJoinS=platformS+.15
const height=(s:number)=>low+escalatorHeight(run-Math.max(0,Math.min(run,s)),run,rise)
export const kamppiWestWalk=(s:number,d=lane):Point=>kamppiWorld([s,height(s),d])
const light=0xfdf6e8,dark=0x36353a,metal=0x939796,stone=0xbebcb7,ceil=0xf0efeb
const center=(d:number)=>[-lane,0,lane].reduce((a,b)=>Math.abs(b-d)<Math.abs(a-d)?b:a)
const doorSpan=(door:Door,s:number,d:number)=>door.axis===0?
  [(s-door.s)*door.side,d-door.d] as const:[(d-door.d)*door.side,s-door.s] as const
const aprons=kamppiWestDoors.map(kamppiApron)
const inApron=(s:number,d:number)=>{
  for(const a of aprons){
    const [u,v]=doorSpan(a.d,s,d)
    if(u>-.04&&u<=a.remote+.20&&Math.abs(v)<a.half+.05)return a
  }
}
const shoulder=(s:number,d:number)=>s>=-.37&&s<=platformJoinS&&Math.abs(d)<edge+.025
export const kamppiWestRoomCut=()=>{
  const [x,y,z]=kamppiWorld([run-.76,low,0])
  const a=x*westU+z*westV,d=-x*westV+z*westU
  return [new Plane(new Vector3(-westU,0,-westV),a),
    new Plane(new Vector3(westU,0,westV),-a-4.11),
    new Plane(new Vector3(westV,0,-westU),d-edge),
    new Plane(new Vector3(-westV,0,westU),-d-edge),
    new Plane(new Vector3(0,-1,0),y+.064)]
}

export function createKamppiWestStreet(quality:'high'|'light',station:Station,withBusHall=false):StreetPortal[]{
  if(!kamppiWestPackMatches(station))return []
  const group=new Group();group.name='Kamppi · health-centre A/B/C, one current west hall and bank'
  const structural=new Batch(kamppiWorld),glazing=new Batch(kamppiWorld)
  const frees:(()=>void)[]=[]
  const quad=(a:XY,b:XY,c:XY,d:XY,y:number,tint:number)=>{
    const p=([s,d]:XY):Point=>[s,y,d]
    structural.quad(p(a),p(b),p(c),p(d),tint)
  }
  const flat=(a:number,b:number,l:number,r:number,y:number,tint:number)=>
    quad([a,l],[b,l],[b,r],[a,r],y,tint)
  const rect=(a:XY,b:XY,y:number,h:number,tint:number,batch=structural)=>{
    batch.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],tint,[.78,.82,1,.94])
  }
  const textures=hallMaterials(kamppiWorld,'west')
  const roof=high+3.77
  for(const [a,b,c] of ShapeUtils.triangulateShape(kamppiWestHall.map(p=>new Vector2(...p)),[])){
    const p=(i:number):Point=>{const [s,d]=kamppiWestHall[i];return [s,kamppiHallY(s,d)+.006,d]}
    const A=p(a),B=p(b),C=p(c)
    textures.floor.quad(A,B,C,C,0xeee9e4)
    const q=([x,,z]:Point):Point=>[x,roof,z]
    textures.ceiling.quad(q(A),q(B),q(C),q(C),0xd1d2d3)
  }
  for(const a of aprons){
    // Millimetres of overlap are intentional at the architected sill. A's
    // actual building line projects across the threshold in the frozen city.
    const y=a.d.y+.007,p=[a.planar(-.092,-a.half),a.planar(a.remote,-a.half),
      a.planar(a.remote,a.half),a.planar(-.092,a.half)] as const
    if(a.d.label==='A'){
      // Body support probes the edge at +/-19 cm. Keep the narrow stone
      // apron under that margin, beyond where the original street takes
      // over locomotion, rather than forcing a long step to cross a gap.
      const floor=(u:number,v:number,h:number):Point=>{const [s,d]=a.planar(u,v);return [s,h,d]}
      const end=a.remote+.254,approach=a.remote-.29
      structural.quad(floor(-.092,-a.half,y),floor(approach,-a.half,y),
        floor(approach,a.half,y),floor(-.092,a.half,y),stone)
      structural.quad(floor(approach,-a.half,y),floor(end,-a.half,16.367),
        floor(end,a.half,16.367),floor(approach,a.half,y),stone)
      rect(p[0],p[1],y-.045,y+2.98,0x939797)
      rect(p[2],p[3],y-.045,y+2.98,0xb0b4b2)
      quad(...p,y+2.98,ceil)
    }else quad(...p,y,stone)
  }
  for(let i=0;i<kamppiWestHall.length;i++){
    const a=kamppiWestHall[i],b=kamppiWestHall[(i+1)%kamppiWestHall.length]
    if(a[0]===0&&b[0]===0){rect(a,b,high+3.66,roof,dark);continue}
    const door=kamppiWestDoors.find(q=>a[q.axis]===b[q.axis]&&(q.axis===0?q.s:q.d)===a[q.axis])
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.1),splits=[0,1]
    const dim=door?.axis===0?1:0
    if(i===7)continue
    if(withBusHall&&i===16)for(const s of [busBank.left,busBank.head])splits.push((s-a[0])/(b[0]-a[0]))
    if(door)for(const sign of [-1,1])splits.push(((dim===0?door.s:door.d)+sign*door.width-a[dim])/(b[dim]-a[dim]))
    for(let k=1;k<n;k++)splits.push(k/n)
    const cuts=[...new Set(splits.filter(t=>t>=0&&t<=1))].sort((a,b)=>a-b)
    const point=(t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
    for(let j=1;j<cuts.length;j++){
      const u=point(cuts[j-1]),v=point(cuts[j]),m=point((cuts[j-1]+cuts[j])*.5)
      const y=Math.min(kamppiHallY(...u),kamppiHallY(...v))-.025
      if(withBusHall&&i===16&&m[0]>busBank.left&&m[0]<busBank.head)continue
      const open=door&&Math.abs(m[dim]-(dim===0?door.s:door.d))<door.width
      if(open){rect(u,v,door.y+2.53,roof,0x555c5e);continue}
      rect(u,v,y,y+.25,0x707475)
      if(door||i===1||i===11||i===19){
        // Fixed architectural panes can look back to the real city. Their
        // sill/transom and the glazed faces share the physical obstacle.
        rect(u,v,y+.25,y+2.55,0x849ea8,glazing)
        rect(u,v,y+.32,y+.373,metal)
        rect(u,v,y+1.38,y+1.415,metal)
        rect(u,v,y+2.55,roof,0xb6b9b7)
      }else {
        rect(u,v,y+.25,y+1.33,i===20||i===21?0x23252a:0xc1c3be)
        rect(u,v,y+1.34,roof,i===20||i===21?0x24252a:i>16?0xa6a7a5:0xdedfd8)
      }
      structural.box(u[0],y,u[1],.042,2.62,.038,metal)
    }
  }
  const cobalt=blueGlass(),wall=new Batch(kamppiWorld,cobalt,undefined,([s,y])=>[(s+9.56)/7.224,(y-high)/3.77])
  const blue=(s:number):XY=>[s,-5.64+.043*(s+6.78)**2+.129*Math.max(0,Math.abs(s+6.78)-1.48)**2]
  for(let i=0;i<43;i++){
    const s=-9.56+i*.168,a=blue(s),b=blue(s+.168)
    const p=(a:XY,y:number):Point=>[a[0],high+y,a[1]]
    const shine=(k:number)=>1.08+.33*Math.sin(k*.37)**6+(k%7===0?.41:0)
    wall.quad(p(a,.09),p(b,.09),p(b,3.75),p(a,3.75),cobalt?0xffffff:0x25538a,
      [shine(i)*.45,shine(i+1)*.45,shine(i+1),shine(i)])
    rect(a,b,high,high+.09,0xffedc4)
    if(i%6===0)structural.box(s,high,a[1]+.014,.012,3.76,.025,0x637682)
    if(i%3===0){
      const d=a[1]+.187
      structural.box(s,roof-.09,d,.091,.092,.084,0x383c46)
      structural.quad([s-.038,roof-.099,d-.032],[s+.038,roof-.099,d-.032],[s+.038,roof-.099,d+.032],[s-.038,roof-.099,d+.032],light,[2,2,2,2])
    }
    const v:XY=[a[0],a[1]+.022],w:XY=[b[0],b[1]+.022]
    rect(v,w,high+.09,high+3.75,0x29416c,glazing)
    if(i>4&&i<22){
      rect(v,w,high+2.42,high+2.49,0x9f4d57,glazing)
      rect(v,w,high+2.37,high+2.42,0xe6e1d4,glazing)
    }
    if(i%3===0)textures.shadow(s,a[1],high+.014,.94,.87)
  }
  const health=typeof document==='undefined'?undefined:paint(1024,healthHeight,healthBoard)
  const badge=new Batch(kamppiWorld,health)
  structural.box(-4.52,high+2.807,-3.81,3.45,.536,.112,0x07090d)
  badge.quad([-6.2,high+2.82,-3.743],[-2.84,high+2.82,-3.743],[-2.84,high+3.319,-3.743],[-6.2,high+3.319,-3.743],0xffffff)
  for(const s of [-5.91,-3.15])structural.box(s,high+3.34,-3.81,.022,.43,.022,0x32353b)
  const releaseBadge=badge.finish(group)
  frees.push(()=>{releaseBadge();health?.dispose()})
  const releaseWall=wall.finish(group)
  frees.push(()=>{releaseWall();cobalt?.dispose()})
  for(const s of [-14.45,-11.4,-7.85,-5.14]){
    structural.box(s,roof-.076,-.93,.115,.07,8.17,0x191b21)
    for(const z of [-4.47,-2.16,-.02,2.14]){
      structural.box(s,roof-.128,z,.115,.06,.12,0x454746)
      structural.box(s,roof-.134,z,.092,.012,.09,0xffffff)
    }
  }
  for(const d of [-3.88,2.95]){
    pillar(structural,-8.21,d,high,.28)
    textures.shadow(-8.21,d,high+.016,.88)
  }
  for(const d of [-3.32,-1.62,1.22,2.37]){
    validator(structural,-8.21,d,high)
    textures.shadow(-8.21,d,high+.016,.36)
  }
  const panels=new Batch(p=>p),signs=concourseSigns(panels,'Kamppi','Kampen')
  const board=(s:number,d:number,axis:XY,w:number,back:Parameters<typeof signs.hanging>[5])=>{
    const [x,,z]=kamppiWorld([s,high,d])
    signs.hanging([x,z],axis,kamppiHallY(s,d),w,'platform',back,3.77)
  }
  board(-27.51,.64,[westU,westV],2.65,['B','Runeberginkatu','Runebergsgatan','↑'])
  board(-8.21,-.37,[westU,westV],3.64,['A–C','Ulos','Utgång','↑'])
  board(-11.68,-7.5,[-westV,westU],2.97,['A','Salomonkatu','Salomonsgatan','↑'])
  board(-19,.47,[westU,westV],2.83,['B','Runeberginkatu','Runebergsgatan','↑'])
  board(-13.1,6.51,[westV,-westU],2.98,['C','Kampinkuja','Kampgränden','↑'])
  for(const [i,d] of kamppiWestDoors.entries()){
    const z=[-3.54,-.22,4.13][i],s=[-15.79,-18.54,-14.99][i]
    const [x,,v]=kamppiWorld([s,high,z])
    const sv=['Salomonsgatan','Runebergsgatan','Kampgränden'][i]
    signs.face([x,v],[-westU,-westV],high+2.49,1.93,.366,
      [d.label,d.name,sv,d.label==='A'?'→':d.label==='B'?'↑':'←'])
    const [a,b]=kamppiDoorFascia(d,true)
    const [px,,pz]=kamppiWorld([(a[0]+b[0])/2,high,(a[1]+b[1])/2])
    const {outward}=kamppiThreshold(d)
    signs.face([px,pz],[Math.sin(outward),-Math.cos(outward)],d.y+2.6,d.width*2,.43,[d.label,d.name,sv,'↑'])
  }
  for(const {d,remote,planar,half} of aprons){
    if(d.label==='A'){
      for(const side of [-1,1]){
        for(let i=0;i<4;i++){
          const a=planar(i*remote/4,side*(half-.018)),b=planar((i+1)*remote/4-.013,side*(half-.018))
          rect(a,b,d.y+.13,d.y+2.42,0x697778)
          rect(a,b,d.y+.79,d.y+.848,0xb6b8b2)
          rect(a,b,d.y+2.44,d.y+2.88,0x929b99)
        }
        structural.box(d.s+side*.744,d.y+2.935,d.d-1.08,.089,.036,1.67,0x8c8a83)
        flat(d.s+side*.744-.036,d.s+side*.744+.036,d.d-1.85,d.d-.31,d.y+2.931,light)
      }
    }
    for(const k of [-1,1]){
      const post=planar(-.133,k*(half+.063))
      structural.box(post[0],d.y,post[1],.086,2.52,.087,0x778686)
    }
  }
  const [headX,,headZ]=kamppiWorld([-.26,high,0])
  signs.face([headX,headZ],[westU,westV],high+2.88,5.84,.43,'platform')
  frees.push(panels.finish(group),signs.finish(group))
  for(let s=-15.3;s< -1.3;s+=.91)for(let d=-5.4;d<7.8;d+=.91){
    if(!kamppiInHall(s,d)||!kamppiInHall(s+.91,d)||!kamppiInHall(s,d+.91))continue
    flat(s,s+.905,d,d+.012,high+.009,0x939590)
    flat(s,s+.012,d,d+.905,high+.009,0x939590)
    if(d> -4&&d<4&&s< -5&&Math.round(s*10)%3===0)structural.box(s,roof-.043,d,.087,.042,.085,0xfff9d9)
  }
  for(const side of [-1,1])flat(-13,-.25,side*2.85-.137,side*2.85+.137,high+.012,0x60615e)
  // Belt-relative spot rails and lighter tiled ceiling above the hall.
  for(const [s,d] of [[-11.5,-20.3],[-11.5,-15.8],[-11.5,-11.1],[-11.45,-7.05],[-11.2,-2.58],[-11.22,2.85],[-12.6,7.65],
    [-22,.54],[-26.7,.64],[-31.5,.71],[-5.74,-2.9],[-5.74,2.9],[-2.61,-1.99]]){
    structural.box(s,roof-.101,d,.082,.11,1.68,0x2d3335)
    for(const t of [-.59,0,.59])structural.box(s,roof-.145,d+t,.081,.065,.13,light)
  }
  // The real three lanes share one bank. The standard three-lane escalator
  // has an offset origin; shifting it by half a lane aligns all 3 OSM axes.
  const escalator=createEscalator({run,rise,width:lane*3,quality,lanes:3,skirt:'metal'})
  escalator.group.position.set(...kamppiWorld([run,low,lane/2]))
  escalator.group.rotation.y=Math.atan2(westV,-westU)
  group.add(escalator.group)
  const n=Math.ceil(run/(quality==='high'?.42:.74))
  const wave=(s:number)=>.21*Math.cos(.58*s)-.47*Math.exp(-(((s-6)/1.44)**2))
  const wallTop=(s:number,d:number)=>height(s)+3.42+wave(s)+.087*(d/1.7)**2
  for(let i=0;i<n;i++){
    const u=i*run/n,v=(i+1)*run/n,a=height(u),b=height(v)
    structural.quad([u,a-.24,-edge],[v,b-.24,-edge],[v,b-.24,edge],[u,a-.24,edge],0x55585b)
    for(const side of [-1,1]){
      const d=side*edge
      const lightFall=(s:number,h:number)=>.36+(h===1.63?.62:.18)*(.39+.61*Math.cos(1.7*s)**4)
      for(const [lo,hi] of [[-.24,1.63],[1.63,4.14]]){
        structural.quad([u,a+lo,d],[v,b+lo,d],[v,b+hi,d],[u,a+hi,d],0x38383c,
          [lightFall(u,lo),lightFall(v,lo),lightFall(v,hi),lightFall(u,hi)])
      }
      const q=d-side*.012
      structural.quad([u,a+.21,q],[v,b+.21,q],[v,b+.284,q],[u,a+.284,q],0x949c9b)
      if(i%(quality==='high'?4:3)===1){
        structural.box(u,a+1.95,d-side*.103,.082,.057,.206,0x24292b)
        const cylinder=(t:number,l:number):Point=>[u+.069*Math.cos(t),a+1.86+l+.033*Math.sin(t),d-side*(.179+.53*l-.065*Math.sin(t))]
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4,b=a+Math.PI/4
          structural.quad(cylinder(a,0),cylinder(b,0),cylinder(b,.195),cylinder(a,.195),0x21222a)
          const centre:Point=[u,height(u)+2.055,d-side*.282]
          structural.quad(cylinder(a,.195),cylinder(b,.195),centre,centre,0xfff9df,[2,2,2,2])
        }
      }
    }
    for(let j=0;j<12;j++){
      const l=-edge+j*edge/6,r=l+edge/6,p=(s:number,d:number):Point=>[s,wallTop(s,d),d]
      const strip=j<2||j>=10
      const illumination=(s:number)=>strip?.47+.24*Math.cos(s*.71):1.24+.52*Math.cos(s*.71)
      const surface=strip?structural:textures.wave
      surface.quad(p(u,l),p(v,l),p(v,r),p(u,r),strip?0x514f53:ceil,
        [illumination(u),illumination(v),illumination(v),illumination(u)])
      if(j>=2&&j<10)structural.quad([u,wallTop(u,l)-.006,l],[v,wallTop(v,l)-.006,l],
        [v,wallTop(v,l+.019)-.006,l+.019],[u,wallTop(u,l+.019)-.006,l+.019],0xc0beb9)
    }
  }
  const frieze=typeof document==='undefined'?undefined:paint(1024,192,c=>{
    const night=c.createLinearGradient(0,0,0,192)
    night.addColorStop(0,'#705584');night.addColorStop(1,'#243752')
    c.fillStyle=night;c.fillRect(0,0,1024,192)
    for(let i=0;i<240;i++){
      const x=i*4.4
      c.lineWidth=1+i%4;c.strokeStyle=['#ffd696','#dba0ac','#bde3de','#5a9fbf'][i%4]
      c.beginPath();c.moveTo(x,193)
      c.bezierCurveTo(x-71*Math.cos(i),124,x+77*Math.sin(i),83,x+29*Math.cos(i),119*Math.cos(i*.32)**2);c.stroke()
    }
  })
  const panel=new Batch(kamppiWorld,frieze)
  const y=height(7.5)+2.433
  structural.box(7.5,y,0,.24,.782,4.57,0x494553)
  for(const side of [-1,1]){
    const x=7.5+side*.126
    panel.quad([x,y+.035,side*2.25],[x,y+.035,-side*2.25],[x,y+.734,-side*2.25],[x,y+.734,side*2.25],0xffffff)
  }
  const releasePanel=panel.finish(group)
  frees.push(()=>{releasePanel();frieze?.dispose()})
  // Existing native platform owns the floor between the two tracks. Only
  // the small apron/head liner joins it, without coplanar surfacing.
  flat(run-.02,platformS,-edge,edge,low-.012,0xc2c2b9)
  for(const t of [-1.5,-.5,.5,1.5]){
    const d=t*lane
    structural.box(run+.69,low,d,.116,.981,.128,0xb7b9b8)
    structural.box(run+.69,low+.987,d,.154,.193,.149,0x343338)
    structural.box(run+.771,low+1.083,d,.019,.032,.102,t<0?0x67ebae:0xfd472d)
  }
  textures.wave.quad([run,low+3.48,-edge],[platformS,low+3.48,-edge],[platformS,low+3.48,edge],[run,low+3.48,edge],0xc3bfb9)
  for(const d of [-edge,edge]){
    const trim=d-Math.sign(d)*.016
    for(const [a,b,color] of [[-.06,.718,0x958975],[.718,.756,0x242326],[.756,2.34,0x392d24],[2.34,2.58,0xeedbc5],[2.58,2.82,0xc22316],[2.82,3.48,0x161519]])
      rect([run,d],[platformS,d],low+a,low+b,color)
    for(let i=0;i<42;i++){
      const s=run+i*.079
      const l=.34+.32*(s-run)/3.35
      structural.quad([s,low+.76,trim],[s+.05,low+.76,trim],[s+.05,low+2.31,trim],[s,low+2.31,trim],0xb79a77,[l*.6,l,l*1.3,l*1.1])
    }
  }
  for(let i=0;i<12;i++){
    const a=-edge+i*edge/6,b=a+edge/6
    structural.quad([run,low+3.48,a],[run,low+3.48,b],[run,wallTop(run,b),b],[run,wallTop(run,a),a],dark)
  }
  for(const s of [run+.5,platformS-.6])for(const d of [-2.9,-1.45,0,1.45,2.9]){
    structural.box(s,low+3.452,d,.13,.027,.13,0x34363a)
    flat(s-.052,s+.052,d-.052,d+.052,low+3.449,0xfffcf4)
  }
  for(const s of [run+.47,platformS-.01])flat(s-.032,s+.032,-edge,edge,low+.007,metal)
  for(const d of [-lane,0,lane]){
    for(let i=0;i<20;i++)flat(run+i*.031,run+i*.031+.017,d-.95,d+.95,low+.008,0x969493)
  }
  const lifts=westLiftGallery(group,structural,station)
  frees.push(textures.finish(group),textures.wave.finish(group))
  const freeMesh=structural.finish(group),freeGlass=glazing.finish(group)
  const glass=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
  glass.material.transparent=true;glass.material.opacity=.31;glass.material.depthWrite=false
  const probe=eastMeshProbe(group,escalator.group)
  frees.push(healthCentre(group,withBusHall))
  const bus=withBusHall?busHall(group,quality):undefined
  lifts.add()
  const isShaft=(s:number)=>s>.27&&s<run-.26
  const isLane=(d:number)=>Math.abs(center(d)-d)<.71
  const hallContact:StationContact={
    floor(p,x,z){
      const [s,,d]=kamppiLocal([x,p[1],z]),[a,,b]=kamppiLocal(p)
      if(lifts.aisle(s,d)&&Math.abs(p[1]-low)<.18)return low
      if(isShaft(s)){
        if(!isLane(d)||isShaft(a)&&center(d)!==center(b))return
        const y=height(s)
        return Math.abs(p[1]-y)<.21?y:undefined
      }
      if(s>=run-.31&&s<=platformJoinS&&Math.abs(d)<edge-.19&&Math.abs(p[1]-low)<.204)return low
      if(s>=-.39&&s<=.297&&Math.abs(d)<edge-.19&&Math.abs(p[1]-high)<.204)return high+.006
      if(!kamppiInHall(s,d)&&!inApron(s,d))return
      return probe.contact(p,x,z,bus?.contact.floor)
    },
    obstructed(a,b){
      const [s,,d]=kamppiLocal(a),[u,,v]=kamppiLocal(b)
      if(Math.abs(d)<edge&&Math.abs(v)<edge&&isShaft(s)&&isShaft(u)&&center(d)!==center(v))return true
      return probe.body(a,b,false)
    },
    carry(p){
      const [s,,d]=kamppiLocal(p)
      if(s<.42||s>run-.44||!isLane(d))return
      const v=escalatorSpeed(run,rise)*(center(d)>0?1:-1)
      return {x:v*westU,z:v*westV}
    },
  }
  const west=joinStationContact(lifts.contact,hallContact)
  const contact=bus?joinStationContact(bus.contact,west):west
  const contains=(p:Point)=>{
    const [s,y,d]=kamppiLocal(p)
    return !!bus?.contains(p)||lifts.contains(p)||lifts.aisle(s,d)&&Math.abs(y-low)<.18||shoulder(s,d)&&Math.abs(y-height(s))<.25||
      Math.abs(y-kamppiHallY(s,d))<.27&&(kamppiInHall(s,d)||!!inApron(s,d))
  }
  const vestibule=aprons[0]
  const vertex=(a:number)=>a.toFixed(7)
  const poly=kamppiWestHall.map(([a,b],i)=>{
    const [c,d]=kamppiWestHall[(i+1)%kamppiWestHall.length]
    if(Math.abs(b-d)<1e-7)return ''
    return 'if((v>'+vertex(b)+')!=(v>'+vertex(d)+')&&s<('+vertex(c-a)+')*(v-'+
      '('+vertex(b)+'))/('+vertex(d-b)+')+'+vertex(a)+') inside=!inside;'
  }).join('')
  function terrainCut(x?:number,z?:number,span=0){
    if(x!==undefined&&z!==undefined&&(x>-852||x+span< -901||z>181||z+span<132))return ''
    const [u,,v]=kamppiWorld([0,0,0])
    return '{vec2 p=worldPos.xz-vec2('+vertex(u)+','+vertex(v)+');float s=dot(p,vec2('+
      vertex(westU)+','+vertex(westV)+')),v=dot(p,vec2('+vertex(-westV)+','+vertex(westU)+'));bool inside=false;'+
      (bus?.cut??'')+poly+'if((inside||abs(s-('+vertex(vestibule.d.s)+'))<'+vertex(vestibule.half)+
      '&&v>'+vertex(vestibule.d.d-vestibule.remote)+'&&v<'+vertex(vestibule.d.d)+
      '||s> -5.2&&s< -2.8&&v>3.5&&v<8.06||s>-.018&&s<8.38&&abs(v)<3.415)&&worldPos.y>16.15&&worldPos.y<20.38)discard;}'
  }
  const streetMove=(from:Point,x:number,z:number)=>{
    const [s,,v]=kamppiLocal([x,from[1],z]),a=inApron(s,v)
    if(!a||a.d.label!=='A'||Math.abs(from[1]-a.d.y)>.18)return
    const [u,d]=doorSpan(a.d,s,v)
    if(u<.19||u>a.remote-.03||Math.abs(d)>a.half-.20)return
    return stationStep(contact,{x:from[0],y:from[1],z:from[2],bearing:0,pitch:0},x,z)?.[1]??false
  }
  const common={station:kamppiStation,roomName:'Kamppi west · health centre',surfaceKey:'7-0',group,contact,contains,
    departureScreens:[{at:kamppiWorld([-10.35,high+2.52,-1.23]),bearing:Math.atan2(westV,westU),width:1.75,roof}],
    seaCut(){
      const [x,,z]=kamppiWorld([0,0,0])
      return `{vec2 p=vSurface.xz-vec2(${x},${z});
        float s=dot(p,vec2(${westU},${westV})),d=dot(p,vec2(${-westV},${westU}));
        float h=vSurface.y-(${height(28)}+(${height(29)-height(28)})*(s-28.));
        if((s> -5.2&&s< -2.8&&d>3.5&&d<8.06)||(abs(d)<3.42&&h>-.06&&h<4.2))discard;}`
    },
    additionalStationRoomCuts:lifts.cuts,
    terrainCut,streetSight:(at:Point)=>at[1]>13.8,streetMove,fitTile:(tile:Parameters<typeof fitKamppiWestOwner>[0])=>fitKamppiWestOwner(tile,withBusHall),stationRoomCut:kamppiWestRoomCut,
    update(clock:number){bus?.update(clock);escalator.update(clock);group.updateMatrixWorld(true)},
    dispose(){bus?.dispose();lifts.dispose();freeMesh();freeGlass();frees.forEach(f=>f());escalator.dispose();group.removeFromParent();group.clear()},
  }
  return kamppiWestDoors.map(door=>{
    const threshold=kamppiThreshold(door),a=kamppiApron(door),[s,d]=a.planar(door.approach,0)
    return {...common,threshold,label:door.label,streetName:door.name,entrance:door.id,
      streetStart:kamppiWorld([s,door.y,d]),streetStartBearing:threshold.outward+Math.PI,
      facadeHalfWidth:door.width+.072,pavementApron:.93}
  })
}
