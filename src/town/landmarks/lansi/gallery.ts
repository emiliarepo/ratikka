import {lerp3,type Point} from '../../../render/mesh.js'
import {cores,lift,portals,type Plan} from './site.js'
import {aluminium,at,blue,box,frame,green,light,panel,seal,smoke,steel,type Shell} from './finish.js'

type Section=readonly [left:Plan,right:Plan]
const cross=(u:number,v:number,w=6.1):Section=>[[u-w*.5,v],[u+w*.5,v]]

// Fold the elevated east passage around the quay. Sharing the two points
// of each skew cut avoids gaps at the bends and doubles at the corners.
function spans({metal:m,glass:g,lights:l,detail}:Shell,sections:Section[],roof:number,deck=11.59){
  for(let i=1;i<sections.length;i++){
    const [a,b]=sections[i-1],[c,d]=sections[i]
    m.quad(at(a,roof),at(b,roof),at(d,roof),at(c,roof),steel)
    m.quad(at(a,deck),at(b,deck),at(d,deck),at(c,deck),frame)
    if(i===1)panel(m,a,b,deck,roof,seal)
    if(i===sections.length-1)panel(m,c,d,deck,roof,seal)
    for(const [p,q,side] of [[a,c,-1],[b,d,1]] as const){
      const length=Math.hypot(q[0]-p[0],q[1]-p[1])
      const n=Math.max(1,Math.round(length/(detail?2.45:5)))
      const dx=side*(q[1]-p[1])/length,dz=-side*(q[0]-p[0])/length
      const pt=(s:number,y:number,d=0):Point=>[
        p[0]+(q[0]-p[0])*s+dx*d,y,p[1]+(q[1]-p[1])*s+dz*d]
      const bottom=deck+.82,top=Math.min(roof-.55,deck+4.98)
      panel(m,p,q,deck,bottom,steel)
      panel(g,p,q,bottom,top,roof>18?green:blue)
      panel(m,p,q,top,roof,roof>18?frame:steel)
      l.quad(pt(0,bottom,.04),pt(1,bottom,.04),pt(1,bottom+.093,.04),pt(0,bottom+.093,.04),light)
      for(let j=0;j<n;j++){
        const s=j/n,t=s+(j%4===0?.146:.077)/length
        m.quad(pt(s,bottom,.028),pt(t,bottom,.028),pt(t,top,.028),pt(s,top,.028),frame)
      }
      if(detail){
        const y=bottom+1.09
        m.quad(pt(0,y,.017),pt(1,y,.017),pt(1,y+.064,.017),pt(0,y+.064,.017),frame)
        m.wire(pt(0,roof-.09,.06),pt(1,roof-.09,.06),.078,aluminium)
      }
    }
  }
}

function towers({metal:m,glass:g,detail}:Shell){
  for(const [a,b,c,d,top] of cores){
    const u=(a+b)*.5,v=(c+d)*.5
    box(m,u,v,b-a,d-c,2.38,top,frame)
    // Steel stair towers have recessed dark side panes and diagonal flights.
    for(const side of [-1,1]){
      const x=side<0?a-.05:b+.05
      panel(g,[x,c+.34],[x,d-.34],4.15,top-.69,smoke)
      if(!detail)continue
      const n=Math.round((top-4.2)/3.3)
      for(let k=0;k<n;k++){
        const y=4.2+(top-5)*k/n,h=4.2+(top-5)*(k+1)/n
        const l=x+side*.043
        panel(m,[l,c],[l,d],y,y+.15,seal)
        if(d-c<12){
          const from=k%2?d-.3:c+.3,to=k%2?c+.3:d-.3
          m.quad([l,y,from],[l,h,to],[l,h+.19,to],[l,y+.19,from],seal)
        }
      }
    }
  }
  for(let i=0;i<lift.length;i++)panel(m,lift[i],lift[(i+1)%4],2.42,17.04,frame)
  m.quad(at(lift[0],17.04),at(lift[1],17.04),at(lift[2],17.04),at(lift[3],17.04),steel)
}

export function galleries(b:Shell){
  const m=b.metal
  spans(b,[cross(-52.84,64.5),cross(-52.84,214.94)],17.14)
  spans(b,[cross(54.1,49.4),cross(54.1,208.9)],19.8)
  spans(b,[[[84.12,-37.4],[90.8,-27]],[[51.05,8.7],[57.15,10.4]],cross(54.1,49.4)],17)
  spans(b,[cross(87.46,-195.5,6.68),[[84.12,-37.4],[90.8,-27]]],19)
  spans(b,[cross(87.46,-337,6.68),cross(87.46,-252.8,6.68)],19,12.7)
  spans(b,[cross(94.4,-455.5,6.8),cross(94.4,-337,6.8)],17,11.44)
  for(const side of [-1,1]){
    const a=48.25*side,z=side<0?49.86:51.17
    box(m,(a+z*side)/2,117.87,z-48.25,28.98,11.62,17.06,seal)
    panel(b.glass,[a,103.335],[z*side,103.335],12.51,16.56,blue)
  }
  towers(b)
  for(const [u,v] of portals){
    const top=v< -252&&u<90?12.7:v< -337?11.44:11.59
    const a:Point=[u-2.34,2.21,v],c:Point=[u+2.34,2.21,v]
    const d:Point=[a[0],top,v],e:Point=[c[0],top,v]
    for(const p of [a,c]){
      m.post(p,.33,top-2.21,seal,.29,6)
      if(b.detail)m.post(p,.48,1.63,steel,.48,6)
    }
    if(b.detail){
      m.beam(lerp3(a,d,.53),e,.22,.21,frame)
      m.beam(lerp3(c,e,.53),d,.22,.21,frame)
    }
  }
}
