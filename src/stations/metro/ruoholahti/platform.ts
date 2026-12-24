import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {core,galleries} from './harbour-gallery.js'
import {harbourVault} from './harbour-vault.js'
import {foot,harbourFlight,harbourHallPoint,harbourTravel} from './street.js'
import {harbourLiftFlare} from './lifts.js'
import {square} from './harbour-square.js'

const navy=0x182c50,silver=0xb3b4b1,pale=0xe6e6db
type XY=[number,number]

export function* interior(room:PlatformInterior){
  const {frame:{length,world},solid,rock,block,sign,boards,high}=room
  const glazing=new Batch(world)
  const [u]=room.frame.local(foot),west=u+1.23,east=u+26
  const centre=u+12.86,axis=0
  const flare=harbourLiftFlare.map(([s,d])=>{
    const [x,,z]=room.frame.local(harbourHallPoint(s,d))
    return [x,z] as XY
  })
  const bay=room.opening?.[1]?flare[1][0]:0
  const gallery=yield* galleries(room,west,east,bay)
  const paving=yield* square(room,centre,axis,bay)
  const vault=yield* harbourVault(room,centre,west,east,bay)
  const box=solid.box.bind(solid)
  function cladding(a:XY,b:XY,normal:XY,next=normal,lit=false){
    const p=(u:XY,y:number):Point=>[u[0],y,u[1]]
    const band=(y:number,h:number,c:number,l=1,r=1)=>solid.quad(p(a,y),p(b,y),p(b,h),p(a,h),c,[l,l,r,r])
    if(lit){
      const onLeft=a[0]<centre&&a[1]>0
      const rear=(q:XY,n:XY,y:number,r:number):Point=>[q[0]-n[0]*r,y,q[1]-n[1]*r]
      const reveal=(y:number,r:number,h:number,t:number,tint:number,l:number,v:number)=>
        solid.quad(rear(a,normal,y,r),rear(b,next,y,r),rear(b,next,h,t),rear(a,normal,h,t),tint,[l,l,v,v])
      reveal(.01,0,.01,.58,0x514f4d,.62,.34)
      reveal(.01,.58,.23,.58,0x141823,.42,.71)
      reveal(.23,.58,.23,.65,0x9f9e99,.63,.89)
      reveal(.23,.65,.36,.65,0x67696e,.34,.82)
      const glint=(q:XY,n:XY)=>.45+.49*Math.cos(q[0]*2+q[1]*.3)**8+.66*n[0]**6
      const u=glint(a,normal),v=glint(b,next)
      for(const [low,top,l,r] of [[.36,1.08,.32,.76],[1.08,1.86,.76,1.04],[1.86,2.29,1.04,1.76]]){
        const tint=onLeft?0xc1bdba:0x5c5e65
        rock.quad(rear(a,normal,low,.65),rear(b,next,low,.65),rear(b,next,top,.65),rear(a,normal,top,.65),
          tint,[u*l,v*l,v*r,u*r],.36,(top-low)*.68,low*.68)
      }
      reveal(2.29,.65,2.31,0,0xfffcdd,onLeft?1.44:.58,.97)
      for(const [y,h,tint] of [[.01,.31,0x242b3d],[.31,.86,0x636e76],[.86,1.56,0x9ba6af],[1.56,2.31,0xa7c3c0]])
        glazing.quad(p(a,y),p(b,y),p(b,h),p(a,h),tint,[.63*u,.63*v,v,u])
      if(high){
        const h=1.39+.22*normal[0]
        const z=1.39+.22*next[0]
        glazing.quad(p(a,h),p(b,z),p(b,z+.028),p(a,h+.028),0xfff8e6,[u,v,v,u])
      }
    }else{
      band(0,.263,0xb0a79e,.45,.89)
      band(.263,.304,0x454954,.63,.94)
      const specular=.09*Math.cos(a[0]*1.49+a[1])**4
      for(const [y,h,color] of [[.304,.79,0xc0caca],[.79,1.22,0xa1b3b0],[1.22,1.77,0xb5c4ba],[1.77,2.31,0xd6dfda]])
        band(y,h,color,.47+.17*y+specular,.48+.17*h+specular)
    }
    band(2.31,2.335,0x7e8184,.82,1.02)
    band(2.335,2.54,bandWhite)
    band(2.54,2.77,bandRed)
    vault.spring(a,b,normal,next)
  }
  function mullion([x,z]:XY){
    box(x,.008,z,.043,2.308,.046,navy)
    if(high)for(const y of [.29,1.07,2.26])box(x,y,z,.062,.032,.069,silver)
  }
  function bench(x:number,s:number){
    const along=(u:number,d:number,h:number):Point=>[x+u,h,s*(core+d)]
    for(const d of [-1.17,0,1.17]){
      block(x+d,s*(core+.347),.4)
      box(x+d,.28,s*(core+.302),.075,.088,.62,navy)
      box(x+d,.31,s*(core+.074),.06,.71,.07,navy)
    }
    box(x,.35,s*(core+.42),2.64,.061,.14,navy)
    const profile=[[.682,.365],[.681,.412],[.638,.456],[.426,.431],[.325,.442],[.264,.471],[.214,.518],[.14,.886],[.105,.919],[.071,.927]]
    const bin=x+1.94
    block(bin,s*(core+.162),.184)
    for(let i=0;i<14;i++){
      const rim=(j:number,y:number,r:number):Point=>[bin+r*Math.sin(j*Math.PI/7),y,s*(core+.163+r*Math.cos(j*Math.PI/7))]
      const lit=.75+.52*Math.cos(i*.89)**4
      solid.quad(rim(i,.426,.131),rim(i+1,.426,.131),rim(i+1,.824,.172),rim(i,.824,.172),silver,[.41,.4,lit,lit])
      solid.quad(rim(i,.824,.172),rim(i+1,.824,.172),rim(i+1,.824,.151),rim(i,.824,.151),pale)
      solid.quad(rim(i,.824,.151),rim(i+1,.824,.151),rim(i,.824,0),rim(i,.824,0),0x212327)
    }
    for(let i=-2;i<=2;i++){
      const a=i*.53-.25,b=a+.501
      for(let j=1;j<profile.length;j++){
        const [u,h]=profile[j-1],[v,t]=profile[j],l=j===3?1.12:j===1?.43:.86
        solid.quad(along(a,u,h),along(b,u,h),along(b,v,t),along(a,v,t),0xeac47b,[l,l,l+.1,l+.1])
        if(high)for(const d of [a,b])
          solid.quad(along(d,u,h),along(d,u-.014,h-.014),along(d,v-.014,t-.014),along(d,v,t),0x92633d)
      }
      for(const y of [.615,.731,.84])box(x+i*.53,y,s*(core+.332-.215*y),.5,.008,.01,0x8e613b)
    }
  }
  for(const s of [-1,1]){
    yield
    // Rock fills the narrow slot between the escalator mouth and the rounded wall.
    const [x,,z]=room.frame.local(harbourFlight(harbourTravel+1.2,s<0?-3.77:2.12))
    rock.quad([x,0,z],[west+.02,0,s*2.99],[west+.02,6.7,s*2.99],[x,6.7,z],0x5c5e65,[.4,.4,.5,.5],.1,2)
    let startX=0
    if(s>0&&bay){
      const [[x,z],[end]]=flare
      startX=end
      const corner:XY=[end,core]
      cladding([0,core],[0,z],[1,0])
      cladding([0,z],[x,z],[0,1])
      for(let j=0;j<5;j++)mullion([0,z+j*(core-z)/5])
      for(let j=1;j<=4;j++)mullion([j*1.12,z])
      cladding([x,z],corner,[-.79,.61],[0,1])
      mullion([x,z])
      // Rock starts behind both lobby walls.
      for(let q=0;q<x;q+=.5)block(q,z-.5,.5)
      const run=Math.hypot(end-x,core-z),back:XY=[(core-z)/run*.5,(x-end)/run*.5]
      for(let q=0;q<run;q+=.5)block(x+(end-x)*q/run+back[0],z+(core-z)*q/run+back[1],.5)
      for(let j=1;j<6;j++)mullion([x+(end-x)*j/6,z+(core-z)*j/6])
      const p=(u:number,d:number):Point=>[u,4.12,d]
      solid.quad([0,2.77,z],[0,2.77,core],p(0,core),p(0,z),0x363834)
      solid.quad(p(0,z),p(x,z),p(end,core+.3),p(0,core+.3),0x33363c)
      for(let i=0;i<16;i++){
        const d=z+(core-z)*i/16,span=x+(end-x)*i/16
        box(span/2,4.092,d,span,.026,.027,0x15181c)
      }
      for(let j=0;j<7;j++){
        const a=x*j/6
        box(a,4.087,(core+z)/2,.035,.032,core-z,0x7d7e82)
      }
      for(const d of [z+1,z+3.63])for(let i=0;i<6;i++){
        const a=i*x/6,b=a+x/6-.06
        box((a+b)/2,4.063,d,b-a,.06,.24,navy)
        for(const v of [-.055,.055])solid.quad([a,4.054,d+v-.038],[b,4.054,d+v-.038],
          [b,4.054,d+v+.038],[a,4.054,d+v+.038],0xfffdf7,[1.32,1.32,1.32,1.32])
      }
    }
    for(const [a,b,base,k] of [[startX,west,west,1],[east,length,east,-1]]){
      yield
      const n=Math.ceil((b-a)/1.31),pitch=(b-a)/n
      for(let i=0;i<n;i++){
        const start:XY=[a+i*pitch,s*core],end:XY=[a+(i+1)*pitch,s*core]
        cladding(start,end,[0,s])
        mullion(start)
        if(i%8===5&&i<n-1&&start[0]>13)bench(start[0],s)
        if(i%14===9){
          const x=start[0]+pitch*.5,z=s*(core+.067)
          box(x,.72,z,3.12,1.49,.082,0x353c44)
          box(x,.768,z+.047*s,3.04,1.391,.022,pale)
          sign([x-1.42*s,1.24,z+.062*s],[x+1.42*s,1.24,z+.062*s],.46,boards.diagram)
          sign([x-1.43*s,1.83,z+.062*s],[x+1.43*s,1.83,z+.062*s],.263,0)
        }
      }
      const inner=k>0?s*2.99:s*3.89
      const r=(core-inner*s)/2,mid=s*(core-r),count=2*Math.ceil(Math.PI*r/(high?.47:.81)/2)
      const normal=(i:number):XY=>[k*Math.sin(i*Math.PI/count),s*Math.cos(i*Math.PI/count)]
      const at=(i:number):XY=>[base+normal(i)[0]*r,mid+normal(i)[1]*r]
      for(let i=0;i<count;i++){
        cladding(at(i),at(i+1),normal(i),normal(i+1),true)
        if(!high||i%2===0)mullion(at(i))
      }
      if(k>0&&s>0)for(let i=0;i<4;i++){
        const theta=(i+.5)*Math.PI/4,d=r-.38
        gallery.exhibit(base+d*Math.sin(theta),mid+d*Math.cos(theta),theta,i)
      }
      // Behind the glass, the recess ends where the straight wall begins.
      for(const i of [0,count]){
        const [x,z]=at(i),[,n]=normal(i)
        rock.quad([x,.01,z],[x,.01,z-n*.65],[x,2.31,z-n*.65],[x,2.31,z],0x5c5e65,[.4,.3,.6,.8],.2,.7)
      }
      mullion(at(count))
      block(base,mid,r)
      const steps=Math.max(2,Math.round(count/(Math.PI*r)))
      const row=k>0?s>0?boards.right:boards.left:s>0?boards.eastbound:boards.westbound
      for(const [line,h] of [[0,2.54],[row,2.31]]){
        const edge=Array.from({length:steps*2+1},(_,i):Point=>{
          const [dx,dz]=normal(count/2+k*s*(i-steps))
          return [base+dx*(r+.013),h,mid+dz*(r+.013)]
        })
        boards.strip(edge,.23,line)
      }
      if(k<0){
        const face=base-1.18
        const flank:XY=[face,inner]
        cladding(at(count),flank,[0,-s],[-1,-s])
        for(let i=0;i<5;i++){
          const a:XY=[face,inner*(1-i/5)],b:XY=[face,inner*(1-(i+1)/5)]
          cladding(a,b,i===0?[-1,-s]:[-1,0],[-1,0])
          mullion(a)
        }
        block(face+.64,inner/2,.67)
        block(face+.64,inner*.83,.67)
        block(face+.64,inner*.14,.67)
        box(face-.06,.72,inner*.48,.12,1.62,3.02,navy)
        box(face-.137,.78,inner*.48,.061,1.486,2.96,pale)
        sign([face-.172,1.13,inner*.48-1.43],[face-.172,1.13,inner*.48+1.43],.48,boards.diagram)
        sign([face-.172,1.83,inner*.48-1.43],[face-.172,1.83,inner*.48+1.43],.338,s>0?boards.eastbound:boards.westbound)
      }
      for(let i=0;i<=Math.ceil((b-a-4)/.94);i++){
        const x=Math.min(b-2,a+2+i*.94)
        block(x,s*2.28,2.33)
        block(x,s*6.86,2.32)
      }
      for(let j=.41;j<core;j+=.77){
        block(base-k*.46,s*j,.46)
        if(k<0)block(base-k*1.25,s*j,.83)
      }
    }
  }
  const ceiling=yield* vault.finishing(),glass=yield* glazing.finishing(room.group,.28),cases=yield* gallery.finishing()
  return ()=>{ceiling();cases();paving();glass()}
}
