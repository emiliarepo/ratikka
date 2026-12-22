import {openingData} from '../solid/openings.js'
import type {BufferGeometry,Mesh} from 'three'

type Point={x:number;y:number;z:number}
type WallPoint=Point & {u:number}
type ColourSlice=ReturnType<BufferGeometry['attributes'][string]['array']['slice']>
interface Plane {
  offset:number;faces:WallPoint[][]
  step:number;count:number;levels:number;wall:ColourSlice;style:number
}
export interface SurveyBuilding {
  ratu?:number|null;landmark?:string|null;year?:number|null;base:number
}
interface SurveyTile<B> {x:number;z:number;buildings:readonly B[];key?:string}
interface SurveyBuilder<B> {build(tile:SurveyTile<B>,suppress:ReadonlySet<never>):Mesh<BufferGeometry>|null}

// Intersect a fixed window-field abscissa with the original triangles. A
// surveyed wall can lean by several cm, even across a single large diagonal.
function column(p:Plane,u:number,y:number){
  const spans:[Point,Point][]=[]
  for(const tri of p.faces){
    const hits:Point[]=[]
    for(let i=0;i<3;i++){
      const a=tri[i],b=tri[(i+1)%3]
      if((a.u<u)===(b.u<u))continue
      const t=(u-a.u)/(b.u-a.u)
      hits.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t})
    }
    if(hits.length===2){
      const [a,b]=hits
      spans.push(a.y<=b.y?[a,b]:[b,a])
    }
  }
  spans.sort(([a],[b])=>a.y-b.y)
  const run:Point[]=[]
  for(const [a,b] of spans){
    const prev=run.at(-1)
    if(prev&&(a.y>prev.y+.02||Math.hypot(a.x-prev.x,a.z-prev.z)>.025)){
      if(prev.y>=y)break
      run.length=0
    }
    if(!run.length)run.push(a)
    run.push(b)
  }
  const last=run.at(-1)
  if(!last||run[0].y>y||last.y<y)return
  return {bottom:run[0].y,top:last.y,point(h:number){
    for(let i=1;i<run.length;i++){
      const a=run[i-1],b=run[i]
      if(h>b.y)continue
      const t=Math.max(0,(h-a.y)/Math.max(.00001,b.y-a.y))
      return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}
    }
    return last
  }}
}

// Allowed outward bearings, degrees from local +Z towards +X. Restrict work to
// street elevations. The survey buildings and other landmark kits are absent.
const streets:Readonly<Partial<Record<number,readonly number[]>>>={
  285:[-87],286:[-87],291:[-87,29],295:[-149,-87],305:[3,93],375:[-87,3],
  287:[34],288:[40],289:[79,3],290:[93],360:[-110],361:[-120],
  362:[-120],377:[60,3],379:[63],378:[60],380:[-120],248:[-87],
  228:[-87],231:[-87,-177],2104:[-20],2106:[-20],2101:[3,93],
  2128:[-87,3],2112:[93,-177],2123:[93],2127:[93],2122:[93],
  2418:[3],2409:[3],2421:[3],2423:[3]
}

// Read the renderer's fieldInfo directly, keeping both its quantised phase
// and the true horizontal tangent. No independent estimate of storey height,
// bay count, swatch or suppression rules. No GPU upload of this temporary mesh.
function walls<B extends SurveyBuilding>(builder:SurveyBuilder<B>,tile:SurveyTile<B>,b:B){
  const directions=b.ratu==null?undefined:streets[b.ratu]
  if(!directions||b.landmark||!b.year||b.year>1990)return []
  const mesh=builder.build({x:tile.x,z:tile.z,buildings:[b]},new Set())
  if(!mesh)return []
  const {position,normal,fieldInfo:f,color,houseInfo}=mesh.geometry.attributes
  const planes=new Map<number,Plane>()
  const data=openingData(mesh.geometry)
  for(let i=0;i<position.count;i+=3){
    const nx=normal.getX(i),nz=normal.getZ(i),theta=Math.atan2(nx,nz)*180/Math.PI
    if(Math.abs(normal.getY(i))>.009||!f.getW(i)||
       !directions.some(d=>Math.cos((theta-d)*Math.PI/180)>.945))continue
    const key=Math.floor(Math.abs(houseInfo.getW(i))/4)
    if(!key)continue
    let p=planes.get(key)
    if(!p){
      p={offset:key,faces:[],step:0,count:f.getW(i),
        levels:f.getZ(i),wall:color.array.slice(i*3,i*3+3),style:houseInfo.getX(i)}
      planes.set(key,p)
    }
    const tri=[]
    for(let v=i;v<i+3;v++){
      const y=position.getY(v)
      if(f.getY(v)>1)p.step=(y-b.base)/f.getY(v)
      tri.push({x:position.getX(v),z:position.getZ(v),y,u:f.getX(v)})
    }
    p.faces.push(tri)
  }
  mesh.geometry.dispose()
  const result=[]
  for(const p of planes.values()){
    if(!p.step||p.count>60)continue
    const {step,count}=p
    for(let i=0;i<count;i++){
      const at=[i+.012,i+.5,i+.988]
      const samples=at.map(t=>column(p,t,b.base+step*1.52)).filter(s=>s!==undefined)
      if(samples.length!==3)continue
      const [a,{x:X,z:Z},c]=samples.map(s=>s.point(b.base+step*1.52))
      const dx=c.x-a.x,dz=c.z-a.z,len=Math.hypot(dx,dz),pitch=len/.976
      if(pitch<2.06||pitch>4.5||Math.hypot((a.x+c.x)/2-X,(a.z+c.z)/2-Z)>.028)continue
      // Exclude parallel courtyard walls behind street-facing wings.
      if((b.ratu===231&&X>258&&Z> -649)||(b.ratu===228&&X>266)||
         (b.ratu===285&&X> -29)||(b.ratu===289&&X<70)||(b.ratu===290&&X<73))continue
      const top=Math.min(...samples.map(s=>s.top))
      const ground=samples.every(s=>s.bottom<=b.base+.2)
      const levelEdge=samples.every(s=>s.top-top<.055)
      const admitted=Array.from({length:p.levels},(_,j)=>!data||data[4*(p.offset+i*p.levels+j)]>0)
      result.push({admitted,levelEdge,point:samples[1].point,p:{levels:p.levels,wall:p.wall,style:p.style,count,step,pitch,nx:-dz/len,nz:dx/len},i,X,Z,top,ground})
    }
  }
  return result
}

export function survey<B extends SurveyBuilding>(builder:SurveyBuilder<B>){
  const cache=new WeakMap<SurveyTile<B>,{b:B;bays:ReturnType<typeof walls<B>>}[]>()
  return (tile:SurveyTile<B>)=>{
    const cached=cache.get(tile)
    if(cached)return cached
    const rows=tile.buildings.filter(b=>b.ratu!=null&&streets[b.ratu])
      .map(b=>({b,bays:walls(builder,tile,b)}))
    cache.set(tile,rows)
    return rows
  }
}

// Optional near-material hook. Preserve the signed narrow-bay flag in W.
// Only the sash lies in the masonry plane. Reveals and interiors keep parallax.
export function sashFlag(b:Omit<SurveyBuilding,'base'>){
  return b.ratu!=null&&streets[b.ratu]&&!b.landmark&&b.year&&b.year<=1990?2:1
}
export function alignSashes(source:string){
  return source.replace('float rail=historic',`
    vec2 sash=mix(inset,uv,step(1.5,abs(vType.w))*(1.-smoothstep(65.,125.,dist)));
    float rail=historic`)
    .replaceAll('line(abs(inset.x-', 'line(abs(sash.x-')
    .replace('line(abs(abs(inset.x-', 'line(abs(abs(sash.x-')
    .replace('line(abs(inset.y-', 'line(abs(sash.y-')
}
