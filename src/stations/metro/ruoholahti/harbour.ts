import type {Batch,Point,stationFrame} from '../../parts/platforms/frame.js'

type Side=[number,number]
type Block=(x:number,z:number,radius:number)=>void
type Sign=(a:Point,b:Point,h:number,row:number)=>void
const pale=0xe5e5dc,navy=0x172b47,red=0xd82318,metal=0xa8afb1
const sides=[-1,1]
const aisle=4.83, throat=4.04

// Public plans show two narrow boarding galleries running past solid cores,
// not an open island. The offsets are visual fits; the railway, boarding edges
// and approach stay where the packed survey puts them.
export function* harbourPlatform(frame:ReturnType<typeof stationFrame>,landing:Point,
  solid:Batch,rock:Batch,block:Block,sign:Sign,high:boolean){
  const {length,half}=frame
  const [u,,v]=landing, front=u-2
  const west=u+.53,east=u+26
  const box=solid.box.bind(solid)
  // Follow the reference section all the way around the glass returns.
  function skin([a,z]:Side,[b,d]:Side,glass:boolean,start?:Side,end?:Side){
    function panel(y:number,h:number,c:number,lo:number,hi:number){
      solid.quad([a,y,z],[b,y,d],[b,h,d],[a,h,z],c,[lo,lo,hi,hi])
    }
    panel(0,.27,0x867b70,.62,.92)
    panel(.27,1.04,glass?0x3f5061:0xc2cdcc,.46,.88)
    panel(1.04,1.73,glass?0x3a4855:0xb5c6c7,.77,.94)
    panel(1.73,2.38,glass?0x344354:0xc4cccc,.97,1.06)
    panel(2.38,2.55,pale,.82,1)
    panel(2.55,2.76,red,.91,1.18)
    // The arch spring flares away from the crown of the wall, not a row
    // of free-standing piers. The same normal works around either return.
    const normal:Side=[0,Math.abs(z)>8?.54*Math.sign(z):0]
    const point=(x:number,v:number,t:number,[l,r]=normal):Point=>[x+l*t*t,2.76+t*2.85,v+r*t*t]
    for(let i=0;i<5;i++){
      const m=i/5,n=(i+1)/5
      rock.quad(point(a,z,m,start),point(b,d,m,end),point(b,d,n,end),point(a,z,n,start),
        0x73787b,[.51+m*.81,.51+m*.81,.51+n*.81,.51+n*.81],.3,.14,.14*i)
    }
  }
  function frameBar(x:number,z:number){
    box(x,.02,z,.078,2.355,.075,navy)
    if(high)for(const y of [.37,1.38,2.31])box(x,y,z,.086,.038,.087,metal)
  }
  function seat(x:number,z:number,s:number){
    for(const dx of [-1,0,1])block(x+dx,z+s*.34,.45)
    // Cantilevered bent plywood with the blue supports continuing up the wall.
    for(const dx of [-1.22,1.22]){
      box(x+dx,.28,z+s*.33,.079,.074,.63,navy)
      box(x+dx,.3,z+s*.12,.079,.77,.086,navy)
    }
    box(x,.355,z+s*.41,2.57,.065,.11,navy)
    const profile=[[.69,.404],[.65,.462],[.31,.445],[.23,.51],[.165,.93],[.115,.96]]
    for(let i=0;i<5;i++){
      const left=x+(i-2.5)*.51+.009,right=left+.492
      const f=([w,y]:number[],a:number):Point=>[a,y,z+s*w]
      for(let j=1;j<profile.length;j++){
        const a=profile[j-1],b=profile[j],l=j===2?1.18:.82
        solid.quad(f(a,left),f(a,right),f(b,right),f(b,left),0xf1c181,[l,l,l+.1,l+.1])
      }
      for(const y of [.608,.719,.83])box((left+right)/2,y,z+s*(.317-.158*y),.49,.008,.01,0x885631)
    }
  }
  for(const s of sides){
    yield
    const face=(x:number)=>s*(half(x)-aisle)
    for(const [a,b,x,k] of [[.14,west,west,1],[east,length-.14,east,-1]]){
      yield
      const bays=Math.round((b-a)/1.44)
      for(let i=0;i<bays;i++){
        const l=a+i*(b-a)/bays,r=l+(b-a)/bays
        skin([l,face(l)],[r,face(r)],false)
        frameBar(l,face(l))
        const liftLobby=s>0&&k>0&&l<6
        if(!liftLobby&&i%5===3&&i<bays-1)seat(l,face(l),s)
      }
      const outer=half(x)-aisle,inner=k>0?throat:outer-5.58
      const radius=(outer-inner)/2,mid=outer-radius
      const at=(t:number):Side=>[x+k*radius*Math.sin(t),s*(mid+radius*Math.cos(t))]
      const steps=high?18:10
      block(x,s*mid,radius)
      for(let j=0;j<steps;j++){
        const p=at(j*Math.PI/steps),q=at((j+1)*Math.PI/steps)
        const normal=(i:number):Side=>[.79*k*Math.sin(i*Math.PI/steps),.54*s*Math.cos(i*Math.PI/steps)]
        skin(p,q,true,normal(j),normal(j+1))
        if(!high||j%2===0)frameBar(...p)
      }
      const end=x+k*radius
      box(end-k*.12,2.529,s*mid,.31,.248,2.19,red)
      sign([end+k*.04,2.538,s*mid+k*1.08],[end+k*.04,2.538,s*mid-k*1.08],.235,0)
      // Fill the full core, including its corner. Keep the crown of the
      // return free of extra discs so the walk path follows the curve.
      for(let q=a;q<b+.5;q+=1.02){
        const z=half(q)-aisle
        if(k>0&&q>front-1)block(q,s*(throat+z)*.5,(z-throat)*.5)
        else block(q,s*(z-2.62),2.62)
      }
      if(k>0){
        skin([x,s*inner],[front,s*inner],false,[0,-.54*s],[0,0])
        skin([front,s*inner],[front,v+s*2.35],false)
        for(let q=front+.5;q<x;q+=.77)frameBar(q,s*inner)
      }else{
        skin([x,s*inner],[x,0],true,[0,-.54*s],[0,0])
        for(let q=.55;q<inner;q+=.77)frameBar(x,s*q)
      }
    }
    // Suspended perforated tray with deep blue curved ribs, above the walk
    // strip only. Nothing hangs in the train envelope.
    const n=Math.round(length/1.53)
    for(let i=0;i<n;i++){
      yield
      const l=i*length/n,r=(i+1)*length/n
      const p=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
      function strip(y:number,a:number,b:number,c:number,light:number,gap=.008){
        solid.quad(p(l+gap,y,a),p(r-gap,y,a),p(r-gap,y,b),p(l+gap,y,b),c,[light,light,light,light])
      }
      strip(3.926,1.42,3.54,0x474d4a,.76,0)
      strip(3.9,1.45,3.51,0xa2aba6,.94)
      strip(3.754,.51,.85,navy,1,0)
      strip(3.745,.553,.805,0xfffcf5,1.55)
      if(i%2===1){
        solid.quad(p(l,3.88,1.62),p(l+.245,3.88,1.62),p(l+.245,3.88,3.35),p(l,3.88,3.35),0xffffff,[1.6,1.6,1.6,1.6])
      }
      if((s>0?l:r)<west||l>east){
        const curve=(x:number,j:number):Point=>p(x,2.77+1.82*Math.sin(j*Math.PI/20),2.52+2.3*Math.cos(j*Math.PI/20))
        for(let j=0;j<10;j++){
          rock.quad(curve(l,j),curve(r,j),curve(r,j+1),curve(l,j+1),0x897f76,[.45,.45,.6,.6],.33,.092,j*.092)
          const rib=(x:number,t:number):Point=>{
            const [a,y,z]=curve(x,t)
            return [a,y-.032,z+s*.026]
          }
          solid.quad(rib(l,j),rib(l+.081,j),rib(l+.081,j+1),rib(l,j+1),navy)
        }
      }
    }
  }
  for(const [a,b] of [[.05,front-.32],[east,length-.05]]){
    yield
    const count=Math.ceil(b-a)
    for(let j=0;j<=count;j++)block(a+4+j*(b-a-8)/count,0,4)
    for(const s of sides)for(let j=0;j<=count;j++)block(a+1.6+j*(b-a-3.2)/count,s*3.2,1.63)
  }
  // Two-stage tiled plinth and stem under a square raft of downlights.
  const centre=u+13.3,N=high?56:28
  const rim=(i:number,y:number,r:number):Point=>[centre+r*Math.cos(i*2*Math.PI/N),y,r*Math.sin(i*2*Math.PI/N)]
  function drum(y:number,h:number,r:number,t:number,c:number){
    for(let i=0;i<N;i++){
      const lit=.8+.23*Math.cos(i*2*Math.PI/N)
      solid.quad(rim(i,y,r),rim(i+1,y,r),rim(i+1,h,t),rim(i,h,t),c,[lit*.78,lit*.77,lit,lit])
    }
  }
  for(const [y,h,r,t] of [[0,.39,1.34,.9],[.39,.76,.9,.19],[.76,1.98,.19,0]]){
    yield
    drum(y,y+.07,r,r,navy)
    drum(y+.07,h-.07,r,r,pale)
    drum(h-.07,h,r,r,navy)
    drum(h,h,r,t,pale)
    if(high)for(let i=0;i<N;i+=r<.3?6:1)
      solid.quad(rim(i,y+.071,r+.004),rim(i+.074,y+.071,r+.004),rim(i+.074,h-.073,r+.004),rim(i,h-.073,r+.004),0x6a6561)
  }
  block(centre,0,1.34)
  for(const [a,b] of [[-2,-2],[2,-2],[-2,2],[2,2]]){
    yield
    box(centre+a*.5,4.18,b*.5,.024,1.47,.024,navy)
    box(centre+a*.5,4.11,b*.5,1.985,.067,1.985,pale)
    for(const k of [.6,1.27]){
      yield
      box(centre+a*.5*k,3.98,b*.5*k,.161,.13,.161,navy)
      box(centre+a*.5*k,3.972,b*.5*k,.145,.012,.145,0xfffcfa)
    }
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    yield
    const x=centre+i*6.37,z=j*4.92
    if(i===0&&j===0)continue
    box(x,3.37,z,.022,2.17,.022,navy)
    box(x,3.16,z,.162,.22,.162,navy)
    solid.quad([x-.07,3.152,z-.07],[x+.07,3.152,z-.07],[x+.07,3.152,z+.07],[x-.07,3.152,z+.07],0xffffff)
  }
  // Stepped navy-on-white ceramic lintel; scaled to the existing shared mouth.
  const tile=.137
  for(let j=0;j<12;j++)for(let k=-22;k<=22;k++){
    yield
    const stripe=Math.floor(Math.abs(k)/4)*3
    const stair=j+stripe
    const c=(Math.abs(k)%4===0
      ?stair>6&&stair%6<5:stair>6&&stair%6<2)?0x131936:0xf2e5d1
    const a=front+.138,d=v+k*tile,r=tile*.485,y=3.59+tile*j
    solid.quad([a,y,d-r],[a,y,d+r],[a,y+tile*.97,d+r],[a,y+tile*.97,d-r],c)
  }
}
