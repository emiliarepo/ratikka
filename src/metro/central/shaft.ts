import type {TicketHall} from '../passage/hall.js'
import type {Batch,Point} from '../stations/frame.js'

export const isCentral=(id:string)=>id==='1000102'||id==='1000103'||id==='1000104'

// For a descending bank the third (return) lane is on the left of the
// walking pair. Only Rautatientori currently has a fourth escalator.
// Kamppi's new western shaft has ebony wall cladding, a pair of rows of
// small wall-mounted spots, and a suspended luminous perforated wave.
function westernBank(b:Batch,a:number,e:number,high:boolean){
  const n=Math.ceil((e-a)/(high?.21:.39)),m=high?28:16
  const centre=-.9
  const p=(s:number,z:number,y=0):Point=>[s,3.54+.22*Math.sin((s-a)*.64)+.08*z*z+y,centre+z]
  for(let i=0;i<n;i++){
    const u=a+i*(e-a)/n,v=a+(i+1)*(e-a)/n
    const l=centre-2.94,r=centre+2.94
    b.quad([u,-.28,l],[u,-.28,r],[v,-.28,r],[v,-.28,l],0x383c40)
    b.quad([u,4.27,l],[u,4.27,r],[v,4.27,r],[v,4.27,l],0x232229)
    const glow=(x:number)=>.54+.19*Math.cos(.64*(x-a))+.12*Math.sin(2.23*x)
    for(const k of [-1,1]){
      const d=centre+k*2.94
      b.quad([u,-.28,d],[v,-.28,d],[v,4.27,d],[u,4.27,d],0x494447,[.28,.25,glow(v),glow(u)])
      b.quad([u,.25,d-k*.011],[v,.25,d-k*.011],[v,.34,d-k*.011],[u,.34,d-k*.011],0x949e9d)
      if(i%(high?7:4)===1){
        b.box(u,1.97,d-k*.11,.14,.15,.25,0x15161a)
        b.box(u,1.99,d-k*.24,.097,.098,.032,0xf6fcff)
        b.quad([u-.083,1.88,d-k*.24],[u+.083,1.88,d-k*.24],
          [u+.083,1.97,d-k*.24],[u-.083,1.97,d-k*.24],0xffffff)
      }
    }
    const slats=(s:number)=>1+.17*Math.sin((s-a)*.64)
    const pitch=3.32/m
    for(let j=0;j<m;j++){
      const lo=j*pitch-1.66,hi=lo+pitch
      b.quad(p(u,lo),p(v,lo),p(v,hi),p(u,hi),0xf3ebd8,[slats(u),slats(v),slats(v),slats(u)])
      b.quad(p(u,lo,-.006),p(v,lo,-.006),p(v,lo+.021,-.006),p(u,lo+.021,-.006),0x6c6561)
      b.quad(p(u,lo,-.009),p(u+.032,lo,-.009),p(u+.032,hi,-.009),p(u,hi,-.009),0x5c5550)
    }
  }
  for(const s of [a,e]){
    b.quad([s,3.45,-3.84],[s,3.45,2.04],[s,4.27,2.04],[s,4.27,-3.84],0x27272b)
  }
  for(const [u,v] of [[-3.84,-1.8],[1.8,2.04]])b.quad([e,-.28,u],[e,-.28,v],[e,3.65,v],[e,3.65,u],0x252328)
}

export function centralShaft(hall:TicketHall,plain:Batch,stone:Batch,start:number,end:number,high:boolean){
  const rail=hall.hasCompass, uni=hall.stationId==='1000104'
  if(hall.stationId==='1000102'&&hall.activeExit==='A')return westernBank(plain,start,end,high)
  const left=-3.82,right=rail?3.82:2.02
  const centre=(left+right)/2
  const count=Math.ceil((end-start)/(high?.32:.54))
  const profile=(d:number)=>3.54+.28*Math.cos((d-centre)*.58)
  for(let i=0;i<count;i++){
    const a=start+i*(end-start)/count,b=start+(i+1)*(end-start)/count
    const light=(s:number)=>.96+.12*Math.cos((s-start)*1.5)
    plain.quad([a,-.27,left],[a,-.27,right],[b,-.27,right],[b,-.27,left],0x38414a)
    for(const z of [left,right]){
      const inward=z<0?1:-1
      const l=light(a),r=light(b),edge=z+inward*.05
      const c=uni?0x315176:rail?0xd4bca9:0xe2dbca
      stone.quad([a,-.27,z],[b,-.27,z],[b,profile(z),z],[a,profile(z),z],c,
        [.34*l,.34*r,1.52*r,1.52*l],(b-a)/4,1,a/4)
      plain.quad([a,.12,edge],[b,.12,edge],[b,.27,edge],[a,.27,edge],0xb8c1c4)
      const y=rail?1.52:2.95
      plain.quad([a,y,edge],[b,y,edge],[b,y+.095,edge],[a,y+.095,edge],rail?0x873222:0xfffff1)
      if(rail&&i%3===0)plain.box(a,.3,edge,.035,3.04,.04,0xb4967e)
    }
    const parts=high?10:6
    for(let j=0;j<parts;j++){
      const lo=left+(right-left)*j/parts,hi=left+(right-left)*(j+1)/parts
      const point=(s:number,z:number,y=0):Point=>[s,profile(z)+y,z]
      const tint=uni?0xc1d2de:rail?0x635e58:0xeeeae4
      const l=light(a),r=light(b)
      plain.quad(point(a,lo),point(b,lo),point(b,hi),point(a,hi),tint,[l,r,r,l])
      if(i%4===0){
        plain.quad(point(a,lo,-.006),point(a+.033,lo,-.006),point(a+.033,hi,-.006),point(a,hi,-.006),0x656c71)
      }
    }
    for(const k of [-1,1]){
      const z=centre+1.29*k
      const p=(s:number,d:number):Point=>[s,profile(z)-.10,z+d]
      if(rail&&a-start<7)continue
      plain.quad(p(a,-.087),p(b,-.087),p(b,.087),p(a,.087),0xfff9d9,[1.45,1.45,1.45,1.45])
      for(const d of [-.09,.09])plain.quad(p(a,d),p(b,d),[b,profile(z),z+d],[a,profile(z),z+d],0x8e989c)
    }
  }
  for(const [u,v] of [[left,-1.8],[1.8,right]]){
    plain.quad([end,-.27,u],[end,-.27,v],[end,3.93,v],[end,3.93,u],uni?0x9db1c3:0xc0bcb2)
  }
  for(const edge of [start,end]){
    plain.quad([edge,3.46,left],[edge,3.46,right],[edge,3.96,right],[edge,3.96,left],0x6a6d6c)
  }
}
