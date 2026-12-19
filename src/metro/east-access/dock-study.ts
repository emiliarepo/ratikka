import {record,list} from '../../core/rc.js'
import {hertsiArtEdge,hertsiLocal,HERTSI_LEVELS,HERTSI_PLATFORM_ART} from '../hertsi/survey.js'
import {itisLocal,ITAKESKUS,platformY,westPlatformEdge} from '../itakeskus/layout.js'
import type {ItisBoardNear} from '../itakeskus/platform.js'
import {islandLength,siiliEdges,siiliLocal,siiliStudyLevels,SIILITIE} from '../siilitie/survey.js'
import type {SiiliDeckEdges} from '../siilitie/model.js'
import type {Point} from '../stations/frame.js'

type Rail=readonly [number,number,number,number] // s, x, y, z
type Witness={
  stationId:string
  side:'left'|'right'
  platform:Point
  fromPoint:Point
  toPoint:Point
  publicAccess:false
  s:number
  points:readonly Rail[]
}
type StudyRoute={direction:0|1;line:'M1'|'M2';edges:readonly Witness[]}
export type ReleaseDockRoute=Omit<StudyRoute,'edges'>&{edges:readonly Omit<Witness,'publicAccess'>[]}
type Axis=(p:Point)=>Point
type Interval=readonly [number,number]
export const eastDockStudyShas=[
  'c65b97df53011f1cd46db2349a48e470bacb584ad1f071ea4d71287a66d354be',
  'a6a3c12913c64d430cd812cd5068cd8c4f3bad6dc449999af16582817384aa0c',
] as const

const witnessedBase='ba06425b4070e213e52fc7480f7cab57cc8a4b04ee9acbc956ce9e8554435612'

/** Called only after byte verification. A separate render witness cannot
 * carry any passenger-service authority or substitute for raw metro data. */
export function readEastDockWitness(v:unknown,digest:string){
  if(!record(v)||v.schema!=='ratikka:east16-rail-study:v1'||v.renderOnly!==true||
     v.allowGameLoader!==false||v.allowMovement!==false||v.allowPublicEntry!==false||
     v.baseSha!==witnessedBase||!list(v.renderRoutes)||v.renderRoutes.length!==2)
    throw Error('Wrong sealed eastern drawing witness')
  const rows:StudyRoute[]=[]
  for(const [direction,tapes] of v.renderRoutes.entries()){
    if(!list(tapes)||tapes.length!==2)throw Error('Missing line-owned drawing tapes')
    for(const t of tapes){
      if(!record(t)||t.direction!==direction||t.line!=='M1'&&t.line!=='M2'||
         !list(t.newBoardingEdges)||t.newBoardingEdges.length!==3||!list(t.centresWithQualifiedProfile))
        throw Error('Invalid rail-facing drawing data')
      const points=t.centresWithQualifiedProfile
      const isPoint=(p:unknown):p is Point=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
      const isRail=(p:unknown):p is Rail=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)
      if(!points.every(isRail))throw Error('Non-finite private drawing tape')
      const edges=t.newBoardingEdges.map((w):Witness=>{
        if(!record(w)||typeof w.s!=='number'||!Number.isFinite(w.s)||typeof w.stationId!=='string'||
           (w.side!=='left'&&w.side!=='right')||w.publicAccess!==false||
           !isPoint(w.platform)||!isPoint(w.fromPoint)||!isPoint(w.toPoint))
          throw Error('Missing physical study berth')
        const berth=w.s
        return {s:berth,stationId:w.stationId,side:w.side,publicAccess:false,platform:w.platform,
          fromPoint:w.fromPoint,toPoint:w.toPoint,points:points.filter(p=>Math.abs(p[0]-berth)<=220)}
      })
      rows.push({direction:direction===0?0:1,line:t.line,edges})
    }
  }
  return {fit:eastDockStudy(digest,rows),rows}
}
export async function publishedEastDock(){
  const {releaseDockRoutes}=await import('./dock-release-witness.js')
  const rows:StudyRoute[]=releaseDockRoutes.map(row=>({...row,edges:row.edges.map(w=>({...w,publicAccess:false}))}))
  return {fit:eastDockStudy(eastDockStudyShas[1],rows),rows}
}
const calm=(a:number)=>{
  a=Math.min(1,Math.max(0,a))
  return a*a*(3-2*a)
}

function face(routes:readonly StudyRoute[],stationId:string,direction:0|1,side:'left'|'right',y:number,
    local:Axis,lo:number,hi:number){
  const witnesses=routes.filter(r=>r.direction===direction).map(r=>r.edges.find(e=>e.stationId===stationId))
  if(witnesses.length!==2||witnesses.some((w,i)=>!w||w.side!==side||w.publicAccess!==false||
     w.fromPoint[1]!==y||w.toPoint[1]!==y||w.platform[1]!==y||
     [w.platform,w.fromPoint,w.toPoint].some(p=>p.length!==3||!p.every(Number.isFinite))||
     i&&[w.fromPoint,w.toPoint,w.platform].some((p,j)=>JSON.stringify(p)!==
       JSON.stringify([witnesses[0]?.fromPoint,witnesses[0]?.toPoint,witnesses[0]?.platform][j]))))
    throw Error('Unresolved art-to-rail interpretation: '+stationId+' '+direction)
  const {platform,fromPoint,toPoint}=witnesses[0]!
  const [x0,,z0]=local(fromPoint),[x1,,z1]=local(toPoint),[centre,,v]=local(platform)
  const slope=(z1-z0)/(x1-x0)
  const fit=(x:number)=>z0+(x-x0)*slope
  if(Math.abs(x0-x1)<100||Math.abs(slope)>.018||v<lo||v>hi||Math.abs(fit(centre)-v)>.003||
     Math.min(x0,x1)>centre-43||Math.max(x0,x1)<centre+43)
    throw Error('Unexpected datum, chirality or berth extent: '+stationId+' '+direction)
  return {witnesses:witnesses as Witness[],centre,fit}
}

function endFace(witnesses:readonly Witness[],local:Axis,centre:number,y:number,
   bounds:Interval,fit:(x:number)=>number,old:(x:number)=>number,inward:-1|1,label:string){
  const [a,b]=bounds, size=Math.ceil((b-a)/.23),step=(b-a)/size
  const safe=new Float64Array(size+1).fill(-Infinity)
  for(const w of witnesses){
    const points=w.points
    if(!Number.isFinite(w.s)||!points||points.length<60||points.some((p,i)=>p.length!==4||!p.every(Number.isFinite)||i>0&&p[0]<=points[i-1][0]))
      throw Error('Missing native approach tape for '+label)
    function sample(s:number):Point{
      let lo=0,hi=points.length-1
      while(hi-lo>1){
        const i=(lo+hi)>>1
        if(points[i][0]<=s)lo=i
        else hi=i
      }
      const [u,x,y,z]=points[lo],[v,g,h,k]=points[hi],t=(s-u)/(v-u)
      return [x+(g-x)*t,y+(h-y)*t,z+(k-z)*t]
    }
    const sign=w.side==='left'?1:-1
    // Native M300 four-car pivot centres. Use the same +/-7.85 bogies
    // as the actual model; enclose the floor flank through each car body.
    // These local bands are not a route or a train clearance certification.
    for(let s=Math.max(w.s-144,points[0][0]+45);s<=Math.min(w.s+144,points.at(-1)![0]-45);s+=.24){
      for(const car of [-33.11,-11.055,11.055,33.11]){
        const A=sample(s+car-7.85),B=sample(s+car+7.85)
        const [dx,dy,dz]=A.map((v,i)=>B[i]-v),m=Math.hypot(dx,dy,dz),xz=Math.hypot(dx,dz)
        const p=(u:number)=>local([
          (A[0]+B[0])/2+u*dx/m+1.635*sign*dz/xz,
          (A[1]+B[1])/2+u*dy/m+1.1*xz/m,
          (A[2]+B[2])/2+u*dz/m-1.635*sign*dx/xz,
        ])
        const U=p(-11.03),V=p(11.03)
        const u=Math.min(U[0],V[0]),v=Math.max(U[0],V[0])
        for(let i=Math.max(0,Math.ceil((u-a)/step));i<=Math.min(size,Math.floor((v-a)/step));i++){
          const t=(a+i*step-U[0])/(V[0]-U[0]),h=U[1]+(V[1]-U[1])*t
          if(Math.abs(h-y)>.62)continue
          const z=U[2]+(V[2]-U[2])*t
          safe[i]=Math.max(safe[i],inward*z)
        }
      }
    }
  }
  const base=(x:number)=>{
    const d=Math.min(centre-43-a,b-centre-43)
    if(d<6)throw Error('Art study cannot tie deck ends without altering the certified berth')
    const mix=1-calm((Math.abs(x-centre)-43)/Math.min(d,14))
    const z=old(x)
    return z+(fit(x)-z)*mix
  }
  const guard=Float64Array.from(safe,(edge,i)=>{
    const adjust=edge-inward*base(a+i*step)
    return adjust>0?adjust+.014:0
  })
  // Only recede the rail-facing platform skirt as far as the measured
  // silhouette asks. Blend smoothly; do not make a hole at each sweep pose.
  for(let i=1;i<=size;i++)guard[i]=Math.max(guard[i],guard[i-1]-.34*step)
  for(let i=size-1;i>=0;i--)guard[i]=Math.max(guard[i],guard[i+1]-.34*step)
  for(let i=0;i<=size;i++){
    const x=a+i*step,g=guard[i]
    if(g>2.65||Math.abs(x-centre)<41&&g>.012)
      throw Error(`Provisional rolling envelope would intrude on ${label} boarding at station x=${x.toFixed(3)} by ${g.toFixed(3)}m`)
  }
  return (x:number)=>{
    const q=Math.max(0,Math.min(size,(x-a)/step)),i=Math.min(size-1,Math.floor(q)),t=q-i
    return base(x)+inward*(guard[i]+(guard[i+1]-guard[i])*t)
  }
}

/** Additional study-only appearance. No authority, package state, active
 * renderer, terrain, route or save changes; this is never an app input. */
export function eastDockStudy(digest:string,routes:readonly StudyRoute[]){
  if(!eastDockStudyShas.some(sha=>sha===digest)||routes.length!==4||
     !([0,1] as const).every(dir=>(['M1','M2'] as const).every(line=>routes.some(r=>r.direction===dir&&r.line===line))))
    throw Error('Wrong offline eastern railway study')
  const make=(station:string,dir:0|1,side:'left'|'right',y:number,local:Axis,clip:Interval,
      bounds:Interval,inward:-1|1,old:(x:number)=>number)=>{
    const f=face(routes,station,dir,side,y,local,...clip)
    return endFace(f.witnesses,local,f.centre,y,bounds,f.fit,old,inward,station+'/'+dir)
  }
  const siiliE=make(SIILITIE,0,'left',siiliStudyLevels.platform,siiliLocal,[2.9,4.2],[-islandLength,0],-1,x=>siiliEdges(x).max)
  const siiliW=make(SIILITIE,1,'left',siiliStudyLevels.platform,siiliLocal,[-3.9,-2.8],[-islandLength,0],1,x=>siiliEdges(x).min)
  const itisE=make(ITAKESKUS,0,'right',platformY,itisLocal,[16.3,17.1],[-46.52,88.14],1,()=>15.99)
  const itisW=make(ITAKESKUS,1,'left',platformY,itisLocal,[-1.2,-.7],[-45.88,90.55],1,westPlatformEdge)
  const {west,east}=HERTSI_PLATFORM_ART,y=HERTSI_LEVELS.platform
  const hertsiE=make('1000109',0,'left',y,hertsiLocal,[5.6,6.3],[west,east],-1,x=>hertsiArtEdge(x,1))
  const hertsiW=make('1000109',1,'left',y,hertsiLocal,[-5.3,-4.5],[west,east],1,x=>hertsiArtEdge(x,-1))
  const siili:SiiliDeckEdges=x=>({min:siiliW(x),max:siiliE(x)})
  const itis:ItisBoardNear=(island,x)=>island==='west'?itisW(x):itisE(x)
  const hertsi:typeof hertsiArtEdge=(x,side)=>side>0?hertsiE(x):hertsiW(x)
  return {siili,itis,hertsi}
}
