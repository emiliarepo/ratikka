import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {Batch,kamppiWestEnd,type Point} from '../../parts/platforms/frame.js'
import {initialLevel,onScreen} from '../../../render/levels.js'
import {liftNose} from './west-lift.js'
import {paint} from '../../parts/platforms/finishes.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {cavern,cornerRadius as radius,coreEnd,coreHalf,coreStart,east,terminalArch,terminalHalf,west} from './cavern.js'
import {contactShadows,polishedFloor} from './materials.js'
import {adverts,type Adverts} from '../../parts/adverts/index.js'
import {graphics,terminalWall,type PrintPanel} from './graphics.js'

const iron=0x323135,steel=0xa9a7a5,white=0xfffaeb
const sides=[-1,1],ultra=initialLevel.passes===3
const bell=(n:number)=>Math.exp(-n*n)

function* paving({group,frame:{length,world,half},maps,high,solid}:PlatformInterior){
  const stone=paint(512,512,c=>{
    c.fillStyle='#fffcf8';c.fillRect(0,0,512,512)
    c.globalAlpha=ultra?.14:.73;c.drawImage(maps.stone.image,0,0)
    c.globalAlpha=.32;c.fillStyle='#756969'
    for(let i=0;i<512;i+=64){
      c.fillRect(i,0,1.3,512);c.fillRect(0,i,512,1.3)
    }
  })
  const floor=Batch.platformFloor(world,stone,([x,,z])=>[x/2.56,z/2.56],{tiles:[8,8],polish:.68})
  const fall=(x:number,z:number)=>{
    const lamps=Math.abs(z)-13.81
    const l=(ultra?.53:.14)+.25*bell(lamps/3.1)+.14*bell(lamps/1.58)
    const gleam=.31*bell((Math.abs(lamps)-1.65)/.72)+.18*bell((Math.abs(z)-9.8)/.71)
    const crossing=(bell((x-22)/7)+bell((x-84)/6))*.27
    const wall=x<west||x>east?z<0?coreHalf:liftNose(x):undefined
    const shadow=wall?bell((Math.abs(z)-wall)/.54):0
    const entrance=bell((x-west)/2.32)+bell((x-east)/2.04)
    const shade=entrance*(Math.abs(z)<coreHalf?.18:.09)
    const landing=1.09*bell((x-west-.28)/3.4)*bell(z/4.3)+.49*bell((x-east+1.24)/3)*bell((z-2.95)/2.05)
    return (l+crossing+gleam+landing)*(1-.77*shadow)*(1-shade)
  }
  for(const k of sides){
    yield
    const cuts=[0,2.4,3.38,4.52,7.94,8.4,8.64,9.23,9.9,10.96,11.67,12,12.16,12.37,12.68,13.85,14.95,15.31,15.46,15.65]
    const n=high?228:114,dx=(length-kamppiWestEnd)/n
    for(let i=0;i<n;i++){
      yield
      const a=kamppiWestEnd+i*dx,b=a+dx
      const band=(l:number,r:number,c:number,edge=false)=>{
        const p=(x:number,w:number):Point=>[x,0,k*(edge?half(x)-w:w)]
        const q=[p(a,l),p(b,l),p(b,r),p(a,r)] as const
        floor.quad(...q,c,q.map(([x,,z])=>fall(x,z)))
      }
      for(let j=1;j<cuts.length;j++)band(cuts[j-1],cuts[j],ultra?0xf4eadb:0xfff8ef)
      const p=(x:number,d:number):Point=>[x,0,k*(half(x)-d)]
      const q:Point[]=[[a,0,k*15.65],[b,0,k*15.65],p(b,.88),p(a,.88)]
      floor.quad(q[0],q[1],q[2],q[3],ultra?0xf4eadb:0xfff8ef,q.map(([x,,z])=>fall(x,z)))
      band(.88,.77,0xf2bc59,true)
      band(.77,.43,0x444348,true)
      band(.43,0,0xfaf3ec,true)
    }
    solid.box(length/2,.001,k*10.8,length,.003,.012,0x857a70)
    for(let x=6;x<length;x+=12){
      yield
      solid.box(x,.002,k*11.34,.23,.004,.23,0x625e5a)
      solid.box(x,.002,k*11.34,.206,.006,.205,0x928982)
      solid.box(x,.003,k*12.44,.009,.002,7.14,0x857a70)
    }
  }
  const free=yield* floor.finishing(group)
  polishedFloor(group,world,'island')
  return ()=>{free();stone.dispose()}
}

function* tracks({frame:{length,half},solid:b,sign,boards,high}:PlatformInterior,k:number,ads:Adverts){
  const p=(x:number,y:number,d=0):Point=>[x,y,k*(21.55-d)]
  const spans=[[kamppiWestEnd,-40],[-40,-30],[-30,-20],[-20,0],[0,length]]
  const band=(y:number,h:number,c:number,d=0,g=.9)=>{
    for(const [a,r] of spans)b.quad(p(a,y,d),p(r,y,d),p(r,y+h,d),p(a,y+h,d),c,[g*.65,g*.65,g,g])
  }
  band(-1.6,4.64,0x60595a)
  band(.32,1.98,0x393638,.03)
  for(const [y,ink] of [[2.34,bandWhite],[2.58,bandRed]])for(const [a,r] of spans)
    b.quad(p(a,y,.09),p(r,y,.09),p(r,y+.24,.09),p(a,y+.24,.09),ink)
  band(-.65,.125,0xdbad49,.095)
  for(const y of [-.32,-.21,.17,2.29,2.84])band(y,.05,iron,.081)
  const edge=(x:number,y:number):Point=>[x,y,k*half(x)]
  for(const [a,r] of spans)b.quad(edge(a,0),edge(r,0),edge(r,-1.58),edge(a,-1.58),0x6a6661,[1,1,.24,.24])
  for(let i=-4;i<10;i++){
    yield
    const m=i*12+6
    sign(p(m+k*2.4,2.34,.111),p(m-k*2.4,2.34,.111),.48,boards.ribbon(k,m,0))
    if(i===2||i===7)for(const d of [-1.45,0,1.45]){
      const u=m+d
      b.box(u,.56,k*21.29,1.43,2.75,.28,iron)
      b.box(u,.59,k*21.14,1.36,2.66,.08,steel)
      ads.frame(p(u+k*.64,.65,.501),p(u-k*.64,.65,.501),2.52)
    }
    else if(i%3===1)sign(p(m+k*2.6,.68,.099),p(m-k*2.6,.68,.099),1.08,boards.diagram)
    else for(let j=0;j<20;j++){
      const x=m-2.85+j*.285
      b.quad(p(x,.39,.045),p(x+.274,.39,.045),p(x+.274,2.1,.045),p(x,2.1,.045),0x6a6866,[.43,.44,.68,.66])
    }
    for(const s of sides){
      yield
      const x=m+s*4.3
      for(const d of i%3===1?[]:s<0?[-.71,.71]:[0]){
        const u=x+d
        b.box(u,.48,k*21.48,1.4,1.65,.07,0x898581)
        ads.frame(p(u+k*.652,.52,.123),p(u-k*.652,.52,.123),1.56)
      }
      b.box(x,-.61,k*21.415,.063,1.06,.062,iron)
      if(high)for(let y=-.45;y<.12;y+=.13)b.box(x,y,k*21.407,.116,.044,.18,0x1b1b1f)
    }
  }
  for(const [x,s] of [[kamppiWestEnd,1],[length,-1]]){
    yield
    const landing=k>0&&x===kamppiWestEnd
    const inner=landing?7.8:coreHalf,z=half(x)
    if(landing)b.box(x+.04,2.875,5.75,.13,1.3,4.63,iron)
    const face=(w:number,y:number,d=.01):Point=>[x+s*d,y,w*k]
    b.quad(face(inner,0),face(z,0),face(z,4.15),face(inner,4.15),0x71675d,[.44,.27,.54,.79])
    for(let t=inner+.27;t<z-.06;t+=.61)b.box(x+s*.045,0,k*t,.065,2.73,.039,0x4a4745)
    b.box(x+s*.063,2.39,k*(z+inner)/2,.083,.32,z-inner,bandRed,true)
    b.box(x+s*.087,0,k*(z-.74),.128,2.31,1.26,0x333333)
    b.box(x+s*.155,.11,k*(z-.74),.028,2.08,1.16,0x77736a)
    b.box(x+s*.176,1.67,k*(z-.74),.024,.23,.37,0xf8eede)
    b.box(x+s*.08,0,k*(z-.118),.16,3.06,.24,iron)
    b.box(x+s*.08,1.885,k*(z-.118),.174,.135,.158,0xff4733)
    for(let j=0;j<20;j++){
      yield
      const a=z+4.7*j/20,r=a+4.7/20
      const h=(w:number)=>4.13-.19*(w-z-2.35)**2
      b.quad(face(a,h(a)),face(r,h(r)),face(r,4.18),face(a,4.18),0x343233)
    }
  }
}

function occupied({block}:PlatformInterior,l:number,r:number,a:number,b:number){
  const radius=Math.min(.57,(r-l)/2,(b-a)/2)
  const nx=Math.max(1,Math.ceil((r-l-2*radius)/(radius*1.3)))
  const nz=Math.max(1,Math.ceil((b-a-2*radius)/(radius*1.3)))
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    if(i>0&&i<nx&&j>0&&j<nz)continue
    block(l+radius+(r-l-2*radius)*i/nx,a+radius+(b-a-2*radius)*j/nz,radius)
  }
  if(Math.min(r-l,b-a)<2.3)return
  const w=Math.ceil((r-l-1)/2.8),d=Math.ceil((b-a-1)/2.8)
  for(let i=0;i<w;i++)for(let j=0;j<d;j++){
    const dx=(r-l-1)/w,dz=(b-a-1)/d
    block(l+.5+(i+.5)*dx,a+.5+(j+.5)*dz,Math.min(.5+Math.min(dx,dz)/2,Math.hypot(dx,dz)*.5))
  }
}

function* casing(room:PlatformInterior,x:number,z:number,dx:number,dz:number,print:PrintPanel,ads?:Adverts){
  const {solid:b,rock,high,sign,boards}=room
  const run=Math.hypot(dx,dz)
  const p=(u:number,y:number,d=0):Point=>[x+(u*dx-d*dz)/run,y,z+(u*dz+d*dx)/run]
  function panel(l:number,r:number,y:number,h:number,color:number,d:number,lo=.6,hi=1){
    b.quad(p(l,y,d),p(r,y,d),p(r,h,d),p(l,h,d),color,[lo,lo,hi,hi])
  }
  panel(0,run,0,3.04,0x382f2a,0)
  rock.quad(p(0,0,.027),p(run,0,.027),p(run,.72,.027),p(0,.72,.027),onScreen(0xc4b8a4,0xe7d2b1),[.59,.59,onScreen(1.05,1.21),onScreen(1.05,1.21)],run,.66)
  panel(0,run,.70,.758,iron,.047)
  const n=Math.floor(run/(high?.076:.143))
  for(let i=0;i<n;i++){
    yield
    const l=run*i/n,r=run*(i+.7)/n
    panel(l,r,.765,2.32,onScreen(0x83745a,0x9d8160),.031,.41,.76)
    if(high){
      panel(l,l+.009,.765,2.32,onScreen(0x9c8e75,0xc7ae8d),.033,.53,onScreen(1.1,1.23))
      b.quad(p(l,.765),p(l,.765,.031),p(l,2.32,.031),p(l,2.32),0x6a5746)
    }
  }
  panel(0,run,2.31,2.34,iron,.082)
  panel(0,run,2.34,2.58,bandWhite,.082,1,1)
  panel(0,run,2.58,2.82,bandRed,.082,1,1)
  panel(0,run,2.82,2.87,0xb6b0a7,.058)
  panel(0,run,2.87,3.04,0x635b52,.03,.69,.34)
  b.quad(p(0,2.315),p(run,2.315),p(run,2.315,.081),p(0,2.315,.081),0xfff4da)
  for(let i=2.4;i<run;i+=2.4)panel(i,i+.009,2.34,2.82,0xafaca7,.088)
  if(run>3.1){
    const w=Math.min(run/2-.05,2.4)
    if(dx)sign(p(run/2-w,2.34,.092),p(run/2+w,2.34,.092),.48,boards.ribbon(-dx,0,0))
    else print('enamel',p(run/2-w,2.34,.092),p(run/2+w,2.34,.092),.48)
  }
  if(ads){
    for(let j=-1;j<=1;j++){
      const u=run/2+j*1.14
      panel(u-.57,u+.57,.82,2.18,steel,.087)
      const a=p(u-.53,.86,.095),b=p(u+.53,.86,.095)
      if(j)ads.frame(a,b,1.27)
      else print('guide',a,b,1.27)
    }
  }
}

type Shadow=ReturnType<typeof contactShadows>['shadow']

function seats({solid:b,block}:PlatformInterior,x:number,z:number,k:number,shadow:Shadow,end=false){
  const at=(u:number,h:number,d:number):Point=>end?[x+k*d,h,z-u]:[x+u,h,z+k*d]
  const box=(u:number,h:number,d:number,w:number,r:number,m:number,c:number)=>{
    const [a,,v]=at(u,h,d)
    b.box(a,h,v,end?m:w,r,end?w:m,c)
  }
  shadow(x,z,.013,end?.89:2.16,end?2.16:.89)
  for(const u of [-1,0,1]){
    const [a,,v]=at(u,0,0)
    block(a,v,.64)
  }
  box(0,.348,-.067,2.88,.085,.244,0x514b44)
  for(const u of [-1.17,1.17]){
    box(u,0,-.077,.124,.345,.157,steel)
    box(u,0,-.078,.155,.05,.403,iron)
    box(u,.355,-.077,.071,.304,.071,steel)
    box(u,.654,-.018,.066,.049,.432,0xcac1b2)
  }
  const profile=[[.933,-.318,.61],[.87,-.307,1.12],[.54,-.227,.84],[.45,-.13,.61],
    [.425,.091,.93],[.467,.242,1.07],[.454,.291,1],[.398,.298,.61]]
  for(let j=-2;j<=2;j++){
    const u=j*.584
    const point=(i:number,d:number,t=0)=>at(u+d,profile[i][0]-t,profile[i][1]-t)
    for(let i=1;i<profile.length;i++){
      const l=profile[i-1][2],h=profile[i][2]
      b.quad(point(i-1,-.28),point(i-1,.28),point(i,.28),point(i,-.28),0xeac292,[l,l,h,h])
      b.quad(point(i-1,-.28,.032),point(i-1,.28,.032),point(i,.28,.032),point(i,-.28,.032),0x997355)
      for(const d of [-.28,.28])b.quad(point(i-1,d),point(i,d),point(i,d,.032),point(i-1,d,.032),0xb48e61)
    }
    box(u,.91,-.33,.56,.035,.041,0xc59668)
  }
}

function returnWall({solid:b,rock,high}:PlatformInterior,x:number,s:number,k:number,bend=radius,centre=k*(coreHalf-bend),wallTop=3.04){
  const n=Math.round(bend*Math.PI/(high?.152:.286))
  const p=(j:number,y:number,d=0):Point=>{
    const angle=Math.PI*j/(n*2)
    return [x+s*((bend+d)*Math.cos(angle)-bend),y,centre+k*(bend+d)*Math.sin(angle)]
  }
  for(let i=0;i<n;i++){
    const a=1-.28*Math.sin(i*Math.PI/n)
    const panel=(l:number,h:number,d:number,tint:number,g=1)=>
      b.quad(p(i,l,d),p(i+1,l,d),p(i+1,h,d),p(i,h,d),tint,[g*a,g*a,g,g])
    rock.quad(p(i,0,.027),p(i+1,0,.027),p(i+1,.72,.027),p(i,.72,.027),onScreen(0xc4b8a4,0xe7d2b1),[.56,.56,onScreen(.95,1),onScreen(.95,1)],(i+1)*.119,.66,0,i*.119)
    panel(.71,2.34,0,0x382f2a)
    panel(.70,.758,.047,iron)
    b.quad(p(i,.765,.031),p(i+.7,.765,.031),p(i+.7,2.32,.031),p(i,2.32,.031),onScreen(0x8a7a5f,0xad906e),[.49*a,.45*a,.89,.84])
    b.quad(p(i,.765,0),p(i,.765,.031),p(i,2.32,.031),p(i,2.32,0),0x6a5746)
    b.quad(p(i+.7,.765),p(i+.7,.765,.031),p(i+.7,2.32,.031),p(i+.7,2.32),0x6a5746)
    b.quad(p(i,2.315),p(i+1,2.315),p(i+1,2.315,.082),p(i,2.315,.082),0xfff4da)
    panel(2.31,2.34,.082,iron)
    for(const [l,h,ink] of [[2.34,2.58,bandWhite],[2.58,2.82,bandRed]])
      b.quad(p(i,l,.082),p(i+1,l,.082),p(i+1,h,.082),p(i,h,.082),ink)
    panel(2.82,2.87,.058,steel)
    panel(2.87,wallTop,.03,0x211f20)
    const c:Point=[x-s*bend,wallTop,centre]
    b.quad(p(i,wallTop),p(i+1,wallTop),c,c,0x4c4946)
  }
}

function* arcade(room:PlatformInterior,k:number,print:PrintPanel,ads:Adverts,shadow:Shadow){
  const {solid:b,high,block}=room
  const side=(a:number,r:number,d=coreHalf,maps=false)=>casing(room,k>0?a:r,k*d,(r-a)*k,0,print,maps?ads:undefined)
  yield* side(coreStart+radius,43,coreHalf,true)
  yield* side(66,coreEnd-radius,coreHalf,true)
  if(k>0){
    const nose=liftNose(kamppiWestEnd)
    yield* side(kamppiWestEnd,kamppiWestEnd+4,nose)
    yield* casing(room,kamppiWestEnd+4,nose,8,coreHalf-nose,print)
    b.box(kamppiWestEnd+6,3.04,(coreHalf+nose)/2,12.02,.16,coreHalf-nose,iron)
    for(let i=0;i<12;i++){
      const x=kamppiWestEnd+i+.5,w=coreHalf-liftNose(x)
      b.box(x,3.021,coreHalf-w/2,.987,.023,w,0xaba9a4)
      if(i%3===0)b.box(x,2.992,coreHalf-w/2,.246,.032,w*.76,white)
    }
    yield* side(kamppiWestEnd+12,west,coreHalf,true)
    yield* side(east,97.18)
    yield* side(102.08,room.frame.length,coreHalf,true)
    b.box(99.66,0,coreHalf,.985,2.38,.074,0xd4d0c0)
    b.box(99.63,2.314,coreHalf+.072,4.954,.718,.113,iron)
    b.box(99.63,2.362,coreHalf+.145,4.954,.462,.056,white)
    print('liftPair',[97.17,2.362,coreHalf+.189],[102.1,2.362,coreHalf+.189],.462)
  }else{
    yield* side(kamppiWestEnd,west,coreHalf,true)
    yield* side(east,room.frame.length,coreHalf,true)
  }
  for(const x of k<0?[38,71]:[39,70,105,6]){
    yield
    seats(room,x,k*9.02,k,shadow)
  }
  if(k<0)seats(room,90.01,-9.052,-1,shadow,true)
  const at=(x:number,h:number,d=0):Point=>[x,h,k*(coreHalf+d)]
  for(let i=0;i<20;i++){
    yield
    const x=43+i*1.15,r=x+1.15
    const glass=(u:number,y:number)=>at(u,y,-.021)
    b.quad(glass(x,0),glass(r,0),glass(r,2.83),glass(x,2.83),i%4?0x505c63:0x889291,[.28,.27,.68,.59])
    for(const y of [.39,.432,1.48,2.27,2.43]){
      yield
      b.quad(at(x,y,.002),at(r,y+.05,.002),at(r,y+.064,.002),at(x,y+.014,.002),0x838783)
    }
    for(const h of [.11,1.96,2.38]){
      yield
      const d=(u:number,y:number)=>at(u,y,-.012)
      b.quad(d(x,h),d(r,h+.08),d(r,h+.166),d(x,h+.04),0xb9c3c6,[.35,.61,.82,.59])
    }
    if(i%5===1||i%5===2){
      const a=at(k>0?x+.04:r-.04,.32),b=at(k>0?r-.04:x+.04,.32)
      if(i%5===1)print('guide',a,b,2.18)
      else ads.frame(a,b,2.18)
    }
    b.box(x,.02,k*coreHalf,.076,2.86,.078,0xc0c1ba)
    const count=high?12:6
    for(let j=0;j<count;j++){
      yield
      const rib=(u:number,t:number,d:number)=>at(u,2.79+t*2.96,.041+d+.46*Math.sin(t*Math.PI)-.085*t)
      const lo=j/count,hi=(j+1)/count
      const tone=(t:number)=>.36+.32*Math.sin((x+t)*.65)**2+1.12*bell((t-.186)/.029)
      b.quad(rib(x,lo,0),rib(r,lo,0),rib(r,hi,0),rib(x,hi,0),onScreen(0x33302e,0x554f4b),[tone(lo),tone(lo),tone(hi),tone(hi)])
      if(i===0||i===19){
        const edge=i===0?x:r
        b.quad(rib(edge,lo,0),rib(edge,hi,0),at(edge,2.79+hi*2.96,-.12),at(edge,2.79+lo*2.96,-.12),0x3a3834)
      }
      b.quad(rib(x,lo,.067),rib(x+.067,lo,.067),rib(x+.067,hi,.067),rib(x,hi,.067),0x302d2b)
      b.quad(rib(x,lo,0),rib(x,lo,.067),rib(x,hi,.067),rib(x,hi,0),onScreen(0x4d473f,0x9b8e79))
    }
  }
  b.box(66,.02,k*coreHalf,.076,2.86,.078,0xc0c1ba)
  for(const h of [.09,.93,2.72])b.box(54.5,h,k*(coreHalf+.061),23,.048,.077,steel)
  b.box(54.5,2.79,k*coreHalf,23,.126,.31,0xb0a99b)
  for(let j=0;j<20;j++){
    yield
    const x=43.575+j*1.15
    b.quad(at(x-.52,2.735,.095),at(x+.52,2.735,.095),at(x+.52,2.735,.269),at(x-.52,2.735,.269),white,[2,2,2,2])
  }
  b.quad(at(43,2.779),at(66,2.779),at(66,2.779,.121),at(43,2.779,.121),0xfff7df,[2,2,2,2])
  for(const x of k>0?[41.87,67.22]:[41.87]){
    yield
    const z=k*(coreHalf+.51)
    shadow(x,z,.015,1.08,.94)
    block(x,z,.56)
    b.box(x,0,z,1.06,1.94,.823,0x878583)
    b.box(x,.07,z+k*.412,.97,1.81,.056,0xbc231c)
    b.box(x,.62,z+k*.451,.693,1.08,.04,0x241e1d)
    b.box(x,.26,z+k*.447,.61,.17,.036,0x312c29)
    for(let j=0;j<5;j++)for(let l=0;l<6;l++){
      yield
      b.box(x-.258+l*.103,.68+j*.201,z+k*.474,.074,.15,.031,[0xe55231,0x608384,0xeab142,0xd6c493][(j+l)%4])
    }
  }
}

function* healthEntrance(room:PlatformInterior,print:PrintPanel){
  const {solid:b,block}=room
  const side=3.405,inner=1.38,outer=1.58
  const front=west+outer,cheek=side+inner,shoulder=coreHalf-outer
  const black=0x121116
  for(const k of sides){
    returnWall(room,front,1,-k,inner,k*cheek,3.47)
    returnWall(room,front,1,k,outer,k*shoulder)
    block(front-inner,k*cheek,inner)
    block(west,k*shoulder,outer)
    const a=k>0?shoulder:cheek
    yield* casing(room,front,k*a,0,cheek-shoulder,print)
    if(k>0)print('westExit',[front+.093,2.34,shoulder],[front+.093,2.34,cheek],.48)
    b.box((front+west)/2,3.025,k*(cheek+shoulder)/2,outer,.028,shoulder-cheek,iron)
    b.box(west+.03,3.03,k*(side+6.05)/2,.06,.44,6.05-side,black)
    b.box(west+.079,2.87,k*(side+.12),.43,.6,.24,black)
    b.box(west+.041,3.036,k*(cheek+.111),.144,.434,.33,black)
    b.box(west+.85,3.036,k*(cheek+.167),1.324,.425,.296,black)
    b.box(front-.21,3.036,k*cheek,.426,.435,.035,black)
    const lip=front-inner
    yield* casing(room,k>0?lip:west-.18,k*side,-k*(lip-west+.18),0,print)
    const start=west-.22
    const z=k*(side-.095)
    b.box(start,.02,z,.47,.69,.085,0x787777)
    b.box(start,.685,z,.49,.038,.102,steel)
    for(const i of [-1,1])b.box(start+i*.209,.028,z-k*.046,.009,.649,.008,0x514f50)
    occupied(room,west,front,Math.min(k*cheek,k*shoulder),Math.max(k*cheek,k*shoulder))
  }
  b.box(west+.36,.003,0,.33,.005,6.53,0xe2dccc)
  for(const x of [west+.199,west+.525])b.box(x,.005,0,.015,.006,6.56,0xcead63)
  for(const z of [-3.36,-1.7,1.7,3.36]){
    b.box(west+.853,3.698,z,1.69,.048,.048,black)
    b.box(west+.45,3.44,z,.058,.88,.058,black)
  }
  const soffit=west+1.77
  b.box(west+.79,3.476,0,1.96,.081,10.5,0x93918e)
  b.box(soffit,3.492,0,.043,.053,10.527,0xd3cfc6)
  b.box(soffit-.099,3.556,-1.371,.1,.734,4.866,0x080c10)
  for(const z of [-3.61,.87])b.box(soffit-.484,3.935,z,.856,.026,.026,black)
  print('health',[soffit-.042,3.569,1.018],[soffit-.042,3.569,-3.762],.71)
  for(const z of [-3.777,1.034])b.box(soffit-.044,3.56,z,.02,.722,.016,0x1e1f21)
  for(let j=-59;j<=59;j++)b.box(west+.79,3.449,j*.088,1.94,.027,.072,0xe5e2db)
  for(let i=0;i<19;i++)b.box(west+.79+(i-9)*.103,3.447,0,.01,.004,10.47,0x9c9b9b)
  for(const d of [-1.78,0,1.78]){
    b.box(west-.069,3.056,d,.062,.237,.449,iron)
    b.box(west-.069,3.293,d,.031,.17,.036,steel)
    print('exitDown',[west-.034,3.068,d+.211],[west-.034,3.068,d-.211],.211)
  }
  for(let j=-2;j<=2;j++)for(const x of [west+.36,west+1.44]){
    const z=j*2.24
    for(let i=0;i<16;i++){
      const lamp=(r:number,i:number,y:number):Point=>[x+r*Math.cos(i*Math.PI/8),y,z+r*Math.sin(i*Math.PI/8)]
      b.quad(lamp(.119,i,3.443),lamp(.119,i+1,3.443),lamp(.089,i+1,3.441),lamp(.089,i,3.441),steel)
      const c:Point=[x,3.442,z]
      b.quad(lamp(.089,i,3.441),lamp(.089,i+1,3.441),c,c,white,[1.92,1.92,2,2])
    }
  }
}

function* crossings(room:PlatformInterior,print:PrintPanel,ads:Adverts,shadow:Shadow){
  const {solid:b,frame:{length},block,boards,sign}=room
  const square=(x:number,z0:number,z1:number,y:number,h:number,c:number)=>{
    b.quad([x,y,z0],[x,y,z1],[x,h,z1],[x,h,z0],c,[.56,.64,.97,.86])
  }
  occupied(room,coreStart,coreEnd,-coreHalf,coreHalf)
  occupied(room,0,west-.86,-coreHalf,coreHalf)
  occupied(room,east+.85,length,-coreHalf,coreHalf)
  for(const [a,r,d] of [[west-.86,west,3.45],[east,east+.85,2.61]]){
    yield
    occupied(room,a,r,-coreHalf,-d)
    occupied(room,a,r,d,coreHalf)
  }
  for(const [x,k] of [[coreStart,-1],[coreEnd,1]]){
    yield
    const across=coreHalf-radius
    yield* casing(room,x,k*across,0,-2*k*across,print,ads)
    for(const s of sides)returnWall(room,x,k,s)
    for(const z of [-6.6,-4.4,-2.2,0,2.2,4.4,6.6]){
      yield
      b.box(x+k*.104,3.019,z,.17,.184,.236,iron)
      b.box(x+k*.182,3.081,z,.079,.102,.136,0xffffff)
      b.quad([x+k*.011,3.208,z-.076],[x+k*.21,3.208,z-.076],[x+k*.21,3.208,z+.076],[x+k*.011,3.208,z+.076],white,[2,2,2,2])
    }
    for(const z of [-5.79,4.39,5.1]){
      yield
      const u=x+k*.433
      block(u,z,.37)
      b.box(u,0,z,.51,.099,.6,iron)
      b.box(u,.098,z,.53,.832,.615,0xb7b4a9)
      shadow(u,z,.014,.72,.69)
      b.box(u,.887,z,.55,.148,.64,0x242925)
      b.box(u,1.038,z,.51,.06,.622,0x323d38)
      b.box(u,.812,z,.546,.075,.635,0x176841)
      for(let j=0;j<12;j++){
        const point=(a:number,s:number):Point=>[u+.281*Math.cos(a),1.088+.249*Math.sin(a),z+s*.318]
        const a=j*Math.PI/12,r=a+Math.PI/12
        const shade=(t:number)=>.64+.57*Math.sin(t)**4
        b.quad(point(a,-1),point(a,1),point(r,1),point(r,-1),0xc4c5c0,[shade(a),shade(a),shade(r),shade(r)])
        for(const s of sides){
          const c:Point=[u,1.087,z+s*.318]
          b.quad(point(a,s),point(r,s),c,c,0x8b8b85)
        }
      }
      print('recycle',[u+k*.267,.17,z+.213*k],[u+k*.267,.17,z-.213*k],.54)
    }
  }
  yield* healthEntrance(room,print)
  {
    const x=east,z=0,r=2.594,u=terminalHalf,l=-u,light=0x343137
    yield* casing(room,x,-coreHalf,0,coreHalf-u,print,ads)
    yield* casing(room,x,u,0,coreHalf-u,print)
    for(const k of sides){
      const p=(u:number,y:number):Point=>[x+u,y,k*(r-.006)]
      b.quad(p(0,0),p(.83,0),p(.83,3.49),p(0,3.49),light)
    }
    square(x-.083,l,z-r,0,3.49,light)
    square(x-.083,z+r,u,0,3.49,light)
    const black=0x202126,slate=0x37383e
    square(x-.025,l,u,2.92,3.5,black)
    const at=(d:number,h:number):Point=>[x-.021,h,d]
    for(let i=0;i<36;i++){
      const a=l+(u-l)*i/36,d=l+(u-l)*(i+1)/36
      b.quad(at(a,3.44),at(d,3.44),at(d,terminalArch(d)),at(a,terminalArch(a)),terminalWall)
    }
    print('terminal',[x-.034,3.505,-3.38],[x-.034,3.505,1.48],1.71)
    for(const h of [.72,1.58,2.46,3.12]){
      square(x-.087,l,-r-.055,h,h+.012,black)
      square(x-.187,r+.055,u,h,h+.012,black)
    }
    for(const d of [-2.32,-1.47,-.56,1.83]){
      b.box(x-.126,3.423,d,.164,.063,.109,0x15161a)
      b.box(x-.143,3.407,d,.062,.015,.069,0xfff1d8)
    }
    for(const z of [-3.88,-3.03,3.03,3.88]){
      b.box(x-.089,0,z,.012,3.48,.013,black)
    }
    square(x-.04,z-r,z+r,2.41,3.46,slate)
    for(let j=0;j<4;j++){
      const k=z-r+j*r/2
      square(x-.06,k+.03,k+r/2-.03,2.56,3.14,0x232b30)
      b.quad([x-.067,2.94,k+.031],[x-.067,3.057,k+r/2-.038],[x-.067,3.126,k+r/2-.038],[x-.067,3.088,k+.031],0x526265)
      b.box(x-.078,3.058,k+r/4,.044,.027,.121,white)
      for(let j=0;j<3;j++){
        const d=k+.21+j*.325
        b.box(x-.081,2.58,d,.016,.493,.045,0x40474a)
        b.box(x-.096,2.867,d,.016,.015,.25,0x848682)
      }
    }
    b.box(x-.099,.004,z+.56,.86,.011,7.23,0x514f50)
    b.box(x-.061,0,3.59,.237,3.49,1.98,slate)
    b.box(x-.078,0,-4.49,.24,3.51,.304,slate)
    for(const side of sides){
      const edge=z+side*r
      b.box(x-.094,0,edge,.158,3.52,.113,black)
      b.box(x-.185,.052,edge,.041,2.39,.051,0x90897f)
      for(let i=0;i<5;i++)b.box(x-.171,.18+i*.72,edge,.087,.033,.074,steel)
      const d=3.58+side*.456
      b.box(x-.23,.39,d,.13,1.91,.896,0x10111a)
      ads.frame([x-.302,.455,d-.403],[x-.302,.455,d+.403],1.768)
    }
    b.box(x-.121,2.369,z,.142,.094,r*1.98,0x73716f)
    b.box(x-.141,2.452,z,.158,.09,2.47,0x232627)
    b.box(x-.191,2.455,z,.072,.036,2.24,white)
    for(const k of sides)b.box(x-.193,2.316,z+k*1.65,.112,.046,.68,0x514e4a)
  }
  for(const k of sides){
    yield
    for(const x of [30.5,46.6,64.7]){
      yield
      const z=k*13.73
      b.box(x,3.303,z,.104,.391,.748,iron)
      b.box(x,3.682,z,.045,.155,.39,steel)
      for(const s of sides)print('exit',[x-s*.06,3.322,z-s*.353],[x-s*.06,3.322,z+s*.353],.353)
    }
    for(const x of [36,72]){
      yield
      const z=k*12.98
      b.box(x,2.72,z,.116,.52,2.9,iron)
      for(const s of sides){
        b.box(x,3.236,z+s*1.15,.027,.58,.027,iron)
        print(s>0?'narinkka':'salomonkatu',[x-s*.066,2.74,z-s*1.424],[x-s*.066,2.74,z+s*1.424],.48)
      }
    }
  }
  for(const [x,d] of [[19,1],[83,-1]]){
    yield
    for(const k of sides){
      yield
      const z=k*7.06
      b.box(x,2.58,z,.146,.65,3.97,iron)
      b.box(x,3.23,z,.04,3.35,.04,steel)
      sign([x-d*.082,2.626,z-d*1.93],[x-d*.082,2.626,z+d*1.93],.56,k>0?boards.eastbound:boards.westbound)
      const exit=k>0?d>0?'liftsWest':'liftsEast':d>0?'salomonkatu':'narinkka'
      print(exit,[x+d*.082,2.626,z+d*1.93],[x+d*.082,2.626,z-d*1.93],.56)
    }
  }
}

export function* interior(room:PlatformInterior){
  const art=graphics(room),ads=adverts(room.frame.world,room.station.id),shading=contactShadows(room.frame.world)
  const roof=yield* cavern(room),deck=yield* paving(room)
  for(const k of sides){
    yield
    yield* tracks(room,k,ads)
    yield* arcade(room,k,art.print,ads,shading.shadow)
  }
  yield* crossings(room,art.print,ads,shading.shadow)
  const prints=yield* art.finishing(),papers=yield* ads.finishing(room.group),shadow=ultra?()=>{}:yield* shading.finishing(room.group)
  return ()=>{prints();papers();deck();roof();shadow()}
}
