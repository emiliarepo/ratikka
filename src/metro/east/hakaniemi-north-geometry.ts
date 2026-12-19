import {inPassage,passageCarry,passageEscalators,passageFloor} from '../access/passage.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {Group,ShapeUtils,Vector2} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {joinStationContact} from '../access/street-portal.js'
import {createHakaniemiDeepBank,hakaniemiDeepCars,hakaniemiDeepSlots} from './hakaniemi-deep-lifts.js'
import {Batch,type Point} from '../stations/frame.js'
import {createHakaniemiBStreetLift,hakaBHead,hakaBLevels,hakaBSlot} from './hakaniemi-b-street-lift.js'
import {crossGallery,northGlazing,northFittings,hallFrontage,northFinish,northPanels} from './hakaniemi-north-finish.js'
import {
  hakaniemiNorthAnchors as anchors,hakaniemiNorthBank as flights,
  hakaniemiNorthCrossHall as crossHall,hakaniemiNorthFlightFit as profile,
  hakaniemiNorthHall as hall,hakaniemiNorthHallLevel as hallY,
  hakaniemiNorthLowerFit as lowerY,hakaniemiNorthPlatform as platformY,
} from './hakaniemi-north-fit.js'

type XY=readonly [number,number]
type Surface=Readonly<{
  name:string
  plan:readonly XY[]
  level:(x:number,z:number)=>number
  ceiling:number
  mode:'vestibule'|'hall'|'flight'|'apron'|'comb'
}>
const xy=([x,,z]:Point):XY=>[x,z]
const constant=(y:number)=>(_x:number,_z:number)=>y
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const interpolate=(a:XY,b:XY,t:number):XY=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
const lift=([x,z]:XY,y:number):Point=>[x,y,z]
const edge=([x,y,z]:Point,from:Point,to:Point,w:number):Point=>{
  const a=to[0]-from[0],b=to[2]-from[2],n=Math.hypot(a,b)
  return [x-b*w/n,y,z+a*w/n]
}
const inside=(p:XY,ring:readonly XY[])=>{
  const [x,z]=p
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i]
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
  }
  return inside
}
const side=(plan:readonly XY[])=>Math.sign(plan.reduce((area,p,i)=>{
  const q=plan[(i+1)%plan.length]
  return area+p[0]*q[1]-p[1]*q[0]
},0))

function room(name:string,mode:Surface['mode'],plan:readonly XY[],y:number,ceiling:number):Surface{
  return {name,mode,plan,ceiling,level:constant(y)}
}

function vestibule(label:'A'|'B'){
  const anchor=anchors[label],street=anchor.street,first=anchor.firstComb
  const half=label==='A'?1.75:1.1
  const h:Aperture=label==='A'?{point:[195.82,5.66,-1273.48],outward:Math.atan2(-.618,-.786),halfWidth:1.10}:
    {point:[217.13,5.92,-1272.98],outward:Math.atan2(.787,-.616),halfWidth:1.19}
  const width=h.halfWidth+.044,out=outward(h,.064),s=Math.sin(h.outward),c=Math.cos(h.outward)
  const corners:hullPair=[[out[0]-width*c,out[2]-width*s],[out[0]+width*c,out[2]+width*s]]
  const alignment=(p:XY)=>((p[0]-street[0])*(first[0]-street[0])+(p[1]-street[2])*(first[2]-street[2]))/
    ((first[0]-street[0])**2+(first[2]-street[2])**2)
  const apronPlan=(n:number,w:number)=>{
    const p=outward(h,n)
    return [p[0]+w*c,p[2]+w*s] as const
  }
  const apron=room('threshold-floor-'+label,'comb',[
    apronPlan(-.18,-width),apronPlan(1.04,-width),apronPlan(1.04,width),apronPlan(-.18,width),
  ],h.point[1]-.027,3.42)
  return {...h,apron,surface:{name:'vestibule-'+label,mode:'vestibule',ceiling:3.42,
    plan:[corners[0],corners[1],xy(edge(first,first,anchor.shortFoot,-half)),xy(edge(first,first,anchor.shortFoot,half))],
    level:(x:number,z:number)=>mix(h.point[1],first[1],Math.max(0,Math.min(1,alignment([x,z]))))} satisfies Surface}
}
type hullPair=[XY,XY]
interface Aperture {point:Point;outward:number;halfWidth:number}
function outward(d:Aperture,metres:number):Point{
  return [d.point[0]+Math.sin(d.outward)*metres,d.point[1],d.point[2]-Math.cos(d.outward)*metres]
}
const doors={A:vestibule('A'),B:vestibule('B')}
const boxes=flights.map((f,i)=>{
  const fit=profile(f)
  const [x,,z]=f.from,[u,,w]=f.to,dx=(u-x)/fit.run,dz=(w-z)/fit.run
  const lateral=f.halfWidth
  const p=(s:number,d:number)=>xy(fit.frame(s,d))
  const floor=(xw:number,zw:number)=>fit.level((xw-x)*dx+(zw-z)*dz)
  return {fit,surface:{
    name:'flight-'+i,mode:'flight',ceiling:i===2?4.45:3.25,
    plan:[p(0,-lateral),p(fit.run,-lateral),p(fit.run,lateral),p(0,lateral)],level:floor,
  } satisfies Surface}
})
const belts=boxes.flatMap(({fit})=>fit.belt?[fit.belt]:[])
export const hakaniemiStreetCuts=[doors.A.apron.plan,doors.B.apron.plan,doors.A.surface.plan,doors.B.surface.plan,boxes[0].surface.plan,boxes[1].surface.plan]
const apronEdge=-1214.26,west=223.90,east=228.34
const lowerApron=room('platform-apron','apron',[[west,-1218],[east,-1218],[east,apronEdge],[west,apronEdge]],platformY,3.25)
const rooms=[
  doors.A.apron,doors.B.apron,doors.A.surface,doors.B.surface,room('north-hall','hall',hall,hallY,3.73),
  room('cross-hall','hall',crossHall,lowerY,3.45),lowerApron,
]
const comb=(i:number,top:boolean)=>{
  const f=flights[i],fit=boxes[i].fit,s=top?0:fit.run,d=f.halfWidth-.055
  const patch=[fit.frame(s-.31,-d),fit.frame(s+.31,-d),fit.frame(s+.31,d),fit.frame(s-.31,d)].map(xy)
  return room('comb-'+i+'-'+top,'comb',patch,fit.level(s)+.002,3.25)
}
rooms.push(...flights.flatMap((_,i)=>[comb(i,true),comb(i,false)]))
const surfaces=[...rooms,...boxes.map(b=>b.surface)]
const copper=0x624738,steel=0x748181


// The shaft straddles the concourse's inset wall. Subtract its
// exact rectangle from each sourced polygon face; Earcut holes that
// touch or overflow an outer contour can silently fill that opening.
function quads(poly:readonly XY[],base:(x:number,z:number)=>number,batch:Batch,col:number,holes:readonly (readonly XY[])[]=[]){
  function clip(shape:readonly XY[],axis:0|1,at:number,sign:number){
    const keep:XY[]=[],discard:XY[]=[]
    for(const [i,a] of shape.entries()){
      const b=shape[(i+1)%shape.length],u=(a[axis]-at)*sign,v=(b[axis]-at)*sign
      if(u>=0)keep.push(a)
      if(u<=0)discard.push(a)
      if(u*v<0){
        const p=interpolate(a,b,u/(u-v))
        keep.push(p);discard.push(p)
      }
    }
    return {keep,discard}
  }
  const plan=poly.map(([x,z])=>new Vector2(x,z))
  for(const tri of ShapeUtils.triangulateShape(plan,[])){
    let out=[tri.map(i=>poly[i])]
    for(const hole of holes)out=out.flatMap(part=>{
      let core=part
      const remaining:XY[][]=[]
      for(const [axis,at,sign] of [[0,hole[0][0],1],[0,hole[1][0],-1],[1,hole[0][1],1],[1,hole[2][1],-1]] as const){
        if(core.length<3)break
        const {keep,discard}=clip(core,axis,at,sign)
        if(discard.length>=3)remaining.push(discard)
        core=keep
      }
      return remaining
    })
    for(const part of out){
      const point=(i:number)=>lift(part[i],base(part[i][0],part[i][1]))
      for(let i=1;i+1<part.length;i++)batch.quad(point(0),point(i),point(i+1),point(i+1),col)
    }
  }
}

export function createHakaniemiNorthGeometry(quality:'high'|'light',withStreetLift=false,withDeepLift=false){
  const bLift=withStreetLift?createHakaniemiBStreetLift():undefined
  const deep=withStreetLift&&withDeepLift?createHakaniemiDeepBank():undefined
  const approach=bLift?room('B lift lobby','hall',hakaBHead,hakaBLevels[0],3.02):undefined
  const allRooms=approach?[...rooms,approach]:rooms
  const allSurfaces=approach?[...surfaces,approach]:surfaces
  const nearest=(p:Point)=>allSurfaces.filter(s=>inside(xy(p),s.plan)&&Math.abs(s.level(p[0],p[2])-p[1])<.32)
  const shaftSlots=[...bLift?[hakaBSlot]:[],...deep?hakaniemiDeepSlots:[]]
  const slot=(p:Point,x:number,z:number)=>!!bLift&&inside([x,z],hakaBSlot)||
    !!deep&&Math.abs(p[1]-hallY)<.297&&hakaniemiDeepSlots.some(s=>inside([x,z],s))
  const group=new Group(),q=new Batch(p=>p),finish=northFinish()
  group.name='Hakaniemi north • Lyyra · Toinen linja – Porthaninkatu'
  const signs=concourseSigns(q,'Hakaniemi','Hagnäs')
  northFittings(q,hallY)
  crossGallery(q,lowerY)
  for(const s of allRooms){
    const isUpper=s.name==='north-hall'
    if(s===lowerApron)continue
    const tiled=isUpper||s===approach||s.name==='cross-hall'
    quads(s.plan,s.level,tiled?finish.slab:q,tiled?0xffffff:0xa8a6a0,
      isUpper?shaftSlots:[])
    if(s.mode==='comb')continue
    quads(s.plan,(x,z)=>s.level(x,z)+s.ceiling,s===approach||s.mode==='vestibule'?finish.roof:q,s===approach||s.mode==='vestibule'?0xfff9e9:isUpper?0x615d5b:0x908e84,
      bLift&&isUpper?[hakaBSlot]:[])
    if(isUpper){
      const panel:readonly XY[]=[[192.45,-1286.99],[196.1,-1286.91],[201.75,-1283.91],[202.26,-1283.33],[208.9,-1283.33],
        [209.49,-1284.58],[220.64,-1284.58],[220.64,-1291.89],[212.78,-1291.89],[210.8,-1290.11],
        [199.97,-1290.11],[198.12,-1291.89],[192.45,-1291.89]]
      quads(panel,constant(hallY+s.ceiling-.025),finish.roof,0xfffcf6)
      for(const [x,z] of [[201.77,-1285.89],[209.33,-1285.89]]){
        const n=quality==='high'?24:12
        for(let i=0;i<n;i++){
          const a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI
          const place=(angle:number,h:number,r=.303):Point=>[x+r*Math.cos(angle),hallY+h,z+r*Math.sin(angle)]
          const tone=(angle:number)=>.36+.33*Math.cos(angle-.55)**2+.81*Math.cos((angle-.28)*2)**6
          const shades=[0xa6a09a,0x9a958e,0x7487a2,0xe6e1d7,0xae5753,0x837675,0xd3cabb,0x93908d]
          const heights=[.086,1.13,1.93,2.22,2.36,2.53,3.35,s.ceiling-.027]
          for(let j=1;j<heights.length;j++){
            const l=heights[j-1],r=heights[j]
            const tint=[shades[j-1],shades[j-1],shades[j],shades[j]] as const
            q.quad(place(a,l),place(b,l),place(b,r),place(a,r),tint,[tone(a),tone(b),tone(b),tone(a)])
          }
          q.quad(place(a,0,.309),place(b,0,.309),place(b,.087,.309),place(a,.087,.309),0x555b5b)
        }
      }
    }
  }
  for(const [i,{fit,surface}] of boxes.entries()){
    const flight=flights[i]
    const d=flight.halfWidth,q0=flight.flatAtEachEnd
    const pts=[0,q0,fit.run-q0,fit.run]
    for(let j=1;j<pts.length;j++){
      const a=pts[j-1],b=pts[j],n=Math.ceil((b-a)/(j===2?.29:1.36))
      for(let k=0;k<n;k++){
        const u=mix(a,b,k/n),v=mix(a,b,(k+1)/n)
        const maxY=fit.level(u)
        const floor=(s:number,w:number,h=0)=>lift(xy(fit.frame(s,w)),maxY+h)
        if(!fit.belt||j!==2){
          if(i===2||i===3)finish.slab.quad(floor(u,-d,.006),floor(v,-d,.006),floor(v,d,.006),floor(u,d,.006),0xffffff)
          else q.quad(floor(u,-d),floor(v,-d),floor(v,d),floor(u,d),0xbcb8b0)
          const foot=fit.level(v)
          if(maxY>foot+.004){
            q.quad(floor(v,-d),floor(v,d),lift(xy(fit.frame(v,d)),foot),lift(xy(fit.frame(v,-d)),foot),0x565657)
            q.quad(floor(v-.041,-d,.003),floor(v,-d,.003),floor(v,d,.003),floor(v-.041,d,.003),0x343b3c)
          }
        }
        const at=(s:number,w:number,h:number)=>lift(xy(fit.frame(s,w)),fit.level(s)+h)
        const strip=(w:number,r:number,h:number,tone:number,batch=q)=>
          batch.quad(at(u,w-r,h),at(v,w-r,h),at(v,w+r,h),at(u,w+r,h),tone)
        const top=surface.ceiling
        if(i===3){
          if(j!==3)for(const side of [-1,1]){
            const w=d*side,atDeck=(s:number)=>lift(xy(fit.frame(s,w)),platformY)
            q.quad(atDeck(u),atDeck(v),at(v,w,.046),at(u,w,.046),0x474348,[.3,.3,.9,.83])
            q.quad(at(u,w,.046),at(v,w,.046),at(v,w,.269),at(u,w,.269),0x46525b)
            if(j===1){
              const a=k===0?-.134:u,edge=w-side*.026
              q.quad(at(a,w,.269),at(v,w,.269),at(v,w,3.28),at(a,w,3.28),0x262528,[.96,.79,.51,.58])
              const n=quality==='high'?32:18
              for(let i=0;i<n;i++){
                const l=mix(a,v,i/n),r=mix(a,v,(i+.47)/n)
                q.quad(at(l,edge,.269),at(r,edge,.269),at(r,edge,3.25),at(l,edge,3.25),0x706b66,[.56,.86,.54,.38])
              }
              strip(w-side*.064,.04,.956,0xcac5be)
              q.quad(at(a,edge,.896),at(v,edge,.896),at(v,edge,.956),at(a,edge,.956),steel)
              if(side===1){
                q.quad(at(a,-d,top),at(v,-d,top),at(v,d,top),at(a,d,top),0x242326)
                for(let m=-14;m<=14;m++)strip(m*.125,.034,top-.016,0x5c5552)
                for(const m of [-1,1])strip(m*.83,.067,top-.027,0xfffcf4)
              }
            }
          }
        }else if(i<2||i===2&&j===1){
          strip(0,d,top,0xfffcf5,finish.roof)
          if(i===1){
            for(const m of [-1,1]){
              const w=m*(d-.058)
              strip(w,.063,top-.038,0x242228)
              strip(w,.018,top-.045,0xfffadf)
            }
          }
          if(i===2){
            strip(0,d,3.704,0xfffcf5,finish.roof)
            if(k===n-1)q.quad(at(v,-d,3.69),at(v,d,3.69),at(v,d,top),at(v,-d,top),copper)
          }
        }
        else{
          strip(0,d,top,0x282728)
          if(quality==='high')for(let m=-Math.floor(d/.14);m<=Math.floor(d/.14);m++){
            strip(.14*m,.022,top-.028,0x746e6b)
          }
          for(const centre of [-2.42,0,2.42])
            strip(centre,.105,top-.055,k%5===4?0x746e69:0xfff6df)
        }
        for(const side of [-1,1]){
          const w=side*(d-.032)
          if(i!==3)strip(w,.03,.13,0x434a4c)
          if((i===0||i===3)&&j===2){
            const rim=i===0?.16:.265
            for(const lane of [-1,1]){
              const edge=d*.5*lane+side*(d*.5-rim-.012)
              q.quad(at(u,edge,.035),at(v,edge,.035),at(v,edge,.118),at(u,edge,.118),0x36ffbe)
            }
          }
          if(i===1){
            strip(side*(d-.11),.038,.947,0xd3dadb)
            strip(side*(d-.11),.027,.69,0xbfc4c6)
            if(k%5===0){
              const t=side*(d-.11)
              q.quad(at(u,t,.652),at(u,side*d,.652),at(u,side*d,.686),at(u,t,.686),steel)
              q.quad(at(u,t,.683),at(u+.035,t,.683),at(u+.035,t,.92),at(u,t,.92),steel)
            }
            const a=side*(d-.108)
            q.quad(at(u,a,.89),at(v,a,.89),at(v,a,.947),at(u,a,.947),steel)
          }
        }
      }
    }
  }
  for(const side of [-1,1]){
    for(const z of [-1219.9,-1220.91]){
      q.box(226.12+side*1.92,platformY,z,.039,.86,.039,0xb7b8b2)
    }
    q.box(226.12+side*1.92,platformY+.84,-1220.41,.039,.039,1.046,steel)
    q.box(226.12+side*2.39,platformY+3.46,-1219.85,.049,2.49,.045,0x31343b)
  }
  q.box(226.12,platformY+3.285,-1219.85,5.48,.184,.174,0x636166)
  q.box(226.12,platformY+2.25,-1219.85,3.99,.494,.259,0x24282e)
  signs.face([226.12,-1219.986],[0,1],platformY+2.29,3.59,.41,'platform')
  for(const s of [-1,1])q.box(226.12+s*1.24,platformY+2.74,-1219.85,.029,.55,.032,steel)
  const entrances=[northGlazing(q,finish.facade,doors.A,signs,'A'),northGlazing(q,finish.facade,doors.B,signs,'B')]
  function junction(x:number,z:number,y:number,width:number,top:number,direction:'left'|'straight'|'split',across=false){
    q.box(x,y+2.25,z,across?.129:width+.06,.45,across?width+.06:.129,0x24282e)
    for(const k of [-1,1]){
      const d=k*width*.36
      q.box(x+(across?0:d),y+2.7,z+(across?d:0),.026,top-2.7,.026,steel)
    }
    const outward=across?Math.PI/2:Math.PI
    return ([-1,1] as const).map(s=>({
      point:[x-(across?s*.07:0),y,z-(across?0:s*.07)] as Point,outward:s===1?outward:outward-Math.PI,
      half:width/2,bottom:2.28,height:.39,top:'',bottomLine:'',kind:s===1?'junction' as const:'metro' as const,direction,
    }))
  }
  const junctions=[junction(205.59,-1282.54,hallY,3.55,3.69,'split'),
    junction(226.27,-1232.61,lowerY,3.15,3.25,'left'),junction(215.17,-1235.47,lowerY,3.13,3.45,'straight',true)]
  signs.hanging([194.47,-1286.58],[0,1],hallY,2.46,['A','Toinen linja','Andra linjen','↑'],'platform',3.65)
  signs.hanging([217.03,-1284.28],[0,1],hallY,2.42,['B','Porthaninkatu','Porthansgatan','↑'],'platform',3.65)
  signs.hanging([220.34,-1285.76],[1,0],hallY,1.98,'lift','tickets',3.6)
  for(const s of allSurfaces){
    if(s.mode==='comb'||s===lowerApron||s===boxes[3].surface)continue
    const dir=side(s.plan)
    for(const [i,a] of s.plan.entries()){
      const b=s.plan[(i+1)%s.plan.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
      if(s.mode==='vestibule'&&i===0||s.mode==='apron'&&i===2||s===approach&&i===3||len<.012)continue
      const n=Math.ceil(len/(quality==='high'?.27:.40))
      for(let j=0;j<n;j++){
        const u=interpolate(a,b,j/n),v=interpolate(a,b,(j+1)/n),m=interpolate(u,v,.5)
        const h=s.level(m[0],m[1]),p:Point=[m[0]+.11*dz*dir/len,h,m[1]-.11*dx*dir/len]
        const neighbours=nearest(p).filter(adjoining=>adjoining!==s)
        const t=(p:XY,dy:number)=>lift(p,s.level(p[0],p[1])+dy)
        if(neighbours.length){
          const roof=neighbours.find(n=>n.mode!=='comb')
          if(roof){
            // Join differently sized corridors over the actual clear head.
            // Do not leave a slit into the black space above a shorter bay.
            const lintel=(p:XY)=>Math.max(2.14,roof.level(p[0],p[1])+roof.ceiling-s.level(p[0],p[1])-.015)
            const left=lintel(u),right=lintel(v)
            if(Math.max(left,right)<s.ceiling-.022)
              q.quad(t(u,left),t(v,right),t(v,s.ceiling),t(u,s.ceiling),copper)
          }
          continue
        }
        if(s===boxes[2].surface&&m[1]<-1274){
          q.quad(t(u,0),t(v,0),t(v,s.ceiling),t(u,s.ceiling),0x34201a)
          const count=quality==='high'?4:2
          for(let k=0;k<count;k++){
            const l=interpolate(u,v,k/count),r=interpolate(u,v,(k+.61)/count)
            const inset=([x,z]:XY):XY=>[x-.021*dz*dir/len,z+.021*dx*dir/len]
            q.quad(t(inset(l),.14),t(inset(r),.14),t(inset(r),s.ceiling),t(inset(l),s.ceiling),0x865336,[.43,.67,.95,.72])
          }
          continue
        }
        if(s===boxes[0].surface||s===boxes[1].surface||s.mode==='vestibule'||s===approach){
          const daylight=Math.max(0,Math.min(1,(h-1)/4))
          const gleam=.87+.14*Math.sin(m[1]*2+.32*m[0])
          const low=.45+.21*daylight
          const alongA=s===boxes[0].surface
          if(alongA){
            const colour=[0x4c6761,0x00d798,0x5f9690,0x909a9f,0xe1dacf],levels=[0,.67,1.21,2.02,s.ceiling]
            for(let k=1;k<levels.length;k++){
              const a=levels[k-1],b=levels[k],lo=colour[k-1],hi=colour[k]
              q.quad(t(u,a),t(v,a),t(v,b),t(u,b),[lo,lo,hi,hi],[low,low,gleam,gleam])
            }
          }else{
            const shaft=s===boxes[1].surface||s===approach
            const sheen=([x,z]:XY)=>gleam*.64+.56*Math.sin(x*2.7+z*2.53)**4
            const colour=shaft?0xb7b4af:0xc2bdb5,lo=low*(shaft?.73:.84)
            const a=sheen(u),b=sheen(v)
            q.quad(t(u,0),t(v,0),t(v,1.97),t(u,1.97),colour,[lo,lo,b,a])
            q.quad(t(u,1.97),t(v,1.97),t(v,s.ceiling),t(u,s.ceiling),colour,[a,b,b*.64,a*.68])
          }
          const l:XY=[u[0]-.009*dz*dir/len,u[1]+.009*dx*dir/len],r:XY=[v[0]-.009*dz*dir/len,v[1]+.009*dx*dir/len]
          q.quad(t(l,1.97),t(r,1.97),t(r,1.982),t(l,1.982),0x586365)
          if(j%4===0){
            const other=interpolate(l,r,.028)
            q.quad(t(l,0),t(other,0),t(other,s.ceiling),t(l,s.ceiling),0x555d63)
          }
          if(s===boxes[0].surface){
            q.quad(t(l,.22),t(r,.22),t(r,.32),t(l,.32),0x36b98f)
          }
          continue
        }
        q.quad(t(u,0),t(v,0),t(v,2.48),t(u,2.48),s.name==='north-hall'?0x677678:steel,[.52,.58,.98,.94])
        q.quad(t(u,2.48),t(v,2.48),t(v,s.ceiling),t(u,s.ceiling),copper)
        if(s.name==='north-hall'){
          hallFrontage(finish.metal,finish.windows,u,v,[-dz*dir/len,dx*dir/len],h,i,quality==='high')
        }
        if(s.name==='north-hall'&&i<7){
          const edge=([x,z]:XY):XY=>[x-.052*dz*dir/len,z+.052*dx*dir/len]
          const a=edge(u),b=edge(v)
          q.quad(t(a,2.482),t(b,2.482),t(b,2.658),t(a,2.658),0xeee9df)
          q.quad(t(a,2.658),t(b,2.658),t(b,2.834),t(a,2.834),0xce3a23)
        }
      }
    }
  }
  if(bLift)q.box(220.134,hakaBLevels[0]+2.46,-1277.923,2.1,.56,.091,0x93989b)
  const release=q.finish(group)
  const disposeFinish=finish.finish(group),mesh=eastMeshProbe(group)
  const panels=northPanels(group,[...entrances,
    ...bLift?[{point:[220.134,hakaBLevels[0],-1277.90] as Point,outward:Math.PI,half:.715,bottom:2.31,height:.51,
      top:'',bottomLine:'',kind:'cab' as const}]:[],
    ...junctions.flat(),
    {point:[205.25,hallY,-1290.51],outward:Math.PI,half:1.35,bottom:1.99,height:.44,
      top:'R-kioski',bottomLine:'',kind:'shop'},
    {point:[226.12,platformY,-1219.85],outward:Math.PI,half:1.96,bottom:2.287,height:.411,
      top:'Hakaniemi',bottomLine:'Hagnäs',kind:'platform'},
    ...[[195.44,-1292.43],[202.81,-1290.56],[207.94,-1290.56],[216.97,-1292.43]].map(([x,z])=>({
      point:[x,hallY,z] as Point,outward:Math.PI,half:2.43,bottom:2.482,height:.352,top:'Hakaniemi',bottomLine:'Hagnäs',kind:'hall' as const})),
    {point:[216.96,hallY,-1292.34],outward:Math.PI,half:1.74,bottom:2.00,height:.45,
      top:'K-Market Lyyra',bottomLine:'',kind:'shop'},
    {point:[211.44,hallY,-1283.95],outward:0,half:.61,bottom:2.12,height:.32,
      top:'WC  →',bottomLine:'Hissi • Hiss'},
    ...bLift?[{point:[220.134,hallY,-1280.04] as Point,outward:0,half:.78,bottom:2.33,height:.34,
      top:'B  Porthaninkatu',bottomLine:'Porthansgatan'}]:[],
    ...deep?hakaniemiDeepCars.flatMap(c=>[
      {point:[c.x,hallY,c.z-.98] as Point,outward:0,half:.57,bottom:2.32,height:.36,top:'Hissi · Laiturit',bottomLine:'Hiss · Plattformar'},
      {point:[c.x,platformY,c.z+.98] as Point,outward:Math.PI,half:.57,bottom:2.32,height:.36,top:'Hissi · Lippuhalli',bottomLine:'Hiss · Biljetthall'},
    ]):[],
  ])
  const signsOff=signs.finish(group),ramps=passageEscalators(group,belts,quality)
  const dispose=()=>{signsOff();ramps.dispose();release();disposeFinish();panels();bLift?.dispose();deep?.dispose()}
  if(bLift)group.add(bLift.group)
  if(deep)group.add(deep.group)
  function bankAt([x,y,z]:Point){
    return belts.find(b=>inPassage(b,[x,z])&&y>=b.y+b.rise-.22&&y<=b.y+.22)
  }
  const original={
    floor:(from:Point,x:number,z:number)=>{
      const belt=bankAt([x,from[1],z])
      if(belt){
        const y=passageFloor(belt,[x,z])
        return y!==undefined&&Math.abs(y-from[1])<.205?y:undefined
      }
      return bLift?.contact.floor(from,x,z)??(!slot(from,x,z)?mesh.contact(from,x,z,(foot,u,v)=>{
        if(Math.abs(foot[1]-platformY)<.025&&v>=lowerApron.plan[0][1]&&v<apronEdge+.2&&u>west&&u<east)return platformY
        const b=bankAt([u,foot[1],v])
        return b?passageFloor(b,[u,v]):undefined
      }):undefined)
    },
    carry:(at:Point)=>{
      const belt=bankAt(at)
      return belt?passageCarry(belt,xy(at)):undefined
    },
    obstructed:(from:Point,to:Point)=>{
      const belt=bankAt(from)
      if(belt&&belt===bankAt(to)){
        const [x,z]=interpolate(xy(from),xy(to),.5)
        if(passageFloor(belt,[x,z])===undefined)return true
      }
      return !!bLift?.contact.obstructed(from,to)||mesh.body(from,to)
    },
    ...(bLift?{advanceSupport:bLift.contact.advanceSupport,interaction:bLift.contact.interaction,
      canSave:bLift.contact.canSave,ownsFloor:bLift.contact.ownsFloor}:{}),
  }
  const contact=deep?joinStationContact(deep.contact,original):original
  return {group,contact,doors,contains:(at:Point)=>nearest(at).length>0||!!bLift?.contains(at)||!!deep?.contains(at),dispose,
    update:(clock=0)=>{ramps.update(clock);bLift?.update();deep?.update()},liftState:bLift?.state,deepStates:deep?.liftStates}
}
