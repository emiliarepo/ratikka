import {onScreen} from '../../../render/levels.js'
import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {centralBankFoot,centralBankWorld,vestibule} from './mapped-bank.js'
import {finishes} from './rautatientori-finishes.js'

type Surface=ReturnType<typeof finishes>
type Plan=[number,number]
type Block=PlatformInterior['block']
const sides=[-1,1]
const westSeats=[14.41,17.55,20.72],eastSeats=[90.21,93.44,112.36,115.5],middleSeats=[54.26,58,66.71,70.43,74.18]
const seats=[...westSeats,...eastSeats,...middleSeats].map(x=>({x,z:(middleSeats.includes(x)?7.94:9.1)+.42}))
const beam=0x594f4b,steel=0xc6c7c3,ink=0x272428,ivory=0xffefcf,clay=onScreen(0x7d604d,0x96694a)
const pitch=3.1,grid=3.54
const reliefs=[-1.5,-.5,.5,1.5].map(i=>({x:85.43,z:i*pitch}))
const at=(p:Plan,y:number):Point=>[p[0],y,p[1]]

function barrier(block:Block,a:Plan,b:Plan,r=.21){
  const n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/(r*2)))
  for(let i=0;i<=n;i++)block(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,r)
}

function* floor({frame:{length,half},dots,high}:PlatformInterior,{paving}:Surface,axis:number,foot:number){
  // The hall at the foot of the escalators has lamps of its own between the walls that stand on this floor.
  const hall=(x:number,z:number)=>Math.max(0,Math.min(1,(3.75-Math.abs(z-axis))/.5))*Math.max(0,Math.min(1,(foot+1.5-x)/.5))
  const light=([x,,z]:Point)=>{
    const d=half(x)-Math.abs(z)
    const core=(a:number,b:number,l:number,r:number)=>
      Math.exp(-((Math.max(0,a-x,x-b)/.65)**2+(Math.max(0,l-z,z-r)/.55)**2))
    const contact=Math.max(core(0,23.5,-9.1,9.1),core(30.2,36.1,-9,-4.1),core(30.2,36.1,4.1,9),
      core(46,78,-7.95,7.95)*(1-hall(x,z)),core(86,length,-9,9),core(42,45,axis-5.3,axis+5.3)*.14)
    if(high){
      // A low bench blocks the transverse strip above it. Project its shadow
      // towards the wall and soften the edges over the width of the seat.
      let shade=0
      for(const seat of seats){
        const dx=Math.abs(x-seat.x)
        if(dx>2)continue
        const dz=Math.abs(z)-seat.z
        const penumbra=Math.max(0,dx-1.37)**2/.095+(dz+.1)**2/.23
        shade=Math.max(shade,.87*Math.exp(-penumbra))
      }
      return (1-contact*.85)*(1-shade)
    }
    const lamp=(.5+.5*Math.cos(Math.PI*2*x/pitch))**4
    const base=reliefs.reduce((shade,p)=>Math.max(shade,
      Math.exp(-(((p.x-x)/.61)**2+((p.z-z)/.61)**2))),0)
    const bounce=.16*Math.exp(-((Math.abs(z)-5.29)**2)/.26)*Math.exp(-((x-40)**2)/19)
    const bright=.34*Math.exp(-((d-1.11)**2)/.26)+lamp*(d>1.3?.27:.07)
    return (.611+bright+bounce+.042*Math.sin(z*.85+x*.64))*(1-contact*.77)*(1-.68*base)
  }
  const bands=[0,.47,.77,.867,1.08,1.35,1.92,2.7,3.55,3.9,4.16,4.42,4.95,5.28,5.56,6,6.8,7.8,8.5,9.15,9.68,10.45,11.44,12.5]
  for(const s of sides)for(let i=0;i<240;i++)for(let j=0;j<bands.length;j++){
    yield
    const p=(u:number,k:number):Point=>{
      const x=u*length/240
      return [x,0,s*(half(x)-(bands[k]??half(x)))]
    }
    const a=p(i,j),b=p(i+1,j),c=p(i+1,j+1),d=p(i,j+1)
    const batch=j===2?dots:paving,tint=j===1?0x403b3b:j===2?0xffefaf:0xe6e1d9
    batch.quad(a,b,c,d,tint,[a,b,c,d].map(light),1.75,.3)
  }
}

function* cavern({frame:{half,length},solid,rock,high}:PlatformInterior,surface:Surface,exit:number){
  const box=solid.box.bind(solid)
  const led=(x:number,y:number,d:number,w:number,h:number)=>{
    const p=(u:number,v:number):Point=>[x+u*w*.5,y,d+v*h*.5]
    solid.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),0xfffaff,[2,2,2,2])
  }
  rock.quad([0,4.19,-7.6],[length,4.19,-7.6],[length,4.19,7.6],[0,4.19,7.6],0xbeb9b0,[.61,.62,.9,.82],length/4,3.8)
  for(const s of sides){
    yield
    const edge=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
    const wall=(d:number,a:number,b:number,col:number,l=1)=>{
      solid.quad(edge(0,a,d),edge(length,a,d),edge(length,b,d),edge(0,b,d),col,[.56*l,.56*l,.97*l,.97*l])
    }
    const band=(d:number,y:number)=>{
      for(const [a,b,ink] of [[y,y+.28,bandWhite],[y+.28,y+.56,bandRed]])
        solid.quad(edge(0,a,d),edge(length,a,d),edge(length,b,d),edge(0,b,d),ink)
    }
    wall(0,-1.62,0,0x76706a)
    wall(-.015,-.24,-.01,0xddd5ce)
    rock.quad(edge(0,-1.7,-4.7),edge(length,-1.7,-4.7),edge(length,3.43,-4.7),edge(0,3.43,-4.7),
      0x85817c,[.17,.17,.57,.57],length/3,1.4)
    for(const [d,a,b,col] of [[-4.45,-.58,-.46,0x997026],[-4.5,.19,.3,0x4e5056],[-4.42,.4,2.15,0x322d30]])wall(d,a,b,col)
    band(-4.33,2.16)
    const profile=[[-4.7,3.43,.34],[-4.42,4.42,.4],[-3.61,5.15,.42],[-2.38,5.55,.47],[-.26,5.62,.49],
      [.17,5.58,.65],[1.84,5.39,.86],[3.3,5.06,.87],[4.47,4.56,.63],[5.76,4.19,.31]]
    for(let i=1;i<profile.length;i++){
      yield
      const [a,y,l]=profile[i-1],[b,h,r]=profile[i]
      rock.quad(edge(0,y,a),edge(length,y,a),edge(length,h,b),edge(0,h,b),0xcac1b6,[l,l,r,r],length/3.2,(b-a)/3,a/3)
      for(const end of [0,length]){
        const bottom=a<0?3.43:3.27
        solid.quad(edge(end,y,a),edge(end,h,b),edge(end,bottom,b),edge(end,bottom,a),0x433e3e)
      }
    }
    wall(.17,2.51,5.6,0x928982,.39)
    wall(.205,3.145,3.213,0x6a6561)
    wall(.209,3.514,3.642,0x47413f)
    wall(.23,2.49,3.145,ink)
    band(.24,2.53)
    solid.quad(edge(0,2.49,.23),edge(length,2.49,.23),edge(length,2.49,-.13),edge(0,2.49,-.13),ink)
    for(let i=0;i<40;i++){
      yield
      const x=(i+.5)*pitch
      for(const o of [-.69,.69])led(x+o,2.48,edge(x+o,0,.063)[2],1.28,.059)
      const u=x-s*1.52,v=x+s*1.52
      if(i%6<3){
        const a=edge(v,.46,-4.4),b=edge(u,.46,-4.4)
        if(i%7===1)surface.guideBoard(a,b,1.62)
        else surface.advert(a,b,1.62)
      }
      else rock.quad(edge(u,.46,-4.4),edge(v,.46,-4.4),edge(v,2.08,-4.4),edge(u,2.08,-4.4),0x9a8b7b,[.48,.5,.75,.73])
      if(i%3===1)for(const d of [.25,-4.3]){
        const right=(x>exit)===(s>0)
        surface.ribbon(edge(x+s*4.06,2.53-(d<0?.37:0),d),edge(x-s*4.06,2.53-(d<0?.37:0),d),right)
      }
    }
    for(const x of [0,length]){
      yield
      const k=x===0?1:-1,z=s*(half(x)-2.15)
      // Dark joints behind the granite rows.
      solid.quad([x-k*.02,0,0],[x-k*.02,0,s*half(x)],[x-k*.02,4.72,s*half(x)],[x-k*.02,4.72,0],0x2b2726)
      for(let j=0;j<11;j++)for(let t=0;t<8;t++){
        const d=half(x)/11
        const u=s*d*j,v=s*d*(j+1)
        const y=t*.59
        rock.quad([x,y,u],[x,y,v],[x,y+.586,v],[x,y+.586,u],0x986655,[.74,.68,.85,.86],.51,.27)
      }
      box(x+k*.036,0,z,.042,2.23,1.14,ink)
      box(x+k*.066,.05,z,.038,2.12,1.05,0x867d77)
      box(x+k*.092,1.1,z,.05,.06,.87,steel)
      box(x+k*.092,1.49,z,.04,.45,.5,0xa3341d)
    }
    for(const [z,y,w,h,tone] of [[8.39,grid,.13,.19,beam],[3.94,grid,.127,.19,beam],
      [10.33,4.39,.072,.077,0xd3cfc6],[9.65,4.41,.054,.06,0x928e89]]){
      box(length/2,y,s*z,length,w,h,tone)
    }
  }
  for(const x of [pitch*10,pitch*11,pitch*12,pitch*13,pitch*26,pitch*27]){
    yield
    for(const k of sides){
      yield
      const z=1.95*k
      box(x+.46,3.8,z,.071,.38,2.48,0xb8b3ab)
      box(x+.47,3.787,z,.095,.017,2.49,0x696668)
      box(x-.14,3.734,z,.022,.042,3.78,0x484140)
    }
  }
  for(let i=0;i<=40;i++){
    yield
    const x=i*length/40
    box(x,grid+.006,0,.119,.172,2*half(x)-.33,beam)
    for(const z of [-3.91,3.91]){
      yield
      box(x,grid+.179,z,.077,.44,1.67,0x9d9790)
      if(high)box(x,grid+.178,z,.118,.016,1.685,steel)
    }
    for(const k of sides){
      yield
      for(const z of [1.93,6.07,10.94]){
        led(x,grid-.013,z*k,.068,z>10?3.34:2.08)
        if(high)box(x+.049,grid-.009,z*k,.015,.013,z>10?3.37:2.11,steel)
      }
      if(high){
        box(x,grid+.17,k*11,.019,1.75,.018,beam)
        box(x,grid+.17,k*6.2,.018,.49,.018,beam)
        box(x,grid+.17,k*2.24,.018,.49,.018,beam)
        box(x,grid+.17,k*9.15,.016,.42,.016,beam)
        box(x,grid+.17,k*7.37,.076,.52,1.89,0xc0bcb6)
        const p=(u:number,v:number):Point=>[x+.065,v,k*u]
        solid.quad(p(11,grid+.16),p(11.1,grid+.16),p(12.62,5.6),p(12.52,5.6),0x6a6561)
        solid.quad([x-.04,grid+.16,k*11],[x+.04,grid+.16,k*11],[x+.04,5.6,k*12.52],[x-.04,5.6,k*12.52],0x544e4c)
        box(x,4.12,k*9.15,.18,.18,.275,steel)
        led(x,4.117,k*9.14,.14,.16)
      }
    }
  }
}

function benches({solid,block}:PlatformInterior,x:number,z:number){
  const k=Math.sign(z)
  const box=solid.box.bind(solid)
  for(const u of [-.99,.99]){
    box(x+u,0,z+k*.42,.094,.405,.113,steel)
    box(x+u,.012,z+k*.42,.18,.04,.27,beam)
    box(x+u,.344,z+k*.426,.074,.056,.55,ink)
  }
  box(x,.323,z+k*.335,2.77,.091,.119,beam)
  const section=[[.097,1.034],[.122,.912],[.156,.778],[.188,.648],[.228,.511],[.315,.443],[.466,.437],[.609,.448],[.733,.462],[.754,.418]]
  for(let i=-2;i<=2;i++){
    const u=x+i*.567
    block(u,z+k*.431,.364)
    for(let j=1;j<section.length;j++){
      const [d,y]=section[j-1],[e,h]=section[j]
      const p=(s:number,t:number,below=0):Point=>[u+s*.274,y+(h-y)*t-below,z+k*(d+(e-d)*t-.53*below)]
      const tone=j<2?0xf9ddab:j===9?0xa5805a:0xe9c38b
      solid.quad(p(-1,0),p(1,0),p(1,.933),p(-1,.933),tone,[.96,1.01,.81,.74])
      solid.quad(p(-1,.933),p(1,.933),p(1,.933,.028),p(-1,.933,.028),0x6a4833)
      for(const s of sides)solid.quad(p(s,0),p(s,.933),p(s,.933,.027),p(s,0,.027),0x88664a)
    }
  }
}

function lining({solid,high,block}:PlatformInterior,surface:Surface){
  const {tile,flute,ribbon,guideBoard}=surface
  const box=solid.box.bind(solid)
  function panel(a:Plan,b:Plan,color:number,material=tile,light=1){
    const len=Math.hypot(a[0]-b[0],a[1]-b[1])
    const trim=(p:Plan,k:number):Point=>[p[0]+(b[1]-a[1])*.05*k/len,.011,p[1]-(b[0]-a[0])*.05*k/len]
    for(const k of sides)solid.quad(trim(a,k),trim(b,k),at(b,.069),at(a,.069),0x92877f,[.36,.36,.91,.91])
    const n=Math.max(1,Math.ceil(len/.58)),across=Math.max(1,Math.round(len/n/(material===flute?.037:.079)))/32
    function sample(t:number,y:number):Point{
      return [a[0]+(b[0]-a[0])*t/n,y,a[1]+(b[1]-a[1])*t/n]
    }
    function lamp([x,,z]:Point){
      const offset=x*.92+z*.83
      return light*(.64+.44*Math.cos(offset)**6+.12*Math.cos(.49*offset)**2)
    }
    solid.quad(at(a,0),at(b,0),at(b,.186),at(a,.186),0xbfb8b1,[.43,.43,.86,.86])
    for(let i=0;i<n;i++){
      const l=lamp(sample(i,0)),r=lamp(sample(i+1,0))
      for(const [y,h,base,top] of [[.186,2.73,.65,1.19],[2.73,3.54,1.19,.67],[3.54,4.24,.67,.29]]){
        material.quad(sample(i,y),sample(i+1,y),sample(i+1,h),sample(i,h),color,
          [base*l,base*r,top*r,top*l],(i+1)*across,(h-y)/2.62,y/2.62,i*across)
      }
    }
  }
  function round(x:number,z:number,s:number,k:number,r:number,tone:number){
    const n=high?12:7
    const p=(i:number):Plan=>[x+s*r*Math.sin(i*Math.PI/(2*n)),z+k*r*Math.cos(i*Math.PI/(2*n))]
    for(let i=0;i<n;i++)panel(p(i),p(i+1),tone,tile,.81+.32*Math.sin(i/n*Math.PI))
    block(x,z,r)
  }
  function face(u:number,v:number,z:number,k:number,color:number,material:Batch){
    panel([u,z],[v,z],color,material)
    barrier(block,[u,z-k*.34],[v,z-k*.34],.34)
  }
  function placard(x:number,z:number,k:number,w:number,i:number){
    const right=(x<43)===(k>0)
    box(x,2.341,z+k*.05,w,.61,.09,ink)
    ribbon([x-k*(w/2-.022),2.364,z+k*.102],[x+k*(w/2-.022),2.364,z+k*.102],right,.563)
    if(i===-1)return
    box(x,.686,z+k*.062,w,1.52,.114,steel)
    box(x,.742,z+k*.116,w-.09,1.429,.04,ink)
    const a:Point=[x-k*(w/2-.073),.761,z+k*.144],b:Point=[x+k*(w/2-.073),.761,z+k*.144]
    guideBoard(a,b,1.382)
    box(x,2.182,z+k*.099,w+.05,.037,.154,steel)
  }
  return {panel,round,face,placard}
}

function pier({solid,block,sign}:PlatformInterior,{panel,round,face,placard}:ReturnType<typeof lining>,
              surface:Surface,k:number){
  const x=33.05,z=k*6.6,r=.87
  const box=solid.box.bind(solid)
  for(const s of sides){
    const d=z+s*2.53
    face(30+r,36.1-r,d,s,0xbaaa9e,surface.flute)
    for(const j of sides)round(x+j*(3.05-r),d-s*r,j,s,r,ivory)
    placard(x,d,s,4.23,0)
    const a=x+s*3.05
    panel([a,z-1.66],[a,z+1.66],ivory)
    barrier(block,[a-s*.24,z-1.66],[a-s*.24,z+1.66],.24)
    box(a+s*.112,0,z,.203,2.32,2.71,0x151920)
    surface.advert([a+s*.222,.092,z+s*1.285],[a+s*.222,.092,z-s*1.285],2.165)
    box(a+s*.06,2.376,z,.116,.42,3.18,ink)
    sign([a+s*.122,2.394,z+s*1.56],[a+s*.122,2.394,z-s*1.56],.38,0)
  }
}

function liftLobby({rock,solid,high,block}:PlatformInterior){
  const box=solid.box.bind(solid)
  box(reliefs[0].x,grid,0,.19,.152,12.31,beam)
  for(const [i,{x,z}] of reliefs.entries()){
    box(x,grid-.019,z,.17,.031,.18,0x353434)
    box(x,grid-.025,z-.33,.056,.025,.404,0xfffbf4)
    const n=high?16:10
    const ring=(j:number,y:number,r:number):Point=>[x+r*Math.cos(j*2*Math.PI/n),y,z+r*Math.sin(j*2*Math.PI/n)]
    for(let j=0;j<n;j++){
      const segment=(h:number,r:number,v:number,t:number,c:number)=>{
        const shade=(l:number)=>.64+.43*Math.cos(l*2*Math.PI/n+.4)**2
        solid.quad(ring(j,h,r),ring(j+1,h,r),ring(j+1,v,t),ring(j,v,t),c,
          [shade(j)*.67,shade(j+1)*.67,shade(j+1),shade(j)])
      }
      segment(0,.27,.059,.27,0x292931)
      segment(.059,.27,.081,.049,0x544e4f)
      segment(.081,.038,grid,.038,0x504b4c)
    }
    const bands=[.034,.137,.166,.196,.183,.199,.172,.181,.128,.029]
    const point=(j:number,k:number):Point=>{
      const a=j*2*Math.PI/n,b=a+.16*Math.sin(.93*k+i)
      const r=bands[k]*(1+.17*Math.sin(a*5+21*k+61*i)+.1*Math.cos(a*3-5*k-12*i))
      return [x+r*Math.cos(b)+.03*Math.sin(i+k*.64),
        1.04+.092*k+.023*Math.sin(a*3+i*k),z+r*Math.sin(b)]
    }
    for(let j=0;j<n;j++)for(let k=0;k<bands.length-1;k++){
      const glow=(a:number,b:number)=>.72+.48*Math.sin(a*Math.PI/n)**2+.19*Math.sin(3*a+5*b+i)
      const tint=(j+5*k+2*i)%41===0?0xc58553:[0x897569,0xbaa98c,0x927966,0x8c8279][(j+2*k+i)%4]
      rock.quad(point(j,k),point(j+1,k),point(j+1,k+1),point(j,k+1),tint,
        [glow(j,k),glow(j+1,k),glow(j+1,k+1),glow(j,k+1)],.14,.11)
    }
    block(x,z,.275)
  }
  for(let i=0;i<2;i++)for(let j=0;j<6;j++){
    const x=82.53+i*.878,z=-6.93+j*.526
    for(const k of sides){
      box(x,.002,z+k*.255,.865,.002,.009,0x5c5352)
      box(x+k*.429,.002,z,.007,.002,.51,0x625957)
      box(x+k*.329,.004,z+.175,.028,.001,.036,0x404040)
    }
  }
  box(86.491,.012,0,.225,.412,16.08,0x7d7774)
  box(86.371,.368,0,.023,.042,16.08,0xa69e90)
  for(let i=0;i<30;i++){
    const rim=(j:number,y:number):Point=>[86.423-.094*Math.sin(j*3.1+y*.87)**2-.024*Math.cos(j*.8-y*.52),y,
      -8.06+j*16.12/30]
    for(const [y,h] of [[.42,1.14],[1.14,2.72],[2.72,4.23]]){
      const glow=(j:number,y:number)=>.7+.39*Math.sin(j*1.52+y*.71)**2
      rock.quad(rim(i,y),rim(i+1,y),rim(i+1,h),rim(i,h),0xc9bfb1,
        [glow(i,y),glow(i+1,y),glow(i+1,h),glow(i,h)],.29,(h-y)*.57,y*.57)
    }
  }
}

function* cores(room:PlatformInterior,surface:Surface,axis:number){
  const {frame:{length},solid,block,sign,boards,rock}=room
  const {tile,flute}=surface
  const box=solid.box.bind(solid)
  const wall=lining(room,surface),{panel,round,face,placard}=wall
  for(const k of sides){
    yield
    pier(room,wall,surface,k)
    for(const [a,b,z,side] of [[0,23.5,9.1,1],[86.6,length,9.1,-1]]){
      yield
      const start=a+(side===1?0:1.04),end=b-(side===1?1.04:0)
      const x=side===1?end:start
      const d=z*k
      face(start,end,d,k,0xcebbac,flute)
      round(x,d-k*1.04,side,k,1.04,side===1?ivory:clay)
      if(side===-1){
        const p=(x:number,y:number,offset=.017):Point=>[x,y,d+k*offset]
        for(let i=0;i<8;i++){
          const l=98+i*1.35,r=l+1.35
          tile.quad(p(l,.19),p(r,.19),p(r,4.21),p(l,4.21),clay,[.74,.65,1.06,1.31],.68,1.45)
          const u=l+.11,v=r-.11,h=Math.abs(3.5-i)*.54+.43
          flute.quad(p(u,h,.032),p(v,h+.5,.032),p(v,3.41,.032),p(u,3.41,.032),0xce8c67,[.76,.82,1,1],.71)
        }
      }
      if(side===1){
        placard(9.8,d,k,5.55,0)
        placard(17.37,d,k,7.88,-1)
        for(const m of westSeats)benches(room,m,d)
      }else{
        placard(92.64,d,k,8.82,-1)
        placard(113.89,d,k,6.59,0)
        for(const m of eastSeats)benches(room,m,d)
      }
    }
    const z=k*7.94
    face(47.62,76.8,z,k,0xc0ad9d,flute)
    round(47.62,z-k*1.52,-1,k,1.52,clay)
    round(76.8,z-k*1.52,1,k,1.52,clay)
    const origin=axis+k*3.61
    const width=Math.abs(z-k*1.52-origin)
    panel([46.1,origin],[46.1,z-k*1.52],clay)
    for(let n=0;n<12;n++){
      yield
      const lo=origin+k*width*n/12,hi=origin+k*width*(n+1)/12
      const h=1.54+n*.089
      if(k<0&&n%2===0)box(46.076,h-.59,(lo+hi)/2,.028,.59,Math.abs(hi-lo)*.62,ink)
      if(k>0)tile.quad([46.08,1.49,lo],[46.08,1.49,hi],[46.08,h,hi],[46.08,h,lo],0xffdea6,[.66,.68,1.34,1.23],.19,(h-1.49)/2.62)
    }
    box(46.01,.91,(origin+z-k*1.52)*.5,.043,.041,width,steel)
    box(47.79,.91,origin-k*.081,3.36,.041,.046,steel)
    barrier(block,[46.39,origin+k*.27],[46.39,z-k*1.52],.29)
    panel([46.1,origin],[49.61,origin],clay)
    barrier(block,[46.1,origin+k*.24],[49.61,origin+k*.24],.24)
    panel([47.62,z+k*.01],[51,z+k*.01],clay)
    box(49.27,.91,z+k*.103,3.31,.048,.045,steel)
    for(const m of middleSeats)benches(room,m,z)
    placard(56.1,z,k,8.96,-1)
    placard(62.23,z,k,3.14,0)
    placard(70.48,z,k,11.67,-1)
    for(const m of [51.83,65.02,76]){
      yield
      box(m,.52,z+k*.174,.29,.48,.255,steel)
      box(m,.972,z+k*.174,.302,.042,.261,ink)
      block(m,z+k*.18,.18)
    }
    barrier(block,[49.6,origin+k*.23],[61.3,origin+k*.23],.23)
  }
  const ends=[[23.5,8.06],[78.32,6.42],[86.6,8.06]]
  for(const [x,w] of ends){
    yield
    barrier(block,[x,-w],[x,w])
    if(x===86.6)rock.quad([x,0,-w],[x,0,w],[x,4.23,w],[x,4.23,-w],0xc1b6a8,[.62,.83,.94,.86],w/1.5,1.4)
    else panel([x,-w],[x,w],x===23.5?ivory:0xbba897,x===23.5?tile:flute)
  }
  for(let i=-2;i<=2;i++){
    yield
    const z=i*1.38-2.85
    box(23.54,1.22,z,.062,.395,1.31,beam)
    box(23.59,1.27,z,.045,.30,1.20,ink)
  }
  for(let i=0;i<34;i++)for(let j=0;j<26;j++){
    yield
    const tone=(i+j)%2===0?0x362b26:i<16?j<13?0xe8c98c:0x55413b:j<13?0x483a37:0xb6a384
    const z=1.48+i*.13,y=.187+j*.133
    const relief=.034*Math.sin(i*.71+j*.11)
    const shade=.91+.19*Math.cos(j*.2+i*.46)
    solid.quad([23.57,y,z],[23.57+relief,y,z+.128],[23.57+relief,y+.13,z+.128],
      [23.57,y+.13,z],tone,[.64*shade,.59*shade,1.15*shade,.98*shade])
  }
  for(const z of [.62,7.05]){
    yield
    box(23.54,.02,z,.072,2.35,1.42,ink)
    box(23.59,.05,z,.061,2.22,1.31,0x574739)
    for(const k of sides)box(23.628,.063,z+.61*k,.014,2.19,.023,0x8c7967)
    box(23.664,.94,z+.43,.071,.032,.205,steel)
    box(23.639,.88,z+.523,.042,.149,.055,0x9a8b7b)
    box(23.641,.055,z,.014,.19,1.19,0x63574e)
  }
  sign([78.342,2.46,3.31],[78.342,2.46,-3.31],.61,boards.combined)
  sign([78.342,1.13,3.31],[78.342,1.13,-3.31],.96,boards.diagram)
  liftLobby(room)
}

export function* interior(room:PlatformInterior){
  const surface=finishes(room),[exit,,axis]=room.frame.local([...centralBankFoot])
  yield* floor(room,surface,axis,exit)
  yield* cavern(room,surface,exit+vestibule.front)
  yield* cores(room,surface,axis)
  for(const {x,z,u,v,length} of vestibule.frames){
    yield
    const post=(s:number):Plan=>{
      const [a,,b]=room.frame.local(centralBankWorld([x+s*u,0,z+s*v]))
      return [a,b]
    }
    barrier(room.block,post(0),post(length),.068)
  }
  return yield* surface.finishing()
}
