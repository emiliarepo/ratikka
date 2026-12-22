import type {PassageLayout} from '../../parts/passage/layout.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import type {aaltoSigns} from './guide.js'
import {liftBank,tietotieLobby} from './native-lifts.js'

const bronze=0x59423b,soot=0x171719,stone=0xb9afa1,steel=0x858483

export function tietotieAisle(route:PassageLayout,b:Batch,panes:Batch,metal:Batch,floor:Batch,
                              sign:ReturnType<typeof aaltoSigns>,lamp:(s:number,d:number,rake:number)=>void){
  const plan=route.aalto!,flight=plan.flights[1]
  const {edge,end}=liftBank(plan,flight),centre=(edge+end)/2
  const head=flight.s-flight.liftLead,foot=flight.s+flight.run
  const deck=head+tietotieLobby.doors,lip=head+tietotieLobby.overlook
  const rise=-flight.rise,y=flight.base+flight.rise
  const drop=(s:number)=>route.sample(s).y-y
  const p=(s:number,h:number,d:number):Point=>[s,h-drop(s),d]
  const roof=(s:number)=>drop(s)+4.18
  const across=(x:number,l:number,r:number,a:number,h:number,c:number,batch=b)=>
    batch.quad(p(x,a,l),p(x,a,r),p(x,h,r),p(x,h,l),c)
  const slab=(a:number,t:number,l:number,r:number,h:number,c:number)=>
    b.quad(p(a,h,l),p(t,h,l),p(t,h,r),p(a,h,r),c)

  slab(deck,lip,edge,end,2.51,soot)
  for(const s of [deck+1.53,lip-1.42])for(const d of [edge+.78,end-.88])
    slab(s-.084,s+.084,d-.092,d+.092,2.498,0xffefd5)
  across(lip,edge,end,2.49,rise,0x312124)
  across(lip+.02,edge,end,2.49,3.126,soot)
  sign.face(p(lip+.031,2.58,end),p(lip+.031,2.58,edge),.488,11)
  sign.face(p(lip-.27,2.12,edge+.812),p(lip-.27,2.12,edge+.18),.275,14)
  const cabinet=(s:number,t:number,l:number,h:number,d:number,c:number)=>
    b.quad(p(s,l,edge+d),p(t,l,edge+d),p(t,h,edge+d),p(s,h,edge+d),c)
  const alarm=lip+1.21
  cabinet(alarm-.32,alarm+.32,.94,2.45,.021,0x111216)
  for(const z of [1.73,2.09]){
    cabinet(alarm-.219,alarm+.219,z,z+.312,.027,0xa61d22)
    cabinet(alarm-.098,alarm+.09,z+.105,z+.176,.039,0xf4eee4)
  }
  for(let i=0;i<3;i++){
    const a=edge+i*(end-edge)/3,z=a+(end-edge)/3
    across(lip,a,z,rise,roof(lip),0x445661,panes)
    across(lip+.02,a-.03,a+.03,rise,roof(lip),soot)
    for(let j=0;j<14;j++){
      const d=a+(z-a)*(j+.37)/14
      across(lip+.012,d,d+.041,rise+1.159,rise+1.186,0xf4eee1)
    }
  }
  for(const v of [.04,1.08,2.68,4.11])across(lip+.021,edge,end,rise+v-.04,rise+v+.04,soot)

  for(const [a,t] of [[deck,lip],[lip,flight.s],[flight.s,foot]]){
    const n=Math.ceil((t-a)/1.21)
    for(let i=0;i<n;i++){
      const s=a+(t-a)*i/n,u=a+(t-a)*(i+1)/n,mid=(s+u)/2
      const before=mid<lip
      const level=(x:number)=>before?2.54:roof(x)
      const glow=(x:number)=>.29+.82*Math.cos((x-deck)*.78)**4
      const cuts=[edge,edge+.2,centre-.025,centre+.025,end-.16,end]
      for(let j=1;j<cuts.length;j++){
        const d=cuts[j-1],r=cuts[j],v=j===1||j===5?.5:1
        floor.quad(p(s,0,d),p(u,0,d),p(u,0,r),p(s,0,r),j===3?0xeed999:0xa89b8a,
          [glow(s)*v,glow(u)*v,glow(u)*v,glow(s)*v])
      }

      const wall=(k:number,h:number,d:number)=>p(k,h,end-d)
      const left=(low:number,high:number,d:number,c:number,light:number[])=>
        b.quad(wall(s,low,d),wall(u,low,d),wall(u,Math.min(level(u),high),d),wall(s,Math.min(level(s),high),d),c,light)
      const light=(v:number)=>.39+.38*Math.cos((v-lip-2.37)*.86)**8
      const r=light(s),q=light(u)
      left(0,.098,0,steel,[.36,.41,.76,1])
      left(.098,2.16,0,stone,[.81*r,.81*q,q,r])
      const lit=!before&&i%3===1
      if(lit){
        const x=mid-.22,w=mid+.22
        const glow=(x:number,h:number)=>.37+1.76*Math.exp(-((x-mid)**2)/.051-((h-2.44)**2)/.49)
        const heights=[2.16,2.4,2.81,3.39,4.14]
        for(let l=0;l<6;l++){
          const a=s+(u-s)*l/6,t=a+(u-s)/6
          for(let j=1;j<heights.length;j++){
            const start=heights[j-1],stop=heights[j]
            b.quad(wall(a,start,0),wall(t,start,0),wall(t,stop,0),wall(a,stop,0),0xc9bca5,
              [glow(a,start),glow(t,start),glow(t,stop),glow(a,stop)])
          }
        }
        left(4.14,9,0,stone,[.38,.38,.27,.25])
        b.quad(wall(x,2.27,.14),wall(w,2.27,.14),wall(w,2.404,.14),wall(x,2.404,.14),0x241f1d)
        b.quad(wall(x,2.407,.015),wall(w,2.407,.015),wall(w,2.407,.14),wall(x,2.407,.14),0xfff1ce)
        for(const v of [x,w])b.quad(wall(v,2.27,.14),wall(v,2.27,0),wall(v,2.405,0),wall(v,2.405,.14),0x312c29)
      }else left(2.16,9,0,stone,[r,q,.29,.26])
      b.quad(wall(s,0,.009),wall(s+.009,0,.009),wall(s+.009,level(s),.009),wall(s,level(s),.009),0x696768)
      for(let z=1.08;z<Math.min(level(s),level(u));z+=1.08)left(z,z+.009,.012,0x74716e,[.54,.59,.72,.68])
      const sill=(x:number)=>before?2.54:Math.max(.15,drop(x)+.02)
      const side=(x:number,z:number,d=0)=>p(x,z,edge+d)
      const base=mid<flight.s?0x292a30:0x242226
      b.quad(side(s,-.08),side(u,-.08),side(u,sill(u)),side(s,sill(s)),base,[.38,.54,.79,1.11])
      for(const h of [.07,1.14,2.28,3.42]){
        if(h>=Math.min(sill(s),sill(u))-.025)break
        b.quad(side(s,h,.006),side(u,h,.006),side(u,h+.015,.006),side(s,h+.015,.006),soot)
      }
      if(before)continue
      const top=(x:number)=>side(x,roof(x))
      // The folded ceiling of the escalator hall can rise above the glass where the two meet.
      const crest=(x:number)=>side(x,roof(x)+.24)
      const low=(x:number)=>side(x,sill(x))
      panes.quad(low(s),low(u),top(u),top(s),0x708e96,[.24,.39,.61,.41])
      b.quad(low(s),low(s+.069),top(s+.069),top(s),soot)
      b.quad(top(s),top(u),crest(u),crest(s),soot)
      for(const h of [.08,2.22,4.11]){
        const v=(x:number,d:number):Point=>[x,h+d,edge+.004]
        b.quad(v(s,0),v(u,0),v(u,.066),v(s,.066),soot)
      }
      const bottom=(x:number):Point=>[x,4.18,end]
      b.quad(top(s),top(u),bottom(u),bottom(s),soot)
      for(const d of [edge,centre]){
        const e=d+centre-edge
        const pane=(s:number,d:number):Point=>[s,4.158,d]
        const l=pane(s+.008,d+.006),r=pane(u-.008,d+.006),v=pane(u-.008,e-.006),w=pane(s+.008,e-.006)
        metal.quad(l,r,v,l,bronze,[.49,.66,.82,.49])
        metal.quad(l,v,w,l,bronze,[.77,.69,.51,.77])
      }
      if(i%3===1)lamp(mid,centre,i%2?-.49:.36)
    }
  }
}
