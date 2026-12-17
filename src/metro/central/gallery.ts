import type {TicketHall} from '../passage/hall.js'
import type {Batch,Point} from '../stations/frame.js'

const sides=[-1,1]
const steel=0x9ba5a8,black=0x25272a,warm=0xfffaeb
type Shape={sample:(s:number,d?:number)=>{y:number}}

// Above-ground bays at Narinkka, the lower shopping arcade in Kamppi and
// the two approaches into Opintoputki are not bare underground tube walls.
export function lobbyApproach(layout:Shape,hall:TicketHall,b:Batch,tiles:Batch,stone:Batch,a:number,e:number,belt:boolean){
  const university=hall.stationId==='1000104'
  const ramp=university&&hall.activeExit==='B'&&e-a>35
  const west=!university&&hall.activeExit==='A'
  const high=!university&&!west&&a===0
  const span=e-a
  const wide=span>8&&!ramp&&!belt
  const roof=high?5.39:west?3.46:3.34
  const width=(s:number)=>1.81+(wide?Math.min(high?5.9:university?2.54:2.08,(s-a)*1.36,(e-s)*1.36):0)
  const n=Math.ceil(span/(wide?.89:.43))
  const box=b.box.bind(b)
  const light=(s:number)=>.76+.18*Math.cos(2.21*s)
  const crown=(s:number)=>ramp
    ?roof+(layout.sample(a).y-layout.sample(s).y)*Math.max(0,Math.min(1,(a+17-s)/2)):roof
  for(let i=0;i<n;i++){
    const u=a+span*i/n,v=a+span*(i+1)/n,t=(u+v)/2
    const l=width(u),r=width(v),c=crown(u),d=crown(v)
    const daylight=ramp&&v-a<16
    const wall=daylight?0xbcb2a2:west?0x5e5d60:university?0xbeb9ad:0x9b856d
    const f=light(u),g=light(v)
    if(!belt)tiles.quad([u,0,-l],[u,0,l],[v,0,r],[v,0,-r],ramp?0x98948f:high?0x8d8377:0xd9d3ca,
      [f*.83,f,g,g*.83],(l+r)/3,(v-u)/3,u/3)
    else b.quad([u,-.28,-l],[u,-.28,l],[v,-.28,r],[v,-.28,-r],black)
    b.quad([u,c,-l],[u,c,l],[v,d,r],[v,d,-r],high||daylight?0x554f44:0xb8b6b0,[.84,.85,1,.97])
    const spacing=wide?3:6
    if(i%spacing===1){
      if(ramp){
        box(t,crown(t)-.154,0,.048,.077,3.54,black)
        b.quad([t-.04,crown(t)-.16,-1.23],[t+.04,crown(t)-.16,-1.23],
          [t+.04,crown(t)-.16,1.23],[t-.04,crown(t)-.16,1.23],warm)
      }else for(const k of sides){
        const z=k*Math.min(l-.68,high?4.37:1.55)
        box(t,roof-.18,z,.49,.18,university?.34:.27,high?steel:black)
        for(const m of university?[-1,1]:[0]){
          const x=t+m*.111
          const h=roof-.19
          b.quad([x-.087,h,z-.102],[x+.087,h,z-.102],[x+.087,h,z+.102],[x-.087,h,z+.102],warm)
        }
      }
    }
    if(!belt&&wide&&university&&!(i%2)){
      b.quad([u,.002,-l],[u,.002,l],[u+.21,.002,l],[u+.21,.002,-l],0x819588)
    }
    for(const k of sides){
      const p=(s:number,y:number,d=0):Point=>[s,y,k*(width(s)-d)]
      const glazed=high||(daylight&&k===-1)
      const sill=high?2.91:1.18
      const top=glazed?sill:Math.max(c,d)
      stone.quad(p(u,-.19),p(v,-.19),p(v,top),p(u,top),wall,
        [.56*f,.6*g,1.52*g,1.48*f],(v-u)/3,top/3)
      if(glazed){
        if(high)b.quad(p(u,sill),p(v,sill),p(v,d),p(u,c),0xb9cbd3,[.38,.69,1.27,1.18])
        else{
          // The street stays level while the sill and handrail descend.
          // Recessed silhouettes behind the glass move in parallax instead
          // of painting the same grey panel on every bay of the passage.
          const y=(s:number)=>layout.sample(a).y-layout.sample(s).y
          const base=(s:number)=>Math.max(sill,y(s)+.05)
          const street=(s:number,h:number,depth=2.36):Point=>p(s,y(s)+h,-depth)
          const hue=i<14?0xa16457:0xb6b8b2
          b.quad(street(u,-2,2.44),street(v,-2,2.44),street(v,5,2.44),street(u,5,2.44),hue,[.43,.57,1,1.2])
          for(const j of [0,1]){
            const h=.12+j*2.15
            b.quad(street(u+.02,h),street(v-.04,h),street(v-.04,h+1.83),street(u+.02,h+1.83),
              i%8===1?0x8d685b:0x495766,[.32,.42,1.36,1.12])
          }
          b.quad(p(u,base(u),-.01),p(v,base(v),-.01),street(v,0),street(u,0),
            0xb5b7ba,[.68,.74,1.39,1.34])
          b.quad(p(u,sill),p(v,sill),p(v,base(v)),p(u,base(u)),0xbcb2a2)
          const h=(s:number)=>Math.max(base(s)+.12,y(s)+1.62)
          b.quad(p(u,h(u)),p(v,h(v)),p(v,h(v)+.032),p(u,h(u)+.032),0xe0d5c6)
          if(i===0||v-a+.43>=16){
            const s=i===0?u:v
            b.quad(p(s,sill),p(s,crown(s)),street(s,5),street(s,-1),0xb6b6ae)
          }
        }
        if(i%3===0)box(u,sill,l*k,.076,c-sill,.09,black)
        b.quad(p(u,sill,.03),p(v,sill,.03),p(v,sill+.062,.03),p(u,sill+.062,.03),black)
        if(high)b.quad(p(u,2.52,.04),p(v,2.52,.04),p(v,2.64,.04),p(u,2.64,.04),0x554e46)
      }
      if(wide&&Math.abs(l-r)<.01){
        const window=west||high||i%7<5
        if(window){
          const y=high?2.98:2.76
          b.quad(p(u,.09,.04),p(v,.09,.04),p(v,y,.04),p(u,y,.04),k===1?0x42454a:0x635952,[.32,.42,1.2,.92])
          box(u,.07,k*(l-.068),.074,y,.093,black)
          if(high||west){
            box(t,2.64,k*(l-.084),v-u,.21,.066,0xb52a1c)
            box(t,2.46,k*(l-.085),v-u,.18,.068,0xf5ebd7)
          }
          box(t,1.09,k*(l-.102),v-u,.057,.063,steel)
          if(k<0&&i%3===0)box(t,.64,k*(l-.098),.49,1.33,.038,0x957043)
        }
      }
      if(ramp&&k===1){
        // A smooth lower return, and a stepped change in material at the
        // street level above the ramp. No repeating rock texture at eye level.
        const h=(s:number)=>Math.min(crown(s),s-a<8?1.84:s-a<16?2.36:2.86)
        b.quad(p(u,0,.03),p(v,0,.03),p(v,h(v),.03),p(u,h(u),.03),0xc7bdae,[.43*f,.45*g,1.08*g,1.13*f])
        b.quad(p(u,h(u),.033),p(v,h(v),.033),p(v,h(v)+.02,.033),p(u,h(u)+.02,.033),black)
      }
      if(ramp||belt){
        b.quad(p(u,.89,.1),p(v,.89,.1),p(v,.96,.1),p(u,.96,.1),steel)
        if(i%4===0)box(u,.83,k*1.759,.054,.084,.162,steel)
      }
    }
  }
  if(ramp){
    // End the window at a transverse concrete beam above head height.
    const s=a+15.2
    box(s,2.94,0,.24,1.6,3.68,0xccc6b7)
    box(s-.042,2.91,0,.32,.034,3.68,black)
  }
  if(high){
    const t=e-5.3
    box(t,3.36,0,.29,2.04,15.46,0x897d6e)
    for(let i=-6;i<=6;i++){
      box(t-.19,3.46,i*1.14,.11,1.76,1.086,0xd4e1dd)
      box(t-.27,3.46,i*1.14+.56,.057,1.79,.043,black)
    }
    for(let j=1;j<=6;j++){
      const s=a+3*j
      box(s,roof-.093,0,.054,.088,2*width(s),black)
    }
    // Kiosk off the through line; the centre remains open to the arcade.
    const x=a+10.2
    box(x,0,-7.42,5.17,2.48,.67,black)
    for(let j=-2;j<=2;j++){
      const u=x+j*.99
      box(u,.23,-7.06,.92,1.97,.062,j===-1?0x764331:0x625441)
      for(let i=0;i<5;i++){
        box(u,.41+.34*i,-6.99,.91,.044,.12,steel)
        for(let q=0;q<4;q++){
          const v=(i+q+j+7)%4
          box(u-.29+.19*q,.46+.34*i,-7,.14,.12+.041*v,.12,[0xcf9854,0x9c6138,0x4c8799,0xc0b89c][v])
        }
      }
      box(u,2.18,-6.96,.79,.06,.098,0xffcd83)
    }
    box(x,2.38,-7.14,5.43,.49,.61,0x284977)
    box(x,2.43,-6.82,5.3,.063,.07,0xf2bc62)
  }
  for(const s of [a,e]){
    const h=crown(s)
    if(h>3.32)box(s,3.3,0,.08,h-3.3,3.63,black)
    for(const k of sides)box(s,0,k*1.816,.066,h,.063,steel)
  }
}
