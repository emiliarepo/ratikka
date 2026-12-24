import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {paint,signPanels,terrazzo,polished} from '../../parts/platforms/finishes.js'
import {stationName} from '../../parts/platforms/wayfinding.js'
import {contactShadows} from '../kamppi/materials.js'
import {add,dist,dot,mix,normal,point,section as rim,sub,unit} from '../../parts/access/passage.js'
import {Group} from 'three'
import {Batch,stationFrame,stationRoom,type Point,type Station} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

export const longTop=[804.85,-1992.72] as const
export const bankLanes=[-1,-1,1] as const
export const bankHalf=2.40,lobbyWidth=4.42
const perimeter=[
  [729.7,-6,-1805.5709],[786.9209,-6,-1911.0496],[750.9038,-6,-1929.88],[694.2217,-6,-1824.1108]
] as const
const width=lobbyWidth, head=3.46, radius=.29
type XZ=readonly [number,number]
type Band={a:XZ;left:XZ;right:XZ}
type Floor=readonly [XZ,XZ,XZ,XZ]
const side=(a:XZ,b:XZ,x:number,z:number)=>(b[0]-a[0])*(z-a[1])-(b[1]-a[1])*(x-a[0])
function interior(poly:Floor,x:number,z:number,pad:number){
  return poly.every((a,i)=>{
    const b=poly[(i+1)%poly.length]
    return side(a,b,x,z)>=pad*Math.hypot(b[0]-a[0],b[1]-a[1])-1e-7
  })
}
function span(a:Band,b:Band):Floor{
  const p:Floor=[a.left,a.right,b.right,b.left]
  return side(p[0],p[1],(a.a[0]+b.a[0])/2,(a.a[1]+b.a[1])/2)>0?p:[p[3],p[2],p[1],p[0]]
}
const issued=new WeakMap<object,Station>()

export function warningStuds(group:Group,y:number){
  const map=typeof document==='undefined'?undefined:paint(256,128,c=>{
    for(let i=32;i<256;i+=64)for(let j=32;j<128;j+=64){
      for(const [h,r,colour] of [[3,21,'#514c48'],[0,19,'#ebdfcc'],[1,16,'#bbb8ad']] as const){
        c.fillStyle=colour
        c.beginPath()
        c.arc(i,j+h,r,0,Math.PI*2)
        c.fill()
      }
    }
  })
  const studs=new Batch(p=>p,map)
  return {lay(a:XZ,b:XZ,start:number,rows:number){
    const n=normal(unit(a,b)),end=start+.072*rows,p=(u:XZ,t:number)=>point(add(u,n,t),y)
    studs.quad(p(a,start),p(b,start),p(b,end),p(a,end),0xeeeeec,undefined,Math.round(dist(a,b)/.081)/4,rows/2)
  },finish(){
    const dispose=map?studs.finish(group,.91):undefined
    return ()=>{dispose?.();map?.dispose()}
  }}
}

export function stationBins(group:Group,y:number,a:XZ,b:XZ,t:number){
  const edge=unit(a,b),out=normal(edge),corner=add(mix(a,b,t),out,-.36)
  const sort=new Batch(([d,h,v])=>point(add(add(corner,edge,d),out,v),y+h)),shade=contactShadows(p=>p)
  for(const x of [-.314,.314]){
    const cap=(i:number,v:number)=>[x+.299*Math.cos(i*Math.PI/14),1.01+.275*Math.sin(i*Math.PI/14),v] as Point
    sort.box(x,.005,0,.556,.086,.525,0x202633)
    sort.box(x,.091,0,.598,.92,.544,0xdddcd5)
    for(let i=0;i<14;i++){
      sort.quad(cap(i,-.272),cap(i+1,-.272),cap(i+1,.272),cap(i,.272),0xbdb9ac)
      for(const v of [-.272,.272])sort.quad(cap(i,v),cap(i+1,v),[x,1.009,v],[x,1.009,v],0xd1cdc0)
    }
    sort.box(x,.95,-.283,.47,.108,.028,0x202633)
    for(const dir of [-1,1]){
      const at=(d:number,h:number)=>[x+.30*dir,h,d] as Point
      sort.quad(at(-.234,.137),at(.234,.137),at(.234,.891),at(-.234,.891),0xd7d5cb,[.43,.57,.88,.86])
      sort.quad(at(-.21,.713),at(.21,.713),at(.21,.738),at(-.21,.738),0x474440)
    }
    for(const v of [.596,.643,.69,.737])sort.box(x,v,-.283,v===.596?.28:.455,.019,.021,0x4c4946)
    for(let i=0;i<3;i++){
      const angle=i*2*Math.PI/3
      const mark=(d:number,r:number)=>[x+d*Math.cos(angle)+r*Math.sin(angle),.355+r*Math.cos(angle)-d*Math.sin(angle),-.283] as Point
      const tint=i===1?0xcd7f40:0x397d5c
      sort.quad(mark(-.087,.052),mark(.047,.052),mark(.047,.102),mark(-.062,.102),tint)
      sort.quad(mark(.026,.036),mark(.094,.082),mark(.026,.124),mark(.026,.036),tint)
    }
    const [u,v]=add(corner,edge,x)
    shade.shadow(u,v,y+.011,.94,.71)
  }
  const solid=sort.finish(group),shadow=shade.finish(group)
  return {blocked(p:XZ){
    const d=sub(p,corner)
    return Math.hypot(Math.max(0,Math.abs(dot(d,edge))-.613),Math.max(0,Math.abs(dot(d,out))-.272))<radius
  },dispose(){solid();shadow()}}
}

export function bankPosts(art:Batch,comb:XZ,axis:XZ,y:number){
  const posts=[-bankHalf,-bankHalf/3,bankHalf/3,bankHalf].map(v=>add(add(comb,axis,.32),normal(axis),v))
  for(const [i,[x,z]] of posts.entries()){
    if(i>0&&i<posts.length-1){
      const offset=normal(axis)
      const curve=(a:number,l:number)=>point(add(add([x,z],axis,-.51+.28*Math.sin(a)),offset,l),y+.63+.277*Math.cos(a))
      for(let j=0;j<20;j++){
        const a=j*Math.PI/20,b=(j+1)*Math.PI/20
        const gloss=(t:number)=>.22+.16*Math.cos(t*7)+1.4*Math.cos(3*t-.58)**12
        for(const [l,r,c] of [[-.105,-.099,0x444543],[-.099,.099,0xdedbcf],[.099,.105,0x444543]])
          art.quad(curve(a,l),curve(a,r),curve(b,r),curve(b,l),c,[gloss(a),gloss(a),gloss(b),gloss(b)])
      }
    }
    const p=(a:number,h:number,r:number):Point=>[x+Math.sin(a)*r,y+h,z+Math.cos(a)*r]
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7,b=(i+1)*Math.PI/7
      const gloss=(u:number)=>.38+.32*Math.cos(u*2)+1.24*Math.cos(u*4)**12
      for(const [r,lo,hi,c] of [[.094,0,.033,0x939597],[.046,.033,1.08,0xcac9c2],[.061,1.08,1.177,0x473e38]])
        art.quad(p(a,lo,r),p(b,lo,r),p(b,hi,r),p(a,hi,r),c,[.63*gloss(a),.63*gloss(b),gloss(b),gloss(a)])
      art.quad(p(a,1.177,0),p(a,1.177,.061),p(b,1.177,.061),p(a,1.177,0),0xc4c5c6)
    }
    art.box(x,y+.62,z,.086,.32,.086,0x225d92)
    art.box(x,y+1.103,z,.102,.049,.103,0xff522b)
    for(const dy of [.67,.78,.89])art.box(x,y+dy,z,.088,.038,.088,0xfffdf6)
  }
  return (p:XZ)=>posts.some(q=>dist(p,q)<radius+.035)
}

export function createSornainenNorthApron(station:Station){
  if(station.id!=='1000106'||station.platform.length!==perimeter.length||station.platform.some((p,i)=>
    p.length!==3||p.some((a,k)=>a!==perimeter[i][k])))return
  const {world,local,length,half}=stationRoom(station).frame,y=station.platform[0][1]
  const section=(u:number,v:number):XZ=>{const [x,,z]=world([u,0,v]);return [x,z]}
  const comb=section(length+10.2,0),axis=unit(longTop,comb)
  const [left,right]=rim(comb,axis,bankHalf)
  const apron=rim(comb,axis,lobbyWidth)
  const lip=(u:number,w=width):Band=>({a:section(u,0),left:section(u,-w),right:section(u,w)})
  const sill:Band={a:comb,left:apron[0],right:apron[1]},mouth=lip(length)
  const inset=(t:number,d:number):Band=>{
    const a=mix(sill.left,mouth.left,t),b=mix(sill.right,mouth.right,t),across=unit(a,b)
    return {a:mix(a,b,.5),left:add(a,across,d),right:add(b,across,-d)}
  }
  const bands=[sill,inset(.16,0),inset(.42,.85),inset(.73,.85),mouth]
  const overlap=stationFrame(station).length-.74
  const rimGuard=(u:number)=>lip(u,half(u)-.45)
  const deck=span(rimGuard(length-.55),rimGuard(overlap))
  const rows=bands.slice(1).map((b,i)=>span(bands[i],b))
  const support=[...rows,span(mouth,lip(length-.55-radius))]
  if(support.some(p=>p.some((a,i)=>side(a,p[(i+1)%4],...p[(i+2)%4])<=1e-6)))return
  const raw=(x:number,z:number)=>support.some(p=>interior(p,x,z,0))
  const between=(end:Band,x:number,z:number,pad=0)=>{
    const dx=end.right[0]-end.left[0],dz=end.right[1]-end.left[1],w=Math.hypot(dx,dz)
    const v=((x-end.left[0])*dx+(z-end.left[1])*dz)/w
    return v>=pad&&v<=w-pad
  }
  const acrossEnd=(end:Band,mid:XZ,x:number,z:number)=>{
    const a=side(end.left,end.right,x,z),b=side(end.left,end.right,mid[0],mid[1])
    return a*b<=0&&between(end,x,z)&&
      Math.abs(a)/Math.hypot(end.right[0]-end.left[0],end.right[1]-end.left[1])<=radius+.002
  }
  const spokes=[[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],
      [-radius*.707,radius*.707],[radius*.707,-radius*.707],[-radius*.707,-radius*.707]] as const
  const group=new Group()
  group.name='Sörnäinen · escalator landing'
  const art=new Batch(p=>p),atPost=bankPosts(art,comb,axis,y)
  const binRadius=.154
  const bins=[-1,1].map(side=>add(add(comb,axis,1.1),normal(axis),side*(width-.231)))
  for(const [x,z] of bins){
    const p=(j:number,h:number,r=binRadius):Point=>[x+Math.sin(j*Math.PI/8)*r,y+h,z+Math.cos(j*Math.PI/8)*r]
    for(let i=0;i<16;i++){
      const gloss=(j:number)=>.31+1.04*Math.sin(j*Math.PI/4)**6
      const a=gloss(i),b=gloss(i+1)
      art.quad(p(i,0),p(i+1,0),p(i+1,.612),p(i,.612),0xa2a19a,[a*.46,b*.46,b,a])
      art.quad(p(i,.612),p(i+1,.612),p(i+1,.647,.166),p(i,.647,.166),0x494442)
      art.quad(p(i,.647,.166),p(i+1,.647,.166),p(i+1,.647,.12),p(i,.647,.12),0xddddd8)
      art.quad(p(i,.647,.12),p(i+1,.647,.12),p(0,.569,0),p(0,.569,0),0x1b191a)
    }
  }
  const supports=(x:number,z:number)=>interior(deck,x,z,0)||raw(x,z)&&spokes.every(([a,b])=>
    raw(x+a,z+b)||acrossEnd(sill,mouth.a,x+a,z+b))
  const canStand=(x:number,z:number)=>supports(x,z)&&!bins.some(p=>dist(p,[x,z])<binRadius+radius)&&!atPost([x,z])
  const owns=(p:Point)=>Math.abs(p[1]-y)<=.028&&canStand(p[0],p[2])
  const approachesIsland=(p:Point)=>{
    if(Math.abs(p[1]-y)>.028)return false
    const [u,,v]=local(p)
    return u<overlap+.025&&u>overlap-.27&&Math.abs(v)<=half(u)-.45
  }
  const contact:StationContact={
    floor(at,x,z){
      if(!at.every(Number.isFinite)||!owns(at)&&!approachesIsland(at)||!canStand(x,z)||
        Math.hypot(x-at[0],z-at[2])>.235)return
      return y
    },
    obstructed(a,b){
      if(!owns(a)&&!approachesIsland(a)||!owns(b))return true
      return [1/4,1/2,3/4].some(k=>{
        const x=a[0]+k*(b[0]-a[0]),z=a[2]+k*(b[2]-a[2])
        return !canStand(x,z)&&!approachesIsland([x,y,z])
      })
    },
    ownsFloor:owns,
    canSave:()=>false,
  }
  const pt=(p:XZ,r:number):Point=>[p[0],y+r,p[1]]
  const granite=typeof document==='undefined'?undefined:terrazzo().stone
  const across=normal(axis)
  const slabs=new Batch(p=>p,granite,undefined,([x,,z])=>{
    const d=sub([x,z],comb)
    return [dot(d,axis)/1.93,dot(d,across)/1.93]
  })
  const dark=0x4c4945,stone=0xc0b8a8,yellow=0xf6ae13,soffit=0x15141a,white=0xfffdf6
  const bloom=typeof document==='undefined'?undefined:paint(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'#fff')
    radial.addColorStop(.38,'#ffffff6a')
    radial.addColorStop(1,'#ffffff00')
    c.fillStyle=radial
    c.fillRect(0,0,128,128)
  })
  const reflections=new Batch(p=>p,bloom),tactile=warningStuds(group,y+.005)
  const qu=(a:XZ,b:XZ,c:XZ,d:XZ,h:number,color:number,light?:number[])=>
    art.quad(pt(a,h),pt(b,h),pt(c,h),pt(d,h),color,light)
  const prints=signPanels<'name'|'day'|'dusk'>((c,kind,h)=>{
    if(kind==='name')return stationName(c,0,h,station.fi,station.sv)
    const dusk=kind==='dusk',sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,dusk?'#3c427a':'#2585b6')
    sky.addColorStop(.71,dusk?'#ef9988':'#d0f0ee')
    sky.addColorStop(1,'#305d7f')
    c.fillStyle=sky
    c.fillRect(0,0,1024,h)
    c.fillStyle=dusk?'#ffd18d':'#fffbe4'
    c.beginPath()
    c.arc(dusk?354:704,h*.52,206,0,Math.PI*2)
    c.fill()
    c.fillStyle='#174268'
    for(let i=0;i<34;i++){
      const top=h*.65-78*Math.sin(i*.193)-62*Math.cos(i*.32)
      c.fillRect(i*31,top,32,h*.79-top)
      c.fillRect(i*31,top-(i*51)%87,30,110)
    }
    c.fillRect(0,h*.78,1024,h*.22)
    c.fillStyle='#fcfeff'
    for(let i=0;i<42;i++)c.fillRect((57*i)%980,h*(.83+(i*19%14)/100),13+i*11%74,4)
    c.textAlign='center'
    c.font='bold 98px Arial'
    c.fillText(dusk?'HELSINGFORS':'HELSINKI',512,h*.20)
  })
  function drawLanding(a:Band,b:Band){
    const lo=(d:Band,t:number)=>mix(d.left,d.right,t)
    const distance=Math.hypot(a.a[0]-b.a[0],a.a[1]-b.a[1]),n=10
    const at=(s:number,t:number)=>mix(lo(a,t),lo(b,t),s)
    const glint=(s:number,t:number,w:number,h:number,c:number,elevation:number)=>{
      reflections.quad(pt(at(s-h,t-w),elevation),pt(at(s-h,t+w),elevation),
        pt(at(s+h,t+w),elevation),pt(at(s+h,t-w),elevation),c)
    }
    for(const [j,lane] of bankLanes.entries()){
      const t=.5-(j-1)*bankHalf/(3*width),tint=lane===1?0xff5843:0x2bfabe
      glint(.105,t,.069,.069,tint,head-.378)
      glint(.199,t,.069,.069,tint,head-.378)
      const glow=(x:number,h:number)=>pt(add(add(comb,axis,.402),normal(axis),(j-1)*bankHalf*2/3+x),h)
      reflections.quad(glow(-.613,1.91),glow(.613,1.91),glow(.613,3.07),glow(-.613,3.07),tint)
      for(const x of [-.132,.132])
        reflections.quad(glow(x-.26,2.23),glow(x+.26,2.23),glow(x+.26,2.75),glow(x-.26,2.75),tint,[2,2,2,2])
    }
    const floor=(u:number,v:number,l:number,r:number,c:number,before:number,after:number)=>{
      const p=(s:number,t:number)=>pt(mix(lo(a,t),lo(b,t),s),0)
      slabs.quad(p(u,l),p(u,r),p(v,r),p(v,l),c,[before,after,after*.90,before*.87])
    }
    for(let j=0;j<n;j++){
      const x=j/n,z=(j+1)/n,t=x+.182/n
      const light=.94+.09*Math.cos(j*1.7)
      const inset=j>0
      for(const [l,r,g,h] of [[0,.09,.43,.75],[.09,.5,.75,1.31],[.5,.91,1.31,.75],[.91,1,.75,.43]]){
        floor(t,z,l,r,stone,g*light,h*light)
        floor(x,t,l,r,(l===0||r===1)&&inset?stone:0x756d62,g*light,h*light)
      }
    }
    qu(a.left,b.left,b.right,a.right,head,soffit)
    for(let i=1;i<bands.length;i++)for(const side of ['left','right'] as const){
      const start=bands[i-1][side],end=bands[i][side],length=dist(start,end)
      const inward=normal(side==='left'?unit(end,start):unit(start,end))
      const q=(t:number,h:number,d=0)=>pt(add(mix(start,end,t),inward,d),h)
      const wall=(l:number,r:number,low:number,high:number,c:number,lit=[.64,.67,.95,.9])=>
        art.quad(q(l,low),q(r,low),q(r,high),q(l,high),c,lit)
      if(i===bands.length-1){
        wall(0,1,0,head,soffit)
        for(const t of [0,.5]){
          const [l,r]=side==='left'?[t+.48,t+.02]:[t+.02,t+.48]
          prints.face(q(l,.74,.032),q(r,.74,.032),1.69,t?'dusk':'day')
          wall(t+.01,t+.49,2.44,2.474,0x353639)
          wall(t+.017,t+.483,.706,.72,0xa9aea9)
          const light=t?0xffbe7b:0x69beff
          const spill=(u:number,z:number)=>q(u,.007,z)
          reflections.quad(spill(t,0),spill(t+.5,0),spill(t+.5,1.56),spill(t,1.56),light,[.74,.74,.14,.14])
        }
        continue
      }
      if(i===1){
        const p=(t:number,d:number,h:number)=>q(t,h,d)
        art.quad(p(.08,.106,.889),p(.91,.106,.889),p(.91,.106,.936),p(.08,.106,.936),0xa8a5a2,[.53,.61,1.19,1.21])
        art.quad(p(.08,.084,.936),p(.91,.084,.936),p(.91,.127,.936),p(.08,.127,.936),0xd6d2be)
        for(const t of [.09,.9])art.quad(p(t,0,.849),p(t,.117,.906),p(t,.117,.935),p(t,0,.877),0x878683)
      }
      if(i===bands.length-2){
        const [l,r]=side==='left'?[.83,.17]:[.17,.83]
        prints.face(q(l,2.47,.012),q(r,2.47,.012),.25,'name')
      }
      wall(0,1,0,.39,dark)
      wall(0,1,.39,.45,0x73706c)
      wall(0,1,2.25,2.47,bandWhite,[1,1,1,1])
      wall(0,1,2.47,2.72,bandRed,[1,1,1,1])
      wall(0,1,2.72,head,soffit)
      const panels=Math.max(1,Math.round(length/1.45))
      for(let j=0;j<panels;j++){
        const start=j/panels,end=(j+1)/panels-.023/length
        wall(end,(j+1)/panels,.45,2.25,dark)
        for(let r=0;r<3;r++){
          const h=.45+r*.6
          const tint=.32+.057*r+.087*Math.sin(2.15*j)
          wall(start,end,h,h+.47,yellow,[tint,tint+.08,tint+.26,tint+.23])
          wall(start,end,h+.47,h+.568,yellow,[tint+.23,tint+.26,tint+.45,tint+.33])
          wall(start,end,h+.568,h+.587,0xffcb51,[tint+.42,tint+.52,tint+.24,tint+.19])
          wall(start,end,h+.587,h+.592,0xb46a12)
          wall(start,end,h+.592,h+.6,soffit)
        }
        const mid=(start+end)/2
        for(const [h,colour] of [[2.34,side==='left'?0x0af9a8:0xff5d39],[1.87,0xffdb94]]){
          const d=h===2.34?.082:.25
          reflections.quad(q(start,h-d,.008),q(end,h-d,.008),q(end,h+d,.008),q(start,h+d,.008),colour)
        }
        if(j%2===0)art.quad(q(mid-.019,1.29,.005),q(mid+.019,1.29,.005),q(mid+.019,1.39,.005),q(mid-.019,1.39,.005),
          0x99701e,[.21,.38,.77,.61])
      }
    }
    const panels=Math.max(1,Math.round(distance/1.94))
    const strip=(s:number,t:number,l:number,r:number,h:number,c:number)=>
      qu(mix(lo(a,l),lo(b,l),s),mix(lo(a,r),lo(b,r),s),mix(lo(a,r),lo(b,r),t),mix(lo(a,l),lo(b,l),t),h,c)
    for(let j=0;j<panels;j++){
      for(const t of [0,.5]){
        const s=(j+t)/panels,u=s+.094/panels
        strip(s,u,0,1,head-.11,0x39363a)
        for(const v of [s,u])art.quad(pt(at(v,0),head-.11),pt(at(v,1),head-.11),
          pt(at(v,1),head),pt(at(v,0),head),0x2e2c31,[.97,.94,.46,.43])
      }
      for(const k of [.13,.5,.87]){
        strip(j/panels,(j+1)/panels,k-.01,k+.01,head-.118,0x272529)
        strip(j/panels,(j+1)/panels,k+.009,k+.01,head-.121,0x656562)
      }
      strip((j+.2)/panels,(j+.36)/panels,.026,.974,head-.136,0x5b5550)
      for(let k=0;k<6;k++){
        const w=.936/6,l=.032+k*w
        strip((j+.226)/panels,(j+.33)/panels,l+.002,l+w-.002,head-.145,white)
      }
    }
    for(const t of [.095,.183]){
      const lo=head-.33,hi=head-.035
      for(const k of [t,t+.031])art.quad(pt(at(k,0),lo),pt(at(k,1),lo),pt(at(k,1),hi),pt(at(k,0),hi),
        0x928e84,[.64,.59,.22,.21])
      strip(t,t+.031,0,1,lo,0x706d68)
      strip(t-.002,t+.033,0,1,lo-.03,0xaba08f)
      strip(t+.01,t+.021,.094,.906,lo-.045,white)
    }
    tactile.lay(at(.328,.104),at(.328,.896),0,5)
    for(const s of [.053,.114,.174])strip(s,s+.008,.016,.984,.003,0xd4cbb8)
    strip(0,.039,.228,.772,.008,0x918d84)
    for(let j=0;j<11;j++)strip(.003+j*.0032,.004+j*.0032,.23,.77,.011,0xd9d3c4)
    for(const offset of [2.4,5.25,5.79,8.7,12.6,13.14,16.4]){
      const x=length-offset
      qu(section(x,-13.7),section(x,13.7),section(x+.21,13.7),section(x+.21,-13.7),.004,0x68676a)
    }
    art.quad(pt(a.left,2.97),pt(a.right,2.97),pt(a.right,head),pt(a.left,head),soffit)
  }
  drawLanding(sill,mouth)
  const polish=polished(slabs,group,[...axis],`
    vec2 p = vMapUv*1.93;
    float grain = texture2D(map,vMapUv).g;
    vec2 ray = eyeRay.xz/max(-eyeRay.y,.09);
    vec2 hit = p+ray*(3.28+(grain-.72)*.75);
    float strip = 1.-smoothstep(.06,.68,abs(mod(hit.x-.52+1.02,2.04)-1.02));
    float reach = smoothstep(-1.,1.,hit.x)*(1.-smoothstep(3.,4.7,abs(hit.y)));
    vec2 signal = (p+ray*(2.49+.42*(grain-.72)))-vec2(.36,0.);
    vec3 lamps = vec3(.115,.102,.091)*strip*reach;
    for(int i=-1;i<=1;i++){
      vec2 d = (signal-vec2(0.,1.60*float(i)))*vec2(.39,1.04);
      lamps += (i==1?vec3(.31,.038,.027):vec3(.025,.206,.113))*(1.-smoothstep(.05,.96,length(d)));
    }
    float falloff = .67+.33*smoothstep(.04,1.95,p.x);
    outgoingLight *= falloff*(.83+.17*smoothstep(.0,.18,abs(fract(p.y*.59)-.5)));
    outgoingLight += lamps*(.42+.64*grain)*pow(1.-abs(normalize(eyeRay).y),1.6);
  `)
  const release=[prints.finish(group),tactile.finish(),polish,art.finish(group),reflections.finish(group,.32)]
  const result=Object.freeze({group,contact,headroom:head-.035,wallHalf:width,
    floorY:y,stations:[comb,mouth.a],sections:rows,toeSection:Object.freeze({left,right}),contains:owns,canStand,supports,
    bodyFoot:(u:number,v:number)=>world([u,0,v]),
    dispose(){
      issued.delete(result)
      group.removeFromParent()
      for(const drop of release)drop()
      granite?.dispose();bloom?.dispose()
    },
  })
  issued.set(result,station)
  return result
}
export type SornainenNorthApron=NonNullable<ReturnType<typeof createSornainenNorthApron>>
export const isSornainenNorthApron=(fit:SornainenNorthApron|undefined,station:Station)=>
  !!fit&&issued.get(fit)===station
