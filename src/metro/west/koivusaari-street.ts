import {CanvasTexture,Group,Plane,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import {inclinedLift,inclineCarEnd,inclineHalf} from '../access/inclined-lift.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {exitBanks} from '../stations/wayfinding.js'
import {joinStationContact,type StreetPortal} from '../access/street-portal.js'
import {Batch,stationFrame,type Point,type Station} from '../stations/frame.js'

export const koivusaariStation='1000119',sotkatieDoor='n4107592801'
export const sotkatieShell='bw92137700'
export function localKoivusaariStreet(host=globalThis.location?.hostname,search=globalThis.location?.search){
  if(host!=='localhost'&&host!=='127.0.0.1'&&host!=='[::1]')return false
  const flags=new URLSearchParams(search)
  return flags.has('qa')&&flags.has('koivusaari-street')
}
// 489577771 fixes the shaft azimuth and lower lip. Extend its upper
// end along the same tangent for the 2013 section's ~30° incline.
// HSL: one uninterrupted shaft discharges to the east of the island.
export const sotkatieShaftHead:Point=[-5017.324287,.34,725.395281]
export const sotkatieShaftRun=54.7,sotkatieShaftRise=30.34
const dirX=38.883/Math.hypot(38.883,12.82),dirZ=12.82/Math.hypot(38.883,12.82)
const bx=dirZ,bz=-dirX
export function sotkatieWorld([s,h,d]:Point):Point{
  return [sotkatieShaftHead[0]+s*dirX+d*bx,sotkatieShaftHead[1]+h,sotkatieShaftHead[2]+s*dirZ+d*bz]
}
export function sotkatieLocal([x,y,z]:Point):Point{
  const a=x-sotkatieShaftHead[0],b=z-sotkatieShaftHead[2]
  return [a*dirX+b*dirZ,y-sotkatieShaftHead[1],a*bx+b*bz]
}
const rise=sotkatieShaftRise,run=sotkatieShaftRun
const floor=-rise,bottom=-run-5.22,edge=2.15,well=-3.68
const upper=-5.8,lower=-run,liftWall=well-4*inclineHalf-.12
export const sotkatieLifts=[well-inclineHalf-.04,liftWall+inclineHalf+.04].map((d,i)=>({
  d,head:sotkatieWorld([upper-inclineCarEnd,0,d]),toe:sotkatieWorld([lower+inclineCarEnd,floor,d]),
  name:'Sotkatie '+(i+1),hint:'Sotkatie · A',upper:'Sotkatie',lower:'Koivusaari · Björkholmen',
}))
const pinX=-19.75,pinD=-14.54
export const sotkatieThreshold={point:sotkatieWorld([pinX,0,pinD]),outward:Math.atan2(-bx,bz),halfWidth:1.13}
export const sotkatiePavement=sotkatieWorld([pinX,0,pinD-2.45])
export const sotkatieDeckJoin=sotkatieWorld([bottom,floor,0])
export const sotkatieLaneCenters=[-2.7,-.9,.9] as const
const combos=[1,1,-1] as const // x-axis points uphill; mirrored from the belt mesh

type PlanPoint=[number,number]
// Local silhouette of w92137700. The slight convex south façade and
// recessed western mouth are recognisable from the operator photos. The
// named future west-island entrance is not in this building at all.
const hull:PlanPoint[]=[
  [-21.508,-14.54],[-18.02,-14.54],[-17.94,-17.429],[-12.366,-17.507],
  [-5.374,-19.614],[1.574,-20.313],[10.365,-19.289],[15.571,-18.215],
  [29.586,-14.542],[29.351,2.681],[1.308,3.648],[-7.469,2.355],
  [-7.126,.773],[-20.136,.758],
]
function inside(x:number,z:number){
  let count=false
  for(let i=0,j=hull.length-1;i<hull.length;j=i++){
    const [a,b]=hull[i],[c,d]=hull[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)count=!count
  }
  return count
}
export function sotkatieContains(at:Point){
  const [s,y,d]=sotkatieLocal(at)
  if(Math.abs(y)<.27&&(inside(s,d)||Math.abs(s-pinX)<1.36&&d>=pinD-1.1&&d<pinD+.45))return true
  if(s>=lower-2.8&&s<=lower+.08&&d>=liftWall&&d<well&&Math.abs(y-floor)<.13)return true
  if(s<bottom-.2||s>.37||d<well-.15||d>edge+.13)return false
  const level=escalatorHeight(s+run,run,rise)-rise
  return Math.abs(y-level)<.28
}
function clip(poly:PlanPoint[],where:(p:PlanPoint)=>number){
  const out:PlanPoint[]=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],j=where(a),k=where(b)
    if(j>=0)out.push(a)
    if((j>=0)!==(k>=0)){
      const f=j/(j-k)
      out.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])])
    }
  }
  return out
}
const faces=ShapeUtils.triangulateShape(hull.map(([s,d])=>new Vector2(s,d)),[])
const shaderFloat=(n:number)=>n.toFixed(7)
function projection(scope:string){
  const n=shaderFloat
  return `vec2 k=${scope}.xz-vec2(${n(sotkatieShaftHead[0])},${n(sotkatieShaftHead[2])});
   float s=dot(k,vec2(${n(dirX)},${n(dirZ)})),d=dot(k,vec2(${n(bx)},${n(bz)}));`
}
function hullShader(inset=0){
  const n=shaderFloat
  return 'bool lobby=false;'+hull.map(([x,z],i)=>{
    const [a,b]=hull[(i+1)%hull.length]
    if(Math.abs(b-z)<1e-7)return ''
    return `if((${n(z)}>d)!=(${n(b)}>d)&&s<${n(x-inset)}+(${n(a-x)})*(d-(${n(z)}))/(${n(b-z)})) lobby=!lobby;`
  }).join('')
}
export function sotkatieTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x> -4985||x+size< -5056||z>751||z+size<717))return ''
  return `{${projection('worldPos')}${hullShader()}
    bool well=s> -21.2&&s<0.03&&d> -3.69&&d<2.17;
    if(lobby||well)discard;}`
}
export function sotkatieSeaCut(){
  // Only the occupied street-level footprint. Most of the lower shaft is
  // under the bay and must never cut a slit into the visible city coastline.
  return `{${projection('vSurface')}${hullShader()}if(lobby)discard;}`
}
export function sotkatiePlatformCut(){
  // Applied only to Koivusaari’s authored room material, never rails, train,
  // boarding platform tops, street depths or neighboring station rooms.
  const a=new Vector3(dirX,0,dirZ),b=new Vector3(bx,0,bz)
  const origin=new Vector3(...sotkatieShaftHead)
  const d=origin.dot(b),s=origin.dot(a)
  return [new Plane(a.clone().negate(),s+bottom-1.05),new Plane(a,-s+run-9),
    new Plane(b.clone().negate(),d+liftWall-.37),new Plane(b,-d-edge-.37),
    new Plane(new Vector3(0,-1,0),-29.94)]
}
const cap=(s:number,d:number)=>{
  const t=(s+21.508)/51.094
  // Asymmetric, spacious ribbed upside-down hull, not a shallow ceiling
  // over the standing route. Height derived as a visual fit.
  return 5.2+1.91*Math.sin(Math.PI*(.16+.77*t))-.032*Math.max(0,-d-7.5)
}

function face(poly:PlanPoint[],batch:Batch,top:(a:PlanPoint)=>number,color:number){
  const abc=(p:PlanPoint):Point=>[p[0],top(p),p[1]]
  for(let j=1;j<poly.length-1;j++){
    const points=[abc(poly[0]),abc(poly[j]),abc(poly[j+1])] as const
    const light=points.map(([,y,d])=>y===0?.81+.78*Math.max(0,(-d-6)/14):.92)
    batch.quad(...points,points[2],color,[...light,light[2]])
  }
}
function hallGranite(){
  if(typeof document==='undefined')return
  const canvas=document.createElement('canvas'),size=384
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')!,im=c.createImageData(size,size)
  let seed=341
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const slabs=Array.from({length:36},()=>rand())
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*(y*size+x),joint=x%64===0||y%64===0
    const a=2*Math.PI*x/size,b=2*Math.PI*y/size
    const tone=joint?110:177+15*slabs[(x>>6)+6*(y>>6)]+8*Math.sin(a*6-b*4)+7*Math.cos(a*11+b*5)+28*(rand()-.5)
    im.data[i]=tone+8;im.data[i+1]=tone;im.data[i+2]=tone-3;im.data[i+3]=255
  }
  c.putImageData(im,0,0)
  const map=new CanvasTexture(canvas);map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4;map.colorSpace=SRGBColorSpace
  return map
}
export function createKoivusaariStreet(quality:'light'|'high',station?:Station){
  const group=new Group(),body=new Batch(sotkatieWorld),window=new Batch(sotkatieWorld)
  const graniteMap=hallGranite(),ground=new Batch(sotkatieWorld,graniteMap,undefined,([s,,d])=>[s/3,d/3])
  const island=station?.id===koivusaariStation&&!station.platforms&&
    station.platform.every(p=>Math.abs(p[1]-sotkatieDeckJoin[1])<.021)?stationFrame(station):undefined
  // Only the two tenths needed by a walker’s foot radius at the exact
  // apron/platform seam. Reuse the shipped island plane and physical
  // limits. No duplicate floor, no deck snaps or makeshift corridor.
  function islandApron(from:Point,x:number,z:number){
    if(!island||Math.abs(from[1]-sotkatieDeckJoin[1])>.06)return
    const [s,,d]=sotkatieLocal([x,from[1],z])
    const liftJoin=Math.abs(s-(lower-2.8))<.4&&d>liftWall&&d<well
    if(!liftJoin&&(s<bottom-.56||s>bottom+.10||Math.abs(d)>1.42))return
    const q:Point=[x,sotkatieDeckJoin[1],z],v=island.local(q),p=island.world(v)
    if(v[0]<.55||v[0]>island.length-.55||Math.abs(v[2])>island.half(v[0])-.45||Math.hypot(p[0]-x,p[2]-z)>.025)return
    return q[1]
  }
  group.name='Koivusaari · one physical Sotkatie entrance, hall and bank'
  const slate=0x5c514e,granite=0x8c827a,stone=0x8e7770,iron=0x353c3d,steel=0x919896
  const glass=0xabc5cc,wood=0xf5f2e9,roof=0x384143
  const box=body.box.bind(body)
  const slab=(a:number,b:number,l:number,r:number,y:number,color=granite)=>
    body.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
  for(const [a,b,c] of faces){
    const tri=[hull[a],hull[b],hull[c]]
    // Exact hole in the occupied ground floor; retaining areas and the
    // comb are distinct meshes so no slab trespasses over a moving tread.
    const south=clip(tri,p=>liftWall-p[1]),north=clip(tri,p=>p[1]-edge)
    const head=clip(clip(clip(tri,p=>p[1]-well),p=>edge-p[1]),p=>p[0])
    const liftStrip=clip(clip(tri,p=>p[1]-liftWall),p=>well-p[1])
    for(const poly of [south,north,head,clip(liftStrip,p=>p[0]-upper),clip(liftStrip,p=>-14-p[0])])face(poly,ground,()=>0,0xc0b8b0)
    // Tesselate roof along the long axis so the round shape survives at
    // eye level instead of flattening to a fan of broad triangles.
    for(let i=-22;i<30;i+=1.3){
      const strip=clip(clip(tri,p=>p[0]-i),p=>i+1.3-p[0])
      face(strip,body,p=>cap(...p)+.18,roof)
      face(strip,body,p=>cap(...p),wood)
    }
  }
  slab(pinX-1.32,pinX+1.32,pinD-1.15,pinD+.012,0)
  for(let i=0;i<hull.length;i++){
    const [a,d]=hull[i],[b,e]=hull[(i+1)%hull.length]
    const len=Math.hypot(b-a,e-d),n=Math.ceil(len/1.53)
    if(!i){
      // A's real recessed glass opening, framed by solid slabs; no
      // picture of the outside pasted behind the door, no false pane.
      for(const [l,r] of [[a,pinX-1.13],[pinX+1.13,b]]){
        body.quad([l,-.13,d],[r,-.13,d],[r,2.7,d],[l,2.7,d],slate)
      }
      box(pinX,2.45,d+.026,2.53,.39,.33,iron)
      body.quad([a,2.7,d],[b,2.7,e],[b,cap(b,e),e],[a,cap(a,d),d],slate)
      for(const u of [-1,1])box(pinX+u*1.155,-.07,d+.038,.079,2.54,.12,iron)
      continue
    }
    const glazing=i>=2&&i<=8||i===13
    for(let j=0;j<n;j++){
      const l=j/n,r=(j+1)/n,u=a+(b-a)*l,v=a+(b-a)*r,f=d+(e-d)*l,g=d+(e-d)*r
      const h=cap(u,f),k=cap(v,g)
      const foot=glazing?.29:0
      body.quad([u,-.28,f],[v,-.28,g],[v,foot,g],[u,foot,f],stone)
      const mesh=glazing?window:body
      mesh.quad([u,foot,f],[v,foot,g],[v,k,g],[u,h,f],glazing?glass:slate)
      box(u,0,f,.075,h,.075,iron)
      if(glazing)for(const y of [2.26,4.27]){
        body.quad([u,y,f],[v,y,g],[v,y+.04,g],[u,y+.04,f],iron)
      }
      // Zinc eaves and massive timber ribs frame the real waterfront.
      const kx=(g-f)/len,kz=(u-v)/len,ext=i>0&&i<9?.36:.16
      const mult=n*ext
      body.quad([u,h+.13,f],[v,k+.13,g],[v+kx*mult,k+.08,g+kz*mult],
        [u+kx*mult,h+.08,f+kz*mult],roof)
    }
  }
  // Real room below the curved glulam members; the exterior ceiling
  // silhouette is an asymmetric bow running all the way along Sotkatie.
  for(let u=-20.8;u<29;u+=1.55){
    let higher=Infinity,lower=-Infinity
    for(let j=0;j<hull.length;j++){
      const [x,z]=hull[j],[a,d]=hull[(j+1)%hull.length]
      if(x===a||(x>u)===(a>u))continue
      const at=z+(d-z)*(u-x)/(a-x)
      higher=Math.min(higher,at);lower=Math.max(lower,at)
    }
    if(lower>higher){
      const h=cap(u,(higher+lower)/2)
      box(u,h-.48,(higher+lower)/2,.18,.38,lower-higher-.09,wood)
      if(Math.round((u+20.8)/1.55)%3===1)
        box(u,h-.51,(higher+lower)/2,.24,.055,.77,0xfffaeb)
    }
  }
  const width=well-liftWall,middle=(liftWall+well)/2
  box((upper-14)/2,3.2,middle,upper+14,.16,width,steel)
  box(-14,0,middle,.12,3.2,width,slate)
  for(const d of [liftWall,well]){
    box((upper-14)/2,0,d,upper+14,3.2,.06,steel)
    box((upper-14)/2,3.14,d,upper+14,.06,.085,iron)
  }
  box(17.25,0,-8.5,.23,5.75,20.86,slate)
  box(14.55,0,-1.7,5.28,3.5,9.5,iron)
  box(11.86,0,-4,.12,2.38,1.45,steel)
  box(11.78,.93,-4.54,.06,.09,.24,iron)
  for(const s of [-12,-10.7]){
    box(s,0,liftWall-.34,.89,1.76,.61,steel)
    box(s,.86,liftWall-.67,.62,.56,.07,iron)
    box(s,1.02,liftWall-.71,.48,.31,.03,0x6ab6cb)
    box(s,.69,liftWall-.72,.37,.09,.04,iron)
  }
  for(const d of [-9,-13]){
    for(const z of [-1.25,1.25])box(16.24,0,d+z,.48,.43,.09,iron)
    for(let i=0;i<6;i++)box(16.24,.43,d-1.25+i*.5,.53,.065,.475,slate)
    box(16.49,.5,d,.07,.45,3,slate)
  }
  const bankSign=new Batch(p=>p),signs=concourseSigns(bankSign,'Koivusaari','Björkholmen')
  const plan=(s:number,d:number):PlanPoint=>{
    const [x,,z]=sotkatieWorld([s,0,d])
    return [x,z]
  }
  const up:PlanPoint=[dirX,dirZ],down:PlanPoint=[-dirX,-dirZ]
  const [exit]=exitBanks({id:koivusaariStation,entrances:[]})
  signs.entrance(sotkatieThreshold,'A',true)
  signs.face(plan(pinX,pinD-.187),[bx,bz],2.79,2.47,.32,'name')
  signs.hanging(plan(-16,-11),up,.34,3.45,'platform',[...exit,'↑'],cap(-16,-11)-.18)
  signs.hanging(plan(2,-.8),down,.34,3.9,'platform',[...exit,'→'],cap(2,-.8)-.18)
  signs.face(plan(upper+.13,middle),down,3.03,3.95,.43,'platform')
  signs.face(plan(lower-.13,middle),up,-27.32,3.95,.43,'lift')
  signs.hanging(plan(bottom+.5,0),up,-30,3.25,[...exit,'↑'],'platform',4.2)
  signs.face(plan(-11.35,liftWall-.05),[bx,bz],2.42,2.48,.37,'tickets')
  signs.face(plan(11.77,-4),up,2.82,2.21,.38,['♿','WC','WC','↑'])
  slab(lower-2.81,lower+.009,liftWall,well,floor)
  for(const d of [liftWall,well])box(lower-1.4,floor,d,2.8,1,.08,steel)
  const bank=createEscalator({run,rise,width:5.4,lanes:3,quality})
  bank.group.position.set(...sotkatieWorld([-run,floor,0]))
  bank.group.rotation.y=Math.atan2(-dirZ,dirX)
  group.add(bank.group)
  const by=(s:number)=>escalatorHeight(s+run,run,rise)-rise
  // Lower apron wraps the east end of the island but stops at a safe
  // centre strip. Rail-edge freedom remains the real platform's job.
  const taper=bottom+2.03
  slab(bottom-.014,taper,-1.34,1.34,floor)
  body.quad([taper,floor,-1.34],[-run+.014,floor,well],[-run+.014,floor,edge],[taper,floor,1.34],granite)
  // Rails follow the narrowing apron; the outer lane's flat comb remains
  // open to the same landing rather than running into a missing floor.
  for(const [a,b] of [[-1.34,well],[1.34,edge]]){
    box((bottom+taper)/2,floor,a,taper-bottom,.998,.074,iron)
    body.quad([taper,floor+.89,a],[-run,floor+.89,b],[-run,floor+.972,b],[taper,floor+.972,a],steel)
    body.quad([taper,floor+.05,a],[-run,floor+.05,b],[-run,floor+.87,b],[taper,floor+.87,a],iron)
  }
  const apronEnd=bottom-1.1
  slab(apronEnd,lower,liftWall-.4,edge+.4,floor+4.22,0x353639)
  for(const d of [liftWall-.28,edge+.28]){
    box((apronEnd+lower)/2,floor,d,lower-apronEnd,4.22,.13,iron)
    box((apronEnd+lower)/2,floor+2.96,d-.08*Math.sign(d),lower-apronEnd,.083,.05,0xfffcf0)
  }
  for(const d of [-7,-4.5,-2,.5])box((apronEnd+lower)/2,floor+4.15,d,lower-apronEnd,.055,.094,0xfff6df)
  box(lower,floor+3.1,middle,.16,1.12,width,iron)
  box(upper,3.04,middle,.16,.17,width,steel)
  const length=quality==='high'?1.12:1.55
  for(let i=0,n=Math.ceil(run/length);i<n;i++){
    const a=-run+run*i/n,b=-run+run*(i+1)/n,u=by(a),v=by(b)
    const dH=(s:number)=>4.08+.31*Math.cos(s*.043)
    // Upper vault flows openly into the high ticket hall; don't paint a
    // low ceiling across the top treads or the view through the glass.
    const h=(s:number)=>s>-11?Math.max(dH(s),-by(s)+2.64):dH(s)
    for(const [j,color] of [[well,0xafbdca],[edge,stone]] as const){
      if(j===well){
        const base=(s:number)=>Math.min(0,Math.max(floor,(s-upper+inclineCarEnd)*rise/(upper-lower-2*inclineCarEnd)))
        const panel=(s:number,y:number):Point=>[s,y,j]
        body.quad(panel(a,u-.24),panel(b,v-.24),panel(b,base(b)),panel(a,base(a)),0xc3cdd5)
        window.quad(panel(a,base(a)),panel(b,base(b)),panel(b,base(b)+3.16),panel(a,base(a)+3.16),color)
        if(b<upper)body.quad(panel(a,base(a)+3.16),panel(b,base(b)+3.16),panel(b,v+h(b)),panel(a,u+h(a)),iron)
        for(let band=0;band<7;band++){
          const wave=(s:number)=>.27*Math.sin(s*.43+band*.6)+.19*Math.sin(s*.19+band*2)
          const aa=u+.52+band*.34+wave(a),bb=v+.52+band*.34+wave(b)
          window.quad([a,aa,j+.012],[b,bb,j+.012],[b,bb+.19,j+.012],[a,aa+.19,j+.012],
            [0x9cadbe,0xb6c1ca,0xd8dedf,0x9daebf,0xb9cdd5,0xd4dce1,0xc0ccd0][band])
        }
      }else{
        body.quad([a,u-.24,j],[b,v-.24,j],[b,v+h(b),j],[a,u+h(a),j],color,[.62,.72,1.17,.9])
        for(let k=0;k<6;k++){
          const y=.18+.6*k
          body.quad([a,u+y,j-.006],[b,v+y,j-.006],[b,v+y+.019,j-.006],[a,u+y+.019,j-.006],slate)
        }
      }
      body.quad([a,u+2.91,j*.994],[b,v+2.91,j*.994],[b,v+2.977,j*.994],[a,u+2.977,j*.994],0xf7f8e7)
    }
    if(a<=-11){
      body.quad([a,u+h(a),well],[b,v+h(b),well],[b,v+h(b),edge],[a,u+h(a),edge],0x383c3c)
      box(a,u+h(a)-.105,(well+edge)/2,.101,.1,edge-well,0x545e5d)
    }
    if(a>=-19.4)for(const d of [well,edge]){
      // At street height a real balustrade, lower retaining lining beyond.
      box(a,0,d,.05,.97,.072,iron)
      body.quad([a,.95,d],[b,.95,d],[b,1.006,d],[a,1.006,d],steel)
      window.quad([a,.08,d],[b,.08,d],[b,.94,d],[a,.94,d],glass)
    }
  }
  const opening=by(-11)+4.08+.31*Math.cos(-11*.043)
  box(-11,opening,(edge+well)/2,.23,2.7-opening,edge-well,iron)
  box(-10.87,opening+.06,(edge+well)/2,.04,.055,edge-well-.2,0xfff5dc)
  const groundDispose=ground.finish(group)
  const dispose=body.finish(group),glassDispose=window.finish(group,.22)
  const names=[signs.finish(group),bankSign.finish(group)]
  const probe=eastMeshProbe(group)
  const lane=(d:number)=>sotkatieLaneCenters.findIndex(x=>Math.abs(x-d)<.448)
  const contact:StationContact={
    floor(from,x,z){
      const [s,h,d]=sotkatieLocal([x,from[1],z])
      const [sx,,dd]=sotkatieLocal(from)
      if(s> -run+.009&&s<-.009&&d>well-.07&&d<edge+.07&&Math.abs(h-by(s))<1.1){
        const i=lane(d)
        if(i<0||lane(dd)>=0&&lane(dd)!==i&&sx> -run+.3&&sx<-.3)return
        const y=sotkatieShaftHead[1]+by(s)
        if(Math.abs(y-from[1])>.20)return
        return y
      }
      return probe.contact(from,x,z,islandApron)
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      const [s,,d]=sotkatieLocal(p),i=lane(d)
      if(s< -run+.54||s>-.54||i<0)return
      const speed=escalatorSpeed(run,rise)*combos[i]
      return {x:dirX*speed,z:dirZ*speed}
    },
  }
  const lifts=sotkatieLifts.map((spec,i)=>inclinedLift({...spec,first:i===0?0:1,glazedSide:i===0?1:undefined}).create())
  for(const lift of lifts)group.add(lift.group)
  const portal:StreetPortal & {pavementApron:number}={
    group,contact:lifts.reduce((c,lift)=>joinStationContact(lift.contact,c),contact),threshold:sotkatieThreshold,
    entrance:sotkatieDoor,station:koivusaariStation,label:'A',
    surfaceKey:'12-0',streetStart:sotkatiePavement,streetName:'Sotkatie 11',
    facadeHalfWidth:1.37,pavementApron:.78,replaces:[sotkatieShell],
    contains:at=>sotkatieContains(at)||lifts.some(l=>l.contains(at)),terrainCut:sotkatieTerrainCut,seaCut:sotkatieSeaCut,
    streetSight:at=>sotkatieLocal(at)[1]>-5.3,stationRoomCut:sotkatiePlatformCut,
    update(clock){bank.update(clock);group.updateMatrixWorld(true)},
    dispose(){for(const lift of lifts)lift.dispose();for(const f of names)f();glassDispose();dispose();groundDispose();graniteMap?.dispose();bank.dispose();group.removeFromParent();group.clear()},
  }
  return {portal,probe,deckJoin:sotkatieDeckJoin,platformCut:sotkatiePlatformCut}
}
