import {publicPlan,publicDoors,publicLifts,outside} from './public-plan.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {board,printSigns} from './boards.js'
import {Texture,Group} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'
import {liftSurrounds,vestibules} from './landings.js'
import {galleryLights,gallerySide,galleryEdge} from './gallery.js'
import {finishes,paint} from '../stations/finishes.js'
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
  const deck=new Batch(frame.world),floor=new Batch(frame.world,maps.floor,undefined,([x,,z])=>[x/7.2,z/7.2]),studs=new Batch(frame.world,maps.tactile)
  const terrazzo=new Batch(p=>p,maps.floor,undefined,([x,,z])=>[(x+7948)*.21,(z+570)*.21])
  const ceilingMap=typeof document==='undefined'?new Texture():paint(128,128,c=>{
    c.fillStyle='#414243';c.fillRect(0,0,128,128)
    c.fillStyle='#212226'
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)c.fillRect(i*8,j*8,7,7)
  })
  const ceilingGrid=new Batch(p=>p,ceilingMap,undefined,([x,,z])=>[x-.26578*z,z+.26578*x])
  const rock=new Batch(p=>p,maps.stone)
  const screenMap=typeof document==='undefined'?new Texture():paint(128,128,c=>{
    c.fillStyle='#cecfc9';c.fillRect(0,0,128,128)
    c.beginPath();c.arc(64,64,39,0,Math.PI*2);c.fillStyle='#647571';c.fill()
    c.beginPath();c.arc(64,69,34,0,Math.PI*2);c.fillStyle='#465343';c.fill()
  })
  const screen=new Batch(p=>p,screenMap)
  const trim=new Batch(frame.world,labels),high=quality==='high'
  const obstacles=tapiolaPlatform(station,high,deck,floor,trim,studs,nativeDepth?plan.banks:[],publicRoom)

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
    liftSurrounds(plain,name)
    vestibules(plain,glass)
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
      cap(poly,0,warm?0xd4cfc7:0xd9d8d1,terrazzo)
      // The mezzanine has a dark metal soffit over the platform, not the
      // visible underside of its top terrazzo. Offset a physical slab.
      if(room.kind==='overlook' || hub)cap(poly,-.128,0x353b42)
      cap(poly,ceiling,0xffffff,ceilingGrid)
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
    if(room.kind==='overlook'){gallerySide(plain,rock,glass,a,b);continue}
    const vertical=3.47
    const y=a[1]
    const isGlazed=publicRoom&&y>7.5&&length>1.3&&room.id!=='helmakujaEntrance'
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
      const {p,length:span}=galleryEdge(q,r)
      if(isGlazed){
        if(room.id==='B'){
          screen.quad(p(0,.1,-.078),p(span,.1,-.078),p(span,2.669,-.078),p(0,2.669,-.078),
            0xf7f9ef,[.44,.52,.97,.99],Math.round(span/.306),9)
        }
        glass.quad(yPlus(q,.12),yPlus(r,.12),yPlus(r,2.65),yPlus(q,2.65),0xa7c3c1)
        facingBox(q,r,1.08,1.125,steel)
        facingBox(q,r,2.64,vertical,ink)
        plain.box(q[0],q[1]+.09,q[2],.062,2.55,.062,steel)
      }else{
        const front=room.id==='helmakujaEntrance',end=span*.991
        const hue=front?0xe1ded6:0xf0f0ed
        const panel=(low:number,top:number,l:number,h:number)=>
          plain.quad(p(0,low),p(end,low),p(end,top),p(0,top),hue,[l*.91,l,h,h*.91])
        panel(.115,.267,.47,.77)
        panel(.267,2.85,.77,.71)
        panel(2.85,vertical,.71,1.34)
        plain.quad(p(end,.115),p(span,.115),p(span,vertical),p(end,vertical),0xaba9a4)
        if((room.kind==='terminal'||room.id.startsWith('bus '))&&span>.85){
          const tint=i%3===0?0x577577:0x769797
          plain.quad(p(.016,.14,.02),p(end,.14,.02),p(end,2.69,.02),p(.016,2.69,.02),tint,[.36,.51,.86,.92])
          for(const h of [.14,1.112,2.656])plain.quad(p(0,h,.031),p(end,h,.031),
            p(end,h+.033,.031),p(0,h+.033,.031),steel)
          glass.quad(p(.123,.14,.027),p(.312,.14,.027),p(end,2.69,.027),p(end-.19,2.69,.027),0xc7d4da)
        }
        if((room.id==='G'||room.id==='helmakujaEntrance'||room.kind==='east'||room.kind==='west')&&
           length>2.51&&i===Math.floor(bays/2)){
          const l=span*.5-.416,h=span*.5+.416
          plain.quad(p(l-.037,.69,.031),p(h+.037,.69,.031),p(h+.037,2.071,.031),p(l-.037,2.071,.031),ink)
          board(name,p(l,.73,.041),p(h,.73,.041),1.301,'guide')
        }
      }
    }
  }
  for(const r of plan.rooms){
    if(r.kind==='overlook'){galleryLights(plain,r);continue}

    for(let i=1;i<r.waypoints.length;i++){
      const l=r.waypoints[i-1],q=r.waypoints[i],span=magnitude(l,q)
      if(r.kind==='east'&&span>12)strip(l,q,.19,0xf5f2ea,.012)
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
        const U=3.412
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
      const west=r.kind==='west'||r.id==='terminalWest'
      for(const k of [-1,1]){
        const face=(offset:number,d:number):Point=>[p[0]+uz*d+ux*offset,p[1],p[2]-ux*d+uz*offset]
        facingBox(face(-1.89,k*.047),face(1.89,k*.047),2.74,3.257,ink)
        board(name,yPlus(face(-k*1.82,-k*.063),2.76),yPlus(face(k*1.82,-k*.063),2.76),.458,
          (k>0)===west?'west':'east')
        plain.box(p[0]+ux*1.27*k,p[1]+3.244,p[2]+uz*1.27*k,.047,.231,.047,ink)
      }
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
    const tx=(b.high[0]-b.low[0])/run,tz=(b.high[2]-b.low[2])/run
    const bankPoint=(s:number,h:number,d:number):Point=>[
      b.low[0]+tx*s-tz*d,b.low[1]+escalatorHeight(s,run,rise)+h,b.low[2]+tz*s+tx*d]
    if(!upper){
      const p=(d:number,h:number)=>bankPoint(.074,h,d)
      plain.quad(p(-2.72,2.77),p(2.72,2.77),p(2.72,3.47),p(-2.72,3.47),ink)
      board(name,bankPoint(.055,2.815,-2.671),bankPoint(.055,2.815,2.671),.604,
        b.id==='westLower'?'west':'east')
    }
    const rows=Math.floor(run/1.76)
    for(let i=0;i<rows;i++){
      const centre=(i+.5)*run/rows
      for(const lane of [-1,0,1]){
        const r=w*.137
        const rim=(k:number,h:number):Point=>{
          const a=k*Math.PI/10
          return bankPoint(centre+Math.sin(a)*r,h,lane*w*.316+Math.cos(a)*r)
        }
        const mid=bankPoint(centre,3.164,lane*w*.316)
        for(let j=0;j<20;j++){
          plain.quad(mid,rim(j,3.164),rim(j+1,3.164),mid,0xf5f2ef)
          plain.quad(rim(j,3.164),rim(j+1,3.164),rim(j+1,3.43),rim(j,3.43),0xb8b7b3,
            [.82,.82,.22,.22])
        }
      }
    }
    const sides=mitredSections([b.low,b.high],w/2+.065)
    for(let i=0;i<n;i++){
      const a=i/n,e=(i+1)/n
      const left=LERP(sides[0][0],sides[1][0],a),right=LERP(sides[0][1],sides[1][1],a)
      const u=LERP(sides[0][0],sides[1][0],e),v=LERP(sides[0][1],sides[1][1],e)
      left[1]=right[1]=b.low[1]+escalatorHeight(a*run,run,rise)
      u[1]=v[1]=b.low[1]+escalatorHeight(e*run,run,rise)
      for(const [l,r] of [[left,u],[right,v]]){
        const panel=(low:number,top:number,c:number,from:number,to:number)=>
          plain.quad(yPlus(l,low),yPlus(r,low),yPlus(r,top),yPlus(l,top),c,[from,from,to,to])
        panel(-.35,.92,0xb8c3c3,.3,.85)
        panel(.92,1.01,0xeaeae1,1.4,1.4)
        panel(1.01,1.78,white,.98,.69)
        panel(1.78,3.255,white,.69,1.15)
        panel(3.255,3.34,white,1.5,1.5)
        panel(3.34,3.47,ink,.88,.4)
      }
      plain.quad(yPlus(left,-.34),yPlus(right,-.34),yPlus(v,-.34),yPlus(u,-.34),ink)
      plain.quad(yPlus(left,3.47),yPlus(right,3.47),yPlus(v,3.47),yPlus(u,3.47),0x212125)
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
  const release=[plain,deck,floor,studs,name,trim,terrazzo,ceilingGrid,rock,screen].map(batch=>batch.finish(group))
  release.push(directions.finish(group),glass.finish(group,.19))
  const result={group,plan,walkable,obstacles,moveLift:lift?.move,update(t:number){for(const b of escalators)b.update(t)},
    dispose(){HFront?.dispose();HGlass?.dispose();lift?.dispose();westDoor?.dispose();for(const b of escalators)b.dispose(); for(const f of release)f(); for(const t of Object.values(maps))t.dispose()
      nativeHRooms.delete(result);labels.dispose();ceilingMap.dispose();screenMap.dispose();group.clear()}}
  if(nativeDepth&&activeH)nativeHRooms.set(result,{station,group})
  return result
}
