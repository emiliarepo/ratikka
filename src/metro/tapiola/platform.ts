import {escalatorHeight} from '../escalator/index.js'
import {M300_DOORS} from '../m300/geometry.js'
import type {Bank} from './layout.js'
import {Batch,stationFrame,type Station,type Obstacle,type Point} from '../stations/frame.js'
import {board} from './boards.js'
import {domeCanopy,marker} from './lighting.js'

const ivory=0xf3f2ef, steel=0x9ca5aa, ink=0x1e2228

export function tapiolaPlatform(station:Station,high:boolean,solid:Batch,stone:Batch,signs:Batch,grip:Batch,
                                nativeBanks:readonly Bank[]=[],overlook=false){
  const frame=stationFrame(station),L=frame.length
  const to=frame.world,half=frame.half, obstacles:Obstacle[]=[]
  const box=solid.box.bind(solid)
  function block(x:number,z:number,r:number){
    const [a,,b]=to([x,0,z]); obstacles.push({stationId:station.id,x:a,z:b,radius:r})
  }
  const columns=[5,10,15,21].map(i=>L*i/27)
  const benches=[columns[1]-4,columns[2]+4,columns[3]-4]
  const figure=L*.261
  marker(solid,figure)
  block(figure,0,.79)

  const xs=Array.from(new Set([
    ...Array.from({length:91},(_,i)=>L*i/90),
    ...M300_DOORS.flatMap(d=>[L/2+d-1,L/2+d+1]),
    ...[...columns,figure].flatMap(x=>[-1.6,-.85,0,.85,1.6].map(d=>x+d)),
    ...benches.flatMap(x=>[-3,-2,2,3].map(d=>x+d)),
  ])).sort((a,b)=>a-b)
  for(const s of [-1,1]){
    const edge=(x:number,d:number,y=0):Point=>[x,y,s*(half(x)-d)]
    for(let i=1;i<xs.length;i++){
      const a=xs[i-1],b=xs[i],mid=(a+b)/2
      const threshold=M300_DOORS.some(d=>Math.abs(mid-L/2-d)<1)
      const bands=[
        [.33,0xe3e1de],[.72,0xe4e0de],[1.24,0xe8e5e3],[1.79,0xe6e1de],[1.812,0x999390],
        [2.26,0xffffff],[2.7,0xe6e3e1],[4.7,0xebe8e5],[half(mid)-1.36,0xe5e2e0],
        [half(mid)-1.26,0xffdb91],[half(mid)-.18,threshold?0x43383b:0xffffff],[half(mid),0xfaf8f5],
      ]
      function light([x,,z]:Point){
        const shade=(u:number,w:number,r:number)=>Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.57)**2+(z/r)**2))
        const shadow=Math.max(shade(figure,.21,.56),...columns.map(u=>shade(u,.73,1.21)),
          ...benches.map(u=>shade(u,2,.73)))
        const soft=.98+.083*Math.cos(x*54*Math.PI/L)*Math.cos(z*1.77)
        return (soft+.22*Math.exp(-((Math.abs(z)-6.83)**2))-.74*shadow)*.828
      }
      const at=(x:number,d:number):Point=>d>5?edge(x,half(mid)-d):[x,0,s*d]
      let a0=at(a,0),b0=at(b,0)
      for(const [d,tint] of bands){
        const a1=at(a,d),b1=at(b,d)
        if(tint===0xffdb91)grip.quad(a0,a1,b1,b0,tint,undefined,.4,(b-a)*6)
        else stone.quad(a0,a1,b1,b0,tint,[a0,a1,b1,b0].map(light))
        a0=a1;b0=b1
      }
    }
    const back=14.14*s,fascia=9.16*s
    solid.quad(edge(0,0,-.27),edge(L,0,-.27),edge(L,0),edge(0,0),0x6a6e71)
    if(nativeBanks.length){
      solid.quad(edge(0,0,-1.69),edge(L,0,-1.69),[L,-1.69,back],[0,-1.69,back],0x4a4845)
    }
    solid.quad([0,-1.7,back],[L,-1.7,back],[L,4.13,back],[0,4.13,back],0x4b4949,[.41,.41,.88,.88])
    solid.quad([0,4.13,back],[L,4.13,back],[L,4.13,fascia],[0,4.13,fascia],ink)
    for(const y of [1.71,1.98,2.1])box(L/2,y,back-s*.11,L,.054,.072,ink)
    for(let x=1;x<L;x+=4)box(x,1.6,back-s*.087,.054,.67,.22,0x404141)
    box(L/2,3.37,fascia,L,.83,.3,ink)
    const plane=(x:number,y:number,d=0):Point=>[x,y,fascia-s*d]
    function band(lo:number,hi:number,c:number){
      solid.quad(plane(0,lo,.155),plane(L,lo,.155),plane(L,hi,.155),plane(0,hi,.155),c)
    }
    band(3.43,3.78,0xf8fbff)
    band(3.78,4.128,0xd91f20)
    for(let x=6;x<L;x+=13)
      board(signs,plane(x+s*3.18,3.43,.166),plane(x-s*3.18,3.43,.166),.698,s<0?'north':'south')
    const count=Math.ceil(L/1.49)
    for(let i=0;i<count;i++){
      const a=i*L/count,b=(i+1)*L/count
      for(const [low,top,l,r] of [[4.13,4.57,1.45,.88],[4.57,5.55,.88,.71],[5.55,6.38,.71,.89],[6.38,6.72,.89,1.28]]){
        solid.quad(plane(a,low),plane(b,low),plane(b,top),plane(a,top),ivory,[l,l,r,r])
      }
      box(a,4.15,fascia,.009,2.57,.013,0xb2b1ad)
      const gloss=.72+.23*Math.cos(i*.74)
      solid.quad(plane(a,6.72),plane(b,6.72),plane(b,10.72),plane(a,10.72),
        0x7d8485,[.46,.63,gloss,gloss*.86])
      box(a,6.72,fascia,.038,4,.075,0x4b4d50)
    }
    for(const y of [6.68,7.77,9.78])box(L/2,y,fascia,L,.09,.16,0x696b6b)
    for(const x of [13,38,61,79]){
      const z=6.48*s
      box(x,4.28,s*7.04,.24,.29,4.3,ink)
      for(const k of [-1,1]){
        box(x,3.53,z+k*1.24,.104,.75,.104,ink)
        const p=(v:number):Point=>[x-.137*k,2.98,z+k*v]
        board(signs,p(-1.548),p(1.548),.59,s>0?'city':'coast')
      }
      box(x,2.917,z,.25,.72,3.24,ink)
    }
  }
  solid.quad([0,10.72,-9.17],[L,10.72,-9.17],[L,10.72,9.17],[0,10.72,9.17],0x3e3b39)
  for(const [x,lo,hi,bottom,top] of tapiolaEndLining(station,nativeBanks,overlook)){
    solid.quad([x,bottom,lo],[x,bottom,hi],[x,top,hi],[x,top,lo],top>5.4?0xbbbcba:0x555957)
  }

  domeCanopy(solid,L,high)
  for(let i=0;i<27;i++){
    const x=(i+.5)*L/27
    box(x,6.58,0,.089,.092,14.4,0x757675)
    for(const z of [-5.32,-1.89]){
      box(x,6.657,z,.048,4.06,.048,0x858480)
    }
  }
  for(const x of columns){
    for(const k of [-1,1])block(x+.48*k,0,.923)
    box(x,0,0,2.11,.12,1.71,steel)
    box(x,.119,0,2.06,.672,1.66,ink)
    box(x,.79,0,2.06,1.687,1.66,0xbbbbbc)
    box(x,2.477,0,2.15,.66,1.74,ink)
    for(const s of [-1,1]){
      const z=s*.879
      board(signs,[x-s,2.518,z],[x+s,2.518,z],.579,'name')
      box(x+.584*s,.78,s*.856,.55,1.51,.053,0x777777)
      box(x+.584*s,1.15,s*.9,.12,.485,.053,0xaf2527)
      board(signs,[x-.396*s,1.94,.864*s],[x+.276*s,1.94,.864*s],.15,'fire')
      box(x+1.092*s,.008,0,.21,2.99,1.329,ink)
      board(signs,[x+1.206*s,.524,.614*s],[x+1.206*s,.524,-.614*s],2.386,'guide')
      for(const d of [-1,1])box(x+s*1.029,3.136,.782*d,.046,7.57,.042,steel)
      for(const [a,b,l,h] of [[3.136,3.426,1.48,.962],[3.426,4.8,.962,.72],[4.8,6.58,.72,.69],
        [6.58,8.35,.69,.78],[8.35,10.14,.78,.96],[10.14,10.72,.96,1.35]]){
        for(const cross of [false,true]){
          const p=(v:number,y:number):Point=>cross?[x+s*1.03,y,.8*v]:[x+v,y,.803*s]
          solid.quad(p(-1,a),p(1,a),p(1,b),p(-1,b),ivory,[l,l,h,h])
          for(const d of [-1,1]){
            const [u,,v]=p(.962*d,a)
            box(u,a,v,cross?.042:.06,b-a,cross?.06:.042,0xeeeeea)
          }
          if(a>3.14)box(x+(cross?s*1.03:0),a,cross?0:.803*s,cross?.021:2,.009,cross?1.6:.021,0xbab9b5)
        }
      }
    }
  }
  for(const x of benches){
    for(let i=-3;i<=3;i++)block(x+i*.67,0,.737)
    const width=4.37
    for(const s of [-1,1]){
      const edge=(u:number,h:number,z:number):Point=>[x+u,h,z*s]
      solid.quad(edge(-2.16,.01,.46),edge(2.16,.01,.46),edge(2.16,.388,.243),edge(-2.16,.388,.243),
        0xa59c96,[.65,.65,.38,.38])
      if(s>0)solid.quad(edge(2.16,.01,-.46),edge(2.16,.01,.46),edge(2.16,.388,.243),edge(2.16,.388,-.243),0xa8a299)
      if(s>0)solid.quad(edge(-2.16,.01,-.46),edge(-2.16,.01,.46),edge(-2.16,.388,.243),edge(-2.16,.388,-.243),0x98928c)
      box(x,.391,.418*s,width,.047,.622,ink)
      for(let j=0;j<8;j++){
        const m=(j-3.5)*.546
        solid.quad(edge(m-.259,.43,.187),edge(m+.259,.43,.187),edge(m+.259,.934,.067),
          edge(m-.259,.934,.067),0x44484a,[.33,.33,.79,.79])
        box(x+m,.915,.064*s,.525,.042,.041,ink)
        box(x+m,.438,.455*s,.512,.018,.542,0x333841)
        if(j%2===0){
          box(x+m-.262,.441,.659*s,.028,.239,.026,ink)
          box(x+m-.262,.674,.412*s,.027,.029,.527,ink)
        }
      }
    }
  }
  return obstacles
}

export type EndStrip = [x:number,lo:number,hi:number,bottom:number,top:number]
type Opening=[lo:number,hi:number,bottom:number,top:number]


export function tapiolaEndLining(station:Station,banks:readonly Bank[],overlook=false):EndStrip[]{
  const out:EndStrip[]=[]
  if(!banks.length)return out
  const frame=stationFrame(station)
  for(const [x,key,sign] of [[0,'westLower',-1],[frame.length,'eastLower',1]] as const){
    const bank=banks.find(b=>b.id===key)
    if(!bank)throw Error('Tapiola end needs its actual stair bank')
    const half=frame.half(x),[a,,b]=frame.world([x,0,0]),[c,,d]=frame.world([x,0,1])
    const u=c-a,v=d-b
    const delta=([X,,Z]:Point)=>(X-a)*v-(Z-b)*u
    const from=delta(bank.low),to=delta(bank.high),portion=from/(from-to)
    if(!(portion>0&&portion<1))throw Error('Tapiola stair misses packed end plane')
    const p:Point=[bank.low[0]+(bank.high[0]-bank.low[0])*portion,0,bank.low[2]+(bank.high[2]-bank.low[2])*portion]
    const run=Math.hypot(bank.high[0]-bank.low[0],bank.high[2]-bank.low[2])
    const y=escalatorHeight(portion*run,run,bank.high[1]-bank.low[1])
    const lateral=(p[0]-a)*u+(p[2]-b)*v
    const holes:Opening[]=[[-half-4.705,-half,-1.50,4.16],[half,half+4.705,-1.50,4.16],
      [lateral-3.23,lateral+3.23,y-.35,y+3.51]]
    if(overlook)holes.push([2.35,7.27,6.8,9.93])
    const B=-1.70,T=10.725,O=14.17
    const edges=(n:number[])=>[...new Set(n)].sort((a,b)=>a-b)
    const yy=edges([B,T,...holes.flatMap(([, ,a,b])=>[a,b])])
    const zz=edges([-O,O,...holes.flatMap(([a,b])=>[a,b])])
    for(let j=1;j<yy.length;j++)for(let i=1;i<zz.length;i++){
      const z=(zz[i-1]+zz[i])*.5,y=(yy[j-1]+yy[j])*.5
      if(holes.some(([a,b,c,d])=>z>a&&z<b&&y>c&&y<d))continue
      out.push([x+sign*.008,zz[i-1],zz[i],yy[j-1],yy[j]])
    }
  }
  return out
}
