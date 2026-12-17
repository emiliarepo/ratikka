import {Group,Mesh,MeshBasicMaterial} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Batch,type Point,type Obstacle} from '../stations/frame.js'
import {siiliMaterialMaps} from './materials.js'
import {aroundSiiliLift,createSiiliLiftView} from './lift-view.js'
import {siiliLiftCar} from './lift.js'
import {aVestibule,aApronLines,bApron,siiliApronY,siiliSillY} from './surface.js'
import {SIILITIE,islandLength,siiliBearing,siiliEdges,siiliMainBank,siiliStudyLevels,siiliThresholds,
  siiliUpper,siiliWorld,siiliLocal,type SiiliLevels} from './survey.js'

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
  const hard=new Batch(siiliWorld),tiles=new Batch(siiliWorld,maps.floor),wood=new Batch(siiliWorld,maps.soffit)
  const screen=new Batch(siiliWorld,maps.screen),gabion=new Batch(siiliWorld,maps.gabion),glass=new Batch(siiliWorld)
  const rock=new Batch(siiliWorld,maps.rock)
  const labels=new Batch(siiliWorld,maps.atlas)
  const box=hard.box.bind(hard)
  const road=(a:number,b:number,y:number,d:number,e:number,tint=0xffffff)=>{
    tiles.quad([a,y,d],[b,y,d],[b,y,e],[a,y,e],tint,undefined,(b-a)/4,(e-d)/2,d/2)
  }
  const ceiling=(a:number,b:number,y:number,d:number,e:number,tint=0xffffff)=>{
    wood.quad([a,y,d],[b,y,d],[b,y,e],[a,y,e],tint,undefined,(b-a)/6.7,(e-d)/7.6,d/7.6)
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
  function mark(a:Point,b:Point,h:number,letter:'M'|'A'){
    const shape=letter==='M'?
      [[[.11,.1],[.28,.1],[.28,.53],[.11,.85]],
       [[.11,.85],[.28,.85],[.5,.51],[.5,.28]],
       [[.5,.28],[.5,.51],[.72,.85],[.89,.85]],
       [[.89,.85],[.72,.53],[.72,.1],[.89,.1]]]:
      [[[.12,.1],[.29,.1],[.59,.88],[.42,.88]],
       [[.69,.1],[.87,.1],[.59,.88],[.42,.88]],
       [[.31,.32],[.69,.32],[.65,.45],[.36,.45]]]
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

  // Stone slab, waist-free sight lines, and the continuous two boarding aisles.
  for(let i=0,n=Math.ceil(islandLength/(fitted?.5:3.6));i<n;i++){
    const a=west+islandLength*i/n,b=west+islandLength*(i+1)/n
    const edge=fitted??siiliEdges,l=edge(a),r=edge(b)
    tiles.quad([a,deck,l.min],[b,deck,r.min],[b,deck,r.max],[a,deck,l.max],0xf1f0ec,undefined,(b-a)/4,2.52)
    if(fitted)hard.quad([a,deck-.92,l.min],[b,deck-.92,r.min],[b,deck-.92,r.max],[a,deck-.92,l.max],stone)
    for(const k of ['min','max'] as const){
      const d=k==='min'?1:-1
      hard.quad([a,deck-.92,l[k]],[b,deck-.92,r[k]],[b,deck,r[k]],[a,deck,l[k]],0x777b79)
      hard.quad([a,deck+.004,l[k]+.53*d],[b,deck+.004,r[k]+.53*d],
        [b,deck+.004,r[k]+.584*d],[a,deck+.004,l[k]+.584*d],0xa7b983)
    }
  }
  if(!fitted)box(west/2,deck-1.24,.08,-west,1.21,4.62,stone)
  else for(const x of [west,0]){
    const {min,max}=fitted(x)
    hard.quad([x,deck-.92,min],[x,deck-.92,max],[x,deck,max],[x,deck,min],stone)
  }
  box(west/2,deck+.003,.16,-west,.004,.046,0x666762)
  // Narrow, double-sided wood seats only. No structure through island centre.
  for(const x of [-101,-80,-57,-36,-12]){
    for(const z of [-.27,.59]){
      for(const d of [-.23,-.115,0,.115,.23])
        box(x,deck+.46,z+d,2.36,.045,.112,0xb7a27b)
      box(x,deck+.57,z+(z<0?.21:-.21),2.36,.19,.053,0xb4a17d)
      for(const u of [-1,1])cylinder(x+u*.88,z,deck,.058,.47,steel)
    }
    // Approximate solid seat edges, not a blocking strip all along the deck.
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
  const skylights=[[-105,1.54],[-77.6,1.68],[-50.1,1.82],[-21.9,1.8]] as const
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
      wood.quad(square(t),square(u),hole(u,top),hole(t,top),0xf5ebd6)
      hard.quad(hole(t,top-.012),hole(u,top-.012),hole(u,top+.51),hole(t,top+.51),
        white,[1.12,1.12,1.32,1.32])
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
  // Long faceted screen is beyond the outer rail, not between player and train.
  const count=Math.ceil(span/2.87)
  for(let i=0;i<count;i++){
    const a=coverWest+span*i/count,b=coverWest+span*(i+1)/count
    const bright=.83+.11*Math.cos(i*.72)
    screen.quad([a,deck-.16,screenSide],[b,deck-.16,screenSide],
      [b,top+.05,screenSide],[a,top+.05,screenSide],0xdde8e9,[bright,bright,1.19,1.18],
      (b-a)/.33,(top-deck+.21)/.195)
    box(a,deck-1.03,screenSide,.105,top-deck+1.24,.24,iron)
    if(i%2===0)box(a,deck-1.03,rockSide,.23,top-deck+1.24,.26,iron)
    if(i%2===0){
      const x=a+.95
      for(const z of [-1.34,1.44]){
        round(x,top-.011,z,.095,trim,.65)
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
      rock.quad(foot(p),foot(q),shoulder(q,k),shoulder(p,h),0x726d60,[al,bl,bl+.28,al+.36],(q-p)/2,.83)
      rock.quad(shoulder(p,h),shoulder(q,k),peak(q,k),peak(p,h),0x81796a,[al+.25,bl+.24,bl+.46,al+.43],(q-p)/2,.94)
    }
  }
  for(const x of [-113,-95,-76,-58,-39,-20,-2,18]){
    const d=rockSide+.22
    hard.quad([x-.45,deck-1.11,d+.1],[x+.45,deck-1.11,d+.1],
      [x+.37,deck+2.55,d-.74],[x-.36,deck+2.55,d-.74],0x81827b,[.53,.61,.94,.87])
    box(x,deck-.97,rockSide-.21,1.1,4.12,.43,0x88877d)
  }
  for(const x of [-100,-73,-46,-22]){
    const z=8.77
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

  // Upper ticket hall and central staircase opening, extended beyond the
  // island end between the two continuing tracks. A and B meet only HERE.
  const {end:hallEnd,negative:hn,positive:hp,kiosk}=siiliUpper, htop=deck+3.095
  const forwardGlass=36.8
  for(const f of aroundSiiliLift({start:0,end:siiliMainBank.upper+.026,left:hn,right:hp}))
    road(f.start,f.end,deck,f.left,f.right)
  ceiling(0,forwardGlass,htop,hn,hp,0xe9e0ca)
  for(const z of [hn,hp])longGlazing(.24,forwardGlass,z,deck,htop-deck)
  for(let i=0;i<6;i++){
    const from=hn+(hp-hn)*i/6,to=hn+(hp-hn)*(i+1)/6
    window([forwardGlass,deck+.098,from],[forwardGlass,deck+.098,to],htop-deck-.114)
    box(forwardGlass,deck+.082,from,.087,htop-deck-.07,.065,iron)
  }
  box(forwardGlass,deck+.085,(hn+hp)/2,.095,.07,hp-hn,iron)
  for(const z of [hn,hp]){
    box(.02,deck,z,.084,htop-deck,.082,iron)
    box(hallEnd,deck,z,.16,htop-deck,.11,painted)
  }
  box(.06,deck+2.48,(hn+hp)/2,.16,.56,hp-hn,iron)
  label([-.036,deck+2.56,hn+.13],[-.036,deck+2.56,hp-.13],.38,0)
  label([.157,deck+2.56,hp-.14],[.157,deck+2.56,hn+.14],.38,8)
  for(let x=1.2;x<forwardGlass;x+=2.4)for(const z of [-1.36,.45,2.39]){
    round(x,htop-.003,z,.082,trim,1)
    round(x,htop-.006,z,.056,white,1.97)
  }
  // The actual lift is next to the opaque service pod on one side,
  // beside the upper hall, and opens away from the escalators below.
  const lift=createSiiliLiftView(levels)
  const liftZ=siiliLiftCar.upperThreshold+.137
  box(siiliLiftCar.x-.074,deck+2.344,liftZ-.017,1.66,.25,.045,0x255c85)
  label([siiliLiftCar.x-.88,deck+2.369,liftZ+.011],[siiliLiftCar.x+.732,deck+2.369,liftZ+.011],.205,2)
  const signZ=kiosk.z
  box(kiosk.s,deck+.03,signZ,.81,1.62,.49,0x2d6d9a)
  box(kiosk.s,deck+.34,signZ+.254,.66,1.18,.023,0xd1d2c2)
  box(kiosk.s,deck+1.04,signZ+.273,.43,.35,.025,0x184559)
  label([kiosk.s-.42,deck+1.324,signZ+.27],[kiosk.s+.42,deck+1.324,signZ+.27],.285,5)
  box(19.2,deck+.003,.69,18.3,.005,.14,0x747775)

  // A is a recessed glazed threshold and ground waiting vestibule, not
  // the ticket hall. The dark lintel, kiosk and rising belts read from the street.
  const {a,b}=siiliThresholds,face=a.glazedPlane,gTop=basis+3.66,lower=siiliMainBank.lower,upper=siiliMainBank.upper
  const centre=siiliMainBank.centre,laneHalf=siiliMainBank.pitch*1.5
  road(aVestibule.start,siiliThresholds.a.s,basis,aVestibule.left,aVestibule.right)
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
  }
  box(46.43,gTop-.19,centre,1.94,.27,7.37,iron)
  box(face,gTop-.25,centre,.14,.12,6.69,black)
  box(face,basis+2.42,centre,.13,.55,6.37,steel)
  label([face+.077,basis+2.515,centre+3.06],[face+.077,basis+2.515,centre-3.06],.34,0)
  box(face+.07,basis+2.411,centre, .036,.102, 6.16,0xced3ce)
  box(face+.094,basis+2.426,centre-2.96,.028,.245,.31,0x297596)
  mark([face+.113,basis+2.433,centre-2.817],[face+.113,basis+2.433,centre-3.104],.229,'A')
  for(const d of [-2.9,-1.8,-1.03,1.03,1.8,2.9])box(face,basis,centre+d,.11,2.41,.084,trim)
  for(const s of [-1,1]){
    const near=centre+s*1.09,far=centre+s*2.88
    window([face+.017,basis+.14,near],[face+.017,basis+.14,far],2.20,0xa5c7d0)
    box(face+.043,basis+.02,(near+far)/2,.08,.105,Math.abs(near-far),steel)
    window([face+.037,basis+3.01,centre],[face+.037,basis+3.01,far],.59,0x92b6c5)
  }
  // Thirty-centimetre jamb gap near the real asymmetrical fronts, not fake dark fill across doors.
  for(const [z0,z1] of [[-8.91,centre-3.24],[centre+3.48,10.54]]){
    box(47.34,basis+2.75,(z0+z1)/2,.14,.89,z1-z0,iron)
    const panels=Math.ceil(z1-z0)
    for(let i=0;i<=panels;i++){
      const q=z0+(z1-z0)*i/panels
      box(47.33,basis,q,.075,2.77,.074,iron)
      if(i<panels)window([47.33,basis+.12,q+.04],[47.33,basis+.12,q+(z1-z0)/panels-.041],2.61)
    }
    box(47.35,basis+.014,(z0+z1)/2,.12,.17,z1-z0,steel)
    if(z0<0)box(47.37,basis+2.23,(z0+z1)/2,.06,.27,z1-z0,0xd4ae2c)
    stoneWall(33.35,47.35,z1,z1,basis-.32,gTop)
  }
  box(44.46,basis+.028,-3.49,1.77,1.65,.48,0x434c48)
  box(45.33,basis+1.48,-4.94,.62,.053,3.8,0xeadea9)
  const sp=centre+.11
  box(47.42,basis+3.93,sp,.13,.25,.13,iron)
  for(const d of [-1,1]){
    const a:Point=[47.93,basis+3.22,sp],b:Point=[47.51,basis+3.22,sp+d*.388]
    const hp=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
    hard.quad(a,b,hp(b,.79),hp(a,.79),red)
    const c:Point=[a[0]+.019,a[1]+.128,a[2]+d*.008],e:Point=[b[0]+.021,b[1]+.128,b[2]+d*.003]
    mark(d>0?e:c,d>0?c:e,.558,'M')
  }
  ceiling(lower,face,gTop,centre-3.21,centre+3.46,0xcccbcb)
  for(const x of [42.45,44.04,45.62])for(const z of [-1.18,1.06,3.13]){
    round(x,gTop-.013,z,.092,0x7b8585,1.23)
    round(x,gTop-.016,z,.064,white,1.77)
  }

  // Three real belts, rising away from entrance A. An animation, not
  // stepped furniture. Place walls outside the OSM lane envelope.
  const run=lower-upper,rise=levels.rise
  const belt=createEscalator({run,rise,width:siiliMainBank.pitch*3,lanes:3,quality})
  const [bx,by,bz]=siiliWorld([lower,basis,centre+siiliMainBank.pitch*.5])
  belt.group.position.set(bx,by,bz)
  belt.group.rotation.y=-siiliBearing-Math.PI/2
  group.add(belt.group)
  const n=Math.ceil(run/.35)
  for(let i=0;i<n;i++){
    const l=run*i/n,r=run*(i+1)/n,x=lower-l,e=lower-r,y=basis+escalatorHeight(l,run,rise),v=basis+escalatorHeight(r,run,rise)
    for(const side of [-1,1]){
      const d=centre+side*(laneHalf+.79),next=centre+side*(laneHalf+1.06)
      hard.quad([x,y-.34,d],[e,v-.34,d],[e,v+2.88,d],[x,y+2.88,d],
        0x87908d,[.56,.54,.99,1])
      hard.quad([x,y+2.87,d],[e,v+2.87,d],[e,v+2.87,next],[x,y+2.87,next],
        0x5d6868,[1,1,.66,.66])
    }
  }
  for(const x of [30.07,33.95,37.88,41.41]){
    const y=basis+escalatorHeight(lower-x,run,rise)
    for(const z of [centre-laneHalf-.36,centre+laneHalf+.36]){
      box(x,y+2.21,z,.115,.12,.198,iron)
      box(x,y+2.25,z,.086,.049,.213,white)
    }
  }

  // B is a separate, signed lift portal beneath the bike passage. No fake
  // stair or walkable route into the 2011 technical rooms.
  const bFace=b.walkFrom,bTop=bLow+4.18
  // The actual bus approach continues uphill slightly towards Siilitie.
  // Flush edge, no full-tile flattening or false B threshold rise.
  const steps=20,sections=18
  for(const f of aroundSiiliLift(bApron)){
    for(let i=0;i<steps;i++)for(let j=0;j<sections;j++){
      const a=f.start+(f.end-f.start)*i/steps,b=f.start+(f.end-f.start)*(i+1)/steps
      const l=f.left+(f.right-f.left)*j/sections,r=f.left+(f.right-f.left)*(j+1)/sections
      const p=(s:number,z:number):Point=>[s,siiliApronY(s,z,levels),z]
      tiles.quad(p(a,l),p(b,l),p(b,r),p(a,r),0xe8e5de,undefined,(b-a)/1.8,(r-l)/1.8,l/1.8)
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
  for(const x of [14.46,22.94]){
    box(x,bLow,5.25,.25,bTop-bLow,.21,iron)
    box(x,bLow+.002,5.25,.36,.065,.31,0xbeb9ac)
  }
  box((bFace+27.73)/2,bTop-.075,(8.28-9.16)/2,27.73-bFace,.39,17.44,iron)
  for(const x of [12,16,20,24,27])for(const z of [-3.34,2,6]){
    round(x,bTop-.078,z,.105,steel,1)
    round(x,bTop-.082,z,.072,white,1.72)
  }
  box(bFace+.015,bLow+2.4,b.z,.14,.63,2.19,trim)
  label([bFace+.094,bLow+2.476,b.z+1.09],[bFace+.094,bLow+2.476,b.z-1.09],.39,2)
  for(const z of [bLeft,bRight])box(bFace+.04,bLow,z,.18,2.54,.105,trim)
  // It is a real two-jamb recess beneath the cycling deck, not a free-
  // standing lift cabinet floating in the slope or in an empty terminal.
  for(const z of [bLeft,bRight])
    stoneWall(siiliLiftCar.lowerThreshold,bFace,z,z,bLow-.21,bLow+2.56)
  box((siiliLiftCar.lowerThreshold+bFace)/2,bLow+2.464,b.z,
    bFace-siiliLiftCar.lowerThreshold,.095,bRight-bLeft,painted)
  round(siiliLiftCar.lowerThreshold+.52,bLow+2.461,b.z,.078,white,1.72)
  box(bFace+.132,bLow+1.08,bRight+.162,.03,.24,.14,steel)
  box(bFace+.154,bLow+1.173,bRight+.162,.026,.072,.077,0x73c3ab)
  stoneWall(bFace,bFace,bLeft,bRight,bLow+3.03,bTop)

  for(const x of [15.2,17.9,20.6,23.3])for(const z of [4.1,5.88,7.45]){
    for(const d of [-1,1])cylinder(x+d*.36,z,bLow,.033,.69,steel)
    box(x,bLow+.627,z,.77,.052,.072,steel)
  }

  const draw=[hard,tiles,wood,gabion,rock,labels,screen,glass].map(batch=>{
    const free=batch.finish(group),mesh=group.children.at(-1)
    if((batch===wood||batch===tiles)&&mesh instanceof Mesh){
      // A circular aperture cuts the continuous panel grid instead of
      // letting each annular wedge stretch or rotate its own little tile.
      const p=mesh.geometry.getAttribute('position'),uv=mesh.geometry.getAttribute('uv')
      for(let i=0;i<p.count;i++){
        const [x,,z]=siiliLocal([p.getX(i),p.getY(i),p.getZ(i)])
        uv.setXY(i,batch===wood?x/6.7:x/4,batch===wood?z/7.6:z/2)
      }
    }
    return free
  })
  const lattice=group.children.at(-2),panes=group.children.at(-1)
  if(lattice instanceof Mesh&&lattice.material instanceof MeshBasicMaterial){
    lattice.material.alphaTest=.45
    lattice.material.alphaToCoverage=true
    lattice.material.needsUpdate=true
  }
  if(panes instanceof Mesh&&panes.material instanceof MeshBasicMaterial){
    panes.material.transparent=true;panes.material.opacity=.182;panes.material.depthWrite=false
    panes.material.forceSinglePass=true
  }
  group.add(lift.group)
  return {group,lift,obstacles,levels,bank:{lower,upper,run,rise},update(seconds:number){belt.update(seconds)},
    dispose(){group.removeFromParent();belt.dispose();lift.dispose();for(const d of draw)d()
      for(const map of [maps.floor,maps.soffit,maps.gabion,maps.atlas,maps.screen,maps.rock])map.dispose();group.clear()}}
}
