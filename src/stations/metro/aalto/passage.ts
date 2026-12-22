import {aaltoSigns,directoryPanel,hallMap,ticketReader} from './guide.js'
import {Group} from 'three'
import {fitPanel} from '../west/panels.js'
import {windowEnd,windowExtension,windowSection} from './skylight.js'
import {aaltoApron} from './apron.js'
import {campusBay,liftBank,tietotieLobby} from './native-lifts.js'
import {createEscalator} from '../../parts/escalator/index.js'
import {finishes} from '../../parts/platforms/finishes.js'
import {Batch,finishEach,type Point} from '../../parts/platforms/frame.js'
import {bone,facet,metalTint,perforation,seam,sides,slate} from './material.js'
import {tietotieAisle} from './lift-aisle.js'
import {connectorWall,glazedDoors,landingBoards} from './connector.js'
import {aaltoGallery} from './gallery.js'
import type {AaltoLevels} from './layout.js'
import type {passage} from '../../parts/passage/layout.js'
import type {DepartureScreen} from '../../parts/access/street-portal.js'

type Route=ReturnType<typeof passage>
const black=0x1b2025,steel=0xa9ada7,glass=0x6a8c94,warm=0xfff2d6,bright=0xfffcf4

export function aaltoPassageEnvelope(route:Route,plan:AaltoLevels,x:number){
  const {halls:[a,e],flights:[first,last],door}=plan,A=door==='A'
  if(x>=a&&x<=e){
    const t=(x-a)/(e-a),soft=Math.min(1,Math.min(x-a,e-x)/1.31)
    return {
      neg:1.82+soft*(A?4.7:3.05),
      pos:1.82+soft*(A?4.7:3.05),
      y:A?3.77+soft*(1.9+1.35*Math.sin(t*2.7)):3.83+soft*(.82+.31*Math.cos(t*2.5)),
      hall:true, glazed:A&&soft>.15, tunnel:false, flight:false,
    }
  }
  const f=plan.flights.find(f=>x>=f.s&&x<=f.s+f.run)
  if(f){
    const B=!A&&f===first
    return {neg:2.06,pos:B?7.34:f.lanes===3?3.68:2.06,
      y:B?3.97:f.lanes===3?4.18:3.68,hall:false,glazed:B, tunnel:false,flight:true}
  }
  if(A&&x<first.s-1.6){
    // Verstas' A Bloc threshold opens into a cross-gallery. Only the
    // verified metro approach continues through the whole playable model.
    const soft=Math.max(0,Math.min(1,(x-.7)/3.3,(first.s-1.6-x)/3.8))
    return {neg:1.82+2.55*soft,pos:1.82+2.97*soft,
      y:3.64+soft*.45,hall:false,glazed:false,tunnel:false,flight:false,campus:true}
  }
  const lowTunnel=!A&&x>first.s+first.run&&x<last.s
  const pad=x>last.s+last.run&&x<route.length-.01
  // Small comb-plate apron transitions to the walk ribbon on both sides
  // of the steps. Do not put a wall or light strip through an active belt.
  for(const f of plan.flights){
    const d=Math.min(Math.abs(x-f.s),Math.abs(x-f.s-f.run))
    if(d>.75||x>f.s&&x<f.s+f.run)continue
    return {neg:1.82+.24*(1-d/.75),
      pos:1.82+((!A&&f===first?7.34:f.lanes===3?3.68:2.06)-1.82)*(1-d/.75),
      y:3.97,hall:false,glazed:false,tunnel:false,flight:false}
  }
  return {neg:lowTunnel?2.16:pad?2.03:1.82,pos:lowTunnel?2.16:pad?2.03:1.82,
    y:lowTunnel?3.32:pad?3.93:3.66,hall:false,glazed:false,tunnel:lowTunnel,flight:false}
}

export function landingCuts(plan:AaltoLevels){
  const [upper,lower]=plan.flights
  const foot=upper.s+upper.run,lift=lower.s-lower.liftLead
  const approach=plan.door==='A'?[15,17.1,foot-campusBay.depth,foot+windowEnd*(lower.s-foot)]:[
    4.45,elbow,glazingEnd,upper.s-bankDepth,upper.s+4.28,
    foot+5.8,foot+8,lift-6.75,lift-2.9,lift,lift+tietotieLobby.doors,lift+tietotieLobby.overlook]
  return approach.concat(plan.flights.flatMap(f=>[f.s-2.1,f.s-1.65,f.s-1.4,f.s,f.s+f.run,f.s+f.run+1.54,f.s+f.run+2.1]))
}

const {edge:bankSide,end:upperWing}=campusBay,elbow=20.25,glazingEnd=26.3,bankDepth=3.8,campusPier=2.27
// Dark wall between the inclined lifts and the lit wall of the B hall.
export const tietotieReveal=1.14

function tietotieWall(s:number){
  const t=Math.min(1,s/4.45)
  return {neg:2.39+.89*t,pos:2.39+.86*t}
}

function landingSection(route:Route,s:number){
  const plan=route.aalto!,[upper,lower]=plan.flights
  const campus=plan.door==='A',street=!campus&&s<=upper.s
  const flight=street?upper:lower,end=flight.s-flight.liftLead
  const start=campus?upper.s+upper.run:street?elbow:end-6.75
  if(s<start||s>end)return
  const head=liftBank(plan,flight)
  const back=(d:number,run:number)=>{
    const p=route.sample(end,d)
    return {x:p.x-run*Math.sin(p.bearing),z:p.z+run*Math.cos(p.bearing)}
  }
  const front=campus?{neg:head.neg,pos:upperWing}:street?tietotieWall(start):{neg:2.16,pos:2.16}
  if(campus)front.neg+=windowExtension(route.sample(start,-front.neg))
  const a={s:start,l:route.sample(start,-front.neg),r:route.sample(start,front.pos),...front}
  const pier=head.neg+campusPier
  const outer=campus?pier+windowExtension(route.sample(end,-pier)):head.neg
  const side=campus||street?head.pos:head.edge
  const c={s:end,l:back(-outer,0),r:back(side,0),neg:outer,pos:side}
  const corner=campus?undefined:street?
    {s:end-bankDepth,l:back(-head.neg,4.01),r:back(head.pos,.99),neg:3.96,pos:6.59}:
    {s:end-2.9,l:back(-head.neg,2.25),r:back(side,2.84),neg:head.neg,pos:side}
  const turn=street?{s:glazingEnd,l:route.sample(29.36,-front.neg),r:route.sample(23.41,1.31),neg:4.83,pos:3.38}:undefined
  const l=corner&&s>=corner.s?corner:turn&&s>=turn.s?turn:a
  const r=turn&&s<turn.s?turn:corner&&s<corner.s?corner:c
  const t=(s-l.s)/(r.s-l.s)
  const blend=(a:number,b:number)=>a+(b-a)*t
  const neg=blend(l.neg,r.neg),pos=blend(l.pos,r.pos)
  const x=blend(l.l.x,r.l.x),z=blend(l.l.z,r.l.z),dx=blend(l.r.x,r.r.x)-x,dz=blend(l.r.z,r.r.z)-z
  const point=(d:number)=>{
    const u=(d+neg)/(pos+neg)
    return {x:x+u*dx,z:z+u*dz,y:flight.base,bearing:Math.atan2(dz,dx)}
  }
  const y=campus?campusFold(t,.5):street?3.72:3.32+.86*(s-start)/(end-start)
  return {point,neg,pos,y}
}

const crease=(u:number)=>.14+.39*u,peak=(u:number)=>.453354+.176646*u
function campusFold(t:number,u:number){
  const low=crease(u),high=peak(u)
  const bottom=5.56-2.27*u,ridge=9.35-1.42*u
  if(t<low)return 6.14+(bottom-6.14)*t/low
  if(t<high)return bottom+(ridge-bottom)*(t-low)/(high-low)
  return ridge+(4.18-ridge)*(t-high)/(1-high)
}

export function nativePoint(route:Route,s:number,d=0){
  return landingSection(route,s)?.point(d)??aaltoApron(route).point(s,d)
}

export function nativeEnvelope(route:Route,plan:AaltoLevels,x:number){
  const shape=aaltoPassageEnvelope(route,plan,x)
  const section=landingSection(route,x)
  if(section){
    const {neg,pos,y}=section
    return {...shape,neg,pos,y,hall:true,glazed:true,flight:false,tunnel:false}
  }
  const [upper,lower]=plan.flights
  if(plan.door==='A'){
    if(x>=15&&x<upper.s){
      const t=Math.min(1,(x-15)/2.1)
      return {...shape,campus:false,neg:4.37-(liftBank(plan,upper).end+4.37)*t,pos:4.79-1.11*t,y:4.09-.37*t}
    }
    if(x>=upper.s&&x<upper.s+upper.run)
      return {...shape,y:3.72+2.42*(x-upper.s)/upper.run}
  }
  if(plan.door==='B'){
    if(x<=upper.s){
      return {...shape,hall:true,flight:false,...tietotieWall(x),y:3.72}
    }
    const drop=x-upper.s
    if(drop<upper.run){
      const {left,right}=liftBank(plan,upper)
      const y=drop<4.28?3.72-.16*drop:Math.min(3.97,3.035+.39*(drop-4.28))
      return {...shape,neg:-left,pos:right,y}
    }
    const l=x-upper.s-upper.run
    if(l>=0&&l<8){
      const {neg,pos}=liftBank(plan,upper)
      const t=Math.max(0,(l-5.8)/2.2)
      return {...shape,neg:neg+(2.16-neg)*t,pos:(pos+tietotieReveal)*(1-t)+2.16*t,y:3.97-.65*t,
        flight:false,hall:true,tunnel:false}
    }
  }
  if(x>=lower.s-lower.liftLead&&x<lower.s+lower.run){
    const {left,right,end}=liftBank(plan,lower),s=x-lower.s+lower.liftLead
    const lobby=lower.liftLead>0&&s>=tietotieLobby.doors&&s<tietotieLobby.overlook
    return {...shape,neg:-left,pos:lobby?end:right,hall:x<lower.s,tunnel:false,y:4.18}
  }
  const apron=aaltoApron(route)
  if(x>=lower.s+lower.run){
    const t=Math.max(0,Math.min(1,(x-apron.begin)/(apron.s-apron.begin)))
    const {neg,pos}=liftBank(plan,lower)
    shape.neg=neg+(apron.neg-neg)*t
    shape.pos=pos+(apron.pos-pos)*t
    shape.y=4.36-.18*(1-t)
  }
  return shape
}

export function hallDeparture(route:Route):DepartureScreen{
  const plan=route.aalto!,A=plan.door==='A'
  const s=A?plan.flights[0].s+plan.flights[0].run+11.64:18.85
  const pt=(s:number)=>nativePoint(route,s,nativeEnvelope(route,plan,s).pos-.06)
  const l=pt(s+.5),r=pt(s-.5),p=pt(s)
  return {at:[p.x,p.y+1.57,p.z],width:1.55,bearing:Math.atan2(r.z-l.z,r.x-l.x),wall:true}
}

export function* createAaltoPassage(route:Route,plan:AaltoLevels,quality:'light'|'high',nativeMouth=false,sideOpening?:readonly [number,number],live=false){
  const high=quality==='high',group=new Group()
  const tex=perforation(high),signs=aaltoSigns(plan.door),info=hallMap(),{floor,stone,tactile}=finishes()
  const apron=live?aaltoApron(route):undefined
  const stop=apron?.s??route.length
  const world=([s,h,d]:Point):Point=>{
    const p=apron?nativePoint(route,s,d):route.sample(s,d)
    return [p.x,p.y+h,p.z]
  }
  const pitch=live?.82:1.94
  const b=new Batch(world),panes=new Batch(world),metal=new Batch(world,tex,undefined,([s,,d])=>[s/pitch,d/pitch])
  const stonework=new Batch(world,stone,undefined,([s,h,d])=>[(s+.2*d)/4.3,h/3.5])
  const maps=new Batch(p=>p,info)
  const origin=route.sample(0),sin=Math.sin(origin.bearing),cos=Math.cos(origin.bearing)
  const floorwork=new Batch(world,floor,undefined,p=>{
    const [x,,z]=world(p),u=x-origin.x,v=z-origin.z
    return [(u*sin-v*cos)/4.2,(u*cos+v*sin)/3.2]
  }),dots=new Batch(world,tactile)
  const box=b.box.bind(b)
  const A=plan.door==='A', [hallA,hallZ]=plan.halls,[upper,lower]=plan.flights
  const points=[...new Set([stop,...apron?[apron.begin]:[],...route.breaks,...(live?landingCuts(plan):[]),hallA,hallZ,
    ...(sideOpening??[]),...(A?[.7,4,upper.s-5.4,upper.s-1.6]:[]),...plan.flights.flatMap(x=>[x.s-.75,x.s,x.s+x.run,x.s+x.run+.75])])]
    .filter(x=>x>=0&&x<=stop).sort((a,b)=>a-b)
  const shapes=(s:number)=>live?nativeEnvelope(route,plan,s):aaltoPassageEnvelope(route,plan,s)
  const lamp=(s:number,d:number,h:number,l:number,w:number)=>{
    b.quad([s-l,h+.006,d-w],[s+l,h+.006,d-w],[s+l,h+.006,d+w],[s-l,h+.006,d+w],black)
    for(const k of sides){
      const o=k*l*.69
      b.quad([s+o-.094,h,d-w*.54],[s+o+.094,h,d-w*.54],[s+o+.094,h,d+w*.54],[s+o-.094,h,d+w*.54],
        bright,[1.65,1.65,1.65,1.65])
    }
  }
  function roof(p:ReturnType<typeof shapes>,d:number,x:number){
    const u=d/(d<0?p.neg:p.pos)
    if(live&&p.hall&&A){
      const t=(x-upper.s-upper.run)/(lower.s-upper.s-upper.run)
      const section=windowSection(nativePoint(route,x,-p.neg))
      const inner=d+p.neg-section.overhang
      const u=Math.max(0,inner/(p.neg+p.pos-section.overhang))
      const fold=campusFold(t,u)
      return Math.max(fold,section.height-lower.base-inner*.81)
    }
    if(live&&A&&x>=15&&x<=lower.s+.01)return p.y
    if(p.hall&&A){
      const blend=Math.max(0,Math.min(1,(x-hallA)/1.31,(hallZ-x)/1.31))
      return p.y+blend*(Math.max(-1.57,-1.2*u-.53*Math.abs(u+.33))+.31*Math.cos(u*2+x*.19))
    }
    if(live&&p.hall&&x<upper.s){
      const underFold=3.19+Math.abs(upper.s-bankDepth-x)*.19+(p.neg+d)*.35
      return Math.min(underFold,p.y+Math.min(1,(upper.s-x)/2)*(.24*Math.cos(x*.47+1.16*u)-.12*u))
    }
    if(live&&x>=upper.s)return p.y
    if(p.hall)return p.y+.27*Math.sin(x*.31+1.6*u)-.41*Math.abs(u)
    return p.y+.17*Math.sin(2.4*u+x*.06)
  }
  function lightSlot(s:number,d:number,rake:number){
    const at=(u:number,w:number,h=0):Point=>{
      const x=s+rake*u+w,v=d+u,p=shapes(x)
      return [x,roof(p,v,x)-.123-h,v]
    }
    for(let i=-3;i<3;i++){
      const a=i*.49,e=a+.49
      b.quad(at(a,-.117),at(e,-.117),at(e,.117),at(a,.117),0x161516)
      if(i===-2||i===0||i===1){
        const c=a+.25
        for(let j=0;j<8;j++){
          const rim=(k:number,r:number)=>at(c+r*Math.cos(k*Math.PI/4),r*Math.sin(k*Math.PI/4),.021)
          b.quad(rim(j,.046),rim(j+1,.046),rim(j+1,.097),rim(j,.097),0xffd484,[.67,.67,.011,.011])
          b.quad(at(c,0,.021),rim(j,.046),rim(j+1,.046),at(c,0,.021),0xffedc4,[2.1,1.04,1.04,2.1])
        }
      }
    }
  }
  function board(s:number,d:number,width:number,y:number,row:number,out=false){
    box(s,y-.04,d,.14,.56,width+.18,black)
    for(const k of sides){
      const offset=d+width*k*.38,h=roof(shapes(s),offset,s)-y-.51
      if(h>0)box(s,y+.51,offset,.027,h,.027,black)
    }
    const face=(out:boolean,row:number)=>{
      const x=s+(out?.078:-.078),q=out?1:-1
      signs.face([x,y,d+q*width/2],[x,y,d-q*width/2],.465,row)
    }
    face(out,row)
    face(!out,out?0:2)
  }

  for(let j=1;j<points.length;j++){
    yield
    const x=points[j-1],z=points[j],mid=(x+z)/2,shape=shapes(mid)
    const n=Math.max(1,Math.ceil((z-x)/(shape.hall?1.26:high?.86:1.04)))
    for(let i=0;i<n;i++){
      yield
      const s=x+(z-x)*i/n,t=x+(z-x)*(i+1)/n,u=(s+t)/2
      // Use the owning segment to decide surface type, then evaluate its
      // edges once so thin taper and comb plates never overlap or crack.
      const skin=shapes(s+.00001),end=shapes(t-.00001)
      const width=(j:typeof shape,k:number)=>k<0?-j.neg:j.pos
      const shaft=live&&A&&shape.flight&&mid<upper.s+upper.run
      if(!shape.flight){
        const onLink=live&&!A&&u>upper.s+upper.run
        const color=shape.tunnel?(live?0xa2978b:0xb7b9b8):onLink?0x9e9082:!shape.hall?0xbcb8b1:A?0xb5afa5:0xb0a99c
        const knots=(p:typeof shape,x:number)=>{
          if(apron&&x>=apron.begin){
            const centre=liftBank(plan,lower).axis
            const guide=centre+(A?-5.24:5.09)
            return A?
              [-p.neg,-p.neg+.27,guide-.025,guide+.025,centre-.22,centre+.22,p.pos-.32,p.pos]:
              [-p.neg,-p.neg+.32,centre-.22,centre+.22,guide-.025,guide+.025,p.pos-.27,p.pos]
          }
          if(live&&shape.tunnel)return [-p.neg,-1.34,-.277,.228,.24,.271,p.pos-.18,p.pos]
          if(live&&shape.hall){
            const bend=A?Math.max(0,Math.min(1,(x-hallA-4)/2.6)):0
            const d=A?.85-1.24*bend:x<=upper.s?-1.98+Math.min(1,Math.max(0,(x-24)/6))*2.83:x>lower.s-lower.liftLead-7?0:.88
            const guide=A?-4.64:x<=upper.s?-4.36:4.7
            const lift=Math.max(-p.neg+.28,Math.min(p.pos-.31,guide))
            if(!A&&x>upper.s){
              const approach=Math.max(0,Math.min(1,(upper.s+upper.run+7.82-x)/2.16))
              const stripe=d*approach
              const rail=stripe+.255+(lift-d-.255)*approach
              return [-p.neg,-1.34,stripe-.277,stripe+.228,rail-.015,rail+.015,p.pos-.18,p.pos]
            }
            const lane=Math.max(lift+.37,d)
            return [-p.neg,-p.neg+.16,lift-.018,lift+.018,lane-.253,lane+.253,p.pos-.31,p.pos]
          }
          return [-p.neg,-p.neg+.5,-.51,-.39,.33,.41,p.pos-.72,p.pos]
        }
        const left=knots(skin,s),right=knots(end,t)
        const light=(v:number,d:number)=>{
          if(apron&&u>=apron.begin){
            const glow=Math.exp(-((stop-v)**2)/2.17)
            return .61+.74*glow+.13*Math.cos(d-.42)
          }
          if(live&&shape.tunnel){
            const glow=Math.exp(-((2.16-d)**2)/.26)
            return .26+.88*Math.cos(.98*(v-1.6)+.17*d)**4+.64*glow
          }
          if(live&&shape.hall){
            const profile=v===s?skin:end
            const wall=Math.exp(-((d+profile.neg)**2)/.74)
            const pools=Math.cos((v-2)*.63+.32*d)**4
            if(!A&&v>upper.s+upper.run){
              const strip=Math.exp(-((d-profile.pos)**2)/.39)
              return .24+.69*pools+.23*wall+.39*strip
            }
            const shade=A?Math.exp(-((v-hallA-2.16)**2/8+(d-1)**2/22)):0
            const edge=A?.51:.6*Math.exp(-((d+profile.neg-1)**2)/5.5)
            return (A?.36:.29)+(A?.72:.51)*pools+.55*wall-.24*shade+edge*.21+.08*Math.sin(1.6*v+d*.87)
          }
          const window=A&&shape.hall&&d<0?.11+.32*Math.pow(Math.cos((v-hallA-2)*Math.PI/2.6),6):0
          return .85+.115*Math.sin(v*.68+.21*d)+window+.109*Math.cos(v*1.5+d)
        }
        for(let l=0;l<left.length-1;l++){
          const a=left[l],b=right[l],c=right[l+1],d=left[l+1]
          const guide=l===2||l===4,edge=l===0||l===6
          const up=edge&&l===0?.73:1,down=edge&&l===6?.69:1
          const fine=apron&&u>=apron.begin?l===(A?2:4):live&&shape.tunnel&&l===4
          floorwork.quad([s,0,a],[t,0,b],[t,0,c],[s,0,d],fine?0xeacf8d:guide?0xe7e6d3:color,
            [light(s,a)*up,light(t,b)*up,light(t,c)*down,light(s,d)*down])
        }
      }else b.quad([s,-.28,-skin.neg],[t,-.28,-end.neg],[t,-.28,end.pos],[s,-.28,skin.pos],black)
      for(const k of sides){
        if(shaft&&k<0){
          const edge=-skin.neg
          b.quad([s,-.28,edge],[t,-.28,edge],[t,.14,edge],[s,.14,edge],slate)
          b.quad([s,-.28,edge],[t,-.28,edge],[t,-.28-(route.sample(t).y-lower.base),edge],
            [s,-.28-(route.sample(s).y-lower.base),edge],0x343437)
          continue
        }
        if(shaft&&u>upper.s+upper.run-campusBay.depth){
          const h=campusBay.ceiling
          const at=(x:number,y:number,d:number):Point=>[x,lower.base+y-route.sample(x).y,d]
          const a=at(s,0,bankSide),c=at(t,0,bankSide),p=at(t,0,upperWing),q=at(s,0,upperWing)
          const l=at(s,h,bankSide),r=at(t,h,bankSide),w=at(t,h,upperWing),v=at(s,h,upperWing)
          floorwork.quad(a,c,p,q,0xaca599,[.72,.75,.49,.39])
          b.quad(l,r,w,v,0x141419)
          b.quad(q,p,w,v,0x222326,[.43,.69,1.12,.84])
          b.quad(a,c,[t,.14,bankSide],[s,.14,bankSide],0x36393b)
          b.quad(l,r,[t,end.y+.16,bankSide],[s,skin.y+.16,bankSide],0xb6b0a7,[.56,.64,1,.91])
          const y=h+1.23
          b.quad(at(s,y,bankSide-.008),at(t,y,bankSide-.008),
            at(t,y+.012,bankSide-.008),at(s,y+.012,bankSide-.008),0x6a6561)
          const pLamp=at(u,h-.14,upperWing-.84)
          if(t-s>.5)lamp(u,pLamp[2],pLamp[1],.22,.06)
          continue
        }
        if(k<0&&sideOpening&&u>sideOpening[0]&&u<sideOpening[1]){
          b.quad([s,3.54,-skin.neg],[t,3.54,-end.neg],[t,end.y+.2,-end.neg],[s,skin.y+.2,-skin.neg],slate)
          continue
        }
        const d=width(skin,k),o=width(end,k)
        if(live&&!A&&shape.flight&&u<upper.s+upper.run&&k>0){
          b.quad([s,2.52,d],[t,2.52,o],[t,4.35,o],[s,4.35,d],0x383435,[.43,.57,.97,.83])
          continue
        }
        const bHall=!A&&shape.hall
        if(live&&!A&&k>0&&u>=lower.s-lower.liftLead+tietotieLobby.overlook&&u<lower.s+lower.run)continue
        if(live&&!A&&(shape.tunnel||bHall&&u>upper.s+upper.run+5.8&&u<lower.s-lower.liftLead-2.9)){
          connectorWall(b,s,t,d,o,skin.y+.01,end.y+.01,i%3===0)
          continue
        }
        const seenThrough=bHall&&k<0&&u>4.45&&u<(live?upper.s:hallZ-3.92)
        if(live&&bHall&&u>upper.s+upper.run&&u<upper.s+upper.run+5.8){
          const wall=(a:number,v:number,y:number,h:number,inset:number,tint:number,light?:number[])=>{
            const w=d-k*inset
            b.quad([a,y,w],[v,y,w],[v,h,w],[a,h,w],tint,light)
          }
          if(k>0){
            wall(s,t,0,.088,0,slate)
            wall(s,t,.088,.63,0,0xe6f9ed,[1.94,1.94,.97,.97])
            wall(s,t,.63,2.59,0,0xb0cbd2,[1.37,1.33,.75,.66])
            wall(s,t,2.59,4.11,0,0xacc5c7,[.81,.81,1.05,1.05])
            wall(s,s+.012,.088,4.11,.008,0x79878a)
            for(const h of [.73,.91]){
              wall(s,t,h,h+.025,.095,steel)
              box(s+.12,h-.094,d-.068,.022,.1,.063,slate)
            }
          }else{
            const lamp=t-s>.62&&(u<upper.s+upper.run+1||u>upper.s+upper.run+1.7&&u<upper.s+upper.run+3)
            const a=lamp?1.24:.68
            for(const [l,r,g,f] of [[s,u,.68,a],[u,t,a,.68]]){
              wall(l,r,-.12,1.63,0,0xcac6b9,[.36,.36,.65,.65])
              wall(l,r,1.63,2.44,0,0xcac6b9,[.65,.65,f,g])
              wall(l,r,2.44,3.06,0,0xcac6b9,[g,f,.72,.72])
              wall(l,r,3.06,4.09,0,0xcac6b9,[.72,.72,.41,.41])
            }
            wall(s,s+.013,.11,4.08,.012,0x8e8d8a)
            wall(s,t,0,.112,.012,slate)
            if(lamp){
              box(u,2.334,d+.017,.192,.208,.052,0x191c1e)
              wall(u-.046,u+.046,2.39,2.481,.046,bright,[1.7,1.7,1.7,1.7])
            }
          }
          continue
        }
        if(live&&seenThrough){
          const l=roof(skin,d,s)+.11,r=roof(end,o,t)+.11
          b.quad([s,-.16,d],[t,-.16,o],[t,.41,o],[s,.41,d],0x30363c,[.58,.65,.95,1])
          panes.quad([s,.41,d],[t,.41,o],[t,r,o],[s,l,d],0x76afd3,[.25,.42,1.15,.88])
          b.quad([s,.39,d+.031],[s+.068,.39,d+.031],[s+.068,l,d+.031],[s,l,d+.031],0x141c24)
          b.quad([s+.068,.39,d+.031],[s+.087,.39,d+.031],[s+.087,l,d+.031],[s+.068,l,d+.031],0x54616a)
          if(s>elbow&&s<glazingEnd){
            b.quad([s,.42,d+.054],[t,r-.39,o+.054],[t,r-.24,o+.054],[s,.57,d+.054],0x1e2b34)
          }
          continue
        }
        const surface=live&&bHall&&u<upper.s?0x28272a:seenThrough?0xa2b4c0:bHall&&k>0?0xd4d5d4:shape.campus?0x9b593f:(k>0&&shape.flight&&!A&&mid<upper.s+upper.run)?0x454954:
          (shape.hall&&A&&k>0)?0x434342:shape.tunnel?0xcccecd:bone
        const base=(h:number)=>Math.min(h,shape.y-.34)
        const ceiling=(p:typeof shape)=>Math.max(roof(p,width(p,k),p===skin?s:t)+.18,p.y+.13)
        const daylight=shape.hall&&A&&k<0
        const wallTop=(p:typeof shape,x:number,v:number)=>daylight&&live?
          windowSection(nativePoint(route,x,v)).wall-lower.base:base(daylight?3.83:ceiling(p))
        const h=wallTop(skin,s,d),f=wallTop(end,t,o)
        const wall=daylight?stonework:b
        const spill=(x:number)=>.5+.5*Math.cos(x*1.37)
        const shade=(x:number,y:number)=>{
          const pool=Math.pow(Math.cos((x-hallA-2)*Math.PI/2.6),6)
          return .27+.28*y+3.156*pool*(1-y)**4
        }
        if(live&&daylight){
          const sample=(i:number,j:number):Point=>[s+(t-s)*i/4,-.19+(.19+h+(f-h)*i/4)*j/3,d+(o-d)*i/4]
          const lit=(i:number,j:number)=>shade(s+(t-s)*i/4,j/3)
          for(let i=0;i<4;i++)for(let j=0;j<3;j++)
            wall.quad(sample(i,j),sample(i+1,j),sample(i+1,j+1),sample(i,j+1),0xefe3d5,
              [lit(i,j),lit(i+1,j),lit(i+1,j+1),lit(i,j+1)])
        }else wall.quad([s,-.19,d],[t,-.19,o],[t,f,o],[s,h,d],surface,
          [.42+.33*spill(s),.42+.33*spill(t),.89+.31*spill(t),.89+.31*spill(s)])
        if(!seenThrough&&!shape.campus){
          const l=d-k*.01,r=o-k*.01
          for(let y=1.2;y<Math.min(h,f)-.02;y+=1.2){
            b.quad([s,y,l],[t,y,r],[t,y+.009,r],[s,y+.009,l],daylight?0x88847e:0x787777)
            if(daylight)for(const v of [.17,.83])box(s+v*(t-s),y-.23,l+v*(r-l),.022,.028,.018,0x514f4d)
          }
          b.quad([s,.1,l],[s+.008,.1,l],[s+.008,h,l],[s,h,l],daylight?0x716e67:0x848382)
        }
        b.quad([s,0,d-k*.019],[t,0,o-k*.019],[t,.14,o-k*.019],[s,.14,d-k*.019],slate)
        if(shape.campus&&u>4&&u<upper.s-6){
          // A Bloc: hand-laid brick against the glazed shop reveals, not
          // a uniform white shaft all the way to the first bank.
          for(let l=0;l<19;l++){
            const y=.18+.173*l,knot=s+(l%2?.63:.26)*(t-s)
            b.quad([s,y,d-k*.011],[t,y,o-k*.011],[t,y+.012,o-k*.011],[s,y+.012,d-k*.011],0x947d6f)
            b.quad([knot-.009,y,d-k*.011],[knot+.011,y,d-k*.011],[knot+.011,y+.173,d-k*.011],[knot-.009,y+.173,d-k*.011],0x947d6f)
          }
        }
        if(seenThrough){
          b.quad([s,.37,d+.014],[t,.37,o+.014],[t,.43,o+.014],[s,.43,d+.014],0xb4b7aa)
          b.quad([s,2.44,d+.014],[t,2.44,o+.014],[t,2.49,o+.014],[s,2.49,d+.014],steel)
          box(s,.41,d,.046,3.47,.059,0x444b48)
        }
        if(daylight&&live)continue
        if(daylight){
          const q=ceiling(skin),r=ceiling(end)
          b.quad([s,h,d],[t,f,o],[t,r,o],[s,q,d],0xbdced6,[1.12,1.24,1.61,1.48])
          b.quad([s,h,d-.018*k],[t,f,o-.018*k],[t,f+.07,o-.018*k],[s,h+.07,d-.018*k],steel)
          b.quad([s,h,d],[s+.046,h,d],[s+.046,q,d],[s,q,d],0x526266)
          for(const j of [.34,.7])b.quad([s,h+(q-h)*j,d+.014],[t,f+(r-f)*j,o+.014],
            [t,f+(r-f)*j+.039,o+.014],[s,h+(q-h)*j+.039,d+.014],0xb8ced2)
        }else if(h<ceiling(skin)-.14){
          b.quad([s,h,d],[t,f,o],[t,ceiling(end),o],[s,ceiling(skin),d],surface,[.92,.98,.89,.75])
        }
        if(shape.flight&&!live){
          const wallBand=shape.glazed&&k>0
          const yy=wallBand?2.56:2.28
          b.quad([s,yy,d-k*.046],[t,yy,o-k*.046],[t,yy+.063,o-k*.046],[s,yy+.063,d-k*.046],
            warm,[1.45,1.29,1.17,1.36])
        }else if(!shape.flight&&!shape.hall&&!shape.campus){
          const y=.86
          b.quad([s,y,d-k*.087],[t,y,o-k*.087],[t,y+.043,o-k*.087],[s,y+.043,d-k*.087],steel)
        }
      }

      if(live&&shape.hall&&A)continue
      const spans=shape.hall||shaft?8:shape.tunnel?(live?3:2):4
      for(let k=0;k<spans;k++){
        const point=(p:typeof shape,x:number,v:number):Point=>{
          const neg=shaft?-liftBank(plan,upper).end:p.neg
          const d=-neg+(neg+p.pos)*v/spans
          return [x,roof(p,d,x),d]
        }
        const a=point(skin,s,k),d=point(skin,s,k+1),q=point(end,t,k),r=point(end,t,k+1)
        if(shape.campus||shape.tunnel&&!live)b.quad(a,q,r,d,shape.campus?0xc6c5cc:0x858280,[.72,.87,.94,.76])
        else{
          const [l,h,v,m]=(k+i)%2?[a,q,r,d]:[q,r,d,a]
          b.quad(l,h,v,m,seam)
          const light=([x,,d]:Point)=>{
            const ratio=Math.max(-1,Math.min(1,d/(d<0?shaft?6.66:skin.neg:skin.pos)))
            const gleam=(1+Math.cos(.54*x+ratio*1.4))/2
            return metalTint(Math.abs(ratio)**3*gleam,.46*gleam*(1-ratio*ratio),gleam)
          }
          const shaftLight=shape.hall?.43:.56
          const level=shape.tunnel?.149:live&&!A&&mid>upper.s+upper.run?.224:shape.hall&&A?.64:live?shaftLight:.76
          facet(metal,l,h,v,light,level+.13*Math.cos(i*31+j+k*9))
          facet(metal,v,m,l,light,level+.15*Math.sin(i*17+j+k*19))
        }
      }
      if(!(live&&(shape.flight||shape.hall||shape.tunnel))&&i%(shape.flight?5:shape.tunnel?4:3)===0&&t-s>.1){
        const y=shape.y-(shape.hall&&A?.97:.32)
        lamp(u,shape.hall&&A?(i%2?-1.06:1.56):shape.glazed&&!A?-1.0:.32,y,shape.tunnel?.74:.53,shape.tunnel?.086:.108)
      }
    }
  }

  if(A){
    for(let s=1.6;s<(live?15:upper.s-2);s+=1.02){
      const shape=shapes(s)
      box(s,shape.y-.16,(shape.pos-shape.neg)/2,.094,.17,shape.pos+shape.neg,0xe2dfd8)
    }
    if(!live)board(upper.s-.6,0,4.4,2.85,0)
    if(live){
      const start=upper.s+upper.run
      const end=lower.s
      const bank=liftBank(plan,lower),top=shapes(start).y
      const at=(i:number,j:number):Point=>{
        const u=j/12,low=crease(u),ridge=peak(u)
        const corner=windowEnd+(.94-windowEnd)*u
        const t=i<=5?i*low/5:i<=10?low+(i-5)*(ridge-low)/5:i<16?ridge+(i-10)*(corner-ridge)/5:1
        const x=start+(end-start)*t,p=shapes(x)
        const neg=p.neg-windowSection(nativePoint(route,x,-p.neg)).overhang
        const d=u*(neg+p.pos)-neg
        return [x,roof(p,d,x),d]
      }
      const tone=([x,,d]:Point)=>{
        const glow=Math.exp(-(((x-start-13)/3)**2+((d-2.1)/3.7)**2))
        const skylight=Math.exp(-(((x-start-7)/4.3)**2+((d+4.8)/2.9)**2))
        const lamps=Math.exp(-(((x-start-10)/3.2)**2+((d+2.7)/2.8)**2))
        return metalTint(1.49*glow+.26*lamps,.71*skylight,.27+.56*Math.cos(x*.82+d*.68))
      }
      for(let i=0;i<16;i++)for(let j=0;j<12;j++){
        const a=at(i,j),v=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1)
        const level=i<5?.28:i<10?.79:.37
        b.quad(a,v,c,d,seam)
        facet(metal,a,v,c,tone,level+.13*Math.cos(i*13+j*3))
        facet(metal,c,d,a,tone,level+.15*Math.sin(i*17+j*7))
      }
      const rear=start-campusBay.depth,h=campusBay.ceiling
      const across=(x:number,l:number,r:number,y:number,h:number,tint:number,light?:number[])=>{
        const q=lower.base-route.sample(x).y
        b.quad([x,y+q,l],[x,y+q,r],[x,h+q,r],[x,h+q,l],tint,light)
      }
      for(let j=0;j<12;j++){
        const a=at(0,j),q=at(0,j+1)
        if(a[1]>6.14||q[1]>6.14)b.quad([start,6.13,a[2]],[start,6.13,q[2]],q,a,0x716056)
      }
      across(start,bankSide,upperWing,h,top+.1,0x151519)
      across(rear,bankSide,upperWing,0,h,0x161b22)
      for(let j=0;j<4;j++){
        const w=(upperWing-bankSide)/4,d=bankSide+w*j
        across(start+.012,d+.016,d+w,h,top,0x353639,[2.52,.62,.48,.66])
        across(rear+.012,d+.016,d+w,.14,h,0x343639,[.25,.42,.85,.66])
        if(j===1||j===2){
          across(rear+.032,d+.035,d+.75,0,1.91,0x096895)
          across(rear+.041,d+.092,d+.694,.44,1.61,0x243b4c)
          across(rear+.054,d+.162,d+.622,1.02,1.49,0x6bb2cd)
          across(rear+.054,d+.12,d+.39,.81,.875,0xc3cbce)
          const y=lower.base+1.66-route.sample(rear+.054).y
          signs.face([rear+.054,y,d+.732],[rear+.054,y,d+.05],.146,3)
        }
      }
      const left=bank.end-campusPier
      across(end-.004,left,bank.end,-.016,4.52,0xbfb8ab,[2.35,.72,.44,.74])
      across(end-.009,left+.46,bank.end-.36,.03,2.48,0xbcb2a2,[1.29,.89,.73,.65])
      across(end-.016,left+.46,left+.51,.03,2.49,0x636260)
      across(end-.015,bank.end-.4,bank.end-.36,.03,2.49,0x636260)
      across(end-.013,left,bank.end,2.48,2.67,0x685e55)
      for(const d of [left+.11,bank.end-.19]){
        across(end-.021,d,d+.061,0,2.49,0x848582)
        across(end-.024,d,d+.018,0,2.49,0xf3edda)
      }
      across(end-.158,bank.end,bank.edge,3.025,4.52,0x1e2024)
      across(end-.006,bank.edge,bankSide,4.006,4.53,0x67412f)
      for(const d of [bank.end,bank.end+2.3]){
        across(end-.169,d+.056,d+2.244,3.1,4.46,0x233640,[.6,.5,1.06,1.32])
        for(const v of [.25,1.32,1.48,2.1])across(end-.183,d+v,d+v+.047,3.09,4.29,black)
      }
    }
    for(let u=live?upper.s+upper.run+1.9:hallA+2;u<(live?lower.s-1.3:hallZ-2);u+=2.6){
      const neg=shapes(u).neg,v=-neg+.46
      for(let i=0;i<12;i++){
        const p=(k:number,r:number):Point=>[u+Math.sin(k*Math.PI/6)*r,.015,v+Math.cos(k*Math.PI/6)*r]
        b.quad(p(i,.119),p(i+1,.119),p(i+1,.096),p(i,.096),steel)
        b.quad(p(i,.096),p(i+1,.096),p(i,0),p(i,0),bright)
      }
      if(live){
        const l=u-1.3,r=u+1.3
        b.quad([l,.01,.043-shapes(l).neg],[r,.01,.043-shapes(r).neg],
          [r,.1,.043-shapes(r).neg],[l,.1,.043-shapes(l).neg],steel)
      }
    }
    board(lower.s-(live?3.12:.19),live?.81:0,live?3.16:5.08,live?3.84:2.83,0)
    if(nativeMouth&&!live)board(route.length-.32,0,3.1,2.76,2,true)
  }else{
    if(!live){
      // At B the two inclined elevator tracks are *parallel* to the long
      // triple bank, behind angled steel/glass on the side. Static models
      // have no controls; they are not advertised as usable ride routes.
      function inclined(s:number,d:number,h:number):Point{
        return [s,h,d]
      }
      const a=upper.s
      const n=Math.ceil(upper.run/(high?.94:1.22))
      for(let i=0;i<n;i++){
        const u=a+i*upper.run/n,v=a+(i+1)*upper.run/n
        for(const d of [3.69,5.48,7.13]){
          b.quad(inclined(u,d,.12),inclined(v,d,.12),inclined(v,d,2.69),inclined(u,d,2.69),
            d<3.7?glass:0x465b63,[.37,.52,.9,.72])
          b.quad(inclined(u,d+.023,.57),inclined(v,d+.023,.57),inclined(v,d+.023,.651),inclined(u,d+.023,.651),steel)
          b.quad(inclined(u,d+.023,2.46),inclined(v,d+.023,2.46),inclined(v,d+.023,2.56),inclined(u,d+.023,2.56),steel)
          box(u,.17,d+.03,.07,2.51,.063,0x32424a)
        }
        for(const d of [3.91,5.27,5.68,6.92]){
          b.quad([u,.015,d],[v,.015,d],[v,.087,d],[u,.087,d],steel)
        }
      }
    }
    for(const {s:mid,offset:d} of plan.machines){
      box(mid,0,d,.78,1.86,.68,0x145383)
      box(mid-.407,.91,d,.029,.49,.5,0x79bccc)
      box(mid-.418,.49,d,.026,.29,.49,0xece7df)
    }
    if(live){
      const x=upper.s+upper.run+.015,edge=liftBank(plan,upper).end
      const panel=(l:number,r:number,y:number,h:number,tint:number)=>
        b.quad([x,y,l],[x,y,r],[x,h,r],[x,h,l],tint,[1.1,1.52,.62,.34])
      panel(edge,edge+tietotieReveal,0,4.11,0x121f22)
      const d=-2.022
      signs.face([x+3.02,2.41,d],[x+5.69,2.41,d],.39,2)
      box(x+3.92,.17,d-.018,1.17,1.21,.021,slate)
      for(let j=0;j<20;j++)box(x+3.92,.19+.06*j,d,1.17,.012,.017,steel)
    }
    if(live){
      tietotieAisle(route,b,panes,metal,floorwork,signs,lightSlot)
      const door=glazedDoors(route,b,panes,signs)
      landingBoards(b,maps,signs,world,shapes,lower.s-lower.liftLead,door,info.image.width/info.image.height)
      for(let x=upper.s+upper.run+9.62,i=0;x<lower.s-lower.liftLead-7.5;x+=3.21,i++)
        lightSlot(x,i%2?-.21:.34,i%3===0?-.54:.32)
    }else{
      board(upper.s+.14,0,5.29,2.85,0)
      board(upper.s+upper.run+5.4,0,3.68,2.79,1)
    }
  }

  if(live){
    if(!A)for(let s=hallA+2.7,i=0;s<hallZ-2;s+=2.75,i++){
      const left=i%2===0
      lightSlot(s,left?-1.98:1.04,left?.42:-.52)
    }
    for(const f of plan.flights)for(let s=f.s+1.75,i=0;s<f.s+f.run-1;s+=3.25,i++)
      lightSlot(s,liftBank(plan,f).axis,i%2?.38:-.42)
    const start=A?upper.s+upper.run:4.45,end=A?lower.s:elbow
    const wall=(s:number,h:number,inset=.016):Point=>[s,h,shapes(s).pos-inset]
    const panel=(a:number,z:number,y:number,h:number,inset:number,tint:number,light?:number[])=>
      b.quad(wall(a,y,inset),wall(z,y,inset),wall(z,h,inset),wall(a,h,inset),tint,light)
    const strip=(a:number,z:number,y:number,h:number,row:number)=>signs.face(wall(z,y,.083),wall(a,y,.083),h,row)
    const span=(end-start)/18
    for(let j=0;j<18;j++){
      const a=start+span*j,v=a+span
      const service=j===9||A&&j===16
      panel(a,v,0,.142,.024,0x15181c)
      panel(a,v,.142,2.54,.025,service?0x1d1d21:0x34363a,[.58,.67,1.06,.87])
      panel(a,a+.019,0,2.57,.032,0x17191c)
      panel(a,v,2.54,2.6,.07,0x13181e)
      if(service){
        panel(a+.08,a+.136,.93,1.08,.048,0x303238)
        panel(a+.065,a+.23,1.02,1.061,.053,0xcacdd3)
      }
      if(A){
        const top=(x:number)=>roof(shapes(x),shapes(x).pos,x)+.24
        const glow=(x:number)=>.3+4.32*Math.exp(-(((x-start-12.68)/2.78)**2))
        const l=top(a),r=top(v)
        const topLight=(x:number)=>.32+.34*(glow(x)-.3)
        const spot=(x:number,y:number)=>topLight(x)+(j%3===2?2.36*Math.exp(-(((x-(a+v)/2)/.24)**2+((y-3.21)/.25)**2)):0)
        const cap=Math.min(l,r,3.92)
        for(let i=0;i<4;i++){
          const x=a+span*i/4,t=x+span/4
          for(const [y,h] of [[3.05,3.21],[3.21,3.42],[3.42,cap]]){
            panel(x,t,y,h,.031,0x64666a,[spot(x,y),spot(t,y),spot(t,h),spot(x,h)])
          }
        }
        b.quad(wall(a,cap,.031),wall(v,cap,.031),wall(v,r,.031),wall(a,l,.031),0x64666a,
          [topLight(a),topLight(v),glow(v),glow(a)])
        b.quad(wall(a,3.05,.037),wall(a+.013,3.05,.037),wall(a+.013,l,.037),wall(a,l,.037),0x454544)
        for(let y=3.91;y<Math.min(l,r);y+=.96)panel(a,v,y,y+.013,.041,0x373837)
      }
      if(A&&(j===13||j===14))for(let k=0;k<8;k++)panel(a+.15,v-.16,3.83+.059*k,3.858+.059*k,.05,0x141719)
      if(j%3===2){
        panel(a+.13,v-.18,3.16,3.26,.042,0x1b1916)
        for(let l=0;l<4;l++)panel(a+.18+.105*l,a+.24+.105*l,3.197,3.24,.05,0xffdda2,[1.84,1.84,2,2])
      }
    }
    const wc=start+3*span
    for(let j=0;j<3;j++){
      const a=wc+j*2*span,v=a+2*span
      panel(a,v,.032,2.58,.043,0x707170)
      for(let k=0;k<12;k++){
        const z=a+.02+k*(v-a-.04)/12,t=z+(v-a-.04)/12
        const shine=(k:number)=>.57+.39*Math.abs(Math.sin(k*.26+j*2.85))
        const y=[.06,.52,.79,1.16,1.64,1.91,2.52],h=[.57,.47,.29,.76,1.08,.81,.97]
        for(let n=1;n<y.length;n++)panel(z,t,y[n-1],y[n],.057,n===4?0xb1bdc9:0xb8b5b1,
          [shine(k)*h[n-1],shine(k+1)*h[n-1],shine(k+1)*h[n],shine(k)*h[n]])
      }
      for(const z of [a+.42*span,v-.42*span])panel(z,z+.018,.025,2.29,.061,0x4f5355)
      panel(a+.42*span,v-.42*span,2.29,2.303,.061,0x434648)
      panel(a+.51*span,a+.58*span,.87,1.12,.071,0x505150)
      panel(a+.49*span,a+.72*span,.99,1.04,.081,0xdcdbd3)
      strip(a+.48*span,v-.48*span,1.78,.208,j===2?4:8)
    }
    panel(start,end,2.59,3.05,.076,0x1e1f21)
    strip(start,wc,2.602,.434,7)
    strip(wc,wc+6*span,2.602,.434,5)
    strip(wc+6*span,end,2.602,.434,0)
    if(!A){
      for(const f of plan.machines)directoryPanel(b,signs,f.s,f.offset-.35*Math.sign(f.offset),3,.77,1.66,.136)
      for(const [v,d] of [[11.3,-1.32],[8.7,1.72],[5.49,3.98],[2.74,.34]])lightSlot(upper.s-v,d,.28)
      const lift=lower.s-lower.liftLead
      for(const v of [1.55,3.51,5.82])lightSlot(lift-v,.1,v===1.55?-.55:.46)
      for(const v of [3.44,6.65])lightSlot(lift+v,5.14,v===3.44?-.48:.4)
      for(let x=lift+1.23;x<lower.s;x+=2.63)lightSlot(x,.16,.47)
      for(const v of [1.32,3.56,5.12])lightSlot(upper.s+upper.run+v,v===3.56?1.32:4.89,v===3.56?-.54:.61)
    }else{
      board(start+.63,.89,3.43,4.21,0)
      lightSlot(start+3.46,1.73,.54)
      lightSlot(start+6.32,-1.98,.42)
      lightSlot(start+8.82,-4.06,-.57)
      lightSlot(start+11.64,-3.09,.49)
      lightSlot(start+14.28,-4.09,-.54)
      lightSlot(start+16.28,.97,.17)
      lightSlot(start+17.67,-3.38,-.1)
      const place=(x:number,y:number,d:number):Point=>[x,y,d-shapes(x).neg]
      for(const mid of [start+1.38,start+4.08]){
        const a=mid-.91,c=mid+.91
        const board=(v:number,f:number,g:number)=>b.quad(place(a,f,v),place(c,f,v),place(c,g,v),place(a,g,v),black)
        board(.06,.12,2.41)
        board(.075,.16,.29)
        const map=(x:number,y:number)=>world(place(x,y,.085))
        maps.quad(...fitPanel([map(a+.044,.7),map(c-.044,.7),map(c-.044,2.3),map(a+.044,2.3)],info.image.width/info.image.height),0xffffff)
      }
    }
    const rails=readerRails(route)
    const {s}=rails[0]
    const l=rails[0].offset-.14,r=rails.at(-1)!.offset+(A?.12:.92)
    b.quad([s-.04,.006,l],[s-.04,.006,r],[s+.04,.006,r],[s+.04,.006,l],0xddac58)
    for(const {s:x,offset,facing} of rails){
      const a=offset+facing*.11,z=offset+facing*.854
      const d=(a+z)/2
      b.quad([x-1.11,.007,d-.35],[x-1.11,.007,d+.35],[x-.82,.007,d+.35],[x-.82,.007,d-.35],0x276592)
      for(const v of [.88,.95,1.02]){
        b.quad([x-v,.01,d-.22],[x-v,.01,d+.22],[x+.017-v,.01,d+.22],[x+.017-v,.01,d-.22],0xafd6e0)
      }
      box(x,.94,d,.041,.045,.78,steel)
      box(x,0,z,.043,.958,.043,steel)
      box(x,.487,d,.03,.403,.736,0x166396)
      signs.face([x-.018,.493,Math.min(a,z)],[x-.018,.493,Math.max(a,z)],.39,9)
      signs.face([x+.018,.493,Math.max(a,z)],[x+.018,.493,Math.min(a,z)],.39,9)
    }
  }
  for(const o of hallFixtures(route))if(o.kind==='reader'&&(A||live))ticketReader(b,o.s,o.offset)
  if(!A)board(hallA+.49,0,3.23,2.78,0)
  const ss=lower.s+lower.run
  if(!live)board(ss+Math.min(2.63,(stop-ss)/2),0,3.32,2.87,2,true)
  if(!live)board(route.length-2.27,0,3.45,2.78,1)
  for(const f of plan.flights){
    yield
    const centre=live?liftBank(plan,f).axis:0
    const span=live?2.52:1.67,l=centre-span,r=centre+span
    for(const s of [f.s-.57,f.s+f.run+.56]){
      yield
      if(live){
        b.quad([s-.35,.012,l],[s+.35,.012,l],[s+.35,.012,r],[s-.35,.012,r],0x696768,[.73,.63,1.19,.78])
        for(let j=0;j<39;j++)for(const d of [-.18,.18]){
          const x=s+d,p=l+.143+j*.125
          b.quad([x-.021,.017,p],[x,.017,p-.023],[x+.021,.017,p],[x,.017,p+.023],0xccc8b7)
        }
      }else dots.quad([s-.23,.009,l],[s+.23,.009,l],[s+.23,.009,r],[s-.23,.009,r],0xf0e3c9,
        [1.01,1.01,1.01,1.01],3.7,1)
    }
  }
  const banks=(live?[]:plan.flights).map(({s,run,rise,lanes})=>{
    const stairs=createEscalator({run,rise:Math.abs(rise),lanes,width:lanes*1.8,quality})
    const dest=route.sample(s+run)
    stairs.group.position.set(dest.x,dest.y,dest.z)
    stairs.group.rotation.y=-Math.PI/2-dest.bearing
    group.add(stairs.group)
    return stairs
  })
  const frees=yield* finishEach([b,metal,floorwork,stonework,dots,maps],group)
  if(live&&!A)frees.push(yield* panes.finishing(group,.52))
  frees.push(yield* signs.finishing(group,world))
  if(A)frees.push(aaltoGallery(group,world))
  return {group,update(t:number){banks.forEach(o=>o.update(t))},dispose(){
    group.removeFromParent()
    banks.forEach(o=>o.dispose())
    frees.forEach(f=>f())
    for(const copy of [tex,info,floor,stone,tactile])copy.dispose()
  }}
}

export function readerRails(route:Route){
  return hallFixtures(route).filter(o=>o.kind==='reader')
}

function hallFixtures(route:Route){return route.hall?.fixtures??[]}
