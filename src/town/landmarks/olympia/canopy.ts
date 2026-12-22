import {Parts,cream,lamp,soffit,steel,sill} from './finish.js'
import {columns,tubs,type Plan} from './site.js'

// The roof flares into a sheltered approach to the crossing. Sweep a
// constant-width blade through the turn so the two fascia curves agree.
function path():[Plan,Plan][]{
  const result:[Plan,Plan][]=[[[-57.4,5.25],[-57.4,9.55]]]
  for(let i=0;i<=12;i++){
    const a=1.05*i/12
    const edge=(r:number):Plan=>[43.05+Math.sin(a)*r,17.92-Math.cos(a)*r]
    result.push([edge(12.67),edge(8.37)])
  }
  result.push([[60.14,21.02],[56.42,23.16]])
  return result
}

export function portico(m:Parts,detail?:Parts){
  const blade=path(),lo=12.19,hi=12.395
  function lip([a,b]:Plan,[x,z]:Plan){
    m.quad([a,lo,b],[x,lo,z],[x,hi,z],[a,hi,b],0x526266)
    detail?.quad([a,hi,b],[x,hi,z],[x,hi+.033,z],[a,hi+.033,b],0x929f9d)
  }
  lip(...blade[0]);lip(...blade[blade.length-1])
  for(let i=1;i<blade.length;i++){
    const [a,b]=blade[i-1],[c,d]=blade[i]
    lip(a,c);lip(b,d)
    const p=([u,v]:Plan,y:number):[number,number,number]=>[u,y,v]
    m.quad(p(a,hi),p(b,hi),p(d,hi),p(c,hi),0x526061)
    m.kind=soffit
    m.quad(p(c,lo),p(d,lo),p(b,lo),p(a,lo),cream)
    m.kind=0
  }
  for(const [x,z] of columns){
    m.box(x,z,.48,.34,7.85,lo,cream,soffit)
    detail?.box(x,z,.502,.363,8.16,8.93,0xaaa79d)
    detail?.box(x,z,.51,.37,12.01,12.185,0xd4cfc3)
    if(!detail)continue
    const dx=x<43?1.13:.64,dz=x<43?0:.89
    for(const dir of [-1,1]){
      const u=x+dir*dx,v=z+dir*dz
      m.kind=lamp
      for(let j=0;j<6;j+=2){
        const point=(k:number):[number,number,number]=>[u+.238*Math.cos(k*Math.PI/4),12.154,v+.238*Math.sin(k*Math.PI/4)]
        m.quad(point(0),point(1+j),point(2+j),point(3+j),0xffead1)
      }
      m.kind=0
    }
  }
  if(!detail)return
  // Slim sign carriers, the suspended clearance plate and parking markers.
  for(const x of [35.76,38.05,40.34,42.63,44.92])m.box(x,9.37,.056,.091,12.37,13.22,steel)
  m.box(40.34,9.37,10.17,.094,12.49,12.559,steel)
  m.box(55.76,20.06,1.08,.1,11.64,12.19,0xdfa33c)
  for(const x of [-36,12,30]){
    m.box(x,7.19,.396,.059,10.3,10.88,steel)
    m.panel(x-.175,7.227,.35,10.33,10.85,0x185088)
  }
  // Low planters outside the bistro. Keep the portico and door path open.
  for(const [i,x] of tubs.entries()){
    m.box(x,4.19,2.8,.66,8.18,9.18,steel)
    detail.box(x,4.19,2.85,.7,9.12,9.22,sill)
    m.box(x,4.19,2.64,.52,9.19,9.47,0x475e42)
    for(let j=0;j<8;j++){
      const u=x-1.18+.33*j,h=9.49+((j*7+i)%5)*.045
      const leaf=j%2?0x688152:0x5c7343
      detail.panel(u-.16,4.46,.32,9.37,h,leaf)
      detail.quad([u-.16,h,4.46],[u+.16,h,4.46],[u+.13,9.46,4.02],[u-.13,9.46,4.02],leaf)
      if(j%3!==0)detail.panel(u-.102,4.485,.19,h-.12,h+.018,i%2?0xc4616b:0xe1b7c1)
    }
  }
}
