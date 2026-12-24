import {blueGlass,hallMaterials,pillar,validator} from './materials.js'
import {healthCentre} from './health-centre.js'
import {healthBoard,healthHeight,kampinkujaExit} from './graphics.js'
import {suspendedClock} from '../west/clock.js'
import {signSymbol} from '../../parts/platforms/symbols.js'
import {paint,polished} from '../../parts/platforms/finishes.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {busHall} from './bus-hall.js'
import {westLiftGallery} from './west-lift.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {Group,Mesh,MeshBasicMaterial,Plane,ShapeUtils,Vector2,Vector3} from 'three'
import {Batch,type Point,type Station} from '../../parts/platforms/frame.js'
import {escalatorSpeed,treadClearance} from '../../parts/escalator/index.js'
import {westEscalators,westStepY as height} from './west-bank.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {stationStep} from '../../parts/access/walk-surface.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {blueWall,busBank,westToe,westBank,kamppiApron,kamppiDoorFascia,kamppiHallY,kamppiInHall,kamppiLocal,kamppiStation,kamppiThreshold,kamppiWestDoors,kamppiWestHall,
  kamppiWestLower,kamppiWestPackMatches,kamppiWestRun,kamppiWestUpper,kamppiWorld,fitKamppiWestOwner,westU,westV} from './west-fit.js'
export {kamppiArchive,kamppiStation} from './west-fit.js'
type XY=readonly [number,number]
type Door=(typeof kamppiWestDoors)[number]
const run=kamppiWestRun,low=kamppiWestLower,high=kamppiWestUpper,rise=high-low
const {lane,edge}=westBank
// The native island and the authored floor overlap here. At platform level
// the journey selects the authored contact whenever contains() claims a
// candidate, so that claim must stop at the same physical toe as its floor.
const platformJoinS=westToe+westBank.apron+.15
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
const shoulder=(s:number,d:number,u:number,v:number)=>s>=-.37&&
  (s<run?Math.abs(d)<edge+.025:u<=platformJoinS&&Math.abs(v)<edge+.025)
export const kamppiWestRoomCut=()=>{
  const [x,y,z]=kamppiWorld([westToe-1.26,low,0])
  const a=x*westU+z*westV,d=-x*westV+z*westU
  return [new Plane(new Vector3(-westU,0,-westV),a),
    new Plane(new Vector3(westU,0,westV),-a-4.61),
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
  const textures=hallMaterials(kamppiWorld,'west',westBank.world)
  const roof=high+3.77
  for(const [a,b,c] of ShapeUtils.triangulateShape(kamppiWestHall.map(p=>new Vector2(...p)),[])){
    const p=(i:number):Point=>{const [s,d]=kamppiWestHall[i];return [s,kamppiHallY(s,d)+.006,d]}
    const A=p(a),B=p(b),C=p(c)
    textures.floor.quad(A,B,C,C,0xeee9e4)
    const q=([x,,z]:Point):Point=>[x,roof,z]
    textures.ceiling.quad(q(A),q(B),q(C),q(C),0xadb0b3)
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
    if(i===5)continue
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
      if(door||i===1||i===11){
        // Fixed architectural panes can look back to the real city. Their
        // sill/transom and the glazed faces share the physical obstacle.
        rect(u,v,y+.25,y+2.55,0x849ea8,glazing)
        rect(u,v,y+.32,y+.373,metal)
        rect(u,v,y+1.38,y+1.415,metal)
        rect(u,v,y+2.55,roof,0xb6b9b7)
      }else {
        rect(u,v,y+.25,roof,0x24262d)
      }
      structural.box(u[0],y,u[1],.03,door?2.62:3.74,.03,door?metal:0x15161a)
    }
  }
  const sign=typeof document==='undefined'?undefined:paint(1536,112,kampinkujaExit)
  const threshold=new Batch(kamppiWorld,sign)
  const y=kamppiWestDoors[2].y,at=kamppiWestDoors[2].d-.224
  structural.box(-13.2,y+2.406,at,6.892,.548,.226,0x14171c)
  threshold.quad([-9.844,y+2.435,at-.119],[-16.556,y+2.435,at-.119],
    [-16.556,y+2.925,at-.119],[-9.844,y+2.925,at-.119],0xffffff)
  for(const s of [-16.59,-15.58,-14.5,-11.73,-10.65,-9.82]){
    structural.box(s,y,at,.074,2.426,.162,0x12161a)
    structural.box(s,y+.04,at-.084,.019,2.316,.012,0x666c74)
  }
  for(const [a,b] of [[-16.56,-14.49],[-11.74,-9.79]]){
    structural.box((a+b)/2,y+.006,at,b-a,.147,.122,0x34363a)
    structural.box((a+b)/2,y+2.32,at,b-a,.09,.122,0x161b1f)
    rect([a,at],[b,at],y+.13,y+2.38,0x354752,glazing)
    for(let i=0;i<24;i++)structural.box(a+.052+(b-a)*i/24,y+1.285,at-.011,.037,.033,.016,0xe5e4d8)
  }
  for(let i=0;i<7;i++)structural.box(-13.2,y+3+i*.103,at,6.81,.032,.066,0x353639)
  frees.push(threshold.finish(group),()=>sign?.dispose())
  const cobalt=blueGlass(),wall=new Batch(kamppiWorld,cobalt)
  const blue=(u:number,h:number,r=0):Point=>{
    const [s,d]=blueWall(u,r)
    return [s,h>3?high+h:kamppiHallY(s,d)+h,d]
  }
  const downlight=(s:number,d:number,h:number,r:number)=>{
    const rim=(i:number,r:number):Point=>[s+r*Math.cos(i*Math.PI/6),h,d+r*Math.sin(i*Math.PI/6)]
    for(let i=0;i<12;i++){
      structural.quad(rim(i,r),rim(i+1,r),rim(i+1,r+.018),rim(i,r+.018),0x47474a)
      structural.quad(rim(i,r),rim(i+1,r),[s,h,d],[s,h,d],light,[1.12,1.12,2.1,2.1])
    }
  }
  const span=28,panes=21
  for(let i=0;i<panes*4;i++){
    const a=span*i/(4*panes),b=span*(i+1)/(4*panes)
    const panel=(low:number,top:number,r:number,c:number)=>
      structural.quad(blue(a,low,r),blue(b,low,r),blue(b,top,r),blue(a,top,r),c)
    const glow=(k:number)=>.93+1.47*Math.cos(k*Math.PI/6)**8
    wall.quad(blue(a,.067,.042),blue(b,.067,.042),blue(b,3.54,.042),blue(a,3.54,.042),
      cobalt?0xffffff:0x133568,[.49,.47,glow(i+1),glow(i)],b/span,1,0,a/span)
    panel(-.067,.06,.053,metal)
    panel(.06,.069,.056,0xffefd0)
    panel(3.54,3.77,.013,0x15191c)
    panel(3.563,3.596,.026,light)
    panel(3.612,3.67,.048,0x393e41)
    structural.quad(blue(a,3.67,.02),blue(b,3.67,.02),blue(b,3.67,.32),blue(a,3.67,.32),0xd2d0cb)
    if(i%3===0)downlight(...blueWall(a,.54),roof-.081,.087)
    if(i%4===0)structural.quad(blue(a,.06,.062),blue(a+.012,.06,.062),blue(a+.012,3.56,.062),blue(a,3.56,.062),0x11151c)
  }
  const releaseWall=polished(wall,group,[westU,westV],`
    float d=vMapUv.x*28.;
    float t=clamp((d-7.4)/8.4,0.,1.57079633);
    vec2 n=vec2(sin(t),cos(t));
    vec2 p=vec2(-24.4,-10.8)+n*8.442+vec2(min(d-7.4,0.),min(20.595-d,0.));
    float h=.067+vMapUv.y*3.473;
    vec2 r=reflect(eyeRay.xz,n);
    float face=abs(dot(normalize(eyeRay).xz,n));
    float gloss=.21+.44*pow(1.-face,2.);
    float panel=(8.992-p.y)/max(.001,r.y);
    vec2 uv=vec2((-9.844-p.x-panel*r.x)/6.712,(h+panel*eyeRay.y-2.465)/.49);
    float within=step(0.,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
    vec2 roof=p+r*((3.68-h)/max(.001,eyeRay.y));
    float rail=abs(mod(roof.x+15.37,2.44)-1.22);
    float spots=abs(mod(roof.y+13.58,1.58)-.79);
    float lit=step(0.,eyeRay.y)*step(roof.x,-.4)*step(-17.,roof.x)*step(abs(roof.y+4.),10.);
    float halo=lit*exp(-4.*(rail*rail+spots*spots));
    float spot=halo*exp(-65.*(rail*rail+spots*spots));
    vec2 frame=p+r*((9.24-p.y)/max(.001,r.y));
    float pane=abs(mod(frame.x+15.05,1.26)-.63);
    float glazing=step(0.,r.y)*step(abs(frame.x+12.6),4.)*step(abs(h+panel*eyeRay.y-1.28),1.18);
    outgoingLight+=vec3(.11,.12,.13)*gloss*glazing*smoothstep(.02,.13,pane);
    outgoingLight+=vec3(.046,.089,.147)*gloss+vec3(.88,.9,.98)*(.75*spot+.1*halo)*gloss;
    outgoingLight=mix(outgoingLight,texture2D(stationSign,uv).rgb,within*gloss);
  `,1,sign)
  frees.push(()=>{releaseWall();cobalt?.dispose()})
  const health=typeof document==='undefined'?undefined:paint(1024,healthHeight,c=>healthBoard(c,true))
  const badge=new Batch(kamppiWorld,health)
  structural.box(-11.19,high+2.807,-10,.112,.536,3.45,0x07090d)
  badge.quad([-11.127,high+2.82,-8.32],[-11.127,high+2.82,-11.68],[-11.127,high+3.319,-11.68],[-11.127,high+3.319,-8.32],0xffffff)
  for(const d of [-11.41,-10,-8.59]){
    structural.box(-11.19,high+3.34,d,.022,.43,.022,0x32353b)
    structural.box(-11.247,high+2.807,d,.016,.536,.022,0x36383d)
  }
  structural.box(-11.253,high+2.846,-10,.014,.457,3.396,0x323539)
  const exit=typeof document==='undefined'?undefined:paint(256,128,c=>{
    signSymbol(c,'escape',0,0,128)
    c.translate(256,0);c.rotate(Math.PI/2)
    signSymbol(c,'escapeUp',0,0,128)
  })
  const way=new Batch(kamppiWorld,exit)
  structural.box(-11.19,high+2.978,-7.42,.082,.289,.567,0x222926)
  for(const d of [-7.58,-7.26])structural.box(-11.19,high+3.267,d,.016,.505,.016,metal)
  way.quad([-11.143,high+2.99,-7.15],[-11.143,high+2.99,-7.69],[-11.143,high+3.26,-7.69],[-11.143,high+3.26,-7.15],0xffffff)
  const releaseExit=way.finish(group)
  frees.push(()=>{releaseExit();exit?.dispose()})
  const releaseBadge=badge.finish(group)
  frees.push(()=>{releaseBadge();health?.dispose()})
  for(const s of [-14.15,-11.71,-9.27,-6.83,-4.39,-1.95]){
    const slots:number[]=[]
    for(let i=0;i<18;i++){
      const d=-12.79+1.58*i
      if(!kamppiInHall(s,d)||!kamppiInHall(s,d-.58)||!kamppiInHall(s,d+.58))continue
      slots.push(d)
      structural.box(s,roof-.087,d,.118,.043,.157,0x353639)
      downlight(s,d,roof-.091,.061)
    }
    const a=slots[0],b=slots[slots.length-1]
    structural.box(s,roof-.051,(a+b)*.5,.135,.064,b-a+1.16,0x16171b)
  }
  for(const [s,d] of [[-6.74,-11.46],[-6.74,-4.72],[-6.74,1.97],[-15.04,-3.13],[-9.56,-15.98]]){
    const floor=kamppiHallY(s,d)
    pillar(structural,s,d,floor,.317)
    textures.shadow(s,d,floor+.016,.91)
  }
  for(const d of [-11.28,-9.27,-7.91,-6.47,-4.87]){
    validator(structural,-5.27,d,high)
    textures.shadow(-5.27,d,high+.016,.36)
  }
  for(const d of [-11.28,-4.87]){
    for(const s of [-6.32,-5.47]){
      structural.box(s,high,d,.055,1.026,.056,metal)
      structural.box(s,high,d,.098,.036,.097,dark)
    }
    structural.box(-5.895,high+.995,d,.898,.066,.059,0xbebdb9)
    structural.box(-5.895,high+1.061,d,.898,.006,.035,0xefe9d8)
  }
  const dial=suspendedClock([-1.79,high+3.09,-11.763],structural,kamppiWorld,group)
  structural.box(-1.747,high+3.42,-11.763,.047,.35,.064,metal)
  frees.push(dial.dispose)
  const screens=new Batch(p=>p),signs=concourseSigns(screens,'Kamppi','Kampen')
  const board=(s:number,d:number,axis:XY,w:number,back:Parameters<typeof signs.hanging>[5],top=3.77)=>{
    const [x,,z]=kamppiWorld([s,high,d])
    signs.hanging([x,z],axis,kamppiHallY(s,d),w,'platform',back,top)
  }
  board(-27.51,.64,[westU,westV],2.65,['B','Runeberginkatu','Runebergsgatan','↑'])
  board(-11.68,-17.5,[-westV,westU],3.72,['A','Salomonkatu','Salomonsgatan','↑'],3.86)
  for(const d of kamppiWestDoors){
    if(d.label==='C')continue
    const sv=d.label==='A'?'Salomonsgatan':'Runebergsgatan'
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
  const [headX,,headZ]=westBank.world([-.26,high,0])
  rect(westBank.plan(-.246,-edge),westBank.plan(-.246,edge),high+2.704,roof,0x13161d)
  rect(westBank.plan(-.264,-2.99),westBank.plan(-.264,2.99),high+2.711,high+2.737,metal)
  signs.face([headX,headZ],westBank.axis,high+2.756,6.12,.496,'platform')
  frees.push(screens.finish(group),signs.finish(group))
  for(let s=-15.3;s< -1.3;s+=.91)for(let d=-11.94;d<7.8;d+=.91){
    if(!kamppiInHall(s,d)||!kamppiInHall(s+.91,d)||!kamppiInHall(s,d+.91))continue
    flat(s,s+.905,d,d+.012,high+.009,0x939590)
    flat(s,s+.012,d,d+.905,high+.009,0x939590)
  }
  for(const [a,b,x,z] of [[-13.25,-13.21,-11.16,7.99],[-13.25,-.67,-11.16,-11.112],
    [-13.25,-5.37,-5.3,-5.26],[-16.29,-13.2,.51,.562],[-14.19,-14.148,-11.16,-3.15]])
    flat(a,b,x,z,high+.017,0xead8ac)
  for(const [a,b,x,z] of [[-12.18,-.78,-10.86,-10.42],[-12.18,-.78,-6.12,-5.68],[-12.18,-11.73,-10.46,-5.69],
    [-12.18,-11.73,-5.78,8.05],[-16.63,-12.17,.92,1.32]])
    flat(a,b,x,z,high+.013,0x625f5b)
  const escalator=westEscalators(group,quality,textures.wave)
  const lifts=westLiftGallery(group,structural,station)
  frees.push(textures.finish(group,sign))
  const freeMesh=structural.finish(group),freeGlass=glazing.finish(group)
  const glass=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
  glass.material.transparent=true;glass.material.opacity=.31;glass.material.depthWrite=false
  const probe=eastMeshProbe(group,escalator.group)
  frees.push(healthCentre(group,withBusHall))
  const bus=withBusHall?busHall(group,quality):undefined
  lifts.add()
  const isShaft=(s:number)=>s>.27&&s<run-.26
  const isLane=(d:number)=>Math.abs(center(d)-d)<(lane-.66)/2
  const hallContact:StationContact={
    floor(p,x,z){
      const at:Point=[x,p[1],z], [s,,d]=westBank.local(at),[a,,b]=westBank.local(p)
      const [u,,v]=kamppiLocal(at)
      if(lifts.aisle(u,v)&&Math.abs(p[1]-low)<.18)return low
      if(isShaft(s)){
        if(!isLane(d)||isShaft(a)&&center(d)!==center(b))return
        const y=height(s)
        return Math.abs(p[1]-y)<.21?y:undefined
      }
      if(s>=run-.31&&u<=platformJoinS&&Math.abs(v)<edge-.19&&Math.abs(p[1]-low)<.204)return low
      if(s>=-.39&&s<=.297&&Math.abs(d)<edge-.19&&Math.abs(p[1]-high)<.204)return high+.006
      if(!kamppiInHall(u,v)&&!inApron(u,v))return
      return probe.contact(p,x,z,bus?.contact.floor)
    },
    obstructed(a,b){
      const [s,,d]=westBank.local(a),[u,,v]=westBank.local(b)
      if(Math.abs(d)<edge&&Math.abs(v)<edge&&isShaft(s)&&isShaft(u)&&center(d)!==center(v))return true
      return probe.body(a,b,false)
    },
    carry(p){
      const [s,,d]=westBank.local(p)
      if(s<.42||s>run-.44||!isLane(d))return
      const v=escalatorSpeed(run,rise)*(center(d)>0?1:-1)
      return {x:v*westBank.axis[0],z:v*westBank.axis[1]}
    },
  }
  const west=joinStationContact(lifts.contact,hallContact)
  const contact=bus?joinStationContact(bus.contact,west):west
  const contains=(p:Point)=>{
    const [s,y,d]=kamppiLocal(p),[a,,b]=westBank.local(p)
    return !!bus?.contains(p)||lifts.contains(p)||lifts.aisle(s,d)&&Math.abs(y-low)<.18||
      shoulder(a,b,s,d)&&Math.abs(y-height(a))<.25||
      Math.abs(y-kamppiHallY(s,d))<.27&&(kamppiInHall(s,d)||!!inApron(s,d))
  }
  const vestibule=aprons[0]
  const vertex=(a:number)=>a.toFixed(7)
  const [bankX,,bankZ]=westBank.world([0,0,0]),[ux,uz]=westBank.axis
  const inclineAxes=`vec2 axis=vec2(${ux},${uz});vec2 slope=p-vec2(${bankX},${bankZ});
    float run=dot(slope,axis),lane=dot(slope,vec2(-axis.y,axis.x));`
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
      'p=worldPos.xz;'+inclineAxes+(bus?.cut??'')+poly+'if((inside||abs(s-('+vertex(vestibule.d.s)+'))<'+vertex(vestibule.half)+
      '&&v>'+vertex(vestibule.d.d-vestibule.remote)+'&&v<'+vertex(vestibule.d.d)+
      '||s> -5.2&&s< -2.8&&v>3.5&&v<8.06||run>-.018&&run<8.43&&abs(lane)<3.415)&&worldPos.y>16.15&&worldPos.y<20.38)discard;}'
  }
  const streetMove=(from:Point,x:number,z:number)=>{
    const [s,,v]=kamppiLocal([x,from[1],z]),a=inApron(s,v)
    if(!a||a.d.label!=='A'||Math.abs(from[1]-a.d.y)>.18)return
    const [u,d]=doorSpan(a.d,s,v)
    if(u<.19||u>a.remote-.03||Math.abs(d)>a.half-.20)return
    return stationStep(contact,{x:from[0],y:from[1],z:from[2],bearing:0,pitch:0},x,z)?.[1]??false
  }
  const common={station:kamppiStation,roomName:'Kamppi west · health centre',surfaceKey:'7-0',group,contact,contains,
    departureScreens:[{at:kamppiWorld([-8.91,high+2.52,-2.12]),bearing:Math.atan2(westV,westU),width:1.75}],
    seaCut(){
      const [x,,z]=kamppiWorld([0,0,0])
      return `{vec2 p=vSurface.xz-vec2(${x},${z});
        float s=dot(p,vec2(${westU},${westV})),d=dot(p,vec2(${-westV},${westU}));
        p=vSurface.xz;${inclineAxes}
        float h=vSurface.y-(${height(28)}+(${height(29)-height(28)})*(run-28.));
        if((s> -5.2&&s< -2.8&&d>3.5&&d<8.06)||(abs(lane)<3.42&&h>-${treadClearance}&&h<4.82))discard;}`
    },
    additionalStationRoomCuts:lifts.cuts,
    terrainCut,streetSight:(at:Point)=>at[1]>13.8,streetMove,fitTile:(tile:Parameters<typeof fitKamppiWestOwner>[0])=>fitKamppiWestOwner(tile,withBusHall),stationRoomCut:kamppiWestRoomCut,
    update(clock:number){dial.update(clock);bus?.update(clock);escalator.update(clock);group.updateMatrixWorld(true)},
    dispose(){bus?.dispose();lifts.dispose();freeMesh();freeGlass();frees.forEach(f=>f());escalator.dispose();group.removeFromParent();group.clear()},
  }
  return kamppiWestDoors.map(door=>{
    const threshold=kamppiThreshold(door),a=kamppiApron(door),[s,d]=a.planar(door.approach,0)
    return {...common,threshold,label:door.label,streetName:door.name,entrance:door.id,
      streetStart:kamppiWorld([s,door.y,d]),streetStartBearing:threshold.outward+Math.PI,
      facadeHalfWidth:door.width+.072,pavementApron:.93}
  })
}
