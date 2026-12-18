import {aaltoSigns,directoryPanel,hallMap,ticketReader} from './guide.js'
import {Group} from 'three'
import {aaltoApron} from './apron.js'
import {liftBank} from './native-lifts.js'
import {createEscalator} from '../escalator/index.js'
import {finishes} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {bone,bronze,facet,metalTint,perforation,seam,sides,slate} from './material.js'
import {aaltoGallery} from './gallery.js'
import type {AaltoLevels} from './layout.js'
import type {passage} from '../passage/layout.js'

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
  return plan.flights.flatMap(f=>[f.s-2.1,f.s-1.65,f.s-1.4,f.s,f.s+f.run,f.s+f.run+1.54,f.s+f.run+2.1])
}

export function nativeEnvelope(route:Route,plan:AaltoLevels,x:number){
  const shape=aaltoPassageEnvelope(route,plan,x)
  if(plan.door==='B'&&shape.hall)shape.pos=Math.min(shape.pos,3.38+Math.max(0,20.56-x))
  for(const f of plan.flights){
    const gap=Math.max(f.s-x,x-f.s-f.run)
    if(gap<0){
      if(plan.door==='B'&&f===plan.flights[0])shape.pos=3.68
      continue
    }
    if(gap>=2.1)continue
    const {side,end,inclined}=liftBank(plan,f)
    const flare=Math.min(1,(2.1-gap)/.56,inclined&&x<f.s?(1.65-gap)/.25:1)
    const neg=side<0?-end:2.06,pos=side>0?end:3.68
    shape.neg=Math.max(shape.neg,1.82+(neg-1.82)*flare)
    shape.pos=Math.max(shape.pos,1.82+(pos-1.82)*flare)
  }
  const apron=aaltoApron(route)
  if(x>=apron.begin){
    const t=Math.min(1,(x-apron.begin)/(apron.s-apron.begin))
    const {side,end}=liftBank(plan,plan.flights[1])
    const neg=side<0?-end:2.06,pos=side>0?end:3.68
    shape.neg=neg+(apron.neg-neg)*t
    shape.pos=pos+(apron.pos-pos)*t
    shape.y=3.9+.32*(1-t)
  }
  return shape
}

export function createAaltoPassage(route:Route,plan:AaltoLevels,quality:'light'|'high',nativeMouth=false,sideOpening?:readonly [number,number],live=false){
  const high=quality==='high',group=new Group()
  const tex=perforation(high),atlas=aaltoSigns(plan.door),info=hallMap(),{floor,stone,tactile}=finishes()
  const apron=live?aaltoApron(route):undefined
  const stop=apron?.s??route.length
  const world=([s,h,d]:Point):Point=>{
    const p=apron?apron.point(s,d):route.sample(s,d)
    return [p.x,p.y+h,p.z]
  }
  const b=new Batch(world),metal=new Batch(world,tex,undefined,([s,,d])=>[s/1.94,d/1.94])
  const stonework=new Batch(world,stone,undefined,([s,h,d])=>[(s+.2*d)/4.3,h/3.5])
  const maps=new Batch(world,info)
  const floorwork=new Batch(world,floor,undefined,([s,,d])=>[s/4,d/4]),dots=new Batch(world,tactile),signs=new Batch(world,atlas)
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
    if(p.hall&&A){
      const blend=Math.max(0,Math.min(1,(x-hallA)/1.31,(hallZ-x)/1.31))
      return p.y+blend*(Math.max(-1.57,-1.2*u-.53*Math.abs(u+.33))+.31*Math.cos(u*2+x*.19))
    }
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
          const rim=(k:number)=>at(c+.061*Math.cos(k*Math.PI/4),.061*Math.sin(k*Math.PI/4),.021)
          b.quad(at(c,0,.021),rim(j),rim(j+1),at(c,0,.021),0xffedc4,[2.1,2.1,2.1,2.1])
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
      signs.quad([x,y,d+q*width/2],[x,y,d-q*width/2],[x,y+.465,d-q*width/2],[x,y+.465,d+q*width/2],
        0xffffff,undefined,1,.195,1-(row+1)/5+.002)
    }
    face(out,row)
    face(!out,out?0:2)
  }

  for(let j=1;j<points.length;j++){
    const x=points[j-1],z=points[j],mid=(x+z)/2,shape=shapes(mid)
    const n=Math.max(1,Math.ceil((z-x)/(shape.hall?1.26:high?.86:1.04)))
    for(let i=0;i<n;i++){
      const s=x+(z-x)*i/n,t=x+(z-x)*(i+1)/n,u=(s+t)/2
      // Use the owning segment to decide surface type, then evaluate its
      // edges once so thin taper and comb plates never overlap or crack.
      const skin=shapes(s+.00001),end=shapes(t-.00001)
      const width=(j:typeof shape,k:number)=>k<0?-j.neg:j.pos
      if(!shape.flight){
        const color=shape.tunnel?0xb7b9b8:shape.hall&&!A?0xb5afb2:0xc9c6c2
        const knots=(p:typeof shape)=>[-p.neg,-p.neg+.5,-.51,-.39,.33,.41,p.pos-.72,p.pos]
        const left=knots(skin),right=knots(end)
        const light=(v:number,d:number)=>{
          const window=A&&shape.hall&&d<0?.21+.32*Math.pow(Math.sin(v*1.27),6):0
          return .85+.115*Math.sin(v*.68+.21*d)+window+.109*Math.cos(v*1.5+d)
        }
        for(let l=0;l<left.length-1;l++){
          const a=left[l],b=right[l],c=right[l+1],d=left[l+1]
          const guide=l===2||l===4,edge=l===0||l===6
          const up=edge&&l===0?.73:1,down=edge&&l===6?.69:1
          floorwork.quad([s,0,a],[t,0,b],[t,0,c],[s,0,d],guide?0xe7e6dc:color,
            [light(s,a)*up,light(t,b)*up,light(t,c)*down,light(s,d)*down])
        }
      }else b.quad([s,-.28,-skin.neg],[t,-.28,-end.neg],[t,-.28,end.pos],[s,-.28,skin.pos],black)
      for(const k of sides){
        if(k<0&&sideOpening&&u>sideOpening[0]&&u<sideOpening[1])continue
        const d=width(skin,k),o=width(end,k)
        const bHall=!A&&shape.hall
        const seenThrough=bHall&&k<0&&u>hallA+2.9&&u<hallZ-3.92
        const surface=seenThrough?0xa2b4c0:bHall&&k>0?0xd4d5d4:shape.campus?0x9b593f:(k>0&&shape.flight&&!A&&mid<upper.s+upper.run)?0x454954:
          (shape.hall&&A&&k>0)?0x434342:shape.tunnel?0xcccecd:bone
        const base=(h:number)=>Math.min(h,shape.y-.34)
        const ceiling=(p:typeof shape)=>Math.max(roof(p,width(p,k),u)+.18,p.y+.13)
        const daylight=shape.hall&&A&&k<0
        const h=base(daylight?3.83:ceiling(skin)),f=base(daylight?3.83:ceiling(end))
        const wall=daylight?stonework:b
        const spill=(x:number)=>.5+.5*Math.cos(x*1.37)
        wall.quad([s,-.19,d],[t,-.19,o],[t,f,o],[s,h,d],surface,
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
        if(daylight){
          const q=ceiling(skin),r=ceiling(end)
          if(live&&h+1<q&&f+1<r){
            b.quad([s,h,d+.04],[t,r-.038,o+.04],[t,r,o+.04],[s,h+.038,d+.04],0x819398)
            box(u,(h+f+r+q)/4,(d+o)/2+.049,.094,.084,.093,0x536069)
          }
          b.quad([s,h,d],[t,f,o],[t,r,o],[s,q,d],0xafd6e0,[1.12,1.24,1.61,1.48])
          b.quad([s,h,d-.018*k],[t,f,o-.018*k],[t,f+.07,o-.018*k],[s,h+.07,d-.018*k],steel)
          b.quad([s,h,d],[s+.046,h,d],[s+.046,q,d],[s,q,d],0x526266)
          for(const j of [.34,.7])b.quad([s,h+(q-h)*j,d+.014],[t,f+(r-f)*j,o+.014],
            [t,f+(r-f)*j+.039,o+.014],[s,h+(q-h)*j+.039,d+.014],0xb8ced2)
        }else if(h<ceiling(skin)-.14){
          b.quad([s,h,d],[t,f,o],[t,ceiling(end),o],[s,ceiling(skin),d],surface,[.92,.98,.89,.75])
        }
        if(shape.flight){
          const wallBand=shape.glazed&&k>0
          const yy=wallBand?2.56:2.28
          b.quad([s,yy,d-k*.046],[t,yy,o-k*.046],[t,yy+.063,o-k*.046],[s,yy+.063,d-k*.046],
            warm,[1.45,1.29,1.17,1.36])
        }else if(!shape.hall&&!shape.campus){
          const y=.86
          b.quad([s,y,d-k*.087],[t,y,o-k*.087],[t,y+.043,o-k*.087],[s,y+.043,d-k*.087],steel)
        }
      }
      const spans=shape.hall?6:shape.tunnel?2:4
      for(let k=0;k<spans;k++){
        const point=(p:typeof shape,x:number,v:number):Point=>{
          const d=-p.neg+(p.neg+p.pos)*v/spans
          return [x,roof(p,d,x),d]
        }
        const a=point(skin,s,k),d=point(skin,s,k+1),q=point(end,t,k),r=point(end,t,k+1)
        if(shape.campus||shape.tunnel)b.quad(a,q,r,d,shape.campus?0xc6c5cc:0x858280,[.72,.87,.94,.76])
        else{
          const [l,h,v,m]=(k+i)%2?[a,q,r,d]:[q,r,d,a]
          b.quad(l,h,v,m,seam)
          const light=([x,,d]:Point)=>{
            const ratio=d/(d<0?skin.neg:skin.pos)
            const gleam=(1+Math.cos(.54*x+ratio*1.4))/2
            return metalTint(Math.abs(ratio)**3*gleam,.46*gleam*(1-ratio*ratio),gleam)
          }
          const level=shape.hall&&A?.78:shape.hall?.52:.76
          facet(metal,l,h,v,light,level+.13*Math.cos(i*31+j+k*9))
          facet(metal,v,m,l,light,level+.15*Math.sin(i*17+j+k*19))
        }
      }
      if(!(live&&(shape.flight||shape.hall))&&i%(shape.flight?5:shape.tunnel?4:3)===0&&t-s>.1){
        const y=shape.y-(shape.hall&&A?.97:.32)
        lamp(u,shape.hall&&A?(i%2?-1.06:1.56):shape.glazed&&!A?-1.0:.32,y,shape.tunnel?.74:.53,shape.tunnel?.086:.108)
      }
    }
  }

  if(A){
    for(let s=1.6;s<upper.s-2;s+=1.02){
      const shape=shapes(s)
      box(s,shape.y-.16,(shape.pos-shape.neg)/2,.094,.17,shape.pos+shape.neg,0xe2dfd8)
    }
    board(upper.s-.6,0,4.4,2.85,0)
    // Dark angled service core faces the skylight. HSL readers belong before
    // the lower descending bank, never a generic wall at the door.
    const d=5.1,s=(hallA+hallZ)/2
    box(s,0,d,8.48,3.54,.99,0x444747)
    for(let j=0;j<7;j++){
      const x=s+(j-3)*1.22
      const u=x-.60,v=x+.60,up=(q:number)=>Math.min(shapes(q).y-.42,5.63-(q-s)*.249)
      b.quad([u,2.71,d-.503],[v,2.71,d-.503],[v,up(v),d-.503],[u,up(u),d-.503],
        j%3===0?0x626765:0x515652,[.76,.81,1.14,1.05])
      box(x,.19,d-.532,1.18,2.38,.061,j%3===0?0x777e7a:0x565a57)
      box(x,2.62,d-.531,1.2,.31,.06,0xbd3924)
      box(x,2.56,d-.532,1.21,.066,.059,0xe5dfcf)
    }
    // Soft daylight pools strengthen the high glass edge without an
    // extra shadowed light or implying a view through to a fictitious room.
    for(let u=hallA+2;u<hallZ-2;u+=2.6){
      const neg=shapes(u).neg,v=-neg+.38
      b.quad([u-.67,.002,v],[u+.67,.002,v],[u+.57,.002,v+1.12],[u-.58,.002,v+1.12],
        0xdcd9c8,[.91,.98,.69,.65])
      box(u,.005,v+.29,.20,.012,.09,0xefecdf)
    }
    for(const u of [s-1.21,s+.88]){
      box(u,.025,d-.593,1.13,2.44,.084,jambTint(u))
      box(u,2.08,d-.64,.113,.14,.023,steel)
    }
    directoryPanel(b,signs,s,4.496,0,6.53,2.52,.47)
    directoryPanel(b,signs,s-1.11,4.432,4,1.81,2.25,.25)
    board(lower.s-.19,0,5.08,2.83,0)
    if(nativeMouth&&!live)board(route.length-.32,0,3.1,2.76,2,true)
  }else{
    if(!live){
      // At B the two inclined elevator tracks are *parallel* to the long
      // triple bank, behind angled steel/glass on the side. Static models
      // have no controls; they are not advertised as usable ride routes.
      function inclined(s:number,d:number,h:number):Point{
        return [s,h,d]
      }
      const a=upper.s,e=a+upper.run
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
    board(upper.s+.14,0,5.29,2.85,0)
    board(upper.s+upper.run+5.4,0,3.68,2.79,1)
  }

  if(live){
    const mid=(hallA+hallZ)/2,d=A?4.32:4.08
    for(let s=hallA+2.7,i=0;s<hallZ-2;s+=2.75,i++){
      const left=i%2===0
      lightSlot(s,left?-1.98:1.04,left?.42:-.52)
    }
    for(const f of plan.flights)for(let s=f.s+1.75,i=0;s<f.s+f.run-1;s+=3.25,i++)
      lightSlot(s,f.lanes===3?.8:0,i%2?.38:-.42)
    if(!A){
      box(mid,0,d,4.52,3.44,1.23,0x454947)
      for(const s of [mid-1.07,mid+.32]){
        box(s,.05,d-.65,1.22,2.19,.084,0x858780)
        box(s+.45,.94,d-.71,.13,.06,.05,steel)
      }
    }
    if(!A){
      directoryPanel(b,signs,mid,d-.75,4,2.56,2.31,.336)
      directoryPanel(b,signs,mid,d-.75,0,4.44,2.79,.46)
      const m=hallA+5.23
      box(m,.08,-4.76,3.54,.12,.19,0x57595b)
      box(m,.74,-4.77,3.45,1.19,.138,0x474e57)
      maps.quad([m-1.66,.794,-4.689],[m+1.66,.794,-4.689],[m+1.66,1.874,-4.689],[m-1.66,1.874,-4.689],0xffffff)
      for(const k of sides)box(m+1.67*k,0,-4.688,.063,1.96,.072,0x686b6d)
      for(const f of plan.machines)directoryPanel(b,signs,f.s,f.offset-.35*Math.sign(f.offset),3,.77,1.66,.136)
    }
    for(const {s:x,offset:direction} of readerRails(route)){
      const k=Math.sign(direction)
      box(x,.92,direction-k*.469,.072,.097,.78,steel)
      box(x,.06,direction-k*.854,.071,.92,.07,steel)
      box(x,.441,direction-k*.469,.031,.404,.78,0x7d908f)
      box(x,.71,direction-k*.469,.048,.083,.776,0x166396)
    }
  }
  for(const o of hallFixtures(route))if(o.kind==='reader'&&(A||live&&o.offset<3))ticketReader(b,o.s,o.offset)
  if(A)board(hallA+.49,0,3.23,2.78,2,true)
  else board(hallA+.49,0,3.23,2.78,0)
  const ss=lower.s+lower.run
  if(!live||!A)board(ss+Math.min(2.63,(stop-ss)/2),0,3.32,2.87,2,true)
  if(!live)board(route.length-2.27,0,3.45,2.78,1)
  for(const f of plan.flights){
    for(const s of [f.s-.57,f.s+f.run+.56]){
      dots.quad([s-.23,.009,-1.67],[s+.23,.009,-1.67],[s+.23,.009,1.67],[s-.23,.009,1.67],0xf0e3c9,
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
  const frees=[b,metal,floorwork,stonework,dots,signs,maps].map(o=>o.finish(group))
  if(A)frees.push(aaltoGallery(group,world))
  return {group,update(t:number){banks.forEach(o=>o.update(t))},dispose(){
    group.removeFromParent()
    banks.forEach(o=>o.dispose())
    frees.forEach(f=>f())
    for(const copy of [tex,atlas,info,floor,stone,tactile])copy.dispose()
  }}
}

export function readerRails(route:Route){
  return hallFixtures(route).filter(o=>o.kind==='reader'&&Math.abs(o.offset)>3&&(route.aalto?.door==='A'||o.offset<0))
}

function hallFixtures(route:Route){return route.hall?.fixtures??[]}
function jambTint(x:number){return Math.sin(x)>.5?0x819194:0x657d84}
