import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {islandDirectory} from '../stations/information.js'
import type {PlatformInterior} from '../stations/interior.js'

const sides=[-1,1],ink=0x23222a,steel=0xa7a6a6,white=0xfaffff
const seats=[13,21,35,45,56,66,111,121]
const panels=[17,40,61,116],displays=[28,51,69,127]

function terrazzo({frame:{world,length,half},maps,group,dots}:PlatformInterior){
  const stone=new Batch(world,maps.floor,undefined,([x,,z])=>[x/2.95,z/2.95])
  function light([x,,z]:Point){
    const d=half(x)-Math.abs(z)
    const glow=.46*Math.exp(-((d-1.42)**2)/.71)+.095*Math.cos(x*1.075)**6
    const contact=(u:number,w:number,r:number)=>Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.44)**2+(z/r)**2))
    const shade=Math.max(...seats.map(u=>contact(u,1.4,.74)),...panels.map(u=>contact(u,1.5,.27)),
      ...displays.map(u=>contact(u,.22,.71)),contact(92.6,6.7,1.84))
    return (.453+.175*Math.min(1,Math.abs(z)/2)+glow)*(1-.68*shade)
  }
  const bands=[0,.58,.68,.9,1.42,2,2.77,3.54,4.16,4.51,4.8,5]
  for(const s of sides)for(let i=0;i<270;i++)for(let j=1;j<bands.length;j++){
    const p=(u:number,k:number):Point=>[u*length/270,0,s*(k===bands.length-1?0:half(u*length/270)-bands[k])]
    const a=p(i,j-1),b=p(i+1,j-1),c=p(i+1,j),d=p(i,j)
    const material=j===2?dots:stone
    material.quad(a,b,c,d,j===1?0xfffdfa:j===2?0xffeb74:0xd9d8d5,[a,b,c,d].map(light),.84,.5)
  }
  return stone.finish(group)
}

function furniture({solid,sign,block,boards,high}:PlatformInterior){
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
    for(let i=-2;i<=2;i++)block(x+i*.55,0,.62)
    for(const k of sides){
      box(x+k*1.1,.268,0,.068,.078,.81,steel)
      for(const s of sides)post(x+k*1.1,s*.31,.039,0,.32)
    }
    for(const s of sides){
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
    for(let i=-4;i<=4;i++)block(x+.39*i,0,.204)
    box(x,.68,0,3.28,1.89,.083,steel)
    for(const u of [-1.57,0,1.57]){
      post(x+u,0,.033,0,2.64)
      post(x+u,0,.079,0,.022)
    }
    for(const s of sides){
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
    box(x,0,0,.22,.41,.76,ink)
    box(x,.4,0,.205,1.7,1.018,ink)
    for(const s of sides)block(x,s*.285,.26)
  }
}

function vault({frame:{world,length},solid,group}:PlatformInterior){
  const slats=paint(64,512,c=>{
    c.fillStyle='#242123';c.fillRect(0,0,64,512)
    for(let y=0;y<512;y+=32){
      c.fillStyle='#aea79f';c.fillRect(0,y,64,20)
      c.fillStyle='#d2cabe';c.fillRect(0,y,64,3)
      c.fillStyle='#706b69';c.fillRect(0,y+19,64,3)
    }
  })
  const roof=new Batch(world,slats,undefined,([x,,z])=>[x*.125,z/1.53])
  const crest=(z:number)=>6.02-1.84*(z/9.7)**2
  for(const s of sides){
    for(let i=0;i<28;i++){
      const z=9.7*i/28,d=9.7*(i+1)/28
      const p=(x:number,v:number,h=0):Point=>[x,crest(v)-h,s*v]
      const cuts=i<10?[0,88,104,length]:s<0?[0,98,104,length]:[0,length]
      for(let j=0;j<cuts.length;j+=2){
        const a=cuts[j],b=cuts[j+1]
        const shade=(v:number)=>.36+.24*Math.cos(v*.31)**2
        roof.quad(p(a,z),p(b,z),p(b,d),p(a,d),0xfff8fa,[shade(z),shade(z),shade(d),shade(d)])
        for(let x=Math.ceil((a+.1)/5.8)*5.8;x<b;x+=5.8)
          solid.quad(p(x,z,.021),p(x+.035,z,.021),p(x+.035,d,.021),p(x,d,.021),ink)
        for(const x of [a,b]){
          if(x===88)continue
          const end=x===0||x===length
          const base=end?4.18:4.09
          solid.quad(p(x,z),p(x,d),[x,base,s*d],[x,base,s*z],0x38343a)
        }
      }
    }
    const edge=9.7*10/28*s
    const rise=(x:number,v:number):Point=>[x,crest(v)+(x-88)*.17,s*v]
    solid.quad([88,crest(edge),edge],[98,crest(edge),edge],rise(98,Math.abs(edge)),rise(88,Math.abs(edge)),ink)
    for(let i=0;i<10;i++){
      const z=9.7*i/28,d=9.7*(i+1)/28
      roof.quad(rise(88,z),rise(98,z),rise(98,d),rise(88,d),0x968b85)
    }
  }
  const free=roof.finish(group)
  return ()=>{free();slats.dispose()}
}

function trackside({solid,rock,frame:{length,half,world},group,boards,sign}:PlatformInterior){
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
        for(let i=0;i<3;i++)wave(y+28+i*78,j===4?navy:pale)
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
    const p=(u:number,h:number,d:number):Point=>[u,h,(half(u)+d)*s]
    const strip=(a:number,b:number,d:number,color:number,l=1,r=1)=>
      solid.quad(p(0,a,d),p(length,a,d),p(length,b,d),p(0,b,d),color,[l,l,r,r])
    strip(-1.6,0,0,0x787777,.31,.89)
    strip(-.18,-.013,.018,0xcecec7)
    for(let i=0;i<45;i++){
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
    strip(2.07,2.312,4.43,0xe2dbd4,.66,.85)
    strip(2.312,2.57,4.43,0xc43222,.61,.66)
    for(const y of [3.71,3.83,3.95,4.07])strip(y,y+.046,4.61,ink)
    const n=46,r=3.63*s
    for(let i=0;i<n;i++){
      const a=i*length/n,b=(i+1)*length/n,m=(a+b)/2
      box(m,3.26,r,b-a-.014,.62,1.89,0x7d7a7f)
      const z=2.68*s
      solid.quad([a,3.295,z],[b,3.295,z],[b,3.874,z],[a,3.874,z],0x77718c,[.97,.97,.56,.52])
      for(const k of sides){
        const u=r+k*.49
        for(let j=0;j<2;j++){
          const x=a+j*(b-a)/2+.026,y=x+(b-a)/2-.058
          solid.quad([x,3.248,u-.211],[y,3.248,u-.211],[y,3.248,u+.211],[x,3.248,u+.211],white,[1.26,1.26,1.17,1.17])
        }
        if(!(m>97&&m<105))box(m,3.86,r+.81*k,.043,2.15-1.84*((r+.81*k)/9.7)**2,.043,ink)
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
      const d=x===0?0:2.08*s
      solid.quad([x,0,d],[x,0,s*half(x)],[x,4.18,s*half(x)],[x,4.18,d],0x4c494d,[.43,.31,.81,.9])
      const end=x===0?.025:x-.025
      if(x===0){
        for(let i=0;i<5;i++){
          const z=s*(i+.5)*.995
          box(end,0,z,.06,3.56,.986,0xc5c5bd)
          box(end+.04,1.31,z,.032,.096,.986,0xd84627)
        }
        const a=s*2.34+1.64,b=s*2.34-1.64
        box(.064,1.59,2.34*s,.024,.57,3.34,ink)
        way.quad([.081,1.62,a],[.081,1.62,b],[.081,2.13,b],[.081,2.13,a],white)
      }
    }
  }
  solid.quad([length,2.94,-2.08],[length,2.94,2.08],[length,4.18,2.08],[length,4.18,-2.08],0x474348)
  const free=paper.finish(group),release=way.finish(group)
  return ()=>{free();release();prints.dispose();closure.dispose()}
}

export function interior(room:PlatformInterior){
  const {group,frame:{world,length},station,line,solid,block,sign,boards}=room
  const floor=terrazzo(room),ceiling=vault(room),walls=trackside(room)
  furniture(room)
  const directory=islandDirectory(group,world,station,line,displays)
  const bay=(2*Math.round((Math.round(length/4)/2-1.5)/2)+1.5)*length/Math.round(length/4)
  solid.box(bay,3.816,0,.098,.101,5.47,ink)
  for(const s of sides)solid.box(bay,3.91,s*2.16,.045,2.04,.045,ink)
  for(let x=70;x<88;x+=2.68)for(const d of [-.54,.54]){
    const h=5.978
    solid.box(x,h,d,.228,.029,.198,ink)
    solid.quad([x-.071,h-.008,d-.077],[x+.071,h-.008,d-.077],[x+.071,h-.008,d+.077],[x-.071,h-.008,d+.077],white)
  }
  for(const s of sides)block(length-2.09,s*2.113,.104)
  for(let x=87.34;x<99.72;x+=.6)for(const d of [-1.25,0,1.25])block(x,d-.66+(x-87)*.053,.613)
  solid.box(101,4.056,-3.11,6,.332,13.18,0x494654)
  for(const z of [-2.43,-.68,1.05,2.79])for(let i=0;i<5;i++){
    const x=88.83+i*1.94,y=5.91+(x-88)*.17-1.84*(z/9.7)**2
    solid.quad([x-.888,y-.151,z-.079],[x+.888,y+.151,z-.079],[x+.888,y+.151,z+.079],[x-.888,y-.151,z+.079],white)
  }
  for(const [a,b] of [[-3.48,-1.89],[1.84,3.48]]){
    solid.quad([98,4.056,a],[98,4.056,b],[98,7.89,b],[98,7.89,a],ink)
  }
  const end=length-2.09
  for(const s of sides){
    solid.box(end,0,s*2.113,.202,3.02,.101,steel)
    solid.box(end,2.785,s*3.18,.183,.45,2.165,ink)
    sign([end-.101,2.809,s*3.18-1.02],[end-.101,2.809,s*3.18+1.02],.398,0)
    for(let i=0;i<10;i++){
      const z=s*(2.27+i*.265)
      solid.box(length-.019,.07,z,.043,2.69,.035,0x737076)
    }
  }
  solid.box(end,2.78,0,.24,.533,4.23,ink)
  sign([end-.13,2.805,-2.047],[end-.13,2.805,2.047],.477,boards.combined)
  return ()=>{floor();ceiling();walls();directory()}
}
