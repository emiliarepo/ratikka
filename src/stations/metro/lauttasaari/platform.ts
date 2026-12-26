import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {M300_DOORS} from '../../../vehicles/m300/geometry.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork,paint} from '../../parts/platforms/finishes.js'
import {islandDirectory} from '../../parts/platforms/information.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {iceField} from '../west/platform.js'

export const gateHalf=5.82
const sides=[-1,1],ceiling=7.48,ink=0x14151d,steel=0xc6c7cb
const plinths=[10,25,40,56,71,86],maps=[17.5,78.5]

export function grille(){
  if(typeof document==='undefined')return
  return paint(128,128,c=>{
    c.fillStyle='#eeeef0';c.fillRect(0,0,128,128)
    c.fillStyle='#63636b'
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)c.fillRect(i*8,j*8,6.6,6.6)
  })
}

function* paving({frame:{world,length,half},dots,group}:PlatformInterior){
  const map=batchArtwork(512,512,function*(c){
    c.fillStyle='#faf9f7';c.fillRect(0,0,512,512)
    let seed=162
    for(let i=0;i<54000;i++){
      if(i%4000===0)yield
      seed=Math.imul(seed,1664525)+1013904223>>>0
      c.fillStyle=i%8?'#76646320':'#483f4245'
      c.fillRect(seed%512,(seed>>>16)%512,1.3,1.4)
    }
    for(let j=0;j<8;j++){
      c.fillStyle='#433e4866'
      c.fillRect(0,j*64,512,1)
      for(let i=0;i<4;i++)c.fillRect(i*128+j%2*64,j*64,1,64)
    }
  })
  const floor=Batch.platformFloor(world,map,([x,,z])=>[x/3.6,z/3.6],{tiles:[4,8],stagger:true,polish:.88})
  const marks=M300_DOORS.map(d=>length/2+d)
  const xs=[...new Set([...marks.flatMap(x=>[x-1,x+1]),...Array.from({length:193},(_,i)=>length*i/192),
    ...maps.flatMap(x=>[x-.3,x,x+.3])])].sort((a,b)=>a-b)
  const bands=[0,.39,1.24,1.36,1.93,2.77,3.98]
  const light=([x,,z]:Point)=>{
    const d=half(x)-Math.abs(z)
    const lamp=Math.cos(Math.PI*(x-1)/2)**2
    const glow=Math.exp(-((d-1.4)**2)/3.03)
    const l=.82+.061*Math.cos(x*.88+z*.63)+(.39+.32*lamp)*glow
    const shadow=(xs:number[],w:number,h:number)=>Math.max(...xs.map(u=>
      Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.44)**2+(Math.max(0,Math.abs(z)-h)/.48)**2))))
    return l*(1-.84*shadow(plinths,1.47,1.04)-.69*shadow(maps,.1,.49))
  }
  for(const s of sides)for(let i=1;i<xs.length;i++){
    yield
    const a=xs[i-1],b=xs[i],door=marks.some(x=>Math.abs(x-(a+b)/2)<1)
    const z=(x:number,j:number)=>s*(j<bands.length?half(x)-bands[j]:[3.26,3.225,2.66,2.63,1.84,1.37,.91,0][j-bands.length])
    for(let j=0;j<bands.length+7;j++){
      yield
      const p=(x:number,k:number):Point=>[x,0,z(x,k)]
      const pts=[p(a,j),p(b,j),p(b,j+1),p(a,j+1)] as const
      const color=j===1&&door?0x484751:j===2?0xffdb51:j===7||j===9?0xf9f6ec:j===8&&s===-1?0x343448:j<6?0xd7d8d0:0xd2cbc0
      const batch=j===2?dots:floor
      batch.quad(...pts,color,pts.map(light),2*(b-a),.51)
    }
  }
  const dispose=yield* floor.finishing(group)
  return ()=>{dispose();map.dispose()}
}

function* flank({frame:{length,half},solid,rock,boards,sign}:PlatformInterior,s:number){
  const p=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
  function band(d:number,y:number,h:number,c:number,t=c){
    solid.quad(p(0,y,d),p(length,y,d),p(length,h,d),p(0,h,d),[c,c,t,t])
  }
  function soffit(y:number,a:number,b:number,color:number){
    solid.quad(p(0,y,a),p(length,y,a),p(length,y,b),p(0,y,b),color)
  }
  rock.quad(p(0,-1.7,-4.7),p(length,-1.7,-4.7),p(length,4.14,-4.7),p(0,4.14,-4.7),0x302d38,[.32,.32,.88,.88],16,1)
  band(0,-1.54,0,0x78797e)
  band(-.011,-.21,-.01,0xcac7c1)
  band(-4.46,-.57,-.46,0x997339)
  for(const h of [.39,2.24,2.41,2.46])band(-4.53,h,h+.038,0x4e4b54)
  soffit(4.14,-4.7,.04,ink)
  band(.04,2.37,4.14,ink)
  soffit(2.37,.04,.48,0x6a6770)
  soffit(2.353,.14,.36,0xfffcf6)
  band(.48,2.37,3.17,0x24222a)
  band(.485,2.422,2.75,bandWhite)
  band(.485,2.75,3.078,bandRed)
  soffit(3.17,.04,.48,0x40394b)
  for(let i=0;i<8;i++){
    yield
    const x=(i+.5)*length/8
    sign(p(x+s*2.85,2.422,.494),p(x-s*2.85,2.422,.494),.656,boards.ribbon(s,x,length))
  }
  for(let i=0;i<48;i++){
    yield
    const x=(i+.5)*length/48
    solid.quad(p(x-.047,2.81,-1.83),p(x+.047,2.81,-1.83),p(x+.047,2.81,.036),p(x-.047,2.81,.036),0xf3faff)
    solid.quad(p(x-.048,2.809,-1.83),p(x-.048,2.95,-1.83),p(x-.048,2.95,.036),p(x-.048,2.809,.036),0x4b4951)
  }
  const panels=[[3.13,0x5e71c0],[3.56,0x93aaff],[4.43,0x999fe8],[5.87,0x7d7bb6],[ceiling,0x56567a]]
  for(let i=0;i<32;i++){
    yield
    const x=i*length/32,u=(i+1)*length/32
    const glow=(x:number)=>.96+.12*Math.sin(x*.48)+.09*Math.cos(x*1.16)
    for(let j=1;j<panels.length;j++){
      yield
      const [y,a]=panels[j-1],[h,b]=panels[j]
      solid.quad(p(x,y,.18),p(u,y,.18),p(u,h,.18),p(x,h,.18),[a,a,b,b],[glow(x),glow(u),glow(u),glow(x)])
    }
    solid.quad(p(x,3.13,.185),p(x+.014,3.13,.185),p(x+.014,ceiling,.185),p(x,ceiling,.185),0x5b6183)
    if(i%3===1){
      for(const h of [5.21,6.14])solid.quad(p(x+.43,h,.189),p(x+1.12,h,.189),p(x+1.12,h+.014,.189),p(x+.43,h+.014,.189),0x636789)
      for(const v of [x+.43,x+1.1])solid.quad(p(v,5.21,.189),p(v+.02,5.21,.189),p(v+.02,6.14,.189),p(v,6.14,.189),0x636789)
    }
  }
  band(.188,4.41,4.425,0x616d99)
  const x=length*11.5/24
  solid.box(x,3.805,s*(half(x)-2.69),.148,.142,5.04,0xa4a4b4)
  solid.box(x,3.76,s*(half(x)-.27),.41,.34,.18,0x73788d)
}

function* pendants({solid,rock,high,frame:{length,half}}:PlatformInterior){
  const p=(x:number,s:number):Point=>[x,ceiling,s*(half(x)-.17)]
  rock.quad(p(0,-1),p(length,-1),p(length,1),p(0,1),0x101324,undefined,length/5,3)
  const box=solid.box.bind(solid)
  for(const s of sides){
    yield
    for(let i=0;i<7;i++)box(length/2,6.53,s*(i+.5)*.568,length,.19,.072,0x292a30)
    for(const z of [4.1,6.6])box(length/2,ceiling-.31,s*z,length,.31,.102,0x23252e)
  }
  for(let i=0;i<24;i++){
    yield
    const x=(i+.5)*length/24
    box(x,6.72,0,.088,.12,8.31,0x363641)
    for(const s of sides){
      yield
      box(x,6.84,s*4.08,.05,ceiling-6.84,.05,0x414248)
      solid.quad([x,6.72,s*4.08],[x,6.84,s*4.08],[x,ceiling,s*7.52],[x,ceiling-.11,s*7.52],0x292932)
    }
  }
  const n=high?10:6
  for(const [x,h,d] of iceField(length)){
    yield
    const z=d*.76,y=h-.77+.16*Math.cos(x*.42-d*.73),r=.144
    const l=.5+.3*Math.sin(x*.34-z*.81)+.2*Math.cos(x*2.56+z)
    const rim=(k:number,t:number,u:number):Point=>[x+r*t*Math.cos(k*2*Math.PI/n),y+u,z+r*t*Math.sin(k*2*Math.PI/n)]
    for(let i=0;i<n;i++){
      yield
      const shine=.12+.64*Math.cos(2*Math.PI*i/n+.48)**10
      solid.quad(rim(i,1,0),rim(i+1,1,0),rim(i+1,.32,.22),rim(i,.32,.22),0x585666,[shine,shine,.28,.35])
      solid.quad(rim(i,.32,.22),rim(i+1,.32,.22),rim(i+1,.24,.31),rim(i,.24,.31),0x49443e)
      solid.quad(rim(i,1,0),rim(i+1,1,0),rim(i+1,.91,-.017),rim(i,.91,-.017),0xaf9571)
      solid.quad(rim(i,.91,-.017),rim(i+1,.91,-.017),[x,y-.025,z],[x,y-.025,z],0xfff9e8,[.8+l,.8+l,1.3+l,1.3+l])
    }
    const rail=Math.max(-6.5,Math.min(6.5,Math.round(z/.568-.5)))*.568+.284
    for(const [u,v] of [[.009,0],[0,.009]])solid.quad([x-u,y+.31,z-v],[x+u,y+.31,z+v],[x+u,6.58,rail+v],[x-u,6.58,rail-v],0x363339)
  }
}

function* end({frame:{length,half},solid}:PlatformInterior,s:number){
  const x=s>0?length:0,w=half(x)
  const p=(z:number,y:number,d=0):Point=>[x-s*d,y,z]
  const panel=(a:number,b:number,y:number,h:number,c:number,d=0,t=c)=>{
    solid.quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),[c,c,t,t])
  }
  for(const k of sides){
    yield
    panel(k*w,k*(w+4.7),4.14,ceiling,ink)
    panel(k*gateHalf,k*w,0,ceiling,0x353745,0,0x171820)
    for(let i=0;i<32;i++)panel(k*gateHalf,k*w,.18+i*.149,.216+i*.149,0x5d6069,.025)
    panel(k*gateHalf,k*w,2.44,2.75,bandWhite,.144)
    panel(k*gateHalf,k*w,2.75,3.066,bandRed,.144)
    for(let i=0;i<3;i++){
      yield
      const z=k*(1.17+i*2.15)
      for(let j=0;j<20;j++){
        const at=(t:number,r:number,d:number)=>p(z+r*Math.sin(t*Math.PI/10),6.43+r*Math.cos(t*Math.PI/10),d)
        solid.quad(at(j,.43,.045),at(j+1,.43,.045),at(j+1,.36,.15),at(j,.36,.15),0x6d7077)
        solid.quad(at(j,.36,.15),at(j+1,.36,.15),p(z,6.43,.05),p(z,6.43,.05),ink)
      }
    }
  }
  panel(-gateHalf,gateHalf,5.23,ceiling,0x1a2530,0,0x0d1521)
  for(let i=-9;i<=9;i++)panel(i*.61,i*.61+.035,5.23,ceiling,0x090d14,.034)
  for(const z of [-2.84,0,2.84])panel(z-.047,z+.047,5.23,ceiling,0x515565,.044)
  panel(-gateHalf,gateHalf,5.23,5.33,0x757887,.044)
}

function* fixtures({solid,block,frame:{world},group,line,station}:PlatformInterior){
  const grid=grille(),mesh=new Batch(world,grid),box=solid.box.bind(solid)
  for(const [index,x] of plinths.entries()){
    yield
    const emergency=index===1||index===4
    for(const s of sides)for(let i=-2;i<=2;i++)block(x+i*.54,s*(emergency?.42:.69),.76)
    box(x,0,0,2.88,.124,1.61,0x737172)
    box(x,.124,0,2.92,2.73,1.64,0x35333c)
    box(x,2.438,0,3.01,.094,1.74,0xffefce)
    box(x,2.523,0,3.06,.062,1.78,steel)
    for(const s of sides){
      yield
      const cross=(u:number,y:number,d=.84):Point=>[x+u,y,s*d]
      const cap=(u:number,y:number,d=1.483):Point=>[x+s*d,y,u]
      for(const [a,b,l,h] of [[.123,1,.43,.83],[1.018,1.93,.78,1],[1.948,2.433,1,1.75],[2.58,2.862,1.06,.66]]){
        const lit=!emergency&&a>1&&a<2
        mesh.quad(cross(-1.48,a),cross(1.48,a),cross(1.48,b),cross(-1.48,b),
          lit?0xfff7e6:0x93929a,lit?[2.52,2.21,1.47,1.67]:[l,l,h,h],6,2*(b-a))
        mesh.quad(cap(-.845,a),cap(.845,a),cap(.845,b),cap(-.845,b),0x8c8d95,[l,l,h,h],3.4,2*(b-a))
      }
      for(const h of [1,1.93,2.852]){
        box(x,h,.841*s,2.96,.019,.035,0xadb2b8)
        box(x+s*1.483,h,0,.03,.019,1.69,0xbec5ce)
      }
      for(const d of [-.79,.79]){
        box(x+s*1.472,.124,d,.046,2.31,.043,0x979595)
        for(const y of [.975,1.95])box(x+s*1.505,y,d,.02,.08,.063,0xd4d3d5)
      }
      for(const d of [-.523,.523]){
        box(x+s*1.494,1.07,d,.024,1.24,.028,0xa7a8a9)
        box(x+s*1.515,1.74,d,.024,.054,.084,0xd7d5d4)
      }
      if(index===0||index===plinths.length-1||emergency){
        box(x+1.505*s,2.505,.515,.058,.322,.505,0xd51d28)
        box(x+1.544*s,2.547,.618,.024,.173,.077,0xffece6)
        box(x+1.544*s,2.728,.618,.024,.023,.092,0xffece6)
        for(let j=0;j<5;j++)box(x+1.544*s,2.57,.344+.035*j,.025,.166,.019,0xffece6)
        box(x+1.544*s,2.528,.515,.024,.28,.009,0xffece6)
      }
      if(emergency){
        box(x+1.49*s,.119,0,.096,2.257,.458,0x862326)
        box(x+1.548*s,1.36,0,.064,.559,.314,ink)
        box(x+1.59*s,1.57,0,.043,.126,.126,0xff3726)
        box(x+1.562*s,2.015,0,.033,.206,.206,0xd92d25)
        for(const [w,h] of [[.133,.039],[.039,.133]])box(x+1.584*s,2.118-h/2,0,.015,h,w,0xffefe0)
        continue
      }
      const bin=(j:number,h:number):Point=>[x+s*1.695+.196*Math.sin(j*Math.PI/8),h,.21*Math.cos(j*Math.PI/8)]
      for(let j=0;j<16;j++){
        const gloss=.41+.68*Math.cos(j*.58)**6
        solid.quad(bin(j,.254),bin(j+1,.254),bin(j+1,.927),bin(j,.927),steel,[gloss*.4,gloss*.4,gloss,gloss])
        for(let i=0;i<5;i++){
          const y=.326+i*.107
          const slot=(k:number,h:number):Point=>[x+s*1.695+.201*Math.sin(k*Math.PI/8),h,.215*Math.cos(k*Math.PI/8)]
          solid.quad(slot(j,y),slot(j+.44,y),slot(j+.44,y+.067),slot(j,y+.067),0x474440)
        }
        solid.quad(bin(j,.927),bin(j+1,.927),cap(0,.927,1.695),cap(0,.927,1.695),ink)
      }
      block(x+s*1.625,0,.305)
      for(const u of [-.98,.98])box(x+u,.293,s*1.062,.154,.091,.53,steel)
      const seat=[[.89,.887],[.51,.984],[.438,1.054],[.446,1.428],[.398,1.448]]
      for(const i of [-1.5,-.5,.5,1.5]){
        const at=(u:number,j:number)=>cross(.634*i+u,seat[j][0],seat[j][1])
        for(let j=1;j<seat.length;j++){
          const [a,b,c,d]=[at(-.253,j-1),at(.253,j-1),at(.253,j),at(-.253,j)]
          mesh.quad(a,b,c,d,0x4b4d56,[.79,.79,1.13,1.13],2,4*Math.hypot(a[1]-d[1],a[2]-d[2]))
          for(const k of sides)solid.quad(at(.253*k,j-1),at(.269*k,j-1),at(.269*k,j),at(.253*k,j),ink)
        }
        box(x+.634*i,.36,1.132*s,.068,.071,.584,ink)
        box(x+.634*i,.399,1.439*s,.533,.052,.025,ink)
      }
      for(const i of [-1,1]){
        box(x+.634*i,.43,1.323*s,.037,.19,.042,ink)
        box(x+.634*i,.615,1.158*s,.037,.037,.369,ink)
      }
    }
  }
  for(const x of maps){
    yield
    block(x,0,.57)
    box(x,0,0,.273,.113,1.08,0x525355)
    box(x,.113,0,.207,2.206,1.036,ink)
    box(x,2.32,0,.22,.025,1.047,0x898c8b)
  }
  const free=yield* mesh.finishing(group),release=islandDirectory(group,world,station,line,maps)
  return ()=>{free();release();grid?.dispose()}
}

export function* interior(room:PlatformInterior){
  const free=yield* paving(room)
  for(const s of sides){
    yield
    yield* flank(room,s)
    yield* end(room,s)
  }
  yield* pendants(room)
  const release=yield* fixtures(room)
  return ()=>{free();release()}
}
