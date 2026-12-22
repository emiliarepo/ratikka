import type {Part,Instance} from './kit.js'
import type {StreetVehicle} from './index.js'
import * as THREE from 'three'
import {V,pi,sides,seed,transform} from './kit.js'

const charcoal=0x20232b, rubber=0x16181d, silver=0xb9c1c5, white=0xffffff
const paints=[0x914035,0x283544,0x235467,0xe3e4df,0xb7babe,0x454954,0x235189,0xf6f5eb,
  0x686f76,0x303437,0xb02a23,0xe4ded0,0x506e68,0x424158,0x90979b,0x23252c]

export function tint(a:number,type?:string){
  return type==='bus'?0x1465a5:type==='van'&&a%3?0xe2e1da:paints[a%16]
}

// Rings run anticlockwise from the right rear. Extra points keep corners tight.
function shell(rows:readonly (readonly [number,number,number,number])[],corner=.12) {
  const pos=[],idx=[]
  for(const [y,x,f,r] of rows){
    const a=pos.length/3, k=corner
    for(const [u,v] of [[x-k,r],[-x+k,r],[-x+k*.28,r-k*.28],[-x,r-k],
      [-x,f+k],[-x+k*.28,f+k*.28],[-x+k,f],[x-k,f],[x-k*.28,f+k*.28],[x,f+k],[x,r-k],[x-k*.28,r-k*.28]]) pos.push(u,y,v)
    if(a) for(let j=0;j<12;j++){
      const l=a+j,h=a+(j+1)%12
      idx.push(l-12,l,h,h,h-12,l-12)
    }
  }
  const last=pos.length/3-12
  for(let i=1;i<11;i++) idx.push(0,i,i+1,last,last+i+1,last+i)
  const g=new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.computeVertexNormals()
  return g
}

const specs:readonly (readonly [number,number,number,number,number,number,number,number,number,number,number])[]=[
  // width radius, half length, tyre radius, axles, belt, roof, windscreen and backlight
  [.89,2.13,.321,-1.34,1.31,.887,1.47,-1.21,-.46,1.82,1.36],
  [.93,2.36,.343,-1.47,1.41,.967,1.61,-1.32,-.53,2.23,1.94],
  [.91,2.30,.323,-1.44,1.365,.922,1.437,-1.32,-.48,1.717,.92],
  [1.01,2.66,.362,-1.65,1.61,1.12,2.15,-2.16,-1.54,2.59,2.53],
  [1.26,5.93,.486,-3.28,2.95,1.06,3.04,-5.875,-5.75,5.86,5.82]
]
function vehicle(part:Part,index:number) {
  const [w,l,r,front,rear,belt,roof,f,F,b,B]=specs[index]
  const bus=index===4,van=index===3, tall=bus||van
  const sill=w-.052, top=w-(bus?.081:van?.112:.189)
  const ty=roof-(tall?.17:.082), dy=ty-belt
  const capacity=bus?8:28
  const body=part(capacity,({add,box,rod,ball})=>{
    add(shell([[.184,w-.079,-l+.129,l-.126],[.269,w-.015,-l+.04,l-.035],
      [.422,w,-l,l],[belt-.164,w,-l+.032,l-.022],[belt-.075,w-.018,-l+.088,l-.05],
      [belt,sill,-l+(bus?.065:.174),l-.08]]))
    add(shell([[ty-.016,top+.011,F-.024,B+.023],[ty+.039,top,F,B],
      [roof,top-.072,F+.101,B-.074]],.143))
    for(const s of sides){
      const u=s*sill, v=s*top
      for(const [z,Z,size] of [[f+.044,F+.048,.044],[b-.047,B-.047,tall?.069:.082]]){
        rod(white,new V(u-s*.034,belt-.018,z),new V(v-s*.039,ty,Z),size,size)
      }
      const mirror=f+.245
      rod(charcoal,new V(u,belt+.054,mirror),new V(s*(w+.118),belt+.123,mirror),.029)
      ball(white,s*(w+.122),belt+.132,mirror,.113,.063,.071)
      if(!bus) for(const z of [f+.982,f+1.904]) box(white,s*(w+.004),belt-.137,z,.028,.034,.179)
      if(van){
        box(white,s*(sill-.053),belt+dy*.5,1.01,.07,dy,3.058,0,0,s*.064)
      }
    }
    if(van) box(white,0,belt+dy*.48,b-.02,1.84,dy,.097)
  },'paint')
  const glass=part(capacity,({add})=>{
    const pane=add(shell([[belt-.01,sill,f,b],[belt+.038,sill-.009,f+.021,b-.018],
      [ty-.048,top+.012,F-.04,B+.029],[ty,top,F,B]],.098))
    const rgb=pane.attributes.color
    for(let i=0;i<rgb.count;i++){
      const row=Math.floor(i/12), shade=[.45,.52,1.86,1.4][row]
      rgb.setXYZ(i,shade,shade,shade)
    }
  },'glass')
  const trim=part(capacity,({add,rod,box,ball,tube})=>{
    box(rubber,0,.203,0,2*w-.238,.103,2*l-.429)
    for(const s of sides){
      for(const axle of [front,rear]){
        const x=s*(w+.003)
        tube(rubber,x,r,axle,r+.026,.034,18,pi+.42,-.21)
        rod(rubber,new V(s*(w-.036),r,axle),new V(x+.011*s,r,axle),r+.04,r+.04,18)
      }
      box(charcoal,s*w,.261,(front+rear)/2,.023,.069,rear-front-2*r-.064)
      const pillars=bus?[-4.53,-3.05,-1.56,0,1.61,3.12,4.52]:van?[-.55]:[f+1.163,b-(b-B+.145)]
      for(const z of pillars){
        rod(charcoal,new V(s*sill,belt,z),new V(s*top,ty,z+.044),.053,.053,6)
        if(!bus) box(0x42454a,s*(w+.002),belt*.61,z,.009,belt*.63,.009)
      }
      box(charcoal,s*sill,belt+.003,(f+b)/2,.027,.039,b-f-.151)
      box(silver,s*(sill+.007),belt-.022,(f+b)/2,.022,.012,b-f-.152)
      if(index===1) box(charcoal,s*(top-.131),roof+.024,(F+B)/2,.039,.046,B-F-.31)
      if(bus) {
        box(0xe4edf0,s*(w+.001),.806,0,.014,.235,l*2-.38)
        box(0x2d98c4,s*(w+.002),.595,0,.014,.171,l*2-.38)
        box(charcoal,s*(w-.027),2.602,0,.049,.048,11.38)
        box(charcoal,s*(w-.054),2.295,0,.038,.033,11.44)
        box(0xe8a839,s*.59,2.25,0,.03,.03,10.66)
        for(const z of [-3.02,0,2.94]) rod(0xe8a839,new V(s*.59,belt,z),new V(s*.59,2.25,z),.018)
        if(s===1) for(const z of [-5.083,-.15,4.48]){
          box(charcoal,w+.014,1.364,z,.031,2.316,1.22)
          for(const d of sides) box(0x334857,w+.035,1.556,z+d*.288,.017,1.779,.478)
        }
      }
      for(const end of sides){
        box(charcoal,s*w*.709,belt-.274,end*(l-.021),w*.452,.148,.066)
        box(end<0?0xb8c3c6:0x9b1923,s*(w-.009),belt-.246,end*(l-.295),.031,.109,.313)
      }
      for(const z of bus?[-4,-2.56,-1.14,.28,1.7,3.12,4.54]:[f+.936,f+1.76]){
        const x=s*w*.479
        box(charcoal,x,belt+.033,z,w*.463,.386,.137,-.147)
        ball(0x34353a,x,belt+.263,z+.049,.126,.094,.075)
      }
    }
    box(charcoal,0,belt+.013,f+.273,w*1.77,.102,.41)
    ball(0xaa836b,-w*.459,belt+.318,f+.727,.103,.139,.108)
    ball(0x37302e,-w*.459,belt+.396,f+.73,.107,.079,.116)
    box(0x344452,-w*.459,belt+.092,f+.739,.374,.283,.217)
    box(rubber,0,.391,-l-.006,w*1.224,.223,.059)
    for(let i=0;i<3;i++) box(0x4b5053,0,.323+i*.064,-l-.04,w*1.16,.009,.012)
    box(0x282b2f,0,belt-.25,-l-.014,w*1.019,.111,.042)
    box(silver,0,belt-.208,-l-.038,w*1.042,.016,.009)
    if(!tall) {
      for(const s of sides) {
        rod(0x454749,new V(s*w*.691,belt+.002,f),new V(s*w*.538,belt+.002,-l+.171),.004)
        box(charcoal,s*w*.807,.344,-l+.004,.195,.065,.027)
        box(silver,s*w*.807,.354,-l-.011,.131,.013,.012)
      }
      box(charcoal,0,belt-.094,l-.029,w*1.568,.012,.017)
      box(0x8c1d17,0,.299,l-.021,w*1.58,.025,.016)
    }
    if(bus) {
      box(charcoal,0,ty-.15,F-.029,2*top-.166,.256,.106)
      box(0xdee3e4,0,roof+.119,.89,1.69,.258,5.42)
    }
    for(const s of sides){
      const z=s*(l+.048)
      box(0xe9ebe5,0,.438,z,.477,.113,.019)
      box(0x2653a0,-s*.214,.438,z+s*.012,.039,.109,.008)
      for(let j=0;j<6;j++) box(charcoal,-s*(.145-j*.061),.438,z+s*.012,.027,.057,.006)
    }
  })
  const lights=(s:number)=>part(capacity,({box})=>{
    for(const side of sides){
      box(white,side*w*.708,belt-.257,s*(l+.017),w*.388,index===2?.031:.052,.027,0,0,side*(index===0?.098:-.052))
      if(index===1) box(white,side*w*.708,belt-.311,s*(l+.018),w*.342,.021,.027)
      else box(white,side*w*(index===2?.539:.879),belt-.285,s*(l+.018),.034,.093,.027)
    }
    if(index===2&&s>0) box(white,0,belt-.251,l+.01,w*1.08,.026,.016)
    if(s>0) box(white,0,ty-.018,B+.046,.437,.027,.031)
  },'lamp')
  const headlights=lights(-1),tails=lights(1)
  return (base:THREE.Matrix4,a:number,angle:number,braking:boolean|undefined,night:number,wheel:Instance)=>{
    body(base,tint(a,bus?'bus':van?'van':'car'))
    trim(base)
    glass(base,0x577483)
    headlights(base,night>.34?0xfff6d5:0xe3edf1)
    tails(base,braking?0xff301e:night>.34?0xd92018:0x8f171b)
    for(const axle of [front,rear]) for(const s of sides)
      wheel(base,white,s*(w-.062),r,axle,-angle/r,s<0?pi:0,0,r,r,r)
  }
}

// A municipal snow tractor, about as long as a car: a tall glass cab on small
// wheels, an angled blade in front, a brush behind and a beacon on top.
function snowplough(part:Part){
  const orange=0xf08a24,r=.43,axles=[-1.0,1.05]
  const body=part(2,({box,rod,ball})=>{
    box(charcoal,0,.6,.05,.95,.3,3.3)
    box(orange,0,.98,1.02,1.32,.62,1.35)
    box(0xc96f16,0,1.31,1.02,1.16,.08,1.2)
    for(let i=0;i<4;i++)box(charcoal,0,.8+i*.12,1.71,.9,.05,.03)
    box(orange,0,.82,-.72,1.36,.36,1.3)
    box(orange,0,2.27,-.42,1.4,.13,1.5)
    for(const s of sides){
      for(const [z,Z] of [[-1.28,-1.02],[.3,.28]])rod(charcoal,new V(s*.63,.98,z),new V(s*.61,2.22,Z),.035)
      box(charcoal,s*.78,1.75,-1.12,.12,.3,.06)
      for(const axle of axles)box(charcoal,s*.76,.93,axle,.3,.06,.98)
    }
    // The driver, wrapped up well, and a flask on the dashboard.
    ball(0x2f5fa8,0,1.33,-.1,.25,.33,.19)
    ball(0xb98a6c,0,1.77,-.12,.1,.13,.11)
    ball(0xc23b32,0,1.87,-.1,.115,.08,.125)
    box(silver,.38,1.13,-.95,.07,.19,.07)
  },'paint')
  const glass=part(2,({box})=>{
    box(white,0,1.6,-1.16,1.2,1.1,.03,.2)
    for(const s of sides)box(white,s*.63,1.6,-.4,.03,1.1,1.4)
    box(white,0,1.6,.29,1.2,1.1,.03)
  },'glass')
  const blade=part(2,({box,rod})=>{
    for(const [y,z,a] of [[.17,-.1,.5],[.4,.02,.1],[.64,-.03,-.4]] as const)box(0xf4c21f,0,y,z,2,.27,.05,a)
    box(charcoal,0,.05,-.16,2,.09,.05,.4)
    for(const s of sides){
      rod(0xe5482d,new V(s*.95,.68,-.1),new V(s*.95,1.3,-.06),.018)
      rod(charcoal,new V(s*.3,.42,.04),new V(s*.3,.5,.55),.045)
    }
  },'paint')
  const brush=part(2,({rod,tube})=>{
    rod(0x2f5fa8,new V(-.95,0,0),new V(.95,0,0),.25,.25,12)
    for(let i=0;i<8;i++)tube(0x9bb7dd,-.88+i*.25,0,0,.25,.025,10)
  })
  const lamp=part(10,({box})=>box(white,0,0,0,1,1,1),'lamp')
  return (base:THREE.Matrix4,angle:number,braking:boolean|undefined,night:number,time:number,wheel:Instance)=>{
    body(base)
    glass(base,0x577483)
    blade(base,white,0,.02,-1.98,0,.4)
    brush(base,white,0,.27,2.02,-angle*3,.25)
    lamp(base,Math.sin(time*7.5)>.1?0xffb02a:0x7a4a10,0,2.43,-.3,0,0,0,.2,.2,.2)
    for(const s of sides){
      lamp(base,night>.34?0xfff6d5:0xe3edf1,s*.5,1.05,-1.39,0,0,0,.2,.13,.03)
      lamp(base,braking?0xff301e:night>.34?0xd92018:0x8f171b,s*.56,1.15,1.71,0,0,0,.14,.12,.03)
      for(const axle of axles)wheel(base,white,s*.74,r,axle,-angle/r,s<0?pi:0,0,r,r,r)
    }
  }
}

/** A night's snow over a parked car, with only the smallest hole scraped to see through. */
function blanket(part:Part){
  const [w,l,,,,belt,roof,f,F,b,B]=specs[0],top=w-.189
  return part(1,({add,ball,box})=>{
    add(shell([[belt-.09,w-.01,f-.13,b+.1],[belt+.09,w-.04,f-.08,b+.09],[roof-.06,top+.09,F-.09,B+.12],[roof+.1,top+.03,F-.02,B+.05],[roof+.17,top-.2,F+.25,B-.25]],.2))
    ball(white,0,belt-.03,(f-l)/2+.03,w*.86,.11,(l+f)/2+.16)
    ball(0xf6f8fb,-.25,roof+.15,.5,.42,.09,.6)
    ball(white,.2,roof+.14,.1,.4,.1,.5)
    ball(white,0,belt-.02,(b+l)/2-.02,w*.8,.1,(l-b)/2+.1)
    // Left, where the driver sits.
    box(0x27323b,-w*.42,(belt+roof)/2+.02,(f+F)/2-.115,.3,.17,.02,-.98)
  })
}

export function vehicles(part:Part) {
  let snow:ReturnType<typeof blanket>|undefined
  let plough:ReturnType<typeof snowplough>|undefined
  const wheel=part(240,({rod,tube,box})=>{
    const disk=(color:number,x:number,r:number)=>rod(color,new V(x-.057,0,0),new V(x,0,0),r,r,14)
    tube(rubber,0,0,0,.823,.177,18)
    disk(rubber,.196,.86)
    disk(0x37393e,.206,.663)
    tube(silver,.217,0,0,.621,.043,15)
    for(let i=0;i<7;i++){
      const t=i*pi*2/7
      box(silver,.228,.373*Math.cos(t),.373*Math.sin(t),.048,.479,.106,t+.124)
    }
    disk(0x959b9e,.265,.204)
    disk(charcoal,.275,.093)
  },'paint')
  const models=specs.map((_,i)=>vehicle(part,i))
  return ({id,x,y,z,yaw,pitch,braking,type,plough:clears,snowed}:StreetVehicle,distance:number,night:number,time=0)=>{
    const a=seed(id+311)
    const model=models[type==='bus'?4:type==='van'?3:(a>>>9)%3]
    const flat=transform(null,x,y,z,0,yaw),base=pitch?transform(flat,0,0,0,pitch):flat
    if(clears)return (plough??=snowplough(part))(base,distance,braking,night,time,wheel)
    // The blanket is cut for the hatchback.
    if(snowed)(snow??=blanket(part))(base)
    model(base,a,distance,braking,night,wheel)
  }
}
