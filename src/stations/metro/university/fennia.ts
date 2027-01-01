import {drawnPicture} from '../../../render/drawn.js'
import {paint} from '../../parts/platforms/finishes.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {add,passage,section} from '../../parts/access/passage.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {universityWaterSection} from './native-water.js'
import {universityEntranceEvidence as marks,universityHallHeight,universityHallPlan,universityPublicLevels as levels} from './public-fit.js'

type Plan=readonly [number,number]
type Stop={p:Point;half:number;head:number}
const xy=([x,,z]:Point):Plan=>[x,z]
const dot=(a:Plan,b:Plan)=>a[0]*b[0]+a[1]*b[1]
const cross=(a:Plan,b:Plan)=>a[0]*b[1]-a[1]*b[0]
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
function axis(a:Plan,b:Plan){
  const x=b[0]-a[0],z=b[1]-a[1],run=Math.hypot(x,z)
  return {run,dir:[x/run,z/run] as Plan,normal:[-z/run,x/run] as Plan}
}
function entry(mark:Plan,next:Plan,offset:number,y:number,apron:number,half:number,skew:number){
  const {dir,normal}=axis(mark,next)
  const at=(s:number,w:number,h:number):Point=>[
    mark[0]+dir[0]*(s+offset)+normal[0]*w,h,mark[1]+dir[1]*(s+offset)+normal[1]*w,
  ]
  const project=([x,,z]:Point)=>{
    const v:Plan=[x-mark[0],z-mark[1]]
    return {s:dot(v,dir)-offset,w:dot(v,normal)}
  }
  return {door:at(0,0,y),sidewalk:at(-apron,0,y+(offset<0?-.136:0)),at,project,dir,normal,
    outward:Math.atan2(-dir[0],dir[1]),apron,half,skew}
}
const c=entry(marks.C.mark,[64.493,-197.345],2.178,6.166,1.93,1.18,-.264)
const g=entry(marks.G.mark,[-13.106,-179.753],-.202,2.334,2.25,1.043,-.0147)
const h=levels.hall
// Helsinki Building Control LP-091-2016-00114, Vuorikatu 14 pedestrian level.
const courtY=1.70
// 2286979682 is one public junction at the bottom of the C escalators.
// HSL and the current owner show both doors, not a new Forum connection.
const joint:Point=[53.317,courtY,-183.413],bend:Point=[66.803,.91,-184.023]
const hall:Point=[86.979,h,-188.293],mouth:Point=[81.33,h,-188.22],throat:Point=[79,-.22,-187.78]
const stop=(p:Point,half:number,head=3.13):Stop=>({p,half,head})
const cFoot:Point=[55.72,courtY,-186.58],cTurn:Point=[64.493,6.166,-197.345]
const G=[
  stop(g.at(-1.62,0,2.235),1.105,3.31),stop(g.door,1.15,3.55),stop(g.at(3.62,0,2.368),1.27,3.85),
  stop(g.at(8.25,0,2.302),1.64,4.16),stop([-13.106,2.02,-179.753],2.19,4.72),
  stop([-.2,1.90,-180.593],2.19,4.54),stop([15.614,1.79,-181.627],2.26,3.48),
  stop([23.004,1.74,-181.960],2.31,3.6),stop([42.40,courtY,-182.89],2.17,3.6),
  stop(joint,2.23,3.86),stop([57.53,courtY,-183.603],2.24,3.77),stop(bend,1.69,3.12),
  stop(throat,1.46,3.20),stop(mouth,1.39,3.35),stop(hall,1.39,3.36),
]
const C=[
  stop(c.at(-.91,0,6.166),1.49,2.96),stop(c.door,1.49,3.16),stop([68.31,6.166,-197.64],1.66,3.38),
  stop(cTurn,1.74,4.48),stop(cFoot,1.53,4.07),stop(joint,1.55,3.86),
]
function strip(nodes:readonly Stop[]){
  const axes=nodes.slice(0,-1).map((p,i)=>axis(xy(p.p),xy(nodes[i+1].p)))
  const normals=nodes.map((_,i)=>{
    const a=axes[Math.max(0,i-1)].normal,b=axes[Math.min(i,axes.length-1)].normal
    const n:Plan=[a[0]+b[0],a[1]+b[1]],s=dot(n,b)
    return [n[0]/s,n[1]/s] as Plan
  })
  return axes.map(({dir,normal,run},i)=>{
    const a=nodes[i],b=nodes[i+1],u=normals[i],v=normals[i+1]
    const at=(s:number,w=0,y=mix(a.p[1],b.p[1],clamp(s/run))):Point=>[
      mix(a.p[0]+u[0]*w,b.p[0]+v[0]*w,s/run),y,mix(a.p[2]+u[1]*w,b.p[2]+v[1]*w,s/run),
    ]
    return {a,b,dir,normal,run,at,half:(s:number)=>mix(a.half,b.half,clamp(s/run))}
  })
}
const west=strip(G),east=strip(C)
type Part=ReturnType<typeof strip>[number]
const pHall=west.at(-1)!,pJoin=east.at(-1)!
const hallEdge:[[number,number],[number,number]]=[[81.76,-186.57],[83.53,-197.42]]
const southBefore=xy(west[8].at(0,-west[8].a.half)),southJoin=xy(west[8].at(west[8].run,-west[8].b.half))
const southAfter=xy(west[9].at(west[9].run,-west[9].b.half))
function meet(p:Part,w:number,a:Plan,b:Plan){
  const u=xy(p.at(0,w)),v=xy(p.at(p.run,w)),d:Plan=[v[0]-u[0],v[1]-u[1]],q:Plan=[b[0]-a[0],b[1]-a[1]]
  return p.run*cross([a[0]-u[0],a[1]-u[1]],q)/cross(d,q)
}
const cDock=(w:number)=>{
  const t=meet(pJoin,w,southJoin,southAfter)
  return pJoin.at(t,w)[0]>=southJoin[0]?t:meet(pJoin,w,southBefore,southJoin)
}
const gDock=(w:number)=>meet(pHall,w,...hallEdge)
const dockPanel=(p:Part,dock:((w:number)=>number)|undefined,end:number,s:number,w:number,y:number)=>
  p.at(dock&&s>=end-1e-7?dock(w)+.029:s,w,dock&&s>=end-1e-7&&y===p.b.p[1]?y+.003:y)
export function fenniaWaterSections(){
  // The C stair, atrium and public square are all above water. Only
  // the already-built west strip's final descent and mouth intersect it.
  return west.slice(11).flatMap(p=>{
    const dock=p===pHall?gDock:undefined,end=dock?.(0)??p.run
    const roof=(s:number)=>p.at(s)[1]+mix(p.a.head,p.b.head,clamp(s/p.run))
    const n=Math.ceil(end/.8)
    return Array.from({length:n},(_,i)=>{
      const s=i*end/n,t=(i+1)*end/n,a=p.half(s),b=p.half(t),y=p.at(s)[1],z=p.at(t)[1]
      const ring=[[s,-a,y],[t,-b,z],[t,b,z],[s,a,y]].map(([s,w,y])=>xy(dockPanel(p,dock,end,s,w,y)))
      const final=t>=end-1e-7&&dock&&z===p.b.p[1]?z+.003:z
      return universityWaterSection(ring,[y,final,final,y],[roof(s),roof(t),roof(t),roof(s)],true)
    }).flat()
  })
}
const cEnd=pJoin.half(cDock(0))
const cHole=[-cEnd,cEnd].map(w=>pJoin.at(cDock(w),w)[0]).sort((a,b)=>a-b)

export const fenniaPublic={
  C:{...c,id:marks.C.id,addr:'Vuorikatu 14',owner:'b741738',tile:'0_-2',faces:86,
    sha256:'7f6cdca0dda229c96e5592c5a558fb5370549c2b34a778f305f0bfb9c37c0929'},
  G:{...g,id:marks.G.id,addr:'Mikonkatu 17 B/C',owner:'b744137',tile:'-1_-2',faces:99,
    sha256:'3f7c8acae0972f59d65ec415ac3d3eed0187f1f3ce89d4a69c434cad74e78074',
    upright:{faces:184,sha256:'c18da62cd1d0d8dfd1d656c91a22c5b58e4487feb30797c95c4d8cdc4457b696'}},
  directory:57960,firstJoin:joint,toHall:hall,stairs:'1259067274',streetC:'480369733',streetG:'37777867',
  court:'1259067273',underpass:'219553247',hours:undefined,liftPlayable:false,
} as const
const pStair=east[3],running=(pStair.a.p[1]-pStair.b.p[1])/Math.tan(Math.PI*28/180)
const treadCount=36,head=.81,foot=pStair.run-head-running
const start=.72,combEnd=head+running+.89
const along=(s:number)=>add(xy(cTurn),pStair.dir,s)
export const fenniaBank=passage(section(along(start),pStair.dir,1.34),section(along(combEnd),pStair.dir,1.34),
  cTurn[1],courtY,{lanes:[-1,1],skirt:'glass'})
const footLevel=(s:number)=>courtY+escalatorHeight(combEnd-Math.max(start,Math.min(combEnd,s)),combEnd-start,-fenniaBank.rise)
const lane=(s:number):Point=>{
  const [x,z]=add(along(s),pStair.normal,.67)
  return [x,footLevel(s),z]
}
export const fenniaRouteC=[c.sidewalk,c.door,[68.31,6.166,-197.64],cTurn,
  lane(.34),lane(combEnd+.45),cFoot,joint,[57.53,courtY,-183.603],bend,throat,mouth,hall] satisfies Point[]
export const fenniaRouteG=[g.sidewalk,...G.slice(1).map(n=>n.p)] satisfies Point[]
export const fenniaHallAperture=(p:Plan)=>p[1]>-189.73&&p[1]<-186.79
async function fit(tile:Tile,k:'C'|'G'){
  const d=fenniaPublic[k],w=k==='C'?1.54:1.235
  if(tile.key!==d.tile)return tile
  const v=(s:number,w:number)=>xy(d.at(s+d.skew*w,w,0))
  const entrance={vertices:[v(-.20,-w),v(.24,-w),v(.24,w),v(-.20,w)],y:(k==='C'?[6.123,9.37]:[2.270,6.07]) as [number,number]}
  // The same archive shell closes its courtyard on faces 18/66, 18.1m
  // inside the real Mikonkatu route. The publicly traversable atrium mouth
  // is part of this same occupied strip, not an open hole in the courtyard.
  const p=west[3],a=p.run-1.01,b=p.run+.41
  const outer=(s:number,w:number)=>xy(p.at(s,w*(p.half(s)+.027)))
  const atrium={vertices:[outer(a,-1),outer(b,-1),outer(b,1),outer(a,1)],y:[1.973,6.628] as const}
  const out=await cutStreetShell(tile,{owner:d.owner,tile:d.tile,sourceFaces:d.faces,sourceSha256:d.sha256,
    upright:k==='G'?fenniaPublic.G.upright:undefined,prisms:k==='G'?[entrance,atrium]:[entrance]})
  return {...out,buildings:out.buildings.map(b=>b.id===d.owner
    ?{...b,ownedStreetFrontOpenings:[...(b.ownedStreetFrontOpenings??[]),{id:d.id,edge:[v(0,-w),v(0,w)] as const}]}:b)}
}
export async function fitFenniaThresholds(tile:Tile,nativeC=false){
  const fitted=await fit(await fit(tile,'C'),'G')
  if(!nativeC||tile.key!==fenniaPublic.C.tile)return fitted
  const d=fenniaPublic.C
  return cutStreetShell(fitted,{owner:d.owner,tile:d.tile,sourceFaces:d.faces,sourceSha256:d.sha256,
    faceIds:[20],prisms:nativeCStairCapVolume()})
}
export function fenniaPaving(p:Point){
  return [c,g].some(d=>{const {s,w}=d.project(p);return s> -d.apron-.23&&s<.49&&Math.abs(w)<d.half+.09&&Math.abs(p[1]-d.door[1])<.252})
}
export function fenniaSight(p:Point){
  return [c,g].some(d=>{const {s,w}=d.project(p);return s> -d.apron-.32&&s<(d===g?8.3:4.1)&&Math.abs(w)<1.87&&Math.abs(p[1]-d.door[1])<.67})
}
const terrainShape=(rim:readonly Plan[],y0:number,y1:number)=>{
  const a=rim[0],b=rim[1],c=rim[2]
  const sign=Math.sign(cross([b[0]-a[0],b[1]-a[1]],[c[0]-a[0],c[1]-a[1]]))
  const planes=rim.map((p,i)=>{
    const q=rim[(i+1)%rim.length],x=q[0]-p[0],z=q[1]-p[1],d=Math.hypot(x,z)
    const n:Plan=[-z/d*sign,x/d*sign]
    return {p,n}
  })
  return {rim,planes,y0,y1}
}
const fromDoor=(d:typeof c,a:number,b:number,w:number,y0:number,y1:number)=>
  terrainShape([xy(d.at(a,-w,0)),xy(d.at(b,-w,0)),xy(d.at(b,w,0)),xy(d.at(a,w,0))],y0,y1)
const fromStrip=(p:Part,a:number,b:number,y0:number,y1:number)=>{
  const u=p.half(a)+.014,v=p.half(b)+.014
  return terrainShape([xy(p.at(a,-u)),xy(p.at(b,-v)),xy(p.at(b,v)),xy(p.at(a,u))],y0,y1)
}
// Cut only the actual vestibule rim and each mitered upper strip. A
// coordinate box would also cut visibly intact pavement outside the door.
const terrain=[
  fromDoor(c,-.19,.31,1.49,6.115,8.23),
  ...east.slice(1,4).map((p,i)=>fromStrip(p,-.012,i===2?p.run*.71:p.run+.012,5.83,8.23)),
  fromDoor(g,-.14,.30,1.16,2.241,5.02),
  ...west.slice(1,6).map(p=>fromStrip(p,-.012,p.run+.012,2.24,5.02)),
]
export function fenniaCutsTerrain([x,y,z]:Point){
  return terrain.some(({planes,y0,y1})=>y>y0&&y<y1&&planes.every(({p,n})=>dot([x-p[0],z-p[1]],n)>-.013))
}
export function fenniaTerrainCut(x?:number,z?:number,size=0){
  const gl=(p:Plan)=>p.map(v=>v.toFixed(8)).join(',')
  return terrain.map(({rim,planes,y0,y1})=>{
    if(x!==undefined&&z!==undefined&&(rim.every(p=>p[0]<x)||rim.every(p=>p[0]>x+size)||rim.every(p=>p[1]<z)||rim.every(p=>p[1]>z+size)))return ''
    const edges=planes.map(({p,n})=>'dot(worldPos.xz-vec2('+gl(p)+'),vec2('+gl(n)+'))>-.001').join('&&')
    return '{if(worldPos.y>'+y0.toFixed(3)+'&&worldPos.y<'+y1.toFixed(3)+'&&'+edges+')discard;}'
  }).join('')
}

const cSkirtZ=-192,cSkirtThickness=.008
const cStairBreaks=[0,...Array.from({length:treadCount+1},(_,i)=>head+running*i/treadCount),pStair.run]
const cStairRoof=(s:number)=>stairs(pStair,s,false)+mix(pStair.a.head,pStair.b.head,clamp(s/pStair.run))

// Reading the actual renderer's pierced triangle vertices found a 5m
// generated vertical terrain skirt, not the street's top or a wall.
// Section the real stair volume at only the proven plane, per tread.
const cSkirtSections=cStairBreaks.slice(1).flatMap((t,i)=>{
  const s=cStairBreaks[i],u=pStair.half(s),v=pStair.half(t)
  const section=[pStair.at(s,-u,cStairRoof(s)),pStair.at(t,-v,cStairRoof(t)),
    pStair.at(t,v,cStairRoof(t)),pStair.at(s,u,cStairRoof(s))]
  return skirtSection(section,stairs(pStair,s))
})
const hallSkirtSections=skirtSection(universityHallPlan.map(([x,z])=>[x,levels.hall+universityHallHeight,z]),levels.hall)
function skirtSection(section:Point[],floor:number){
  const hit=section.flatMap((a,j)=>{
    const b=section[(j+1)%section.length]
    if((a[2]<cSkirtZ)===(b[2]<cSkirtZ))return []
    const q=(cSkirtZ-a[2])/(b[2]-a[2])
    return [{x:mix(a[0],b[0],q),roof:mix(a[1],b[1],q)}]
  }).sort((a,b)=>a.x-b.x)
  return hit.length===2&&hit[1].x-hit[0].x>1e-6?[{left:hit[0],right:hit[1],floor}]:[]
}
export function fenniaNativeCSkirtAt([x,y,z]:Point,[nx,ny,nz]:Point){
  return Math.abs(z-cSkirtZ)<cSkirtThickness&&Math.abs(nx)+Math.abs(ny)<.01*Math.abs(nz)&&
    cSkirtSections.some(({left,right,floor})=>x>=left.x-.001&&x<=right.x+.001&&y>floor-.004&&
      y<mix(left.roof,right.roof,(x-left.x)/(right.x-left.x))+.004)
}
// The live obstruction belongs only to the north tile's south edge.
export function fenniaNativeCNearFragment(x:number,z:number,size:number){
  return x===0&&z===cSkirtZ&&size===192?skirtCut(cSkirtSections,'uniSkirtN'):''
}
export function universityNearTerrain(x:number,z:number,size:number){
  if(x!==0||size!==192||z!==cSkirtZ&&z+size!==cSkirtZ)return ''
  return fenniaNativeCNearFragment(x,z,size)+skirtCut(hallSkirtSections,'hallSkirtN')
}
function skirtCut(sections:typeof cSkirtSections,n:string){
  const f=(x:number)=>x.toFixed(8)
  // Compute derivatives uniformly as in the independent Lauttasaari
  // seam fix. A horizontal road/pavement triangle must never match.
  const cuts=sections.map(({left,right,floor})=>{
    const slope=(right.roof-left.roof)/(right.x-left.x)
    return `if(worldPos.x>=${f(left.x-.001)}&&worldPos.x<=${f(right.x+.001)}&&
      worldPos.y>${f(floor-.004)}&&worldPos.y<${f(left.roof+.004)}+${f(slope)}*(worldPos.x-${f(left.x)}))discard;`
  }).join('')
  return `{vec3 ${n}=cross(dFdx(worldPos),dFdy(worldPos));
    if(abs(worldPos.z-(${f(cSkirtZ)}))<${f(cSkirtThickness)}&&abs(${n}.x)+abs(${n}.y)<.01*abs(${n}.z)){${cuts}}}`
}
function nativeCStairCapVolume(){
  // Packed source face 20 is a single generic underside across most of
  // Vuorikatu 14. Clear only the part threading the documented interior
  // stair and its C-to-court turn. Same stairs/treads/roof, no open shell.
  return [pStair,pJoin].flatMap(p=>{
    const isStair=p===pStair,dock=p===pJoin?cDock:undefined,end=dock?.(0)??p.run
    const n=Math.ceil(end/.8)
    const steps=isStair?cStairBreaks:
      Array.from({length:n+1},(_,i)=>end*i/n)
    const base=(s:number)=>isStair?stairs(p,s,false):p.at(s)[1]
    const roof=(s:number)=>base(s)+mix(p.a.head,p.b.head,clamp(s/p.run))
    return steps.slice(1).flatMap((t,i)=>{
      const s=steps[i],floor=isStair?stairs(p,s):Math.max(p.at(s)[1],p.at(t)[1])
      const y=[Math.max(floor+.003,4.49),Math.min(roof(s),roof(t),5.70)] as const
      if(y[0]>=y[1])return []
      const span=(k:number)=>p.half(k)+.014
      const at=(k:number,w:number)=>xy(dockPanel(p,dock,end,k,w,0))
      return [{vertices:[at(s,-span(s)),at(t,-span(t)),at(t,span(t)),at(s,span(s))],y}]
    })
  })
}
function stairs(p:Part,s:number,step=true){
  const t=clamp((s-head)/(p.run-head-foot)),f=step?Math.floor(t*treadCount+1e-7)/treadCount:t
  return mix(p.a.p[1],p.b.p[1],f)
}
export function fenniaContains([x,y,z]:Point){
  return [west,east].some((strip,side)=>strip.some((p,i)=>{
    const dx=x-p.a.p[0],dz=z-p.a.p[2],s=dot([dx,dz],p.dir),w=dot([dx,dz],p.normal)
    return s>-.53&&s<p.run+.53&&Math.abs(w)<p.half(s)+.19&&Math.abs(y-(side===1&&i===3?footLevel(s):p.at(s)[1]))<.36
  }))
}
const stone=0xb8ae9f,cream=0xe4d6bd,porcelain=0xbdb6a7,gray=0x9d978b,green=0x385049,
  iron=0x29342e,oak=0xa17e59,brass=0xa89162,glass=0x90aba0,warm=0xffeccb
function facade(q:Batch,d:typeof c|typeof g,arch:boolean){
  const w=arch?1.235:1.54,top=arch?3.738:3.204
  const f=(s:number,w:number,h:number)=>d.at(s+d.skew*w,w,d.door[1]+h)
  const panel=(u:number,v:number,l:number,h:number,c:number)=>q.quad(f(-.03,u,l),f(-.03,v,l),f(-.03,v,h),f(-.03,u,h),c)
  for(const k of [-1,1]){
    panel(k*(w-.165),k*w,-.05,top,stone)
    panel(k*(w-.181),k*(w-.165),-.02,top,brass)
    q.quad(f(-.035,k*(w-.164),0),f(.72,k*(w-.164),0),f(.72,k*(w-.164),top),f(-.035,k*(w-.164),top),stone)
  }
  if(arch){
    // City Museum G77801: pale arched surround and a decorative metal
    // fanlight. The temporary flower arch is not part of the building.
    const height=(w:number)=>2.67+.718*Math.sqrt(Math.max(0,1-(w/1.101)**2))
    for(let i=0;i<18;i++){
      const u=-1.101+2.202*i/18,v=-1.101+2.202*(i+1)/18,a=height(u),b=height(v)
      q.quad(f(-.036,u,a),f(-.036,v,b),f(-.036,v,top),f(-.036,u,top),i%2?0xc6bcac:0xcfc4b6)
      q.quad(f(-.045,u,a-.055),f(-.045,v,b-.055),f(-.045,v,b),f(-.045,u,a),iron)
      if(i%2===0)q.quad(f(-.041,u,2.67),f(-.041,u+.024,2.67),f(-.041,u+.024,a),f(-.041,u,a),iron)
    }
    // The transom is a single light inside a metal perimeter, not a
    // painted glass strip coplanar with a second opaque panel.
    panel(-1.086,1.086,2.37,2.47,iron);panel(-1.086,1.086,2.63,2.696,iron)
    panel(-1.086,-1.053,2.47,2.63,iron);panel(1.053,1.086,2.47,2.63,iron)
    panel(-1.053,1.053,2.47,2.63,glass)
  }else{
    panel(-1.39,1.39,2.66,3.21,green);panel(-1.38,1.38,2.622,2.662,brass)
    panel(-1.41,-1.32,.02,2.62,iron);panel(1.32,1.41,.02,2.62,iron)
  }
}
export function appendFennia(root:Group,quality:'light'|'high'){
  // What stands before the doors and around them is outside. In paint that is the same by day and night it was a blank white wall in a dark street.
  const group=new Group(),inside=new Batch(p=>p),street=Batch.streetWall(p=>p)
  group.name='Helsingin yliopisto / Fennia-pasaasi';root.add(group)
  const tiles=typeof document==='undefined'?undefined:paint(768,512,c=>{
    c.fillStyle='#194077';c.fillRect(0,0,768,512)
    for(let i=0;i<36;i++){
      const x=(i*173)%768,y=(i*311)%512
      c.fillStyle=['#7b2d42','#e2a72d','#278378','#304c86'][i%4]
      c.strokeStyle='#e3d4a9';c.lineWidth=2
      for(let j=0;j<5;j++){
        const a=j*2*Math.PI/5+i
        c.beginPath();c.ellipse(x+32*Math.cos(a),y+32*Math.sin(a),40,14,a,0,2*Math.PI)
        c.fill();c.stroke()
      }
    }
    c.fillStyle='#ddddb966'
    for(let i=0;i<768;i+=32){c.fillRect(i,0,1.5,512);c.fillRect(0,i,768,1.5)}
  })
  const colour=new Batch(p=>p,tiles,undefined,([x,y,z])=>[(x-z)/4.2,y/2.7])
  const signsAt=concourseSigns(inside,'Helsingin yliopisto','Helsingfors universitet')
  signsAt.hanging([50.4,-183.27],west[8].dir,courtY,2.38,'platform',['G','Mikonkatu','Mikaelsgatan','↑'],3.8)
  signsAt.hanging([21.19,-181.88],west[6].dir,1.765,2.32,'platform',['G','Mikonkatu','Mikaelsgatan','↑'],3.55)
  signsAt.hanging([67.94,-197.57],east[2].dir,6.166,2.35,'platform',['C','Vuorikatu','Berggatan','↑'],3.5)
  facade(street,c,false);facade(street,g,true)
  for(const k of [-1,1]){
    const w=k*pHall.b.half
    const [x,y,z]=pHall.at(gDock(w),w)
    inside.box(x-.034,y,z+k*.135,.163,3.36,.31,iron)
  }
  for(const [side,strip] of [['west',west],['east',east]] as const)for(const [i,p] of strip.entries()){
    const q=i?inside:street
    const escalator=side==='east'&&i===3,dock=p===pHall?gDock:p===pJoin?cDock:undefined,end=dock?.(0)??p.run
    const floor=(s:number)=>escalator?footLevel(s):p.at(s)[1]
    const base=(s:number)=>escalator?stairs(p,s,false):p.at(s)[1]
    const roof=(s:number)=>base(s)+mix(p.a.head,p.b.head,clamp(s/p.run))
    const m=(s:number)=>p.half(s)
    const at=(s:number,w:number,y:number)=>dockPanel(p,dock,end,s,w,y)
    const n=Math.ceil(end/.80),steps=escalator?cStairBreaks:
      Array.from({length:n+1},(_,j)=>j*end/n)
    const turn=side==='west'&&(i===8||i===9)
    if(turn)for(const target of cHole){
      const xAt=(s:number)=>p.at(s,-m(s),0)[0]
      if(target<=xAt(0)||target>=xAt(end))continue
      let a=0,b=end
      for(let i=0;i<22;i++){
        const mid=(a+b)/2
        if(xAt(mid)<target)a=mid
        else b=mid
      }
      steps.push((a+b)/2)
    }
    if(turn)steps.sort((a,b)=>a-b)
    const court=side==='west'&&i>=6&&i<=10||side==='east'&&i===4
    const gArc=side==='west'&&i>=2&&i<=5,tunnel=side==='west'&&i>=11
    const field=court?0xb1aa98:tunnel?0xacaa9d:porcelain
    for(let j=1;j<steps.length;j++){
      const s=steps[j-1],t=steps[j],u=m(s),v=m(t),y=floor(s),Y=floor(t)
      if(escalator){
        const edge=(s:number,w:number,h:number):Point=>{
          const [x,z]=add(along(s),p.normal,w)
          return [x,h,z]
        }
        if(j===1)q.quad(at(0,-u,y),edge(start,-1.34,y),edge(start,1.34,y),at(0,u,y),gray)
        if(j===steps.length-1)q.quad(edge(combEnd,-1.34,Y),at(t,-v,Y),at(t,v,Y),edge(combEnd,1.34,Y),gray)
        q.quad(at(s,-u,y-.64),at(t,-v,Y-.64),at(t,v,Y-.64),at(s,u,y-.64),iron)
        for(const k of [-1,1])q.quad(at(s,k*u,y-.64),at(t,k*v,Y-.64),at(t,k*v,base(t)),at(s,k*u,base(s)),iron)
      }else q.quad(at(s,-u,y),at(t,-v,Y),at(t,v,Y),at(s,u,y),
        field,j%3===0?[.88,.91,.94,.95]:[.93,.97,.98,.91])
      const atriumLight=gArc&&(i===3||i===4)
      q.quad(at(s,-u,roof(s)),at(t,-v,roof(t)),at(t,v,roof(t)),at(s,u,roof(s)),
        court?oak:atriumLight?0xd3e1dc:gArc?cream:tunnel?0xc8c6b8:stone,[.91,.93,1.03,.98])
      if(court||atriumLight){
        for(const k of [-1,1]){
          const slat=(u:number,w:number)=>at(u,w,roof(u)-.042)
          const w=k*1.14
          q.quad(slat(s,w-.025),slat(t,w-.025),slat(t,w+.025),slat(s,w+.025),iron)
        }
        if(j%3===0){
          const [x,y,z]=at(s,.92,roof(s)-.67)
          q.box(x,y,z,.016,.68,.016,iron)
          q.box(x,y-.19,z,.115,.21,.115,brass)
          q.box(x,y-.21,z,.108,.041,.108,0xffffec)
        }
      }
      if(atriumLight){
        // The Mikonkatu atrium's glazed iron lattice is lit from above.
        // Keep the packed building roof and reflect that light here instead
        // of punching an artificial, oversized hole through the city mesh.
        const slat=(a:number,w:number)=>at(a,w,roof(a)-.075)
        for(const w of [-.77,0,.77])q.quad(slat(s,w-.022),slat(t,w-.022),slat(t,w+.022),slat(s,w+.022),0x4b5e57)
        q.quad(slat(s,-u),slat(s+.031,-u),slat(s+.031,u),slat(s,u),0x4b5e57)
      }
      for(const k of [-1,1]){
        const wall=(s:number,y:number,w=0)=>at(s,k*(m(s)-w),base(s)+y)
        const mid=xy(at((s+t)*.5,k*m((s+t)*.5),0))
        // Split precisely at the authored C rims, including the
        // oblique end. A midpoint-only fixed guess blocks one side.
        if(k===-1&&turn&&mid[0]>cHole[0]&&mid[0]<cHole[1])continue
        const panel=(l:number,h:number,c:number,shade=[.77,.77,1,1],offset=0)=>
          q.quad(wall(s,l,offset),wall(t,l,offset),wall(t,h,offset),wall(s,h,offset),c,shade)
        panel(0,.131,iron);panel(.131,court?1.13:1.01,court?green:gray)
        panel(court?1.13:1.01,2.68,escalator?0x435c71:cream,[.81,.83,1.06,1.02])
        if(court&&side==='west'){
          panel(1.21,2.23,j%5===0?iron:0x837a64,[.67,.69,1.14,1.07],.013)
          for(const y of [.31,.55,.79,1.03])panel(y,y+.009,0x738377,[.88,.88,.9,.9],.010)
          const r=s+(t-s)*.5
          q.quad(wall(r,.132,.011),wall(r+.011,.132,.011),wall(r+.011,1.125,.011),wall(r,1.125,.011),0x738377)
        }
        if(court&&side==='west'&&k>0){
          const wallFace=(s:number,y:number)=>wall(s,y,.038)
          colour.quad(wallFace(s,1.05),wallFace(t,1.05),wallFace(t,2.63),wallFace(s,2.63),0xffffff)
          panel(.88,1.09,0xb4bd43,[.88,.89,1.12,1.09],.093)
          if(j%3===1&&s>.61){
            const [x,y,z]=wall(s,0,.62)
            q.box(x,y,z,.37,.036,.37,iron)
            q.box(x,y+.036,z,.051,.725,.051,brass)
            q.box(x,y+.76,z,.81,.065,.66,0x694533)
            for(const l of [-1,1]){
              const u=x+l*.6
              q.box(u,y,z,.046,.43,.045,iron)
              q.box(u,y+.426,z,.36,.065,.38,cream)
              q.box(u+l*.16,y+.486,z,.039,.35,.37,0x939862)
            }
          }
        }
        if(atriumLight&&j%4===1){
          // Pale repeated arches and dark metal from the 2023 as-built
          // Olla photo; the retail side remains a wall, not a new exit.
          const k=.105*(t-s),edge=s+k,finish=t-k*.65
          const dome=(a:number,y:number)=>wall(a,y,.014)
          q.quad(dome(edge,1.13),dome(finish,1.13),dome(finish,2.14),dome(edge,2.14),0x748379)
          for(let r=0;r<8;r++){
            const a=r/8,b=(r+1)/8,w=mix(edge,finish,a),v=mix(edge,finish,b)
            const aY=2.14+Math.sin(Math.PI*a)*.205,bY=2.14+Math.sin(Math.PI*b)*.205
            q.quad(dome(w,2.14),dome(v,2.14),dome(v,bY),dome(w,aY),0x748379)
            q.quad(dome(w,aY),dome(v,bY),dome(v,bY+.025),dome(w,aY+.025),brass)
          }
        }
        if(escalator){
          const decorated=(s:number,y:number)=>wall(s,y,.035)
          colour.quad(decorated(s,1.11),decorated(t,1.11),decorated(t,2.63),decorated(s,2.63),0xe6cfb2)
          panel(2.64,2.68,warm,[1.22,1.22,1.32,1.32],.043)
          panel(.86,.936,iron,[.69,.72,.97,1.08],.075)
        }
        q.quad(wall(s,2.68),wall(t,2.68),wall(t,roof(t)-base(t)),wall(s,roof(s)-base(s)),court?oak:stone,[.89,.91,1.08,1.02])
      }
      if(j%3===2&&!escalator&&t<end-.14){
        const light=(s:number,w:number)=>at(s,w,roof(s)-.067)
        for(const w of court?[-.72,.72]:[0]){
          const k=quality==='high'?.07:.11,t0=t-(t-s)*.22
          inside.quad(light(s,w-k),light(t0,w-k),light(t0,w+k),light(s,w+k),warm,[1.25,1.25,1.25,1.25])
        }
      }
    }
  }
  const free=inside.finish(group),fronts=street.finish(group),walls=colour.finish(group)
  let label=()=>{},drops=()=>{}
  return {addSigns(){label=signs(group);drops=signsAt.finish(group)},dispose(){
    free();fronts();walls();tiles?.dispose();drops();label();root.remove(group)
  }}
}
function signs(group:Group){
  if(typeof document==='undefined')return ()=>{}
  const sign=(at:(w:number,h:number)=>Point,w:number,height:number,title:string,sub:string)=>{
    const t=drawnPicture(640,141,p=>{
      p.fillStyle='#1f332d';p.fillRect(0,0,640,141)
      p.fillStyle='#f3e6c8';p.font='500 54px sans-serif';p.textAlign='center';p.fillText(title,320,61)
      p.font='600 32px sans-serif';p.fillText(sub,320,112)
    })
    t.colorSpace=SRGBColorSpace
    const q=new Batch(p=>p,t)
    q.quad(at(-w,0),at(w,0),at(w,height),at(-w,height),0xffffff)
    const f=q.finish(group),mesh=group.children.at(-1),paint=new MeshBasicMaterial({map:t,toneMapped:false})
    if(mesh instanceof Mesh){mesh.material.dispose();mesh.material=paint}
    return ()=>{f();paint.dispose();t.dispose()}
  }
  const upright=(p:Point,right:Plan)=>(w:number,y:number):Point=>[p[0]+right[0]*w,p[1]+y,p[2]+right[1]*w]
  const street=(d:typeof c,y:number)=>(w:number,h:number)=>d.at(-.102+d.skew*w,w,d.door[1]+y+h)
  const drops=[
    sign(street(c,2.672),1.02,.42,'FENNIA','C  Vuorikatu 14'),
    sign(street(g,2.405),1.018,.475,'FENNIA','Mikonkatu 17 B & C'),
    sign(upright([58.02,courtY+2.34,-183.64],west[9].normal),1.16,.39,'M · Helsingin yliopisto','↑  Laiturit / Plattformar'),
    sign(upright([57.96,courtY+2.34,-183.64],[.046,-.999]),1.16,.39,'F E N N I A','← C Vuorikatu   ·   G Mikonkatu ↑'),
    sign(upright([80.94,2.136,-188.22],[.015,-.999]),1.14,.39,'FENNIAPASAASI','C Vuorikatu  ·  G Mikonkatu'),
  ]
  return ()=>drops.forEach(f=>f())
}
