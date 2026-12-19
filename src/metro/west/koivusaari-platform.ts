import {M300_DOORS} from '../m300/geometry.js'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {islandDirectory} from '../stations/information.js'
import type {PlatformInterior} from '../stations/interior.js'

const sides=[-1,1],crown=7.52,ink=0x1b1c22,steel=0xc4c6cb
const plinths=[7,22,37,52,67,82],directories=[14.5,59.5]

function paving({frame:{world,length,half},dots}:PlatformInterior){
  const map=paint(512,512,c=>{
    c.fillStyle='#f9f8f7';c.fillRect(0,0,512,512)
    let seed=5
    for(let i=0;i<32000;i++){
      seed=Math.imul(seed,1664525)+1013904223>>>0
      c.fillStyle=i%6?'#61575513':'#796e6b35'
      c.fillRect(seed%512,(seed>>>16)%512,1+i%2,1.3)
    }
    c.fillStyle='#70696970';c.fillRect(0,0,2,512);c.fillRect(0,0,512,2)
  })
  const floor=new Batch(world,map,undefined,([x,,z])=>[x/3,z/3])
  const light=([x,,z]:Point)=>{
    const inset=half(x)-Math.abs(z)
    const pool=Math.cos(x*Math.PI/3.2)**4
    const base=1.02+.1*pool+.06*Math.sin(z*1.6)+.49*Math.exp(-((inset-1.08)**2)/.73)
    const shadow=(xs:number[],w:number,d:number)=>Math.max(...xs.map(u=>
      Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.44)**2+(Math.max(0,Math.abs(z)-d)/.45)**2))))
    return base*(1-.79*shadow(plinths,1.36,.94)-.63*shadow(directories,.09,.43))
  }
  const marks=M300_DOORS.map(d=>length/2+d)
  const xs=[...new Set([...marks.flatMap(x=>[x-1,x+1]),...Array.from({length:193},(_,i)=>length*i/192)])].sort((a,b)=>a-b)
  const bands=[0,.32,.916,1.027,1.35,1.96,2.52,3.8,4.93,5.86,6.51]
  for(const s of sides)for(let i=1;i<xs.length;i++){
    const a=xs[i-1],b=xs[i],door=marks.some(x=>Math.abs(x-(a+b)/2)<1)
    const z=(x:number,j:number)=>j<bands.length?half(x)-bands[j]:[1.54,1.18,.82,.39,0][j-bands.length]
    for(let j=0;j<bands.length+4;j++){
      const p=(x:number,k:number):Point=>[x,0,s*z(x,k)]
      const pts=[p(a,j),p(b,j),p(b,j+1),p(a,j+1)] as const
      const color=j===1&&door?0x81645d:j>=bands.length+1&&plinths.some(x=>Math.abs(x-a)<1.9)?0x756f71:j===2?0xffdd66:0xd9d8da
      const batch=j===2?dots:floor
      batch.quad(...pts,color,pts.map(light),2*(b-a),.54)
    }
    for(const z of [1.73,2.91,2.955]){
      const p=(x:number,d:number):Point=>[x,.004,s*(z+d)]
      floor.quad(p(a,0),p(b,0),p(b,.017),p(a,.017),0x726f67)
    }
  }
  return {floor,map}
}

function relief({frame:{half,length},solid,rock,boards,sign,high}:PlatformInterior,s:number){
  const edge=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
  function band(d:number,y:number,h:number,color:number,tint=color){
    solid.quad(edge(0,y,d),edge(length,y,d),edge(length,h,d),edge(0,h,d),[color,color,tint,tint])
  }
  function soffit(y:number,a:number,b:number,color:number){
    solid.quad(edge(0,y,a),edge(length,y,a),edge(length,y,b),edge(0,y,b),color)
  }
  rock.quad(edge(0,-1.7,-4.7),edge(length,-1.7,-4.7),edge(length,3.94,-4.7),edge(0,3.94,-4.7),0x393435,[.24,.24,.84,.84],17,1)
  band(0,-1.54,0,0x78797e)
  band(-.011,-.21,-.01,0xcac7c1)
  band(-4.46,-.57,-.46,0x876635)
  band(-4.47,.34,.382,0x625e60)
  soffit(3.91,-4.7,-.018,0x15141a)
  band(-.018,2.32,3.91,ink)
  soffit(2.32,-.018,.33,0xffeee0)
  band(.33,2.32,3.13,0x282939)
  band(.34,2.37,2.69,0xf5f9ff)
  band(.34,2.69,3.01,0xd91f20)
  band(.345,3.055,3.123,0x424149,0x191c25)
  soffit(3.13,-.018,.47,0x242431)
  band(.47,3.13,3.22,0x171b26)
  for(let i=0;i<8;i++){
    const x=(i+.5)*length/8
    sign(edge(x+s*2.99,2.37,.352),edge(x-s*2.99,2.37,.352),.64,boards.ribbon(s,x,length))
  }
  const count=Math.round(length/.57),steps=high?10:6
  const cool=[0x548ccd,0x91c6ff,0xb1ccff,0xb7d2f3,0x7890b4]
  const profile=(t:number)=>cool[Math.round(4*t)]
  const back=(t:number)=>3.13+(crown-3.13)*t
  for(let k=0;k<4;k++)band(.018,back(k/4),back((k+1)/4),cool[k],cool[k+1])
  for(let i=0;i<count;i++){
    const x=(i+.5)*length/count
    const skin=(t:number)=>.54+.34*t+.15*Math.sin(6.7*t-1.17)+.13*Math.sin(.53*x-3.8*t)+.06*Math.sin(.21*x+9*t)
    const p=(t:number,u:number,d=skin(t))=>edge(x+u,back(t),d)
    const shade=(t:number)=>.62+.46*Math.exp(-((t-.21)**2)/.085)+.14*Math.sin(.57*x+t*3)
    for(let j=0;j<steps;j++){
      const a=j/steps,b=(j+1)/steps
      for(const k of sides){
        const d=k*.042
        solid.quad(p(a,d,.018),p(a,d),p(b,d),p(b,d,.018),[profile(a),0xd3e6ff,0xdbe7ff,profile(b)],
          [.26,shade(a),shade(b),.26])
      }
      const l=.76+.18*Math.cos(6.4*a+.2*x)
      solid.quad(p(a,-.042),p(a,.042),p(b,.042),p(b,-.042),0xe8e5e3,[l,l*.72,l*.78,l])
    }
    solid.quad(p(0,-.042),p(0,.042),p(0,.042,.018),p(0,-.042,.018),0xb6d6ff)
  }
}

function ceiling({solid,rock,high,frame:{length,half}}:PlatformInterior){
  const box=solid.box.bind(solid)
  const p=(x:number,z:number):Point=>[x,crown,z*(half(x)-.015)]
  rock.quad(p(0,-1),p(length,-1),p(length,1),p(0,1),0x222637,undefined,length/4,4)
  function drum(x:number,y:number,z:number,r:number){
    const n=r>1?high?32:20:high?10:6
    const edge=(j:number,t:number,h:number):Point=>[x+r*t*Math.cos(j*2*Math.PI/n),h,z+r*t*Math.sin(j*2*Math.PI/n)]
    for(let j=0;j<n;j++){
      const shade=.55+.45*Math.sin(j*6.28/n)**2
      solid.quad(edge(j,1,y),edge(j+1,1,y),edge(j+1,1,crown),edge(j,1,crown),0x14141e,[shade,shade,.46,.54])
      solid.quad(edge(j,1,y),edge(j+1,1,y),edge(j+1,.78,y+.037),edge(j,.78,y+.037),0x545861,[.18,.22,shade,.92])
      solid.quad(edge(j,.78,y+.037),edge(j+1,.78,y+.037),[x,y+.037,z],[x,y+.037,z],0xf1fbff,[.81,.81,1.5,1.5])
    }
  }
  for(const x of plinths)drum(x,4.54,0,1.12)
  for(const s of sides){
    for(const z of [1.77,4.49])box(length/2,crown-.11,s*z,length,.11,.08,0x535569)
    for(let i=0;i<30;i++){
      const x=(i+.5)*length/30
      drum(x,crown-.82,s*3.13,.14)
      drum(x,crown-.82,s*5.87,.14)
    }
    const x=length*11.5/24
    box(x,3.8,s*(half(x)-2.57),.086,.072,4.44,ink)
    for(const d of [2.28,4.72])box(x,3.84,s*(half(x)-d),.048,crown-3.84,.048,0x343542)
  }
  for(const x of [0,length]){
    const f=x===0?1:-1,w=half(x)
    const panel=(a:number,b:number,y:number,h:number,c:number,d=0)=>{
      const at=(z:number,u:number):Point=>[x+d*f,u,z]
      solid.quad(at(a,y),at(b,y),at(b,h),at(a,h),c,[.64,.64,1,.97])
    }
    panel(-w,w,0,4.24,0x262834)
    panel(-w,w,4.24,crown,0xd6d2c8)
    for(let i=-3;i<=3;i++){
      const z=2.06*i
      for(let j=0;j<20;j++){
        const at=(k:number,r:number,d:number):Point=>[x+f*d,5.57+r*Math.cos(k*Math.PI/10),z+r*Math.sin(k*Math.PI/10)]
        solid.quad(at(j,.43,.031),at(j+1,.43,.031),at(j+1,.33,.13),at(j,.33,.13),0x737372)
        solid.quad(at(j,.33,.13),at(j+1,.33,.13),[x+.015*f,5.57,z],[x+.015*f,5.57,z],ink)
      }
    }
    for(const s of sides)panel(s*w,s*(w+4.7),3.91,crown,0x1b1c26)
    if(x===0){
      for(let i=-5;i<=5;i++){
        const z=1.27*i
        panel(z-.62,z+.62,0,2.58,0x686772,.05)
        box(.057,0,z-.626,.079,2.58,.054,steel)
        panel(z-.61,z+.61,1,1.04,steel,.096)
        panel(z-.61,z+.61,2.62,3.89,0x45495a,.052)
      }
      box(.071,2.58,0,.122,.17,14,steel)
    }
  }
}

function furniture({frame:{world},block,solid,station,line,group}:PlatformInterior){
  const grid=paint(128,128,c=>{
    c.fillStyle='#eeeef1';c.fillRect(0,0,128,128)
    c.fillStyle='#717278'
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)c.fillRect(i*8,j*8,6.3,6.3)
  })
  const steelMesh=new Batch(world,grid),box=solid.box.bind(solid)
  for(const x of plinths){
    for(let i=-2;i<=2;i++)for(const s of sides)block(x+i*.58,s*.56,.73)
    box(x,0,0,2.77,.12,1.43,0x948f8e)
    box(x,.12,0,2.84,2.81,1.51,0x32353c)
    box(x,2.44,0,2.93,.11,1.582,0x838388)
    box(x,2.46,0,2.946,.069,1.6,0xfffcf6)
    for(const s of sides){
      const cross=(u:number,y:number,d=.763):Point=>[x+u,y,s*d]
      const end=(u:number,y:number,d=1.43):Point=>[x+s*d,y,u]
      for(const [a,b,l,h] of [[.12,.84,.63,.89],[.86,1.63,.88,.94],[1.65,2.43,.88,1.58],[2.57,2.93,1.35,.67]]){
        for(let i=-1;i<=1;i++){
          const left=i*.94-.46,right=i*.94+.46
          steelMesh.quad(cross(left,a),cross(right,a),cross(right,b),cross(left,b),steel,[l,l,h,h],2,(b-a)*2)
        }
        steelMesh.quad(end(-.75,a),end(.75,a),end(.75,b),end(-.75,b),steel,[l,l,h,h],3.2,(b-a)*2)
      }
      box(x+1.452*s,1.01,0,.04,.62,.31,0xbfbfc6)
      box(x+1.481*s,1.31,0,.03,.19,.17,0x28272f)
      box(x+1.473*s,1.67,0,.045,.23,.23,0xcb2627)
      const call=(v:number,z:number):Point=>[x+1.499*s,1.785+v,z]
      solid.quad(call(-.08,-.051),call(-.056,-.077),call(.071,.047),call(.047,.071),0xfffaf1)
      for(const k of sides)box(x+1.499*s,1.764+k*.055,k*.053,.018,.046,.057,0xfffaf1)
      for(const k of [-.04,0,.04])box(x+1.5*s,1.405+k,0,.013,.012,.123,steel)
      for(const u of [-.93,.93])box(x+u,.282,s*.977,.12,.08,.56,ink)
      for(let j=0;j<5;j++){
        const mid=(j-2)*.526
        const seat=[[.94,.802],[.91,.833],[.50,.93],[.423,.987],[.44,1.34],[.39,1.36]]
        for(let k=1;k<seat.length;k++){
          const at=(d:number,i:number)=>cross(mid+d,seat[i][0],seat[i][1])
          const [a,b,c,d]=[at(-.24,k-1),at(.24,k-1),at(.24,k),at(-.24,k)]
          steelMesh.quad(a,b,c,d,0x454954,[.83,.83,1.12,1.12],2,4*Math.hypot(a[1]-d[1],a[2]-d[2]))
          for(const direction of sides)solid.quad(at(.24*direction,k-1),at(.25*direction,k-1),at(.25*direction,k),at(.24*direction,k),ink)
        }
        box(x+mid,.35,s*1.093,.049,.066,.49,ink)
      }
    }
  }
  for(const x of directories){
    block(x,0,.56)
    box(x,0,0,.27,.11,1.09,0x535363)
    box(x,.11,0,.21,2.18,1.045,ink)
    box(x,2.289,0,.238,.031,1.07,0x576378)
  }
  const free=steelMesh.finish(group),release=islandDirectory(group,world,station,line,directories)
  return ()=>{free();release();grid.dispose()}
}

export function interior(room:PlatformInterior){
  const {floor,map}=paving(room)
  const release=floor.finish(room.group)
  for(const s of sides)relief(room,s)
  ceiling(room)
  const free=furniture(room)
  return ()=>{free();release();map.dispose()}
}
