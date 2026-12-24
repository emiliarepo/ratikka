import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {hall,roof,type Plan} from './access.js'

// Original geometric forest and striped okapi motifs for the cycle passage.
export function underpassWalls(batch:Batch,plan:Plan[],closed:(p:Point,yaw:number)=>void){
  const greens=[0x45736a,0x205451,0x81b9ae,0xa7cec2,0x346763,0x173e39]
  for(let i=0;i<plan.length-1;i++){
    const [x,z]=plan[i],[u,v]=plan[i+1],length=Math.hypot(u-x,v-z)
    const dx=(u-x)/length,dz=(v-z)/length
    const at=(d:number,h:number,inset=.015):Point=>[x+dx*d-dz*inset,hall+h,z+dz*d+dx*inset]
    if(i===5||i===10){
      closed(at(length/2,1.9,.05),Math.atan2(-dz,dx))
      for(let j=0;j<38;j++){
        const h=j*.1
        batch.quad(at(0,h),at(length,h),at(length,h+.1),at(0,h+.1),0x526265,[.55,.55,1,1])
      }
      continue
    }
    const count=Math.ceil(length/1.6)
    for(let j=0;j<count;j++){
      const d=j*length/count,e=(j+1)*length/count
      const top=(k:number)=>k*length/count+(k>0&&k<count?.38*Math.sin(i+2*k):0)
      batch.quad(at(d,0),at(e,0),at(top(j+1),roof),at(top(j),roof),greens[(i+j)%greens.length])
    }
    // Vary the silhouettes and clearings along the long walls.
    const bays=Math.ceil(length/5)
    for(let j=0;j<bays;j++){
      const a=j*length/bays,b=(j+1)*length/bays
      const rise=(k:number)=>.7+.44*Math.sin(i+k*2.7)
      batch.quad(at(a,0,.022),at(b,0,.022),at(b,rise(j+1),.022),at(a,rise(j),.022),0x255451)
      if(j%3===1)continue
      const trunk=(b-a)*.06
      batch.quad(at(a,0,.025),at(a+trunk,0,.025),at(a+trunk*2,roof,.025),at(a,roof,.025),0x143d3b)
    }
    for(let d=4+i%4;d<length-3;d+=13){
      const p=(a:number,h:number)=>at(d+a,h,.032)
      const ink=0x211e24
      batch.quad(p(-1,1),p(.61,.93),p(.7,1.56),p(-.85,1.73),ink)
      batch.quad(p(.41,1.33),p(.73,1.1),p(1.05,2.19),p(.73,2.09),0x492f38)
      batch.quad(p(.72,2.15),p(1.42,1.86),p(1.5,2.02),p(.97,2.3),ink)
      batch.quad(p(.74,2.1),p(.48,2.57),p(.81,2.46),p(.95,2.15),ink)
      batch.quad(p(1.11,2.11),p(1.46,1.84),p(1.54,2.01),p(1.3,2.13),0xe5dfcf)
      batch.quad(at(d+.99,2.13,.04),at(d+1.05,2.13,.04),at(d+1.05,2.2,.04),at(d+.99,2.2,.04),0xf5f2e7)
      for(const a of [-.9,-.59,.34,.58]){
        batch.quad(p(a,.22),p(a+.11,.22),p(a+.04,1.13),p(a-.12,1.13),ink)
        for(let j=0;j<4;j++){
          const h=.55+j*.12
          batch.quad(at(d+a-.09,h,.04),at(d+a+.1,h+.04,.04),
            at(d+a+.1,h+.1,.04),at(d+a-.09,h+.06,.04),0xf5f2e7)
        }
      }
    }
  }
}

// The local city keeps the packed collision rings under these three covers.
export const underpassShells=['bw1490674123','bw1490674124','bw926192955']

export function createUnderpassCovers(group:Group,quality:'light'|'high'){
  const skin=new Batch(p=>p)
  const greens=[0x235942,0x68a13f,0x385c4c,0x849e3a,0x427756,0x416464]
  const steps=quality==='high'?16:8
  function cover(bays:number,point:(t:number,across:number)=>Plan,base:number,crown:(t:number)=>number){
    // Section A-A has nearly vertical sides and two arcs meeting at the ridge.
    function at(t:number,j:number,rib=false):Point{
      const angle=Math.PI*(j/steps-.5),u=Math.sin(angle)
      const [x,z]=point(t,u*(rib?1.018:1))
      const h=crown(t)-base
      return [x,base+(h+(rib?.07:0))*(Math.cos(angle)*.86+.14*(1-Math.abs(u))),z]
    }
    // The packed ground drops inside the covered ramp. Continue the
    // plinth below grade without flattening the road or opening a hole.
    const foot=([x,,z]:Point):Point=>[x,hall+roof+.1,z]
    for(let i=0;i<bays;i++){
      const a=i/bays,b=(i+1)/bays
      for(const j of [0,steps]){
        const p=at(a,j),q=at(b,j)
        skin.quad(foot(p),foot(q),q,p,0x69716c)
      }
      for(let j=0;j<steps;j++){
        const color=greens[(i*5+Math.floor(j/2))%greens.length]
        skin.quad(at(a,j),at(b,j),at(b,j+1),at(a,j+1),color,[.72,.88,1,.86])
        skin.quad(at(a,j,true),at(a+.063/bays,j,true),at(a+.063/bays,j+1,true),at(a,j+1,true),0xd3dccb)
      }
    }
    for(const t of [0,1]){
      // A shutter marks the missing street connection at each end.
      for(let j=0;j<steps;j++){
        const a=at(t,j),b=at(t,j+1)
        skin.quad(foot(a),foot(b),b,a,j%2?0x4b605d:0x516664,[.52,.52,1,1])
        skin.quad(a,b,at(t,j+1,true),at(t,j,true),0xd3dccb)
      }
    }
  }
  function straight(a:Plan,b:Plan,c:Plan,d:Plan){
    return (t:number,u:number):Plan=>{
      const s=(u+1)/2
      const axis=(i:0|1)=>(1-t)*(a[i]*(1-s)+b[i]*s)+t*(c[i]*(1-s)+d[i]*s)
      return [axis(0),axis(1)]
    }
  }
  cover(52,straight([-10225.65,-208.34],[-10218.46,-208.75],[-10221.57,-152.84],[-10216.2,-153.17]),
    3.48,t=>8.48-2.18*t)
  cover(10,straight([-10212.67,-163.81],[-10209.47,-164.1],[-10211.77,-153.9],[-10208.57,-154.19]),
    4,t=>6.52+1.53*t)
  cover(40,(t,u)=>{
    const angle=-2.8+5.06*t,r=5.1+4.05*u
    return [-10227.8+r*Math.cos(angle),-95.52+r*Math.sin(angle)]
  },3.8,t=>6.32+2.45*t)
  return skin.finish(group)
}
