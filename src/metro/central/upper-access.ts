import {passage} from '../access/passage.js'
import {passageFinish} from '../access/passage-finish.js'
import {northBalconyA} from './east-north-balcony.js'
import {CanvasTexture,FrontSide,Group,SRGBColorSpace,type Mesh,type MeshBasicMaterial} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// Upper OSM 18378880 escalator endpoints in local EPSG:3879. HSL only
// establishes which levels meet. Walk widths and elevations are model fits.
export const centralUpperFoot = [-316.419526,-.8,-75.475010] as const
export const centralUpperHead = [-316.912292,4.14,-89.179530] as const
const dx=centralUpperHead[0]-centralUpperFoot[0],dz=centralUpperHead[2]-centralUpperFoot[2]
export const centralUpperRun=Math.hypot(dx,dz)
const rise=centralUpperHead[1]-centralUpperFoot[1],tx=dx/centralUpperRun,tz=dz/centralUpperRun
const nx=-tz,nz=tx,width=3.6
export const centralStreetThreshold={
  point:[-317,4.14,-93] as Point,
  outward:[-Math.sin(.064),-Math.cos(.064)] as const,
  halfWidth:1.6,
}
// Concrete offset east of the upper escalators, matching the operator's
// December 2025 bottom-up photo. Its treads, not a ramp, support the walker.
export const centralUpperTreadOffset=2.7
export const centralUpperWorld=([s,y,d]:Point):Point=>
  [centralUpperFoot[0]+s*tx+d*nx,centralUpperFoot[1]+y,centralUpperFoot[2]+s*tz+d*nz]
export function centralUpperLocal([x,y,z]:Point):Point{
  const a=x-centralUpperFoot[0],b=z-centralUpperFoot[2]
  return [a*tx+b*tz,y-centralUpperFoot[1],a*nx+b*nz]
}
const [thresholdS,,thresholdD]=centralUpperLocal(centralStreetThreshold.point)
const galleryY=centralUpperFoot[1],galleryMouth=-311.03
type Rect=readonly [x0:number,x1:number,z0:number,z1:number]
const gallery:Rect[]=[
  [-312.78,galleryMouth,-71.7,-68.96], // meets the west/high comb without a slab over the downhill belt
  [-313.9,-309.1,-75.12,-71.7],
  [-318.7,-313.9,-75.12,-72.6],
  [-318.7,-312.55,-76.05,-75.12],
]
const liftLobby:Rect=[-320.60,-318.7,-85.31,-72.6]
const inRect=([l,r,a,b]:Rect,x:number,z:number,eps=0)=>x>=l-eps&&x<=r+eps&&z>=a-eps&&z<=b+eps
export function centralUpperContains(p:Point){
  const [x,y,z]=p,[s,h,d]=centralUpperLocal(p)
  return y>=galleryY-.3&&y<=centralUpperHead[1]+.23&&(
    y<galleryY+.23&&(inRect(liftLobby,x,z,.12)||gallery.some(r=>inRect(r,x,z,.12)))||
    s>=-1.6&&s<=thresholdS+1.15&&d>=-3.95&&d<=4.2&&h>=-.3&&h<=rise+.23)
}
function projected(point:string){
  const decimal=(n:number)=>n.toFixed(7)
  return `vec2 p=${point}.xz-vec2(${decimal(centralUpperFoot[0])},${decimal(centralUpperFoot[2])});
    float s=dot(p,vec2(${decimal(tx)},${decimal(tz)})),d=dot(p,vec2(${decimal(nx)},${decimal(nz)}));`
}
export function centralTerrainCut(x?:number,z?:number,size=0){
  // Open the occupied flight only. The flat replacement hall also owns
  // its terrain skin inside the pavilion; keep the outer pavement intact.
  if(x!==undefined&&z!==undefined&&(x> -311||x+size< -322||z> -79||z+size< -94))return ''
  const [ox,,oz]=centralStreetThreshold.point,[fx,fz]=centralStreetThreshold.outward
  return `{${projected('worldPos')}
    bool inside=dot(worldPos.xz-vec2(${ox.toFixed(4)},${oz.toFixed(4)}),
      vec2(${fx.toFixed(7)},${fz.toFixed(7)})) < 0.;
    bool well=s > 4.8 && s < ${centralUpperRun.toFixed(7)} && d > -1.91 && d < 3.61;
    bool lobby=s >= 9.28 && s < ${(thresholdS+1.18).toFixed(7)} && d > -3.82 && d < 4.17;
    if(inside && (well || lobby))discard;
  }`
}
export function centralSeaCut(){
  // The infinite city water plane would otherwise run through the dry
  // Asematunneli floor, one metre below its surface. Exclude only the
  // authored flight and the connected gallery footprint, not the sea.
  const rects=[...gallery,liftLobby].map(([l,r,a,b])=>`(vSurface.x >= ${l.toFixed(3)} && vSurface.x <= ${r.toFixed(3)}
    && vSurface.z >= ${a.toFixed(3)} && vSurface.z <= ${b.toFixed(3)})`).join(' || ')
  return `{${projected('vSurface')}
    if((s >= -1.6 && s <= ${centralUpperRun.toFixed(7)} && d > -1.89 && d < 3.65)
     || (s >= 9.28 && s <= ${thresholdS.toFixed(7)} && d > -3.88 && d < 4.12)
     || ${rects})discard;
  }`
}
export const centralUpperSight=(p:Point)=>{
  const [s,h,d]=centralUpperLocal(p)
  return s>=centralUpperRun-2.5&&s<=thresholdS+1.15&&h>=rise-1.2&&Math.abs(d-thresholdD)<3.68
}
const stone=0x9c8c7d,granite=0x8e8279,bronze=0x8b704e,floorColor=0xc6beb1,dark=0x242628

export function createCentralUpperAccess(quality:'light'|'high',sharedWestBalcony=false,openEastBalcony=false){
  const group=new Group(),g=new Batch(centralUpperWorld),h=new Batch(p=>p)
  group.name='Rautatientori · Asema-aukio upper flight and gallery'
  const belt=createEscalator({run:centralUpperRun,rise,width,quality,lanes:2})
  belt.group.position.set(...centralUpperFoot)
  belt.group.rotation.y=Math.atan2(-tz,tx)
  group.add(belt.group)
  const slab=(a:number,b:number,l:number,r:number,y:number,color=floorColor)=>
    g.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
  slab(-1.6,.01,-1.85,3.54,0)
  slab(centralUpperRun-.008,thresholdS+1.22,-3.84,4.19,rise)
  // The stone side stair and its silver handrail belong to the same mesh
  // as both combs, and meet the top and bottom floor without invisible gaps.
  const treadCount=Math.ceil(rise/.173),length=centralUpperRun/treadCount
  for(let i=0;i<treadCount;i++){
    const a=length*i,b=a+length,y=rise*(i+1)/treadCount
    slab(a,b,1.9,3.54,y,granite)
    g.quad([a,y-rise/treadCount,1.9],[a,y-rise/treadCount,3.54],[a,y,3.54],[a,y,1.9],stone)
    slab(a,a+.032,1.9,3.54,y+.001,0x474541)
  }
  for(const d of [1.84,3.56]){
    const rail=(s:number,y:number):Point=>[s,y,d]
    g.quad(rail(0,.96),rail(centralUpperRun,rise+.96),rail(centralUpperRun,rise+1.012),rail(0,1.012),0x6a6d6c)
    for(let i=0;i<=6;i++){
      const s=centralUpperRun*i/6
      g.box(s,rise*i/6,d,.065,1.01,.058,0x484c4e)
    }
  }

  // Bronze-framed low lobby, two permanently open middle leaves and fixed
  // neighboring panels. The axis follows the measured outward bearing.
  // Never lay an opaque sheet across the clear opening.
  const [ox,oy,oz]=centralStreetThreshold.point,[fx,fz]=centralStreetThreshold.outward
  const streetWorld=([x,y,z]:Point):Point=>[ox-x*fz-z*fx,oy+y,oz+x*fx-z*fz]
  const p=new Batch(streetWorld)
  const glazing=new Batch(q=>q)
  const glass={quad(a:Point,b:Point,c:Point,d:Point,color:number){
    glazing.quad(streetWorld(a),streetWorld(b),streetWorld(c),streetWorld(d),color)
  }}
  p.box(0,2.52,.04,8.05,1.58,.26,dark)
  p.box(0,2.55,-.11,7.89,.36,.076,0xc52724)
  p.box(0,2.42,-.125,7.89,.145,.084,0xd1d4cc)
  for(let i=0;i<13;i++)p.box(0,3.08+i*.068,-.104,7.49,.024,.072,0x171719)
  for(const sign of [-1,1]){
    p.box(sign*3.92,0,.13,.22,2.53,.31,dark)
    p.box(sign*2.83,-.06,.08,2.26,.5,.18,stone)
    for(const x of [1.61,2.62,3.74])p.box(sign*x,0,.075,.082,2.53,.11,bronze)
    p.box(sign*2.69,1.14,.073,2.15,.079,.12,bronze)
    for(const [a,b] of [[1.66,2.58],[2.67,3.69]])glass.quad([sign*a,.44,.085],[sign*b,.44,.085],
      [sign*b,2.49,.085],[sign*a,2.49,.085],0x8ba9ae)
    p.box(sign*1.6,.04,.5,.065,2.28,.97,bronze)
    p.box(sign*1.6,1.02,.45,.106,.064,.58,bronze)
    glass.quad([sign*1.6,.38,.16],[sign*1.6,.38,.91],[sign*1.6,2.28,.91],[sign*1.6,2.28,.16],0x8ba9ae)
  }

  const pavilionEnd=9.28
  // Street-height margins lead all the way to the well's guard, instead
  // of exposing the packed terrain (or the global sea plane) at its sides.
  slab(openEastBalcony?12.04:pavilionEnd,centralUpperRun,-3.84,-1.85,rise)
  slab(pavilionEnd,centralUpperRun,3.54,4.19,rise)
  for(const d of [-1.85,3.54]){
    g.quad([pavilionEnd,-.2,d],[centralUpperRun,rise-.11,d],[centralUpperRun,rise,d],
      [pavilionEnd,rise,d],granite)
    g.box((pavilionEnd+centralUpperRun)/2,rise+.9,d,centralUpperRun-pavilionEnd,.07,.07,0x535550)
    for(let s=pavilionEnd;s<centralUpperRun;s+=1.17)g.box(s,rise,d,.055,.96,.08,0x535550)
  }
  for(const d of [-3.88,4.09]){
    // The below-grade outer plinth physically closes the side sightline
    // under the glazing; distant street/sea remain visible outside it.
    const plinth=openEastBalcony&&d<0?2.83:-1.14
    g.quad([.05,plinth,d],[thresholdS-.02,plinth,d],[thresholdS-.02,rise-.035,d],
      [.05,rise-.035,d],granite)
    g.quad([pavilionEnd,-.2,d],[thresholdS+.02,rise-.03,d],[thresholdS+.02,rise+.35,d],
      [pavilionEnd,rise+.35,d],stone)
    for(let s=pavilionEnd;s<thresholdS-.03;s+=1.17){
      const b=Math.min(thresholdS,s+1.17)
      g.box(s,rise+.33,d,.082,2.32,.11,bronze)
      g.box((s+b)/2,rise+1.24,d,b-s,.084,.093,bronze)
      const glow=(s:number,y:number):Point=>centralUpperWorld([s,y,d])
      glazing.quad(glow(s,rise+.36),glow(b,rise+.36),glow(b,rise+2.55),glow(s,rise+2.55),0x83a1a7)
    }
  }
  slab(pavilionEnd,thresholdS+.055,-4.04,4.23,rise+2.62,0x524c44)
  for(let s=pavilionEnd+.45;s<thresholdS-.3;s+=2.03)
    for(const d of [-2.32,0,2.24])g.box(s,rise+2.55,d,.43,.045,1.07,0xf6eebf)
  // Back wall below the pavilion windows, with high glazing rather than a
  // painted street view. Upper part of the bank remains inside the shaft.
  const cap=9.28
  g.quad([cap,escalatorHeight(cap,centralUpperRun,rise)+2.7,-3.86],
    [cap,escalatorHeight(cap,centralUpperRun,rise)+2.7,4.09],[cap,rise+2.62,4.09],[cap,rise+2.62,-3.86],0x504843)
  for(const d of [-1.88,3.63]){
    const bottom=escalatorHeight(cap,centralUpperRun,rise)
    g.quad([0,-.17,d],[cap,bottom-.15,d],[cap,bottom+2.71,d],[0,2.71,d],0x887567)
  }
  // Replace the horizontal ceiling over the moving flight with an inclined
  // soffit; the handrail and head remain clear above each tread.
  const segments=18
  for(let i=0;i<segments;i++){
    const a=cap*i/segments,b=cap*(i+1)/segments
    const ya=escalatorHeight(a,centralUpperRun,rise)+2.72,yb=escalatorHeight(b,centralUpperRun,rise)+2.72
    g.quad([a,ya,-1.96],[b,yb,-1.96],[b,yb,3.72],[a,ya,3.72],0x716757)
  }

  // Disjoint ground plates. At rectangle joins, only perimeter edges get a
  // wall: this is a real corner in the room, not camera/path constraints.
  const lining=passageFinish(h,{stone:0xe9e5e0,walls:0xb09080,ceiling:0x938a7e,way:0xbeac84},2.83)
  const rooms=openEastBalcony?[...gallery,liftLobby]:gallery
  const gx=[...new Set([...rooms.flatMap(r=>[r[0],r[1]]),...sharedWestBalcony?[-317.14,-314.11]:[]])].sort((a,b)=>a-b)
  const gz=[...new Set(rooms.flatMap(r=>[r[2],r[3]]))].sort((a,b)=>a-b)
  const inGallery=(x:number,z:number)=>rooms.some(r=>inRect(r,x,z))
  for(let i=0;i<gx.length-1;i++)for(let j=0;j<gz.length-1;j++){
    const l=gx[i],r=gx[i+1],a=gz[j],b=gz[j+1],x=(l+r)/2,z=(a+b)/2
    if(!inGallery(x,z))continue
    lining.finish(passage([[l,a],[r,a]],[[l,b],[r,b]],galleryY,galleryY,{walls:[false,false],kind:'landing'}))
    const wall=(x0:number,z0:number,x1:number,z1:number)=>
      lining.wall([x0,z0],[x1,z1],galleryY,galleryY)
    if(!inGallery(l-.01,z))wall(l,a,l,b)
    if(!inGallery(r+.01,z)&&!(r===galleryMouth&&z>=-71.7&&z<=-68.96)&&
      !(openEastBalcony&&r===northBalconyA.x&&a>=northBalconyA.north&&b<=northBalconyA.south))wall(r,b,r,a)
    if(!inGallery(x,a-.01)&&a!==liftLobby[2]&&!(a===-76.05&&x>=-318.7&&x<=-312.55))wall(r,a,l,a)
    if(!inGallery(x,b+.01)&&!(sharedWestBalcony&&b===-72.6&&x>-317.14&&x< -314.11))wall(l,b,r,b)
  }

  const disposers=[lining.disposeWith(group),g.finish(group),h.finish(group),p.finish(group),glazing.finish(group)]
  const glassMaterial=(group.children.at(-1) as Mesh).material as MeshBasicMaterial
  glassMaterial.transparent=true
  glassMaterial.opacity=.31
  glassMaterial.depthWrite=false
  const probe=eastMeshProbe(group)
  // Copy the operator photo's long-name band and separate low-level
  // access markers. These are paint, so leave them out of the body index.
  if(typeof document!=='undefined'){
    const sign=(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void)=>{
      const canvas=document.createElement('canvas')
      canvas.width=w;canvas.height=h
      const c=canvas.getContext('2d')
      if(!c)return
      paint(c)
      const t=new CanvasTexture(canvas);t.colorSpace=SRGBColorSpace
      disposers.push(()=>t.dispose())
      return t
    }
    const names=sign(1024,64,c=>{
      c.fillStyle='#be2721';c.fillRect(0,0,1024,64)
      c.fillStyle='#f9f8ef';c.font='bold 34px sans-serif'
      c.fillText('M',13,45);c.font='italic 29px sans-serif'
      c.fillText('Rautatientori  /  Järnvägstorget',69,43)
      c.font='bold 34px sans-serif';c.fillText('M',568,45)
      c.font='italic 29px sans-serif';c.fillText('Central Railway Station',619,43)
    })
    if(names){
      const paint=new Batch(streetWorld,names)
      paint.quad([3.93,2.553,-.164],[-3.93,2.553,-.164],
        [-3.93,2.906,-.164],[3.93,2.906,-.164],0xffffff)
      disposers.push(paint.finish(group))
    }
    const exit=sign(512,80,c=>{
      c.fillStyle='#f6f1e7';c.fillRect(0,0,512,80)
      c.fillStyle='#c82422';c.fillRect(0,0,512,17)
      c.fillStyle='#17678b';c.fillRect(10,24,44,48)
      c.font='bold 32px sans-serif';c.fillStyle='#ffffff';c.fillText('↑',24,60)
      c.fillStyle='#24282a';c.font='bold 22px sans-serif';c.fillText('Ulos / Ut  A',70,52)
      c.font='19px sans-serif';c.fillText('Asema-aukio  /  Stationsplatsen',225,52)
    })
    if(exit){
      const paint=new Batch(centralUpperWorld,exit)
      paint.quad([-.25,2.03,-1.92],[-.25,2.03,3.55],[-.25,2.5,3.55],[-.25,2.5,-1.92],0xffffff)
      disposers.push(paint.finish(group))
      ;((group.children.at(-1) as Mesh).material as MeshBasicMaterial).side=FrontSide
    }
  }
  const contact:StationContact={
    floor(from,x,z){
      if(!centralUpperContains([x,from[1],z]))return
      const [s,,d]=centralUpperLocal([x,from[1],z])
      if(s>0&&s<centralUpperRun&&d>=-1.8&&d<1.8){
        if(Math.abs(Math.abs(d)-.9)>.52)return
        const y=centralUpperFoot[1]+escalatorHeight(s,centralUpperRun,rise)
        return Math.abs(y-from[1])<=.204?y:undefined
      }
      if(s>0&&s<centralUpperRun&&d<1.91&&d>=1.8)return
      if(openEastBalcony&&s>=9.28&&s<12.04&&d< -1.93&&d> -3.76&&Math.abs(from[1]-4.14)<.16&&z> -87.39)return
      if(openEastBalcony&&d< -1.93&&d> -3.76&&s>=11.98&&s<=12.48&&Math.abs(from[1]-4.14)<.16)return 4.14
      return probe.contact(from,x,z,(from,x,z)=>{
        if(openEastBalcony&&x>=northBalconyA.x&&x<=northBalconyA.x+.24&&
          z>=northBalconyA.north&&z<=northBalconyA.south&&Math.abs(from[1]-northBalconyA.y)<.20)
          return northBalconyA.y
      })
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      const [s,,d]=centralUpperLocal(p)
      if(s<=.5||s>=centralUpperRun-.55||Math.abs(Math.abs(d)-.9)>.52)return
      const v=escalatorSpeed(centralUpperRun,rise)*(d<0?-1:1)
      return {x:v*tx,z:v*tz}
    },
  }
  return {group,contact,renderedFloor:probe.renderedFloor,update(t:number){belt.update(t);group.updateMatrixWorld(true)},
    dispose(){disposers.forEach(f=>f());belt.dispose();group.removeFromParent();group.clear()}}
}
