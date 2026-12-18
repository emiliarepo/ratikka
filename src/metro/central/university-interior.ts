import type {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {add,dist,dot,normal,point,sub,unit,type Plan} from '../access/passage.js'
import {paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {universityEast} from './university-east.js'
import {universityBank,universityHallPlan as plan,universityPublicLevels} from './university-public-fit.js'

const {hall,platform}=universityPublicLevels
const steel=0xa9aeb1,ink=0x23252b,white=0xfff9ed,blue=0x1669af
const xy=([x,,z]:Point):Plan=>[x,z]
const top=xy(universityBank.from),bottom=xy(universityBank.to),foot=xy(universityBank.landing)
const axis=unit(top,bottom),side=normal(axis),run=dist(top,bottom)
const at=(s:number,w:number)=>add(add(top,axis,s),side,w)
const walk=unit(bottom,foot),across=normal(walk)
const island=(s:number,w:number)=>add(add(bottom,walk,s),across,w)
const opposite=(axis:Plan):Plan=>[-axis[0],-axis[1]]
type Paint=CanvasRenderingContext2D

function neon(c:Paint){
  const palette=['#51eeef','#f99f47','#aaff49','#599aff','#ff544a','#906efa']
  const bg=c.createLinearGradient(0,0,0,512)
  bg.addColorStop(0,'#263147');bg.addColorStop(.52,'#0c1834');bg.addColorStop(1,'#345372')
  c.fillStyle=bg;c.fillRect(0,0,2048,512)
  for(let i=0;i<34;i++){
    const x=44+i*59,y=100+(i*313%247),r=20+i*43%98,start=i*.97
    c.strokeStyle=c.shadowColor=palette[i%6]
    c.beginPath()
    c.arc(x,y,r,start,start+Math.PI*(i%3===0?2:1.26))
    for(const glow of [38,13,3]){
      c.shadowBlur=glow;c.lineWidth=glow===3?3:5;c.stroke()
    }
    c.strokeStyle='#fffcfb';c.lineWidth=1.6;c.stroke()
  }
  c.shadowBlur=0
  for(let x=0;x<2048;x+=256){
    c.fillStyle='#fffded18';c.fillRect(x+6,0,16,512)
    c.fillStyle='#bccfcf';c.fillRect(x,0,4,512)
    c.fillStyle='#171d2d';c.fillRect(x+4,0,3,512)
  }
  for(const y of [30,431,483]){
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
  for(let i=0;i<4;i++){
    const y=i*512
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
    if(i===1){
      c.fillStyle='#cfb287';c.fillRect(0,y+139,1024,132)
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
    const [label,colour]=[['R-kioski','#568ae2'],['picnic','#fec343'],['K Supermarket','#edefee'],['TOKMANNI','#ff6446']][i]
    c.fillStyle='#252424';c.fillRect(0,y,1024,91)
    c.font='bold 73px Arial';c.fillStyle=c.shadowColor=colour;c.textAlign='center'
    c.shadowBlur=16;c.fillText(label,512,y+70);c.shadowBlur=0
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
}
export function universityInterior(group:Group,bankY:(s:number)=>number,high:boolean,kaisa:boolean,vuori:boolean,east:boolean){
  const release:(()=>void)[]=[]
  const art=new Batch(p=>p),sign=concourseSigns(art,'Helsingin yliopisto','Helsingfors universitet')
  function textured(w:number,h:number,draw:(c:Paint)=>void){
    const map=typeof document==='undefined'?undefined:paint(w,h,draw)
    const b=new Batch(p=>p,map)
    release.push(()=>map?.dispose())
    return b
  }
  const ads=textured(384,1680,posters)
  const shop=textured(1024,2048,windowDisplay),glass=textured(2048,512,neon),polish=textured(1024,512,mirror)
  const head=new Batch(([s,h,w])=>point(at(s,w),hall+h))
  const lower=new Batch(([s,h,w])=>point(island(s,w),platform+h))
  for(const [i,brand,from,to] of [[1,2,1,13],[1,0,13.2,20.84],[2,1,.4,11.8],[5,0,.4,7.6],
    [6,3,.2,9],[12,3,.2,5.1],[15,3,.3,11.4],[16,0,.1,10],[18,2,4.2,21.6]]){
    const dir=unit(plan[i],plan[(i+1)%plan.length]),depth=normal(dir)
    const p=(s:number,y:number,d=.08)=>point(add(add(plan[i],dir,s),depth,-d),hall+y)
    const span=to-from,count=Math.ceil(span/6.4)
    for(let j=0;j<count;j++){
      const a=from+j*span/count,b=from+(j+1)*span/count
      if(j===0||brand===1)shop.quad(p(b,.12),p(a,.12),p(a,2.79),p(b,2.79),white,[.76,.81,1.24,1.22],1,.248,(3-brand)*.25+.001)
      else{
        art.quad(p(b,.12),p(a,.12),p(a,2.79),p(b,2.79),0x6a8083,[.37,.64,1.05,1.36])
        for(let h=.2;h<2.33;h+=.145)art.quad(p(a,h,.096),p(b,h,.096),p(b,h+.014,.096),p(a,h+.014,.096),0x3a4045)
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
    if(i===2){
      for(const s of [1.32,2.74,4.16,5.58,7]){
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

  for(const w of [-3.39,-2.16,-.87,.78,4.76]){
    const s=-.42
    head.box(s,0,w,.23,.04,.23,ink)
    head.box(s,.04,w,.105,1.04,.105,steel)
    head.box(s,.94,w,.174,.26,.18,0x075994)
    head.box(s-.09,1.02,w,.018,.104,.143,0x172b3b)
    head.box(s-.105,1.06,w,.019,.036,.096,0x5bc3ef)
    head.box(s,.981,w,.164,.022,.184,0x33b5ff)
    if(w===-3.39||w===4.76){
      head.box(-.25,.82,w,.48,.048,.045,steel)
      head.box(-.25,.45,w,.45,.33,.035,blue)
      for(let j=0;j<3;j++)head.box(-.25,.52+j*.071,w,.39-j*.046,.021,.039,0xbce7f3)
    }
  }
  head.box(-2.18,.006,.56,.11,.008,8.48,0xc79d50)
  for(const w of [-2.88,-1.44,0,1.73,3.75]){
    head.box(-2.63,.005,w,.43,.009,.88,0x78797a)
    for(let i=0;i<6;i++)head.box(-2.82+i*.071,.015,w,.023,.004,.849,steel)
  }
  for(const [s,w] of [[-6.15,5.01],[-9.6,4.75]]){
    head.box(s,0,w,.63,1.85,.85,0xf5f2ea)
    head.box(s-.32,.17,w,.04,1.6,.775,blue)
    head.box(s-.36,1,w,.067,.47,.567,ink)
    head.box(s-.4,1.024,w,.021,.40,.505,0xb1def3)
    head.box(s-.38,.77,w,.12,.1,.42,steel)
    head.box(s-.35,.4,w,.048,.18,.32,ink)
    sign.face(at(s-.356,w),axis,hall+1.54,.695,.188,'tickets')
  }
  head.box(-.07,3.18,.56,.14,.49,8.44,0x646363)
  head.box(-.145,3.164,.56,.035,.038,8.39,steel)
  head.box(-.064,2.71,2.74,.117,.48,4.04,0x3b4146)
  head.box(-.11,2.81,2.74,.03,.118,4.02,0xc52c26)
  for(const w of [-3.61,.72,4.76])head.box(-.07,.05,w,.15,3.23,.118,steel)
  const main=-4.5
  head.box(main,2.53,.61,.144,.70,8.47,ink)
  for(const w of [-2.73,3.96])head.box(main,3.21,w,.04,.46,.04,steel)
  for(const k of [-1,1]){
    const dir=k===-1?axis:opposite(axis)
    sign.face(at(main+k*.075,.61),dir,hall+2.882,8.403,.315,'name')
    if(k===-1){
      const bottom=hall+2.56
      const strip=(w:number,y:number)=>point(at(main-.08,w),bottom+y)
      art.quad(strip(-3.59,0),strip(4.81,0),strip(4.81,.313),strip(-3.59,.313),0xf1f6fc)
      sign.face(at(main-.086,3.86),dir,hall+2.566,1.8,.292,'tickets')
      sign.face(at(main-.086,-2.9),dir,hall+2.566,1.31,.292,'lift')
    }else{
      sign.face(at(main+.076,2.67),dir,hall+2.56,4.23,.316,['A C D F G','Kaisaniemenkatu','Kajsaniemigatan','↑'])
      sign.face(at(main+.076,-1.53),dir,hall+2.56,4.08,.316,['B E','Vilhonkatu','Vilhelmsgatan','→'])
    }
  }
  for(const w of [1.73,3.75]){
    sign.face(at(-.15,w),axis,hall+2.35,1.54,.298,'lift')
    sign.face(island(.15,w),opposite(walk),platform+2.35,1.54,.298,'lift')
  }
  const dial=textured(256,256,c=>{
    c.fillStyle='#28272a';c.fillRect(0,0,256,256)
    c.beginPath();c.arc(128,128,119,0,Math.PI*2);c.fillStyle='#fffbec';c.fill()
    c.translate(128,128);c.fillStyle='#201f23'
    for(let i=0;i<60;i++){
      c.fillRect(i%5?-1:-3,-114,i%5?2:6,i%5?7:19)
      c.rotate(Math.PI/30)
    }
    c.rotate(2.6);c.fillRect(-6,-62,12,81);c.rotate(-3.3);c.fillRect(-4,-95,8,113)
  })
  const clock=-3.98
  head.box(main-.03,3.09,clock,.056,.57,.056,steel)
  const dialPoint=(w:number,y:number)=>point(at(main-.21,clock+w),hall+2.74+y)
  dial.quad(dialPoint(-.39,-.39),dialPoint(.39,-.39),dialPoint(.39,.39),dialPoint(-.39,.39),white)
  const timetable=textured(512,256,c=>{
    c.fillStyle='#124881';c.fillRect(0,0,512,256)
    c.fillStyle='white';c.font='bold 30px Arial'
    const names=['M1   Kivenlahti  •  Stensvik','M2   Tapiola  •  Hagalund','M1   Vuosaari  •  Nordsjö','M2   Mellunmäki  •  Mellungsbacka']
    names.forEach((v,i)=>c.fillText(v,15,51+60*i,476))
  })
  head.box(-.34,2.34,-1.44,.118,.63,1.19,ink)
  head.box(-.34,2.97,-1.44,.066,.7,.08,steel)
  const screen=(w:number,y:number)=>point(at(-.41,-1.44+w),hall+y)
  timetable.quad(screen(-.55,2.38),screen(.55,2.38),screen(.55,2.93),screen(-.55,2.93),white)
  sign.hanging([86,-167],[0,-1],hall,4.25,'platform',['A D F','Vuorikatu','Berggatan','↑'],3.66)
  sign.hanging([86.68,-186],[0,-1],hall,3.29,['C G','Mikonkatu','Mikaelsgatan','←'],['C G','Mikonkatu','Mikaelsgatan','→'],3.66)
  sign.hanging([87.48,-221],[0,-1],hall,3.14,['B E','Vilhonkatu','Vilhelmsgatan','↑'],'platform',3.66)
  sign.hanging([73.05,-257.22],[0,-1],6.13,2.22,'lift',['B','Vilhonkatu','Vilhelmsgatan','↑'],2.92)
  sign.hanging([75.4,-259.05],[1,0],6.21,1.83,'platform',['B','Vilhonkatu','Vilhelmsgatan','↑'],3.01)
  sign.face([75.48,-257.84],[0,1],8.54,1.27,.342,'lift')
  sign.face([75.48,-255.714],[0,-1],hall+2.34,1.38,.334,'lift')
  sign.face([72.92,-255.48],[0,-1],8.31,2.28,.45,{letter:'B',fascia:true})
  sign.entrance({point:[72.92,6.035,-255.59],outward:Math.PI,halfWidth:1.105},'B',true)
  if(kaisa){
    for(const x of [90.64,92.68]){
      sign.face([x,-142.86],[0,1],8.71,1.31,.344,'lift')
      sign.face([x,-140.72],[0,-1],hall+2.34,1.31,.344,'lift')
    }
    sign.hanging([87.73,-148.41],[0,1],6.36,1.98,'platform',['A','Kaisaniemenkatu','Kajsaniemigatan','↑'],3.1)
    sign.hanging([90.76,-157.61],[0,-1],hall,2.38,'platform',['A','Kaisaniemenkatu','Kajsaniemigatan','↑'],3.46)
    if(vuori)sign.face([88.412,-131.32],[-.046,-.999],13.19,2.54,.48,{letter:'F',fascia:true})
    if(vuori)sign.hanging([83.67,-144.86],[1,0],6.36,1.84,['F','Vuorikatu','Berggatan','→'],'platform',3.1)
  }

  const n=high?28:16
  for(let i=0;i<n;i++){
    const a=run*i/n,b=run*(i+1)/n
    const lining=(s:number,w:number,h:number)=>point(at(s,w),bankY(s)+h)
    for(const w of [-3.58,.695]){
      const inward=w<0?1:-1
      const tile=(s:number,h:number)=>lining(s,w,h)
      const panel=(s:number,h:number)=>lining(s,w+inward*.024,h)
      art.quad(tile(a,.06),tile(b,.06),tile(b,3.47),tile(a,3.47),0x223147)
      art.quad(panel(a,.09),panel(a+.046,.09),panel(a+.046,3.43),panel(a,3.43),steel)
      for(const h of [.49,.98,2.95])art.quad(panel(a,h),panel(b,h),panel(b,h+.04),panel(a,h+.04),steel)
      const s=a+(b-a)*.49
      const p=(s:number,y:number)=>lining(s,w+inward*.046,y)
      art.quad(p(a,2.92),p(b,2.92),p(b,2.978),p(a,2.978),white)
      art.quad(p(s,.31),p(s+.029,.31),p(s+.029,2.94),p(s,2.94),0x555d64)
    }
    polish.quad(lining(a,-3.59,3.45),lining(a,.706,3.45),lining(b,.706,3.45),lining(b,-3.59,3.45),0xbbc5d5)
    for(const w of [-3.34,-1.44,.47]){
      const span=w===-1.44?.153:.055
      art.quad(lining(a,w-span-.05,3.40),lining(b,w-span-.05,3.40),lining(b,w+span+.05,3.40),lining(a,w+span+.05,3.40),ink)
      art.quad(lining(a+.025,w-span,3.38),lining(b-.025,w-span,3.38),lining(b-.025,w+span,3.38),lining(a+.025,w+span,3.38),white)
    }
  }
  for(const w of [-3.572,.684])for(let i=0;i<4;i++){
    const a=1.25+i*(run-2.5)/4,b=a+(run-2.5)/4
    const p=(s:number,h:number)=>point(at(s,w),bankY(s)+h)
    glass.quad(p(a,.52),p(b,.52),p(b,2.89),p(a,2.89),white)
  }
  const [open,close]=universityEast.hallOpening.map(p=>dot(sub(p,top),axis)).sort((a,b)=>a-b)
  for(const [k,length] of [[-3.61,24.47],[4.76,23.46]]){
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
    const w=4.83,edge=(u:number,h:number)=>point(at(s+u,w+.109),hall+h)
    head.box(s,.42,w,1.37,2.07,.19,ink)
    ads.quad(edge(-.617,.49),edge(.617,.49),edge(.617,2.41),edge(-.617,2.41),0xffffff,undefined,1,.331,id/3+.001)
    head.box(s,2.431,w+.085,1.27,.022,.043,white)
  }
  for(const [s,id] of [[2.3,1],[9.1,2],[13.2,0]])caseAt(s,id)
  const lp=(s:number,w:number,h:number)=>point(island(s,w),platform+h)
  for(let i=0;i<4;i++){
    const a=i*4.68,b=a+4.68
    polish.quad(lp(a,-3.667,3.55),lp(a,4.80,3.55),lp(b,4.80,3.55),lp(b,-3.667,3.55),0xd6cfc6)
    for(const w of [-3.65,4.79]){
      const dir=-Math.sign(w)
      lower.box((a+b)/2,0,w,4.68,3.56,.02,i?0xe0dcd2:0x2d4664)
      lower.box((a+b)/2,.03,w+dir*.02,4.68,.125,.043,0x526576)
      if(i<3){
        lower.box((a+b)/2,.54,w+dir*.11,1.55,2.13,.14,ink)
        const panel=(s:number,h:number)=>lp(s,w+dir*.19,h)
        const left=w<0?a+1.61:b-1.61,right=w<0?b-1.61:a+1.61
        ads.quad(panel(left,.62),panel(right,.62),panel(right,2.6),panel(left,2.6),white,undefined,1,.331,(w<0?i:(i+1)%3)/3+.001)
      }
    }
    for(const w of [-2.86,-1.18,.5,2.18,3.86])for(const u of [a+.8,a+3.17]){
      lower.box(u,3.48,w,.32,.067,.32,ink)
      lower.box(u,3.474,w,.22,.031,.22,white)
    }
  }
  lower.box(7.21,2.74,.44,.17,.676,7.92,ink)
  for(const w of [-2.67,3.56])lower.box(7.21,3.41,w,.055,.21,.048,steel)
  sign.face(island(7.304,.44),opposite(walk),platform+3.063,7.84,.32,'name')
  sign.face(island(7.304,2.42),opposite(walk),platform+2.77,3.88,.286,['A–G','Kaisaniemenkatu','Kajsaniemigatan','↑'])
  sign.face(island(7.304,-1.5),opposite(walk),platform+2.77,3.96,.286,['B E','Vilhonkatu','Vilhelmsgatan','↑'])
  sign.face(island(7.11,.44),walk,platform+2.775,7.82,.582,'platform')
  for(let i=0;i<10;i++)for(let j=0;j<9;j++){
    const s=i*1.17+.28,w=j*.92-3.56
    const tile=(u:number,v:number)=>lp(s+u,w+v,.003)
    art.quad(tile(0,0),tile(1.17,0),tile(1.17,.92),tile(0,.92),i%2?0xb75132:0xba5633,[.77,.93,.97,.89])
    if(j%2===0&&i%2===1)lower.box(s+.55,.006,w+.45,.29,.003,.29,0x67696b)
  }
  for(const w of [-2.32,3.35])lower.box(6.11,.008,w,11.66,.004,.19,0xa99f8c)
  release.push(art.finish(group),head.finish(group),lower.finish(group))
  return {finish(){
    release.push(sign.finish(group),ads.finish(group),shop.finish(group),polish.finish(group),glass.finish(group),dial.finish(group),timetable.finish(group))
  },dispose(){release.forEach(f=>f())}}
}
