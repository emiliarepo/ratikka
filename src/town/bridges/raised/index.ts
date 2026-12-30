import {opastinsilta} from './opastinsilta.js'
import {railings} from './railings.js'
import {deckFinish,studyWeather,type DeckUniforms} from '../finish.js'
import {BackSide,BufferAttribute,Mesh,type MeshLambertMaterial,type Object3D} from 'three'
import {instanceColor,max} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress} from '../../../render/dress.js'
import {frosts,rimed} from '../../../render/rime.js'
import {Batch,group,paint,xyz,type Point,type Vertex} from '../../../render/mesh.js'
import {packSurface} from '../../../render/packed.js'
import {freezeStaticSubtree,markStaticLayer} from '../../../render/gpu/still.js'
import {clamp} from '../../../core/route.js'
import {groundPalette} from '../../ground/colours.js'
import {bridgeLevel,soundDeck,serviceHouse,type ServiceHouse} from '../../ground/spatial.js'
import {finite,list,numbers,record} from '../../../core/rc.js'
import {crossingRows,deckAxis,optionalNumber,rim,rows,type DeckAxis} from './packed.js'

type Face=[kind:number,id:unknown,positions:number[]]
type Support=[x:number,y:number,z:number,tx:number,tz:number,flank:boolean|number]
type Deck=DeckAxis & {name?:string|null,depth?:number|null,faces:Face[],rim:Vertex[],flanks?:Vertex[][],supports?:Support[],serviceStair?:Point,serviceHouse?:ServiceHouse}

function face(value:unknown):value is Face{
  return list(value)&&finite(value[0])&&numbers(value[2])&&value[2].length%9===0
}
function support(value:unknown):value is Support{
  return list(value)&&finite(value[0])&&finite(value[1])&&finite(value[2])&&finite(value[3])&&
    finite(value[4])&&(typeof value[5]==='boolean'||finite(value[5]))
}
function crossing(value:unknown):value is Deck{
  // The ground has looked at the lists of its decks already.
  return record(value)&&(value.name==null||typeof value.name==='string')&&
    (value.serviceHouse===undefined||serviceHouse(value.serviceHouse)&&value.serviceStair!==undefined)&&
    optionalNumber(value.depth)&&(value.serviceStair===undefined||numbers(value.serviceStair)&&value.serviceStair.length===3)&&(soundDeck(value)||deckAxis(value)&&rows(value.faces,face)&&rim(value.rim)&&
    (value.flanks===undefined||rows(value.flanks,rim)))&&(value.supports===undefined||rows(value.supports,support))
}

/** The kinds of ground that keep their colour on a deck. Everything else is bare concrete there. */
const paved=new Set([6,7,8,10,11,12,13,18,19,23,24])
const concrete=0xa29d94, fascia=0x9f9e96
function slabMesh(d:Deck,mat:MeshLambertMaterial){
  const slab=new Batch(),coords:number[]=[]
  const [x,z,u,v,L]=d.axis
  const depth=d.depth??clamp(.05*L,.53,1.35)
  const base=(a:Vertex,dy:number):Point=>[a[0],a[1]-dy,a[2]]
  for(const [kind,,pts] of d.faces){
    const tag=kind===7&&d.name==='Hakaniemensilta'?31:kind
    const point=(k:number):Point=>[pts[k],pts[k+1],pts[k+2]]
    const color=paved.has(kind)?groundPalette[kind]:concrete
    for(let i=0;i<pts.length;i+=9){
      const j=slab.p.length/3
      for(const k of [i,i+3,i+6])slab.vertex(point(k),color)
      for(const k of [i,i+3,i+6]){
        const a=pts[k]-x,b=pts[k+2]-z
        coords.push(b*u-a*v,a*u+b*v,tag)
      }
      slab.i.push(j,j+1,j+2)
      if(kind===12)continue
      // Continue the deck axes on the underside. A negative lane marks
      // sheltered concrete, separate from the untextured posts and fascia.
      for(const k of [i+6,i+3,i]){
        slab.vertex(base(point(k),depth),0x999c9d)
        const a=pts[k]-x,b=pts[k+2]-z
        coords.push(b*u-a*v,a*u+b*v,-1)
      }
      slab.i.push(j+3,j+4,j+5)
    }
  }
  for(const rim of [d.rim,...d.flanks||[]])for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i]
    if(Math.hypot(a[0]-b[0],a[2]-b[2])<.045)continue
    slab.quad(base(a,0),base(b,0),base(b,depth),base(a,depth),fascia)
    if(a[3]){
      slab.beam(base(a,.08),base(b,.08),.238,.189,concrete)
      slab.beam(base(a,depth*.84),base(b,depth*.84),.094,.109,0x676863)
    }
  }
  const posts:{x:number;y:number;z:number;top:number;r:number}[]=[]
  // Estimate the support spacing only for large crossings. Short canal
  // bridges remain clear of the navigable channel.
  for(const [x,h,z,tx,tz,flank] of d.supports||[]){
    const y=h-depth+.012,span=flank?2.36:3.88
    const point={x,y,z,tx,tz}
    posts.push({x,y:0,z,top:y,r:flank?.6:.8})
    slab.post([x,-.39,z],flank?.56:.71,y+.39,0x927f71,flank?.68:.92,12)
    slab.axis(point,0,-.238,0,span*1.9,.525,1.51,0xa8a496)
    slab.axis(point,0,-.045,0,span*1.82,.122,1.95,0xbfb8ab)
    slab.post([x,-.41,z],flank?.75:1,1.14,0x71675e,flank?.75:1,12)
  }
  const count=d.supports?0:Math.floor(L/(d.way==='w442579249'?30:42))
  const spread=d.outline.map(([a,b])=>(b-z)*u-(a-x)*v)
  const width=Math.max(...spread)-Math.min(...spread)
  for(let k=1;k<=count;k++){
    const t=k/(count+1),a=x+u*L*t,b=z+v*L*t
    const h=bridgeLevel(d.axis,a,b)-depth+.031
    const p={x:a,y:h,z:b,tx:u,tz:v}
    const span=Math.min(width*.41,6.65)
    const start=width<7?[0]:[-span*.56,span*.56]
    for(const side of start){
      posts.push({x:a-v*side,y:0,z:b+u*side,top:h,r:.7})
      slab.post(xyz(p,side,-h-.33),.625,h+.37,0x96948c,.736,12)
      slab.post(xyz(p,side,-h-.34),.764,.98,0x696b65,.754,12)
    }
    slab.axis(p,0,-.268,0,span*1.94,.571,1.45,0xa8a496)
  }
  if(d.serviceStair)serviceBridge(slab,d,d.serviceStair)
  const size=slab.p.length
  const main=slab.mesh(mat,'deck '+(d.name||d.way),true)
  if(main){
    const attrs=new Float32Array(size)
    attrs.set(coords)
    main.geometry.setAttribute('lane',new BufferAttribute(attrs,3))
    // For the ears of whoever drives past.
    main.userData.posts=posts
  }
  return main
}
// A locked flight up from an island is part of the structure, outside the passenger network.
function serviceBridge(slab:Batch,d:Deck,[fx,fy,fz]:Point){
  const [x,z,u,v,length]=d.axis
  const reverse=(fx-x)*u+(fz-z)*v>length/2
  const tx=reverse?-u:u,tz=reverse?-v:v
  const a=reverse?x+u*length:x,b=reverse?z+v*length:z
  const level=(s:number)=>bridgeLevel(d.axis,a+s*tx,b+s*tz)
  const bridge={x:a,y:level(0),z:b,tx,tz}
  const run=Math.hypot(fx-a,fz-b),rise=bridge.y-fy
  if(run<2||rise<=0||rise>run*1.5)return
  const stair={x:fx,y:fy,z:fz,tx:(a-fx)/run,tz:(b-fz)/run}
  const steel=0x46545b,trim=0x99a6a8,roof=0x58666d
  // Put the two bents under the landings. The track between them stays clear.
  for(const s of [0,length]){
    const h=level(s)
    for(const side of [-.85,.85]){
      slab.axis(bridge,side,h/2-bridge.y,s,.28,h,.28,steel)
      slab.axis(bridge,side,h-bridge.y+1.15,s,.09,2.3,.09,steel)
    }
    slab.axis(bridge,0,h-bridge.y-(d.depth??.55)-.15,s,2.35,.35,.48,concrete)
  }
  const cover=(s:number,r:number,h:number)=>xyz(bridge,r,level(s)-bridge.y+h,s)
  slab.beam(cover(-1.32,0,2.38),cover(length+.55,0,2.38),2.68,.16,roof)
  for(const r of [-1.22,1.22]){
    slab.beam(cover(-1.31,r,2.24),cover(length+.55,r,2.24),.1,.2,trim)
    for(let i=0;i<=4;i++){
      const s=length*i/4
      slab.beam(cover(s,r,0),cover(s,r,2.25),.082,.082,steel)
    }
  }
  // The mapped step line ends at the centre of the landing.
  const climb=run-1.22,count=Math.min(100,Math.ceil(rise/.18))
  for(let i=0;i<count;i++)slab.axis(stair,0,rise*(i+.5)/count,climb*(i+.5)/count,1.78,rise/count+.01,climb/count+.01,0x939b9c)
  const p=(s:number,r:number,h:number)=>xyz(stair,r,h+rise*s,s*climb)
  for(const r of [-.94,.94]){
    slab.beam(p(0,r,-.09),p(1,r,-.09),.16,.33,steel)
    for(const h of [.54,1.06,2.26])slab.beam(p(0,r,h),p(1,r,h),.075,.075,trim)
    for(let i=0;i<=4;i++)slab.beam(p(i/4,r,-.1),p(i/4,r,2.34),.085,.085,steel)
  }
  const house=d.serviceHouse
  if(house){
    const [left,right,start,end]=house.bounds,w=right-left,mid=(left+right)/2
    const cap=rise+2.55,span=end-start,centre=(start+end)/2
    const panel=0xa9ada6,frame=0x465759
    // Enclose the risers behind a plinth and the upper flight behind vertical fins.
    for(const side of [left+.1,right-.1]){
      slab.axis(stair,side,1.25,centre,.14,4.5,span,panel)
      for(let i=0;i<=18;i++)slab.axis(stair,side,(cap+3.5)/2,start+i*span/18,.14,cap-3.5,.18,frame)
      for(const h of [3.5,cap-.2])slab.axis(stair,side,h,centre,.19,.16,span,trim)
    }
    slab.axis(stair,mid,(cap-1)/2,start+.07,w-.08,cap+1,.14,panel)
    slab.axis(stair,mid,(cap-1)/2,end-.07,w-.08,cap+1,.14,frame)
    slab.axis(stair,mid,cap,centre,w+.25,.22,span+.28,roof)
    slab.axis(stair,mid,cap-.2,centre,w+.16,.18,span+.2,trim)
    // The closed leaves face the platform fence.
    for(const sign of [-1,1]){
      slab.axis(stair,mid+sign*.44,1.12,start-.035,.86,2.24,.08,steel)
      slab.axis(stair,mid+sign*.44,1.59,start-.09,.68,.8,.03,0x263e42)
      slab.axis(stair,mid+sign*.11,1,start-.14,.04,.32,.055,trim)
    }
    slab.axis(stair,mid,2.38,start-.23,2.14,.11,.44,frame)
    for(let i=0;i<8;i++)slab.axis(stair,mid,cap-1-i*.14,start-.04,w-.58,.094,.1,frame)
  }else slab.beam(p(0,0,2.4),p(1,0,2.4),2.18,.14,roof)
  for(let i=-6;i<=6;i++)slab.axis(bridge,i*.14,1,length,.045,2,.045,steel)
  for(const h of [.13,1.91])slab.axis(bridge,0,h,length,1.84,.085,.065,steel)
}
function details(d:Deck,fittings:MeshLambertMaterial){
  const well=d.flanks?.[0]
  return d.way==='w358243282'&&well?opastinsilta(d,well):railings([d.rim,...d.flanks||[]],fittings,d.way)
}
export function otherBridges(paths:unknown,weather?:{u?:DeckUniforms}|null,compact=false){
  const root=group('Muut sillat'),mat=deckFinish(paint(),'SECONDARY',weather?.u??studyWeather()),fittings=paint({vertexColors:false})
  // Three multiplies by the colour of each rail afterwards.
  if(frosts())dress(fittings,{colorNode:rimed(instanceColor as unknown as Node<'vec3'>).div(max(instanceColor as unknown as Node<'vec3'>,.01))})
  markStaticLayer(root)
  // The slab has a reverse-wound soffit. Cast from that skin so the sun
  // cannot write the receiving carriageway into its own shadow footprint.
  mat.shadowSide=BackSide
  // Undefined means unbuilt. A crossing can legitimately have no railing.
  type Part=NonNullable<ReturnType<typeof slabMesh>|ReturnType<typeof details>>
  function resident<T extends Part>(make:()=>T|null,range:number){
    let mesh:T|null|undefined
    return (distance:number)=>{
      if(distance>range+280){
        if(mesh){
          mesh.removeFromParent()
          mesh.userData.dispose()
        }
        mesh=undefined
      }else if(mesh===undefined&&distance<range+92){
        mesh=make()
        if(mesh){
          if(compact)mesh.traverse(o=>{if(o instanceof Mesh)packSurface(o.geometry)})
          root.add(mesh)
          freezeStaticSubtree(mesh,{dynamicShadow:true})
        }
      }
      if(mesh)mesh.visible=distance<range
      return mesh
    }
  }
  const models=crossingRows(paths).map(deck=>{
    if(!crossing(deck))throw new Error('Bad RC crossing deck')
    const [x,z,u,v,L]=deck.axis
    const slabRange=L>75?1850:L>30?1050:620
    const fineRange=L>75?420:300
    return {x:x+u*L*.5,z:z+v*L*.5,L,
      slab:resident(()=>slabMesh(deck,mat),slabRange),
      fine:resident(()=>details(deck,fittings),fineRange)}
  })
  const watched:{mesh:Mesh,x:number,z:number,r:number,range:number}[]=[]
  function watch(object:Object3D,range:number){
    object.updateWorldMatrix(true,true)
    object.traverse(o=>{
      if(!(o instanceof Mesh))return
      if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
      const s=o.geometry.boundingSphere
      if(!s)return
      const c=s.center.clone().applyMatrix4(o.matrixWorld)
      watched.push({mesh:o,x:c.x,z:c.z,r:s.radius,range})
    })
  }
  // There are thousands of them, and all distances here are far longer than this.
  const step=8,last={x:Infinity,z:Infinity}
  let next=0,underCover=false
  function update({x,z}:{x:number,z:number},sealed=false){
    // A view from the street checks every deck, including any visited while underground.
    const opening=underCover&&!sealed
    underCover=sealed
    if(opening)next=0
    if(!opening&&!next&&Math.hypot(x-last.x,z-last.z)<step)return
    const end=sealed?performance.now()+3:Infinity
    for(;next<models.length;next++){
      const item=models[next]
      const dist=Math.sqrt((x-item.x)**2+(z-item.z)**2)-item.L*.53
      const slab=item.slab(dist)
      if(slab)slab.castShadow=dist<145
      item.fine(dist)
      if(sealed&&performance.now()>=end){next++;return}
    }
    next=0
    Object.assign(last,{x,z})
    for(const item of watched){
      item.mesh.visible=Math.hypot(x-item.x,z-item.z)-item.r<item.range
    }
  }
  return {root,update,watch,deckMaterial:mat}
}
