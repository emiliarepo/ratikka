import {escalatorHeight} from '../escalator/index.js'
import type {Bank} from './layout.js'
import {Batch,stationFrame,type Station,type Obstacle,type Point} from '../stations/frame.js'

const ivory=0xecece7, steel=0x9ca5aa, ink=0x1e2228
const led=[1.57,1.57,1.57,1.57]

// The platform envelope comes from the caller. The cabin/berth audit,
// not an art fixture, owns the decision to use these rail edges.
export function tapiolaPlatform(station:Station,high:boolean,solid:Batch,stone:Batch,signs:Batch,grip:Batch,
                                nativeBanks:readonly Bank[]=[],overlook=false){
  const frame=stationFrame(station),L=frame.length
  const to=frame.world,half=frame.half, obstacles:Obstacle[]=[]
  const box=solid.box.bind(solid)
  function block(x:number,z:number,r:number){
    const [a,,b]=to([x,0,z]); obstacles.push({stationId:station.id,x:a,z:b,radius:r})
  }
  function quad(a:Point,b:Point,c:Point,d:Point,tint:number,light?:number[]){
    solid.quad(a,b,c,d,tint,light)
  }
  function slat(start:number,end:number,z:number,d:number,y:number,tint:number,lit=false){
    quad([start,y,z],[end,y,z],[end,y,d],[start,y,d],tint,lit?led:undefined)
  }
  function ad(x:number,z:number,s:number){
    const height=2.14
    box(x,.51,z,1.45,height,.14,ink)
    const v=z+s*.074
    signs.quad([x-.673,.59,v],[x+.673,.59,v],[x+.673,2.52,v],[x-.673,2.52,v],
      0xffffff,undefined,1,.245,.252)
  }

  const bays=Math.ceil(L/4.5)
  for(let i=0;i<bays;i++){
    const a=L*i/bays,b=L*(i+1)/bays
    const l=half(a),r=half(b)
    // Reflective white terrazzo; leave a visible change of texture at
    // the two floor-edge strips without depending on a ray-traced shader.
    for(const s of [-1,1]){
      const z=s*(l-1.37),d=s*(r-1.37)
      stone.quad([a,0,0],[a,0,z],[b,0,d],[b,0,0],ivory,[.83,.96,1.01,.92],
        Math.abs(z)/4.3,(b-a)/4.3,a/4.3)
      stone.quad([a,0,z],[a,0,l*s],[b,0,r*s],[b,0,d],0x929d9e,[.751,.71,.79,.78],.32,(b-a)/4.3,a/4.3)
      grip.quad([a,.006,s*(l-.53)],[a,.006,s*(l-.25)],[b,.006,s*(r-.25)],[b,.006,s*(r-.53)],
        0xffffff,undefined,1,(b-a)*6)
      solid.quad([a,-.27,s*l],[b,-.27,s*r],[b,.001,s*r],[a,.001,s*l],0x6a6e71)
      const outside=s*14.14
      if(nativeBanks.length){
        // The original hall bed only covers the two rail sweeps; close the
        // remaining physical floor and wall seams without touching the bed.
        quad([a,-1.69,s*l],[b,-1.69,s*r],[b,-1.69,outside],[a,-1.69,outside],0x4a4845)
        quad([a,-1.70,outside],[b,-1.70,outside],[b,-1.149,outside],[a,-1.149,outside],0x514e4a)
        const backing=outside+s*.022
        quad([a,2.938,backing],[b,2.938,backing],[b,3.572,backing],[a,3.572,backing],0x6d706d)
      }
      quad([a,-1.16,outside],[b,-1.16,outside],[b,2.95,outside],[a,2.95,outside],0x24262a,[.26,.41,.81,.9])
      quad([a,3.55,outside],[b,3.55,outside],[b,7.63,outside],[a,7.63,outside],ivory,[.68,.74,1.18,1.31])
      box((a+b)/2,2.95,outside-s*.072,b-a,.6,.095,ivory)
      const band=outside-s*.122
      quad([a,3.25,band],[b,3.25,band],[b,3.55,band],[a,3.55,band],0xd91f20)
      slat(a,b,outside-s*.61,outside-s*.063,3.553,0xf5f2e5,true)
      if(i%3===0){
        const p=outside-s*.131,m=(a+b)/2,w=2.14*s
        signs.quad([m+w,3.25,p],[m-w,3.25,p],[m-w,3.55,p],[m+w,3.55,p],0xffffff,
          undefined,1,.245,.002)
      }
    }
  }

  // Distinct acoustic field: 108 domes, on a dark ribbed ceiling, not
  // a generic bare slab. Grid fit is an approximation of the photos.
  const ceiling=10.72, radius=.86
  slat(-.5,L+.5,-14.17,14.17,ceiling,0x353942)
  for(const finish of tapiolaEndLining(station,nativeBanks,overlook)){
    const [x,lo,hi,bottom,top]=finish
    quad([x,bottom,lo],[x,bottom,hi],[x,top,hi],[x,top,lo],top>5.4?0x6a6e70:0x555957)
  }
  const n=high?18:10
  for(let i=0;i<27;i++){
    const x=(i+.5)*L/27
    box(x,ceiling-.12,0,.068,.12,27.6,0x585f67)
    for(const z of [-3.6,-1.2,1.2,3.6]){
      const foot=5.96+(((i%4)*3+Math.round(z*10))%4)*.03
      const rings=[[0,radius],[.16,radius*.98],[.39,radius*.79],[.54,radius*.53],[.58,radius*.34]]
      function rim(vertex:number,j:number):Point{
        const q=vertex*2*Math.PI/n,[y,r]=rings[j]
        return [x+r*Math.cos(q),foot+y,z+r*Math.sin(q)]
      }
      for(let j=0;j<n;j++){
        const vent=(i+Math.round(z*2.5))%5===0
        quad([x,foot+.58,z],rim(j,4),rim(j+1,4),[x,foot+.58,z],vent?0x4d565d:0xf9f8eb,vent?undefined:led)
        for(let k=0;k<rings.length-1;k++)quad(rim(j,k),rim(j+1,k),rim(j+1,k+1),rim(j,k+1),ivory,
          [1.46-k*.11,1.46-k*.11,1.35-k*.11,1.35-k*.11])
      }
      box(x,foot+.55,z,.054,ceiling-foot-.55,.054,steel)
    }
  }

  for(const s of [-1,1]){
    const z=s*5,wall=s*14.11
    // Keep the continuous soffit beam above the fitted L aisle. A low
    // decorative rail at this offset intersects the concourse itself.
    box(L/2,10.43,z,L,.17,.22,0x292c33)
    box(L/2,10.22,z,L,.19,.085,0xdedede)
    slat(0,L,z-.04,z+.04,10.207,0xfaf8ef,true)
    // Raised glazing along the edge; dark reflections belong to the
    // upper circulation volume rather than a repeating line of decals.
    for(let i=0;i<bays;i++){
      const a=i*L/bays,b=(i+1)*L/bays,p=wall-s*.092
      quad([a,7.64,p],[b,7.64,p],[b,ceiling,p],[a,ceiling,p],
        s>0?0x9faead:0x9da7a8,[.37,.46,.63,.54])
      box(a,7.61,p,.071,ceiling-7.6,.105,0x777e81)
      box((a+b)/2,8.42,p,b-a,.044,.089,steel)
      quad([a+.12,7.88,p-s*.013],[a+.39,7.88,p-s*.013],[b-.48,10.43,p-s*.013],
        [b-.7,10.43,p-s*.013],0xb8c3c4,[.37,.39,.69,.8])
    }
  }

  for(let i=0;i<6;i++){
    const x=12+(L-24)*i/5,z=.13
    box(x,.092,z,1.26,10.51,.91,ivory)
    box(x,.011,z,1.31,.081,.96,steel)
    block(x,z,.81)
    box(x,2.77,z,1.32,.37,.99,ink)
    for(const side of [-1,1]){
      const v=z+side*.499
      signs.quad([x+side*.64,2.8,v],[x-side*.64,2.8,v],[x-side*.64,3.11,v],[x+side*.64,3.11,v],
        0xffffff,led,1,.245,.002)
    }
    if(i===1||i===4){
      ad(x,1.01,1)
      ad(x,-.75,-1)
      for(const s of [-1,1]){
        const v=1.44*s
        box(x+3.1,.42,v,3.6,.091,.87,0x626d72)
        box(x+3.1,.511,v-s*.346,3.6,.47,.105,0x626d72)
        for(let i=0;i<6;i++)box(x+3.1,.511,v+s*(i*.114-.252),3.58,.021,.095,0x969da0)
        for(const d of [-1.6,0,1.6]){
          box(x+3.1+d,.51,v,.046,.2,.043,steel)
          box(x+3.1+d,.71,v,.052,.045,.58,steel)
          box(x+3.1+d,.03,v,.105,.39,.103,steel)
          block(x+3.1+d,v,.55)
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
