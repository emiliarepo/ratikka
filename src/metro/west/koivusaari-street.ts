import {CanvasTexture,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,Plane,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import type {StreetPortal} from '../access/street-portal.js'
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
    new Plane(b.clone().negate(),d+well-.37),new Plane(b,-d-edge-.37),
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
  for(let j=1;j<poly.length-1;j++)batch.quad(abc(poly[0]),abc(poly[j]),abc(poly[j+1]),abc(poly[j+1]),color)
}
function blade(id:'door'|'bank',g:Group){
  if(typeof document==='undefined')return ()=>{}
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=104
  const c=canvas.getContext('2d')!
  c.fillStyle='#ca261f';c.fillRect(0,0,768,62);c.fillStyle='#efeee7';c.fillRect(0,62,768,42)
  c.font='700 36px sans-serif';c.fillStyle='#fff';c.fillText('M  Koivusaari  Björkholmen',22,45,729)
  c.font='700 24px sans-serif';c.fillStyle='#143f65';c.fillText(id==='door'?'A   Sotkatie   Dykslagsvägen':'←  Tapiola    Kamppi  →',22,91,729)
  const t=new CanvasTexture(canvas);t.colorSpace=SRGBColorSpace
  const a=new Batch(sotkatieWorld,t)
  if(id==='door')a.quad([pinX-1.24,2.45,pinD-.187],[pinX+1.23,2.45,pinD-.187],
    [pinX+1.23,2.77,pinD-.187],[pinX-1.24,2.77,pinD-.187],0xffffff)
  else a.quad([bottom+.02,floor+2.56,edge-.16],[bottom+.02,floor+2.56,well+.09],
    [bottom+.02,floor+2.9,well+.09],[bottom+.02,floor+2.9,edge-.16],0xffffff)
  const dispose=a.finish(g)
  return ()=>{dispose();t.dispose()}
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
  const graniteMap=hallGranite(),ground=new Batch(sotkatieWorld,graniteMap)
  const island=station?.id===koivusaariStation&&!station.platforms&&
    station.platform.every(p=>Math.abs(p[1]-sotkatieDeckJoin[1])<.021)?stationFrame(station):undefined
  // Only the two tenths needed by a walker’s foot radius at the exact
  // apron/platform seam. Reuse the shipped island plane and physical
  // limits. No duplicate floor, no deck snaps or makeshift corridor.
  function islandApron(from:Point,x:number,z:number){
    if(!island||Math.abs(from[1]-sotkatieDeckJoin[1])>.06)return
    const [s,,d]=sotkatieLocal([x,from[1],z])
    if(s<bottom-.56||s>bottom+.10||Math.abs(d)>1.42)return
    const q:Point=[x,sotkatieDeckJoin[1],z],v=island.local(q),p=island.world(v)
    if(v[0]<.55||v[0]>island.length-.55||Math.abs(v[2])>island.half(v[0])-.45||Math.hypot(p[0]-x,p[2]-z)>.025)return
    return q[1]
  }
  group.name='Koivusaari · one physical Sotkatie entrance, hall and bank'
  const slate=0x5c514e,granite=0x8c827a,stone=0x8e7770,iron=0x353c3d,steel=0x919896
  const glass=0xabc5cc,wood=0xe6d9c6,roof=0x384143
  const box=body.box.bind(body)
  const slab=(a:number,b:number,l:number,r:number,y:number,color=granite)=>
    body.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
  for(const [a,b,c] of faces){
    const tri=[hull[a],hull[b],hull[c]]
    // Exact hole in the occupied ground floor; retaining areas and the
    // comb are distinct meshes so no slab trespasses over a moving tread.
    const south=clip(tri,p=>well-p[1]),north=clip(tri,p=>p[1]-edge)
    const head=clip(clip(clip(tri,p=>p[1]-well),p=>edge-p[1]),p=>p[0])
    for(const poly of [south,north,head])face(poly,ground,()=>0,0xc0b8b0)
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
      box(u,h-.23,(higher+lower)/2,.115,.215,lower-higher-.09,wood)
      if(Math.round((u+20.8)/1.55)%3===1)
        box(u,h-.245,(higher+lower)/2,.24,.055,.77,0xf6e8d0)
    }
  }
  // Equipment pod and closed staff wing; nobody can walk to the closed
  // western branch through a made-up public door. Pair of visibly closed
  // inclined lifts determined from HSL and the hall photo, not fake lifts.
  box(-9.28,.001,-5.052,7.39,2.46,2.43,0x526160)
  box(-9.28,.33,-6.269,6.6,1.96,.034,0x839091)
  for(const s of [-12.2,-10.25,-8.25,-6.36])box(s,.342,-6.295,.045,2.03,.026,iron)
  box(-9.28,2.32,-6.296,6.61,.05,.058,0xf2e5cf)
  for(const s of [-11.2,-7.52]){
    box(s,.024,-6.48,.65,1.42,.39,0xd4cdc1)
    box(s,.82,-6.7,.46,.32,.034,0x234d69)
  }
  box(17.25,0,-8.5,.23,5.75,20.86,slate)
  for(const d of [-5.37,-4.15]){
    box(.52,0,d,.74,2.79,1.19,iron)
    box(.131,.074,d,.03,2.31,.89,0x777e81)
    box(.097,1.11,d-.53,.06,.1,.047,0xecc88a)
  }
  box(.115,2.36,-4.76,.112,.23,2.35,0xd72722)
  box(.054,2.295,-4.76,.04,.11,2.35,0xe6e5d9)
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
  const length=quality==='high'?1.12:1.55
  for(let i=0,n=Math.ceil(run/length);i<n;i++){
    const a=-run+run*i/n,b=-run+run*(i+1)/n,u=by(a),v=by(b)
    const dH=(s:number)=>4.08+.31*Math.cos(s*.043)
    // Upper vault flows openly into the high ticket hall; don't paint a
    // low ceiling across the top treads or the view through the glass.
    const h=(s:number)=>s>-11?Math.max(dH(s),-by(s)+2.64):dH(s)
    for(const [j,color] of [[well,0xafbdca],[edge,stone]] as const){
      body.quad([a,u-.24,j],[b,v-.24,j],[b,v+h(b),j],[a,u+h(a),j],color)
      if(j===well){
        for(let band=0;band<7;band++){
          const wave=(s:number)=>.27*Math.sin(s*.43+band*.6)+.19*Math.sin(s*.19+band*2)
          const aa=u+.52+band*.34+wave(a),bb=v+.52+band*.34+wave(b)
          body.quad([a,aa,j+.012],[b,bb,j+.012],[b,bb+.19,j+.012],[a,aa+.19,j+.012],
            [0x9cadbe,0xb6c1ca,0xd8dedf,0x9daebf,0xb9cdd5,0xd4dce1,0xc0ccd0][band])
        }
      }
      body.quad([a,u+2.91,j*.994],[b,v+2.91,j*.994],[b,v+2.977,j*.994],[a,u+2.977,j*.994],0xf7f8e7)
    }
    if(b<=-11){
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
  // The actual island shares both directions; no lift or second public
  // route is marked playable until its full dynamic collision is verified.
  const groundDispose=ground.finish(group)
  if(graniteMap){
    const floorMesh=group.children.at(-1) as Mesh
    const pos=floorMesh.geometry.getAttribute('position'),uv:number[]=[]
    for(let i=0;i<pos.count;i++){
      const [s,,d]=sotkatieLocal([pos.getX(i),pos.getY(i),pos.getZ(i)])
      uv.push(s/3,d/3)
    }
    floorMesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  }
  const dispose=body.finish(group),glassDispose=window.finish(group)
  const glassMesh=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
  glassMesh.material.transparent=true;glassMesh.material.opacity=.19;glassMesh.material.depthWrite=false
  const names=[blade('door',group),blade('bank',group)]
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
  const portal:StreetPortal & {pavementApron:number}={
    group,contact,threshold:sotkatieThreshold,
    entrance:sotkatieDoor,station:koivusaariStation,label:'A',
    surfaceKey:'12-0',streetStart:sotkatiePavement,streetName:'Sotkatie 11',
    facadeHalfWidth:1.37,pavementApron:.78,replaces:[sotkatieShell],
    contains:sotkatieContains,terrainCut:sotkatieTerrainCut,seaCut:sotkatieSeaCut,
    streetSight:at=>sotkatieLocal(at)[1]>-5.3,stationRoomCut:sotkatiePlatformCut,
    update(clock){bank.update(clock);group.updateMatrixWorld(true)},
    dispose(){for(const f of names)f();glassDispose();dispose();groundDispose();graniteMap?.dispose();bank.dispose();group.removeFromParent();group.clear()},
  }
  return {portal,probe,deckJoin:sotkatieDeckJoin,platformCut:sotkatiePlatformCut}
}
