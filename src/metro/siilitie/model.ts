import {Group,Mesh,MeshBasicMaterial} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Batch,type Point,type Obstacle} from '../stations/frame.js'
import {siiliMaterialMaps} from './materials.js'
import {aroundSiiliLift,createSiiliLiftView} from './lift-view.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {siiliWalk} from './path.js'
import {siiliLiftCar} from './lift.js'
import {aVestibule,aApronLines,bApron,siiliApronY,siiliSillY} from './surface.js'
import {SIILITIE,islandLength,siiliBearing,siiliEdges,siiliMainBank,siiliStudyLevels,siiliThresholds,
  siiliUpper,siiliWorld,type SiiliLevels} from './survey.js'

const iron=0x323d42,painted=0x455158,steel=0x909a9b,trim=0xb1b5b3,black=0x232e30
const stone=0x8c8981,carbon=0x454947,white=0xffefcf,red=0xe9432c
const west=-islandLength,coverWest=-121.5,coverEast=30.25
type Tier='light'|'high'

export type SiiliDeckEdges=(x:number)=>{min:number;max:number}
export function createSiilitieStudy(quality:Tier,levels:SiiliLevels=siiliStudyLevels,fitted?:SiiliDeckEdges){
  const high=quality==='high',group=new Group(),obstacles:Obstacle[]=[]
  group.name='Siilitie · Igelkottsvägen'
  const {platform:deck,a:basis,b:bLow,top}=levels
  const maps=siiliMaterialMaps()
  const hard=new Batch(siiliWorld)
  const tiles=new Batch(siiliWorld,maps.floor,undefined,([x,,z])=>[x/2.5,z/2.4])
  const wood=new Batch(siiliWorld,maps.soffit,undefined,([x,,z])=>[x/5.6,(z+.5)/7.6])
  const info=new Batch(siiliWorld,maps.info)
  const screen=new Batch(siiliWorld,maps.screen),gabion=new Batch(siiliWorld,maps.gabion),glass=new Batch(siiliWorld)
  const rock=new Batch(siiliWorld,maps.rock)
  const labels=new Batch(siiliWorld,maps.atlas)
  const box=hard.box.bind(hard)
  const skylights=[[-105,1.54],[-77.6,1.68],[-50.1,1.82],[-21.9,1.8]] as const
  const benches=[-101,-80,-57,-36,-12]
  const bell=(d:number)=>Math.exp(-d*d)
  function illumination(x:number,z:number){
    const skylight=skylights.reduce((n,[p,r])=>n+bell((x-p)/(r*1.6)),0)
    return .66+1.15*skylight*bell(z/2.7)+.18*bell((z-2)/2.3)+.36*bell((x+120)/5)
  }
  function finish(batch:Batch,a:number,b:number,y:number,d:number,e:number,tint:number,light:(x:number,z:number)=>number,breaks?:readonly number[]){
    const n=Math.ceil((b-a)/(batch===wood?3:1)),m=Math.ceil((e-d)/1.15)
    const cuts=breaks??Array.from({length:m+1},(_,j)=>d+(e-d)*j/m)
    for(let i=0;i<n;i++)for(let j=0;j<cuts.length-1;j++){
      const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n,l=cuts[j],r=cuts[j+1]
      batch.quad([u,y,l],[v,y,l],[v,y,r],[u,y,r],tint,[light(u,l),light(v,l),light(v,r),light(u,r)])
    }
  }
  const road=(a:number,b:number,y:number,d:number,e:number,breaks?:readonly number[])=>{
    finish(tiles,a,b,y,d,e,0xfffcf9,(x,z)=>y===deck?
      .53+.42*bell((x-27)/3)+.38*bell((x-17)/8)*bell((z-2.4)/.79)+.18*bell((z+.36)/1.5):
      .36+.74*bell((x-46.3)/1.7)+.35*bell((z-1.1)/1.6),breaks)
  }
  const ceiling=(a:number,b:number,y:number,d:number,e:number,tint=0xffffff)=>{
    finish(wood,a,b,y,d,e,tint,(x,z)=>y===top?.6*illumination(x,z)+.43*bell((z-5)/2)+.32*bell((z+5)/2):
      .62+.23*Math.cos(x*1.8)**2+.29*bell((z-2.76)/.55)+.23*bell((z+2)/.4))
  }
  function poster(a:Point,b:Point,h:number){
    info.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff)
  }
  const window=(a:Point,b:Point,h:number,tint=0xaac7cf)=>{
    glass.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],tint,[.64,.77,1.08,1.1])
  }
  const label=(a:Point,b:Point,h:number,row:number)=>{
    labels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,
      1,.96/maps.signRows,1-(row+.98)/maps.signRows)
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
      const shadow=benches.some(u=>Math.abs(u-x)<1.36)?.56*bell((z-.16)/.84):0
      return illumination(x,z)*(1-shadow)+.34*bell((x+127)/8)
    }
    const row=(x:number,z:number):Point=>[x,deck,z]
    const strip=(p:number,q:number,u:number,v:number,tint:number)=>{
      tiles.quad(row(a,p),row(b,q),row(b,v),row(a,u),tint,[floorLight(a,p),floorLight(b,q),floorLight(b,v),floorLight(a,u)])
    }
    strip(-.5,-.5,.82,.82,0xe3e6ee)
    if(fitted)hard.quad([a,deck-.92,l.min],[b,deck-.92,r.min],[b,deck-.92,r.max],[a,deck-.92,l.max],stone)
    for(const k of ['min','max'] as const){
      const d=k==='min'?1:-1,inside=.16-d*.66
      strip(inside,inside,l[k]+1.09*d,r[k]+1.09*d,0xe5e8ed)
      strip(l[k]+1.09*d,r[k]+1.09*d,l[k],r[k],0xffefda)
      hard.quad([a,deck-.92,l[k]],[b,deck-.92,r[k]],[b,deck,r[k]],[a,deck,l[k]],0x777b79)
      hard.quad([a,deck+.004,l[k]+1.09*d],[b,deck+.004,r[k]+1.09*d],
        [b,deck+.004,r[k]+1.13*d],[a,deck+.004,l[k]+1.13*d],0xa7b983)
    }
  }
  if(!fitted)box(west/2,deck-1.24,.08,-west,1.21,4.62,stone)
  else for(const x of [west,0]){
    const {min,max}=fitted(x)
    hard.quad([x,deck-.92,min],[x,deck-.92,max],[x,deck,max],[x,deck,min],stone)
  }
  box(west/2,deck+.003,.16,-west,.004,.025,0x666762)
  for(const x of benches){
    for(const u of [-.88,.88])box(x+u,deck+.362,.16,.054,.062,1.28,steel)
    for(const side of [-1,1]){
      const z=.16+side*.43
      for(const u of [-.88,.88]){
        cylinder(x+u,z,deck,.062,.41,steel)
        cylinder(x+u,z,deck,.11,.016,trim)
      }
      box(x,deck+.37,z,2.32,.05,.106,iron)
      const profile=[[.69,.432],[.659,.47],[.56,.457],[.45,.448],[.34,.449],[.267,.484],[.225,.566],[.206,.68],[.183,.79],[.16,.832]]
      for(let i=1;i<profile.length;i++){
        const [v,y]=profile[i-1],[w,h]=profile[i],l=i===1||i===5?1.27:i>=6?.75:1
        const seat=(u:number,z:number,y:number):Point=>[x+u,deck+y,.16+side*z]
        for(let j=0;j<4;j++){
          const a=j*.59-1.18,b=a+.581
          const p=seat(a,v,y),q=seat(b,v,y),r=seat(b,w,h),t=seat(a,w,h)
          hard.quad(p,q,r,t,j%2?0xc99e6e:0xd9b48a,[l*.7,l*.7,l,l])
          const low=(a:Point):Point=>[a[0],a[1]-.027,a[2]-side*.017]
          hard.quad(p,q,low(q),low(p),0x926545)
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
  let end=coverWest
  for(const [x,r] of skylights){
    const inset=r+.65
    ceiling(end,x-inset,top,rockSide,screenSide)
    ceiling(x-inset,x+inset,top,rockSide,-inset)
    ceiling(x-inset,x+inset,top,inset,screenSide)
    const n=high?40:24
    for(let i=0;i<n;i++){
      const t=i*Math.PI*2/n,u=(i+1)*Math.PI*2/n
      const hole=(v:number,y:number):Point=>[x+r*Math.cos(v),y,r*Math.sin(v)]
      const square=(v:number):Point=>{
        const c=Math.cos(v),s=Math.sin(v),k=inset/Math.max(Math.abs(c),Math.abs(s))
        return [x+k*c,top,k*s]
      }
      wood.quad(square(t),square(u),hole(u,top),hole(t,top),0xfff9f4,[illumination(square(t)[0],square(t)[2])*.6,illumination(square(u)[0],square(u)[2])*.6,.66,.66])
      const rim=(v:number):Point=>[x+(r+.073)*Math.cos(v),top-.016,(r+.073)*Math.sin(v)]
      hard.quad(rim(t),rim(u),hole(u,top-.016),hole(t,top-.016),iron)
      hard.quad([x,top+.51,0],hole(t,top+.51),hole(u,top+.51),[x,top+.51,0],0xf7fbff,[1.45,1.08,1.08,1.45])
      hard.quad(hole(t,top-.012),hole(u,top-.012),hole(u,top+.51),hole(t,top+.51),
        0xf3ecd9,[.82,.82,1.35,1.35])
      const [px,,pz]=hole(t,top+.505),[qx,,qz]=hole(u,top+.505)
      window([px,top+.502,pz],[qx,top+.502,qz],.15,0xc0dfeb)
    }
    end=x+inset
  }
  ceiling(end,coverEast,top,rockSide,screenSide)
  const span=coverEast-coverWest,mid=(coverEast+coverWest)/2
  for(const z of [rockSide,screenSide]){
    box(mid,top-.045,z,span,.32,.24,iron)
    box(mid,deck-1.52,z,span,1.52,.23,carbon)
  }
  for(const s of [coverWest,coverEast])box(s,top-.04,(rockSide+screenSide)/2,.195,.32,covering,iron)
  for(const z of [screenSide-.15,rockSide+.15]){
    const a=z>0?coverWest:-18
    for(const y of [deck+1.12,deck+2.35]){
      box((a+coverEast)/2,y,z,coverEast-a,.039,.05,iron)
    }
  }
  // Long faceted screen is beyond the outer rail, not between player and train.
  const count=Math.ceil(span/2.87)
  for(let i=0;i<count;i++){
    const a=coverWest+span*i/count,b=coverWest+span*(i+1)/count
    const bright=.83+.11*Math.cos(i*.72)
    for(const z of a<-17?[screenSide]:[screenSide,rockSide]){
      for(let j=0;j<4;j++){
        const x=a+(b-a)*j/4,v=x+(b-a)/4,y=deck-.1
        screen.quad([x,y,z],[v,y,z+.09],[v,top,z+.09],[x,top,z],0xfafafa,[bright,bright*.65,1.05,1.22],1,(top-y)/.32)
      }
    }
    box(a,deck-1.03,screenSide,.13,top-deck+1.24,.29,iron)
    if(i%2===0||a>-17)box(a,deck-1.03,rockSide,.23,top-deck+1.24,.26,iron)
    if(i%2===0){
      const x=a+.95
      for(const z of [-1.34,1.44]){
        if(skylights.some(([p,r])=>Math.hypot(x-p,z)<r+.5))continue
        round(x,top-.011,z,.095,trim,.65)
        round(x+.32,top-.011,z,.082,iron,.72)
        round(x+.32,top-.014,z,.055,steel,1.12)
        round(x,top-.015,z,.063,white,1.59)
      }
    }
  }
  // The mapped bedrock behind the northern rail is visible through this
  // cut. The two bands below tie to the fresh city's +14…16 at z=-9 and
  // +17…18 near z=-11. These are authored creases, not claimed survey.
  const contour=[[-121.5,16.75],[-109,17.4],[-98,16.9],[-87,17.17],[-75,17.9],[-64,18.05],
    [-53,18.45],[-42,18.19],[-31,17.4],[-23,15.46],[-15,12.9]] as const
  const crease=(x:number,y:number,d:number)=>{
    const u=Math.sin(x*.73)*.21+Math.cos(x*1.67)*.14
    return [x,y+u,d+u] as Point
  }
  for(let i=1;i<contour.length;i++){
    const [a,y]=contour[i-1],[b,v]=contour[i]
    const N=Math.ceil((b-a)/(high?1.63:2.43))
    for(let n=0;n<N;n++){
      const p=a+(b-a)*n/N,q=a+(b-a)*(n+1)/N,h=y+(v-y)*n/N,k=y+(v-y)*(n+1)/N
      const al=.58+.24*(.5+.5*Math.sin(p*5.91)),bl=.56+.2*(.5+.5*Math.sin(q*2.18))
      const inner=rockSide-.574
      const foot=(x:number):Point=>crease(x,Math.min(deck-1.75,h-.2),inner)
      const shoulder=(x:number,y:number):Point=>crease(x,Math.min(y-.015,(y+deck)*.5),inner-.43)
      const peak=(x:number,y:number):Point=>crease(x,y,inner-.9)
      rock.quad(foot(p),foot(q),shoulder(q,k),shoulder(p,h),0xbfb8ab,[al,bl,bl+.28,al+.36],(q-p)/2,.83)
      rock.quad(shoulder(p,h),shoulder(q,k),peak(q,k),peak(p,h),0xc9beaf,[al+.25,bl+.24,bl+.46,al+.43],(q-p)/2,.94)
    }
  }
  for(let x=-116;x<-16;x+=6.8){
    const d=rockSide+.22
    hard.quad([x-.45,deck-1.11,d+.1],[x+.45,deck-1.11,d+.1],
      [x+.37,deck+2.55,d-.74],[x-.36,deck+2.55,d-.74],0x81827b,[.53,.61,.94,.87])
    box(x,deck-.97,rockSide-.21,.76,4.12,.43,0xbbb8ae)
    box(x,deck+1.92,rockSide+.08,.83,.089,.42,steel)
    box(x,deck+1.96,rockSide+.14,.053,.98,.061,iron)
  }
  for(const x of [-100,-73,-46,-17,-5]){
    if(x<-17){
      const z=rockSide+.18
      box(x,deck+.96,z,4.62,.65,.14,black)
      label([x-2.26,deck+1,z+.076],[x+2.26,deck+1,z+.076],.54,0)
    }
    const z=8.67
    box(x,deck+1.38,z,4.68,.64,.12,black)
    label([x+2.28,deck+1.43,z-.077],[x-2.28,deck+1.43,z-.077],.5,0)
    for(const s of [-1,1]){
      const d=s<0?-1.35:1.55
      box(x,deck+2.51,d,.11,.44,2.28,black)
      box(x,deck+2.95,d,.046,top-deck-2.95,.047,iron)
      for(const h of [-1,1]){
        const a=x+h*.075
        label([a,deck+2.56,d+h*1.097],[a,deck+2.56,d-h*1.097],.344,h<0?(s>0?3:4):(s>0?6:7))
      }
    }
  }

  const overhead=concourseSigns(hard,'Siilitie','Igelkottsvägen')
  overhead.hanging([4.76,.99],[1,0],deck,2.38,['B','Hissi','Hiss','←'],'platform',3.09)
  overhead.hanging([13.5,.46],[1,0],deck,2.74,['A','Siilitie','Igelkottsvägen','↑'],'platform',3.09)
  const signs=new Group()
  const [ox,,oz]=siiliWorld([0,0,0])
  signs.position.set(ox,0,oz)
  signs.rotation.y=Math.PI/2-siiliBearing
  const freeSigns=overhead.finish(signs)
  group.add(signs)
  for(const x of [-59.6,-14.5]){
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
  const {end:hallEnd,negative:hn,positive:hp,kiosk}=siiliUpper, htop=deck+3.095
  const forwardGlass=34.8
  const {a,b}=siiliThresholds,face=a.glazedPlane,gTop=basis+3.66,lower=siiliMainBank.lower,upper=siiliMainBank.upper
  const centre=siiliMainBank.centre,laneHalf=siiliMainBank.pitch*1.5
  const wellLeft=centre-laneHalf-.23,wellRight=centre+laneHalf+.23
  for(const f of aroundSiiliLift({start:0,end:siiliMainBank.upper+.026,left:hn,right:hp}))
    road(f.start,f.end,deck,f.left,f.right)
  road(upper+.026,forwardGlass,deck,hn,wellLeft)
  road(upper+.026,forwardGlass,deck,wellRight,hp)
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
    cylinder(upper-1.61,z,deck,.054,1.21,steel)
    cylinder(upper-1.61,z,deck,.089,.028,trim)
    round(upper-1.61,deck+1.211,z,.054,trim,.84)
    box(upper-1.68,deck+.99,z,.042,.154,.092,iron)
    box(upper-1.703,deck+1.04,z,.009,.031,.067,offset>0?0x4fe699:0xe12221)
  }
  box(upper-.8,deck+.003,centre,1.58,.005,3.54,0x93918c)
  box(upper-1.88,deck+.002,centre,.49,.005,3.75,0x625e56)
  if(high)for(let i=-17;i<=17;i++)for(let j=-1;j<=1;j++)
    round(upper-1.88+j*.134,deck+.009,centre+i*.103,.018,steel,1)
  ceiling(0,forwardGlass,htop,hn,hp,0xe9e0ca)
  for(const z of [hn,hp])longGlazing(.24,forwardGlass,z,deck,htop-deck)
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
  box(.06,deck+2.48,(hn+hp)/2,.16,.56,hp-hn,iron)
  label([-.036,deck+2.502,hn+.13],[-.036,deck+2.502,hp-.13],.51,11)
  label([.157,deck+2.56,hp-.14],[.157,deck+2.56,hn+.14],.38,8)
  for(let x=1.2;x<forwardGlass;x+=2.4)for(const z of [-1.36,.45,2.39]){
    round(x+.43,htop-.003,z,.075,iron,.8)
    round(x+.43,htop-.006,z,.055,steel,1)
    round(x,htop-.003,z,.082,trim,1)
    round(x,htop-.006,z,.056,white,1.97)
  }
  for(const z of [-.61,1.96]){
    const x=27.55
    box(x,htop-.36,z,.052,.36,.57,black)
    label([x-.03,htop-.342,z-.275],[x-.03,htop-.342,z+.275],.288,12)
    box(x,htop-.047,z,.14,.039,.64,steel)
  }
  for(const x of [6,17,26]){
    cylinder(x,.29,htop-.085,.126,.085,trim)
    cylinder(x,.29,htop-.148,.088,.068,black)
    round(x,htop-.149,.29,.085,iron,.62)
  }
  box(5.83,deck,hn+.99,3.43,htop-deck,1.97,painted)
  for(const x of [4.67,5.83,6.99]){
    box(x,deck+.05,-.424,1.123,2.36,.06,steel)
    box(x,deck+1.21,-.387,.74,.72,.035,0x375665)
    box(x+.4,deck+.99,-.358,.028,.21,.057,trim)
  }
  box(5.83,deck+2.5,-.42,3.43,.44,.03,iron)
  for(let i=0;i<8;i++)box(5.83,deck+2.52+i*.047,-.39,3.4,.021,.057,steel)
  box(4.09,deck+.55,-1.46,.06,1.68,1.19,black)
  poster([4.05,deck+.59,-1.99],[4.05,deck+.59,-.93],1.57)
  for(let i=0;i<15;i++){
    const x=12.8+i*1.04,z=hp-.1,y=deck+.003
    for(const [d,b] of [[0,.89],[.9,1.6]]){
      const a=x+d*.22,c=x+b*.22
      tiles.quad([a,y,z-d],[a+.938,y,z-d],[c+.938,y,z-b],[c,y,z-b],0xfff4db,
        d===0?[1.86,1.82,1.28,1.32]:[1.26,1.24,.84,.83])
    }
  }
  const lift=createSiiliLiftView(levels)
  const liftZ=siiliLiftCar.upperThreshold+.137
  box(siiliLiftCar.x-.074,deck+2.344,liftZ-.017,1.66,.25,.045,0x255c85)
  label([siiliLiftCar.x-.88,deck+2.369,liftZ+.011],[siiliLiftCar.x+.732,deck+2.369,liftZ+.011],.205,2)
  const signZ=kiosk.z+.14
  box(kiosk.s,deck,signZ,1.18,1.83,.56,0x125ba2)
  box(kiosk.s,deck+.16,signZ,1.19,1.56,.566,0xefeee8)
  box(kiosk.s,deck+.52,signZ+.3,1.15,1.16,.045,0x0472b7)
  label([kiosk.s-.55,deck+1.721,signZ+.291],[kiosk.s+.55,deck+1.721,signZ+.291],.098,5)
  label([kiosk.s-.4,deck+.25,signZ+.29],[kiosk.s+.4,deck+.25,signZ+.29],.17,14)
  box(kiosk.s-.22,deck+.942,signZ+.34,.47,.42,.058,0x06355a)
  box(kiosk.s-.22,deck+1.026,signZ+.374,.36,.28,.036,0x192534)
  box(kiosk.s-.22,deck+.958,signZ+.395,.39,.066,.12,trim)
  box(kiosk.s-.22,deck+.595,signZ+.326,.352,.098,.023,black)
  box(kiosk.s+.265,deck+1.12,signZ+.331,.18,.13,.026,black)
  box(kiosk.s+.265,deck+1.172,signZ+.352,.15,.035,.01,trim)
  box(kiosk.s-.61,deck+.46,signZ,.025,1.16,.452,0x16416b)
  for(const [i,tint] of [0x1183cf,0x2d814d,0xbc2854,red,0x407fc5].entries()){
    box(kiosk.s-.63,deck+.61+i*.178,signZ,.022,.126,.13,tint)
    box(kiosk.s-.644,deck+.646+i*.178,signZ,.013,.047,.09,white)
  }
  box(15.32,deck+.003,.69,25.25,.005,.23,0x6a6864)
  box(15.32,deck+.008,.566,25.25,.003,.021,0xcad4b2)
  box(22.69,deck+.52,hp-.104,1.12,1.68,.084,black)
  poster([23.22,deck+.55,hp-.152],[22.16,deck+.55,hp-.152],1.59)
  box(16.32,deck+.52,hn+.104,1.12,1.68,.084,black)
  poster([15.79,deck+.55,hn+.152],[16.85,deck+.55,hn+.152],1.59)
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
  }
  for(const z of [centre-3.22,centre+3.46]){
    longGlazing(lower-.2,47.41,z,basis,gTop-basis)
    stoneWall(33.49,lower-.2,z,z,basis-.19,gTop)
    for(const x of [43.35,44.9]){
      box(x,basis+.14,z+(z<0?.08:-.08),.09,2.14,.074,steel)
      box(x,basis+1.02,z+(z<0?.13:-.13),.06,.36,.076,trim)
    }
  }
  box(46.43,gTop-.19,centre,1.94,.27,7.37,iron)
  box(face,gTop-.25,centre,.14,.12,6.69,black)
  box(face,basis+2.42,centre,.13,.55,6.37,steel)
  label([face+.077,basis+2.449,centre+3.06],[face+.077,basis+2.449,centre-3.06],.498,9)
  box(face+.06,basis+2.36,centre,.079,.065,6.09,trim)
  box(face+.11,basis+2.381,centre,.051,.056,.34,black)
  box(face+.108,basis+2.981,centre,.05,.54,.06,iron)
  hard.quad([45.97,gTop-.215,centre-3.21],[47.39,gTop-.215,centre-3.21],
    [47.39,gTop-.215,centre+3.21],[45.97,gTop-.215,centre+3.21],0xd4d7d4)
  for(const d of [-2,-1,0,1,2])box(46.68,gTop-.223,centre+d,1.42,.018,.032,iron)
  box(44.55,basis+.001,centre,5.68,.005,.187,0x645d54)
  box(44.55,basis+.006,centre-.09,5.68,.002,.023,trim)
  bin(47.06,basis,centre-2.67,.234)
  bin(47.45,basis,centre+3.06,.21)
  for(const d of [-2.9,-1.8,-1.03,1.03,1.8,2.9])box(face,basis,centre+d,.11,2.41,.084,trim)
  for(const s of [-1,1]){
    const near=centre+s*1.09,far=centre+s*2.88
    cylinder(face+.164,centre+s*1.94,basis+.89,.022,.46,trim)
    for(const y of [.89,1.34])box(face+.117,basis+y,centre+s*1.94,.104,.038,.045,trim)
    const z=centre+1.39*s
    poster([face+.078,basis+1.18,z+.133],[face+.078,basis+1.18,z-.133],.38)
    box(face+.09,basis+2.967,centre+s*1.45,.047,.55,.051,iron)
    window([face+.017,basis+.14,near],[face+.017,basis+.14,far],2.20,0xa5c7d0)
    box(face+.043,basis+.02,(near+far)/2,.08,.105,Math.abs(near-far),steel)
    window([face+.037,basis+3.01,centre],[face+.037,basis+3.01,far],.59,0x92b6c5)
  }
  for(const [z0,z1] of [[-8.91,centre-3.24],[centre+3.48,10.54]]){
    box(47.34,basis+2.75,(z0+z1)/2,.14,.89,z1-z0,iron)
    if(z0<0)label([47.42,basis+2.25,z1-.7],[47.42,basis+2.25,z1-2.8],.223,13)
    const panels=Math.ceil(z1-z0)
    for(let i=0;i<=panels;i++){
      const q=z0+(z1-z0)*i/panels
      box(47.33,basis,q,.075,2.77,.074,iron)
      if(i<panels)window([47.33,basis+.12,q+.04],[47.33,basis+.12,q+(z1-z0)/panels-.041],2.61)
    }
    box(47.35,basis+.014,(z0+z1)/2,.12,.17,z1-z0,steel)
    const wall=z0<0?z0:z1
    stoneWall(33.35,47.35,wall,wall,basis-.46,gTop)
    stoneWall(33.35,33.35,z0,z1,basis-.46,gTop)
    box(42.4,basis-.14,(z0+z1)/2,9.81,.139,z1-z0,stone)
    box(42.4,gTop-.09,(z0+z1)/2,9.82,.094,z1-z0,iron)
    box(38.56,basis-.04,(z0+z1)/2,.28,3.63,z1-z0,0x605e58)
    if(z0<0){
      box(47.37,basis+2.23,(z0+z1)/2,.06,.27,z1-z0,0xffde20)
      box(46.6,basis,-4.94,.72,1.05,4.35,0x627061)
      for(let j=0;j<4;j++){
        const y=basis+.51+j*.39
        box(45.4,y,-5.62,.49,.06,4.91,trim)
        for(let i=0;i<19;i++){
          box(45.5,y+.061,-7.85+i*.243,.156,.23+.06*Math.sin(i),.18,
            [0xe8a446,0xb73427,0xdeddb9,0x397268,0x7294ac][(i+j)%5])
        }
      }
      box(46.93,basis+.98,-2.98,.39,1.04,.68,0x99b59e)
      box(47.13,basis+1.076,-2.98,.031,.825,.52,0x183524)
    }else{
      for(const x of [42,44.7]){
        box(x,basis+.42,8.94,2.42,.096,.52,0xc39c73)
        box(x,basis+.54,9.14,2.42,.39,.082,0xc39c73)
        for(const u of [-.87,.87])cylinder(x+u,8.94,basis,.055,.423,steel)
      }
    }
  }

  const sp=centre+.11
  box(47.42,basis+3.79,sp,.13,.25,.13,iron)
  for(const d of [-1,1]){
    const a:Point=[47.93,basis+3.22,sp],b:Point=[47.51,basis+3.22,sp+d*.388]
    const hp=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
    hard.quad(a,b,hp(b,.79),hp(a,.79),red)
    const c:Point=[a[0]+.019,a[1]+.128,a[2]+d*.008],e:Point=[b[0]+.021,b[1]+.128,b[2]+d*.003]
    metroMark(d>0?e:c,d>0?c:e,.558)
  }
  ceiling(lower,face,gTop,centre-3.21,centre+3.46,0xcccbcb)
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
  const knots=[upper,forwardGlass,lower]
  for(let k=1;k<knots.length;k++){
    const start=knots[k-1],stop=knots[k],n=Math.ceil((stop-start)/.53)
    for(let i=0;i<n;i++){
      const x=start+(stop-start)*i/n,u=start+(stop-start)*(i+1)/n,y=slopeY(x),v=slopeY(u)
      const h=k===1?deck:roof(x),r=k===1?deck:roof(u)
      for(const z of [wellLeft,wellRight]){
        hard.quad([x,y-.45,z],[u,v-.45,z],[u,r,z],[x,h,z],0xa7aaa5,[.25,.24,.92,.95])
        const near=z+(z<centre?.012:-.012)
        for(const [a,b,tint] of [[.29,.34,steel],[.87,.905,trim],[.905,.932,white]]){
          const l=Math.min(y+a,h),m=Math.min(v+a,r)
          hard.quad([x,l,near],[u,m,near],[u,Math.min(v+b,r),near],[x,Math.min(y+b,h),near],tint)
        }
        if(k===2)box(x,y-.07,z,.023,h-y+.07,.054,steel)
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
    hard.quad([lower,basis-.22,z],[lower,basis-.22,d],[lower,gTop,d],[lower,gTop,z],0x7d817f,[.48,.45,1.25,1])
    box(lower+.05,basis+.042,(d+z)/2,.093,2.26,Math.abs(z-d)-.35,0x51585a)
    box(lower+.11,basis+.07,(d+z)/2,.044,2.18,Math.abs(z-d)-.47,steel)
    box(lower+.16,basis+1.01,(d+z)/2-.21,.08,.04,.17,iron)
    if(z===wellRight)label([lower+.14,basis+1.55,(d+z)/2+.34],[lower+.14,basis+1.55,(d+z)/2-.34],.16,15)
  }
  const bFace=b.walkFrom,bTop=bLow+4.18
  const bLight=(x:number,z:number)=>.52+.62*bell((x-11.45)/1.44)+.31*bell((x-26.55)/1.56)
      +.41*bell((z-8.6)/1.76)+.42*bell((z+8.9)/2)+.18*Math.cos(z*.91)**2
  const steps=20,sections=18
  for(const f of aroundSiiliLift(bApron)){
    for(let i=0;i<steps;i++)for(let j=0;j<sections;j++){
      const a=f.start+(f.end-f.start)*i/steps,b=f.start+(f.end-f.start)*(i+1)/steps
      const l=f.left+(f.right-f.left)*j/sections,r=f.left+(f.right-f.left)*(j+1)/sections
      const p=(s:number,z:number):Point=>[s,siiliApronY(s,z,levels),z]
      tiles.quad(p(a,l),p(b,l),p(b,r),p(a,r),0xfff6df,[bLight(a,l),bLight(b,l),bLight(b,r),bLight(a,r)])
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
  for(const [d,e] of [[-9.16,bLeft],[bRight,8.28]]){
    stoneWall(bFace,bFace,d,e,bLow-.21,bTop)
    stoneWall(bFace-.49,bFace-.49,d,e,bLow-.21,bTop)
  }
  stoneWall(-5.53,bFace,-9.16,-9.16,bLow-.39,deck-1.84)
  stoneWall(-5.53,bFace,8.28,8.28,bLow-.32,deck-1.84)
  stoneWall(27.73,27.73,-9.16,8.28,bLow-.29,bTop)
  stoneWall(27.73,33.35,8.28,8.28,bLow-.52,gTop)
  stoneWall(27.73,33.35,-9.16,-9.16,bLow-.45,gTop)
  for(const z of [-5.95,1.93,8.02]){
    const x=18.41,y=siiliApronY(x,z,levels)
    box(x,y-.04,z,.246,bTop-y,.236,iron)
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
      box(u+side*.12,y+1.12,z+.47,.064,.043,.19,iron)
      box(u+side*.132,y+1.34,z+.49,.04,.16,.12,black)
    }
  }
  for(const z of [-9.16,8.28])box(19.08,bTop-.28,z,17.36,.41,.114,black)
  box(19.05,bTop-.52,8.22,17.41,.25,.19,iron)
  label([17.27,bTop-.50,8.327],[20.71,bTop-.50,8.327],.21,16)
  box(11.25,bTop-.99,8,.192,.93,1.07,iron)
  for(const s of [-1,1]){
    const x=11.25+s*.105
    label([x,bTop-.96,8+s*.52],[x,bTop-.96,8-s*.52],.84,10)
  }
  box((bFace+27.73)/2,bTop-.075,(8.28-9.16)/2,27.73-bFace,.39,17.44,iron)
  for(let i=0;i<12;i++){
    const x=bFace+i*1.44
    box(x,bTop-.087,-.44,.021,.013,17.28,black)
  }
  for(const x of [11.77,15.2,19.84,23.1,26.35])for(const z of [-7,-3.34,.1,3.69,6.89]){
    round(x,bTop-.092,z,.105,steel,1)
    round(x,bTop-.096,z,.072,white,1.72)
  }
  box(bFace+.015,bLow+2.4,b.z,.14,.63,2.19,trim)
  label([bFace+.094,bLow+2.61,b.z+1.09],[bFace+.094,bLow+2.61,b.z-1.09],.392,10)
  label([bFace+.094,bLow+2.422,b.z+.85],[bFace+.094,bLow+2.422,b.z-.85],.17,2)
  for(const z of [bLeft-.23,bRight+.23]){
    box(bFace+.031,bLow-.026,z,.079,3.045,.398,steel)
    box(bFace+.079,bLow+.09,z,.027,2.85,.342,trim)
  }
  for(const z of [bLeft,bRight])box(bFace+.04,bLow,z,.18,2.54,.105,trim)
  for(const z of [bLeft,bRight])
    stoneWall(siiliLiftCar.lowerThreshold,bFace,z,z,bLow-.21,bLow+2.56)
  box((siiliLiftCar.lowerThreshold+bFace)/2,bLow+2.464,b.z,
    bFace-siiliLiftCar.lowerThreshold,.095,bRight-bLeft,painted)
  round(siiliLiftCar.lowerThreshold+.52,bLow+2.461,b.z,.078,white,1.72)
  box(bFace+.132,bLow+1.08,bRight+.162,.03,.24,.14,steel)
  box(bFace+.154,bLow+1.173,bRight+.162,.026,.072,.077,0x73c3ab)
  stoneWall(bFace,bFace,bLeft,bRight,bLow+3.03,bTop)

  for(const x of [15.2,17.9,20.6,23.3])for(const z of [-4.3,-1.7,.85,3.4,5.9,7.45]){
    const y=siiliApronY(x,z,levels)
    for(const d of [-1,1]){
      cylinder(x+d*.36,z,y-.056,.029,.753,trim)
      cylinder(x+d*.36,z,siiliApronY(x+d*.36,z,levels)-.022,.069,.056,steel)
    }
    box(x,y+.649,z,.754,.049,.05,trim)
  }
  for(const [x,z,color] of [[15.26,6.11,0xdf4828],[20.6,3.62,0x2d6c7f],[23.36,-1.51,0xefaf29]]){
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
  }
  for(const [from,to,z] of [[-5.53,bFace,8.28],[27.73,33.35,8.28],[-5.53,bFace,-9.16],[27.73,33.35,-9.16]]){
    box((from+to)/2,deck-2.22,z,to-from,.65,.16,painted)
  }
  for(const [left,right] of [[rockSide,hn],[hp,screenSide]]){
    box(coverWest*.5,deck-1.98,(left+right)/2,-coverWest,.45,right-left,0x545353)
    const outer=left<0?left:right
    box(13.875,deck-2.37,outer,27.75,.88,.25,painted)
    for(let i=0;i<5;i++){
      const x=27.73+(i+.5)*3.94
      box(x,10.15,outer,3.94,1.16-.155*i,.25,painted)
    }
    for(const [from,to,base,cap] of [[0,27.73,bTop+.29,10.94],[27.73,47.42,gTop+.005,10.14]]){
      const z=to>30?(left<0?aVestibule.left:aVestibule.right):(left<0?right:left)
      const edge=left<0?left:right
      box((from+to)/2,base,(edge+z)/2,to-from,cap-base,Math.abs(edge-z),stone)
      box((from+to)/2,cap-.32,edge,to-from,.53,.17,painted)
    }
    box((bFace+27.73)/2,bTop+.26,(left+right)/2,27.73-bFace,.061,right-left,steel)
  }
  box(19.05,bTop+.32,.39,17.199,2.661,5.35,0x616664)
  for(const z of [hn,hp])box(17.39,deck-.57,z,34.78,.57,.113,painted)
  for(const z of [centre-3.23,centre+3.46])box(47.33,basis-.024,z,.156,gTop-basis,.142,black)
  box(47.34,gTop-.08,centre,.163,.22,6.83,iron)
  for(const z of [-8.91,10.54]){
    const inside=z<0?aVestibule.left:aVestibule.right
    box(40.39,basis-.87,(z+inside)/2,13.93,.74,Math.abs(z-inside),stone)
    box(33.34,basis-.28,(z+inside)/2,.12,3.98,Math.abs(z-inside),carbon)
  }
  for(const f of aroundSiiliLift({start:0,end:bFace,left:hn,right:hp}))
    box((f.start+f.end)/2,bTop-.07,(f.left+f.right)/2,f.end-f.start,2.987,f.right-f.left,painted)
  const draw=[hard,tiles,wood,gabion,rock,info,labels,screen,glass].map(batch=>batch.finish(group))
  const lattice=group.children.at(-2),panes=group.children.at(-1)
  if(lattice instanceof Mesh&&lattice.material instanceof MeshBasicMaterial){
    lattice.material.alphaTest=.45
    lattice.material.alphaToCoverage=true
    lattice.material.needsUpdate=true
  }
  if(panes instanceof Mesh&&panes.material instanceof MeshBasicMaterial){
    panes.material.transparent=true;panes.material.opacity=.235;panes.material.depthWrite=false
    panes.material.forceSinglePass=true
  }
  group.add(lift.group)
  const probe=eastMeshProbe(group,lift.group)
  return {group,lift,probe,...siiliWalk(levels,probe,lift),obstacles,levels,bank:{lower,upper,run,rise},update(seconds:number){belt.update(seconds)},
    dispose(){group.removeFromParent();belt.dispose();lift.dispose();freeSigns();for(const d of draw)d()
      for(const map of [maps.floor,maps.soffit,maps.gabion,maps.atlas,maps.screen,maps.rock,maps.info])map.dispose();group.clear()}}
}
