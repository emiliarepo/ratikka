import type {Group} from 'three'
import {complete} from '../../../core/works.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {signSymbol} from '../../parts/platforms/wayfinding.js'
import {doors,itisWorld,streetY} from './layout.js'
import {streetPavers} from './street-proof.js'
import {paving,windowBatch,truss} from './halls.js'

function plantedTree(b:Batch,x:number,y:number,z:number,high:boolean){
  const n=high?28:12
  const p=(i:number,h:number,r:number):Point=>[x+Math.cos(i*2*Math.PI/n)*r,y+h,z+Math.sin(i*2*Math.PI/n)*r]
  for(let i=0;i<n;i++){
    const ring=(a:number,h:number,r:number,t:number,c:number)=>
      b.quad(p(i,a,r),p(i+1,a,r),p(i+1,h,t),p(i,h,t),c,[.64,.77,1.08,.96])
    ring(0,.15,1.08,.84,0xcac6bd)
    ring(.15,.43,.84,.68,0xdedbd4)
    ring(.43,.69,.68,.61,0xe3e1da)
    ring(.69,.69,.61,.48,0xf1eee6)
    ring(.69,.64,.48,.45,0x92877a)
    ring(.64,.64,.45,0,0x4d4438)
    ring(.64,2.4,.077,.045,0x76604a)
  }
  for(let i=0;i<11;i++){
    const t=i*2.39,h=y+1.49+i*.106,c=Math.cos(t),d=Math.sin(t)
    const a:Point=[x,y+1.27+i*.105,z],e:Point=[x+.74*c,h+.68,z+.74*d]
    truss(b,a,e,.023,0x6a5541)
    for(let j=0;j<(high?22:9);j++){
      const u=e[0]+.39*Math.cos(j*8.679),v=e[2]+.43*Math.sin(j*39.62)
      const w=e[1]+.31*Math.sin(j*78),r=.21+.08*Math.sin(j*1.41)
      b.quad([u-r*d,w,v+r*c],[u+r*c,w-.13,v+r*d],[u+r*d,w+.058,v-r*c],[u,w+r,v],
        [0x597543,0x778749,0x899957,0x557043][(i+j)%4],[.63,.37,1,1.22])
    }
  }
}

function terminalDetails(b:Batch,g:ReturnType<typeof windowBatch>,base:number,high:boolean){
  const steel=0x9ca5a3
  for(const z of [1.73,6.53,11.67,16.37])plantedTree(b,8.35,base,z,high)
  for(const z of [-5.35,23.91]){
    for(const x of [-43.23,-30.33,-18.48,4.52]){
      const rim=(i:number,r:number,h:number):Point=>[x+r*Math.cos(i*Math.PI/8),streetY+h,z+r*Math.sin(i*Math.PI/8)]
      for(let i=0;i<16;i++){
        b.quad(rim(i,.178,base-streetY),rim(i+1,.178,base-streetY),rim(i+1,.194,.94),rim(i,.194,.94),i%2?0x30383a:0x465152)
        b.quad(rim(i,.194,.94),rim(i+1,.194,.94),rim(i+1,.125,.96),rim(i,.125,.96),0x637073)
        b.quad(rim(i,.125,.91),rim(i+1,.125,.91),rim(i+1,0,.91),rim(i,0,.91),0x202323)
      }
    }
  }
  for(const x of [-91.36,-84.35]){
    const l=2.18,r=18.41,red=0xc12327,h=base+2.37
    for(const k of [-1,1]){
      const e=x+k*1.94
      g.add([x,h,l],[e,h+.14,l],[e,h+.14,r],[x,h,r],0x9eb7c0)
      b.box(e,h+.119,(l+r)/2,.086,.093,r-l,red)
    }
    for(let i=0;i<=6;i++){
      const z=l+i*(r-l)/6
      b.box(x,base,z,.086,2.403,.091,red)
      for(const k of [-1,1])truss(b,[x,h,z],[x+k*1.94,h+.14,z],.046,red)
    }
  }
  for(const x of [-99.27,-77.97])for(const z of [3.39,9.96,16.56])plantedTree(b,x,base,z,high)
  for(const x of [-92.31,-90.41,-85.3,-83.4,-69.32])for(let i=0;i<12;i++){
    const z=2.91+i*1.314
    for(const k of [-1,1]){
      b.box(x+k*.46,base,z,.049,.829,.047,steel)
      truss(b,[x+k*.46,base+.829,z],[x+k*.36,base+.929,z],.024,steel)
    }
    b.box(x,base+.905,z,.721,.048,.045,steel)
  }
  for(const x of [78.75,87.33,95.91,104.49]){
    const z=6.52
    b.box(x,base,z,2.33,.497,.97,0x967965)
    b.box(x,base+.497,z,2.19,.019,.84,0x4f4a36)
    for(let j=0;j<20;j++)b.box(x-1.11+j*.117,base+.061,z,.036,.441,.983,0x665342)
    for(let j=0;j<15;j++){
      const t=x-.95+j*.135,v=z+.218*Math.sin(13*j)
      b.quad([t-.093,base+.52,v],[t+.053,base+.52,v],[t+.16,base+.73,v+.12],[t-.111,base+.84,v+.135],
        j%2?0x5f7744:0x88985b,[.45,.29,1,1.14])
    }
    b.box(x-1.57,base,z,.118,4.13,.119,0x414446)
    b.box(x-1.57,base+4.13,z+.206,.308,.112,.652,0x393e42)
    b.box(x-1.57,base+4.113,z+.362,.243,.017,.302,0xfef1de)
  }
}

export function buildItisInterchange(...args:Parameters<typeof buildItisInterchangeSteps>){
  return complete(buildItisInterchangeSteps(...args))
}

// With onStreets, the map has the square and its bus lanes on the roof of the hall, and only what stands there is built.
export function* buildItisInterchangeSteps(group:Group,high:boolean,paintPavement=true,onStreets=false){
  const y=streetY,base=paintPavement||onStreets?y:y-.35,red=0xb32c27,night=0x472321
  const b=new Batch(itisWorld),g=windowBatch()
  const brick=paintPavement?null:streetPavers()
  const deck=brick?new Batch(itisWorld,brick,undefined,([x,,z])=>[x*.41,z*.41]):b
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
      b.box(x,base,z,.221,.067,.22,0x635455)
      b.box(x,h-.202,z,.225,.12,.224,0x81201c)
      b.box(x,h-.41,z,.074,.414,.075,night)
      b.box(x,h-.047,z,.257,.081,.217,0x442322)
      if(i in bays){
        stops.push({x,z,stand:bays[i]})
        b.box(x,y+2.271,z,.114,.374,1.854,0x303139)
        b.box(x,y+2.632,z,.142,.047,1.901,0x454947)
      }
      b.box(x,base,z,.143,h-base,.154,red)
      b.box(x,h-.03,z,.128,.187,.128,0x512221)
      b.box(x,y+1.84,z,.131,.59,.133,0xbc3027)
      for(let j=0;j<7;j++){
        const a=j*Math.PI/7,e=(j+1)*Math.PI/7
        const glow=(s:number,t:number):Point=>[x+.185*Math.sin(s)*Math.cos(t),h+.263+.185*Math.cos(s),z+.185*Math.sin(s)*Math.sin(t)]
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
  canopy(-103.04,28.43,-4.97,-5.88,1.04,1,{4:21,8:22,14:23,18:24})
  canopy(-102.93,29,23.645,22.87,1.06,-1,{2:11,7:12,15:13,20:18})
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
  if(!paintPavement&&!onStreets){
    const sill=(x:number,z:number):Point=>[x,base,z]
    for(const [a,e] of [[sill(105.39,-2.4),sill(105.39,4.96)],
      [sill(71.21,4.96),sill(105.39,4.96)],[sill(71.21,-2.4),sill(105.39,-2.4)]]){
      b.quad(a,e,[e[0],y,e[2]],[a[0],y,a[2]],0x625e58)
    }
  }
  const plaza=paintPavement?[[105.07,109.7,-2.36,5.08]]:[
    [50.7,71.21,-12.34,16.42],[71.21,105.07,-12.34,-2.36],[71.21,105.07,5,16.42],
    [105.07,128.8,-12.34,15.186],[105.07,114.45,15.186,16.42],
    [110.21,114.45,16.42,23.55],[-107.32,-104,-9.6,26],
  ]
  if(!onStreets)for(const [a,e,l,r] of [[-104,-68,-9.6,26],[-68,-29.68,-9.6,.64],[-68,-29.68,20.16,26],
    [-38.8,-29.63,.65,5.32],[-38.8,-29.7,14.943,20.16],[-29.68,4.43,-9.6,.422],
    [-29.68,4.43,20.11,26],[4.43,29,-9.6,26],...plaza,[106.49,110.21,16.42,23.55],[-30.1,12.82,26,27.61]]){
    if(paintPavement)paving(b,y,a,e,l,r,0x97766a,high?.35:.7)
    else {
      b.box((a+e)/2,base-.17,(l+r)/2,e-a,.17,r-l,0x79645b)
      const n=Math.ceil((e-a)/1.6),m=Math.ceil((r-l)/1.25)
      const point=(i:number,j:number):Point=>[a+(e-a)*i/n,base+.003,l+(r-l)*j/m]
      const light=([x,,z]:Point)=>{
        const shadow=a>50?z>4&&z<16?.67:.93:Math.abs(z-9.2)<13?.82:1
        return shadow*(.86+.17*Math.sin(x*5+z*2)**2+.13*Math.sin(x*.71-z*.48)**2)
      }
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){
        const q=[point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)] as const
        deck.quad(...q,a>50?0xa9a498:0xa48676,q.map(light))
      }
    }
  }
  if(!paintPavement&&!onStreets){
    const road=base-.147
    for(const [a,e,l,r] of [[-107.32,29,-23.9,-9.6],[-107.32,29,26,34],[29,50.7,-23.9,34]]){
      b.box((a+e)/2,road-.16,(l+r)/2,e-a,.16,r-l,0x645f5c)
      for(let x=a+2;x<e-2;x+=4.5)b.box(x,road+.004,(l+r)/2,1.98,.004,.119,0xdedbd0)
    }
    for(const z of [-9.58,25.98]){
      b.box(-39.16,road,z,136.32,.154,.139,0xc0b4a9)
      b.box(-39.16,road+.008,z+(z<0?-.44:.44),136.32,.006,.136,0xe4ddca)
    }
  }
  yield
  terminalDetails(b,g,base,high)
  yield
  for(const z of [-.24,20.78]){
    for(let x=-26.34;x<4;x+=6.74){
      b.box(x,base,z,6.73,y+.223-base,1.108,0xbfb9af)
      b.box(x,y+.22,z,6.57,.022,.92,0x41463a)
      for(let i=0;i<17;i++){
        const d=(i-8)*.322,t=z+.36*Math.sin(i*153)
        for(let j=0;j<(high?15:7);j++){
          const phase=i*77+j*1.42,c=Math.cos(phase),s=Math.sin(phase),w=x+d
          const a=y+.239,h=a+.101+.123*Math.cos(phase*4)**2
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
  for(const [x,z] of [[-31.12,-4.13],[-31.19,22.64]]){
    b.box(x,base,z,.076,y+3.954-base,.072,0x868379)
    b.box(x,y+3.91,z,.123,.064,.149,0x3f3c3b)
    b.box(x,y+3.96,z,.124,.836,.451,0xc62d21)
    for(const k of [-1,1]){
      const p=(d:number,h:number):Point=>[x+k*.064,y+h,z+d]
      for(const q of [-1,1]){
        b.quad(p(q*.184,4.242),p(q*.118,4.242),p(q*.118,4.694),p(q*.184,4.694),0xffffef)
        b.quad(p(q*.117,4.69),p(q*.159,4.69),p(0,4.362),p(0,4.486),0xffffef)
      }
    }
  }
  const opaque=yield* b.finishing(group),glass=g.finish(group),pavers=brick?yield* deck.finishing(group):undefined
  if(typeof document==='undefined')return ()=>{opaque();glass()}
  const map=batchArtwork(640,128*stops.length,c=>stops.forEach(({stand},i)=>{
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
  const labels=yield* names.finishing(group)
  return ()=>{opaque();glass();labels();map.dispose();pavers?.();brick?.dispose()}
}
