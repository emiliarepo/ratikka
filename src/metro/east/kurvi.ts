import type { HallBatches, TicketHall } from '../passage/hall.js'
import type { Point } from '../stations/frame.js'

const steel=0x9ca5a6, ink=0x23272e, guide=0x4d4647, brass=0xb6b0a1
const paper=0xfffaeb, light=[1.54,1.54,1.54,1.54]
const basalt=0x544943, limestone=0xa79d91, soffit=0x9b9387

// Helsinginkatu, looking west past the side stair towards the turn for the
// platform. The dark outer wall is not the glazed corridor further east.
export function kurviRoom(h:TicketHall,b:HallBatches,high:boolean) {
  const {start:a,end:e,halfWidth:w,ceiling:y}=h
  const {plain,tiles,hallSigns}=b, box=plain.box.bind(plain)
  function flat(x:number,u:number,z:number,v:number,t:number,c:number,lit=false) {
    plain.quad([x,t,z],[u,t,z],[u,t,v],[x,t,v],c,lit?light:undefined)
  }
  function face(x:number,u:number,z:number,t:number,v:number,c:number,sh=[.48,.5,.92,.89]) {
    plain.quad([x,t,z],[u,t,z],[u,v,z],[x,v,z],c,sh)
  }
  function sign(x:number,z:number,width:number,row:number) {
    const bottom=2.735, top=3.285
    const l=z-width/2,r=z+width/2
    box(x,bottom-.03,z,.128,top-bottom+.06,width+.06,ink)
    for(const side of [-1,1])box(x,top,z+side*width*.36,.035,y-top,.035,ink)
    for(const side of [-1,1]){
      const d=x+side*.069
      const from=side<0?l:r,to=side<0?r:l
      hallSigns.quad([d,bottom,from],[d,bottom,to],[d,top,to],[d,top,from],
        0xffffff,light,1,.196,1-((side<0?row:0)+1)/5+.002)
    }
  }

  // Baked falloff across the porcelain floor and warm pools under the bars.
  const length=e-a, bays=5
  const n=high?16:8
  function wash(i:number,j:number){
    const s=i/(bays*4)
    return .94+.145*Math.sin(i*Math.PI/4)**2-.39*Math.abs(2*j/n-1)**3-.21*s
  }
  for(let i=0;i<bays*4;i++)for(let j=0;j<n;j++){
    const x=a+length*i/(bays*4),u=x+length/(bays*4),z=w*(2*j/n-1),v=z+2*w/n
    tiles.quad([x,0,z],[x,0,v],[u,0,v],[u,0,z],0xd3c6b1,
      [wash(i,j),wash(i,j+1),wash(i+1,j+1),wash(i+1,j)],(v-z)/4.8,(u-x)/4.8,(x-a)/4.8)
  }
  flat(a,e,-.14,.14,.004,guide)
  flat(a,e,-.16,-.14,.004,brass)
  flat(a+2.28,a+2.56,-w,-.14,.004,guide)
  for(const x of [a+2.18,a+2.29,a+2.4,a+2.51,a+2.62])
    for(const z of [-.34,-.22,-.1,0,.1])flat(x,x+.03,z,z+.03,.007,brass)
  // Eight-point inlaid compass on the stair side of the main guide.
  const star:Point=[a+8.26,.006,-2.36]
  function tip(i:number):Point {
    const theta=i*Math.PI/8+.15, r=i%2?.34:i%4?.68:1.04
    return [star[0]+Math.cos(theta)*r,star[1],star[2]+Math.sin(theta)*r]
  }
  for(let i=0;i<16;i+=2)plain.quad(star,tip(i-1),tip(i),tip(i+1),0x322f36)

  flat(a,e,-w,w,y,0x655f57)
  const count=Math.ceil(length/(high?.107:.19))
  for(let i=0;i<count;i++){
    const x=a+i*length/count
    const z=(x-a)*bays/length-.41
    const t=.79+.35*Math.abs(Math.cos(Math.PI*z))**8
    plain.quad([x,y-.018,-w],[x,y-.018,w],[x+length/count*.81,y-.018,w],
      [x+length/count*.81,y-.018,-w],soffit,[t*.91,t*.89,t,t])
  }
  for(let i=0;i<bays;i++){
    const x=a+(i+.41)*length/bays
    flat(x-.081,x+.081,-w,w,y-.034,0xf3ebd8)
    flat(x-.059,x+.059,-w,w,y-.038,paper,true)
  }
  sign(a+4.54,-1.21,3.57,2)
  sign(e-3.54,.03,5.49,1)

  // A stair well: solid pier, a triangular reveal and a green-lit parapet.
  // This lateral view is scenery. The active A route runs parallel behind
  // it; the walking simulation still uses two moving lanes for that route.
  const jamb=a+5.33, sill=jamb+.69, stop=sill+4.73
  face(a,a+.12,-w,0,y,limestone)
  box(jamb+.345,0,-w-.19,.69,y,.41,limestone)
  face(stop,e,-w,0,y,limestone)
  plain.quad([sill,0,-w],[stop,0,-w],[stop,y,-w],[sill,.98,-w],limestone,[.59,.48,.89,.76])
  plain.quad([sill,.98,-w],[stop,y,-w],[stop,y,-w-.34],[sill,.98,-w-.34],steel)
  flat(a,stop,-w-3.26,-w,0,0x625e56)
  flat(a,stop,-w-3.26,-w,y,0x616d69)
  face(a,stop,-w-3.26,0,y,0x688075,[.56,.86,1.23,1.56])
  for(const x of [a,stop])plain.quad([x,0,-w],[x,0,-w-3.26],[x,y,-w-3.26],[x,y,-w],0x526c68)
  const foot=a+2.48,pitch=.36
  // Close the visible stringer between the stepped nosings and the floor.
  plain.quad([foot,0,-w-.271],[foot+22*pitch,0,-w-.271],[foot+22*pitch,3.43,-w-.271],
    [foot,.07,-w-.271],0x293734)
  for(const z of [-w-.64,-w-1.42,-w-2.18,-w-2.92]){
    plain.quad([foot+.03,.07,z+.018],[foot+7.86,3.55,z+.018],
      [foot+7.86,3.65,z+.018],[foot+.03,.17,z+.018],0x1ac188,light)
    plain.quad([foot,.92,z+.068],[foot+5.73,3.46,z+.068],
      [foot+5.73,3.53,z+.068],[foot,.99,z+.068],ink)
  }
  for(let i=0;i<22;i++){
    const x=foot+i*pitch, height=i*.16
    flat(x,x+pitch,-w-3.25,-w-.29,height+.013,0x545e60)
    if(i>0)plain.quad([x,height-.15,-w-.29],[x,height-.15,-w-3.25],
      [x,height+.013,-w-3.25],[x,height+.013,-w-.29],0x334148)
    for(const z of [-w-.64,-w-1.42,-w-2.18,-w-2.92]){
      const line=(t:number,c:number,lit=false)=>plain.quad([x,height+t,z-.06],[x+pitch,height+t+.16,z-.06],
        [x+pitch,height+t+.16,z+.06],[x,height+t,z+.06],c,lit?light:undefined)
      plain.quad([x,height,z],[x+pitch,height+.16,z],[x+pitch,height+1.07,z],[x,height+.91,z],
        0x137966,[1.19,1.19,.18,.18])
      line(.91,ink)
      line(.85,steel)
      line(.21,0x17c998,true)
    }
  }
  for(const z of [-.64,-1.42,-2.18,-2.92]){
    box(foot-.065,.01,-w+z,.17,.89,.14,steel)
    box(foot-.149,.57,-w+z,.014,.17,.1,0x1af59c)
  }
  face(e-3.65,e-2.49,-w+.012,.01,2.38,0x726f72)
  box(e-3.38,.98,-w+.03,.034,.22,.038,steel)

  // Flush bronze panels, brushed-steel service doors and a small shop.
  face(a,e,w,0,y,basalt)
  for(let i=1;i<14;i++) {
    const x=a+i*length/14
    face(x,x+.014,w-.008,0,y,0x322e2d)
  }
  face(a,e,w-.009,2.51,2.526,0x352f30)
  const edge=w-.056
  for(const x of [a+7.4,a+8.54,a+9.68,a+12.13]){
    // Brushed doors reflect broken red/white ribbons from the two
    // overhead boxes. Keep these out of the texture atlas and draw calls.
    face(x,x+1.12,edge,0,2.41,0x605854,[.76,.41,.52,.24])
    const n=high?8:4
    for(let i=0;i<n;i++){
      const l=x+.023+i*1.07/n,r=l+1.07/n,v=edge-.012
      const t=.29+.72*Math.cos(i*.9+x)**4
      face(l,r,v,.03,1.11,0x938574,[t,t*.9,.12,.17])
      face(l,r,v,1.11,1.79,0x4e4541,[t,t*.89,.39,.66])
      face(l,r,v,1.79,2.38,0x4f4b4d,[t*.71,t*.48,.18,.36])
      const z=v-.008,m=1.87+.03*Math.sin(l*7),u=1.87+.03*Math.sin(r*7)
      const glint=(b:number,d:number,c:number)=>plain.quad(
        [l,m+b,z],[r,u+b,z],[r,u+d,z],[l,m+d,z],c,[t,t*.8,t*.87,t])
      glint(0,.044,0xe54732)
      glint(-.061,0,i%5?0xc1c0c6:0x3379a3)
    }
    box(x+.87,.91,edge-.058,.028,.33,.041,steel)
  }
  face(a,a+5.96,edge,0,2.76,0x16344d)
  face(a+.22,a+5.89,edge-.006,.57,2.12,0x62584d,[.39,.67,1.18,1.53])
  for(let i=0;i<4;i++){
    const x=a+.25+i*1.12
    box(x,.07,edge-.025,.05,2.06,.044,ink)
    if(high)for(let k=0;k<8;k++)for(let j=0;j<2;j++){
      const m=x+.065+k*.12
      face(m,m+.104,edge-.019,.72+j*.42,.97+j*.42,[0xc17647,0x9d3541,0x98b1be,0xe2cca0][(k+j+i)%4])
    }
  }
  face(a,a+5.96,edge-.021,2.12,2.21,0xffd519,light)
  hallSigns.quad([a+5.23,2.24,edge-.024],[a+2.59,2.24,edge-.024],
    [a+2.59,2.7,edge-.024],[a+5.23,2.7,edge-.024],0xffffff,light,1,.196,.202)
  box(a+5.58,2.22,w-.36,.09,.52,.62,0x16344d)
  plain.quad([a+5.528,2.24,w-.60],[a+5.528,2.24,w-.12],[a+5.528,2.72,w-.12],[a+5.528,2.72,w-.60],0xffda28)
  box(a+5.512,2.302,w-.36,.012,.34,.34,0x234d88)
  box(a+6.6,.47,w-.16,.36,.48,.29,steel)
  hallSigns.quad([e-.31,1.06,edge],[e-2.23,1.06,edge],[e-2.23,2.25,edge],[e-.31,2.25,edge],
    0xffffff,light,1,.196,.002)

  // Three recycling receptacles tucked into the outer corner.
  for(let i=0;i<3;i++){
    const u=e-.26, v=w-.52-i*.48
    box(u,.012,v,.38,1.01,.446,0xeee9da)
    box(u-.20,.84,v,.025,.113,.36,ink)
    box(u-.20,.69,v,.025,.02,.29,steel)
    box(u-.20,.35,v,.025,.17,.13,i===0?0x25736e:i===1?0x3b644d:0x375983)
  }
  for(const f of h.fixtures)if(f.kind==='reader'){
    const {s,offset:d}=f
    box(s,0,d,.12,.04,.12,ink)
    box(s,.04,d,.074,1.12,.071,steel)
    box(s-.037,.05,d+.01,.009,1.1,.017,0xeee9d9)
    box(s,1.16,d,.072,.21,.15,0x105794)
    plain.quad([s-.04,1.21,d-.038],[s-.04,1.21,d+.038],
      [s-.04,1.29,d+.038],[s-.04,1.29,d-.038],0x57b8ed,light)
  }
  for(const side of [-1,1]){
    const z=w*side,d=1.8*side
    plain.quad([a,0,z],[a,0,d],[a,y,d],[a,y,z],basalt)
    plain.quad([a,2.95,d],[a,3.54,side*1.21],[a,y,side*1.21],[a,y,d],limestone)

  }
  plain.quad([a,3.54,-1.21],[a,3.54,1.21],[a,y,1.21],[a,y,-1.21],limestone)
}
