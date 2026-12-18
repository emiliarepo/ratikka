import {northBalconySeam,southBalconyB} from './east-north-balcony.js'
import {CanvasTexture,Group,SRGBColorSpace,type Mesh,type MeshBasicMaterial} from 'three'
import {escalatorHeight,escalatorSpeed,createEscalator} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// This is HSL's B in the south Kaivokatu / Kaivotalo arcade, not the
// existing more distant Kaivopiha approach to B. OSM node 2261292458 and
// way 23648432 fix horizontal anchors. Deck levels and dimensions are
// model fits, pending integration with the actual arcade pavement.
export const kaivotaloDoorId='n2261292458'
const streetY=4.20
export const kaivotaloFoot=[-308.981636,-.8,-37.687382] as const
export const kaivotaloHead=[-308.546580,streetY,-27.659618] as const
const dx=kaivotaloHead[0]-kaivotaloFoot[0],dz=kaivotaloHead[2]-kaivotaloFoot[2]
export const kaivotaloRun=Math.hypot(dx,dz)
const rise=streetY-kaivotaloFoot[1],tx=dx/kaivotaloRun,tz=dz/kaivotaloRun
export const centralKaivotaloThreshold={
  point:[-308.509098,streetY,-26.133196] as Point,
  outward:[tx,tz] as const,halfWidth:1.28,
}
export const kaivotaloWorld=([s,y,d]:Point):Point=>
  [kaivotaloFoot[0]+s*tx-d*tz,kaivotaloFoot[1]+y,kaivotaloFoot[2]+s*tz+d*tx]
export function kaivotaloLocal([x,y,z]:Point):Point{
  const a=x-kaivotaloFoot[0],b=z-kaivotaloFoot[2]
  return [a*tx+b*tz,y-kaivotaloFoot[1],-a*tz+b*tx]
}
const [threshold,,offset]=kaivotaloLocal(centralKaivotaloThreshold.point)
const streetside=threshold+1.15
const galleryY=kaivotaloFoot[1]
export const kaivotaloStoneLane=-2.69
// Short walkway from west/high lip of the southern compass bank, not a
// new passage underneath the neighboring buildings.
const balcony=[
  [-314.22,-311.85,-51.45,-48.12],
  [-314.22,-310.0,-48.12,-40.87],
  [-314.22,-305.16,-40.87,-37.35],
] as const
const inBalcony=(x:number,z:number,slop=0)=>
  balcony.some(([a,b,c,d])=>x>=a-slop&&x<=b+slop&&z>=c-slop&&z<=d+slop)
export function centralKaivotaloContains(p:Point){
  const [x,y,z]=p,[s,h,d]=kaivotaloLocal(p)
  return y>=galleryY-.24&&y<=streetY+.23&&(
    y<galleryY+.23&&inBalcony(x,z,.12)||
    s>=-1.6&&s<=streetside&&d>=-3.63&&d<=3.02&&h>=-.24&&h<=rise+.23)
}
export function centralKaivotaloTerrainCut(x?:number,z?:number,size=0){
  // Follow the completed stair void, not the whole block or an off-axis
  // rectangle. The low run still showed a grass slice in the arcade view.
  if(x!==undefined&&z!==undefined&&(x> -304.4||x+size< -317||z> -26.42||z+size< -38.8))return ''
  return `{vec2 p=worldPos.xz-vec2(${kaivotaloFoot[0].toFixed(6)},${kaivotaloFoot[2].toFixed(6)});
    float s=dot(p,vec2(${tx.toFixed(7)},${tz.toFixed(7)})),d=dot(p,vec2(${(-tz).toFixed(7)},${tx.toFixed(7)}));
    if(worldPos.x > -316.71 && worldPos.x < -310.58 && worldPos.z > -27.8 && worldPos.z < -26.24 || worldPos.x > -316.71 && worldPos.x < -314.69 && worldPos.z > -34. && worldPos.z < -27.77)discard;
    if(s > -.40 && s < ${(kaivotaloRun+.17).toFixed(7)} && d > -3.60 && d < 3.03)discard;
  }`
}
export function centralKaivotaloSeaCut(){
  // B's dry lower gallery crosses the elevation of the infinite sea plane.
  const rects=balcony.map(([a,b,c,d])=>`(vSurface.x >= ${a.toFixed(6)} && vSurface.x <= ${b.toFixed(6)}
    && vSurface.z >= ${c.toFixed(6)} && vSurface.z <= ${d.toFixed(6)})`).join(' || ')
  return `{vec2 p=vSurface.xz-vec2(${kaivotaloFoot[0].toFixed(6)},${kaivotaloFoot[2].toFixed(6)});
    float s=dot(p,vec2(${tx.toFixed(7)},${tz.toFixed(7)})),d=dot(p,vec2(${(-tz).toFixed(7)},${tx.toFixed(7)}));
    if((s >= -1.6 && s <= ${kaivotaloRun.toFixed(7)} && d >= -3.63 && d <= 3.02) || ${rects})discard;
  }`
}
export function createCentralKaivotaloAccess(quality:'light'|'high',sharedWestBalcony=false,openSouth=false){
  const group=new Group(),g=new Batch(kaivotaloWorld),gallery=new Batch(q=>q)
  group.name='Rautatientori · real access B at Kaivotalo'
  const belt=createEscalator({run:kaivotaloRun,rise,width:3.6,quality,lanes:2})
  belt.group.position.set(...kaivotaloFoot)
  belt.group.rotation.y=Math.atan2(-tz,tx)
  group.add(belt.group)
  const stone=0x9d9790,steel=0xaeb0ae,soffit=0xd9d8d1,light=0xfcf7e8,trim=0x575958
  const slab=(a:number,b:number,l:number,r:number,y:number,color=stone)=>
    g.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
  slab(-1.6,.01,-3.56,1.88,0)
  slab(kaivotaloRun-.008,streetside+.1,-3.56,2.25,rise)
  // Actual grey granite treads along the two steel escalators. Direction
  // and height match the moving bank; its width remains provisional.
  const n=Math.ceil(rise/.173),length=kaivotaloRun/n
  for(let i=0;i<n;i++){
    const s=i*length,end=(i+1)*length,y=rise*(i+1)/n
    slab(s,end,-3.52,-1.92,y)
    g.quad([s,y-rise/n,-3.52],[s,y-rise/n,-1.92],[s,y,-1.92],[s,y,-3.52],0x7d7770)
    slab(s,s+.023,-3.52,-1.92,y+.001,0x57514d)
  }
  for(const d of [-3.6,1.93])for(let i=0;i<20;i++){
    const a=kaivotaloRun*i/20,b=kaivotaloRun*(i+1)/20
    const u=escalatorHeight(a,kaivotaloRun,rise),v=escalatorHeight(b,kaivotaloRun,rise)
    const shade=i%3===0?0xa9acab:steel
    g.quad([a,u-.19,d],[b,v-.19,d],[b,v+2.72,d],[a,u+2.72,d],shade,[.56,.60,.92,.89])
    if(d<0){
      const rail=d+.13
      g.quad([a,u+.98,rail],[b,v+.98,rail],[b,v+1.037,rail],[a,u+1.037,rail],0x686b68)
    }
  }
  for(let i=0;i<20;i++){
    const a=kaivotaloRun*i/20,b=kaivotaloRun*(i+1)/20
    const u=escalatorHeight(a,kaivotaloRun,rise),v=escalatorHeight(b,kaivotaloRun,rise)
    g.quad([a,u+2.72,-3.6],[b,v+2.72,-3.6],[b,v+2.72,1.93],[a,u+2.72,1.93],soffit)
    for(const d of [-2.7,-.85,.85])
      g.quad([a,u+2.702,d-.052],[b,v+2.702,d-.052],[b,v+2.702,d+.052],[a,u+2.702,d+.052],light)
  }
  // The actual doorway set back within the arcade has a clear opening and
  // fixed adjacent glazed panels. No opaque proxy board backs the threshold.
  const [ox,oy,oz]=centralKaivotaloThreshold.point
  const doorWorld=([x,y,z]:Point):Point=>[ox+x*tz-z*tx,oy+y,oz-x*tx-z*tz]
  const door=new Batch(doorWorld),glass=new Batch(doorWorld)
  door.box(0,2.34,.04,5.36,.54,.27,trim)
  door.box(0,2.49,-.109,5.18,.27,.078,0xc41f23)
  door.box(0,2.37,-.115,5.18,.11,.08,0xebebe3)
  for(const k of [-1,1]){
    for(const d of [1.32,2.59])door.box(k*d,-.04,.04,.083,2.42,.133,trim)
    door.box(k*1.95,-.035,.035,1.24,.25,.107,0x767976)
    const a=k*1.36,b=k*2.52
    glass.quad([a,.218,.019],[b,.218,.019],[b,2.338,.019],[a,2.338,.019],0x91a0a4)
    if(k<0&&sharedWestBalcony)continue
    door.box(k*1.31,.04,.46,.066,2.28,.9,trim)
    const x=k*1.3
    glass.quad([x,.11,.04],[x,.11,.86],[x,2.28,.86],[x,2.28,.04],0x91a0a4)
  }
  for(let s=kaivotaloRun;s<streetside;s+=.66){
    const t=Math.min(streetside,s+.66)
    slab(s,t,-3.56,2.25,rise+2.71,soffit)
    for(const d of [-2.44,-.72,.72,1.81])slab(s,t,d-.055,d+.055,rise+2.692,light)
  }

  // Assemble the rectangular gallery union with walls only on exterior
  // edges. Its north end opens at the physically correct high side bank.
  const xs=[...new Set(balcony.flatMap(r=>[r[0],r[1]]))].sort((a,b)=>a-b)
  const zs=[...new Set([...balcony.flatMap(r=>[r[2],r[3]]),...sharedWestBalcony?[-50.91,-48.79]:[],...openSouth?[southBalconyB.north[2],southBalconyB.south[2]]:[]])].sort((a,b)=>a-b)
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const a=xs[i],b=xs[i+1],c=zs[j],d=zs[j+1],x=(a+b)/2,z=(c+d)/2
    if(!inBalcony(x,z))continue
    for(const [y,color] of [[galleryY,stone],[galleryY+2.8,soffit]])
      gallery.quad([a,y,c],[b,y,c],[b,y,d],[a,y,d],color)
    const wall=(l:number,m:number,n:number,o:number)=>
      gallery.quad([l,galleryY-.04,m],[n,galleryY-.04,o],[n,galleryY+2.8,o],[l,galleryY+2.8,m],0x998e84)
    if(!inBalcony(a-.01,z)&&!(sharedWestBalcony&&a===-314.22&&z>-50.91&&z<-48.79))wall(a,c,a,d)
    if(!inBalcony(b+.01,z)&&!(openSouth&&b===-310&&z>southBalconyB.north[2]&&z<southBalconyB.south[2])&&!(b===-311.85&&z<-48.12))wall(b,d,b,c)
    if(!inBalcony(x,c-.01))wall(b,c,a,c)
    if(!inBalcony(x,d+.01)&&d!==-37.35)wall(a,d,b,d)
    if(b-a>.9&&d-c>.9)gallery.box(x,galleryY+2.74,z,Math.min(b-a-.2,.78),.038,.46,light)
  }

  const disposers=[g.finish(group),gallery.finish(group),door.finish(group),glass.finish(group)]
  const glazing=(group.children.at(-1) as Mesh).material as MeshBasicMaterial
  glazing.transparent=true;glazing.opacity=.30;glazing.depthWrite=false
  const probe=eastMeshProbe(group)
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=1024;c.height=64
    const ctx=c.getContext('2d')
    if(ctx){
      ctx.fillStyle='#be2721';ctx.fillRect(0,0,1024,64)
      ctx.fillStyle='#f9f8ef';ctx.font='bold 34px sans-serif';ctx.fillText('M',12,45)
      ctx.font='italic 29px sans-serif'
      ctx.fillText('Rautatientori / Järnvägstorget / Central Railway Station',69,44)
      const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace
      const sign=new Batch(doorWorld,t)
      sign.quad([2.57,2.496,-.151],[-2.57,2.496,-.151],[-2.57,2.758,-.151],[2.57,2.758,-.151],0xffffff)
      disposers.push(sign.finish(group),()=>t.dispose())
    }
  }
  const contact:StationContact={
    floor(from,x,z){
      if(!centralKaivotaloContains([x,from[1],z]))return
      const [s,,d]=kaivotaloLocal([x,from[1],z]),[,,old]=kaivotaloLocal(from)
      if(s>0&&s<kaivotaloRun&&d>=-1.8&&d<1.8){
        if(Math.abs(Math.abs(d)-.9)>.52||Math.abs(old)<1.8&&Math.sign(d)!==Math.sign(old))return
        const y=galleryY+escalatorHeight(s,kaivotaloRun,rise)
        return Math.abs(y-from[1])<=.204?y:undefined
      }
      if(s>0&&s<kaivotaloRun&&d<-1.8&&d>=-1.92)return
      if(sharedWestBalcony&&s>=kaivotaloRun&&s<threshold&&d>1.91&&d<=2.25&&Math.abs(from[1]-streetY)<.18)return streetY
      return probe.contact(from,x,z,openSouth?(_,u,v)=>northBalconySeam(u,v,southBalconyB,true):undefined)
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      const [s,,d]=kaivotaloLocal(p)
      if(s<=.48||s>=kaivotaloRun-.48||Math.abs(Math.abs(d)-.9)>.52)return
      const v=escalatorSpeed(kaivotaloRun,rise)*Math.sign(d)
      return {x:v*tx,z:v*tz}
    },
  }
  return {group,contact,renderedFloor:probe.renderedFloor,
    update(t:number){belt.update(t);group.updateMatrixWorld(true)},
    dispose(){disposers.forEach(f=>f());belt.dispose();group.removeFromParent();group.clear()}}
}
