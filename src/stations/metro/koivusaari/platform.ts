import {M300_DOORS} from '../../../vehicles/m300/geometry.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {signSymbol,bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {batchArtwork,paint,polished} from '../../parts/platforms/finishes.js'
import {islandDirectory} from '../../parts/platforms/information.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

const sides=[-1,1],crown=8.05,ink=0x1b1c22,steel=0xc4c6cb
const plinths=[9,23,37,54,68,82],directories=[12.3,33.9,45.5,57.1,78.7]
const seated=(x:number)=>x<37||x>54

function* paving({frame:{world,length,half},dots}:PlatformInterior){
  const map=batchArtwork(512,512,function*(c){
    c.fillStyle='#f9f8f7';c.fillRect(0,0,512,512)
    let seed=5
    for(let i=0;i<32000;i++){
      if(i%4000===0)yield
      seed=Math.imul(seed,1664525)+1013904223>>>0
      c.fillStyle=i%6?'#61575513':'#796e6b35'
      c.fillRect(seed%512,(seed>>>16)%512,1+i%2,1.3)
    }
    c.fillStyle='#716c6669'
    for(let i=0;i<512;i+=128){
      c.fillRect(i,0,1.3,512)
      c.fillRect(0,i,512,1.3)
    }
  })
  const floor=Batch.platformFloor(world,map,([x,,z])=>[x/3,z/3])
  const light=([x,,z]:Point)=>{
    const inset=half(x)-Math.abs(z)
    const pool=Math.cos(x*Math.PI/3.2)**4
    const base=.47+.16*pool+.052*Math.sin(z*1.6)+1.08*Math.exp(-((inset-1.08)**2)/1.07)
    const shadow=(xs:number[],w:number,d:number)=>Math.max(...xs.map(u=>
      Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.44)**2+(Math.max(0,Math.abs(z)-d)/.45)**2))))
    return base*(1-.79*shadow(plinths,1.36,.94)-.63*shadow(directories,.09,.43))
  }
  const marks=M300_DOORS.map(d=>length/2+d)
  const xs=[...new Set([...marks.flatMap(x=>[x-1,x+1]),...Array.from({length:193},(_,i)=>length*i/192)])].sort((a,b)=>a-b)
  const bands=[0,.32,.916,1.027,1.35,1.96,2.52,3.8,4.93,5.86,6.51]
  for(const s of sides)for(let i=1;i<xs.length;i++){
    yield
    const a=xs[i-1],b=xs[i],door=marks.some(x=>Math.abs(x-(a+b)/2)<1)
    const z=(x:number,j:number)=>j<bands.length?half(x)-bands[j]:[1.54,1.18,.82,.39,0][j-bands.length]
    for(let j=0;j<bands.length+4;j++){
      yield
      const p=(x:number,k:number):Point=>[x,0,s*z(x,k)]
      const pts=[p(a,j),p(b,j),p(b,j+1),p(a,j+1)] as const
      const color=j===1&&door?0x605e5a:j>=bands.length&&plinths.some(x=>seated(x)&&Math.abs(x-a)<1.63)?0x8e8d91:j===2?0xffdd66:0xdedbd6
      const batch=j===2?dots:floor
      batch.quad(...pts,color,pts.map(light),2*(b-a),.54)
    }
    if(s<0&&a<90.25){
      const p=(x:number,z:number):Point=>[x,.003,z]
      const end=Math.min(b,90.25)
      floor.quad(p(a,-3.39),p(end,-3.39),p(end,-2.99),p(a,-2.99),0x39383f,[.81,.94,.87,.96])
    }
    for(const z of [1.73,2.91,2.955]){
      yield
      const p=(x:number,d:number):Point=>[x,.004,s*(z+d)]
      floor.quad(p(a,0),p(b,0),p(b,.017),p(a,.017),0x726f67)
    }
  }
  const [x,,z]=world([0,0,0]),[u,,v]=world([length,0,0])
  const axis=[(u-x)/length,(v-z)/length]
  return {floor,map,axis}
}

function* relief({frame:{half,length},solid,rock,boards,sign,high}:PlatformInterior,s:number){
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
  band(.34,2.37,2.69,bandWhite)
  band(.34,2.69,3.01,bandRed)
  band(.345,3.055,3.123,0x424149,0x191c25)
  soffit(3.13,-.018,.47,0x242431)
  band(.47,3.13,3.22,0x171b26)
  for(let i=0;i<8;i++){
    yield
    const x=(i+.5)*length/8
    sign(edge(x+s*2.99,2.37,.352),edge(x-s*2.99,2.37,.352),.64,boards.ribbon(s,x,length))
  }
  const count=Math.round(length/.72),steps=high?10:6
  const cool=[0x358bff,0x2061dc,0x2d437f,0x363557,0x212433]
  const profile=(t:number)=>cool[Math.round(4*t)]
  const back=(t:number)=>3.13+(crown-3.13)*t
  for(let k=0;k<4;k++)band(.018,back(k/4),back((k+1)/4),cool[k],cool[k+1])
  for(let i=0;i<count;i++){
    yield
    const x=(i+.5)*length/count
    const bend=.34+.21*Math.cos(x*.24)+.055*Math.sin(x*.72)
    const skin=(t:number)=>.47+.45*Math.exp(-((t-bend)**2)/.078)+.12*Math.sin(.32*x-4*t)
    const p=(t:number,u:number,d=skin(t))=>edge(x+u,back(t),d)
    const shade=(t:number)=>.17+1.02*Math.exp(-((t-.09)**2)/.081)+.05*Math.sin(.57*x+t*3)
    for(let j=0;j<steps;j++){
      yield
      const a=j/steps,b=(j+1)/steps
      for(const k of sides){
        const d=k*.042
        solid.quad(p(a,d,.018),p(a,d),p(b,d),p(b,d,.018),[profile(a),0x92baff,0x9cbaff,profile(b)],
          [.47,shade(a),shade(b),.47])
      }
      const l=.63+.14*Math.cos(6.4*a+.2*x)
      solid.quad(p(a,-.042),p(a,.042),p(b,.042),p(b,-.042),0xfff6ea,[l,l*.72,l*.78,l])
    }
    solid.quad(p(0,-.042),p(0,.042),p(0,.042,.018),p(0,-.042,.018),0xb6d6ff)
  }
}

function* ceiling({solid,rock,high,frame:{length,half}}:PlatformInterior){
  const box=solid.box.bind(solid)
  const p=(x:number,z:number):Point=>[x,crown,z*(half(x)-.015)]
  rock.quad(p(0,-1),p(length,-1),p(length,1),p(0,1),0x172343,undefined,length/4,4)
  function drum(x:number,y:number,z:number,r:number){
    const n=r>.5?high?32:20:high?10:6
    const edge=(j:number,t:number,h:number):Point=>[x+r*t*Math.cos(j*2*Math.PI/n),h,z+r*t*Math.sin(j*2*Math.PI/n)]
    for(let j=0;j<n;j++){
      const shade=.64+1.23*Math.sin(j*6.28/n)**2
      solid.quad(edge(j,1,y),edge(j+1,1,y),edge(j+1,1,crown),edge(j,1,crown),0x1b1b25,[shade,shade,.56,.63])
      solid.quad(edge(j,1,y),edge(j+1,1,y),edge(j+1,.78,y+.037),edge(j,.78,y+.037),0x545861,[.18,.22,shade,.92])
      solid.quad(edge(j,.78,y+.037),edge(j+1,.78,y+.037),[x,y+.037,z],[x,y+.037,z],0xf1fbff,[.81,.81,1.5,1.5])
    }
  }
  for(const x of plinths)drum(x,4.54,0,.98)
  for(const s of sides){
    yield
    for(const z of [1.77,4.49])box(length/2,crown-.11,s*z,length,.11,.083,0x606075)
    for(let i=0;i<24;i++){
      yield
      const x=(i+.5)*length/24
      drum(x,crown-.82,s*3.13,.14)
      drum(x,crown-.82,s*5.87,.14)
    }
    const x=length*11.5/24
    box(x,3.8,s*(half(x)-2.57),.086,.072,4.44,ink)
    for(const d of [2.28,4.72])box(x,3.84,s*(half(x)-d),.048,crown-3.84,.048,0x343542)
  }
  for(const x of [0,length]){
    yield
    const f=x===0?1:-1,w=half(x)
    const panel=(a:number,b:number,y:number,h:number,c:number,d=0)=>{
      const at=(z:number,u:number):Point=>[x+d*f,u,z]
      solid.quad(at(a,y),at(b,y),at(b,h),at(a,h),c,[.64,.64,1,.97])
    }
    const inset=x===0?0:5
    panel(-w,w,0,inset?crown:4.24,0x262834)
    panel(-w,w,4.24,crown,0x5c595a,inset)
    for(const z of [-5.59,-3.56,-1.53,1.53,3.56,5.59]){
      yield
      for(let j=0;j<20;j++){
        const at=(k:number,r:number,d:number):Point=>[x+f*(inset+d),5.57+r*Math.cos(k*Math.PI/10),z+r*Math.sin(k*Math.PI/10)]
        solid.quad(at(j,.43,.031),at(j+1,.43,.031),at(j+1,.33,.13),at(j,.33,.13),0x90928d,[.65,.69,1.37,1.14])
        solid.quad(at(j,.33,.13),at(j+1,.33,.13),[x+f*(inset+.015),5.57,z],[x+f*(inset+.015),5.57,z],ink)
      }
    }
    for(const s of sides)panel(s*w,s*(w+4.7),3.91,crown,0x1b1c26)
    if(x===0){
      const onGlass=(u:number,z:number,y:number):Point=>[u,y,z]
      for(let i=-6;i<=6;i++){
        const z=1.07*i
        const pane=(a:number,b:number,c:number,t:number,l:number,d:number)=>{
          const at=(k:number,h:number)=>onGlass(d,z+k,h)
          solid.quad(at(-.535,a),at(.535,a),at(.535,b),at(-.535,b),[c,c,t,t],[l,l*.72,1.09,.86])
        }
        pane(.07,.96,0x8e8882,0x444749,.97,.05)
        pane(.96,2.31,0x404547,0x13181e,.84,.05)
        pane(3.21,4.24,0x353942,0x15252a,.82,.055)
        box(.088,0,z-.535,.115,4.24,.082,steel)
        box(.136,0,z,.1,.091,1.06,steel)
        const handle=z+(i%2===0?.37:-.37)
        box(.18,.67,handle,.037,.66,.031,0xcacdd0)
        for(const y of [.68,1.29])box(.143,y,handle,.085,.033,.031,steel)
        for(let j=-4;j<=4;j++)for(const h of [.92,1.28])box(.078,h,z+j*.11,.014,.026,.032,0xbac0c3)
        if(i%2===0)panel(z-.28,z+.29,3.94,3.97,0xcad3e6,.094)
      }
      box(.088,0,6.955,.115,4.24,.082,steel)
      box(.197,2.32,0,.38,.91,14.12,steel)
      for(const x of [.62,.71,.80])for(let j=-76;j<=76;j++){
        const z=j*.09
        solid.quad([x-.015,.006,z],[x,.006,z-.015],[x+.015,.006,z],[x,.006,z+.015],0x706f69)
      }
      panel(-7.02,7.02,2.47,2.78,bandWhite,.39)
      panel(-7.02,7.02,2.78,3.09,bandRed,.39)
      for(const z of [-5.4,-1.8,1.8,5.4])box(.25,2.308,z,.18,.018,1.65,0xfffaf0)
    }
  }
}

function* furniture({frame:{world},block,solid,station,line,group}:PlatformInterior){
  const grid=paint(128,128,c=>{
    c.fillStyle='#eeeef1';c.fillRect(0,0,128,128)
    c.fillStyle='#717278'
    for(let i=0;i<16;i++)for(let j=0;j<16;j++)c.fillRect(i*8,j*8,6.3,6.3)
  })
  const plate=paint(512,512,c=>{
    c.fillStyle='#f8f6ed';c.fillRect(0,0,512,512)
    c.fillStyle='#cf2320';c.fillRect(0,0,256,256)
    c.fillStyle='#0c2761';c.fillRect(256,0,256,256)
    c.fillStyle='#ffffff';c.fillRect(55,111,146,78);c.fillRect(92,53,72,48)
    c.font='bold 206px Arial';c.fillText('↓',321,191)
    c.fillStyle='#111318';c.textAlign='center'
    for(const [i,t] of ['Hätäpysäytys','Nödstopp','Emergency Stop'].entries()){
      c.font=(i?'':'bold ')+'58px Arial';c.fillText(t,256,330+i*73,462)
    }
  })
  const steelMesh=new Batch(world,grid),emergency=new Batch(world,plate),box=solid.box.bind(solid)
  const exits=paint(256,128,c=>{
    signSymbol(c,'escapeUp',0,0,128)
    signSymbol(c,'escape',128,0,128)
  })
  const escape=new Batch(world,exits)
  for(const z of [-3.21,3.21]){
    yield
    escape.quad([.401,2.48,z-.29],[.401,2.48,z+.29],[.401,2.77,z+.29],[.401,2.77,z-.29],0xffffff)
  }
  function bin(x:number,s:number){
    const p=(j:number,y:number,r=.259):Point=>[x+s*(1.46+r*Math.sin(j*Math.PI/12)),y,r*Math.cos(j*Math.PI/12)]
    block(x+s*1.54,0,.32)
    for(let j=0;j<12;j++){
      const lit=(k:number)=>.33+.94*Math.sin(k*.67)**4
      steelMesh.quad(p(j,.22),p(j+1,.22),p(j+1,.88),p(j,.88),steel,[lit(j),lit(j+1),lit(j+1),lit(j)],.13,1.2)
      solid.quad(p(j,.88),p(j+1,.88),p(j+1,.92),p(j,.92),ink)
      solid.quad(p(j,.92),p(j+1,.92),p(j+1,.92,0),p(j,.92,0),0x111217)
    }
  }
  for(const x of plinths){
    yield
    const seats=seated(x)
    for(let i=-2;i<=2;i++)for(const s of sides)block(x+i*.58,s*(seats?.56:.35),seats?.73:.51)
    box(x,0,0,2.77,.12,1.43,0x948f8e)
    box(x,.12,0,2.84,2.81,1.51,0x32353c)
    box(x,2.44,0,2.93,.11,1.582,0x838388)
    box(x,2.46,0,2.946,.069,1.6,0xfffcf6)
    for(const s of sides){
      yield
      const cross=(u:number,y:number,d=.763):Point=>[x+u,y,s*d]
      const end=(u:number,y:number,d=1.43):Point=>[x+s*d,y,u]
      for(const [a,b,l,h] of [[.12,.84,.63,.89],[.86,1.63,.88,.94],[1.65,2.43,.88,1.58],[2.57,2.93,1.35,.67]]){
        for(let i=-1;i<=1;i++){
          const left=i*.94-.46,right=i*.94+.46
          const lit=seats&&a>.84&&b<2.44
          steelMesh.quad(cross(left,a),cross(right,a),cross(right,b),cross(left,b),lit?0xffdaa3:0x9ca1ac,
            lit?[1.21*l,1.18*l,1.48*h,1.5*h]:[l,l,h,h],2,(b-a)*2)
        }
        steelMesh.quad(end(-.75,a),end(.75,a),end(.75,b),end(-.75,b),0x9799a3,[l,l,h,h],3.2,(b-a)*2)
      }
      for(const f of sides){
        box(x+1.414*f,.13,s*.764,.04,2.8,.046,steel)
        box(x+1.414*f,.81,s*.759,.03,1.63,.036,0xe8e8d9)
      }
      box(x,1.67,s*.77,2.79,.019,.016,0xffedce)
      box(x,2.42,s*.782,2.87,.036,.034,0xfff4d7)
      if(seats)bin(x,s)
      else{
        box(x+1.439*s,1,0,.085,.99,.42,0x747678)
        box(x+1.452*s,1.01,0,.071,.62,.31,0xbfbfc6)
        box(x+1.18*s,2.16,s*1.11,.043,.66,.66,ink)
        for(const f of sides){
          const at=(u:number,y:number):Point=>[x+1.18*s+f*.024,y,s*1.11-u*f]
          emergency.quad(at(-.32,2.17),at(.32,2.17),at(.32,2.81),at(-.32,2.81),0xffffff)
        }
        for(const h of [2.28,2.68])box(x+1.18*s,h,s*.805,.041,.039,.123,steel)
        box(x+1.489*s,1.31,0,.03,.19,.17,0x28272f)
        box(x+1.473*s,1.67,0,.045,.23,.23,0xcb2627)
        const call=(v:number,z:number):Point=>[x+1.499*s,1.785+v,z]
        solid.quad(call(-.08,-.051),call(-.056,-.077),call(.071,.047),call(.047,.071),0xfffaf1)
        for(const k of sides)box(x+1.499*s,1.764+k*.055,k*.053,.018,.046,.057,0xfffaf1)
        for(const k of [-.04,0,.04])box(x+1.5*s,1.405+k,0,.013,.012,.123,steel)
        continue
      }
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
        if(j===0||j===4){
          const u=mid+(j-2)*.123
          box(x+u,.596,s*1.091,.028,.032,.454,ink)
          box(x+u,.41,s*1.306,.028,.19,.029,ink)
        }
      }
    }
  }
  for(const x of directories){
    yield
    block(x,0,.56)
    box(x,0,0,.27,.11,1.09,0x535363)
    box(x,.11,0,.21,2.18,1.045,ink)
    box(x,2.289,0,.238,.031,1.07,0x576378)
  }
  const free=yield* steelMesh.finishing(group),labels=yield* emergency.finishing(group),green=yield* escape.finishing(group),release=islandDirectory(group,world,station,line,directories)
  return ()=>{free();release();labels();green();exits.dispose();plate.dispose();grid.dispose()}
}

export function* interior(room:PlatformInterior){
  const {floor,map,axis}=yield* paving(room)
  const nearest=(s:string)=>plinths.map(x=>`abs(${s}-${x}.)`).reduce((a,b)=>`min(${a},${b})`)
  const release=polished(floor,room.group,axis,`
    vec2 p = vMapUv*3.;
    vec2 ray = eyeRay.xz / max(.06,-eyeRay.y);
    float scatter = .035*sin(p.x*21.)+.037*sin(p.y*18.-p.x*7.);
    vec2 hit = p+ray*(2.68+scatter);
    float edge = 8.44-hit.x*.0048;
    float depth = abs(hit.y)-edge;
    float strip = 1.-smoothstep(.06,.68,abs(depth));
    float glow = (1.-smoothstep(.1,2.1,abs(depth)))*.82;
    vec3 fascia = mix(vec3(1.,.96,.89),vec3(.86,.06,.03),smoothstep(-.18,.18,depth));
    vec3 sheen = (strip*fascia+vec3(.14,.37,.98)*glow)*step(0.,hit.x)*step(hit.x,96.);
    vec2 lamp = p+ray*(4.54+scatter);
    float drum = length(vec2(${nearest('lamp.x')},lamp.y));
    sheen += vec3(.79,.88,1.)*(1.-smoothstep(.25,1.66,drum))*step(0.,lamp.x)*step(lamp.x,96.);
    vec2 rail = p+ray*(2.46+scatter);
    float bench = ${nearest('rail.x')};
    sheen += vec3(1.,.83,.56)*(1.-smoothstep(.05,.46,abs(abs(rail.y)-.8)))*(1.-smoothstep(1.3,1.65,bench));
    float lampBeam = smoothstep(5.41,7.17,abs(p.y));
    outgoingLight *= mix(vec3(1.),vec3(1.15,1.08,.82),lampBeam);
    outgoingLight += sheen*(.25+.46*pow(1.-abs(normalize(eyeRay).y),2.))*outgoingLight.r;
  `)
  for(const s of sides)yield* relief(room,s)
  yield* ceiling(room)
  const free=yield* furniture(room)
  return ()=>{free();release();map.dispose()}
}
