import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {signSymbol} from '../stations/wayfinding.js'
import {doors,itisWorld,streetY} from './layout.js'
import {paving,windowBatch,truss} from './halls.js'

/** Stand-alone public-deck art. No city terrain, production routes or
 * surrounding building masks are altered by constructing this mesh. */
export function buildItisInterchange(group:Group,high:boolean,paintPavement=true){
  const y=streetY,base=paintPavement?y:y-.35,red=0xb32c27,night=0x472321
  const b=new Batch(itisWorld),g=windowBatch()
  const stops:{x:number;z:number;stand:number}[]=[]
  function canopy(a:number,e:number,start:number,end:number,r:number,k:1|-1,bays:Record<number,number>){
    const centre=(x:number)=>start+(end-start)*(x-a)/(e-a)
    const h=y+2.84,n=high?16:9
    const p=(x:number,t:number):Point=>[x,h+.823*Math.sin(t),centre(x)+r*Math.cos(t)]
    for(let i=0;i<n;i++){
      const t=i*Math.PI/n,v=(i+1)*Math.PI/n
      g.add(p(a,t),p(e,t),p(e,v),p(a,v),0x83a4b9)
      for(let x=a+.12;x<e;x+=1.53){
        const u=p(x,t),w=p(x,v)
        b.quad([u[0]-.047,u[1],u[2]],[w[0]-.047,w[1],w[2]],[w[0]+.046,w[1],w[2]],[u[0]+.046,u[1],u[2]],red)
      }
    }
    for(const w of [-r,r])truss(b,[a,h,start+w],[e,h,end+w],.064,red)
    for(let x=a+2.69,i=0;x<e-.39;x+=6.12,i++){
      const z=centre(x)
      b.box(x,base,z,.241,y+.21-base,.236,0x806253)
      b.box(x,h-.41,z,.074,.414,.075,night)
      b.box(x,h-.047,z,.257,.081,.217,0x442322)
      if(i in bays){
        stops.push({x,z,stand:bays[i]})
        b.box(x,y+2.271,z,.114,.374,1.854,0x303139)
        b.box(x,y+2.632,z,.142,.047,1.901,0x454947)
      }
      b.box(x,base,z,.107,h-base,.118,red)
      b.box(x,y+1.84,z,.131,.59,.133,0xbc3027)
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
      if(i%3!==1||x+4.4>e||Math.abs(x+3.04-(k>0?doors.A:doors.B).at[0])<3)continue
      const w=z-k*.68
      for(const j of [-1,1]){
        b.box(x+3.04+j*1.21,base,w,.056,y+.44-base,.431,red)
        b.box(x+3.04+j*.36,y+.482,w,.061,.025,.366,0xd1c2b9)
      }
      b.box(x+3.04,y+.44,w,2.476,.043,.431,red)
      b.box(x+3.04,y+.389,w,2.36,.051,.365,night)
      if(high)for(let m=0;m<34;m++)for(let n=0;n<5;n++){
        const d=x+1.919+m*.067,p=w-.15+n*.07,t=y+.486
        b.quad([d,t,p],[d+.027,t,p],[d+.027,t,p+.024],[d,t,p+.024],0x592c2a)
      }
    }
  }
  canopy(-103.04,28.43,-4.97,-5.88,1.04,1,{4:21,8:22,13:23,17:24})
  canopy(-102.93,29,23.645,22.87,1.06,-1,{3:11,8:12,15:13,20:18})
  for(const [a,e,l,r] of [[-4.49,5.34,-37.48,-30.87],[14.943,22.24,-36.85,-30.92]]){
    const h=y+3.087,width=(r-l)/3
    for(let n=0;n<3;n++){
      const axis=l+(n+.5)*width
      const arc=(t:number,z:number):Point=>[axis+width*.5*Math.cos(t),h+.822*Math.sin(t),z]
      for(let i=0;i<14;i++){
        const u=Math.PI*i/14,v=Math.PI*(i+1)/14
        g.add(arc(u,a),arc(v,a),arc(v,e),arc(u,e),0x92adbd)
        for(let j=0;j<=5;j++){
          const z=a+(e-a)*j/5
          b.quad(arc(u,z-.046),arc(v,z-.046),arc(v,z+.046),arc(u,z+.046),red)
        }
      }
    }
    for(let n=0;n<4;n++){
      const u=l+width*n
      b.box(u,h-.076,(a+e)/2,.083,.105,e-a,red)
      if(n===0||n===3)for(const z of [a,e])b.box(u,base,z,.083,h-base,.099,red)
    }
  }
  if(!paintPavement){
    const sill=(x:number,z:number):Point=>[x,base,z]
    for(const [a,e] of [[sill(105.39,-2.4),sill(105.39,4.96)],
      [sill(71.21,4.96),sill(105.39,4.96)],[sill(71.21,-2.4),sill(105.39,-2.4)]]){
      b.quad(a,e,[e[0],y,e[2]],[a[0],y,a[2]],0x625e58)
    }
  }
  const plaza=paintPavement?[[105.07,109.7,-2.36,5.08]]:[
    [71.21,105.07,-7.95,-2.36],[71.21,105.07,5,16.42],
    [105.07,114.21,-7.95,15.186],[105.07,110.21,15.186,16.42],
  ]
  for(const [a,e,l,r] of [[-104,-68,-9.6,26],[-68,-29.68,-9.6,.64],[-68,-29.68,20.16,26],
    [-38.8,-29.63,.65,5.32],[-38.8,-29.7,14.943,20.16],[-29.68,4.43,-9.6,.422],
    [-29.68,4.43,20.11,26],[4.43,29,-9.6,26],...plaza,[106.49,110.21,16.42,23.55],[-30.1,12.82,26,27.61]]){
    if(paintPavement)paving(b,y,a,e,l,r,0x97766a,high?.35:.7)
    else {
      b.box((a+e)/2,base-.17,(l+r)/2,e-a,.17,r-l,0x79645b)
      paving(b,base+.003,a,e,l,r,a>70?0x8b857f:0x98786e,high?.43:.71,
        (x,z)=>.73+.16*Math.sin(x*5+z*2)**2+.22*Math.sin(x*.71-z*.48)**2)
    }
  }
  // Post-refit concrete plant beds and bike hoops under the red canopies.
  for(const z of [-8.28,26.8]){
    for(let x=-27.15;x<10;x+=12.33){
      b.box(x,base,z,5.84,y+.36-base,1.6,0xa9a197)
      b.box(x,y+.356,z,5.56,.022,1.32,0x41463a)
      for(let i=0;i<17;i++){
        const d=(i-8)*.322,t=z+.36*Math.sin(i*153)
        for(let j=0;j<(high?15:7);j++){
          const phase=i*77+j*1.42,c=Math.cos(phase),s=Math.sin(phase),w=x+d
          const a=y+.378,h=a+.154+.24*Math.cos(phase*4)**2
          b.quad([w-.066*s,a,t+.066*c],[w+.066*s,a,t-.066*c],
            [w+.23*c+.05*s,h,t+.23*s-.05*c],[w+.25*c-.065*s,h+.064,t+.25*s+.065*c],
            [0x93995b,0x758148,0x526945,0x6a764a][j%4],[.23,.38,.96,1.16])
        }
      }
    }
  }
  for(let i=0;i<12;i++){
    const x=-60.8+i*.87,z=25
    for(const j of [0,1])b.box(x,base,z+j*.47,.055,y+.72-base,.066,0x8e9798)
    b.box(x,y+.713,z+.233,.055,.055,.49,0x919999)
  }
  for(const [x,z] of [[-36.48,-7.4],[-36.49,24.83]]){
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
  if(typeof document==='undefined')return ()=>{opaque();glass()}
  const map=paint(640,128*stops.length,c=>stops.forEach(({stand},i)=>{
    const t=i*128
    c.fillStyle='#fffcf1';c.fillRect(0,t,640,128)
    c.fillStyle='#143755';c.font='bold 43px Arial';c.fillText('Itäkeskus',12,t+55)
    c.font='33px Arial';c.fillText('Östra centrum',12,t+99)
    signSymbol(c,'bus',366,t,127,128)
    c.fillStyle='#174484';c.fillRect(496,t,144,128)
    c.fillStyle='white';c.font='bold 91px Arial';c.fillText(String(stand),516,t+96)
  }))
  const names=new Batch(itisWorld,map)
  for(const [i,{x,z}] of stops.entries())for(const k of [-1,1]){
    const u=x-.066*k,a=z-.909*k,e=z+.909*k,h=y+2.285
    names.quad([u,h,a],[u,h,e],[u,h+.344,e],[u,h+.344,a],0xffffff,undefined,1,.97/stops.length,
      1-(i+.985)/stops.length)
  }
  const labels=names.finish(group)
  return ()=>{opaque();glass();labels();map.dispose()}
}
