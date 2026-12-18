import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {itisWorld,streetY} from './layout.js'
import {paving,windowBatch} from './halls.js'

/** Stand-alone public-deck art. No city terrain, production routes or
 * surrounding building masks are altered by constructing this mesh. */
export function buildItisInterchange(group:Group,high:boolean,paintPavement=true){
  const y=streetY,base=paintPavement?y:y-.35,red=0xb32c27,night=0x472321
  const b=new Batch(itisWorld),g=windowBatch()
  function canopy(a:number,e:number,z:number,r:number,k:1|-1){
    const h=y+2.84,n=high?16:9
    const p=(x:number,t:number):Point=>[x,h+.55*Math.sin(t),z+r*Math.cos(t)]
    for(let i=0;i<n;i++){
      const t=i*Math.PI/n,v=(i+1)*Math.PI/n
      g.add(p(a,t),p(e,t),p(e,v),p(a,v),0x83a4b9)
      for(let x=a+.12;x<e;x+=1.53){
        const u=p(x,t),w=p(x,v)
        b.quad([u[0]-.047,u[1],u[2]],[w[0]-.047,w[1],w[2]],[w[0]+.046,w[1],w[2]],[u[0]+.046,u[1],u[2]],red)
      }
    }
    for(const w of [-r,r])b.box((a+e)/2,h-.045,z+w,e-a,.102,.127,red)
    for(let x=a+.7;x<e-.39;x+=6.12){
      const u=z+k*(r-.06)
      b.box(x,base,u,.107,h-base,.118,red)
      b.box(x,y+1.84,u,.131,.59,.133,0xbc3027)
      for(let j=0;j<7;j++){
        const a=j*Math.PI/7,e=(j+1)*Math.PI/7
        const glow=(s:number,t:number):Point=>[x+.185*Math.sin(s)*Math.cos(t),h+.04+.185*Math.cos(s),z+.185*Math.sin(s)*Math.sin(t)]
        for(let i=0;i<8;i++){
          const t=i*Math.PI/4,f=(i+1)*Math.PI/4
          b.quad(glow(a,t),glow(a,f),glow(e,f),glow(e,t),0xfff8ec,[.79,.79,1,1])
        }
      }
      b.box(x,h-.16,z,.144,.137,r*2+.05,red)
      b.box(x,h-.22,z,.047,.03,r*1.48,0xffe6c6)
      const w=z-k*.52
      b.box(x+3.04,base,w,.71,y+.44-base,.315,night)
      b.box(x+3.04,y+.44,w,2.46,.065,.37,0xad8065)
    }
  }
  canopy(-102,-30.9,-4.99,1.11,1)
  canopy(-30.8,28.5,-5.7,1.17,1)
  canopy(-102,-31.2,23.28,1.1,-1)
  canopy(-30.8,29,22.75,1.07,-1)
  for(const [a,e,l,r] of [[-104,-68,-9.6,26],[-68,-29.68,-9.6,.64],[-68,-29.68,20.16,26],
    [-38.8,-29.63,.65,5.32],[-38.8,-29.7,14.943,20.16],[-29.68,4.43,-9.6,.422],
    [-29.68,4.43,20.11,26],[4.43,29,-9.6,26],[105.07,109.7,-2.36,5.08],[106.49,110.21,16.42,23.55],[-30.1,12.82,26,27.61]]){
    if(paintPavement)paving(b,y,a,e,l,r,0x97766a,high?.35:.7)
    else b.box((a+e)/2,base-.17,(l+r)/2,e-a,.17,r-l,0x97766a)
  }
  // Post-refit concrete plant beds and bike hoops under the red canopies.
  for(const z of [-8.28,26.8]){
    for(let x=-27.15;x<10;x+=12.33){
      b.box(x,base,z,5.84,y+.36-base,1.6,0xa9a197)
      b.box(x,y+.356,z,5.56,.022,1.32,0x41463a)
      for(let i=0;i<17;i++){
        const d=(i-8)*.322,t=z+.36*Math.sin(i*153)
        b.box(x+d,y+.378,t,.243,.12+.12*(i%3),.313,[0x777e47,0x646d3d,0x405e3c][i%3])
      }
    }
  }
  for(let i=0;i<12;i++){
    const x=-60.8+i*.87,z=25
    for(const j of [0,1])b.box(x,base,z+j*.47,.055,y+.72-base,.066,0x8e9798)
    b.box(x,y+.713,z+.233,.055,.055,.49,0x919999)
  }
  for(const [x,z] of [[-35,-7.4],[-34.9,24.83]]){
    b.box(x,base,z,.076,y+4.35-base,.072,0x51534d)
    b.box(x,y+3.89,z,.475,.58,.074,0xc62d21)
    for(const k of [-1,1]){
      const zz=z+k*.041
      const p=(d:number,h:number):Point=>[x+d,y+h,zz]
      for(const q of [-1,1]){
        b.quad(p(q*.144,3.966),p(q*.109,3.966),p(q*.109,4.362),p(q*.144,4.362),0xffffef)
        b.quad(p(q*.105,4.35),p(q*.149,4.35),p(0,4.073),p(0,4.19),0xffffef)
      }
    }
  }
  const opaque=b.finish(group),glass=g.finish(group)
  return ()=>{opaque();glass()}
}
