import type {Batch,Point} from '../../parts/platforms/frame.js'

type Plan=[number,number]
type Section=readonly [x:number,y:number]
const steel=0x9fa6a8,rib=0xd9dcda,shade=0xb9bfbf,ink=0x24292e,blue=0x343381
const pale=0xd5d8cc
const scales=[0x9fd0c6,0x7fb5ae,0xc3dbd2,0x92a9a5,0x6fa9a1]
const under=[0x2f8b7f,0x46544f,0x55645e,0x37766c,0x4d5c57]

// The escalator tube leans over the glazed foot. Its section was fitted to
// the Länsimetro street views, using the packed footprint for scale.
const north=-554.98,south=-534.92
const lip:Section=[-9239.5,6.64],apex:Section=[-9234.6,14.4]
const toe:Section=[-9229.9,0],heel:Section=[-9211.2,1.9]
const foot:Section=[-9238.3,.45],glazed:Section=[-9234.86,3.46]
const back=-9207.9

const between=(a:Section,b:Section,t:number):Section=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
export const slopeHeight=(x:number)=>heel[1]+(x-heel[0])*(apex[1]-heel[1])/(apex[0]-heel[0])

/** Clear height of the leaning glass above the ticket hall floor. */
export const glassHeight=(x:number)=>foot[1]+(x-foot[0])*(glazed[1]-foot[1])/(glazed[0]-foot[0])

export function streetHall(art:Batch,glass:Batch,hall:number,doors:readonly {x:number;z:number;side:number}[]){
  const at=([x,y]:Section,z:number):Point=>[x,hall+y,z]
  const box=art.box.bind(art)

  // Staggered skew plates hang clear of the plane between four corners.
  function plates(a:Point,b:Point,c:Point,d:Point,off:Point,columns:number,rows:number,tints:number[],fill:number){
    const point=(u:number,v:number):Point=>{
      const p=[0,1,2].map(i=>(a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v+off[i])
      return [p[0],p[1],p[2]]
    }
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const k=(i*37+j*61+(i*j)%7*13)%100
      if(k>=fill*100)continue
      const skew=(k%5-2)*.05,u=(n:number)=>Math.min(1,Math.max(0,n/columns)),v=(n:number)=>Math.min(1,Math.max(0,n/rows))
      art.quad(point(u(i+.1+skew),v(j+.14)),point(u(i+.88+skew),v(j+.06)),
        point(u(i+.9-skew),v(j+.84)),point(u(i+.12-skew),v(j+.92)),tints[k%tints.length],[.88,1,.96,.84])
    }
  }

  for(const [z,out] of [[south,1],[north,-1]] as const){
    // Only the part above the low ticket hall shows on the north flank.
    const cut=out<0?4.3:0
    const low=between(lip,toe,(lip[1]-cut)/(lip[1]-toe[1]))
    const high:Section=cut?[heel[0]+(cut-heel[1])/(slopeHeight(heel[0]+1)-heel[1]),cut]:heel
    const skin=(offset:number,tint:number)=>{
      const p=(s:Section)=>at(s,z+out*offset)
      art.quad(p(lip),p(low),p(high),p(apex),tint,tint===blue?[.7,.58,.68,.92]:[.94,.76,.82,1])
      if(!cut)art.quad(p(toe),p([heel[0],0]),p(heel),p(heel),tint,[.76,.76,.82,.82])
    }
    skin(0,pale)
    skin(-.1,blue)
    if(!cut)box((toe[0]+heel[0])/2,hall-.4,z-.02,heel[0]-toe[0],.52,.12,steel)
    const across:Point=[0,0,out*.13]
    plates(at(lip,z),at(low,z),at(high,z),at(apex,z),across,cut?8:22,9,scales,.68)
    // Open metal frames trace the edges of the tube.
    for(const [a,b] of [[lip,low],[lip,apex],[apex,high]] as const){
      const count=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/1.1)
      for(let i=0;i<count;i++){
        const p=between(a,b,(i+.08)/count),q=between(a,b,(i+.92)/count)
        art.quad([p[0],hall+p[1]-.16,z+out*.18],[q[0],hall+q[1]-.16,z+out*.18],
          [q[0],hall+q[1]+.16,z+out*.18],[p[0],hall+p[1]+.16,z+out*.18],i%2?0x5b9a90:0x46635e)
      }
    }
    // The clear side pane stands below the lip, up to the solid flank.
    const pane=(s:Section)=>at(s,z-out*.05)
    // The perpendicular hall opens off the north side east of this pane.
    const end=out<0?glazed[0]:toe[0]-.1,bays=out<0?2:5
    glass.quad(pane([foot[0],.2]),pane([end,.12]),pane(glazed),pane(glazed),0x5f8d9b)
    for(let i=1;i<bays;i++){
      const x=foot[0]+i*(end-foot[0])/bays
      const top=Math.min(glassHeight(x),toe[1]+(x-toe[0])*(lip[1]-toe[1])/(lip[0]-toe[0]))
      box(x,hall,z-out*.05,.07,Math.max(.1,top),.07,ink)
    }
    box((foot[0]+end)/2,hall-.35,z-out*.05,end-foot[0],.56,.16,steel)
  }

  const span=(a:Section,b:Section,rise:number,run:number,tint:number,light:[number,number,number,number])=>
    art.quad(at([a[0]+run,a[1]+rise],south),at([a[0]+run,a[1]+rise],north),at([b[0]+run,b[1]+rise],north),
      at([b[0]+run,b[1]+rise],south),tint,light)
  // Underside, patterned end glazing and planted back.
  span(lip,glazed,0,0,0x6d726b,[.8,.8,.48,.48])
  span(lip,glazed,.16,.1,blue,[.72,.72,.62,.62])
  plates(at(lip,south),at(lip,north),at(glazed,north),at(glazed,south),[-.06,-.12,0],20,6,under,.86)
  const [a,b]=[at(lip,south),at(apex,south)]
  glass.quad(a,at(lip,north),at(apex,north),b,0x38485c)
  plates(a,at(lip,north),at(apex,north),b,[-.13,.08,0],22,10,scales,.7)
  for(let i=0;i<=8;i++){
    const z=south+(north-south)*i/8
    art.quad(at(lip,z-.05),at(lip,z+.05),at(apex,z+.05),at(apex,z-.05),steel)
  }
  span(apex,heel,-.22,0,blue,[.95,.95,.7,.7])
  for(let i=0;i<14;i++)for(let j=0;j<8;j++){
    const p=between(heel,apex,i/14),q=between(heel,apex,(i+1)/14)
    const l=south+(north-south)*j/8,r=south+(north-south)*(j+1)/8
    art.quad(at(p,l),at(p,r),at(q,r),at(q,l),[0x59633f,0x5e6643,0x566140][(i*i+j*3+i*j)%3])
  }
  box(apex[0]+.05,hall+apex[1]-.18,(north+south)/2,.24,.24,south-north+.3,steel)
  // Stone terraces close the low end of the planted slope.
  for(let i=0;i<5;i++){
    const x=back-i*.66
    box((x+heel[0])/2,hall-.35+(i?i*.38+.35:0),(south-547.32)/2,x-heel[0],i?.38:.73,south+547.32,i%2?0x55585a:0x5e6163)
  }
  // Leaning panes and their thick mullions along Koivu-Mankkaan tie.
  glass.quad(at(foot,south),at(foot,north),at(glazed,north),at(glazed,south),0x7ea6bd)
  for(let i=0;i<=11;i++){
    const z=south+(north-south)*i/11
    for(const d of [-.045,.045])art.quad(at(foot,z+d),at(glazed,z+d),
      at([glazed[0]+.2,glazed[1]-.1],z+d),at([foot[0]+.3,foot[1]],z+d),ink)
    art.quad(at(foot,z-.045),at(foot,z+.045),at(glazed,z+.045),at(glazed,z-.045),0x55606a)
  }
  const waist=between(foot,glazed,.58)
  box(waist[0]+.05,hall+waist[1]-.06,(north+south)/2,.12,.1,south-north,0x55606a)
  box(foot[0]+.1,hall-.4,(north+south)/2,.5,.85,south-north,steel)

  // White perforated block around the perpendicular ticket hall.
  const roof=4.75
  const edge:Plan[]=[[-9234.4,-554.9],[-9235.9,-567],[-9211.3,-566.8],[-9211.3,-567.5],[-9199.2,-567.1],
    [-9201.2,-559.8],[-9206,-559.8],[-9206.1,-547.3],[-9216.8,-547.25]]
  for(let i=1;i<edge.length;i++){
    const a=edge[i-1],b=edge[i],length=Math.hypot(b[0]-a[0],b[1]-a[1])
    const nx=(b[1]-a[1])/length,nz=(a[0]-b[0])/length
    const out=(d:number,k:number,y:number):Point=>[a[0]+(b[0]-a[0])*d/length+nx*k,hall+y,a[1]+(b[1]-a[1])*d/length+nz*k]
    const door=doors.find(({x,side})=>side<0?i===1:i===7&&Math.abs(x-a[0])<1)
    const middle=door?Math.abs(door.z-a[1])*length/Math.abs(b[1]-a[1]):0
    const holes=door?[[0,middle-1.46,0],[middle+1.46,length,0],[middle-1.46,middle+1.46,2.99]]:[[0,length,0]]
    for(const [l,r,y] of holes){
      const base=y||-.4
      art.quad(out(l,.02,base),out(r,.02,base),out(r,.02,roof),out(l,.02,roof),shade,[.86,.86,1,1])
      const count=Math.max(1,Math.round((r-l)/.4))
      for(let j=0;j<count;j++){
        const p=l+(r-l)*(j+.12)/count,q=l+(r-l)*(j+.8)/count
        art.quad(out(p,.07,base+.12),out(q,.07,base+.12),out(q,.07,roof),out(p,.07,roof),rib,[.9,.9,1.02,1.02])
      }
    }
    art.quad(out(0,.12,roof-.05),out(length,.12,roof-.05),out(length,.12,roof+.12),out(0,.12,roof+.12),steel)
    art.quad(out(0,.12,roof+.12),out(length,.12,roof+.12),out(length,-.3,roof+.12),out(0,-.3,roof+.12),rib)
  }
  for(const [l,r,n,s] of [[-9235.1,-9206.1,-566.8,-554.9],[-9216.4,-9206.1,-554.9,-547.3]])
    art.quad([l,hall+roof+.03,n],[r,hall+roof+.03,n],[r,hall+roof+.03,s],[l,hall+roof+.03,s],0x5a6442)
  // Dark mesh plant room above the north-east corner.
  box(-9205.35,hall+3.9,-563.55,12.6,.16,8.1,0x3a3c40)
  for(const [x,z,w,d] of [[-9205.35,-567.55,12.6,.12],[-9205.35,-559.55,12.6,.12],[-9211.6,-563.55,.12,8.1],[-9199.1,-563.55,.12,8.1]]){
    box(x,hall+4,z,w,3.7,d,0x34353a)
    const count=Math.round(Math.max(w,d)/.6)
    for(let i=0;i<=count;i++)box(w>d?x-w/2+w*i/count:x,hall+4.05,w>d?z:z-d/2+d*i/count,w>d?.05:d+.06,3.6,w>d?d+.06:.05,0x474950)
  }
  box(-9205.35,hall+7.7,-563.55,12.6,.1,8.1,0x3a3c40)
}
