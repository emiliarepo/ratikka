import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {Batch,stationFrame,type Point} from '../../parts/platforms/frame.js'
import {hakaniemiNorthCrossHall as crossHall} from './north-fit.js'
import {initialLevel,onScreen} from '../../../render/levels.js'
import {paint} from '../../parts/platforms/finishes.js'
import {islandDirectory} from '../../parts/platforms/information.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

const sides=[-1,1],ink=0x23222a,steel=0xa7a6a6,white=0xfaffff
const seats=[13,21,35,45,56,66,111,121]
const panels=[17,40,61,116],displays=[28,51,69,127]

function* terrazzo({frame:{world,length,half},maps,group,dots}:PlatformInterior){
  const tile=paint(512,512,c=>{
    c.drawImage(maps.floor.image,0,0)
    // Ultra gives every tile its own grey and grain, where the clouds of the picture would run across the joints.
    c.globalAlpha=initialLevel.passes===3?.12:.68;c.drawImage(maps.stone.image,0,0)
    c.fillStyle='#504d4944'
    for(let i=0;i<512;i+=64){
      c.fillRect(i,0,1.22,512)
      c.fillRect(0,i,512,1.22)
    }
  })
  const stone=Batch.platformFloor(world,tile,([x,,z])=>[x/2.42,z/2.42])
  function light([x,,z]:Point){
    const d=half(x)-Math.abs(z)
    const glow=.61*Math.exp(-((d-1.42)**2)/1.21)+.073*Math.cos(x*1.075)**6
    const lightBox=Math.max(...displays.map(u=>Math.exp(-((x-u)**2/.63+(Math.abs(z)-1.12)**2/1.82))))
    const contact=(u:number,w:number,r:number)=>Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.44)**2+(z/r)**2))
    const shade=Math.max(...seats.map(u=>contact(u,1.4,.74)),...panels.map(u=>contact(u,1.5,.27)),
      ...displays.map(u=>contact(u,.22,.71)),contact(92.6,6.7,1.84))
    return (.299+.29*Math.min(1,Math.abs(z)/2.69)+glow+.26*lightBox)*(1-.68*shade)
  }
  const bands=[0,.58,.68,.9,1.42,2,2.77,3.54,4.16,4.51,4.8,5]
  for(const s of sides)for(let i=0;i<270;i++)for(let j=1;j<bands.length;j++){
    yield
    const p=(u:number,k:number):Point=>[u*length/270,0,s*(k===bands.length-1?0:half(u*length/270)-bands[k])]
    const a=p(i,j-1),b=p(i+1,j-1),c=p(i+1,j),d=p(i,j)
    const material=j===2?dots:stone
    material.quad(a,b,c,d,j===1?0xfffdfa:j===2?0xffeb74:0xe9e8e4,[a,b,c,d].map(light),.84,.5)
  }
  const finish=yield* stone.finishing(group)
  return ()=>{finish();tile.dispose()}
}

function* furniture({solid,sign,block,boards,high}:PlatformInterior){
  const box=solid.box.bind(solid)
  function post(x:number,z:number,r:number,y:number,h:number,taper=1){
    const n=high?16:10
    for(let i=0;i<n;i++){
      const p=(j:number,w:number,t:number):Point=>[x+w*Math.cos(j*2*Math.PI/n),t,z+w*Math.sin(j*2*Math.PI/n)]
      const glow=.31+1.23*Math.cos(3.43*i/n*Math.PI)**6
      solid.quad(p(i,r,y),p(i+1,r,y),p(i+1,r*taper,y+h),p(i,r*taper,y+h),steel,[glow*.6,glow*.6,glow,glow])
      if(r>.1)solid.quad(p(i,r*taper,y+h),p(i+1,r*taper,y+h),p(i+1,r*taper-.012,y+h-.014),p(i,r*taper-.012,y+h-.014),white)
      solid.quad(p(i,r*taper,y+h-.014),p(i+1,r*taper,y+h-.014),p(i,0,y+h-.014),p(i,0,y+h-.014),ink)
    }
  }
  for(const x of seats){
    yield
    for(let i=-2;i<=2;i++)block(x+i*.55,0,.62)
    for(const k of sides){
      yield
      box(x+k*1.1,.268,0,.068,.078,.81,steel)
      for(const s of sides)post(x+k*1.1,s*.31,.039,0,.32)
    }
    for(const s of sides){
      yield
      box(x,.31,.36*s,2.71,.075,.09,0x67636a)
      box(x,.34,.19*s,2.71,.065,.09,steel)
      const curve=[[.62,.415],[.61,.444],[.557,.46],[.209,.409],[.165,.423],[.132,.47],[.065,.843],[.043,.862],[.012,.854]]
      for(let j=-2;j<=2;j++){
        const at=(u:number,d:number,h:number):Point=>[x+j*.55+u,h,s*d]
        for(let i=1;i<curve.length;i++){
          const [a,y]=curve[i-1],[b,h]=curve[i],r=.257
          const glow=[.31,.86,1.53,1.05,.87,.96,1.16,1.46,.61]
          solid.quad(at(-r,a,y),at(r,a,y),at(r,b,h),at(-r,b,h),0xbc874a,[glow[i-1],glow[i-1],glow[i],glow[i]])
          for(const k of sides)solid.quad(at(k*r,a,y),at(k*r,b,h),at(k*r,b-.018,h-.021),at(k*r,a-.018,y-.021),0x7d512c)
        }
        for(const i of [3,6]){
          const [a,y]=curve[i-1],[b,h]=curve[i]
          const seam=(k:number,t:number)=>at(k*.256,a+(b-a)*t+(i===6?.004:0),y+(h-y)*t+.003)
          for(const j of [1,2])solid.quad(seam(-1,j/3),seam(1,j/3),seam(1,j/3+.028),seam(-1,j/3+.028),0x513321)
        }
        for(const k of sides){
          const u=k*.178
          solid.quad(at(u,.174,.37),at(u,.106,.37),at(u,.023,.82),at(u,.046,.82),0x6a6867)
        }
      }
    }
  }
  for(const x of panels){
    yield
    for(let i=-4;i<=4;i++)block(x+.39*i,0,.204)
    box(x,.68,0,3.28,1.89,.083,steel)
    for(const u of [-1.57,0,1.57]){
      yield
      post(x+u,0,.033,0,2.64)
      post(x+u,0,.079,0,.022)
    }
    for(const s of sides){
      yield
      post(x+s*1.85,s*.094,.118,.582,.31,1.16)
      box(x+s*1.7,.76,0,.25,.06,.045,steel)
      const face=(w:number,y:number,d=.062):Point=>[x+w*s,y,s*d]
      solid.quad(face(-1.54,.764),face(1.54,.764),face(1.54,2.04),face(-1.54,2.04),0xe2e1d8,[.76,.66,.97,1.11])
      sign(face(-1.58,2.053,.066),face(1.58,2.053,.066),.476,boards.ribbon(-s,x,83))
      sign(face(-1.49,1.23,.069),face(1.49,1.23,.069),.55,boards.diagram)
      sign(face(-1.49,.812,.069),face(1.49,.812,.069),.37,s>0?boards.eastbound:boards.westbound)
      for(const i of [-1,1])box(x+i*1.52,.724,s*.065,.035,1.319,.024,steel)
    }
  }
  for(const x of displays){
    yield
    box(x,0,0,.22,.41,.76,ink)
    box(x,.4,0,.205,1.7,1.018,ink)
    for(const s of sides)block(x,s*.285,.26)
  }
}

function* vault({frame:{world,length},solid,group}:PlatformInterior){
  const slats=paint(64,512,c=>{
    c.fillStyle='#161519';c.fillRect(0,0,64,512)
    for(let y=0;y<512;y+=32){
      c.fillStyle='#9d968e';c.fillRect(0,y,64,22)
      c.fillStyle='#bdb5af';c.fillRect(0,y,64,3)
      c.fillStyle='#706b69';c.fillRect(0,y+19,64,3)
    }
  })
  const roof=new Batch(world,slats,undefined,([x,,z])=>[x*.125,z/1.63])
  const crest=(z:number)=>6.02-1.84*(z/9.7)**2
  for(const s of sides){
    yield
    for(let i=0;i<28;i++){
      yield
      const z=9.7*i/28,d=9.7*(i+1)/28
      const p=(x:number,v:number,h=0):Point=>[x,crest(v)-h,s*v]
      const cuts=i<10||s<0?[0,88,116,length]:[0,length]
      for(let j=0;j<cuts.length;j+=2){
        const a=cuts[j],b=cuts[j+1]
        const shade=(v:number)=>.292+.17*Math.cos(v*.31)**2
        roof.quad(p(a,z),p(b,z),p(b,d),p(a,d),0xfff8fa,[shade(z),shade(z),shade(d),shade(d)])
        for(let x=Math.ceil((a+.1)/5.8)*5.8;x<b;x+=5.8)
          solid.quad(p(x,z,.021),p(x+.035,z,.021),p(x+.035,d,.021),p(x,d,.021),ink)
        for(const x of [a,b]){
          if(x===88||x===116)continue
          const end=x===0||x===length
          const base=end?4.18:4.09
          solid.quad(p(x,z),p(x,d),[x,base,s*d],[x,base,s*z],0x38343a)
        }
      }
    }
    const n=s<0?28:10
    for(const [a,cut] of [[88,crossHall[3][1]],[116,crossHall[2][1]]]){
      yield
      const at=(v:number)=>{
        const z=world([0,0,s*v])[2]
        return (cut-z)/(world([1,0,s*v])[2]-z)
      }
      const rise=(v:number):Point=>[at(v),7.67-3.49*(v/9.7)**3,s*v]
      const cap=(v:number):Point=>[at(v),7.72,s*v]
      const edge=9.7*n/28
      if(s>0)solid.quad([a,crest(edge),edge],[at(edge),crest(edge),edge],rise(edge),rise(edge),ink)
      for(let i=0;i<n;i++){
        const z=9.7*i/28,d=9.7*(i+1)/28
        roof.quad([a,crest(z),s*z],rise(z),rise(d),[a,crest(d),s*d],0x968b85)
        solid.quad(rise(z),rise(d),cap(d),cap(z),0x212a36)
      }
    }
  }
  const free=yield* roof.finishing(group)
  return ()=>{free();slats.dispose()}
}

function* trackside({solid,rock,frame:{length,half,world},group,boards,sign}:PlatformInterior){
  const box=solid.box.bind(solid)
  const closure=paint(1024,144,c=>{
    c.fillStyle='#ffdf35';c.fillRect(0,0,1024,144)
    c.fillStyle='#151923'
    c.textAlign='center'
    c.font='bold 59px Arial';c.fillText('Ei kulkua torille',512,61)
    c.font='51px Arial';c.fillText('Ingen passage till torget',512,120)
  })
  const way=new Batch(world,closure)
  const prints=paint(512,2048,c=>{
    const pale='#f4eddd',navy='#253467',red='#cb3921',gold='#ecb538'
    const disc=(x:number,y:number,r:number,col:string)=>{
      c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
    }
    function wave(y:number,colour:string){
      c.fillStyle=colour
      c.beginPath()
      for(let x=0;x<=512;x+=2)c.lineTo(x,y+12*Math.cos(.067*x))
      for(let x=512;x>=0;x-=2)c.lineTo(x,y+32+12*Math.cos(.067*x))
      c.fill()
    }
    for(const [j,color] of [red,navy,gold,navy,pale,red,navy,'#007356'].entries()){
      const y=j*256
      c.fillStyle=color;c.fillRect(0,y,512,256)
      if(j===0||j===1||j===4){
        const tint=j===4?navy:pale
        wave(y+189,tint)
        c.fillStyle=tint
        c.font='bold 54px Arial'
        c.fillText(j===4?'HAKANIEMI':j===1?'HAGNÄS':'HELSINKI',53,y+95,399)
        c.font='bold 35px Arial'
        c.fillText(j===4?'KAUPPAHALLI':j===1?'SALUHALL':'KESÄ • SOMMAR',54,y+144,394)
      }else if(j===2){
        wave(y+190,navy)
        c.fillStyle=navy
        c.beginPath();c.moveTo(117,y+121);c.lineTo(396,y+121);c.lineTo(346,y+172);c.lineTo(156,y+172);c.fill()
        c.fillStyle=pale;c.fillRect(163,y+77,167,48);c.fillRect(222,y+41,49,39)
        for(let i=0;i<7;i++)disc(184+i*21,y+101,7,navy)
      }else if(j===3||j===5){
        for(let i=0;i<9;i++)for(let k=0;k<4;k++){
          disc(27+57*i,y+34+k*62,10+12*Math.cos(i*.72+k*.31)**2,(i+k)%3?pale:gold)
        }
      }else if(j===6){
        for(let i=0;i<10;i++){
          const x=27+49*i
          disc(x,y+133+45*Math.cos(1.4*i),21,i%2?red:pale)
          c.fillStyle=pale;c.fillRect(x-3,y+148+45*Math.cos(1.4*i),6,41)
        }
      }else{
        c.fillStyle=pale;c.font='bold 243px Arial';c.fillText('↑',14,y+201)
        c.fillRect(269,y+33,191,197)
        disc(365,y+62,19,'#007356')
        c.lineWidth=19;c.strokeStyle='#007356'
        for(const path of [[[351,89],[327,129],[376,154],[369,226]],[[358,96],[400,114],[426,86]],[[335,136],[294,184],[268,162]],[[353,97],[313,80],[294,108]]]){
          c.beginPath()
          for(const [x,v] of path)c.lineTo(x,y+v)
          c.stroke()
        }
      }
    }
  })
  const paper=new Batch(world,prints)
  for(const s of sides){
    yield
    const p=(u:number,h:number,d:number):Point=>[u,h,(half(u)+d)*s]
    const strip=(a:number,b:number,d:number,color:number,l=1,r=1)=>
      solid.quad(p(0,a,d),p(length,a,d),p(length,b,d),p(0,b,d),color,[l,l,r,r])
    strip(-1.6,0,0,0x787777,.31,.89)
    strip(-.18,-.013,.018,0xcecec7)
    for(let i=0;i<45;i++){
      yield
      const a=i*length/45,b=(i+1)*length/45
      const u=.49+.17*Math.sin(a),v=.49+.17*Math.sin(b)
      rock.quad(p(a,-1.62,4.7),p(b,-1.62,4.7),p(b,4.18,4.7),p(a,4.18,4.7),0xc0b7ad,
        [.14,.14,v,u],1,2.1)
      if(i%6!==0&&i!==44){
        const x=a+.035,z=b-.035
        if(i%6===1)sign(p(s>0?z:x,.97,4.48),p(s>0?x:z,.97,4.48),.62,boards.diagram)
        else paper.quad(p(s>0?z:x,.72,4.49),p(s>0?x:z,.72,4.49),p(s>0?x:z,1.92,4.49),p(s>0?z:x,1.92,4.49),
          white,[.33,.33,.64,.64],1,.124,.0005+.125*(1+(i*3+s+1)%7))
      }
      if(i%4===2){
        const x=(a+b)*.5
        sign(p(x+s*2.7,2.072,4.418),p(x-s*2.7,2.072,4.418),.49,boards.ribbon(s,x,83))
      }
    }
    strip(-.528,-.414,4.45,0xdaa13f,.61,.89)
    strip(.63,1.99,4.51,0x2d292d)
    for(const h of [.59,1.99])strip(h,h+.043,4.45,0x71322c)
    strip(2.07,2.317,4.43,bandWhite)
    strip(2.317,2.57,4.43,bandRed)
    for(const y of [3.71,3.83,3.95,4.07])strip(y,y+.046,4.61,ink)
    const n=46,r=3.63*s
    for(let i=0;i<n;i++){
      yield
      const a=i*length/n,b=(i+1)*length/n,m=(a+b)/2
      box(m,3.26,r,b-a-.014,.62,1.89,0x888684)
      box(m,3.249,r,b-a-.021,.011,1.77,0xaaa79f)
      const z=2.68*s
      const casing=(bottom:number,top:number,c:number,lo:number,hi:number)=>{
        solid.quad([a,bottom,z],[b-.013,bottom,z],[b-.013,top,z],[a,top,z],c,[lo,lo,hi,hi])
      }
      casing(3.256,3.297,onScreen(0xa5a3aa,0xa9a4bb),.98,.46)
      casing(3.297,3.319,ink,.73,.77)
      casing(3.319,3.84,onScreen(0x74707c,0x807797),.82,.39)
      casing(3.84,3.884,onScreen(0x5a5761,0x605969),.21,.44)
      for(const k of sides){
        const u=r+k*.49
        for(let j=0;j<2;j++){
          const x=a+j*(b-a)/2+.026,y=x+onScreen((b-a)*.355,(b-a)/2-.058)
          const lamp=(v:number,h:number,c:number)=>{
            solid.quad([x,h,u-v],[y,h,u-v],[y,h,u+v],[x,h,u+v],c)
          }
          lamp(.274,3.246,0x514f52)
          lamp(.263,3.241,0xcac9c4)
          lamp(.239,3.239,white)
        }
        if(m<97||m>108){
          const h=2.16-1.84*((r+.81*k)/9.7)**2
          const extra=s<0||k*s<0?Math.max(0,1.71-Math.abs(m-103)*.11):0
          box(m,3.86,r+.81*k,.043,h+extra,.043,ink)
        }
      }
      if(i%7===4){
        const d=2.39*s
        box(m,3.375,d,.13,.33,.6,ink)
        for(const k of sides){
          const x=m+.072*k,z=d+k*.28,w=d-k*.28
          paper.quad([x,3.395,z],[x,3.395,w],[x,3.683,w],[x,3.683,z],white,[.76,.76,1.16,1.16],1,.124,.0005)
          box(x,3.686,d,.02,.027,.61,0xbde9ef)
        }
      }
    }
    for(const x of [0,length]){
      yield
      solid.quad([x,0,0],[x,0,s*half(x)],[x,4.18,s*half(x)],[x,4.18,0],0x4c494d,[.43,.31,.81,.9])
      if(x===0){
        for(let i=0;i<5;i++){
          const z=s*(i+.5)*.995
          box(.025,0,z,.06,3.56,.986,0xc5c5bd)
          box(.065,1.31,z,.032,.096,.986,0xd84627)
          box(.061,.014,z,.038,.158,.986,0x696b6e)
          box(.071,3.44,z,.042,.118,.986,0x424048)
          box(.057,.158,z+s*.485,.026,3.32,.031,0x98989a)
          for(const h of [.31,2.14,3.35])box(.075,h,z+s*.435,.019,.026,.026,ink)
          for(let j=0;j<4;j++){
            const l=z-.484+.241*j,r=l+.106
            solid.quad([.086,1.31,l],[.086,1.31,r],[.086,1.406,r+.086],[.086,1.406,l+.086],white)
          }
        }
        const a=s*2.34+1.64,b=s*2.34-1.64
        box(.064,1.59,2.34*s,.024,.57,3.34,ink)
        way.quad([.081,1.62,a],[.081,1.62,b],[.081,2.13,b],[.081,2.13,a],white)
      }
    }
  }
  for(let i=0;i<20;i++){
    yield
    const l=half(length)*(i/10-1),r=l+half(length)/10-.009
    const p=(u:number,h:number):Point=>[length-(h>3.21?.152:.023),h,u]
    const glow=(x:number)=>.57+.39*Math.cos(x*1.72)**2+.61*Math.exp(-((Math.abs(x)-3.4)**2)/.36)
    const heights=[.07,.42,1.69,2.53,3.21],values=[.42,.58,.77,1,.46]
    for(let j=1;j<heights.length;j++){
      yield
      const lo=heights[j-1],hi=heights[j],a=values[j-1],b=values[j]
      solid.quad(p(l,lo),p(r,lo),p(r,hi),p(l,hi),0xc0bcb6,
        [glow(l)*a,glow(r)*a,glow(r)*b,glow(l)*b])
    }
    for(const x of [3.22,4.18]){
      yield
      const h=x===3.22?4.18:6.02-1.84*(l/9.7)**2,t=x===3.22?h:6.02-1.84*(r/9.7)**2
      solid.quad(p(l,x),p(r,x),p(r,t),p(l,h),0x494343,[.57,.58,.94,.87])
    }
  }
  const free=yield* paper.finishing(group),release=yield* way.finishing(group)
  return ()=>{free();release();prints.dispose();closure.dispose()}
}

export function* interior(room:PlatformInterior){
  const {group,frame:{world,length},station,line,solid,block}=room
  const floor=yield* terrazzo(room),ceiling=yield* vault(room),walls=yield* trackside(room)
  yield* furniture(room)
  const directory=islandDirectory(group,world,station,line,displays)
  const boarding=stationFrame(station).length,bays=Math.round(boarding/4)
  const bay=(2*Math.round((bays/2-1.5)/2)+1.5)*boarding/bays
  solid.box(bay,3.816,0,.098,.101,5.47,ink)
  for(const s of sides)solid.box(bay,3.91,s*2.16,.045,2.04,.045,ink)
  for(let x=70;x<88;x+=2.68)for(const d of [-.54,.54]){
    yield
    const h=5.978
    solid.box(x,h,d,.228,.029,.198,ink)
    solid.quad([x-.071,h-.008,d-.077],[x+.071,h-.008,d-.077],[x+.071,h-.008,d+.077],[x-.071,h-.008,d+.077],white)
  }
  for(let x=87.34;x<99.72;x+=.6)for(const d of [-1.25,0,1.25])block(x,d-.66+(x-87)*.053,.613)
  solid.box(103.18,4.056,-3.11,8.48,.332,13.18,0x494654)
  for(const z of [-2.43,-.68,1.05,2.79])for(let i=0;i<5;i++){
    yield
    const x=88.83+i*1.94,y=5.91+(x-88)*.17-1.84*(z/9.7)**2
    solid.quad([x-.888,y-.151,z-.079],[x+.888,y+.151,z-.079],[x+.888,y+.151,z+.079],[x-.888,y-.151,z+.079],white)
  }
  solid.quad([99.12,4.056,3.46],[107.05,4.056,3.46],[107.05,7.65,3.46],[99.12,7.65,3.46],ink)
  // The cross hall is a little narrower than the opening in the vault. Close both corners.
  for(const [a,z,b] of [[98.98,3.04,99.12],[106.888,3.37,107.05]])
    solid.quad([a,4.056,z],[b,4.056,3.46],[b,7.65,3.46],[a,7.65,z],ink)
  solid.box(length-.07,2.693,0,.2,.54,6.11,ink)
  for(const s of sides){
    yield
    const z=s*4.29
    solid.box(length-.121,1.32,z,.176,.66,.97,s>0?0x165ca1:0xc0371d)
    for(const k of sides){
      yield
      const u=z+k*.233
      solid.box(length-.214,1.58,u,.019,.24,.218,white)
      solid.box(length-.226,1.63,u,.015,.15,.124,s>0?0x1d7091:0xd35223)
    }
  }
  return ()=>{floor();ceiling();walls();directory()}
}
