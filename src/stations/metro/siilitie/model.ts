import {complete} from '../../../core/works.js'
import {platformLightSteps} from '../../parts/platforms/illumination.js'
import {initialLevel} from '../../../render/levels.js'
import {Group,Mesh,MeshBasicMaterial} from 'three'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {Batch,type Point,type Obstacle} from '../../parts/platforms/frame.js'
import {siiliMaterialMaps,siiliSigns} from './materials.js'
import {aroundSiiliLift,createSiiliLiftView} from './lift-view.js'
import {contactShadows,validator} from '../kamppi/materials.js'
import type {DepartureScreen} from '../../parts/access/street-portal.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {siiliWalk} from './path.js'
import {siiliLiftCar} from './lift.js'
import {aVestibule,aWings,aApronLines,bApron,siiliApronY,siiliSillY} from './surface.js'
import {SIILITIE,islandLength,siiliBearing,siiliEdges,siiliMainBank,siiliStudyLevels,siiliThresholds,
  siiliUpper,siiliWorld,type SiiliLevels} from './survey.js'

const iron=0x323d42,painted=0x455158,steel=0x909a9b,trim=0xb1b5b3,black=0x232e30
const stone=0x8c8981,carbon=0x454947,white=0xffefcf,red=0xe9432c
const ultra=initialLevel.passes===3
const west=-islandLength,coverWest=-121.5,coverEast=30.25
type Tier='light'|'high'

export const siiliDepartureScreens:readonly DepartureScreen[]=[
  {at:siiliWorld([4.055,siiliStudyLevels.platform+1.18,-1.43]),bearing:siiliBearing,width:1.41,wall:true},
]

export type SiiliDeckEdges=(x:number)=>{min:number;max:number}
export function createSiilitieStudy(...args:Parameters<typeof siilitieSteps>){
  return complete(siilitieSteps(...args))
}

export function* siilitieSteps(quality:Tier,levels:SiiliLevels=siiliStudyLevels,fitted?:SiiliDeckEdges){
  const high=quality==='high',group=new Group(),obstacles:Obstacle[]=[]
  group.name='Siilitie · Igelkottsvägen'
  const {platform:deck,a:basis,b:bLow,top}=levels
  const maps=siiliMaterialMaps()
  const hard=new Batch(siiliWorld),shade=contactShadows(siiliWorld)
  const tiles=new Batch(siiliWorld,maps.floor,undefined,([x,,z])=>[x/2.5,z/2.4])
  const wood=new Batch(siiliWorld,maps.soffit,undefined,([x,,z])=>[x/5.72,(z+1.23)/5.44])
  const info=new Batch(siiliWorld,maps.info),brushed=new Batch(siiliWorld,maps.steel)
  const screen=new Batch(siiliWorld,maps.screen),gabion=new Batch(siiliWorld,maps.gabion),glass=new Batch(siiliWorld,maps.pane)
  const webs=new Batch(siiliWorld,maps.web)
  const rock=new Batch(siiliWorld,maps.rock)
  const {face:label,finishing:finishLabels}=siiliSigns()
  const box=hard.box.bind(hard)
  // Siilitie has a dark reddish ceiling with large round openings. Phones keep the lighter one.
  const wide=ultra?1.32:1,tan=ultra?0xc6bdb9:0xffffff
  const skylights=([[-113,1.66,.14],[-94,1.48,-1.34],[-77.6,1.78,.16],[-59,1.36,1.3],
    [-50.1,1.48,-1.37],[-32,1.73,.16],[-19.2,1.48,1.25]] as const).map(([x,r,z])=>[x,r*wide,z] as const)
  const benches=[-101,-80,-57,-36,-12],lightPanelX=-59.6
  const bell=(d:number)=>Math.exp(-d*d)
  function daylight(x:number,z:number){
    let light=0
    for(const [p,r,v] of skylights)if(Math.abs(x-p)<8)
      light+=bell((x-p)/(r*1.7))*bell((z-v)/2.3)
    return light
  }
  function soffitLight(x:number,z:number){
    const panels=.5+.5*Math.cos((x-.51)*2.19)
    return .30+.21*daylight(x,z)+.87*bell((z-5.3)/1.87)+.49*bell((z+5)/1.6)+
      .16*panels*bell((Math.abs(z)-1.4)/.6)+.16*panels*bell((z-5)/2)+.32*bell((x+122)/6)
  }
  function finish(batch:Batch,a:number,b:number,y:number,d:number,e:number,tint:number,light:(x:number,z:number)=>number,breaks?:readonly number[]){
    const n=Math.ceil((b-a)/(batch===wood?.93:.67)),m=Math.ceil((e-d)/.73)
    const cuts=breaks??Array.from({length:m+1},(_,j)=>d+(e-d)*j/m)
    for(let i=0;i<n;i++)for(let j=0;j<cuts.length-1;j++){
      const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n,l=cuts[j],r=cuts[j+1]
      batch.quad([u,y,l],[v,y,l],[v,y,r],[u,y,r],tint,[light(u,l),light(v,l),light(v,r),light(u,r)])
    }
  }
  const road=(a:number,b:number,y:number,d:number,e:number,breaks?:readonly number[])=>{
    finish(tiles,a,b,y,d,e,0xfffcf9,(x,z)=>y===deck?
      .27+.34*bell((x-27)/3)+.43*bell((x-17)/8)*bell((z-2.4)/.79)+.42*bell((z-.45)/1.63)
        +.12*Math.cos((x-1.2)*1.31)**2-.22*bell((x-6.57)/3.3)*bell((z+.46)/.51):
      .23+1.02*bell((x-46.8)/1.65)+.32*bell((z-1.1)/1.6)+.41*bell((z-7.2)/2.7),breaks)
  }
  const ceiling=(a:number,b:number,y:number,d:number,e:number,tint=0xffffff)=>{
    finish(wood,a,b,y,d,e,tint,(x,z)=>y===top?soffitLight(x,z):
      .4+.18*Math.cos((x-1.2)*1.31)**2+.59*bell((z-2.34)/.63)+.39*bell((z+1.7)/.5)+.6*bell((x-33)/2))
  }
  function poster(a:Point,b:Point,h:number){
    info.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff)
  }
  const panel=(a:Point,b:Point,h:number,tint=0xffffff)=>{
    brushed.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],tint,[.57,.82,1.19,.92])
  }
  const window=(a:Point,b:Point,h:number,tint=0xaac7cf)=>{
    glass.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],tint,[.64,.77,1.08,1.1])
  }
  function round(x:number,y:number,z:number,r:number,color:number,brightness:number){
    const n=high?28:16
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,p=(q:number):Point=>[x+r*Math.cos(q),y,z+r*Math.sin(q)]
      hard.quad([x,y,z],p(a),p(b),p(b),color,[brightness,brightness,brightness,brightness])
    }
  }
  function stoneWall(x:number,end:number,d:number,e:number,base:number,cap:number){
    const ll=Math.hypot(end-x,e-d)
    gabion.quad([x,base,d],[end,base,e],[end,cap,e],[x,cap,d],0xffffff,[.68,.74,1.17,1.14],
      ll/1.82,(cap-base)/1.82,base/1.82)
  }
  function metroMark(a:Point,b:Point,h:number){
    const shape=[[[.11,.1],[.28,.1],[.28,.53],[.11,.85]],
       [[.11,.85],[.28,.85],[.5,.51],[.5,.28]],
       [[.5,.28],[.5,.51],[.72,.85],[.89,.85]],
       [[.89,.85],[.72,.53],[.72,.1],[.89,.1]]]
    const p=([u,v]:number[]):Point=>[a[0]+(b[0]-a[0])*u,a[1]+h*v,a[2]+(b[2]-a[2])*u]
    for(const [u,v,w,z] of shape)hard.quad(p(u),p(v),p(w),p(z),0xfff9ea,[1.44,1.44,1.44,1.44])
  }
  function boardEdge(a:Point,b:Point){
    const under=([x,y,z]:Point):Point=>[x,y-1.16,z]
    hard.quad(under(a),under(b),b,a,0x7d7b6e,[.65,.65,.95,.94])
  }
  function cylinder(x:number,z:number,y:number,rad:number,height:number,color:number){
    const n=high?12:8
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n
      const p=(t:number,d:number):Point=>[x+rad*Math.cos(t),y+d,z+rad*Math.sin(t)]
      const l=.54+.5*Math.sqrt(.5+.5*Math.cos(a+.7))
      hard.quad(p(a,0),p(b,0),p(b,height),p(a,height),color,[l*.87,l*.87,l,l])
    }
  }
  function longGlazing(a:number,b:number,z:number,y:number,h:number,bay=1.09){
    const n=Math.ceil((b-a)/bay),w=(b-a)/n
    box((a+b)/2,y,z,b-a,.115,.14,iron)
    box((a+b)/2,y+.68*h,z,b-a,.04,.055,iron)
    box((a+b)/2,y+h-.07,z,b-a,.09,.11,iron)
    for(let i=0;i<n;i++){
      const p=a+i*w
      box(p,y,z,.055,h,.065,iron)
      window([p+.034,y+.12,z],[p+w-.026,y+.12,z],h-.22)
      if(high&&i%3===0)box(p+.04,y+.15,z-.048,.014,h-.3,.017,0x899b9d)
    }
    box(b,y,z,.07,h,.085,iron)
  }

  function bin(x:number,y:number,z:number,r=.162){
    cylinder(x,z,y,r*.92,.096,iron)
    cylinder(x,z,y+.096,r,.684,steel)
    cylinder(x,z,y+.78,r*1.04,.046,trim)
    round(x,y+.827,z,r*1.04,trim,1)
    round(x,y+.829,z,r*.84,black,.38)
  }
  for(let i=0,n=Math.ceil(islandLength/(fitted?.5:1.2));i<n;i++){
    const a=west+islandLength*i/n,b=west+islandLength*(i+1)/n
    const edge=fitted??siiliEdges,l=edge(a),r=edge(b)
    const floorLight=(x:number,z:number)=>{
      const shade=benches.reduce((n,u)=>n+.82*bell(((x-u)/1.41)**3)*bell((z-.16)/1.18),0)
      const glow=.31+.89*daylight(x,z)+.26*bell((Math.abs(z)-1.51)/.9)+.58*bell((x+127)/8)
        +.66*bell((x-lightPanelX)/1.44)*bell((Math.abs(z)-1.36)/.83)
      return (glow+1.16*bell((Math.abs(z)-2.94)/.65)*(.55+.45*Math.cos(1.09*x)))*(1-shade)
    }
    const row=(x:number,z:number):Point=>[x,deck,z]
    const strip=(p:number,q:number,u:number,v:number,tint:number)=>{
      tiles.quad(row(a,p),row(b,q),row(b,v),row(a,u),tint,[floorLight(a,p),floorLight(b,q),floorLight(b,v),floorLight(a,u)])
    }
    strip(-.52,-.52,.84,.84,0xebecf1)
    if(fitted)hard.quad([a,deck-.92,l.min],[b,deck-.92,r.min],[b,deck-.92,r.max],[a,deck-.92,l.max],stone)
    for(const k of ['min','max'] as const){
      const d=k==='min'?1:-1,inside=.16-d*.68
      strip(inside,inside,l[k]+1.16*d,r[k]+1.16*d,0xe5e8ed)
      strip(l[k]+1.16*d,r[k]+1.16*d,l[k]+.62*d,r[k]+.62*d,0xc0beba)
      strip(l[k]+.62*d,r[k]+.62*d,l[k],r[k],0xffefda)
      hard.quad([a,deck-.92,l[k]],[b,deck-.92,r[k]],[b,deck,r[k]],[a,deck,l[k]],0x777b79)
      for(const [offset,w,tint] of [[.62,.041,0xe7d887],[1.16,.019,0xc3ddc5]]){
        const edge=(x:number,v:number,t:number):Point=>[x,deck+.004,v+t*d]
        hard.quad(edge(a,l[k],offset),edge(b,r[k],offset),edge(b,r[k],offset+w),edge(a,l[k],offset+w),tint)
      }
    }
  }
  if(!fitted)box(west/2,deck-1.24,.08,-west,1.21,4.62,stone)
  else for(const x of [west,0]){
    const {min,max}=fitted(x)
    hard.quad([x,deck-.92,min],[x,deck-.92,max],[x,deck,max],[x,deck,min],stone)
  }
  box(west/2,deck+.003,.16,-west,.004,.025,0x787777)
  for(const x of benches){
    for(const u of [-.88,.88])box(x+u,deck+.362,.16,.054,.062,1.28,steel)
    for(const side of [-1,1]){
      const z=.16+side*.43
      for(const u of [-.88,.88]){
        cylinder(x+u,z,deck,.062,.41,steel)
        cylinder(x+u,z,deck,.11,.016,trim)
        shade.shadow(x+u,z,deck+.006,.46,.39)
      }
      box(x,deck+.37,z,2.32,.05,.106,iron)
      const profile=[[.69,.432],[.659,.47],[.56,.457],[.45,.448],[.34,.449],[.267,.484],[.225,.566],[.206,.68],[.183,.79],[.16,.832]]
      for(let i=1;i<profile.length;i++){
        const [v,y]=profile[i-1],[w,h]=profile[i],l=i===1||i===5?1.27:i>=6?.75:1
        const seat=(u:number,z:number,y:number):Point=>[x+u,deck+y,.16+side*z]
        for(let j=0;j<4;j++){
          const a=j*.59-1.18,b=a+.576
          const p=seat(a,v,y),q=seat(b,v,y),r=seat(b,w,h),t=seat(a,w,h)
          hard.quad(p,q,r,t,j%2?0xdbb686:0xe9c5a1,[l*.64,l*.72,l*1.1,l])
          const low=(a:Point):Point=>[a[0],a[1]-.027,a[2]-side*.017]
          if(i===1)hard.quad(p,q,low(q),low(p),0x926545)
          if(i===profile.length-1)hard.quad(t,r,low(r),low(t),0xab8058)
          if(i>=2&&i<=6){
            const seam=(pt:Point):Point=>[pt[0],pt[1]+.003,pt[2]+side*.003]
            hard.quad(seam(p),seam(q),seam([q[0],q[1]+.003,q[2]-side*.011]),
              seam([p[0],p[1]+.003,p[2]-side*.011]),0x795335)
          }
          hard.quad(p,t,low(t),low(p),0xa77b54)
          hard.quad(q,r,low(r),low(q),0xa77b54)
          hard.quad(low(p),low(q),low(r),low(t),0x837266)
        }
      }
      if(x===-12||x===-57)bin(x-1.33,deck,.16+side*.17)
    }
    for(const dx of [-.84,-.27,.27,.84]){
      const [xw,,zw]=siiliWorld([x+dx,deck,.16])
      obstacles.push({stationId:SIILITIE,x:xw,z:zw,radius:.48})
    }
  }
  for(const z of [-2.26,-1.27,0,1.27,2.52])box(west+.11,deck,z,.09,1,.065,steel)
  for(const h of [.28,.66,1.01])box(west+.11,deck+h,.13,.06,.045,4.73,steel)
  // Partial canopy: trim and soffit physically wind around circular apertures.
  const rockSide=-8.55,screenSide=8.91
  const covering=screenSide-rockSide
  const lid=(a:number,b:number,l:number,r:number)=>{
    ceiling(a,b,top,l,r,tan)
    const y=top+1.1
    hard.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],0x697077)
  }
  let end=coverWest
  for(const [x,r,zc] of skylights){
    const inset=r+.65
    lid(end,x-inset,rockSide,screenSide)
    lid(x-inset,x+inset,rockSide,zc-inset)
    lid(x-inset,x+inset,zc+inset,screenSide)
    const n=high?40:24
    for(let i=0;i<n;i++){
      const t=i*Math.PI*2/n,u=(i+1)*Math.PI*2/n
      const hole=(v:number,y:number,d:number=r):Point=>[x+d*Math.cos(v),y,zc+d*Math.sin(v)]
      const square=(v:number):Point=>hole(v,top,inset/Math.max(Math.abs(Math.cos(v)),Math.abs(Math.sin(v))))
      const ring:Point[]=[square(t),square(u),hole(u,top),hole(t,top)]
      wood.quad(ring[0],ring[1],ring[2],ring[3],tan,ring.map(([a,,b])=>soffitLight(a,b)))
      const up=([x,,z]:Point):Point=>[x,top+1.1,z]
      hard.quad(up(square(t)),up(square(u)),hole(u,top+1.1),hole(t,top+1.1),0x697077)
      const rim=top-.025,cap=top+1.34
      hard.quad(hole(t,rim,r+.095),hole(u,rim,r+.095),hole(u,rim),hole(t,rim),0x242632)
      hard.quad(hole(t,rim),hole(u,rim),hole(u,cap),hole(t,cap),0xf3f5ff,
        [1.16+.1*Math.sin(t),1.16+.1*Math.sin(u),.76,.76])
      hard.quad(hole(t,cap),hole(u,cap),hole(u,cap+.12),hole(t,cap+.12),iron)
      hard.quad([x,cap+.12,zc],hole(t,cap+.12),hole(u,cap+.12),[x,cap+.12,zc],0xe8f5ff,[1.44,1,1,1.44])
      hard.quad(hole(t,cap,r+.08),hole(u,cap,r+.08),hole(u,top+1.07,r+.08),hole(t,top+1.07,r+.08),painted)
    }
    for(const offset of [-.61,0,.61])
      box(x+offset,top+1.392,zc,.043,.066,2*Math.sqrt(r*r-offset*offset),0x8c949d)
    end=x+inset
  }
  lid(end,coverEast,rockSide,screenSide)
  const span=coverEast-coverWest,mid=(coverEast+coverWest)/2
  for(const z of [rockSide,screenSide]){
    box(mid,top-.12,z,span,1.26,.26,black)
    box(mid,top+1.15,z,span,.12,.43,steel)
    box(mid,deck-1.52,z,span,.69,.23,carbon)
    const inner=z>0?z-.14:z+.14
    box(mid,deck-.83,inner,span,.12,.31,iron)
    for(const h of [.11,1.88]){
      const a=z>0?coverWest:-18
      box((a+coverEast)/2,deck+h,inner,coverEast-a,.043,.05,iron)
    }
  }
  for(const s of [coverWest,coverEast]){
    box(s,top-.04,.18,.19,1.24,covering,iron)
    for(let i=0;i<8;i++){
      const d=rockSide+covering*i/8
      screen.quad([s-.11,top,d],[s-.11,top,d+covering/8],[s-.11,top+1.18,d+covering/8],
        [s-.11,top+1.18,d],0xf4f8ff,undefined,1,10)
    }
  }
  const count=Math.ceil(span/2.87)
  for(let i=0;i<count;i++){
    const a=coverWest+span*i/count,b=coverWest+span*(i+1)/count
    for(const z of a<-17?[screenSide]:[screenSide,rockSide]){
      const y=deck-.82,outer=z+.12*Math.sign(z),inner=z-.19*Math.sign(z)
      window([a,y,z],[b,y,z],top-y,0xe3edff)
      for(let j=0;j<4;j++){
        const x=a+(b-a)*j/4,v=x+(b-a)/4
        screen.quad([x,y,outer],[v,y,outer],[v,top+1.17,outer],[x,top+1.17,outer],
          0xf6faff,[.64,.72,1.21,1.19],1,(top+1.17-y)/.135)
        webs.quad([x,y,outer],[x,y,inner],[x,top+1.17,inner],[x,top+1.17,outer],
          0xffffff,undefined,1,(top+1.17-y)/.231)
        box(x,y,inner,.047,top-y,.035,0x282e36)
      }
    }
    if(i%2===0)for(const z of a<-17?[screenSide]:[screenSide,rockSide])box(a,deck-.97,z,.16,top-deck+1,.32,iron)
    const x=a+.95
    for(const z of [-1.34,1.44]){
      if(skylights.some(([p,r,v])=>Math.hypot(x-p,z-v)<r+.47))continue
      round(x,top-.006,z,.091,black,.65)
      round(x+.25,top-.006,z,.076,iron,.72)
      round(x+.25,top-.012,z,.048,steel,i%2?1.12:2.4)
      if(i%2===0)round(x,top-.012,z,.066,white,1.81)
    }
  }
  const contour=[[-121.5,16.75],[-109,17.4],[-98,16.9],[-87,17.17],[-75,17.9],[-64,18.05],
    [-53,18.45],[-42,18.19],[-31,17.4],[-23,15.46],[-15,12.9]] as const
  const layers=high?8:5
  const cliff=(x:number,peak:number,j:number):Point=>{
    const t=j/layers
    const fold=Math.sin(x*3.25+j*.76)*.21+Math.cos(x*7.61+j*.77)*.135
    const recess=.34*Math.cos((x+117)*Math.PI/6.8)**8
    return [x+fold,deck-1.42+(peak-deck+1.42)*t+fold*.83,rockSide+.47-1.08*t*t+fold*.66-recess]
  }
  for(let i=1;i<contour.length;i++){
    const [a,y]=contour[i-1],[b,v]=contour[i]
    const n=Math.ceil((b-a)/(high?.63:.94))
    for(let k=0;k<n;k++){
      const left=(j:number)=>cliff(a+(b-a)*k/n,y+(v-y)*k/n,j)
      const right=(j:number)=>cliff(a+(b-a)*(k+1)/n,y+(v-y)*(k+1)/n,j)
      for(let j=0;j<layers;j++){
        const p=left(j),q=right(j),u=right(j+1),t=left(j+1)
        const glow=bell((p[1]-deck-2.86)/.79)
        const light=.19+.36*Math.sin(p[0]*2.33+j*.98)**2+1.76*glow
        rock.quad(p,q,u,t,j%3?0xf9f1f0:0xc2dcff,[light*.55,light*.75,light*1.36,light*1.97],
          (q[0]-p[0])/2.3,.28,j*.28)
      }
    }
  }
  for(let i=0;i<15;i++){
    const x=-117+i*6.8,z=rockSide+.18
    for(const s of [-1,1]){
      const wall=(d:number,t:number):Point=>[x+s*d,deck-1.19+4.11*t,z+.55-.67*t]
      hard.quad(wall(.315,0),wall(.315,1),[x+s*.315,deck+2.92,z-1.1],
        [x+s*.315,deck-1.07,z-.53],0x938e88,[.53,1.3,1,.53])
      hard.quad(wall(.315,0),wall(.315,1),wall(0,1),wall(0,0),0xc5c5c6,[.37,1.45,1.15,.42])
    }
    box(x,deck+2.92,z-.44,.17,.55,.31,black)
    box(x,deck+2.914,z-.63,.63,.039,.96,0xabaaab)
    box(x,deck+2.21,z-.09,.21,.057,.52,steel)
    box(x,deck+2.26,z+.16,.088,.64,.053,iron)
    if(i===14)break
    for(const y of [.94,1.65])box(x+3.4,deck+y,z+.57,6.8,.044,.08,steel)
    if(i%2===0){
      box(x+3.4,deck+.935,z+.57,6.22,.782,.13,0x423e40)
      label([x+.38,deck+1,z+.644],[x+5.52,deck+1,z+.644],.64,'route')
    }else{
      for(let j=0;j<9;j++)box(x+j*.85,deck+.97,z+.57,.039,.71,.04,steel)
    }
  }
  for(const z of [-7.8,8.34]){
    box(mid,deck-1.42,z,span,.33,.23,iron)
    box(mid,deck-1.086,z,span,.046,.179,0xae9e79)
    for(let i=0;i<38;i++)box(coverWest+2+i*4,deck-1.53,z,.061,.55,.067,black)
  }
  for(const x of [-91,-45,-6]){
    box(x,deck,.16,.29,1.31,.78,steel)
    box(x,deck+.015,.16,.32,.045,.83,iron)
    for(const k of [-1,1]){
      const side=.16+k*.397
      box(x,deck+1.02,side,.24,.254,.026,red)
      box(x,deck+1.047,side+.016*k,.071,.156,.016,white)
      box(x+.151*k,deck+1.01,.16,.019,.251,.63,red)
      box(x+.153*k,deck+.47,.16,.018,.34,.62,0x163b59)
      for(let j=0;j<4;j++)box(x+.164*k,deck+.48+j*.083,.16,.008,.061,.55,j%2?white:0x9bc7de)
      const u=x+.173*k
      label([u,deck+1.053,.16+k*.29],[u,deck+1.053,.16-k*.29],.14,'extinguisher')
      box(x+1.31*k,deck+2.877,.16,.036,top-deck-2.877,.038,black)
      const z=.16+.088*k
      label([x-1.63*k,deck+2.338,z],[x+1.63*k,deck+2.338,z],.508,k>0?'right':'left')
    }
    box(x,deck+2.303,.16,3.33,.58,.164,0x22252c)
    const [xw,,zw]=siiliWorld([x,deck,.16])
    obstacles.push({stationId:SIILITIE,x:xw,z:zw,radius:.4})
  }

  yield
  const overhead=concourseSigns(hard,'Siilitie','Igelkottsvägen')
  overhead.hanging([6.1,1.25],[1,0],deck,2.38,['B','Hissi','Hiss','←'],'platform',3.09)
  overhead.hanging([13.5,.46],[1,0],deck,2.74,['A','Siilitie','Igelkottsvägen','↑'],'platform',3.09)
  const signs=new Group()
  const [ox,,oz]=siiliWorld([0,0,0])
  signs.position.set(ox,0,oz)
  signs.rotation.y=Math.PI/2-siiliBearing
  const freeSigns=yield* overhead.finishing(signs)
  group.add(signs)
  yield
  function islandLight(x:number){
    const face=(u:number,h:number,offset:number):Point=>[x+u,deck+h,.355-h*.16+offset]
    for(const side of [-1,1]){
      const z=side*.095
      const panel=(w:number,low:number,high:number,d:number,tint:number,light:number[])=>
        hard.quad(face(-w,low,d),face(w,low,d),face(w,high,d),face(-w,high,d),tint,light)
      panel(.71,.096,2.38,z,0x9ca5ab,[.55,.65,1.19,1.08])
      panel(.636,.31,2.29,z*1.04,0xcac7b2,[.81,.94,1.32,1.21])
      panel(.618,.33,2.272,z*1.08,0xfff1de,[1.34,1.36,1.91,1.82])
      hard.quad(face(.71*side,.096,-.095),face(.71*side,.096,.095),
        face(.71*side,2.38,.095),face(.71*side,2.38,-.095),painted)
      box(x+side*.66,deck,.124,.065,.114,.664,steel)
      box(x+side*.66,deck+.11,-.18,.065,2.244,.062,painted)
      for(const h of [.164,1.59,2.317]){
        const end=face(0,h,-.091)[2]
        box(x+side*.66,deck+h,(end-.18)/2,.048,.04,end+.18,steel)
      }
    }
    for(const h of [.096,2.38])hard.quad(face(-.71,h,-.095),face(.71,h,-.095),face(.71,h,.095),face(-.71,h,.095),iron)
    shade.shadow(x,.16,deck+.004,1.21,.63)
    const [u,,v]=siiliWorld([x,deck,.16])
    obstacles.push({stationId:SIILITIE,x:u,z:v,radius:.71})
  }
  function islandMap(x:number){
    for(const side of [-1,1]){
      const z=.16+side*.112
      box(x,deck+.84,z,1.12,1.64,.075,black)
      poster([x-side*.53,deck+.87,z+side*.045],[x+side*.53,deck+.87,z+side*.045],1.58)
    }
    for(const n of [-1,1])cylinder(x+n*.43,.16,deck,.048,2.5,steel)
    box(x,deck+1,.16,1.1,1.4,.15,iron)
    const [xw,,zw]=siiliWorld([x,deck,.16])
    obstacles.push({stationId:SIILITIE,x:xw,z:zw,radius:.52})
  }
  islandLight(lightPanelX)
  islandMap(-14.5)
  const {end:hallEnd,negative:hn,positive:hp,kiosk}=siiliUpper, htop=deck+3.095
  const forwardGlass=34.8
  const {a,b}=siiliThresholds,face=a.glazedPlane,gTop=basis+3.66,lower=siiliMainBank.lower,upper=siiliMainBank.upper
  const centre=siiliMainBank.centre,laneHalf=siiliMainBank.pitch*1.5
  const wellLeft=centre-laneHalf-.23,wellRight=centre+laneHalf+.23
  for(const f of aroundSiiliLift({start:0,end:siiliMainBank.upper+.026,left:hn,right:hp}))
    road(f.start,f.end,deck,f.left,f.right)
  road(upper+.026,forwardGlass,deck,hn,wellLeft)
  road(upper+.026,forwardGlass,deck,wellRight,hp)
  box(upper-.08,deck+.102,(hn+wellLeft)/2,.05,.034,wellLeft-hn,steel)
  box(upper-.08,deck+.98,(hn+wellLeft)/2,.05,.049,wellLeft-hn,steel)
  for(const z of [hn+.07,wellLeft-.06])box(upper-.08,deck,z,.052,1.03,.047,iron)
  window([upper-.08,deck+.13,hn+.06],[upper-.08,deck+.13,wellLeft-.06],.845)
  for(const z of [wellLeft,wellRight]){
    box((upper+forwardGlass)/2,deck,z,forwardGlass-upper,.12,.064,steel)
    box((upper+forwardGlass)/2,deck+1.01,z,forwardGlass-upper,.058,.075,trim)
    window([upper,deck+.11,z],[forwardGlass,deck+.11,z],.9,0xc3e1e4)
    for(const x of [upper,upper+2.5,forwardGlass])cylinder(x,z,deck,.037,1.02,iron)
    for(const y of [.39,.93])box(upper-.74,deck+y,z,1.5,.037,.046,steel)
    cylinder(upper-1.49,z,deck,.034,.95,steel)
  }
  for(const offset of [-1.5,-.5,.5,1.5]){
    const z=centre+offset*siiliMainBank.pitch
    const allowed=offset>0
    cylinder(upper-1.61,z,deck,.054,1.21,steel)
    shade.shadow(upper-1.61,z,deck+.017,.28)
    cylinder(upper-1.61,z,deck,.089,.028,trim)
    round(upper-1.61,deck+1.211,z,.054,trim,.84)
    box(upper-1.68,deck+.99,z,.042,.154,.092,iron)
    box(upper-1.703,deck+1.04,z,.009,.031,.057,allowed?0x4fe699:0xee382c)
    box(upper-1.55,deck+1.04,z,.04,.119,.078,iron)
    box(upper-1.525,deck+1.074,z,.018,.036,.055,allowed?0xee382c:0x4fe699)
  }
  for(const lane of siiliMainBank.lanes){
    box(upper-.813,deck+.003,lane,1.62,.007,siiliMainBank.pitch-.016,0x858280)
    for(let i=1;i<34;i++){
      const d=lane-.51+.03*i
      box(upper-.815,deck+.01,d,1.593,.003,.012,0xafafab)
    }
    for(const x of [upper-.13,upper-.823,upper-1.53])
      box(x,deck+.013,lane,.017,.002,1.046,0x56595d)
  }
  box(upper-1.88,deck+.002,centre,.49,.005,3.75,0x625e56)
  if(high)for(let i=-16;i<=16;i++)for(const d of [-.123,0,.123])
    round(upper-1.88+d,deck+.009,centre+i*.103,.018,steel,1.12)
  box(lower+.879,basis+.005,centre,.274,.005,3.52,0x625e56)
  if(high)for(let i=-16;i<=16;i++)for(const d of [-.058,.058])
    round(lower+.879+d,basis+.012,centre+i*.103,.018,steel,1.2)
  if(high)for(let i=-17;i<=17;i++)for(let j=-1;j<=1;j++)
    round(upper-1.88+j*.134,deck+.009,centre+i*.103,.018,steel,1)
  ceiling(0,forwardGlass,htop,hn,hp,0xe9e0ca)
  for(const z of [hn,hp]){
    longGlazing(.06,forwardGlass,z,deck,htop-deck)
    const inner=z+(z<0?.073:-.073)
    box(forwardGlass/2,deck+.033,inner,forwardGlass,.054,.037,trim)
    box(forwardGlass/2,deck+2.068,inner,forwardGlass,.014,.026,steel)
    for(const x of [30.59,31.72]){
      box(x,deck+.021,inner,.075,2.273,.069,iron)
      cylinder(x+.064,inner+(z<0?.069:-.069),deck+.81,.019,.41,steel)
    }
    box(31.15,deck+2.186,inner,1.23,.113,.092,iron)
  }
  for(let i=0;i<6;i++){
    const from=hn+(hp-hn)*i/6,to=hn+(hp-hn)*(i+1)/6
    window([forwardGlass,deck+.098,from],[forwardGlass,deck+.098,to],htop-deck-.114)
    box(forwardGlass,deck+.082,from,.087,htop-deck-.07,.065,iron)
  }
  box(forwardGlass,deck-.31,(hn+hp)/2,.095,.458,hp-hn,iron)
  for(const z of [hn,hp]){
    box(.02,deck,z,.084,htop-deck,.082,iron)
    box(hallEnd,deck,z,.16,htop-deck,.11,painted)
  }
  const gate=.16
  box(.06,deck+2.48,(hn+hp)/2,.16,.56,hp-hn,iron)
  window([.006,deck+3.035,hn],[.006,deck+3.035,hp],top-deck-3.035)
  for(const z of [hn,hp]){
    const d=z+(z<0?.132:-.132)
    box(.02,deck,z,.15,top-deck,.134,black)
    box(-.118,deck+2.365,d,.239,.069,.069,iron)
    cylinder(-.222,d,deck+2.268,.065,.114,trim)
    round(-.222,deck+2.265,d,.059,black,.55)
  }
  box(.06,deck+2.31,gate,.27,.171,4.52,trim)
  box(-.09,deck+2.345,gate,.034,.064,.276,black)
  for(const side of [-1,1]){
    const left=side<0?hn:hp
    const jamb=gate+side*2.21
    window([0,deck+.16,left],[0,deck+.16,jamb],2.31)
    for(const d of [1.06,1.63,2.21]){
      const z=gate+d*side
      box(0,deck,z,.09,2.31,.067,steel)
      box(-.054,deck+.02,z,.022,2.285,.017,trim)
    }
    for(const d of [1.06,1.63]){
      const z=gate+d*side,v=z+side*.57
      window([0,deck+.084,z],[0,deck+.084,v],2.205)
      box(0,deck+.014,(z+v)/2,.084,.07,.578,trim)
      for(let k=0;k<4;k++)box(-.023,deck+1.04,z+side*(k+.5)*.142,.012,.029,.039,0xf6f2e7)
    }
    cylinder(-.103,gate+1.75*side,deck+.83,.018,.41,steel)
    for(const y of [.83,1.24])box(-.072,deck+y,gate+1.75*side,.083,.035,.038,trim)
    const u=gate+side*1.86
    box(-.058,deck+2.996,u,.096,.225,.48,iron)
    label([-.112,deck+3.01,u-.22],[-.112,deck+3.01,u+.22],.19,'escape')
  }
  for(const x of [-.26,.39]){
    box(x,deck+.002,gate,.31,.003,4.43,0x7d7771)
    for(let i=-16;i<=16;i++)for(const d of [-.069,.069])
      round(x+d,deck+.008,gate+i*.132,.018,trim,1.22)
  }
  label([-.036,deck+2.502,hn+.13],[-.036,deck+2.502,hp-.13],.51,'ahead')
  label([.157,deck+2.56,hp-.14],[.157,deck+2.56,hn+.14],.38,'directions')
  for(let x=1.2;x<forwardGlass;x+=2.4)for(const z of [-1.36,.45,2.39]){
    round(x+.43,htop-.003,z,.075,iron,.8)
    round(x+.43,htop-.006,z,.055,steel,1)
    round(x,htop-.003,z,.082,trim,1)
    round(x,htop-.006,z,.056,white,1.97)
  }
  for(const z of [-.61,1.96]){
    const x=27.55
    box(x,htop-.321,z,.077,.321,.62,black)
    label([x-.044,htop-.303,z-.291],[x-.044,htop-.303,z+.291],.25,'escape')
    box(x,htop-.047,z,.14,.039,.64,steel)
  }
  for(const x of [5.26,16.91,23.98,29.45])for(const z of [-1.97,2.87]){
    box(x,htop-.005,z,.461,.012,.291,0x806d60)
    if(high)for(let k=-6;k<=6;k++)box(x+k*.032,htop-.009,z,.018,.005,.268,0x544d42)
  }
  for(const x of [6,17,26]){
    box(x-.46,htop-.073,.723,.39,.066,.213,painted)
    box(x-.46,htop-.085,.723,.36,.013,.185,steel)
    if(high)for(let j=0;j<8;j++)box(x-.59+.037*j,htop-.091,.723,.017,.007,.16,iron)
    cylinder(x,.29,htop-.085,.126,.085,trim)
    cylinder(x,.29,htop-.148,.088,.068,black)
    round(x,htop-.149,.29,.085,iron,.62)
  }
  function controlRoom(){
    const end=7.56,wall=-.39,front=4.09
    box(5.83,deck,hn+.99,3.43,htop-deck,1.97,painted)
    for(const x of [4.67,5.83,6.99]){
      box(x,deck+.05,-.424,1.123,2.36,.06,steel)
      panel([x-.553,deck+.055,wall],[x+.553,deck+.055,wall],2.322)
      box(x,deck+1.061,wall+.017,1.062,1.13,.027,iron)
      box(x,deck+1.107,wall+.037,.988,1.047,.024,0x223231)
      window([x-.477,deck+1.12,wall+.067],[x+.477,deck+1.12,wall+.067],1.023)
    }
    box(5.25,deck+1.036,wall+.051,2.25,.04,.235,trim)
    label([6.57,deck+1.506,wall+.072],[7.38,deck+1.506,wall+.072],.136,'office')
    box(7.37,deck+.95,wall+.084,.038,.26,.061,trim)
    box(5.83,deck+2.5,-.42,3.43,.44,.03,iron)
    for(let i=0;i<8;i++)box(5.83,deck+2.52+i*.047,-.39,3.4,.021,.057,steel)
    box(front,deck+.016,-1.43,.064,htop-deck-.021,1.96,steel)
    panel([front-.036,deck+.043,-2.36],[front-.036,deck+.043,-.489],2.414)
    for(const z of [hn+.08,wall-.06])box(front,deck,z,.14,htop-deck,.067,iron)
    box((front+end)/2,deck+.012,wall,end-front,.103,.043,iron)
    box(front-.112,deck+1.009,-1.43,.158,.036,1.74,trim)
    for(let i=0;i<10;i++)box(front-.041,deck+2.47+i*.047,-1.43,.039,.025,1.77,painted)
  }
  controlRoom()
  for(const z of [-1.97,-.66,1.19,2.7]){
    validator(hard,2.26,z,deck)
    shade.shadow(2.26,z,deck+.004,.38)
    box(2.56,deck+.003,z,.252,.003,.258,0x135b99)
  }
  box(2.11,deck+.002,.32,.13,.005,5.34,0x857a55)
  for(let i=0;i<15;i++){
    const x=12.8+i*1.04,z=hp-.1,y=deck+.003
    for(const [d,b] of [[0,.89],[.9,1.6]]){
      const a=x+d*.22,c=x+b*.22
      tiles.quad([a,y,z-d],[a+.938,y,z-d],[c+.938,y,z-b],[c,y,z-b],0xfff4db,
        d===0?[2.02,1.87,1.26,1.39]:[1.38,1.25,.79,.78])
    }
  }
  const lift=createSiiliLiftView(levels)
  const liftZ=siiliLiftCar.upperThreshold+.137
  const sideX=siiliLiftCar.lowerThreshold+.113
  for(const z of [-1.85,-1.23,-.61]){
    panel([sideX,deck+.065,z-.299],[sideX,deck+.065,z+.299],2.705)
  }
  box(sideX,deck+.018,-1.25,.04,.095,1.98,painted)
  box(sideX,deck+2.722,-1.25,.04,.061,1.98,steel)
  box(sideX+.037,deck+.653,-1.25,.064,1.6,1.082,iron)
  poster([sideX+.073,deck+.689,-.744],[sideX+.073,deck+.689,-1.756],1.53)
  box(8.52,deck+.004,.496,.229,.003,.154,0x625e56)
  box(8.52,deck+.007,.287,1.21,.004,.293,0x7d7771)
  for(let i=-5;i<=5;i++)for(const d of [.224,.352])round(8.52+i*.103,deck+.013,d,.018,trim,1.13)
  for(const side of [-1,1]){
    const x=8.52+side*.789
    panel([x-.238,deck+.096,liftZ-.009],[x+.238,deck+.096,liftZ-.009],2.103)
    box(x,deck+.015,liftZ,.46,.069,.026,steel)
  }
  box(siiliLiftCar.x-.074,deck+2.344,liftZ-.017,1.66,.25,.045,0x255c85)
  label([siiliLiftCar.x-.88,deck+2.369,liftZ+.011],[siiliLiftCar.x+.732,deck+2.369,liftZ+.011],.205,'lift')
  const signZ=kiosk.z+.14
  shade.shadow(kiosk.s,signZ+.227,deck+.003,1.13,.62)
  box(kiosk.s,deck,signZ,1.18,1.83,.56,0x125ba2)
  box(kiosk.s,deck+.16,signZ,1.19,1.56,.566,0xefeee8)
  box(kiosk.s,deck+.52,signZ+.3,1.15,1.16,.045,0x0472b7)
  label([kiosk.s-.55,deck+1.721,signZ+.291],[kiosk.s+.55,deck+1.721,signZ+.291],.098,'tickets')
  label([kiosk.s-.4,deck+.25,signZ+.29],[kiosk.s+.4,deck+.25,signZ+.29],.17,'hsl')
  box(kiosk.s-.22,deck+.942,signZ+.34,.47,.42,.058,0x06355a)
  box(kiosk.s-.22,deck+1.026,signZ+.374,.36,.28,.036,0x192534)
  box(kiosk.s-.22,deck+1.068,signZ+.396,.315,.221,.012,0x126898)
  for(let i=0;i<3;i++){
    box(kiosk.s-.22,deck+1.11+i*.057,signZ+.404,.265,.032,.006,i===0?0x8dd3e7:0xf9fcff)
    box(kiosk.s+.265,deck+.814+i*.049,signZ+.33,.155,.018,.009,0xd1e4eb)
  }
  box(kiosk.s+.265,deck+1.065,signZ+.347,.093,.019,.016,0x7ff8b6)
  box(kiosk.s-.22,deck+.958,signZ+.395,.39,.066,.12,trim)
  box(kiosk.s-.22,deck+.595,signZ+.326,.352,.098,.023,black)
  box(kiosk.s+.265,deck+1.12,signZ+.331,.18,.13,.026,black)
  box(kiosk.s+.265,deck+1.172,signZ+.352,.15,.035,.01,trim)
  box(kiosk.s-.61,deck+.46,signZ,.025,1.16,.452,0x16416b)
  label([kiosk.s-.66,deck+1.536,signZ-.219],[kiosk.s-.66,deck+1.536,signZ+.219],.075,'ticketSide')
  for(const [i,tint] of [0x1183cf,0x2d814d,0xbc2854,red,0x407fc5].entries()){
    box(kiosk.s-.63,deck+.61+i*.178,signZ,.022,.126,.13,tint)
    box(kiosk.s-.644,deck+.646+i*.178,signZ,.013,.047,.09,white)
    const x=kiosk.s-.452+i*.222
    box(x,deck+1.498,signZ+.332,.129,.123,.021,tint)
    box(x,deck+1.54,signZ+.35,.069,.047,.021,white)
  }
  box(15.32,deck+.003,.69,25.25,.005,.23,0x514f4d)
  box(15.32,deck+.008,.566,25.25,.003,.021,0xcad4b2)
  box(22.69,deck+.52,hp-.104,1.12,1.68,.084,black)
  poster([23.22,deck+.55,hp-.152],[22.16,deck+.55,hp-.152],1.59)
  box(16.32,deck+.52,hn+.104,1.12,1.68,.084,black)
  poster([15.79,deck+.55,hn+.152],[16.85,deck+.55,hn+.152],1.59)
  yield
  road(aVestibule.start,siiliThresholds.a.s,basis,aVestibule.left,aVestibule.right,aApronLines)
  box((aVestibule.start-1.77+aVestibule.end)/2,basis-.64,(aVestibule.left+aVestibule.right)/2,
    aVestibule.end-aVestibule.start+1.77,.32,aVestibule.right-aVestibule.left,0x787468)
  // Low catch slab under the first moving treads. The side wings close
  // the depth discontinuity without touching the escalator surface.
  const pan=aVestibule.start-1.77
  box((pan+aVestibule.start)/2,basis-.39,centre,aVestibule.start-pan,.357,
    aVestibule.right-aVestibule.left,0x716d61)
  const p=(s:number,z:number):Point=>[s,siiliSillY(s,z,levels),z]
  for(let i=1;i<aApronLines.length;i++){
    const l=aApronLines[i-1],r=aApronLines[i],v=siiliThresholds.a.s,w=aVestibule.end
    tiles.quad(p(v,l),p(w,l),p(w,r),p(v,r),0xfff7f0,undefined,(w-v)/4,(r-l)/2,l/2)
    boardEdge(p(w,l),p(w,r))
  }
  for(const z of [aVestibule.left,aVestibule.right]){
    boardEdge(p(pan,z),p(aVestibule.start,z))
    boardEdge(p(aVestibule.start,z),p(siiliThresholds.a.s,z))
    boardEdge(p(siiliThresholds.a.s,z),p(aVestibule.end,z))
    longGlazing(z<0?lower:face,aWings.end,z,basis,gTop-basis)
    stoneWall(33.49,lower,z,z,basis-.19,gTop)
  }
  const kerb=(x:number,d:number):Point=>[x,siiliSillY(x,d,levels)+.005,d]
  for(let i=0;i<6;i++){
    const u=a.s+.281*i,v=u+.268,l=centre-.07,r=centre+.07
    hard.quad(kerb(u,l),kerb(v,l),kerb(v,r),kerb(u,r),i%2?0xa38d7d:0x9b7c72)
  }
  const matWidth=aVestibule.right-aVestibule.left
  box((face+aWings.end)/2,basis+.001,centre,aWings.end-face,.006,matWidth,0x645f59)
  for(let i=0;i<8;i++){
    const z=aVestibule.left+matWidth*(i+.5)/8
    box((face+aWings.end)/2,basis+.007,z,aWings.end-face-.014,.002,matWidth/8-.015,0x888684)
    if(high)for(let j=-10;j<=10;j++)box((face+aWings.end)/2,basis+.009,z+.035*j,1.35,.002,.006,0x6a6b69)
  }
  box(46.43,gTop-.19,centre,1.94,.27,7.37,iron)
  box(face,gTop-.25,centre,.14,.12,6.69,black)
  box(face,basis+2.42,centre,.13,.55,6.37,steel)
  label([face+.077,basis+2.449,centre+3.06],[face+.077,basis+2.449,centre-3.06],.498,'A')
  label([face-.072,basis+2.517,centre-1.42],[face-.072,basis+2.517,centre+1.42],.328,'exitA')
  box(face+.06,basis+2.36,centre,.079,.065,6.09,trim)
  box(face+.11,basis+2.381,centre,.051,.056,.34,black)
  box(face+.108,basis+2.981,centre,.05,.54,.06,iron)
  hard.quad([45.97,gTop-.215,centre-3.21],[47.39,gTop-.215,centre-3.21],
    [47.39,gTop-.215,centre+3.21],[45.97,gTop-.215,centre+3.21],0xd4d7d4)
  for(const d of [-2,-1,0,1,2])box(46.68,gTop-.223,centre+d,1.42,.018,.032,iron)
  box(43.83,basis+.003,centre,4.23,.005,.23,0x534c48)
  box(43.83,basis+.008,centre-.11,4.23,.002,.022,0xd4e0b7)
  for(const [x,z,r] of [[47.06,centre-2.67,.234],[47.45,centre+3.06,.21]]){
    bin(x,basis,z,r)
    shade.shadow(x,z,basis+.012,.46)
    cylinder(x,z,basis+.64,r+.006,.12,black)
    cylinder(x,z,basis+.764,r+.016,.031,trim)
    cylinder(x,z,basis+.135,r+.007,.472,z<0?0x2a363f:0x18619c)
    poster([x+r+.012,basis+.211,z+.121],[x+r+.012,basis+.211,z-.121],.33)
  }
  for(const d of [-2.9,-1.8,-1.03,1.03,1.8,2.9])box(face,basis,centre+d,.11,2.41,.084,trim)
  for(const s of [-1,1]){
    const near=centre+s*1.09,far=centre+s*2.88
    cylinder(face+.164,centre+s*1.94,basis+.89,.022,.46,trim)
    for(const y of [.89,1.34])box(face+.117,basis+y,centre+s*1.94,.104,.038,.045,trim)
    for(let i=0;i<11;i++){
      const d=near+s*(i+.54)*.16
      box(face+.047,basis+.98,d,.013,.024,.036,0xeaf0f0)
    }
    const z=centre+1.39*s
    poster([face+.078,basis+1.18,z+.133],[face+.078,basis+1.18,z-.133],.38)
    box(face+.09,basis+2.967,centre+s*1.45,.047,.55,.051,iron)
    window([face+.017,basis+.14,near],[face+.017,basis+.14,far],2.20,0xa5c7d0)
    box(face+.043,basis+.02,(near+far)/2,.08,.105,Math.abs(near-far),steel)
    window([face+.037,basis+3.01,centre],[face+.037,basis+3.01,far],.59,0x92b6c5)
  }
  for(const [z0,z1] of [[aWings.left,aVestibule.left],[aVestibule.right,aWings.right]]){
    box(47.34,basis+2.75,(z0+z1)/2,.14,.89,z1-z0,iron)
    const panels=Math.ceil(z1-z0)
    for(let i=0;i<=panels;i++){
      const q=z0+(z1-z0)*i/panels
      box(47.33,basis,q,.075,2.77,.074,iron)
      if(i<panels)window([47.33,basis+.12,q+.04],[47.33,basis+.12,q+(z1-z0)/panels-.041],2.61)
    }
    const sill=z0<0?.33:.15
    box(aWings.end,basis-.72,(z0+z1)/2,.17,.72+sill,z1-z0,stone)
    box(aWings.end,basis+sill,(z0+z1)/2,.21,.036,z1-z0,steel)
    const wall=z0<0?z0:z1
    stoneWall(33.35,47.35,wall,wall,basis-.46,gTop)
    stoneWall(33.35,33.35,z0,z1,basis-.46,gTop)
    road(lower,aWings.end,basis,z0,z1)
    ceiling(lower,aWings.end,gTop,z0,z1)
    box(lower-.15,basis-.07,(z0+z1)/2,.29,gTop-basis+.08,z1-z0,0x737573)
    for(const x of [42.53,44.38,46.21])for(let z=z0+1.05;z<z1;z+=2.1){
      round(x,gTop-.011,z,.105,iron,1)
      round(x,gTop-.014,z,.071,white,1.9)
    }
  }

  function shop(){
    const z=aVestibule.left
    box(47.07,basis-.031,(aWings.left+z)/2,.48,.363,z-aWings.left,painted)
    box(47.091,basis+.332,(aWings.left+z)/2,.531,.023,z-aWings.left,trim)
    box(47.37,basis+2.23,(aWings.left+z)/2,.06,.27,z-aWings.left,0xffdb14)
    box(44.52,basis+2.23,z,5.65,.27,.078,0xffdb14)
    label([47.412,basis+2.237,z-1.45],[47.412,basis+2.237,z-3.43],.256,'kiosk')
    label([42.12,basis+2.237,z+.047],[44.12,basis+2.237,z+.047],.256,'kiosk')
    for(const x of [42.92,44.04,45.27]){
      box(x,basis+.027,z+.055,.079,2.18,.076,steel)
      box(x,basis+.885,z+.107,.028,.59,.056,trim)
      box(x,basis+.884,z+.13,.011,.64,.029,white)
    }
    for(const x of [42.31,44.31,46.31]){
      box(x,basis+2.75,-5.43,.06,.77,.04,steel)
      box(x,basis+2.68,-5.43,.32,.073,5.6,iron)
      box(x,basis+2.67,-5.43,.29,.012,5.5,0xffffee)
    }
    box(46.12,basis,-4.88,.8,.93,4.69,0xb22520)
    box(46.12,basis+.93,-4.88,.87,.058,4.71,0xece4ce)
    const display=46.86
    box(display,basis+.63,z-.106,.673,1.395,.121,steel)
    box(display,basis+.69,z-.034,.598,1.282,.025,0x172327)
    box(display,basis+.12,z-.114,.069,.51,.069,iron)
    box(display,basis+.562,z-.112,.43,.075,.075,trim)
    for(const d of [-2.77,-4.06,-5.35,-6.64]){
      box(46.418,basis+.996,d,.189,1.092,1.169,0x353c3d)
      for(let j=0;j<3;j++){
        const y=basis+1+j*.356
        box(46.592,y,d,.292,.039,1.15,0xe4ddca)
        for(let i=0;i<6;i++){
          const v=d-.464+i*.183
          box(46.644,y+.04,v,.145,.187+.025*(i%3),.119,[0x4a899b,0xb42d2f,0x438368,0xfae1a1][(i+j)%4])
          box(46.721,y+.118,v,.012,.048,.1,white)
        }
      }
    }
    const stock=[0xe8a446,0xb73427,0xdeddb9,0x397268,0x7294ac]
    for(const x of [42.064,44.41]){
      const z=-6.17
      box(x-.167,basis+.075,z,.18,2.03,4.37,0x303033)
      for(let j=0;j<5;j++){
        const y=basis+.118+j*.38
        box(x,y,z,.51,.035,4.34,trim)
        for(let i=0;i<22;i++){
          const d=z-2.045+i*.195
          box(x+.09,y+.04,d,.217,.245+.047*Math.sin(i+j),.165,stock[(i+2*j)%5])
          if(high)box(x+.201,y+.12,d,.006,.071,.122,0xe6dcc7)
        }
      }
    }
  }
  function waitingRoom(){
    const x=45.01,z=5.94
    shade.shadow(x,z,basis+.004,.79,1.56)
    for(let i=0;i<15;i++){
      const u=x+.012*Math.sin(1.7*i),v=z+.011*Math.cos(.8*i),y=basis+i*.032
      box(u,y,v,.53,.031,1.748,[0x30312e,0x404141,0x343936,0x3c3936][i%4])
      box(u,y+.029,v,.532,.002,1.75,0x515555)
    }
    hard.quad([x-.263,basis+.481,z-.87],[x+.263,basis+.481,z-.87],
      [x+.263,basis+.481,z+.87],[x-.263,basis+.481,z+.87],0x384849,[.54,.87,1.79,1.21])
    for(const [z,w] of [[5.93,1.32],[8.29,.94],[9.72,.94]]){
      const large=z<7
      box(lower+.016,basis,z,.072,2.33,w+.16,iron)
      box(lower+.06,basis+.035,z,.036,2.206,w,0xb6b8b2)
      box(lower+.09,basis+.09,z,.039,2.108,w-.07,0x939c9e)
      panel([lower+.112,basis+.095,z-w*.5+.039],[lower+.112,basis+.095,z+w*.5-.039],2.099)
      box(lower+.117,basis+.049,z,.018,.235,w-.09,trim)
      box(lower+.123,basis+.876,z-w*.36,.036,.224,.103,iron)
      box(lower+.171,basis+.974,z-w*.36+.059,.098,.039,.172,trim)
      box(lower+.063,basis+1.03,z-w*.5-.19,.092,.369,.177,black)
      box(lower+.114,basis+1.28,z-w*.5-.19,.014,.052,.11,0x5dc98b)
      const width=large?.56:.35
      label([lower+.118,basis+1.47,z+width/2],[lower+.118,basis+1.47,z-width/2],.235,large?'accessible':'wc')
    }
    for(let i=0;i<10;i++){
      const z=4.36+i*.615
      panel([lower+.003,basis+.059,z+.605],[lower+.003,basis+.059,z],3.54,0x959b99)
      box(lower+.015,basis+.041,z,.017,3.54,.014,steel)
    }
    for(const z of [4.35,7.43,8.98,10.48])box(lower+.035,basis,z,.038,gTop-basis,.033,iron)
    box(lower+.022,basis+2.699,7.43,.016,.06,6.07,iron)
    for(const z of [6.15,8.7]){
      shade.shadow(46.64,z,basis+.003,.685,1.54)
      for(const d of [-.89,.89]){
        cylinder(46.64,z+d,basis,.054,.416,steel)
        box(46.66,basis+.383,z+d,.502,.061,.077,iron)
      }
      for(let j=0;j<7;j++){
        const x=46.43+Math.min(j,4)*.103,y=j<5?.442:.46+(j-5)*.136
        box(x,basis+y,z,j<5?.093:.065,j<5?.049:.117,2.302,0xbd8f64)
      }
    }
  }
  shop()
  waitingRoom()
  const sp=centre+.11
  box(47.42,basis+3.415,sp,.274,.197,.064,iron)
  box(47.495,basis+3.035,sp,.022,1.077,.658,red)
  for(const d of [-1,1]){
    const a:Point=[47.954,basis+3.035,sp],b:Point=[47.505,basis+3.035,sp+d*.331]
    const hp=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
    hard.quad(a,b,hp(b,1.077),hp(a,1.077),0xe91119,[.94,.76,1.21,1.25])
    const back:Point=[47.505,basis+3.035,sp]
    hard.quad(a,b,back,back,0x972721)
    hard.quad(hp(a,1.077),hp(b,1.077),hp(back,1.077),hp(back,1.077),red)
    const c:Point=[a[0]+.008,a[1]+.452,a[2]+d*.008],e:Point=[b[0]+.013,b[1]+.452,b[2]+d*.003]
    metroMark(d>0?e:c,d>0?c:e,.558)
  }
  box(lower+.069,basis+2.583,centre,.14,.478,3.8,iron)
  label([lower+.147,basis+2.626,centre+1.834],[lower+.147,basis+2.626,centre-1.834],.392,'platform')
  for(const z of [centre-1.63,centre+1.63])box(lower+.062,basis+3.057,z,.043,.6,.046,steel)
  for(const lane of siiliMainBank.lanes){
    box(lower+.379,basis+.009,lane,.751,.005,1.075,0x898784)
    for(let j=0;j<21;j++)box(lower+.37,basis+.014,lane+(j-10)*.048,.731,.002,.023,trim)
  }
  ceiling(lower,face,gTop,aVestibule.left,aVestibule.right,0xcccbcb)
  for(const x of [42.45,44.04,45.62])for(const z of [-1.18,1.06,3.13]){
    round(x,gTop-.013,z,.092,0x7b8585,1.23)
    round(x,gTop-.016,z,.064,white,1.77)
  }

  const run=lower-upper,rise=levels.rise
  const belt=createEscalator({run,rise,width:siiliMainBank.pitch*3,lanes:3,quality})
  const [bx,by,bz]=siiliWorld([lower,basis,centre+siiliMainBank.pitch*.5])
  belt.group.position.set(bx,by,bz)
  belt.group.rotation.y=-siiliBearing-Math.PI/2
  group.add(belt.group)
  const slopeY=(s:number)=>basis+escalatorHeight(lower-s,run,rise)
  const roof=(s:number)=>Math.max(gTop,slopeY(s)+2.96)
  for(const lane of siiliMainBank.lanes){
    for(const side of [-1,1]){
      const z=lane+side*.468
      for(let i=0;i<32;i++){
        const a=upper+.22+(run-.44)*i/32,b=upper+.22+(run-.44)*(i+1)/32
        const point=(s:number,h:number):Point=>[s,slopeY(s)+h,z]
        const light=(x:number)=>.57+.32*Math.cos((x-29)*1.46)**4+.45*bell((x-upper)/2.1)
        brushed.quad(point(a,.226),point(b,.226),point(b,.891),point(a,.891),0xd6dbde,[light(a),light(b),light(b)+.36,light(a)+.36])
      }
    }
  }
  const knots=[upper,forwardGlass,lower]
  for(let k=1;k<knots.length;k++){
    const start=knots[k-1],stop=knots[k],n=Math.ceil((stop-start)/.53)
    for(let i=0;i<n;i++){
      const x=start+(stop-start)*i/n,u=start+(stop-start)*(i+1)/n,y=slopeY(x),v=slopeY(u)
      const h=k===1?deck:roof(x),r=k===1?deck:roof(u)
      for(const z of [wellLeft,wellRight]){
        const sheen=(s:number)=>.57+.56*Math.cos(s*1.86)**2
        brushed.quad([x,y-.45,z],[u,v-.45,z],[u,r,z],[x,h,z],0xd4d3cd,[.21,.23,sheen(u),sheen(x)])
        const near=z+(z<centre?.012:-.012)
        for(const [a,b,tint] of [[.29,.34,steel],[.87,.905,trim],[.905,.932,white]]){
          const l=Math.min(y+a,h),m=Math.min(v+a,r)
          hard.quad([x,l,near],[u,m,near],[u,Math.min(v+b,r),near],[x,Math.min(y+b,h),near],tint)
        }
        if(k===2){
          box(x,y-.07,z,.014,h-y+.07,.035,0x67696a)
          for(const [d,f,tint] of [[0,.09,painted],[.09,.135,white],[.135,.19,steel]]){
            hard.quad([x,h-d,near],[u,r-d,near],[u,r-f,near],[x,h-f,near],tint)
          }
        }
      }
      hard.quad([x,y-.45,wellLeft],[u,v-.45,wellLeft],[u,v-.45,wellRight],[x,y-.45,wellRight],iron)
      if(k===2){
        wood.quad([x,h,wellLeft],[u,r,wellLeft],[u,r,wellRight],[x,h,wellRight],0xe8e5de,[.49,.62,.62,.49])
        if(i%3===0)for(const z of [centre-.97,centre+.97]){
          round(x,h-.048,z,.084,steel,1)
          round(x,h-.053,z,.063,white,1.73)
        }
      }
    }
  }
  for(const [z,d] of [[wellLeft,aVestibule.left],[wellRight,aVestibule.right]]){
    const w=Math.abs(d-z),mid=(z+d)/2
    box(lower-.04,basis-.22,mid,.08,gTop-basis+.22,w,iron)
    for(const k of [-1,0,1]){
      const t=mid+k*w/3
      hard.quad([lower+.006,basis,t-w/6],[lower+.006,basis,t+w/6],
        [lower+.006,gTop,t+w/6],[lower+.006,gTop,t-w/6],0x929999,[.35,.23,.47,.8])
      box(lower+.015,basis,t+w/6,.024,gTop-basis,.015,iron)
    }
    if(z===wellRight){
      box(lower+.033,basis+1.731,mid,.025,.32,1.016,iron)
      label([lower+.049,basis+1.75,mid+.489],[lower+.049,basis+1.75,mid-.489],.284,'wcLeft')
    }else{
      box(lower+.033,basis+.672,mid,.025,1.306,.868,iron)
      poster([lower+.049,basis+.69,mid+.416],[lower+.049,basis+.69,mid-.416],1.27)
    }
  }
  yield
  const bFace=b.walkFrom,bTop=bLow+4.18
  const bLight=(x:number,z:number)=>{
    const lamps=.32+.68*Math.cos((z-.1)*.92)**4
    const spill=bell((z-8.6)/1.76)+bell((z+8.9)/2)
    return .29+.82*spill+.55*lamps*(bell((x-11.45)/1.3)+bell((x-26.55)/1.56))+
      .31*lamps*Math.cos((x-15.15)*.79)**2+.47*bell((z-b.z)/1.46)*bell((x-10.9)/1.75)-.16*bell((x-18.4)/.57)
  }
  const steps=high?28:20,sections=high?38:18
  for(const f of aroundSiiliLift(bApron)){
    for(let i=0;i<steps;i++)for(let j=0;j<sections;j++){
      const a=f.start+(f.end-f.start)*i/steps,b=f.start+(f.end-f.start)*(i+1)/steps
      const l=f.left+(f.right-f.left)*j/sections,r=f.left+(f.right-f.left)*(j+1)/sections
      const p=(s:number,z:number):Point=>[s,siiliApronY(s,z,levels),z]
      tiles.quad(p(a,l),p(b,l),p(b,r),p(a,r),0xfff7ec,[bLight(a,l),bLight(b,l),bLight(b,r),bLight(a,r)])
    }
  }
  const bLeft=b.z-.9,bRight=b.z+.9
  box((b.walkFrom+bApron.end)/2,bLow-.73,(bApron.left+bApron.right)/2,
    bApron.end-b.walkFrom,.42,bApron.right-bApron.left,0x767467)
  for(const f of aroundSiiliLift({start:bApron.start,end:b.walkFrom,left:b.z-.905,right:b.z+.905}))
    box((f.start+f.end)/2,bLow-.5,(f.left+f.right)/2,f.end-f.start,.32,f.right-f.left,0x767467)
  const py=(x:number,z:number):Point=>[x,siiliApronY(x,z,levels),z]
  for(let i=0;i<20;i++){
    const s=bApron.start+(bApron.end-bApron.start)*i/20,t=bApron.start+(bApron.end-bApron.start)*(i+1)/20
    for(const z of [bApron.left,bApron.right])boardEdge(py(s,z),py(t,z))
  }
  for(let i=0;i<18;i++){
    const a=bApron.left+(bApron.right-bApron.left)*i/18,b=bApron.left+(bApron.right-bApron.left)*(i+1)/18
    boardEdge(py(bApron.end,a),py(bApron.end,b))
  }
  function basketWall(x:number,d:number,e:number){
    const panels=Math.ceil((e-d)/.73)
    const intensity=(z:number)=>.81+.94*Math.cos((z-.1)*.92)**6
    for(let i=0;i<panels;i++){
      const l=d+(e-d)*i/panels,r=d+(e-d)*(i+1)/panels
      const u=intensity(l),v=intensity(r)
      const bottom=bLow-.29
      gabion.quad([x,bottom,l],[x,bottom,r],[x,bTop,r],[x,bTop,l],0xfff4e3,[.29,.41,v*1.31,u*1.31],
        r/1.82,(bTop-bottom)/1.82,bottom/1.82,l/1.82)
    }
  }
  for(const [d,e] of [[-9.16,bLeft],[bRight,8.28]]){
    basketWall(bFace,d,e)
    stoneWall(bFace-.49,bFace-.49,d,e,bLow-.21,bTop)
  }
  stoneWall(-5.53,bFace,-9.16,-9.16,bLow-.39,deck-1.84)
  stoneWall(-5.53,bFace,8.28,8.28,bLow-.32,deck-1.84)
  basketWall(27.73,-9.16,8.28)
  stoneWall(27.73,33.35,8.28,8.28,bLow-.52,gTop)
  stoneWall(27.73,33.35,-9.16,-9.16,bLow-.45,gTop)
  for(const x of [bFace+.026,27.7]){
    const side=x<15?1:-1
    for(const z of [-8.7,-7.26,-5.82,-4.38,-2.94,.37,1.81,3.25,4.69,6.13,7.57]){
      box(x,bLow-.21,z,.042,bTop-bLow+.21,.022,0x545353)
    }
    for(const y of [.65,1.52,2.39,3.26]){
      for(const [l,r] of x<15?[[-9.16,bLeft],[bRight,8.28]]:[[-9.16,8.28]])
        box(x+.009*side,bLow+y,(l+r)/2,.026,.026,r-l,steel)
    }
  }
  for(const z of [-5.95,1.93,8.02]){
    const x=18.41,y=siiliApronY(x,z,levels)
    box(x,y-.04,z,.246,bTop-y,.236,iron)
    for(const d of [-1,1])box(x,y+.045,z+.123*d,.311,bTop-y-.14,.027,painted)
    if(z===8.02)bin(x-.29,y,z,.158)
    box(x,y-.04,z,.39,.115,.363,0xbeb9ac)
    box(x,bTop-.3,z,.41,.243,.35,painted)
  }
  for(const x of [bFace,27.73]){
    const side=x===bFace?1:-1
    for(const z of [-6.65,5.73]){
      const y=siiliApronY(x,z,levels),u=x+side*.062
      box(u,y-.07,z,.12,2.46,1.43,black)
      box(u+side*.076,y,z,.05,2.32,1.32,trim)
      box(u+side*.104,y+.08,z,.013,2.15,1.18,steel)
      panel([u+side*.114,y+.082,z-.587],[u+side*.114,y+.082,z+.587],2.14)
      box(u+side*.12,y+1.12,z+.47,.064,.043,.19,iron)
      box(u+side*.132,y+1.34,z+.49,.04,.16,.12,black)
    }
  }
  for(const z of [-9.16,8.28])box(19.08,bTop-.28,z,17.36,.41,.114,black)
  for(const z of [-8.98,8.1]){
    const sign=z>0?1:-1
    for(const x of [bFace,27.73]){
      const dx=x===bFace?.28:-.28
      const y=siiliApronY(x+dx,z,levels)
      box(x+dx,y-.067,z-sign*.32,.49,.387,.86,0x434449)
      for(let j=0;j<5;j++)box(x+dx+(j-2)*.114,y+.32,z-sign*.32,.107,.081,.87,0xb38b5d)
    }
  }
  box(19.05,bTop-.52,8.22,17.41,.25,.19,iron)
  label([17.27,bTop-.50,8.327],[20.71,bTop-.50,8.327],.21,'bicycles')
  for(const z of [-8.91,8.03]){
    box(11.96,bTop-1.025,z,2.93,.48,.187,iron)
    for(const x of [10.86,13.07])box(x,bTop-.549,z,.044,.46,.046,steel)
    label([13.37,bTop-.983,z-.1],[10.55,bTop-.983,z-.1],.39,z<0?'B':'liftB')
    label([10.551,bTop-.983,z+.1],[13.369,bTop-.983,z+.1],.39,z>0?'B':'liftB')
  }
  box((bFace+27.73)/2,bTop-.075,(8.28-9.16)/2,27.73-bFace,.39,17.44,0x5a5a58)
  for(const z of [-8.68,-7,-5.22,-3.34,-1.62,.1,1.9,3.69,5.27,6.89]){
    box(19.09,bTop-.083,z,17.22,.016,.018,black)
  }
  for(let i=0;i<12;i++){
    const x=bFace+i*1.44
    box(x,bTop-.087,-.44,.021,.013,17.28,black)
  }
  for(const x of [11.77,15.2,19.84,23.1,26.35])for(const z of [-7,-3.34,.1,3.69,6.89]){
    round(x,bTop-.092,z,.105,steel,1)
    round(x,bTop-.096,z,.072,white,1.72)
  }
  box(bFace+.057,bLow+2.39,b.z,.119,.67,2.69,iron)
  label([bFace+.122,bLow+2.599,b.z+1.311],[bFace+.122,bLow+2.599,b.z-1.311],.423,'B')
  label([bFace+.122,bLow+2.416,b.z+.85],[bFace+.122,bLow+2.416,b.z-.85],.17,'liftB')
  for(const z of [bLeft-.23,bRight+.23]){
    box(bFace+.031,bLow-.026,z,.079,3.045,.398,steel)
    box(bFace+.079,bLow+.09,z,.027,2.85,.342,trim)
    panel([bFace+.097,bLow+.088,z-.168],[bFace+.097,bLow+.088,z+.168],2.868)
  }
  for(const z of [bLeft,bRight])box(bFace+.04,bLow,z,.18,2.54,.105,trim)
  for(const z of [bLeft,bRight]){
    const sign=z<b.z?1:-1
    const near=siiliLiftCar.lowerThreshold+.117
    box((near+bFace)/2,bLow,z-sign*.04,bFace-near,2.47,.077,iron)
    panel([near,bLow+.085,z],[bFace,bLow+.085,z],2.37,0xfdf6e7)
    box(bFace-.713,bLow+.97,z+sign*.024,1.32,.014,.021,trim)
  }
  box(bFace+.06,bLow+2.343,b.z,.141,.064,bRight-bLeft,iron)
  box(bFace+.069,bLow+2.336,b.z,.127,.013,bRight-bLeft-.072,0xfff2d5)
  for(let i=-6;i<=6;i++){
    for(const x of [bFace+.22,bFace+.35])round(x,bLow+.006,b.z+i*.102,.019,steel,1.08)
  }
  box((siiliLiftCar.lowerThreshold+bFace)/2,bLow+2.464,b.z,
    bFace-siiliLiftCar.lowerThreshold,.095,bRight-bLeft,painted)
  round(siiliLiftCar.lowerThreshold+.52,bLow+2.461,b.z,.078,white,1.72)
  for(const z of [bLeft+.053,bRight-.053]){
    box(bFace-.65,bLow+2.361,z,1.29,.073,.043,white)
    const sill=(x:number,offset:number,y:number):Point=>[x,bLow+y,b.z+Math.sign(z-b.z)*offset]
    const start=siiliLiftCar.lowerThreshold+.09,end=bFace-.055
    hard.quad(sill(start,.53,.022),sill(start,.9,.071),sill(end,.9,.071),sill(end,.53,.022),steel,[.51,.37,.62,1])
    hard.quad(sill(start,.53,.022),sill(start,.53,0),sill(end,.53,0),sill(end,.53,.022),iron)
    hard.quad(sill(end,.53,.022),sill(end,.9,.071),sill(end,.9,0),sill(end,.53,0),painted)
    box(bFace-.72,bLow+.059,z,1.36,.136,.067,painted)
    for(const x of [bFace-.77,bFace-.24])
      box(x,bLow+.198,z,.026,2.159,.032,trim)
  }
  box(bFace+.116,bLow+.918,bRight+.162,.028,.445,.182,iron)
  box(bFace+.132,bLow+1.08,bRight+.162,.03,.24,.14,steel)
  box(bFace+.154,bLow+1.173,bRight+.162,.026,.072,.077,0x73c3ab)
  box(bFace+.047,bLow+.855,bRight+.922,.079,1.107,.766,iron)
  poster([bFace+.091,bLow+.894,bRight+1.266],[bFace+.091,bLow+.894,bRight+.578],1.031)
  stoneWall(bFace,bFace,bLeft,bRight,bLow+3.03,bTop)

  for(const x of [15.2,17.9,20.6,23.3])for(const z of [-4.3,-1.7,.85,3.4,5.9,7.45]){
    const y=siiliApronY(x,z,levels)
    for(const d of [-1,1]){
      cylinder(x+d*.36,z,y-.056,.029,.753,trim)
      cylinder(x+d*.36,z,siiliApronY(x+d*.36,z,levels)-.022,.069,.056,steel)
    }
    box(x,y+.649,z,.754,.049,.05,trim)
  }
  for(const [x,z,color] of [[15.26,6.11,0xdf4828],[20.6,3.62,0x2d6c7f],[23.36,-1.51,0xefaf29],
    [17.91,-4.47,0x38639f],[15.31,.68,0x544d42],[20.46,-1.89,0x386a51],[23.38,6.1,0xa32843]]){
    const y=siiliApronY(x,z,levels)+.015
    const tube=(a:number,b:number,u:number,v:number,tint:number,width=.029)=>{
      const l=Math.hypot(u-a,v-b),w=width*(v-b)/l,h=width*(a-u)/l
      hard.quad([x+a,y+b,z],[x+u,y+v,z],[x+u+w,y+v+h,z],[x+a+w,y+b+h,z],tint)
    }
    for(const d of [-.54,.54]){
      const wheel=(t:number)=>[d+.329*Math.sin(t),.332+.329*Math.cos(t)]
      for(let i=0;i<28;i++){
        const [a,b]=wheel(i*Math.PI/14),[u,v]=wheel((i+1)*Math.PI/14)
        tube(a,b,u,v,black)
        if(high&&i%2===0)tube(a,b,d,.332,steel,.006)
      }
    }
    for(const [a,b,u,v] of [[-.54,.33,-.18,.74],[-.54,.33,-.07,.32],[-.07,.32,-.22,.91],
      [-.07,.32,.32,.76],[-.18,.74,.32,.76],[.54,.33,.32,.76],[.32,.76,.27,.99]])tube(a,b,u,v,color,.043)
    box(x-.22,y+.9,z,.22,.059,.12,black)
    box(x+.27,y+.99,z,.042,.034,.51,black)
    box(x-.071,y+.283,z,.066,.079,.16,iron)
    box(x-.83,y+.62,z,.072,.036,.056,red)
  }
  for(const [from,to,z] of [[-5.53,bFace,8.28],[27.73,33.35,8.28],[-5.53,bFace,-9.16],[27.73,33.35,-9.16]]){
    box((from+to)/2,deck-2.22,z,to-from,.65,.16,painted)
  }
  for(const [left,right] of [[rockSide,hn],[hp,screenSide]]){
    box(coverWest*.5,deck-1.98,(left+right)/2,-coverWest,.45,right-left,0x545353)
    const outer=left<0?left:right
    box(13.875,deck-2.37,outer,27.75,.88,.25,painted)
    for(const [from,to,base,cap] of [[0,27.73,bTop+.29,10.94],[27.73,47.42,gTop+.005,10.14]]){
      const z=to>30?(left<0?aVestibule.left:aVestibule.right):(left<0?right:left)
      const edge=left<0?left:right
      box((from+to)/2,base,(edge+z)/2,to-from,cap-base,Math.abs(edge-z),stone)
      box((from+to)/2,cap-.32,edge,to-from,.53,.17,painted)
    }
    box((bFace+27.73)/2,bTop+.26,(left+right)/2,27.73-bFace,.061,right-left,steel)
  }
  function entranceDeck(profile:readonly Point[]){
    const at=([x,y,z]:Point,d:number,h:number):Point=>[x,y+h,z+d]
    const end=profile[profile.length-1]
    for(const p of [profile[0],end]){
      hard.quad(at(p,-1.68,-.98),at(p,1.68,-.98),at(p,2.04,-.38),at(p,-2.04,-.38),0xa7a39c)
      hard.quad(at(p,-2.04,-.38),at(p,2.04,-.38),at(p,2.04,-.209),at(p,-2.04,-.209),stone)
    }
    for(let i=1;i<profile.length;i++){
      const a=profile[i-1],b=profile[i]
      const band=(d:number,h:number,e:number,k:number,tint:number)=>{
        hard.quad(at(a,d,h),at(b,d,h),at(b,e,k),at(a,e,k),tint)
      }
      band(-2.04,-.209,2.04,-.209,0x64645e)
      band(-1.68,-.98,1.68,-.98,0x696963)
      for(const side of [-1,1]){
        const d=side*2.04
        band(side*1.68,-.98,d,-.38,0x9c9b92)
        band(d,-.38,d,.094,0xb7b5ab)
        band(d,.094,d-side*.17,.094,0xd3cfc5)
        band(d-side*.17,.094,d-side*.17,-.22,0x818076)
        for(const h of [.47,.98])band(d,h,d,h+.054,painted)
        for(let j=0;j<4;j++){
          const [x,y,z]=at(a,d,.09),t=j/4
          box(x+t*(b[0]-x),y+t*(b[1]-a[1]),z+t*(b[2]-a[2]),.053,.95,.053,painted)
        }
        if(b===end)box(b[0],b[1]+.09,b[2]+d,.053,.95,.053,painted)
        if(high)band(side*1.47,-.981,side*1.55,-.981,0x545450)
      }
      if(high)box(a[0],a[1]-.989,a[2],.019,.024,3.36,0x57574e)
    }
  }
  entranceDeck([[27.73,11.442,6.59],[35,11.209,6.724],[43,10.972,6.903],[48.1,10.865,7.039],[54,10.787,7.22],
    [61,10.756,7.473],[68,10.795,7.773],[76,10.913,8.181],[84,10.985,8.666],[92,10.966,9.236],[100,10.858,9.9],
    [107,10.711,10.564],[115,10.613,11.425],[122,10.599,12.273]])
  entranceDeck([[27.73,11.465,-4.827],[35,11.361,-4.5],[43,11.333,-4.069],[48.1,11.361,-3.755],[54,11.422,-3.349],
    [61,11.44,-2.807],[68,11.39,-2.199],[76,11.247,-1.42],[84,11.027,-.554],[92,10.845,.4],[100,10.749,1.44],
    [107,10.653,2.42],[115,10.606,3.62],[122.927,10.61,4.892]])
  box(19.05,bTop+.32,.39,17.199,2.661,5.35,0x616664)
  for(const z of [hn,hp])box(17.39,deck-.57,z,34.78,.57,.113,painted)
  for(const z of [aVestibule.left,aVestibule.right])box(47.33,basis-.024,z,.156,gTop-basis,.142,black)
  box(47.34,gTop-.08,centre,.163,.22,6.83,iron)
  for(const z of [aWings.left,aWings.right]){
    const inside=z<0?aVestibule.left:aVestibule.right
    box(40.39,basis-.87,(z+inside)/2,13.93,.74,Math.abs(z-inside),stone)
    box(33.34,basis-.28,(z+inside)/2,.12,3.98,Math.abs(z-inside),carbon)
  }
  for(const f of aroundSiiliLift({start:0,end:bFace,left:hn,right:hp}))
    box((f.start+f.end)/2,bTop-.07,(f.left+f.right)/2,f.end-f.start,2.987,f.right-f.left,painted)
  yield
  const draw:(()=>void)[]=[]
  for(const batch of [hard,tiles,wood,gabion,rock,info,brushed,webs,screen])draw.push(yield* batch.finishing(group))
  draw.push(yield* glass.finishing(group,.89))
  for(const mesh of group.children.slice(-3,-1)){
    if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial){
      mesh.material.alphaTest=.45
      mesh.material.alphaToCoverage=true
    }
  }
  draw.push(yield* finishLabels(group,siiliWorld),yield* shade.finishing(group))
  const lamplight=yield* platformLightSteps(group,{length:islandLength,world:([x,h,z])=>siiliWorld([west+x,h+deck,z])},maps.floor,'open',maps.soffit,false)
  if(lamplight)draw.push(lamplight)
  group.add(lift.group)
  const probe=eastMeshProbe(group,lift.group)
  return {group,lift,probe,...siiliWalk(levels,probe,lift),obstacles,levels,bank:{lower,upper,run,rise},update(seconds:number){belt.update(seconds)},
    dispose(){group.removeFromParent();belt.dispose();lift.dispose();freeSigns();for(const d of draw)d()
      for(const map of [maps.floor,maps.soffit,maps.gabion,maps.screen,maps.web,maps.pane,maps.steel,maps.rock,maps.info])map.dispose();group.clear()}}
}
