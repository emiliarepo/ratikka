import {vilhonkatuCorner,cornerSurfaces} from './vilhonkatu.js'
import {landingBoard,landingStrip,mirrorCeiling} from './finishes.js'
import type {Group} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {add,dist,dot,normal,point,sub,unit,type Plan} from '../../parts/access/passage.js'
import {clockDial} from '../../parts/displays/index.js'
import {batchArtwork,paint,polished} from '../../parts/platforms/finishes.js'
import {stationName,exitBoard,signSymbol} from '../../parts/platforms/wayfinding.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {universityEast} from './east.js'
import {hallAxis as axis,hallPoint as at,wcFront,universityB,universityBank,universityHallPlan as plan,universityPublicLevels} from './public-fit.js'

const {hall,platform}=universityPublicLevels
const steel=0xa9aeb1,ink=0x23252b,white=0xfff9ed,blue=0x1669af
const xy=([x,,z]:Point):Plan=>[x,z]
const top=xy(universityBank.from),bottom=xy(universityBank.to),foot=xy(universityBank.landing)
const run=dist(top,bottom)
const walk=unit(bottom,foot),across=normal(walk)
const island=(s:number,w:number)=>add(add(bottom,walk,s),across,w)
const opposite=(axis:Plan):Plan=>[-axis[0],-axis[1]]
type Paint=CanvasRenderingContext2D

function neon(c:Paint){
  const palette=['#188aff','#59ff51','#ff3c22','#eec638','#264fff','#ff3616','#66fa49']
  const bg=c.createLinearGradient(0,0,0,512)
  bg.addColorStop(0,'#1c1a21');bg.addColorStop(.52,'#090e19');bg.addColorStop(1,'#243347')
  c.fillStyle=bg;c.fillRect(0,0,2048,512)
  for(const depth of [2,1,0]){
    c.save()
    c.globalAlpha=depth===0?1:.21/depth
    c.scale(1/(1+depth),1/(1+depth))
    for(let i=0;i<17*(1+depth);i++){
      const x=54+i*122,y=(1+depth)*229+105*Math.cos(i*1.6)+depth*64
      const a=i*1.291
      c.strokeStyle=c.shadowColor=palette[i%7]
      c.beginPath()
      if(i%5<3){
        const dx=91*Math.cos(a),dy=91*Math.sin(a)
        c.moveTo(x-dx,y-dy);c.lineTo(x+dx,y+dy)
      }else c.arc(x,y,46+i*17%61,a,a+Math.PI*(i%4===0?1.83:.59))
      for(const size of [54,23,9]){
        c.shadowBlur=size;c.lineWidth=size===9?5:7;c.stroke()
      }
      c.strokeStyle='#fffcfb';c.lineWidth=2.2;c.stroke()
    }
    c.restore()
  }
  for(let x=0;x<2048;x+=256){
    c.fillStyle='#fffded18';c.fillRect(x+6,0,16,512)
    c.fillStyle='#bccfcf';c.fillRect(x,0,4,512)
    c.fillStyle='#171d2d';c.fillRect(x+4,0,3,512)
  }
  for(const y of [14,431,483]){
    c.fillStyle='#e7f6ff99';c.fillRect(0,y,2048,3)
  }
}
function mirror(c:Paint){
  const colours=['#302f30','#33403f','#7c6558','#9c8780','#805447','#494748','#364643','#2a2826']
  const bg=c.createLinearGradient(0,0,1024,0)
  colours.forEach((v,i)=>bg.addColorStop(i/7,v))
  c.fillStyle=bg;c.fillRect(0,0,1024,512)
  for(let z=0;z<512;z+=2)for(let i=0;i<32;i++){
    const x=i*33+5*Math.sin(i+z*.051)+3*Math.cos(.26*z+i)
    const glow=Math.cos(.02*z+i*1.7)
    c.fillStyle=glow>.71?'#e4e6d44a':glow>0?'#42332948':'#101d2553'
    c.fillRect(x,z,22+glow*9,2)
    if(i%6===1){
      c.fillStyle=glow>0?'#78ffd133':'#fe4a3154'
      c.fillRect(x+4,z,glow*11,2)
    }
  }
  c.fillStyle='#efe6d36e'
  for(let i=0;i<1024;i+=128)c.fillRect(i,0,2,512)
  for(let j=0;j<512;j+=128)c.fillRect(0,j,1024,2)
}
function windowDisplay(c:Paint){
  const products=['#ffd796','#98472d','#4c7679','#d69e58','#a9ae76','#e4ede6','#b83738']
  const fascia=[['R-kioski','#164584'],['picnic','#fec343'],['K-Supermarket','#edefee'],['TOKMANNI','#ff6446'],null,['CandyKing','#fff8e9']] as const
  for(const [i,title] of fascia.entries()){
    const y=i*512
    if(!title){
      const glass=c.createLinearGradient(0,y,0,y+512)
      glass.addColorStop(0,'#1c1e22');glass.addColorStop(.24,'#252629')
      glass.addColorStop(.28,'#393b3e');glass.addColorStop(1,'#111923')
      c.fillStyle=glass;c.fillRect(0,y,1024,512)
      c.textAlign='center';c.fillStyle='#efece7';c.font='800 95px Arial'
      c.fillText('POP UP',370,y+232,479)
      c.font='900 177px Arial';c.fillText('GYM',370,y+382,483)
      c.fillStyle='#e7c92d';c.fillRect(0,y+439,635,65)
      c.fillStyle='#080b0f';c.fillRect(651,y+113,371,391)
      c.fillStyle='#f6f7ee';c.font='900 69px Arial';c.fillText('NOCCO',835,y+349,352)
      c.fillStyle='#f26234';c.fillRect(680,y+370,310,11)
      for(const x of [214,580,783]){
        c.fillStyle='#c2dfe916';c.beginPath()
        c.moveTo(x,y+21);c.lineTo(x+95,y+21);c.lineTo(x-91,y+508);c.lineTo(x-186,y+508);c.fill()
      }
      continue
    }
    const light=c.createLinearGradient(0,y,0,y+512)
    light.addColorStop(0,'#211d1c');light.addColorStop(.25,i===1?'#debe85':'#8c8981')
    light.addColorStop(.6,'#534139');light.addColorStop(1,'#241f1d')
    c.fillStyle=light;c.fillRect(0,y,1024,512)
    for(let x=0;x<1024;x+=160){
      c.fillStyle='#fff9c9';c.fillRect(x+20,y+103,120,7)
      c.fillStyle='#f9ebce77';c.fillRect(x+53,y+124,68,5)
    }
    for(let j=0;j<4;j++){
      const base=y+465-j*65
      for(let x=0;x<1024;x+=18){
        const h=24+(x*181+j*83)%32
        c.fillStyle=products[(Math.floor(x/74)+i+j*3)%7]
        c.fillRect(x,base-h,15,h)
        c.fillStyle='#faf1dc98';c.fillRect(x+2,base-h+6,11,12)
        c.fillStyle='#211c1655';c.fillRect(x+11,base-h,4,h)
      }
      c.fillStyle='#211e18';c.fillRect(0,base,1024,12)
      c.fillStyle='#dac9a5';c.fillRect(0,base,1024,4)
      for(let x=0;x<1024;x+=58){c.fillStyle='#ffe48c';c.fillRect(x,base,24,10)}
    }
    if(i===5){
      for(let j=0;j<20;j++){
        const x=51*j
        c.fillStyle='#3b3033';c.fillRect(x,y+193,48,319)
        c.fillStyle=['#bc1962','#60ab60','#e88b22','#a31266'][j%4]
        c.fillRect(x+4,y+198,39,207)
        c.fillStyle='#faede5';c.fillRect(x+5,y+214,38,7)
        for(let row=0;row<5;row++){
          const base=y+239+row*34
          c.fillStyle='#342d30';c.fillRect(x+8,base,32,28)
          c.fillStyle=products[(row+j*3)%products.length];c.fillRect(x+10,base+6,28,21)
          c.fillStyle='#e2f5ff66';c.fillRect(x+10,base+6,28,6)
        }
        c.fillStyle=products[j%products.length];c.fillRect(x+7,y+443,33,43)
      }
    }
    if(i===1){
      c.fillStyle='#ae783b';c.fillRect(0,y+82,1024,190)
      c.fillStyle='#e7dcb6';c.fillRect(0,y+92,1024,22)
      for(let j=0;j<15;j++){
        c.fillStyle='#1978b6';c.fillRect(j*45,y+92,23,22)
      }
      for(let j=0;j<4;j++){
        const x=126+j*191
        c.fillStyle='#2e3031';c.fillRect(x,y+143,177,106)
        c.fillStyle='#faf0c1';c.font='bold 17px Arial';c.textAlign='left'
        c.fillText(['AAMIAINEN','LOUNAS','KAHVI','SALAATIT'][j],x+13,y+168)
        for(let r=0;r<4;r++)c.fillRect(x+14,y+182+r*13,89+(r*7+j*11)%48,4)
      }
      c.fillStyle='#e7d2a3';c.fillRect(0,y+349,1024,16)
      c.fillStyle='#946546';c.fillRect(0,y+365,1024,147)
      c.fillStyle='#5e402a'
      for(let x=0;x<1024;x+=14)c.fillRect(x,y+365,3,147)
      c.fillStyle='#272525';c.fillRect(738,y+282,138,66)
      c.fillStyle='#b9ccdb';c.fillRect(747,y+289,120,51)
      for(let row=0;row<3;row++){
        const d=y+343+row*57
        c.fillStyle='#292525';c.fillRect(26,d-61,524,61)
        c.fillStyle='#ffd994';c.fillRect(35,d-60,499,4)
        for(let j=0;j<8;j++){
          c.beginPath();c.ellipse(69+62*j,d-21,23,16+j%5,.17,0,Math.PI*2)
          c.fillStyle=j%3?'#dca155':'#eec985';c.fill()
          c.fillStyle='#63814b';c.fillRect(45+j*62,d-20,44,5)
          c.fillStyle='#fff4c4';c.fillRect(52+j*62,d-14,35,3)
        }
        c.fillStyle='#ecd6b6';c.fillRect(28,d-3,521,4)
      }
    }
    if(i===2){
      c.fillStyle='#363e40';c.fillRect(0,y+90,209,422)
      c.fillStyle='#e8f4e3';c.font='bold 26px Arial';c.textAlign='center'
      c.fillText('TERVETULOA',104,y+211,192);c.fillText('VÄLKOMMEN',104,y+248,192)
      c.fillStyle='#cd693b';c.font='bold 89px Arial';c.fillText('K',104,y+362)
      c.fillStyle='#48626a';c.fillRect(443,y+93,254,419)
      c.fillStyle='#a0b7bc';c.fillRect(564,y+91,7,421)
      c.fillStyle='#fffeee88';c.fillRect(444,y+342,249,21)
    }
    if(i===3){
      c.fillStyle='#252b30';c.fillRect(409,y+95,615,417)
      c.fillStyle='#ede2d2';c.font='bold 53px Arial';c.textAlign='center'
      c.fillText('KAISANIEMI',711,y+291,561)
      c.fillStyle='#b54948';c.fillRect(520,y+313,362,7)
    }
    for(const x of [57,540,791]){
      c.beginPath();c.moveTo(x,y+100);c.lineTo(x+147,y+100)
      c.lineTo(x+52,y+512);c.lineTo(x-97,y+512);c.closePath()
      c.fillStyle='#d5efff1f';c.fill()
    }
    const [label,colour]=title
    c.fillStyle=i===0?'#ffc317':i===5?'#b70c55':'#252424';c.fillRect(0,y,1024,91)
    c.font=i===5?'italic bold 63px Georgia':'bold 73px Arial';c.fillStyle=c.shadowColor=colour;c.textAlign='center'
    c.shadowBlur=i===0?0:12;c.fillText(label,512,y+70);c.shadowBlur=0
  }
}

function posters(c:Paint){
  for(let i=0;i<3;i++){
    const y=i*560
    c.fillStyle=['#073f70','#f0dec4','#173a36'][i];c.fillRect(0,y,384,560)
    c.fillStyle=['#ffd29a','#e89d37','#eab699'][i]
    c.beginPath();c.arc(225,y+279,104,0,2*Math.PI);c.fill()
    for(let j=0;j<36;j++){
      const u=j*11,h=48+((j*193+i*71)%130)
      c.fillStyle=['#3c5a75','#9d3e2d','#487164'][i];c.fillRect(u,y+476-h,12,h+84)
      c.fillStyle='#ffefb6';c.fillRect(u+4,y+485-h,3,6)
    }
    c.fillStyle='#fff9e8';c.font='bold 46px Arial';c.textAlign='center'
    c.fillText(['HELSINKI','SAARET','KAISANIEMI'][i],192,y+79,348)
    c.fillRect(28,y+96,328,4)
    c.font='25px Arial';c.fillText(['Helsingfors','Suomenlinna · Sveaborg','Kajsaniemi'][i],192,y+140,352)
  }
  const dark=c.createLinearGradient(0,0,320,480)
  dark.addColorStop(0,'#1b1113');dark.addColorStop(.42,'#9b3417');dark.addColorStop(1,'#0e0909')
  c.fillStyle=dark;c.fillRect(0,0,384,560)
  for(let i=0;i<6;i++){
    c.strokeStyle=['#7b371f','#b34e16','#ffa05b','#fde0b8','#833422','#2b1d1b'][i];c.lineWidth=7+i*2
    c.beginPath();c.moveTo(143+i*12,-8)
    c.bezierCurveTo(102+i*14,183,438,103+18*i,158,195+21*i)
    c.bezierCurveTo(44,238+20*i,107,322,265,366+i*12)
    c.stroke()
  }
  c.fillStyle='#fffbf5';c.font='italic bold 73px Georgia';c.fillText('Classic',181,351)
  c.fillStyle='#c69252';c.fillRect(246,457,22,93)
  c.fillStyle='#451e0e';c.beginPath();c.ellipse(257,420,46,74,0,0,Math.PI*2);c.fill()
  c.fillStyle='#f8edd4';c.beginPath();c.ellipse(245,372,31,16,-.28,0,Math.PI*2);c.fill()
}
export function universityInterior(group:Group,bankY:(s:number)=>number,high:boolean,kaisa:boolean,vuori:boolean,east:boolean){
  const release:(()=>void)[]=[]
  const art=new Batch(p=>p),sign=concourseSigns(art,'Helsingin yliopisto','Helsingfors universitet')
  function textured(w:number,h:number,draw:(c:Paint)=>void){
    const map=typeof document==='undefined'?undefined:batchArtwork(w,h,draw)
    const b=new Batch(p=>p,map)
    release.push(()=>map?.dispose())
    return b
  }
  const ads=textured(384,1680,posters)
  const shop=textured(1024,3072,windowDisplay),glass=textured(2048,512,neon),polish=textured(1024,512,mirror)
  const head=new Batch(([s,h,w])=>point(at(s,w),hall+h))
  const lower=new Batch(([s,h,w])=>point(island(s,w),platform+h))
  for(const [i,brand,from,to] of [[1,2,1,13.7],[1,-1,13.8,24.53],[2,-1,.2,8.41],[3,4,.16,8.79],[4,-1,.12,5.07],[5,-1,.1,4.14],[12,3,.2,5.1],[15,-1,.3,11.1],[16,1,.1,12.19],[17,0,.25,6.87],[18,5,1.53,7.36],[18,-1,7.52,25.32]]){
    const dir=unit(plan[i],plan[(i+1)%plan.length]),depth=normal(dir)
    const p=(s:number,y:number,d=.08)=>point(add(add(plan[i],dir,s),depth,-d),hall+y)
    const span=to-from,count=Math.ceil(span/6.4)
    for(let j=0;j<count;j++){
      const a=from+j*span/count,b=from+(j+1)*span/count
      if(brand>=0&&(j===0||brand!==4)){
        shop.quad(p(b,.12),p(a,.12),p(a,2.79),p(b,2.79),white,[.81,.87,1.32,1.24],1,j===0?.165:.132,(5-brand)/6+.001)
        const canopy=(d:number,h:number)=>[p(a,h,d),p(b,h,d)] as const
        const [u,v]=canopy(.51,2.81),[g,h]=canopy(.08,2.81)
        art.quad(u,v,h,g,0x483e38,[.51,.64,.83,.94])
        art.quad(u,v,p(b,2.947,.51),p(a,2.947,.51),0x302b29)
        for(let s=a+.43;s<b-.43;s+=1.04){
          art.quad(p(s-.26,2.803,.36),p(s+.26,2.803,.36),p(s+.26,2.803,.31),p(s-.26,2.803,.31),0xfff3d9)
        }
      }else if(i>=2&&i<=5){
        art.quad(p(b,.12),p(a,.12),p(a,2.79),p(b,2.79),0x2c3036,[.64,.49,1.63,1.35])
        for(let v=a+.06;v<b-.09;v+=.414){
          const end=Math.min(b,v+.401)
          art.quad(p(end,.16,.086),p(v,.16,.086),p(v,2.33,.086),p(end,2.33,.086),0x40464b,[.26,.32,1.1,.81])
        }
        for(const y of [.36,.81,1.26,1.71,2.16])art.quad(p(a,y,.092),p(b,y,.092),p(b,y+.016,.092),p(a,y+.016,.092),ink)
      }
      else{
        art.quad(p(b,.12),p(a,.12),p(a,2.79),p(b,2.79),0x5a6062,[.24,.39,.66,.68])
        for(let h=.2;h<2.33;h+=.064)art.quad(p(a,h,.096),p(b,h,.096),p(b,h+.012,.096),p(a,h+.012,.096),0xa7a39c)
        for(let k=a+.18;k<b-.18;k+=.37)art.quad(p(k,.17,.1),p(k+.015,.17,.1),p(k+.015,2.32,.1),p(k,2.32,.1),0xadb2a8)
        art.quad(p(a,2.37,.1),p(b,2.37,.1),p(b,2.79,.1),p(a,2.79,.1),0x292527)
        for(let k=a+.24;k<b-.83;k+=1.46)art.quad(p(k,2.18,.106),p(k+.67,2.18,.106),p(k+.79,2.23,.106),p(k+.13,2.23,.106),0xcac1ab)
      }
      const n=Math.ceil((b-a)/1.22)
      for(let k=0;k<=n;k++){
        const s=a+(b-a)*k/n
        const l=s-.033,r=s+.033
        art.quad(p(l,.1,.11),p(r,.1,.11),p(r,2.33,.11),p(l,2.33,.11),steel,[.49,.72,1.22,.91])
        art.quad(p(l,.1,.11),p(l,.1,0),p(l,2.33,0),p(l,2.33,.11),ink)
      }
    }
    for(const [y,h,c,d] of [[.01,.12,ink,.12],[2.32,.05,white,.14],[2.79,.12,ink,.17],[2.91,.042,steel,.17]]){
      art.quad(p(from,y,d),p(to,y,d),p(to,y+h,d),p(from,y+h,d),c)
      art.quad(p(from,y,d),p(to,y,d),p(to,y,0),p(from,y,0),ink)
    }
    if(i===18&&brand<0){
      const s=17.19
      const panel=(w:number,y:number,d:number,h:number,color:number)=>{
        art.quad(p(s-w,y,d),p(s+w,y,d),p(s+w,y+h,d),p(s-w,y+h,d),color)
      }
      panel(.71,0,.115,2.52,0x3b4149)
      panel(.652,.09,.13,2.38,0x193958)
      panel(.394,.72,.14,1.04,ink)
      panel(.363,1.17,.147,.48,0xb7dcea)
      panel(.21,.93,.153,.045,0x82e995)
      const atm=textured(320,92,c=>{
        c.fillStyle='#ff8700';c.fillRect(0,0,320,92)
        c.fillStyle='#fff8e9';c.font='bold 78px Arial';c.textAlign='center';c.fillText('Otto.',160,73)
      })
      const letter=(k:number,h:number)=>p(s-.59*k,h,.151)
      atm.quad(letter(-1,2.15),letter(1,2.15),letter(1,2.487),letter(-1,2.487),white)
      release.push(atm.finish(group))
      const [x,z]=xy(p(s,0,.276))
      art.box(x,hall+.823,z,.297,.148,.843,steel)
    }
    if(i===4){
      const tube=(a:number,b:number,h:number)=>art.quad(p(a,h,.161),p(b,h,.161),p(b,h+.039,.161),p(a,h+.039,.161),0xfffce9,[1.8,1.8,1.01,1.01])
      for(let j=0;j<3;j++)tube(.43+j*1.76,1.9+j*1.76,2.211)
    }
    if(i===16){
      for(const s of [1.32,2.74,4.16]){
        const [x,z]=xy(p(s,0,.67))
        art.box(x,hall,z,.44,.03,.44,ink)
        art.box(x,hall+.03,z,.06,.65,.06,steel)
        art.box(x,hall+.68,z,.62,.047,.62,0xcca370)
        for(const k of [-1,1]){
          const [u,v]=xy(p(s+.48*k,0,.71))
          art.box(u,hall,v,.055,.44,.055,ink)
          art.box(u,hall+.433,v,.38,.07,.39,0x966d41)
          art.box(u+.16,hall+.48,v,.046,.33,.375,0xc19668)
        }
      }
    }
  }

  for(const w of [-3.39,-2.24,-.90,.92,universityBank.liftEdge]){
    const s=-1.79
    head.box(s,0,w,.23,.04,.23,ink)
    head.box(s,.04,w,.105,1.04,.105,steel)
    head.box(s,.94,w,.174,.26,.18,0x075994)
    head.box(s-.09,1.02,w,.018,.104,.143,0x172b3b)
    head.box(s-.105,1.06,w,.019,.036,.096,0x5bc3ef)
    head.box(s,.981,w,.164,.022,.184,0x33b5ff)
    head.box(-1.04,.87,w,1.53,.042,.044,steel)
    head.box(-1.04,.22,w,1.53,.035,.041,steel)
    head.box(-.31,.04,w,.048,.875,.046,steel)
    if(w!==-.90){
      head.box(-1.07,.46,w,1.32,.37,.038,blue)
      for(let j=0;j<3;j++)head.box(-1.11,.54+j*.088,w,1.12-j*.106,.018,.044,0xb7e1fa)
    }
  }
  head.box(-1.98,.006,.77,.13,.008,8.74,0xc79d50)
  for(const w of [-3.54,5.08])head.box(-.96,.006,w,1.93,.008,.114,0xc79d50)
  for(const w of [...universityBank.up,universityBank.down,...universityBank.lifts]){
    head.box(-2.63,.005,w,.43,.009,.88,0x78797a)
    for(let i=0;i<6;i++)head.box(-2.82+i*.071,.015,w,.023,.004,.849,steel)
  }
  release.push(polished(shop,group,[1,0],`
    vec3 n = normalize(cross(dFdx(eyeRay),dFdy(eyeRay)));
    vec3 ray = reflect(normalize(eyeRay),n);
    float angle = clamp(1.-abs(dot(ray,n)),.0,1.);
    float panel = fract(vMapUv.y*6.);
    float window = 1.-smoothstep(.793,.844,panel);
    vec3 hit = ray*6.9+eyeRay;
    float lamp = exp(-8.*abs(hit.y-2.67));
    float fascia = exp(-13.*abs(hit.y-2.23))*(.44+.56*smoothstep(-.4,.4,sin(hit.x*1.92+hit.z*.27)));
    float iron = 1.-smoothstep(.007,.029,abs(fract((hit.z+hit.x)*.52)-.5));
    float dusk = .34+.47*pow(angle,2.);
    vec3 glass = vec3(.12,.12,.103)+lamp*vec3(.48,.47,.44)+fascia*vec3(.19,.035,.01);
    outgoingLight *= .78+.23*smoothstep(.03,.24,panel);
    outgoingLight += window*dusk*(glass*(1.-iron*.61)+vec3(.038,.042,.049)*sin(hit.z*4.-hit.x));
  `))
  const hsl=textured(512,512,c=>{
    c.fillStyle='#0a63ab';c.fillRect(0,0,256,512)
    c.fillStyle='white';c.font='bold 30px Arial';c.fillText('HSL',22,53);c.fillText('HRT',22,88)
    c.fillStyle='#152a3a';c.fillRect(28,114,200,147)
    c.fillStyle='#b8def5';c.fillRect(37,126,180,118)
    for(let i=0;i<4;i++){c.fillStyle=i%2?'#f8f6f1':'#7096bd';c.fillRect(44,136+25*i,167,19)}
    c.fillStyle='white';c.fillRect(27,281,200,2)
    c.fillStyle='#192e43';c.fillRect(29,298,94,77);c.fillRect(137,298,89,29)
    c.fillStyle='#7ed6bc';c.fillRect(45,305,62,18)
    c.fillStyle='#333435';c.fillRect(35,393,180,75)
    c.fillStyle='#d0d5c9';c.fillRect(35,438,180,29)
    c.fillStyle='#ced5db';c.fillRect(0,476,256,36)
    c.translate(256,0)
    c.fillStyle='#006fb2';c.fillRect(0,0,256,512)
    c.fillStyle='white';c.font='bold 27px Arial';c.fillText('HSL',22,37);c.fillText('HRT',22,68)
    c.textAlign='center';c.font='bold 31px Arial';c.fillText('Liput',128,119)
    c.font='26px Arial';c.fillText('Biljetter',128,152)
    c.font='italic 25px Arial';c.fillText('Tickets',128,185)
    for(const [i,symbol] of (['bus','tram','M','rail'] as const).entries()){
      const x=41+i%2*89,y=222+Math.floor(i/2)*89
      c.fillStyle='#ededeb';c.fillRect(x-2,y-2,85,85)
      signSymbol(c,symbol,x,y,81)
    }
  })
  {
    const s=-6.93,w=5.84
    head.box(s,0,w,.63,1.85,.85,0xd7d8d6)
    head.box(s,.055,w,.665,.118,.87,blue)
    head.box(s,1.78,w,.652,.086,.853,steel)
    head.box(s+.32,.42,w,.02,1.15,.465,blue)
    const display=(x:number,y:number)=>point(at(s+x,w-.435),hall+y)
    hsl.quad(display(.3,.09),display(-.3,.09),display(-.3,1.827),display(.3,1.827),white,undefined,.497)
    head.box(s,.028,w-.435,.628,.058,.036,ink)
    head.box(s,.313,w-.467,.46,.05,.077,steel)
    head.box(s-.32,.12,w,.035,1.65,.795,blue)
    const side=(u:number,y:number)=>point(at(s-.34,w+u),hall+y)
    hsl.quad(side(-.396,.12),side(.396,.12),side(.396,1.77),side(-.396,1.77),white,undefined,1,1,0,.502)
  }
  head.box(-.07,3.18,.67,.14,.49,8.66,0xaba7a0)
  head.box(-.145,3.164,.67,.035,.038,8.61,steel)
  head.box(-.064,2.71,2.96,.117,.48,4.04,0x3b4146)
  head.box(-.11,2.81,2.96,.03,.118,4.02,0xc52c26)
  for(const w of [-3.61,universityBank.divider,universityBank.liftEdge])head.box(-.07,.05,w,.15,3.23,.118,steel)
  const main=-3.32
  head.box(main,3.34,.61,.62,.319,9.12,0xe0dcd2)
  head.box(main,2.666,.61,.144,.658,8.47,ink)
  for(const w of [-2.73,3.96])head.box(main,3.21,w,.04,.46,.04,steel)
  const hallSigns=textured(1536,320,c=>{
    c.fillStyle='#f6fbff';c.fillRect(0,0,1536,320)
    c.save();c.translate(62,0)
    stationName(c,0,80,'Helsingin yliopisto','Helsingfors universitet',1474,25)
    c.restore()
    signSymbol(c,'M',0,0,63,80)
    signSymbol(c,'camera',1409,81,62,79)
    signSymbol(c,'shelter',1473,81,63,79)
    stationName(c,160,80,'Helsingin yliopisto','Helsingfors universitet',1536,26)
    const mainWidth=east?770:970
    exitBoard(c,240,80,['A C D F G','Kaisaniemenkatu','Kajsaniemigatan',['tram','bus']],'↑',0,mainWidth,59,true)
    exitBoard(c,240,80,['B','Vilhonkatu','Vilhelmsgatan'],'→',mainWidth,east?410:566,59,true)
    if(east)exitBoard(c,240,80,['E','Kaisaniemenkatu','Kajsaniemigatan'],'→',1180,356,59)
  })
  for(const k of [-1,1]){
    const face=(w:number,y:number)=>point(at(main+k*.077,.61-k*w),hall+y)
    hallSigns.quad(face(-4.2,2.693),face(4.2,2.693),face(4.2,3.298),face(-4.2,3.298),white,undefined,1,.496,k===-1?.502:.002)
  }
  release.push(hallSigns.finish(group))
  for(const w of universityBank.lifts){
    for(const [batch,dir] of [[head,-1],[lower,1]] as const){
      const offset=dir<0?.153:.216
      for(const k of [-1,1]){
        const d=w+k*.88
        batch.box(dir*offset,.017,d,.066,2.284,.093,0x939390)
        batch.box(dir*(offset+.036),.053,d,.019,2.24,.015,0xe4e9e9)
        batch.box(dir*(offset+.037),.005,d,.019,.082,.086,ink)
      }
      batch.box(dir*offset,2.267,w,.069,.439,1.843,0x686967)
      for(let j=0;j<8;j++){
        const s=dir*(offset+.013),u=w-.875+.25*j
        batch.box(s,2.71,u,.04,dir>0?.87:.5,.25,[0x322d2a,0x2d2926,0x34322e,0x3c3a36][j%4])
      }
      for(const side of [-1,1]){
        const u=w+side*.836,s=dir*(offset+.06)
        batch.box(s,0,u,.064,.834,.092,0x49484a)
        batch.box(s,.82,u,.076,.073,.102,steel)
        batch.box(s,.893,u,.056,.17,.086,ink)
        batch.box(s+dir*.036,.921,u,.026,.057,.063,0x4abde6)
      }
      batch.box(dir*(offset+.05),2.56,w,.036,.13,1.843,0xe23823)
      batch.box(dir*(offset+.05),2.278,w,.018,.026,1.843,white)
      batch.box(dir*(offset+.046),2.29,w,.019,.242,1.843,0xeee9e2)
    }
    sign.face(at(-.227,w),axis,hall+2.305,1.42,.235,'lift')
    sign.face(island(.289,w),opposite(walk),platform+2.305,1.42,.235,'lift')
  }
  let minute=-1
  const dialMap=typeof document==='undefined'?undefined:paint(256,256,()=>{})
  const dial=new Batch(p=>p,dialMap)
  const update=(time:number)=>{
    const current=Math.floor(time/60)
    if(!dialMap||current===minute)return
    minute=current
    const c=dialMap.image.getContext('2d')!
    c.fillStyle='#242524'
    c.beginPath();c.arc(128,128,127,0,Math.PI*2);c.fill()
    clockDial(c,128,128,119,minute)
    dialMap.needsUpdate=true
  }
  release.push(()=>dialMap?.dispose())
  const clock=-4.44
  head.box(main-.142,3.09,clock,.056,.57,.056,steel)
  for(let i=0;i<32;i++){
    const rim=(a:number,s:number)=>point(at(s,clock+.373*Math.cos(a)),hall+2.74+.373*Math.sin(a))
    const a=i*Math.PI/16,b=a+Math.PI/16
    art.quad(rim(a,main-.207),rim(b,main-.207),rim(b,main-.074),rim(a,main-.074),ink)
  }
  for(const k of [-1,1]){
    const face=(w:number,y:number)=>point(at(main+(k<0?-.21:-.071),clock-k*w),hall+2.74+y)
    dial.quad(face(-.38,-.38),face(.38,-.38),face(.38,.38),face(-.38,.38),white)
  }
  sign.hanging([87.47,-167],[0,-1],hall,2.86,'platform',['A F','Vuorikatu','Berggatan','↑'],3.66)
  sign.hanging([84.53,-167],[0,-1],hall,2.86,'lift',['D','Yliopistonkatu','Universitetsgatan','↑'],3.66)
  for(const [x,letter,fi,sv] of [[85.27,'C','Vuorikatu','Berggatan'],[88.09,'G','Mikonkatu','Mikaelsgatan']] as const)
    sign.hanging([x,-186],[0,-1],hall,2.74,[letter,fi,sv,'←'],[letter,fi,sv,'→'],3.66)
  sign.hanging([east?86.01:87.48,-221],[0,-1],hall,2.86,['B','Vilhonkatu','Vilhelmsgatan','↑'],'platform',3.66)
  if(east)sign.hanging([88.95,-221],[0,-1],hall,2.86,['E','Kaisaniemenkatu','Kajsaniemigatan','→'],['A F','Vuorikatu','Berggatan','↑'],3.66)
  sign.hanging([82.08,-236.8],unit(xy(universityB.toe),xy(universityB.stairFoot)),hall,2.82,['B','Vilhonkatu','Vilhelmsgatan','↑'],'platform',3.03)
  if(east)sign.hanging(xy(universityEast.beyond),normal(axis),hall,2.68,['E','Kaisaniemenkatu','Kajsaniemigatan','↑'],'platform',3.66)
  const corner=textured(768,768,cornerSurfaces)
  vilhonkatuCorner(art,corner,high)
  const {lift,door,vuorikatu}=universityB
  for(const [z,id] of [[-257.42,1],[-260.44,0],[-263.18,2]]){
    art.box(69.367,6.608,z,.074,1.887,1.285,0x353434)
    const face=(w:number,y:number):Point=>[69.406,y,z-w]
    ads.quad(face(-.591,6.659),face(.591,6.659),face(.591,8.448),face(-.591,8.448),white,undefined,1,.331,id/3+.001)
    art.box(69.399,8.47,z,.11,.025,1.189,steel)
  }
  for(const [offset,id] of [[.186,0],[.419,2],[.652,1]]){
    const ahead=unit([66.22,-247.27],[82.27,-231.14]),inward=normal(ahead)
    const centre=add([66.22,-247.27],ahead,offset*22.75)
    const edge=(u:number,y:number,d:number)=>point(add(add(centre,ahead,u),inward,-d),hall+y)
    art.quad(edge(-.695,1.02,.051),edge(.695,1.02,.051),edge(.695,2.954,.051),edge(-.695,2.954,.051),ink)
    ads.quad(edge(-.628,1.08,.056),edge(.628,1.08,.056),edge(.628,2.91,.056),edge(-.628,2.91,.056),white,undefined,1,.331,id/3+.001)
  }
  sign.face([70.69,-267.671],[0,-1],8.31,2.06,.318,'platform')
  sign.hanging([70.55,-262.1],[0,-1],6.13,2.24,'platform',['B','Vilhonkatu','Vilhelmsgatan','↑'],3.17)
  sign.hanging([67.70,-250.24],[0,1],hall,2.44,'platform',['B','Vilhonkatu','Vilhelmsgatan','↑'],3.02)
  sign.hanging([lift.x,-251.85],[0,-1],hall,1.86,'lift','platform',3.03)
  sign.face([lift.x,lift.z-1.085],[0,1],8.49,1.27,.342,'lift')
  sign.face([lift.x,lift.z+1.085],[0,-1],hall+2.35,1.38,.334,'lift')
  art.box(door[0],door[1]+2.48,door[2],2.31,.758,.28,0x44403b)
  art.box(vuorikatu.point[0],vuorikatu.point[1]+2.48,vuorikatu.point[2],.238,.712,2.31,0x44403b)
  sign.face([door[0],door[2]-.147],[0,1],8.57,2.24,.368,['B','Vilhonkatu','Vilhelmsgatan','↑'])
  sign.face([vuorikatu.point[0]-.13,vuorikatu.point[2]],[1,0],8.67,2.24,.368,['B','Vuorikatu','Berggatan','↑'])
  sign.face([door[0],door[2]+.548],[0,-1],8.5,3.45,.49,{letter:'B',fascia:true,lift:true,shelter:true})
  sign.face([vuorikatu.point[0]+.345,vuorikatu.point[2]],[-1,0],8.61,3.45,.49,{letter:'B',fascia:true,lift:true,shelter:true})
  if(kaisa){
    for(const x of [90.64,92.68]){
      sign.face([x,-142.86],[0,1],8.71,1.31,.344,'lift')
      sign.face([x,-140.72],[0,-1],hall+2.34,1.31,.344,'lift')
    }
    sign.hanging([87.73,-148.41],[0,1],6.36,1.98,'platform',['A','Kaisaniemenkatu','Kajsaniemigatan','↑'],3.1)
    sign.hanging([90.76,-157.61],[0,-1],hall,2.38,'platform',['A','Kaisaniemenkatu','Kajsaniemigatan','↑'],3.46)
    sign.hanging([92.98,-159.41],[1,0],hall,1.92,'lift','platform',3.03)
    sign.hanging([94.86,-142.17],[0,1],hall,1.92,'lift','platform',3.03)
    if(vuori){
      sign.face([88.412,-131.32],[-.046,-.999],13.19,2.54,.48,{letter:'F',fascia:true})
      sign.hanging([83.67,-144.86],[1,0],6.36,1.92,['F','Vuorikatu','Berggatan','→'],'platform',3.1)
      sign.hanging([83.68,-156.96],[1,0],hall,2.14,'platform',['F','Vuorikatu','Berggatan','↑'],3.41)
    }
  }

  const n=high?32:20
  for(const [batch,k] of [[head,-1],[lower,1]] as const){
    for(const [i,w] of [...universityBank.up,universityBank.down].entries()){
      const go=k<0?i===2:i!==2
      const x=k*.232
      batch.box(x,2.46,w,.087,.24,.52,0x53504c)
      batch.box(x+k*.048,2.475,w,.021,.208,.483,go?0x0a6544:0x9a2921)
      batch.box(x,2.69,w,.04,.68,.048,steel)
      for(const v of [-1,1]){
        const z=w+.118*v
        if(go){
          batch.box(x+k*.064,2.519,z,.016,.118,.026,white)
          const arrow=(v:number,h:number):Point=>[x+k*.066,2.519+h,z+v]
          for(const d of [-1,1])batch.quad(arrow(0,.088),arrow(.065*d,.026),arrow(.065*d,.055),arrow(0,.121),white)
        }else batch.box(x+k*.066,2.555,z,.015,.037,.122,white)
      }
    }
  }
  for(let i=0;i<n;i++){
    const a=run*i/n,b=run*(i+1)/n
    const lining=(s:number,w:number,h:number)=>point(at(s,w),bankY(s)+h)
    for(const w of [-3.58,.857]){
      const inward=w<0?1:-1
      const tile=(s:number,h:number)=>lining(s,w,h)
      const panel=(s:number,h:number)=>lining(s,w+inward*.024,h)
      if(w<0)art.quad(tile(a,.06),tile(b,.06),tile(b,3.47),tile(a,3.47),0x223147)
      art.quad(panel(a,.09),panel(a+.046,.09),panel(a+.046,3.43),panel(a,3.43),steel)
      for(const h of [.49,.98,2.95])art.quad(panel(a,h),panel(b,h),panel(b,h+.04),panel(a,h+.04),steel)
      const s=a+(b-a)*.49
      const p=(s:number,y:number)=>lining(s,w+inward*.046,y)
      art.quad(p(a,2.92),p(b,2.92),p(b,2.978),p(a,2.978),white)
      art.quad(p(s,.31),p(s+.029,.31),p(s+.029,2.94),p(s,2.94),0x555d64)
    }
    for(const k of [-1,1]){
      const panel=(d:number,s:number)=>lining(s,-1.35+k*d,3.45+.39*Math.min(1,s*.57,(run-s)*.57)-.42*Math.pow(d/2.25,4))
      const half=high?6:4
      for(let j=0;j<half;j++){
        const d=2.25*j/half,e=2.25*(j+1)/half
        polish.quad(panel(d,a),panel(d,b),panel(e,b),panel(e,a),0x6a7399,[.63,.69,.78,.62],.54,.2,.2*j)
      }
      if(a<5.4)continue
      for(const z of [.138,.192]){
        const w=-1.44+z*k
        art.quad(lining(a,w,3.3),lining(b,w,3.3),lining(b,w,3.48),lining(a,w,3.48),z>.15?0x942f22:steel)
      }
      const w=-1.35+2.19*k
      art.quad(lining(a,w,2.9),lining(b,w,2.9),lining(b,w,2.968),lining(a,w,2.968),white,[1.34,1.45,1.38,1.39])
    }
    for(const [w,half] of [[-2.93,.405],[-1.59,.405],[-.02,.635]])for(const k of [-1,1]){
      const green=w!==-.02||i>n/2
      const rail=(s:number,h:number)=>lining(s,w+k*(half+.08),h)
      const glow=green?0x3bff9a:0xfff3cf
      art.quad(rail(a,.262),rail(b,.262),rail(b,.281),rail(a,.281),glow,[1.78,1.52,1.57,1.97])
      art.quad(rail(a,.281),rail(b,.281),rail(b,.426),rail(a,.426),green?0x244136:0x736e65,[2,2,.56,.58])
    }
    if(a<5.4)continue
    const led=(s:number,w:number,h:number)=>lining(s,-1.44+w,h)
    art.quad(led(a,-.148,3.307),led(b,-.148,3.307),led(b,.148,3.307),led(a,.148,3.307),ink)
    art.quad(led(a+.042,-.13,3.30),led(b-.042,-.13,3.3),led(b-.042,.13,3.3),led(a+.042,.13,3.3),0xf7fbff,[1.43,1.42,1.39,1.36])
    for(const w of [-.172,.172])art.quad(led(a,w,3.44),led(a+.029,w,3.44),led(a+.029,w,3.87),led(a,w,3.87),steel)
  }
  for(let i=0;i<4;i++){
    const w=-3.572
    const a=1.25+i*(run-2.5)/4,b=a+(run-2.5)/4
    const p=(s:number,h:number)=>point(at(s,w),bankY(s)+h)
    glass.quad(p(a,.52),p(b,.52),p(b,2.89),p(a,2.89),white)
  }
  for(const w of [-3.572,.842]){
    const crown=(s:number,h:number)=>point(at(s,w),hall+h)
    for(let i=0;i<8;i++){
      const s=.26+i*.389,d=i%3*.143,h=.36+i*.173
      const line=(u:number,v:number,x:number,y:number)=>{
        const glow=[0xbaf482,0x60ceff,0xff7643,0xffef99,0x93f1ba,0xff8cda][i%6]
        art.quad(crown(u,v),crown(x,y),crown(x+.016,y+.016),crown(u+.016,v+.016),glow,[2,2,2,2])
      }
      line(s,h,s,h+1.01);line(s,h+1.01,s+.356+d,h+1.01)
      line(s+.356+d,h+1.01,s+.356+d,h+1.48)
    }
  }
  const canopy=new Batch(([s,h,w])=>point(at(s,w),hall+h))
  for(let i=0;i<5;i++){
    const s=i*1.12,t=s+1.12
    const cap=(u:number,v:number,h=0):Point=>[u,bankY(u)-hall+3.157-.49*v*v+h,-1.35+2.21*v]
    for(let k=-8;k<8;k++){
      const l=k/8,r=l+.125
      canopy.quad(cap(s,l),cap(t,l),cap(t,r),cap(s,r),0x6bb2ab)
      head.quad(cap(s,l,-.018),cap(s+.065,l,-.018),cap(s+.065,r,-.018),cap(s,r,-.018),0x283532)
      if(k===-1||k===0)
        head.quad(cap(s,l,.009),cap(t,l,.009),cap(t,r,.009),cap(s,r,.009),0x5d6866)
    }
    for(const k of [-1,1]){
      const w=-1.35+k*2.205
      const glass=(u:number):Point=>[u,bankY(u)-hall+.1,w]
      canopy.quad(glass(s),glass(t),cap(t,k),cap(s,k),0x5c9895)
      head.box(s+.016,bankY(s)-hall+.14,w,.035,2.52,.037,steel)
      head.quad(cap(s,k),cap(t,k),cap(t,k,-.09),cap(s,k,-.09),0x24302f)
      const lamp=(s:number,side:number):Point=>[s,bankY(s)-hall+2.55,-1.35+k*side]
      head.quad(lamp(s+.036,2.09),lamp(t-.036,2.09),lamp(t-.036,2.2),lamp(s+.036,2.2),white,[1.44,1.44,1.61,1.61])
    }
  }
  release.push(canopy.finish(group,.32))
  const [open,close]=universityEast.hallOpening.map(p=>dot(sub(p,top),axis)).sort((a,b)=>a-b)
  for(const [k,length] of [[-3.61,24.47],[universityBank.liftEdge,wcFront]]){
    const dir=Math.sign(k),edge=k+dir*.018
    const panel=(s:number,h:number)=>point(at(s,edge),hall+h)
    const breaks=Array.from({length:19},(_,i)=>.42+i*(length-.42)/18)
    if(k<0&&east)breaks.push(open,close)
    breaks.sort((a,b)=>a-b)
    for(let i=0;i<breaks.length-1;i++){
      const u=breaks[i],v=breaks[i+1]
      if(k<0&&east&&u>=open&&v<=close)continue
      art.quad(panel(u,0),panel(v,0),panel(v,3.66),panel(u,3.66),i<3?0x374852:0x9b958c,[.56,.55,1.1,1.04])
      head.box(u,.04,edge,.046,3.62,.056,steel)
      head.box((u+v)/2,.05,edge,v-u,.11,.07,ink)
      head.box((u+v)/2,2.61,edge,v-u,.08,.066,white)
    }
  }

  const caseAt=(s:number,id:number)=>{
    const w=universityBank.liftEdge+.07,edge=(u:number,h:number)=>point(at(s+u,w+.109),hall+h)
    head.box(s,.42,w,1.37,2.07,.19,ink)
    ads.quad(edge(-.617,.49),edge(.617,.49),edge(.617,2.41),edge(-.617,2.41),0xffffff,undefined,1,.331,id/3+.001)
    head.box(s,2.431,w+.085,1.27,.022,.043,white)
  }
  caseAt(2.3,1)
  caseAt(4.4,2)
  head.box(wcFront-.052,.026,6.69,.097,2.38,1.58,ink)
  head.box(wcFront-.105,.045,6.69,.037,2.29,1.47,0x64666a)
  head.box(wcFront-.13,.054,6.69,.034,.15,1.46,steel)
  head.box(wcFront-.14,.78,6.14,.051,.47,.045,white)
  head.box(wcFront-.119,.97,5.63,.092,.35,.18,steel)
  head.box(wcFront-.17,1.15,5.63,.036,.093,.132,ink)
  sign.face(at(wcFront-.15,6.69),axis,hall+1.64,1.12,.211,'wc')
  sign.hanging(at(1.7,6.94),axis,hall,2.14,'wc','platform',3.66)
  const lp=(s:number,w:number,h:number)=>point(island(s,w),platform+h)
  const {mouth,throat,wing,redEnd}=universityBank,beam=throat+.75
  release.push(mirrorCeiling(group,walk,lp,mouth+.08,beam))
  const downlight=(s:number,w:number,r:number)=>{
    const rim=(i:number,d:number,h:number)=>lp(s+d*Math.cos(i),w+d*Math.sin(i),h)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=a+Math.PI/6
      art.quad(rim(a,r,3.456),rim(b,r,3.456),rim(b,r,3.56),rim(a,r,3.56),ink)
      art.quad(rim(a,r,3.456),rim(b,r,3.456),rim(b,r*.81,3.456),rim(a,r*.81,3.456),ink)
      art.quad(rim(a,r*.81,3.456),rim(b,r*.81,3.456),lp(s,w,3.456),lp(s,w,3.456),white,[1.34,1.31,1.84,1.84])
    }
  }
  for(const w of [-3.675,universityBank.liftEdge+.055]){
    const dir=-Math.sign(w)
    lower.box(throat/2,0,w,throat+.014,3.61,.024,0x26374d)
    lower.box(throat/2,.03,w+dir*.033,throat,.125,.043,0x526576)
    for(const [s,id] of [[1.73,dir>0?0:1],[3.29,dir>0?1:0]]){
      lower.box(s,.54,w+dir*.11,1.5,2.13,.14,ink)
      const panel=(u:number,h:number)=>lp(s+u*dir,w+dir*.19,h)
      ads.quad(panel(-.7,.62),panel(.7,.62),panel(.7,2.6),panel(-.7,2.6),white,undefined,1,.331,id/3+.001)
    }
    const back=w-dir*wing
    const centre=(mouth+throat)/2
    lower.box(centre,0,back,mouth-throat+.18,3.56,.04,0x605958)
    lower.box(centre,.03,back+dir*.042,mouth-throat,.125,.043,steel)
    lower.box(centre,1.18,back+dir*.061,.325,.425,.107,ink)
    lower.box(centre,1.19,back+dir*.118,.301,.402,.02,0x218457)
    for(const [width,height] of [[.183,.045],[.045,.183]])lower.box(centre,1.39-height/2,back+dir*.13,width,height,.008,white)
    const p=(s:number,h:number)=>lp(s,back+dir*.026,h)
    for(let i=0;i<8;i++){
      const a=throat+(mouth-throat)*i/8,b=throat+(mouth-throat)*(i+1)/8
      for(const y of [.178,1.27,2.362])art.quad(p(a,y),p(b-.007,y),p(b-.007,y+1.084),p(a,y+1.084),0xc9bfaf,[.41,.46,.91,.86])
    }
    lower.box(throat-.108,-.01,(w+back)/2,.23,3.57,wing,0xdbd1be)
    lower.box(throat+.12,.005,w-dir*.89,.21,2.98,1.21,ink)
    const ad=(d:number,y:number)=>lp(throat+.23,w-dir*.89-d,y)
    ads.quad(ad(-.54,.48),ad(.54,.48),ad(.54,2.875),ad(-.54,2.875),white,undefined,1,.331,.668)
    lower.box(throat+.19,.008,w-dir*.89,.102,.069,1.12,steel)
    lower.box(throat+.12,3.48,w,.256,.14,1.89,ink)
    for(let j=0;j<4;j++)downlight(throat+1+2.08*j,w-1.45*dir,.139)
  }
  for(const w of [-2.49,-.51,1.47,3.45])for(let i=0;i<6;i++)downlight(i*2.08+1,w,.139)
  lower.box(throat,3.56,.56,.35,.32,9.12,0x8c8173)
  lower.box(throat,3.52,.56,.36,.04,9.12,ink)
  lower.box(beam,2.74,.44,.17,.676,7.92,ink)
  for(const w of [-2.67,3.56])lower.box(beam,3.41,w,.055,.15,.048,steel)
  const {width:stripWidth,height:stripHeight}=landingStrip
  const strip=textured(1816,160,c=>{
    landingBoard(c,{width:stripWidth*1536/1816,height:stripHeight})
    signSymbol(c,'escapeUp',1539,9,136,140)
    signSymbol(c,'escape',1679,9,136,140)
  })
  const front=(w:number,y:number)=>lp(beam+.094,.44+w,y)
  const edge=stripWidth/2
  strip.quad(front(edge,2.77),front(-edge,2.77),front(-edge,2.77+stripHeight),front(edge,2.77+stripHeight),white)
  release.push(strip.finish(group))
  for(let i=0;i<8;i++)lower.box(beam-.095,2.784+i*.076,.44,.028,.023,7.84,0x635f59)
  const redSurface=typeof document==='undefined'?undefined:paint(512,512,c=>{
    c.fillStyle='#78483a';c.fillRect(0,0,512,512)
    for(let i=0;i<512;i+=64)for(let j=0;j<512;j+=64){
      c.fillStyle='#a65943';c.fillRect(i,j,63,63)
    }
    for(let i=0;i<4800;i++){
      c.fillStyle=i%2?'#f6c6854a':'#69361955'
      c.fillRect((i*71.36)%512,(i*i*3.953)%512,1.84,1.73)
    }
  })
  const redStone=new Batch(([s,h,w])=>lp(s,w,h),redSurface,undefined,([s,,w])=>[s/2.4,w/2.4])
  const tile=(u:number,v:number):Point=>[u,.003,v]
  redStone.quad(tile(.23,-3.61),tile(redEnd,-3.61),tile(redEnd,universityBank.liftEdge),tile(.23,universityBank.liftEdge),0xfff5e9,[.61,.94,.91,.64],7.23,3.48)
  for(let s=1.5;s<redEnd;s+=2.4)for(let w=-3.3;w<4.7;w+=1.92)
    lower.box(s,.006,w,.303,.003,.303,0x626264)
  lower.box(6.11,.008,.56,.293,.004,8.48,0x81776f)

  release.push(corner.finish(group,.998),art.finish(group),head.finish(group),lower.finish(group))
  return {update,finish(){
    release.push(()=>redSurface?.dispose(),polished(redStone,group,[...walk],`
      vec2 p = vMapUv*2.4;
      vec2 hit = p+eyeRay.xz*3.47/max(.06,-eyeRay.y);
      vec2 uv = abs(fract((hit-vec2(1.,-.51))/vec2(2.08,1.98))-.5);
      float led = smoothstep(.2,.47,uv.x)*smoothstep(.27,.48,uv.y);
      float edge = 1.-smoothstep(.01,.65,abs(hit.y+.04));
      float side = 1.-smoothstep(.1,.77,abs(abs(hit.y-.56)-4.31));
      float glare = .007+.049*pow(1.-abs(normalize(eyeRay).y),2.);
      float bank = -p.x/min(-.016,eyeRay.x);
      float point = p.y+bank*eyeRay.z;
      float falling = abs(eyeRay.y*bank);
      float rail = abs(fract((point+.72)/1.44)-.5);
      float green = (1.-smoothstep(.0,.073,abs(rail-.29)))*(1.-smoothstep(1.,3.4,falling));
      green *= (1.-smoothstep(1.5,2.3,abs(point+1.36)))*smoothstep(.02,.24,falling);
      float fixture = exp(-30.*dot(uv-.5,uv-.5))*(1.-smoothstep(11.,14.,hit.x))*smoothstep(-1.,1.,hit.x);
      float border = 1.-smoothstep(.1,2.67,abs(abs(p.y-.65)-4.31));
      outgoingLight *= .89+.038*sin(p.x*3.)+.06*cos(p.y*3.)-.36*border*(1.-smoothstep(3.,6.,p.x));
      outgoingLight += vec3(.018,.077,.048)*green+.037*fixture*vec3(.99,.88,.81);
      outgoingLight += glare*(vec3(.59,.53,.44)*led+vec3(.1,.52,.21)*edge+vec3(.48,.32,.16)*side);
    `),sign.finish(group),hsl.finish(group),ads.finish(group),polish.finish(group),glass.finish(group),dial.finish(group,.998))
  },dispose(){release.forEach(f=>f())}}
}
