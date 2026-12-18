import {publicPlan,publicDoors,publicLifts,outside} from './public-plan.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {stationName} from '../stations/wayfinding.js'
import {Texture,CanvasTexture,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {finishes} from '../stations/finishes.js'
import {galleryCells} from './cells.js'
import {mitredSections,tapiolaId,tapiolaPlan,type TapiolaProfile} from './layout.js'
import {tapiolaPlatform} from './platform.js'
import {sammonsilta} from './sammonsilta.js'
import {isTapiolaH,upperHRoute,lowerHRoute} from './h-route.js'
import {helmakujaFront,helmakujaLift,helmakujaEastThreshold} from './h-architecture.js'

const nativeHRooms=new WeakMap<object,{station:Station;group:Group}>()
export function exactNativeTapiolaRoom(source:object|undefined,station:Station){
  const owned=source&&nativeHRooms.get(source)
  return owned?.station===station&&owned.group.children.length?owned.group:undefined
}

const white=0xe6e1d8, steel=0x9ea5a8, ink=0x2d3237
const daylight=[1.57,1.57,1.57,1.57]
const LERP=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const magnitude=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const yPlus=([x,y,z]:Point,d:number):Point=>[x,y+d,z]

function printSigns(){
  if(typeof document==='undefined')return new Texture()
  const c=document.createElement('canvas')
  c.width=1024;c.height=768
  const p=c.getContext('2d')!
  function rect(x:number,y:number,w:number,h:number,c:string){p.fillStyle=c;p.fillRect(x,y,w,h)}
  function write(s:string,x:number,y:number,h:number,w:number,c:string){
    p.fillStyle=c; p.font='bold '+h+'px Arial'; p.fillText(s,x,y,w)
  }
  for(const [i,t] of [
    ['AINOA · Heikintori','Laiturit / Plattformar 1–7'],
    ['Itätuulenkuja · Helmakuja','Laiturit / Plattformar 10–11'],
    ['Tapiola · Hagalund','Metron laituritaso / Metroplattformen'],
    ['Tapiola','Hagalund'],
  ].entries()){
    const y=i*192
    rect(0,y,1024,87,'#df3419')
    if(i===3){
      stationName(p,y,192,t[0],t[1])
      continue
    }
    write('Tapiola  Hagalund',27,y+62,58,965,'#fff')
    rect(0,y+87,1024,105,'#f8f6f1')
    rect(0,y+87,94,105,'#076ba8')
    write(i===0?'←':i===1?'→':'M',12,y+168,73,71,'#fff')
    write(t[0],116,y+134,47,901,'#19282c')
    write(t[1],116,y+177,33,900,'#19282c')
  }
  const map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

export function createTapiola(station:Station,quality:'light'|'high',profile:TapiolaProfile,nativeDepth=false,connectPublic=nativeDepth){
  if(station.id!==tapiolaId||station.platform[0]?.[1]!==profile.platform)throw Error('Missing matching Tapiola berth')
  const activeH=isTapiolaH(station),publicRoom=nativeDepth&&activeH&&connectPublic
  const plan=publicRoom?publicPlan():{...tapiolaPlan(profile),openings:[]}
  if(activeH&&!publicRoom){
    plan.rooms.push(
      {id:'helmakujaEntrance',kind:'vestibule',waypoints:[...upperHRoute],half:1.52,source:[737205992,672296134]},
      {id:'helmakujaLiftL',kind:'landing',waypoints:lowerHRoute.slice(0,7),half:1.48,source:[474426729]},
    )
  }
  const {cells,boundary,walkable,cut}=galleryCells(plan.rooms,plan.openings)
  const group=new Group(),maps=typeof document==='undefined'?
    {floor:new Texture(),stone:new Texture(),tactile:new Texture()}:finishes(),labels=printSigns()
  const frame=stationFrame(station), plain=new Batch(p=>p),glass=new Batch(p=>p),name=new Batch(p=>p,labels)
  const deck=new Batch(frame.world),floor=new Batch(frame.world,maps.floor),studs=new Batch(frame.world,maps.tactile)
  const terrazzo=new Batch(p=>p,maps.stone)
  const trim=new Batch(frame.world,labels),high=quality==='high'
  const obstacles=tapiolaPlatform(station,high,deck,floor,trim,studs,nativeDepth?plan.banks:[],publicRoom)

  function sign(a:Point,b:Point,height:number,row:number){
    const v=1-(row+1)/4
    name.quad(a,b,yPlus(b,height),yPlus(a,height),0xffffff,daylight,1,.245,v+.0025)
  }
  function facingBox(a:Point,b:Point,low:number,high:number,c:number,lit=false){
    plain.quad(yPlus(a,low),yPlus(b,low),yPlus(b,high),yPlus(a,high),c,lit?daylight:undefined)
  }
  function strip(a:Point,b:Point,half:number,c:number,at:number,batch=plain){
    const [[l,p],[r,q]]=mitredSections([yPlus(a,at),yPlus(b,at)],half)
    batch.quad(l,r,q,p,c)
  }
  function cap(polygon:Point[],height:number,c:number,batch=plain){
    for(let i=1;i<polygon.length-1;i++){
      const a=yPlus(polygon[0],height), b=yPlus(polygon[i],height),d=yPlus(polygon[i+1],height)
      batch.quad(a,b,d,d,c,undefined,magnitude(a,b)*.72,magnitude(b,d)*.72)
    }
  }

  const directions=concourseSigns(plain,'Tapiola','Hagalund')
  if(publicRoom){
    for(const {threshold,label,name} of publicDoors){
      if(label==='H')continue
      const {point:[,y],outward}=threshold,[x,,z]=outside(threshold,-2)
      const [fi,sv]=name.split(' · ')
      directions.hanging([x,z],[Math.sin(outward),-Math.cos(outward)],y,2.96,
        [label,fi,sv,'↑'],'platform',3.47)
    }
    for(const {cx,cz,levels,upperSide,yaw,destinations} of publicLifts){
      levels.forEach((y,i)=>{
        const k=i===0?upperSide:-upperSide,s=Math.sin(yaw)*k,c=Math.cos(yaw)*k
        directions.face([cx+s*1.35,cz+c*1.35],[-s,-c],y+2.42,1.94,.34,
          ['↕',destinations[1-i],'Hissi · Hiss','↑'])
      })
    }
    for(const {id,high:[x,y,z],low:[a,,b],kind} of plan.banks){
      const length=Math.hypot(x-a,z-b),u=(x-a)/length,v=(z-b)/length
      const west=id.startsWith('west')
      const way=kind==='platform'?(west?['A–D','Heikintori','Heikstorget']:['E–I','Itätuulenkuja','Östanvindsgränden']):
        id==='eastUpper'?['G H','Laiturit 10–11','Plattformar 10–11']:
        id==='Sammon'?['B','Sammonsilta','Sampobron']:
        id==='Tuulikki'?['C D','Länsituuli','Västanvinden']:
        id==='AINOA south'?['F I','Merituulentori','Havsvindstorget']:['A B','Laiturit 1–7','Plattformar 1–7']
      directions.hanging([x+u*.36,z+v*.36],[u,v],y,3.04,[way[0],way[1],way[2],'↑'],'platform',3.44)
    }
    for(const x of [-7915,-7887,-7859]){
      const z=-565.249-(x+7946.562)*.26578
      directions.hanging([x,z],[.966,-.257],profile.hall,3.2,
        ['E–I','Itätuulenkuja','Östanvindsgränden','↑'],['A–D','Heikintori','Heikstorget','↑'],3.13)
    }
  }
  for(const {room,cover} of cells){
    const hub=room.kind==='east'||room.kind==='west'
    const warm=room.kind==='terminal'
    const ceiling=room.kind==='overlook'?3.13:3.47
    for(const poly of cover){
      cap(poly,0,warm?0xe9e0d1:0xf7f6f0,terrazzo)
      // The mezzanine has a dark metal soffit over the platform, not the
      // visible underside of its top terrazzo. Offset a physical slab.
      if(room.kind==='overlook' || hub)cap(poly,-.128,0x353b42)
      cap(poly,ceiling,room.id==='helmakujaEntrance'?0x343330:hub?0x34383b:warm?0x535759:0x71777b)
    }
  }

  const portals=plan.banks.flatMap(b=>[
    {p:b.low,b:b.high,w:b.lanes===3?2.54:1.75}, {p:b.high,b:b.low,w:b.lanes===3?2.54:1.75},
  ])
  if(publicRoom){
    for(const {threshold,label} of publicDoors)if(label!=='H')
      portals.push({p:threshold.point,b:outside(threshold,-1),w:threshold.halfWidth})
  }
  if(activeH){
    portals.push({p:upperHRoute[0],b:upperHRoute[1],w:1.04},
      {p:upperHRoute.at(-1)!,b:upperHRoute.at(-2)!,w:1.0},
      {p:lowerHRoute[0],b:lowerHRoute[1],w:1.0})
  }
  for(const {room,a,b} of boundary){
    const length=magnitude(a,b)
    if(length<.01)continue
    const vertical=room.kind==='overlook'?3.13:3.47
    const y=a[1]
    // Gallery cells wind counterclockwise in projected XZ. The long
    // +X boundary faces the platform opening, not the back of the tunnel.
    const isGlazed=room.kind==='overlook'&&b[0]-a[0]>Math.abs(b[2]-a[2])||publicRoom&&y>7.5&&length>1.3
    const toPortal=portals.filter(o=>o.p[1]===y).find(({p,b:q})=>{
      const interval=(p[0]-a[0])*(b[0]-a[0])+(p[2]-a[2])*(b[2]-a[2])
      const f=interval/(length*length)
      const distance=magnitude(p,LERP(a,b,f))
      const axial=Math.abs((q[0]-p[0])*(b[0]-a[0])+(q[2]-p[2])*(b[2]-a[2]))/(length*magnitude(p,q))
      return f>=-3/length&&f<=1+3/length&&distance<.58&&axial<.35
    })
    if(toPortal){
      // Door openings are *removed* from the wall, not drawn as closed
      // silhouettes above a collision path.
      const f=((toPortal.p[0]-a[0])*(b[0]-a[0])+(toPortal.p[2]-a[2])*(b[2]-a[2]))/(length*length)
      const l=LERP(a,b,Math.max(0,Math.min(1,f-toPortal.w/length))),r=LERP(a,b,Math.max(0,Math.min(1,f+toPortal.w/length)))
      for(const [x,z] of [[a,l],[r,b]])if(magnitude(x,z)>.01)facingBox(x,z,0,vertical,white)
      continue
    }
    const bays=Math.max(1,Math.ceil(length/1.53))
    for(let i=0;i<bays;i++){
      const q=LERP(a,b,i/bays),r=LERP(a,b,(i+1)/bays)
      facingBox(q,r,0,.115,ink)
      if(isGlazed){
        // Physical handrail/low edge and see-through safety glazing.
        glass.quad(yPlus(q,.12),yPlus(r,.12),yPlus(r,2.65),yPlus(q,2.65),0xa7c3c1)
        facingBox(q,r,1.08,1.125,steel)
        facingBox(q,r,2.64,vertical,ink)
        plain.box(q[0],q[1]+.09,q[2],.062,2.55,.062,steel)
      }else{
        facingBox(q,r,.115,vertical,room.id==='helmakujaEntrance'?0xb1aaa0:room.id==='helmakujaLiftL'?0xc2c3bd:white)
        const f=LERP(q,r,.995)
        facingBox(f,r,.121,vertical,0xbbbdba)
        if(room.kind==='terminal'){
          const u=LERP(q,r,.026),v=LERP(q,r,.97)
          const out=[(r[2]-q[2])*.017, -(r[0]-q[0])*.017]
          u[0]-=out[0];u[2]-=out[1];v[0]-=out[0];v[2]-=out[1]
          facingBox(u,v,.38,2.54,i%3===0?0x517773:0x8caaa8)
          facingBox(u,v,1.307,1.35,steel)
        }
      }
    }
  }
  for(const r of plan.rooms){
    const a=r.waypoints[0], b=r.waypoints.at(-1)!
    for(let i=1;i<r.waypoints.length;i++){
      const l=r.waypoints[i-1],q=r.waypoints[i],span=magnitude(l,q)
      if(r.kind==='east'||r.kind==='west'||r.kind==='terminal'||publicRoom&&l[1]>=1){
        const tx=(q[0]-l[0])/span,tz=(q[2]-l[2])/span
        const n=Math.ceil(r.half/(high?.16:.26))
        for(let k=-n;k<=n;k++){
          const d=k*r.half* .95/n
          const a:Point=[l[0]-tz*d,l[1],l[2]+tx*d],b:Point=[q[0]-tz*d,q[1],q[2]+tx*d]
          // Dark metal slats, with narrow illuminated linear fixtures.
          if(walkable(a)&&walkable(b)&&!cut(LERP(a,b,.5))){
            strip(a,b,.014,0x404446,3.456)
            if(k===Math.round(n*.65)||k===-Math.round(n*.65))strip(a,b,.034,0xfffcf1,3.44)
          }
        }
      }
      for(let d=1.5;d<span-.21;d+=3.8){
        const p=LERP(l,q,d/span)
        if(cut(p))continue
        const U=r.kind==='overlook'?3.082:3.412
        const dx=(q[0]-l[0])/span,dz=(q[2]-l[2])/span
        const a:Point=[p[0]-dz*r.half*.83,p[1],p[2]+dx*r.half*.83]
        const b:Point=[p[0]+dz*r.half*.83,p[1],p[2]-dx*r.half*.83]
        const [[u,v],[w,m]]=mitredSections([yPlus(a,U),yPlus(b,U)],.049)
        plain.quad(u,v,m,w,0xf5eddc,daylight)
      }
    }
    if(r.kind==='east'||r.kind==='west'||r.kind==='terminal'){
      const l=r.waypoints[0],q=r.waypoints[1]
      const f=Math.min(.65,2.1/magnitude(l,q)),p=LERP(l,q,f)
      const span=magnitude(l,q), ux=-(q[2]-l[2])/span, uz=(q[0]-l[0])/span
      if(r.kind==='east'||r.kind==='west'){
        // Fare posts at the edge, with stainless guardrails and recessed
        // enamel/glazed wall returns to make the route readable. A later
        // integration must wire these positions into player collision.
        const s=p[0],z=p[2]
        for(const k of [-1,1]){
          const a=s+ux*2.35*k,d=z+uz*2.35*k
          plain.box(a,p[1]+.016,d,.14,.037,.14,ink)
          plain.box(a,p[1]+.055,d,.076,1.13,.076,steel)
          plain.box(a,p[1]+1.184,d,.163,.189,.154,0x1265a3)
        }
        strip([s+ux*2.66,p[1],z+uz*2.66],[s-ux*2.66,p[1],z-uz*2.66],.046,0xd19332,.008)
        for(const k of [-1,1]){
          const l:Point=[s+ux*2.54*k,p[1],z+uz*2.54*k],r:Point=[s+ux*3.1*k,p[1],z+uz*3.1*k]
          glass.quad(yPlus(l,.125),yPlus(r,.125),yPlus(r,1.08),yPlus(l,1.08),0x6c9eac)
          facingBox(l,r,1.08,1.124,steel)
        }
      }
      const side=r.kind==='west'||r.id==='terminalWest'?0:1
      const s:Point=[p[0]+ux*1.89,p[1],p[2]+uz*1.89]
      const t:Point=[p[0]-ux*1.89,p[1],p[2]-uz*1.89]
      facingBox(s,t,2.74,3.257,ink)
      sign(yPlus(s,2.76),yPlus(t,2.76),.458,side)
      const d=(b[0]-a[0])*.0004,c=(b[2]-a[2])*.0004
      sign([t[0]+d,p[1]+2.76,t[2]+c],[s[0]+d,p[1]+2.76,s[2]+c],.458,side===0?1:0)
      for(const i of [-1,1])plain.box(p[0]+ux*1.27*i,p[1]+3.244,p[2]+uz*1.27*i,.047,.231,.047,ink)
    }
  }

  const escalators=plan.banks.map(b=>{
    const run=magnitude(b.low,b.high),rise=b.high[1]-b.low[1],w=b.lanes===3?5.25:3.6
    const model=createEscalator({run,rise,width:w,lanes:b.lanes,quality})
    // Shared three-lane hardware is centred on its inner aisle,
    // with an extra positive-side lane. Centre its outer footprint on
    // this fixture's traced bank axis so the casing doesn't cut a tread.
    const inset=b.lanes===3?w/(2*b.lanes):0
    model.group.position.set(
      b.low[0]+inset*(b.high[2]-b.low[2])/run,b.low[1],
      b.low[2]-inset*(b.high[0]-b.low[0])/run
    )
    model.group.rotation.y=Math.PI/2-Math.atan2(b.high[0]-b.low[0],b.low[2]-b.high[2])
    group.add(model.group)
    const n=Math.ceil(run/.5),upper=b.kind==='upper'
    const sides=mitredSections([b.low,b.high],w/2+.065)
    for(let i=0;i<n;i++){
      const a=i/n,e=(i+1)/n
      const left=LERP(sides[0][0],sides[1][0],a),right=LERP(sides[0][1],sides[1][1],a)
      const u=LERP(sides[0][0],sides[1][0],e),v=LERP(sides[0][1],sides[1][1],e)
      left[1]=right[1]=b.low[1]+escalatorHeight(a*run,run,rise)
      u[1]=v[1]=b.low[1]+escalatorHeight(e*run,run,rise)
      for(const [l,r] of [[left,u],[right,v]]){
        plain.quad(yPlus(l,-.35),yPlus(r,-.35),yPlus(r,upper?3.46:1.07),
          yPlus(l,upper?3.46:1.07),upper?0x5c6268:0xb8c3c3,[.33,.46,.88,.84])
        plain.quad(yPlus(l,.92),yPlus(r,.92),yPlus(r,1.01),yPlus(l,1.01),0xeaeae1,daylight)
      }
      plain.quad(yPlus(left,-.34),yPlus(right,-.34),yPlus(v,-.34),yPlus(u,-.34),ink)
      if(upper)plain.quad(yPlus(left,3.47),yPlus(right,3.47),yPlus(v,3.47),yPlus(u,3.47),0x6a6e71)
    }
    return model
  })

  const bPath=plan.ledges.find(l=>l.label==='B')?.path
  const westDoor=bPath?sammonsilta(bPath[1],bPath[2]):undefined
  if(westDoor)group.add(westDoor.group)
  const HFront=activeH?helmakujaFront():undefined,lift=activeH&&!publicRoom?helmakujaLift():undefined
  const HGlass=activeH?helmakujaEastThreshold():undefined
  if(HFront&&HGlass)group.add(HFront.group,HGlass.group)
  if(lift)group.add(lift.group)
  // Level 1/2 proof pieces. A model does not make these a gameplay link.
  for(const link of plan.ledges){
    if(activeH&&link.label==='H')continue
    for(let i=1;i<link.path.length;i++){
      const a=link.path[i-1],b=link.path[i]
      // The visually modelled B room owns its top floor (also y=0). A
      // shallow lower backing makes joined geometry without z-fighting.
      strip(a,b,1.55,0xa7aaa7,link.label==='B'?-.042:0)
      for(const s of [-1,1]){
        const section=mitredSections([a,b],1.53), d=s<0?0:1
        const l=section[0][d],r=section[1][d]
        glass.quad(yPlus(l,.04),yPlus(r,.04),yPlus(r,1.19),yPlus(l,1.19),0x86b9b5)
        facingBox(l,r,1.177,1.239,steel)
      }
    }
  }
  const release=[plain,deck,floor,studs,name,trim,terrazzo].map(batch=>batch.finish(group))
  const slab=group.children.at(-1)
  if(slab instanceof Mesh){
    // Floor clips are independent polygons. Project one world-space UV
    // field across every cut so no giant triangular joins in terrazzo.
    const pos=slab.geometry.getAttribute('position'),uv=[]
    for(let i=0;i<pos.count;i++)uv.push((pos.getX(i)+7948)*.72,(pos.getZ(i)+570)*.72)
    slab.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  }
  release.push(directions.finish(group),glass.finish(group))
  const mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial){
    mesh.material.opacity=.19;mesh.material.transparent=true;mesh.material.depthWrite=false
    mesh.renderOrder=3
  }
  const result={group,plan,walkable,obstacles,moveLift:lift?.move,update(t:number){for(const b of escalators)b.update(t)},
    dispose(){HFront?.dispose();HGlass?.dispose();lift?.dispose();westDoor?.dispose();for(const b of escalators)b.dispose(); for(const f of release)f(); for(const t of Object.values(maps))t.dispose()
      nativeHRooms.delete(result);labels.dispose();group.clear()}}
  if(nativeDepth&&activeH)nativeHRooms.set(result,{station,group})
  return result
}
