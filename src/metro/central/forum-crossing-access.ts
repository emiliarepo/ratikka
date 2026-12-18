import {CanvasTexture,Group,Mesh,MeshBasicMaterial,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'
import {lasipalatsiGHJoinFoot,lasipalatsiGHSeam} from './lasipalatsi-access.js'

type XZ=readonly [number,number]
interface Portal{ id:string;point:Point;outward:XZ;halfWidth:number;grade:number }
const plus=(p:Point,y:number):Point=>[p[0],p[1]+y,p[2]]
const lerp=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const norm=(x:number,z:number):XZ=>{const n=Math.hypot(x,z);return[x/n,z/n]}
const tuple=(a:number,b:number,c:number):Point=>[a,b,c]
const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const yaw=([u,v]:XZ)=>Math.atan2(-v,u)
const routeStart=(e:Portal,out:number,lat=0):Point=>{
  const [x,y,z]=e.point,[u,v]=e.outward
  return [x+u*out-v*lat,y+out*e.grade,z+v*out+u*lat]
}
function frame(low:Point,high:Point){
  const run=dist(low,high),[u,v]=norm(high[0]-low[0],high[2]-low[2])
  return {low,high,run,rise:high[1]-low[1],outward:[u,v] as XZ,
    at:(s:number,h:number,d:number):Point=>[low[0]+u*s-v*d,low[1]+h,low[2]+v*s+u*d],
    local:([x,y,z]:Point):Point=>[(x-low[0])*u+(z-low[2])*v,y-low[1],-(x-low[0])*v+(z-low[2])*u]}
}
// OSM paired w23653323/w1337839514, one lower vestibule on w1167951018.
// No accessible lift or false upper Forum crossing is authored here.
const g=frame([-422.83,3.45,32.675],[-428.02,7.70,25.64]),gw=1.45,gLane=.725
const gG={id:'n256258041',point:[-431.23,7.875,22.57],outward:norm(-1.07,-1.40),halfWidth:1.08,grade:.005} satisfies Portal
const gE={id:'n316414443',point:[-425.63,7.633,23.81],outward:norm(3.07,-2.08),halfWidth:1.01,grade:-.039} satisfies Portal
const h=frame([-372.58,2.70,25.52],[-367.72,6.916,31.36]),hw=1.125
export const forumGEntrances={west:gG,east:gE}
export const mannerheimHEntrance={id:'n256203377',point:h.high,outward:h.outward,halfWidth:hw,grade:-.005} satisfies Portal
export const forumCrossingApron=(door:Portal,out=.78)=>routeStart(door,out)
const doors=[gG,gE,mannerheimHEntrance]
const gRailLow=(d:number)=>g.at(0,0,d),gRailHigh=(d:number)=>g.at(g.run,g.rise,d)

const fY=(x:number,z:number)=>7.70-.034*(x+428.02)-.026*(z-25.64)
const adjust=(p:Point):Point=>[p[0],fY(p[0],p[2]),p[2]]
const doorFits=(e:Portal)=>[routeStart(e,0,-e.halfWidth-.21),routeStart(e,0,e.halfWidth+.21)].map(adjust)
const [w0,w1]=doorFits(gG),[e0,e1]=doorFits(gE)
const gLobby:Point[]=[gRailHigh(-gw),w0,w1,[-428.16,fY(-428.16,20.44),20.44],e0,e1,gRailHigh(gw)]
const gDepth=3.15
// Only this exact Forum building's bottom corner may be partially opened.
// Do not replace its 41.25m building shell, facades up Mannerheimintie,
// opposite stores, the upper zig-zag stair tower or any other packed wall.
export const forumGBuilding='b739801'
const planCut:Point[]=[routeStart(gG,.36,-1.34),routeStart(gG,.36,1.34),
  [-428.16,7.84,20.17],routeStart(gE,.36,-1.29),routeStart(gE,.36,1.29),
  [-424.65,7.72,25.67],[-426.12,7.72,26.47],[-421.98,7.8,30.44],
  [-424.22,7.8,35.30],[-429.39,7.81,31.62],[-431.72,7.82,26.62]]
export const forumGAperture={vertices:planCut.map(([x,,z])=>[x,z] as const),y:[7.25,11.24] as const}
// Samples in current pack are all walkable beside H, even along the full
// narrow stair width. No building suppression or side-facade clipping at H.
export const mannerheimHProtectedBuilding='b877798'
export function mannerheimHTerrainCut(x?:number,z?:number,w=0){
  if(x!==undefined&&z!==undefined&&(x>-365||x+w<-373||z>33||z+w<26.5))return ''
  const [u,v]=h.outward
  return `{vec2 p=worldPos.xz-vec2(${h.low[0]},${h.low[2]});float alongH=dot(p,vec2(${u},${v}));if(alongH>3.43&&alongH<${h.run-.022}&&abs(dot(p,vec2(${-v},${u})))<${hw-.013})discard;}`
}
// Only the surveyed corner vestibule floor and belt well replace terrain.
// In the immutable city the artificial grass roof showed through the
// actual white vestibule floor; keep the sidewalk outside every door line.
const floorCut=ShapeUtils.triangulateShape(gLobby.map(([x,,z])=>new Vector2(x,z)),[]).map(face=>{
  const p=face.map(i=>gLobby[i])
  return p.map((a,i)=>{
    const b=p[(i+1)%3],c=p[(i+2)%3],x=b[0]-a[0],z=b[2]-a[2]
    const sign=Math.sign(x*(c[2]-a[2])-z*(c[0]-a[0]))
    return `dot(worldPos.xz-vec2(${a[0]},${a[2]}),vec2(${-z*sign},${x*sign}))>=0.`
  }).join('&&')
}).map(row=>'('+row+')').join('||')
export function forumGTerrainCut(x?:number,z?:number,w=0){
  if(x!==undefined&&z!==undefined&&(x>-420||x+w<-433||z>34||z+w<20))return ''
  const [u,v]=g.outward
  return `{if(${floorCut})discard;vec2 p=worldPos.xz-vec2(${g.low[0]},${g.low[2]});float alongG=dot(p,vec2(${u},${v}));if(alongG>4.18&&alongG<${g.run-.035}&&abs(dot(p,vec2(${-v},${u})))<${gw-.024})discard;}`
}

const [F0,F1,F2]=lasipalatsiGHSeam
const GP0:Point=[-418.94,2.58,8.32],GP1:Point=[-415.52,2.58,7.54],
  HP0:Point=[-406.05,2.60,-5.45],HP1:Point=[-404.49,2.60,-2.19]
const junction:Point[]=[F0,F1,F2,HP0,HP1,GP1,GP0]
function ribbon(route:readonly Point[],begin:readonly [Point,Point],end:readonly [Point,Point],wide:number){
  const ribs=route.map((p,i)=>{
    if(i===0)return begin
    if(i===route.length-1)return end
    const a=route[i-1],b=route[i+1],[u,v]=norm(p[0]-a[0],p[2]-a[2]),[s,t]=norm(b[0]-p[0],b[2]-p[2])
    const [j,k]=norm(-v-t,u+s),w=wide/Math.max(.52,-j*v+k*u)
    return [tuple(p[0]-j*w,p[1],p[2]-k*w),tuple(p[0]+j*w,p[1],p[2]+k*w)] as const
  })
  return ribs.slice(1).map((b,i)=>[ribs[i][0],b[0],b[1],ribs[i][1]])
}
// Each turn has a true level apron before the entrance arm bends. Sharing
// edges (not overlapping quads) keeps both feet and the ceiling continuous.
const Gmid:Point=[-418.29,2.96,20.50],Gend=lerp(GP0,GP1,.5)
const Ga=g.at(-2.45,0,-gw),Gb=g.at(-2.45,0,1.66),Gc=g.at(0,0,1.66)
const gApron:Point[]=[gRailLow(-gw),Ga,Gb,Gc,gRailLow(gw)]
const Gsocket=lerp(Gb,Gc,.54),Gturn=tuple(-420.44,3.38,29.93)
const Hmid=tuple(-369.67,2.66,23.49),Hlong=tuple(-387.43,2.63,-2.43),Hbend=tuple(-401.39,2.60,-5.41),
  Hend=lerp(HP0,HP1,.5)
const Ha=h.at(0,0,-1.34),Hb=h.at(-2.02,0,-1.34),Hc=h.at(-2.02,0,hw)
const hApron:Point[]=[h.at(0,0,-hw),Ha,Hb,Hc,h.at(0,0,hw)]
const Hsocket=lerp(Ha,Hb,.53)
const tone=(a:Point,b:Point,from:Point,next:Point):readonly [Point,Point]=>{
  const [u,v]=norm(next[0]-from[0],next[2]-from[2])
  return -(a[0]-b[0])*v+(a[2]-b[2])*u<0?[a,b]:[b,a]
}
const gArm=ribbon([Gsocket,Gturn,Gmid,Gend],tone(Gb,Gc,Gsocket,Gturn),[GP0,GP1],1.66)
const hArm=ribbon([Hsocket,Hmid,Hlong,Hbend,Hend],tone(Ha,Hb,Hsocket,Hmid),[HP1,HP0],1.69)
const layer=[...gArm,...hArm,junction,gApron,hApron]

export const forumCrossingRoute={
  gWest:[[-430.54,7.78,23.45],[-429.44,7.73,25.46],g.at(g.run+.39,g.rise,-gLane),
    gRailHigh(-gLane),gRailLow(-gLane),g.at(-1.52,0,-gLane)] as Point[],
  gEast:[[-426.33,7.66,24.28],g.at(g.run+.38,g.rise,gLane),gRailHigh(gLane),gRailLow(gLane),g.at(-1.52,0,gLane)] as Point[],
  gLower:[g.at(-1.45,0,.97),Gsocket,Gturn,Gmid,Gend,[-416.44,2.57,4.72],[-414.2,2.55,2.21]] as Point[],
  h:[h.high,h.low,h.at(-1.31,0,0),Hsocket,Hmid,Hlong,Hbend,Hend,[-411.25,2.56,.08]] as Point[],
  toF:[-413.8,2.55,.43] as Point,
}
const pointIn=(p:readonly Point[],x:number,z:number)=>{
  let inside=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,,b]=p[i],[c,,d]=p[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}
function isNearDoor(e:Portal,p:Point,lo:number,hi:number){
  const [ax,,az]=e.point,[u,v]=e.outward,a=p[0]-ax,b=p[2]-az,o=a*u+b*v,d=-a*v+b*u
  return o>=lo&&o<=hi&&Math.abs(d)<e.halfWidth+.023&&Math.abs(p[1]-e.point[1]-o*e.grade)<.31
}
const gStep=(s:number)=>escalatorHeight(Math.max(0,Math.min(g.run,s)),g.run,g.rise)
export const forumCrossingContains=(p:Point)=>{
  const [x,y,z]=p,[s,,a]=g.local(p),[t,,b]=h.local(p)
  if(s>-.06&&s<g.run+.064&&Math.abs(a)<gw+.02&&Math.abs(y-g.low[1]-gStep(s))<.32)return true
  if(t>=-.02&&t<=h.run+.015&&Math.abs(b)<hw+.02&&Math.abs(y-h.low[1]-h.rise*t/h.run)<.34)return true
  if(Math.abs(y-fY(x,z))<.30&&pointIn(gLobby,x,z))return true
  if(layer.some(r=>Math.min(...r.map(q=>q[1]))-.22<y&&Math.max(...r.map(q=>q[1]))+.22>y&&pointIn(r,x,z)))return true
  return doors.some(e=>isNearDoor(e,p,-.1,.25))
}
export function createForumCrossingAccess(quality:'light'|'high'='light'){
  const group=new Group(),solid=new Batch(p=>p),glass=new Batch(p=>p),finish=new Batch(p=>p)
  group.name='Rautatientori · Forum G glass corner and Mannerheimintie H crossing'
  const floor=0xc6c5ba,cararra=0xdfded6,stone=0x67736e,green=0x287759,tile=0xc8c6ba,
    ceiling=0xc1bcac,steel=0x7f8583,grigio=0x3f4544,rail=0x424245,lamp=0xf7eed4
  const level=2.70
  function patch(p:readonly Point[],b:Batch,c:number,lift=0){
    for(const [i,j,k] of ShapeUtils.triangulateShape(p.map(([x,,z])=>new Vector2(x,z)),[])){
      const a=plus(p[i],lift),b1=plus(p[j],lift),d=plus(p[k],lift)
      b.quad(a,b1,d,d,c)
    }
  }
  function band(a:Point,b:Point,l:number,r:number,c:number,out=solid){
    out.quad(plus(a,l),plus(b,l),plus(b,r),plus(a,r),c,[.70,.80,1,.94])
  }
  function corridor(a:Point,b:Point){
    band(a,b,-.08,.15,grigio);band(a,b,.15,2.0,stone);band(a,b,2.0,level,ceiling)
    // Paint the repeated narrow green bays seen in the Forum passage
    // photographs; material is separate so it never supplies contact.
    const n=Math.floor(dist(a,b)/1.63)
    if(n<2)return
    const [u,v]=norm(b[0]-a[0],b[2]-a[2])
    const shifted=(p:Point,k:number):Point=>[p[0]-v*k*.004,p[1],p[2]+u*k*.004]
    for(let i=1;i<n;i++)for(const k of [-1,1])band(shifted(lerp(a,b,i/n-.008),k),
      shifted(lerp(a,b,i/n+.008),k),.18,2.004,green,finish)
  }
  const lights=(a:Point,b:Point,d=.70)=>{
    const [u,v]=norm(b[0]-a[0],b[2]-a[2]),L=dist(a,b),count=Math.floor(L/1.69)
    for(let i=0;i<count;i++){
      const p=lerp(a,b,(i+.5)/count),q:Point=[p[0]+u*.081,p[1],p[2]+v*.081]
      const n=(a:Point,k:number):Point=>[a[0]-v*k*d,a[1]+level-.026,a[2]+u*k*d]
      finish.quad(n(p,1),n(q,1),n(q,-1),n(p,-1),lamp)
    }
  }
  for(const arm of [gArm,hArm]){
    for(const [a,b,c,d] of arm){
      patch([a,b,c,d],solid,floor);patch([a,b,c,d],solid,ceiling,level)
      corridor(a,b);corridor(c,d);lights(lerp(a,d,.5),lerp(b,c,.5))
    }
  }
  patch(gApron,solid,cararra);patch(gApron,solid,ceiling,level)
  corridor(gApron[0],Ga);corridor(Ga,Gb);corridor(Gc,gApron[4])
  patch(hApron,solid,floor);patch(hApron,solid,ceiling,level)
  corridor(hApron[0],Ha);corridor(Hb,Hc);corridor(Hc,hApron[4])
  patch(junction,solid,floor);patch(junction,solid,ceiling,level)
  for(const k of [2,4,6])corridor(junction[k],junction[(k+1)%junction.length])
  lights(F1,lerp(GP0,GP1,.5),.65)

  patch(gLobby,solid,cararra);patch(gLobby,solid,ceiling,gDepth)
  for(const [i,a] of gLobby.entries()){
    const b=gLobby[(i+1)%gLobby.length]
    if(i===1||i===4){
      const door=i===1?gG:gE,[u,v]=door.outward
      const extendsOut=(p:Point):Point=>[p[0]+u*1.015,p[1]+1.015*door.grade,p[2]+v*1.015]
      patch([a,b,extendsOut(b),extendsOut(a)],solid,cararra)
      const a1=lerp(a,b,.085),b1=lerp(b,a,.085)
      band(a,a1,.12,2.43,0x92abac,glass);band(b1,b,.12,2.43,0x92abac,glass)
      band(a1,lerp(a1,b,.016),0,2.44,steel);band(b1,lerp(b1,a,.016),0,2.44,steel)
      band(a,b,2.43,gDepth,grigio)
    }else if(i===2||i===3){
      // Only the original corner glass, not a generic standalone pavilion.
      const n=Math.ceil(dist(a,b)/1.05)
      for(let j=0;j<n;j++){
        const p=lerp(a,b,j/n),q=lerp(a,b,(j+1)/n),r=lerp(p,q,.049)
        band(p,q,-.10,.20,tile);band(p,r,.20,2.49,grigio);band(r,q,.20,2.49,0x9eb6ba,glass)
      }
      band(a,b,2.49,gDepth,grigio)
    }else if(i!==6){corridor(a,b);band(a,b,level,gDepth,ceiling)}
  }
  const belt=createEscalator({run:g.run,rise:g.rise,width:2*gw,lanes:2,quality})
  belt.group.position.set(...g.low);belt.group.rotation.y=yaw(g.outward)
  // Sample roof and side walls at matching stations. Using a straight side
  // with the curved comb ceiling leaves an obvious triangular daylight seam.
  band(gRailHigh(-gw),gRailHigh(gw),level,gDepth,ceiling)
  const levels=28
  for(let i=0;i<levels;i++){
    const a=g.run*i/levels,b=g.run*(i+1)/levels
    const p=g.at(a,gStep(a),-gw),q=g.at(b,gStep(b),-gw),v=g.at(b,gStep(b),gw),r=g.at(a,gStep(a),gw)
    patch([p,q,v,r],solid,ceiling,level)
    for(const [a,b] of [[p,q],[v,r]]){
      band(a,b,-.08,.15,grigio);band(a,b,.15,1.92,stone);band(a,b,1.92,level,ceiling)
    }
    if(i%6===4){
      const a1=lerp(p,r,.15),b1=lerp(p,r,.85)
      finish.quad(plus(a1,level-.031),plus(b1,level-.031),
        plus(lerp(q,v,.85),level-.031),plus(lerp(q,v,.15),level-.031),lamp)
    }
  }
  // The existing Forum mall door is along the lower apron, not a
  // second street connection. Close its as-yet-unbuilt side with a fixed
  // leaf carried in the same end wall, rather than a fake accessible link.
  const doorSide=lerp(Ga,Gb,.32),doorFar=lerp(Ga,Gb,.72)
  const inset=(p:Point):Point=>[p[0]+g.outward[0]*.011,p[1],p[2]+g.outward[1]*.011]
  band(inset(doorSide),inset(doorFar),.1,2.27,0x8a9e9d,finish)

  const n=Math.ceil(h.rise/.174)
  for(let i=0;i<n;i++){
    const a=h.run*i/n,b=h.run*(i+1)/n,y=h.rise*(i+1)/n,prev=h.rise*i/n
    solid.quad(h.at(a,y,-hw),h.at(b,y,-hw),h.at(b,y,hw),h.at(a,y,hw),0xb4aa9e)
    solid.quad(h.at(a,prev,-hw),h.at(a,prev,hw),h.at(a,y,hw),h.at(a,y,-hw),0x82776c)
    finish.quad(h.at(a,y+.003,-hw),h.at(a+.033,y+.003,-hw),h.at(a+.033,y+.003,hw),h.at(a,y+.003,hw),rail)
  }
  patch([h.at(h.run,h.rise,-hw),h.at(h.run+1.15,h.rise,-hw),h.at(h.run+1.15,h.rise,hw),h.at(h.run,h.rise,hw)],solid,floor)
  const cap=3.62
  patch([h.at(0,0,-hw),h.at(cap,h.rise*cap/h.run,-hw),h.at(cap,h.rise*cap/h.run,hw),h.at(0,0,hw)],solid,ceiling,level)
  // HSY 2026 photo and Ylva aerial: a low flat glass enclosure set
  // over H, not an exposed O-style red-granite hole. Keep the fixed
  // sampling-side glass sealed, rather than walking through the equipment.
  const hood=2.37,lip=.38,doorset=h.run+.018,bay=1.68
  for(const k of [-1,1]){
    const d=k*hw,a=h.at(0,0,d),b=h.at(cap,h.rise*cap/h.run,d)
    corridor(a,b)
    const p=h.at(cap,h.rise*cap/h.run,d),q=h.at(h.run,h.rise,d)
    const r=h.at(cap,h.rise+lip,d),s=h.at(doorset,h.rise+lip,d)
    solid.quad(plus(p,-.07),plus(q,-.07),s,r,0x737a73,[.52,.74,1,.88])
    for(let j=0;j<4;j++){
      const a=bay+(doorset-bay)*j/4,b=bay+(doorset-bay)*(j+1)/4
      // The external glazing is outside the adjacent shaft wall plane.
      const glassSide=d+k*.021,l=h.at(a,h.rise,glassSide),m=h.at(b,h.rise,glassSide),
        post=h.at(a+.046,h.rise,glassSide)
      if(a<cap)band(l,h.at(Math.min(b,cap),h.rise,glassSide),-.03,lip,0x586965)
      band(l,post,lip,hood,grigio);band(post,m,lip,hood-.048,0x8aa79e,glass)
      band(l,m,hood-.043,hood,grigio)
    }
    band(h.at(doorset,h.rise,k*(hw-.088)),h.at(doorset,h.rise,k*(hw+.031)),0,hood,steel)
    band(h.at(.02,0,d-k*.06),h.at(h.run,h.rise,d-k*.06),.84,.90,steel)
  }
  const mask=(s:number,d:number,y:number)=>h.at(s,h.rise+y,d)
  band(mask(bay,-hw,0),mask(bay,hw,0),-.076,lip,steel)
  band(mask(bay,-hw*.17,0),mask(bay,hw*.17,0),lip,hood,grigio)
  for(const k of [-1,1]){
    const d=hw*k
    band(mask(bay,d*.21,0),mask(bay,d,0),lip,hood,0x759189,glass)
    band(mask(bay,d*.17,0),mask(bay,d*.21,0),0,hood,grigio)
  }
  const roof=[mask(bay-.093,-hw-.10,hood),mask(doorset+.16,-hw-.10,hood),
    mask(doorset+.16,hw+.10,hood),mask(bay-.093,hw+.10,hood)]
  patch(roof,solid,0x788179);patch(roof,finish,0xa1a393,-.045)
  band(mask(doorset,-hw,0),mask(doorset,hw,0),2.052,hood,0x56615b)
  for(const s of [3.0,4.81,6.43]){
    const q=(u:number,v:number)=>mask(s+u,v,hood-.082)
    finish.quad(q(0,-.42),q(.061,-.42),q(.061,.42),q(0,.42),lamp)
  }
  const upperFront=h.at(cap,h.rise*cap/h.run,-hw),upperBack=h.at(cap,h.rise*cap/h.run,hw)
  solid.quad(plus(upperFront,level),plus(upperBack,level),h.at(cap,h.rise+hood-.045,hw),h.at(cap,h.rise+hood-.045,-hw),0x888a83)
  const done=[solid.finish(group),glass.finish(group)]
  const mat=(group.children[1] as Mesh).material as MeshBasicMaterial
  mat.transparent=true;mat.opacity=.34;mat.depthWrite=false
  const probe=eastMeshProbe(group)
  // Moving treads are visual; contact uses the same continuous height as
  // the other station belts and each lane has a guarded separate drift.
  const lane=(p:Point)=>{
    const [s,y,d]=g.local(p)
    if(s<0||s>g.run||Math.abs(y-gStep(s))>.23||Math.abs(Math.abs(d)-gLane)>.44)return
    return {s,d}
  }
  const contact:StationContact={floor(p,x,z){
    return probe.contact(p,x,z,(from,x,z)=>{
      const q:Point=[x,from[1],z],gWay=lane(q)
      if(gWay)return g.low[1]+gStep(gWay.s)
      const f=lasipalatsiGHJoinFoot(x,z)
      if(f!==undefined&&Math.abs(from[1]-f)<.17)return f
      for(const e of doors)if(isNearDoor(e,q,.72,1.38)){
        const dot=(x-e.point[0])*e.outward[0]+(z-e.point[2])*e.outward[1]
        return e.point[1]+dot*e.grade
      }
    })
  },obstructed:(p,q)=>{
    if(probe.body(p,q,false))return true
    const [s,,d]=g.local(q),[from,,l]=g.local(p)
    // The central handrail separates the two actual moving belts.
    return s>.48&&s<g.run-.42&&from>.48&&from<g.run-.42&&Math.abs(d)<.20&&Math.abs(l)<gw+.01
  },carry(p){
    const l=lane(p)
    if(!l||l.s<.43||l.s>g.run-.43)return
    const [x,z]=g.outward,s=escalatorSpeed(g.run,g.rise)*Math.sign(l.d)
    return {x:x*s,z:z*s}
  }}
  done.push(finish.finish(group));group.add(belt.group)
  if(typeof document!=='undefined'){
    const texture=(door:Portal,which:string)=>makeSign(group,door,which)
    for(const [door,letter] of [[gG,'G'],[gE,'G'],[mannerheimHEntrance,'H']] as const){
      const close=texture(door,letter)
      if(close)done.push(close)
    }
  }
  return {group,contact,renderedFloor:(p:Point,x:number,z:number)=>probe.renderedFloor(p,x,z)??(lane([x,p[1],z])?g.low[1]+gStep(g.local([x,p[1],z])[0]):undefined),
    contains:forumCrossingContains,update(s:number){belt.update(s)},
    dispose(){belt.dispose();done.forEach(d=>d());group.removeFromParent();group.clear()}}
}
function makeSign(group:Group,door:Portal,letter:string){
  const c=document.createElement('canvas');c.width=544;c.height=76
  const p=c.getContext('2d');if(!p)return
  p.fillStyle='#a03628';p.fillRect(0,0,544,76);p.fillStyle='#285d86';p.fillRect(477,0,67,76)
  p.fillStyle='#fff6ea';p.font='700 35px sans-serif';p.fillText('M',15,48);p.fillText(letter,498,48)
  p.font='600 27px sans-serif';p.fillText('Rautatientori',68,33)
  p.font='500 18px sans-serif';p.fillText('Järnvägstorget',68,58)
  const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace
  const b=new Batch(q=>q,t)
  if(letter==='H'){
    const a=(d:number,y:number)=>plus(routeStart(door,.036,d),y)
    b.quad(a(.87,2.106),a(-.87,2.106),a(-.87,2.35),a(.87,2.35),0xffffff)
  }else{
    const a=(d:number,y:number)=>plus(routeStart(door,.016,d),y)
    b.quad(a(.86,2.54),a(-.86,2.54),a(-.86,2.83),a(.86,2.83),0xffffff)
  }
  const done=b.finish(group);return ()=>{done();t.dispose()}
}
