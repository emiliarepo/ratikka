import {Group} from 'three'
import {SIZE,type Ground,type Tile} from '../../core/spatial.js'
import {crossedStreetPortal,type StreetPortal,type StreetThreshold} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {Batch,type Point} from '../stations/frame.js'
import type {SornainenNorthApron} from './north-apron.js'

type XZ=readonly [number,number]
type Strip=readonly [XZ,XZ,XZ,XZ]
type SourceRow=readonly [x:number,z:number,half:number,y:number]
const entry=[814.634,-1995.628] as const // n12045265830; OSM w31817122
const shortTop=[818.535,-1995.948] as const // w1300430622
const shortFoot=[832.047,-1997.197] as const // independent HMT p3 tie
const longTop=[805.905,-1994.870] as const
const longToe=[788.905,-1969.316] as const
const sourceHash='d8e95b7039aa8410138fac9fb2b2c1ab135b91b5bd4bde7e5ef3401eb0533522'
const ownTile='4_-11',owner='b763474'
const footWidth=2.40,body=.28
const head=2.79, bankAngle=Math.PI/6
const tileX=4*SIZE,tileZ=-11*SIZE
const equal=(a:ArrayLike<number>,b:ArrayLike<number>)=>a.length===b.length&&
  Array.prototype.every.call(a,(v:number,i:number)=>v===b[i])
const d=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const V=(a:XZ,b:XZ):XZ=>{
  const n=d(a,b)
  return [(b[0]-a[0])/n,(b[1]-a[1])/n]
}
const add=(a:XZ,b:XZ,t:number):XZ=>[a[0]+t*b[0],a[1]+t*b[1]]
const lerp=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const dot=(a:XZ,b:XZ)=>a[0]*b[0]+a[1]*b[1]
const sub=(a:XZ,b:XZ):XZ=>[a[0]-b[0],a[1]-b[1]]
const normal=(a:XZ):XZ=>[-a[1],a[0]]
const edge=(a:XZ,b:XZ,c:XZ)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const round=(v:number)=>v.toFixed(8)
const inPoly=(p:Strip,at:XZ)=>{
  const sides=p.map((a,i)=>edge(a,p[(i+1)%4],at))
  return sides.every(n=>n>=-1e-7)||sides.every(n=>n<=1e-7)
}
const outward = V(shortTop,entry)

/** Only one public A approach and one lower bank. Existing B lifts, C/D/E
 * and service shafts are not included. Treat the missing profile as a
 * fitted game section, not City survey. This factory changes no Stage or
 * catalog; a renderer must prove same original room/clock before use. */
/** Normalize only cross-engine rounding of this one reviewed aperture.
 * Validation happens before machining fitting/scene/contact geometry. */
export function canonicalSornainenSill(calculated:StreetThreshold,reviewed:StreetThreshold){
  const delta=calculated.point.map((v,i)=>v-reviewed.point[i])
  const yaw=calculated.outward-reviewed.outward
  if(![...calculated.point,calculated.outward,calculated.halfWidth,
       ...reviewed.point,reviewed.outward,reviewed.halfWidth].every(Number.isFinite)||
     Math.hypot(...delta)>1e-8||Math.abs(yaw)>1e-10||calculated.halfWidth!==reviewed.halfWidth)
    throw Error('Sörnäinen A physical sill drifted: '+JSON.stringify({calculated,reviewed,delta,yaw}))
  return reviewed
}
export async function createSornainenABank(apron:SornainenNorthApron,ground:Pick<Ground,'surface'>,original:Tile,reviewed?:StreetThreshold){
  if(original.key!==ownTile||apron.floorY!==-6||d(apron.stations[0],longToe)>.00001)return
  const outside=add(entry,outward,.70),pave=ground.surface(...outside)
  if(pave.blocked||pave.missing||!Number.isFinite(pave.y)||pave.y<19.6||pave.y>20.2)return
  const calculated:StreetThreshold={point:[entry[0],pave.y+.029,entry[1]],
    outward:Math.atan2(outward[0],-outward[1]),halfWidth:1.24}
  const threshold=reviewed?canonicalSornainenSill(calculated,reviewed):calculated
  const sky=threshold.point[1]
  // Use the modeled original platform level for the lower toe; estimate K1
  // by a 30 degree rated escalation envelope, without borrowing the old
  // displaced legacy hall. Flat comb/landings are separately modeled.
  const run=d(longTop,longToe), hall=apron.floorY+run*Math.tan(bankAngle)
  const measuredAxis=V(longTop,longToe)
  const fitted:SourceRow[]=[
    [...outside,1.24,pave.y],[...entry,1.24,sky],[...shortTop,2.04,sky],[...shortFoot,2.04,hall],
    [834.60,-1997.41,2.10,hall],[836.01,-1998.97,2.06,hall],
    [835.35,-2003.50,3.16,hall],[830.15,-2005.34,3.81,hall],
    [824.962,-2005.666,3.72,hall],[816.60,-2002.92,3.15,hall],[810.07,-2000.24,2.65,hall],
    [...add(longTop,measuredAxis,-1.72),footWidth,hall],[...longTop,footWidth,hall],
    [...longToe,footWidth,apron.floorY],
  ]
  const endOutside=add(outside,outward,.20)
  const points=fitted.map(([x,z])=>[x,z] as XZ)
  const at=(i:number)=>points[i]
  const miter=(i:number)=>{
    if(i===0)return normal(V(at(i),at(i+1)))
    if(i===points.length-1)return normal(measuredAxis)
    // Fix the comb normals to the actual fitted straight bank. Other
    // mitres meet on their exact shared line.
    if(i===2||i===3)return normal(V(shortTop,shortFoot))
    if(i>=11)return normal(measuredAxis)
    const a=V(at(i-1),at(i)),b=V(at(i),at(i+1))
    return normal(V([0,0],[a[0]+b[0],a[1]+b[1]]))
  }
  const sides=fitted.map((p,i)=>{
    // Weld the lower boundary to the donor’s exact cross section. A
    // slightly different tangent can otherwise leave a real walking slit.
    if(i===points.length-1)return apron.toeSection
    const v=miter(i)
    return {left:add(at(i),v,p[2]),right:add(at(i),v,-p[2])}
  })
  const strips=points.slice(1).map((p,i)=>{
    const a=sides[i],b=sides[i+1],step=i===2||i===12,len=d(at(i),p),y=fitted[i][3],rise=fitted[i+1][3]-y
    const s:Strip=[a.left,a.right,b.right,b.left]
    const axis=V(at(i),p),n=step?Math.round(Math.abs(rise)/.168):1
    return {poly:s,axis,len,y,rise,n,step,i}
  })
  if(strips.some(({poly})=>{
    const signs=poly.map((a,i)=>edge(a,poly[(i+1)%4],poly[(i+2)%4]))
    return !signs.every(v=>v>1e-6)&&!signs.every(v=>v< -1e-6)
  }))return
  const clipSpan=(a:number,b:number,half:number)=>{
    const dir=V(entry,shortTop),n=normal(dir),p=add(entry,dir,a),q=add(entry,dir,b)
    return [add(p,n,half),add(q,n,half),add(q,n,-half),add(p,n,-half)]
  }
  // This exact municipal shell combines A and the distant B volume. Cut
  // only the real west glass-door aperture and the part of the raw bottom
  // sheet that intercepts the ascending A geometry. Keep roof and four
  // long-side/end facets not in scope, plus all collision/tile data.
  const aperture=clipSpan(-.48,.52,1.24)
  const stairCut=clipSpan(d(entry,shortTop)-.095,d(entry,shortTop)+5.25,2.10)
  const meshCut={tile:ownTile,owner,sourceFaces:12,sourceSha256:sourceHash,
    faceIds:[4,5,8,9],prisms:[{vertices:aperture,y:[sky-.18,sky+2.51] as const},
      {vertices:stairCut,y:[19.63,19.87] as const}]}
  let tile:Tile
  try{tile=await cutStreetShell(original,meshCut)}catch{return}
  const sectionFraction=({poly:[a,b,c,d]}:typeof strips[number],p:XZ)=>{
    // Treads use the actual (occasionally skew) cross-sections. Projecting
    // onto the center line alone can select the adjacent real tread.
    const sign=Math.sign(edge(a,b,c))
    let lo=0,hi=1
    for(let i=0;i<18;i++){
      const t=(lo+hi)/2
      if(edge(lerp(a,d,t),lerp(b,c,t),p)*sign>0)lo=t
      else hi=t
    }
    return (lo+hi)*.5
  }
  const support=(s:typeof strips[number],p:XZ)=>{
    const t=sectionFraction(s,p)
    if(!s.step)return s.y+s.rise*t
    // Support and visible treads take the very same integer quantization.
    return s.y+s.rise*Math.floor(t*s.n+1e-8)/s.n
  }
  const projection=(s:typeof strips[number],p:XZ)=>dot(sub(p,at(s.i)),s.axis)
  const platform=(x:number,z:number,prior?:number)=>{
    const at2:XZ=[x,z]
    const rows=strips.filter(s=>inPoly(s.poly,at2)).map(s=>({s,y:support(s,at2)}))
    return prior===undefined?rows[0]:rows.sort((a,b)=>Math.abs(a.y-prior)-Math.abs(b.y-prior))[0]
  }
  const blockedRail=(x:number,z:number)=>{
    const s=strips[12],p:XZ=[x,z],u=projection(s,p)
    if(u<.42||u>s.len-.42)return false
    const v=dot(sub(p,at(12)),normal(s.axis))
    return Math.min(Math.abs(v-.79),Math.abs(v+.79))<body+.04
  }
  const upperStand=(x:number,z:number)=>{
    if(!platform(x,z)||blockedRail(x,z))return false
    for(const [a,b] of [[body,0],[-body,0],[0,body],[0,-body]]) {
      const p:XZ=[x+a,z+b]
      if(platform(...p)||apron.canStand(...p))continue
      const along=dot(sub(p,outside),outward),v=dot(sub(p,outside),normal(outward))
      if(along>=0&&along<=.34&&Math.abs(v)<.98)continue
      return false
    }
    return true
  }
  const lower=(at:Point)=>apron.contains(at)
  const upper=(at:Point)=>upperStand(at[0],at[2])&&
    Math.abs((platform(at[0],at[2],at[1])?.y??Infinity)-at[1])<=.192
  const nearToe=(at:Point)=>Math.abs(at[1]-apron.floorY)<.19&&d([at[0],at[2]],longToe)<2.75
  const floor:StationContact['floor']=(from,x,z)=>{
    if(![...from,x,z].every(Number.isFinite)||Math.hypot(x-from[0],z-from[2])>.227)return
    const raw=platform(x,z,from[1])
    if(raw&&upperStand(x,z)&&(upper(from)||lower(from)&&nearToe(from))&&Math.abs(raw.y-from[1])<=.190)
      return raw.y
    const overIsland=apron.contact.floor(from,x,z)
    if(overIsland!==undefined)return overIsland
    if(upper(from)&&nearToe(from)&&apron.canStand(x,z)&&Math.abs(from[1]-apron.floorY)<=.19)return apron.floorY
  }
  const contact:StationContact={floor,
    obstructed(a,b){
      const expected=floor(a,b[0],b[2])
      if(expected===undefined||Math.abs(expected-b[1])>.028)return true
      if(lower(b)&&!(upper(a)&&nearToe(a)))return apron.contact.obstructed(a,b)
      for(const t of [.25,.5,.75]){
        const p=lerp([a[0],a[2]],[b[0],b[2]],t)
        if(!upperStand(...p)&&!apron.canStand(...p))return true
      }
      return false
    },
    carry(at){
      if(!upper(at))return
      const s=strips[12],point:XZ=[at[0],at[2]],u=projection(s,point)
      if(!inPoly(s.poly,point)||u<.48||u>s.len-.51)return
      const v=dot(sub(point,at2(s.i)),normal(s.axis))
      const direction=v>-.79?.45:-.45
      return {x:s.axis[0]*direction,z:s.axis[1]*direction}
    },
    ownsFloor:p=>upper(p)||lower(p),canSave:()=>false,
  }
  function at2(i:number){return points[i]}
  const group=new Group()
  group.name='Sörnäinen · A vestibule, fitted K1 and real shared bank'
  const art=new Batch(p=>p)
  const pos=(p:XZ,y:number):Point=>[p[0],y,p[1]]
  const ink=0x3b3d40,concrete=0x7b7468,tiles=0xafaaa0,steel=0x7b8587,brass=0xdba524,glass=0x617266,light=0xfff7d9
  const flat=(a:XZ,b:XZ,c:XZ,d:XZ,y:number,color:number,ints?:number[])=>
    art.quad(pos(a,y),pos(b,y),pos(c,y),pos(d,y),color,ints)
  for(const s of strips){
    const {poly:[a,b,c,d],rise,y,n,axis,len,i}=s
    const sample=(t:number,w:number)=>lerp(lerp(a,d,t),lerp(b,c,t),w)
    const ramps=(a:XZ,b:XZ,c:XZ,d:XZ,h:number,k:number,color:number)=>
      art.quad(pos(a,h),pos(b,h),pos(c,k),pos(d,k),color)
    if(!s.step)ramps(a,b,c,d,y,y+rise,i===0?0x8d8981:tiles)
    for(let j=0;s.step&&j<n;j++){
      const t=j/n,u=(j+1)/n,h=y+t*rise,g=y+u*rise
      flat(sample(t,0),sample(t,1),sample(u,1),sample(u,0),h,steel,[.67,.88,.99,.81])
      const edgeIp=Math.min(u,t+.045/len)
      flat(sample(t,0),sample(t,1),sample(edgeIp,1),sample(edgeIp,0),h+.003,brass)
      art.quad(pos(sample(u,1),h),pos(sample(u,0),h),pos(sample(u,0),g),pos(sample(u,1),g),ink)
    }
    if(i>0)ramps(a,b,c,d,y+head,y+rise+head,concrete)
    if(i>0)for(const v of [0,1]){
      const p=sample(0,v),q=sample(1,v)
      art.quad(pos(p,y),pos(q,y+rise),pos(q,y+rise+head),pos(p,y+head),i===1?glass:i===12?ink:concrete,
        [.7,.77,.92,.84])
    }
    if(i===12)for(const w of [.335,.665]){
      const p=sample(0,w),q=sample(1,w),r=sample(0,w-.008),t=sample(1,w-.008)
      art.quad(pos(p,y+.05),pos(q,y+rise+.05),pos(q,y+rise+.93),pos(p,y+.93),glass)
      ramps(p,r,t,q,y+.93,y+rise+.93,steel)
    }
    if(i>0)for(let v=.7;v<len-.2;v+=3.55){
      const a=v/len,b=Math.min(1,(v+.55)/len)
      ramps(sample(a,.24),sample(a,.76),sample(b,.76),sample(b,.24),
        y+rise*a+head-.037,y+rise*b+head-.037,light)
    }
  }
  const dispose=art.finish(group)
  const t0=add(entry,V(entry,shortTop),d(entry,shortTop)-.095),axa=V(entry,shortTop),sideAxis=normal(axa)
  const shader=`{
    vec2 sorA=worldPos.xz-vec2(${round(t0[0])},${round(t0[1])});
    float su=dot(sorA,vec2(${round(axa[0])},${round(axa[1])}));
    float sv=dot(sorA,vec2(${round(sideAxis[0])},${round(sideAxis[1])}));
    float sy=${round(sky)}+(${round(hall-sky)})*clamp((su-.095)/${round(d(shortTop,shortFoot))},0.,1.);
    if(su>=0.&&su<5.345&&abs(sv)<1.99&&
       worldPos.y>sy-.19&&worldPos.y<sy+${round(head-.02)})discard;
  }`
  const nearTerrainFragment=(x:number,z:number,size:number)=>x===tileX&&z===tileZ&&size===SIZE?shader:''
  function free(){group.removeFromParent();dispose()}
  function privatePortal(surfaceKey:string):StreetPortal|undefined {
    if(surfaceKey!=='8-0'&&surfaceKey!=='8-1')return
    return Object.freeze({entrance:'n12045265830',station:'1000106',label:'A',
      surfaceKey,streetName:'Vaasanpuistikko',roomName:'Fitted Sörnäinen A and common hall',
      streetStart:[endOutside[0],pave.y,endOutside[1]] as Point,streetStartBearing:threshold.outward+Math.PI,
      group,threshold,contact,contains:contact.ownsFloor!,pavementApron:.60,facadeHalfWidth:1.26,
      nearTerrainFragment,terrainCut:()=>'',update(){},dispose:free,
      async fitTile(input:Tile){
        if(input.key!==ownTile)return input
        if(input===original||input===tile)return tile
        // City may hydrate the checked source again. Bind its exact terrain
        // plus this original owner, not the object pointer; never stomp a
        // pre-existing change to this pavilion or unrelated tile owners.
        if(input.version!==original.version||input.factor!==original.factor||input.dim!==original.dim||
          input.x!==original.x||input.z!==original.z||
          !equal(input.h,original.h)||!equal(input.ground,original.ground)||!equal(input.blocked,original.blocked)||
          input.buildings.find(b=>b.id===owner)?.renderTri!==undefined)
          throw Error('Sörnäinen A requires the bound original pavilion tile')
        return cutStreetShell(input,meshCut)
      }})
  }
  return Object.freeze({group,apron,threshold,contact,contains:contact.ownsFloor!,tile,privatePortal,
    crossed:(a:Point,b:Point,inbound:boolean)=>crossedStreetPortal(threshold,a,b,inbound),
    nearTerrainFragment,dispose:free,anchor:{outside,endOutside,entry,shortTop,shortFoot,longTop,longToe},
    hall,stairFit:strips,wallHalf:1.24,head,points,landings:fitted,outerFloor:pave.y,
    floorAt:(x:number,z:number)=>platform(x,z)?.y,
    maxRiser:Math.max(...strips.filter(a=>a.step).map(a=>Math.abs(a.rise)/a.n))})
}
