import type {Steps} from '../../../core/works.js'
import {planTriangles} from '../../parts/hall/deck.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import {pavilion,piers,plaza,roof,type EndPlan,type Letter} from './plan.js'

const corten=0x6f4630,rust=0x603a28,mirror=0x243239
const light=0xfffdf1,white=0xe6e4de,dark=0x272d35

/** The two street doors of an end, with the deck in front of A and the pavilion around C. */
export function* streetDoors(solid:Batch,glass:Batch,
  signs:{face(a:Point,b:Point,h:number,plate:'mall'|Letter):void},{low,high,slope}:EndPlan,s:1|-1):Steps<void>{
  for(const door of [low,high]){
    yield
    const p=(d:number,v:number,h:number):Point=>{
      const [u,w]=door.at(d,v)
      return [u,door.height(d)+h,w]
    }
    const panel=(d:number,a:number,b:number,h:number,k:number,color:number)=>
      solid.quad(p(d,a,h),p(d,b,h),p(d,b,k),p(d,a,k),color)
    const trim=door.label==='A'?corten:dark
    const sill=door===low?slope(door.w-3.5)-door.y:0
    panel(-3.5,-2.5,2.5,sill+2.6,sill+roof,dark)
    panel(0,-2.5,2.5,2.6,roof,trim)
    for(const side of [-1,1]){
      yield
      panel(-3.5,side*1.5,side*1.6,sill,sill+2.6,dark)
      glass.quad(p(-3.5,side*1.6,sill),p(-3.5,side*2.5,sill),
        p(-3.5,side*2.5,sill+2.6),p(-3.5,side*1.6,sill+2.6),0x92b7cc)
      panel(0,side*1.5,side*2.5,0,2.6,0x516878)
      panel(-.02,side*1.5,side*1.61,0,2.6,dark)
      panel(-.02,side*1.61,side*2.5,1.05,1.12,white)
      panel(-.02,side*2.32,side*2.5,0,roof,trim)
    }
    if(door.open&&door.label==='A'){
      // Granite bands follow the mapped turn, with the ramp starting at v=4.
      const route=[[.1,0],[5.6,.3],[10,8.5],[13.2,7.4],[15.4,4],[17.6,2.9],[21.7,-8.4],[25.3,-13.9]]
      for(let i=1;i<route.length;i++){
        const [a,b]=route[i-1],[x,z]=route[i],length=Math.hypot(x-a,z-b)
        const paving=(t:number,offset:number)=>{
          const d=a+(x-a)*t-(z-b)*offset/length,v=b+(z-b)*t+(x-a)*offset/length
          return p(d,v,(i>=5?plaza[1].height(v):door.y)-door.y+.012)
        }
        const count=Math.ceil(length/.8)
        for(let j=0;j<count;j++){
          const start=j/count,end=(j+1)/count-.004
          for(const side of [-1,1]){
            const a=side*.09,b=side*.24
            solid.quad(paving(start,a),paving(start,b),paving(end,b),paving(end,a),j%4?0x827a70:0x9d6450)
          }
        }
      }
      for(const [d,v] of piers){
        const [u,y,w]=p(d,v,-12)
        solid.box(u,y,w,.68,11.6,.68,0x93908a)
        solid.box(u,y+11,w,1.8,.6,1.8,0x736e67)
      }
      for(const floor of plaza){
        const {plan,open,height}=floor
        const edge=(i:number,h=0):Point=>{
          const [d,v]=plan[i]
          return p(d,v,height(v)-door.y+h)
        }
        for(const [a,b,c] of planTriangles(plan)){
          solid.quad(edge(a),edge(b),edge(c),edge(c),0xbeb9ae)
          solid.quad(edge(a,-.42),edge(b,-.42),edge(c,-.42),edge(c,-.42),0x726e69)
        }
        for(let i=0;i<plan.length;i++){
          const j=(i+1)%plan.length
          const band=(a:number,b:number,color:number)=>solid.quad(edge(i,a),edge(j,a),edge(j,b),edge(i,b),color)
          if(floor===plaza[1]&&i!==7)band(-4,-.42,0x938e86)
          if(open.includes(i))continue
          band(-.42,.14,0x726e69)
          band(1.05,1.13,dark)
          glass.quad(edge(i,.14),edge(j,.14),edge(j,1.05),edge(i,1.05),0x92b7cc)
          const [d,v]=plan[i],[x,z]=plan[j]
          const count=Math.ceil(Math.hypot(x-d,z-v)/1.6)
          for(let k=0;k<=count;k++){
            const along=v+(z-v)*k/count
            const [u,y,w]=p(d+(x-d)*k/count,along,height(along)-door.y)
            solid.box(u,y,w,.08,1.13,.08,dark)
          }
        }
      }
      for(const side of [-1,1]){
        const face=(v:number,h:number)=>p(.15,side*v,h)
        solid.quad(face(2.5,0),face(5,0),face(5,4.2),face(2.5,4.2),0x435762)
        for(const v of [1.58,2.5,3.75,5]){
          const [u,y,w]=face(v,0)
          solid.box(u,y,w,.14,v===1.58?2.6:4.25,.28,v===5?trim:dark)
        }
      }
      solid.quad(p(0,-5,4.2),p(0,5,4.2),p(1,5,4.2),p(1,-5,4.2),trim)
      panel(1,-5,5,3.95,4.25,trim)
    }else if(door.label==='C'&&door.open){
      const {outline,foot,glass:eave,top,brow}=pavilion
      for(let i=0;i+1<outline.length;i++){
        const [a,b]=outline[i],[x,z]=outline[i+1],length=Math.hypot(x-a,z-b),n=Math.ceil(length/1.2)
        // The street side turns the corner in glass. The stair side and back are weathering steel.
        for(let j=0;j<n;j++){
          const q=(k:number,h:number)=>p(a+(x-a)*k/n,b+(z-b)*k/n,h)
          const glazed=i===4&&j>=n-7
          solid.quad(q(j,foot),q(j+1,foot),q(j+1,top),q(j,top),glazed?mirror:j%3===1?rust:corten)
          const [u,y,w]=q(j,foot)
          if(glazed)solid.box(u,y,w,.12,eave-foot,.12,dark)
          else solid.box(u,y,w,.07,top-foot,.07,rust)
        }
      }
      const front=(a:number,b:number,h:number,k:number)=>solid.quad(p(0,a,h),p(0,b,h),p(0,b,k),p(0,a,k),mirror)
      front(-6.05,-2.5,foot,eave)
      front(2.5,5.06,foot,eave)
      front(-2.5,2.5,roof,eave)
      const bar=(a:number,b:number,h:number,k:number)=>{
        for(const d of [.01,.09])solid.quad(p(d,a,h),p(d,b,h),p(d,b,k),p(d,a,k),dark)
        solid.quad(p(.01,a,h),p(.09,a,h),p(.09,a,k),p(.01,a,k),dark)
        solid.quad(p(.01,b,h),p(.09,b,h),p(.09,b,k),p(.01,b,k),dark)
        solid.quad(p(.01,a,h),p(.09,a,h),p(.09,b,h),p(.01,b,h),dark)
        solid.quad(p(.01,a,k),p(.09,a,k),p(.09,b,k),p(.01,b,k),dark)
      }
      for(const v of [-5.95,-4.25,-2.55,2.55,4.96])bar(v-.05,v+.05,0,eave)
      for(const [a,b] of [[-6,-2.6],[2.6,5]])for(const h of [0,2.6,3.75])bar(a,b,h,h+.09)
      signs.face(p(.06,1.9*s,4.42),p(.06,-1.9*s,4.42),.66,'mall')
      // Roof and one fin project beyond the glass as a frame.
      const l=-6.3,r=5.3,back=outline[3][0]-.2
      const slab=(d:number,e:number,a:number,b:number,h:number,k:number,under=corten)=>{
        const c=[p(d,a,h),p(d,b,h),p(e,b,h),p(e,a,h)],t=[p(d,a,k),p(d,b,k),p(e,b,k),p(e,a,k)]
        solid.quad(c[0],c[1],c[2],c[3],under)
        solid.quad(t[0],t[1],t[2],t[3],0x5e5148)
        for(let i=0;i<4;i++){const j=(i+1)%4;solid.quad(c[i],c[j],t[j],t[i],corten)}
      }
      slab(-14.8,brow,l,r,eave,top+.05,0x3b3432)
      slab(back,-14.8,-8.1,r,top-.2,top+.05)
      slab(.02,brow,l,-6.08,foot,eave)
      for(let v=l+.4;v<r;v+=.55)solid.quad(p(.1,v,eave-.01),p(.1,v+.05,eave-.01),p(brow-.05,v+.05,eave-.01),p(brow-.05,v,eave-.01),0x191615)
    }
    if(!door.open){
      panel(0,-1.5,1.5,0,2.6,0x637b86)
      panel(-.02,-.04,.04,0,2.6,dark)
      panel(-.03,-1.5,1.5,1.05,1.12,white)
    }
    if(door.open&&door.label!=='A'){
      // The step stands in a cut through the packed ground, so close its sides.
      const step:Point[]=[p(0,-1.5,0),p(3,-1.5,0),p(3,1.5,0),p(0,1.5,0)]
      solid.quad(step[0],step[1],step[2],step[3],0x9f9b93)
      for(let i=0;i<3;i++){
        const [a,b]=[step[i],step[i+1]]
        solid.quad(a,b,[b[0],b[1]-.95,b[2]],[a[0],a[1]-.95,a[2]],0x77736c)
      }
      // Low kerbs hold back the lawn where it stands above the step.
      for(const side of [-1,1]){
        const l=side*1.49,r=side*1.62
        for(const v of [l,r])solid.quad(p(0,v,-.95),p(3,v,-.95),p(3,v,.27),p(0,v,.27),0x8a867e)
        solid.quad(p(0,l,.27),p(3,l,.27),p(3,r,.27),p(0,r,.27),0xa5a199)
        solid.quad(p(3,l,-.95),p(3,r,-.95),p(3,r,.27),p(3,l,.27),0x8a867e)
      }
    }
    signs.face(p(-.05,-2*s,2.78),p(-.05,2*s,2.78),.72,door.label)
    signs.face(p(.05,2*s,2.78),p(.05,-2*s,2.78),.72,door.label)
    for(const d of [-1,-2,-3]){
      yield
      const h=door===low?slope(door.w+d)-door.y:0
      solid.quad(p(d,-1.9,h+roof-.1),p(d,1.9,h+roof-.1),p(d+.14,1.9,h+roof-.1),p(d+.14,-1.9,h+roof-.1),light)
    }
  }
}
