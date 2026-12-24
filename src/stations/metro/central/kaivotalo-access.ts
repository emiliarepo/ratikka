import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {northBalconySeam,southBalconyB} from './east-north-balcony.js'
import {Group} from 'three'
import {hallEdgeOpen,hallSouth,hallSouthCorner,hallSouthCornerBounds,southWell,westHallSupport} from './west-hall.js'
import {bMiddleZ,litBalustrades} from './compass-side-bank.js'
import {balconyTiles,brushedPanel} from './paving.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {escalatorHeight,escalatorSpeed,createEscalator} from '../../parts/escalator/index.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

// This is HSL's B in the south Kaivokatu / Kaivotalo arcade, not the
// existing more distant Kaivopiha approach to B. OSM node 2261292458 and
// way 23648432 fix horizontal anchors. Deck levels and dimensions are
// model fits, with a separate arcade to the public pavement.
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
const [threshold]=kaivotaloLocal(centralKaivotaloThreshold.point)
const streetside=threshold+1.15
const galleryY=kaivotaloFoot[1]
export const kaivotaloFacade=2.58
// Short walkway from west/high lip of the southern compass bank, not a
// new passage underneath the neighboring buildings.
const balcony=[
  [-314.22,southWell.x,-51.45,southWell.far],
  hallSouth,
  [-314.22,-305.16,-40.87,-37.35],
] as const
const middleLobby=[-314.675,-311.04,-37.35,-34.85] as const
const withLift=[...balcony,middleLobby,hallSouthCornerBounds]
const inBalcony=(x:number,z:number,lift:boolean,slop=0)=>
  (lift?withLift:balcony).some(([a,b,c,d])=>x>=a-slop&&x<=b+slop&&z>=c-slop&&z<=d+slop)
export function centralKaivotaloContains(p:Point,lift=false){
  const [x,y,z]=p,[s,h,d]=kaivotaloLocal(p)
  return y>=galleryY-.24&&y<=streetY+.23&&(
    y<galleryY+.23&&inBalcony(x,z,lift,.12)||
    s>=-1.6&&s<=streetside&&d>=-3.63&&d<=3.02&&h>=-.24&&h<=rise+.23)
}
export function centralKaivotaloTerrainCut(x?:number,z?:number,size=0){
  // Follow the completed stair void, not the whole block or an off-axis
  // rectangle. The low run still showed a grass slice in the arcade view.
  if(x!==undefined&&z!==undefined&&(x> -301.29||x+size< -317||z> -23.55||z+size< -38.8))return ''
  return `{vec2 p=worldPos.xz-vec2(${kaivotaloFoot[0].toFixed(6)},${kaivotaloFoot[2].toFixed(6)});
    float s=dot(p,vec2(${tx.toFixed(7)},${tz.toFixed(7)})),d=dot(p,vec2(${(-tz).toFixed(7)},${tx.toFixed(7)}));
    if(worldPos.x > -316.71 && worldPos.x < -310.58 && worldPos.z > -27.8 && worldPos.z < -26.24 || worldPos.x > -316.71 && worldPos.x < -314.69 && worldPos.z > -34.7 && worldPos.z < -27.77)discard;
    if(worldPos.x > -304.70 && worldPos.x < -301.30 && worldPos.z > -36.38 && worldPos.z < -23.55)discard;
    if(s > ${kaivotaloFacade} && s < ${(kaivotaloRun+.17).toFixed(7)} && d > -3.60 && d < 1.94)discard;
  }`
}
export function centralKaivotaloSeaCut(lift=false){
  // B's dry lower gallery crosses the elevation of the infinite sea plane.
  const rects=(lift?withLift:balcony).map(([a,b,c,d])=>`(vSurface.x >= ${a.toFixed(6)} && vSurface.x <= ${b.toFixed(6)}
    && vSurface.z >= ${c.toFixed(6)} && vSurface.z <= ${d.toFixed(6)})`).join(' || ')
  return `{vec2 p=vSurface.xz-vec2(${kaivotaloFoot[0].toFixed(6)},${kaivotaloFoot[2].toFixed(6)});
    float s=dot(p,vec2(${tx.toFixed(7)},${tz.toFixed(7)})),d=dot(p,vec2(${(-tz).toFixed(7)},${tx.toFixed(7)}));
    if((s >= -1.6 && s <= ${kaivotaloRun.toFixed(7)} && d >= -3.63 && d <= 3.02) || ${rects})discard;
  }`
}
export function createCentralKaivotaloAccess(quality:'light'|'high',sharedWestBalcony=false,openSouth=false,openHall=openSouth){
  const group=new Group(),g=new Batch(kaivotaloWorld),gallery=new Batch(q=>q)
  group.name='Rautatientori · real access B at Kaivotalo'
  const belt=createEscalator({run:kaivotaloRun,rise,width:3.6,quality,lanes:2})
  belt.group.position.set(...kaivotaloFoot)
  belt.group.rotation.y=Math.atan2(-tz,tx)
  group.add(belt.group)
  const tiles=balconyTiles(),signs=concourseSigns(gallery,'Rautatientori','Järnvägstorget')
  signs.hanging([-312.08,-41.34],[0,1],galleryY,3.54,['B','Kaivopiha','Brunnsgården','↑'],'platform',2.8)
  const stone=0x9d9790,steel=0xaeb0ae,soffit=0x696968,light=0xfcf7e8,trim=0x575958
  const slab=(a:number,b:number,l:number,r:number,y:number,color=stone)=>
    g.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
  slab(-1.6,.01,-3.56,1.88,0)
  for(const z of [-.9,.9]){
    slab(-1.08,-.012,z-.86,z+.86,.003,0xa9a9a7)
    for(let i=0;i<23;i++){
      const s=-.99+i*.042
      slab(s,s+.012,z-.83,z+.83,.005,0x6a6b69)
    }
  }
  slab(kaivotaloRun-.008,streetside+.1,-3.56,2.25,rise)
  // Actual grey granite treads along the two steel escalators. Direction
  // and height match the moving bank; its width remains provisional.
  const n=Math.ceil(rise/.173),length=kaivotaloRun/n
  for(let i=0;i<n;i++){
    const s=i*length,end=(i+1)*length,y=rise*(i+1)/n
    g.quad([s,y,-3.56],[end,y,-3.56],[end,y,-1.92],[s,y,-1.92],stone,[.69,.41,.69,1.07])
    g.quad([s,y-.18,-1.92],[end,y-.18,-1.92],[end,y,-1.92],[s,y,-1.92],0x807d75)
    if(i%4===0)g.box(s,y-.018,-3.49,.045,.95,.044,steel)
    g.quad([s,y-rise/n,-3.52],[s,y-rise/n,-1.92],[s,y,-1.92],[s,y,-3.52],0x7d7770)
    slab(s,s+.023,-3.52,-1.92,y+.001,0x57514d)
  }
  litBalustrades(g,kaivotaloRun,rise,[-1.72,-.08,.08,1.72])
  const lowerCeiling=2.86
  for(let i=0;i<20;i++){
    const a=kaivotaloRun*i/20,b=kaivotaloRun*(i+1)/20
    const u=escalatorHeight(a,kaivotaloRun,rise),v=escalatorHeight(b,kaivotaloRun,rise)
    const h=Math.max(lowerCeiling,u+2.72),k=Math.max(lowerCeiling,v+2.72)
    for(const d of [-3.6,1.93]){
      const l=.81+.32*Math.sin(i*1.63),r=.81+.32*Math.sin((i+1)*1.63)
      const band=(y:number,t:number,c:number,low:number,high:number)=>{
        const p=(s:number,f:number,height:number,q:number):Point=>[s,f-.26+q*(height-f+.26),d]
        g.quad(p(a,u,h,y),p(b,v,k,y),p(b,v,k,t),p(a,u,h,t),c,[l*low,r*low,r*high,l*high])
      }
      band(0,.29,0x686668,.44,.77)
      band(.29,.38,0x859e9e,.74,1.07)
      band(.38,.57,0xb4bbb7,1.03,.39)
      band(.57,.74,0x726f71,.61,.89)
      band(.74,.82,0xcbc7c0,.85,1.11)
      band(.82,1,0x8e8d90,1.06,.35)
      g.box(a,u,d,.012,h-u,.018,0x454446)
    }
    g.quad([a,u+.98,-3.47],[b,v+.98,-3.47],[b,v+1.037,-3.47],[a,u+1.037,-3.47],0x686b68)
    g.quad([a,h,-3.6],[b,k,-3.6],[b,k,1.93],[a,h,1.93],soffit)
    for(const d of [-2.7,-.85,.85])
      g.quad([a,h-.043,d-.052],[b,k-.043,d-.052],[b,k-.043,d+.052],[a,h-.043,d+.052],light)
    for(let j=0;j<4;j++){
      const s=a+(b-a)*j/4,y=h+(k-h)*j/4
      g.quad([s,y-.027,-3.6],[s+.084,y-.027+.084*(k-h)/(b-a),-3.6],
        [s+.084,y-.027+.084*(k-h)/(b-a),1.93],[s,y-.027,1.93],0xbfbbb5,[.54,.81,.94,.71])
    }
  }
  // The actual doorway set back within the arcade has a clear opening and
  // fixed adjacent glazed panels. No opaque proxy board backs the threshold.
  const [ox,oy,oz]=centralKaivotaloThreshold.point
  const doorWorld=([x,y,z]:Point):Point=>[ox+x*tz-z*tx,oy+y,oz-x*tx-z*tz]
  const door=new Batch(doorWorld),glass=new Batch(doorWorld)
  door.box(0,2.34,.04,5.36,.54,.27,trim)
  const [sx,,sz]=doorWorld([0,0,-.156])
  signs.face([sx,sz],[-tx,-tz],oy+2.357,2.94,.389,'platform')
  const [bx,,bz]=doorWorld([1.37,0,-.165])
  signs.face([bx,bz],[-tx,-tz],oy+2.357,.194,.194,{letter:'B'})
  door.box(0,2.5515,-.112,5.18,.1945,.08,bandRed,true)
  door.box(0,2.357,-.112,5.18,.1945,.08,bandWhite,true)
  for(const k of [-1,1]){
    for(const d of [1.32,2.59])door.box(k*d,-.04,.04,.083,2.42,.133,trim)
    for(const d of [1.32,2.59]){
      door.box(k*d,.04,-.032,.041,2.27,.016,0xdcdbd4)
      door.box(k*d,.04,-.049,.011,2.27,.009,0x898c8b)
    }
    for(const h of [.121,2.286])door.box(k*1.94,h,0,1.21,.053,.106,steel)
    for(let i=0;i<9;i++)door.box(k*(1.46+i*.119),1.035,-.01,.058,.035,.02,0xfffcf4)
    door.box(k*1.95,-.035,.035,1.24,.25,.107,0x767976)
    const a=k*1.36,b=k*2.52
    glass.quad([a,.218,.019],[b,.218,.019],[b,2.338,.019],[a,2.338,.019],0x91a0a4)
    if(k<0&&sharedWestBalcony)continue
    door.box(k*1.31,.04,.46,.066,2.28,.9,trim)
    door.box(k*1.352,.821,.781,.067,.45,.039,0xcacbc6)
    for(const h of [.146,2.235])door.box(k*1.309,h,.48,.085,.044,.86,0xb8b8b2)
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
  // The open hall draws B's landing and the rails along the bank's well.
  const rooms=sharedWestBalcony?[...balcony,middleLobby]:balcony
  const room=(x:number,z:number)=>rooms.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d)
  const inside=(x:number,z:number)=>room(x,z)||openHall&&hallEdgeOpen(x,z)
  const xs=[...new Set([...rooms.flatMap(r=>[r[0],r[1]]),-310.89,-305.37])].sort((a,b)=>a-b)
  const zs=[...new Set([...rooms.flatMap(r=>[r[2],r[3]]),...sharedWestBalcony?[-50.91,-48.79,bMiddleZ-.58,bMiddleZ+.58]:[],...openSouth?[southBalconyB.north[2],southBalconyB.south[2]]:[]])].sort((a,b)=>a-b)
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const a=xs[i],b=xs[i+1],c=zs[j],d=zs[j+1],x=(a+b)/2,z=(c+d)/2
    if(!room(x,z)||openHall&&z<southWell.far)continue
    const flight=x>-310.89&&z>-40.87
    const roof=galleryY+(flight?lowerCeiling+.01:2.8)
    const shade=(u:number,v:number)=>[[-.21,0],[.21,0],[0,.21],[0,-.21]].every(([dx,dz])=>inside(u+dx,v+dz))?.95:.63
    tiles.floor.quad([a,galleryY,c],[b,galleryY,c],[b,galleryY,d],[a,galleryY,d],0xe2dfd8,
      [shade(a,c),shade(b,c),shade(b,d),shade(a,d)])
    gallery.quad([a,roof,c],[b,roof,c],[b,roof,d],[a,roof,d],soffit)
    for(let k=0;k<Math.floor((b-a)/.119);k++){
      const u=a+.119*k
      gallery.quad([u,roof-.015,c],[u+.093,roof-.015,c],[u+.093,roof-.015,d],[u,roof-.015,d],
        0xd1d0cc,[.67,.88,1,.75])
    }
    const wall=(l:number,m:number,n:number,o:number)=>{
      if(x<-310.87)brushedPanel(gallery,[l,galleryY,m],[n,galleryY,o],roof-galleryY)
      else for(const [u,v,tone] of [[-.05,.14,0x423e3e],[.14,.86,0x706c69],[.86,1.68,0x4e5053],
        [1.68,2.61,0x44464b],[2.61,2.88,0xb2ac9d]])
        gallery.quad([l,galleryY+u,m],[n,galleryY+u,o],[n,galleryY+v,o],[l,galleryY+v,m],tone,[.71,.56,1,.85])
    }
    if(flight&&a===-310.89)
      gallery.quad([a,galleryY+2.8,c],[a,galleryY+2.8,d],[a,roof,d],[a,roof,c],soffit)
    if(flight&&inside(x,c-.01))
      gallery.quad([a,galleryY+2.8,c],[b,galleryY+2.8,c],[b,roof,c],[a,roof,c],soffit)
    const liftDoor=sharedWestBalcony&&a===middleLobby[0]&&Math.abs(z-bMiddleZ)<.58
    if(liftDoor)gallery.box(a,galleryY+2.47,z,.025,.33,d-c,0x998e84)
    if(!inside(a-.01,z)&&!liftDoor&&!(sharedWestBalcony&&a===-314.22&&z>-50.91&&z<-48.79))wall(a,c,a,d)
    if(!inside(b+.01,z)&&!(openSouth&&b===-310&&z<southBalconyB.south[2])&&!(b===southWell.x&&z<southWell.far))wall(b,d,b,c)
    if(!inside(x,c-.01))wall(b,c,a,c)
    if(!inside(x,d+.01)&&!(d===-37.35&&x>-310.89&&x<-305.37))wall(a,d,b,d)
    if(flight){
      for(const u of [-309.92,-308.2,-306.35])if(u>a&&u<b)
        gallery.box(u,roof-.045,z,.104,.04,d-c,light)
    }else if(b-a>.9&&d-c>.9)gallery.box(x,roof-.06,z,Math.min(b-a-.2,.78),.038,.46,light)
  }

  if(openHall){
    const [a,b,c,d]=hallSouthCorner,at=(p:readonly [number,number],h:number):Point=>[p[0],galleryY+h,p[1]]
    tiles.floor.quad(at(a,0),at(b,0),at(c,0),at(d,0),0xe2dfd8,[.58,.57,.63,.95])
    gallery.quad(at(a,2.8),at(b,2.8),at(c,2.8),at(d,2.8),soffit)
    gallery.quad(at(a,2.8),at(b,2.8),at(b,2.88),at(a,2.88),soffit)
    brushedPanel(gallery,at(c,0),at(b,0),2.88)
  }
  if(sharedWestBalcony){
    signs.hanging([-309,-40.32],[0,1],galleryY,4.75,['B','Kaivopiha','Brunnsgården','↑'],
      ['J K L','Päärautatieasema','Centralstationen','→'],lowerCeiling)
    signs.face([-312.72,-34.86],[0,1],galleryY+2.24,2.6,.38,['B','Kaivokatu','Brunnsgatan','→'])
  }
  const disposers=[g.finish(group),gallery.finish(group),door.finish(group),glass.finish(group,.30),
    tiles.finish(group),signs.finish(group)]
  const probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      if(!centralKaivotaloContains([x,from[1],z],sharedWestBalcony))return
      const [s,,d]=kaivotaloLocal([x,from[1],z]),[,,old]=kaivotaloLocal(from)
      if(s>0&&s<kaivotaloRun&&d>=-1.8&&d<1.8){
        if(Math.abs(Math.abs(d)-.9)>.52||Math.abs(old)<1.8&&Math.sign(d)!==Math.sign(old))return
        const y=galleryY+escalatorHeight(s,kaivotaloRun,rise)
        return Math.abs(y-from[1])<=.204?y:undefined
      }
      if(s>0&&s<kaivotaloRun&&d<-1.8&&d>=-1.92)return
      if(sharedWestBalcony&&s>=kaivotaloRun&&s<threshold&&d>1.91&&d<=2.25&&Math.abs(from[1]-streetY)<.18)return streetY
      return probe.contact(from,x,z,(p,u,v)=>{
        const y=openHall?westHallSupport(p,u,v):undefined
        if(y!==undefined)return y
        if(sharedWestBalcony&&u<middleLobby[0]&&u>=middleLobby[0]-.2&&Math.abs(v-bMiddleZ)<.58)return galleryY
        if(openSouth)return northBalconySeam(u,v,southBalconyB,true)
      })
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
