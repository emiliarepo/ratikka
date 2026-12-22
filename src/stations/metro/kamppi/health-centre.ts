import type {Group,Texture} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork,polished} from '../../parts/platforms/finishes.js'
import {signBlue,signSymbol} from '../../parts/platforms/symbols.js'
import {exitBoard,stationName} from '../../parts/platforms/wayfinding.js'
import {busBank,kamppiApron,kamppiHallY,kamppiInHall,kamppiWestDoors,kamppiWestHall,kamppiWestUpper,kamppiWorld,westOffset,westU,westV} from './west-fit.js'

const iron=0x20232b,silver=0xb3b6b5
const hand=[-1,1] as const
type Letter=(typeof kamppiWestDoors)[number]['label']
const span=(d:(typeof kamppiWestDoors)[number])=>
  d.label==='A'?[-d.width-.082,d.width+.082]:[d.label==='C'?-4.92:-3.29,2.21]

// Project onto the fitted b880669 walls. B changes bearing just beyond its threshold.
const edges:Record<Letter,{from:number;to:number;offset:(w:number)=>number}>={
  A:{from:-12.024,to:26.724,offset:w=>.035+.2863*w},
  B:{from:-32.148,to:6.13,offset:w=>w<2.068?-.468-.0834*w:-.64-.2921*(w-2.068)},
  C:{from:-17.996,to:16.507,offset:w=>-.258-.02543*w},
}

function signs(){
  return batchArtwork(1536,336,c=>{
    for(const [i,d] of kamppiWestDoors.entries()){
      const y=(2-i)*112,[l,r]=span(d),cell=1536*.242/(r-l)
      c.fillStyle='#fffcf4';c.fillRect(0,y,1536,112)
      signSymbol(c,'M',0,y,cell,56)
      c.save();c.translate(cell-1,0);c.scale(cell/56,1)
      stationName(c,y,56,'Kamppi','Kampen',(1537-cell)*56/cell)
      c.restore()
      signSymbol(c,'lift',0,y+56,cell-1,56)
      signSymbol(c,'access',cell,y+56,cell-1,56)
      c.save();c.translate(1536-cell,y+56);c.scale(cell/56,1)
      c.fillStyle=signBlue;c.fillRect(0,0,56,56)
      c.fillStyle='#ffffff';c.font='bold 46px Arial';c.fillText(d.label,11,45)
      c.restore()
    }
  })
}

export function healthCentre(group:Group,withBusHall=false){
  const canvas=typeof document!=='undefined'
  const fascia=canvas?signs():undefined
  const fluted=canvas?batchArtwork(256,256,c=>{
    for(let i=0;i<256;i+=32){
      const g=c.createLinearGradient(i,0,i+32,0)
      for(const [n,color] of ['#807e79','#b2b1ad','#f4f3ef','#ffffff','#d9dad9','#d0cecb','#8d8a86'].entries())
        g.addColorStop(n/6,color)
      c.fillStyle=g;c.fillRect(i,0,32,256)
    }
    c.fillStyle='#908e89';c.fillRect(0,0,256,1)
  }):undefined
  const glazing=canvas?batchArtwork(1024,512,c=>{
    const tint=c.createLinearGradient(0,0,0,512)
    for(const [i,color] of ['#101821','#273335','#182024','#485453','#71797b'].entries())tint.addColorStop(i/4,color)
    c.fillStyle=tint;c.fillRect(0,0,1024,512)
    for(let i=0;i<10;i++){
      c.fillStyle=i%3?'#aecac622':'#070a0f33'
      c.fillRect(i*105,31,i%3?58:62,412)
      c.fillStyle='#13242988';c.fillRect(i*105+61,0,4,512)
      c.fillStyle='#92a79e3b';c.fillRect(i*105+65,0,3,512)
    }
    for(const y of [83,176,226,340,393]){
      c.fillStyle='#171d206e';c.fillRect(0,y,1024,8)
      c.fillStyle='#f9ffff26';c.fillRect(0,y+8,1024,2)
    }
    for(let i=0;i<4;i++){
      const x=45+i*256
      c.fillStyle='#939eaa4f';c.fillRect(x+48,54,11,410)
      c.fillStyle='#add2df53';c.fillRect(x+54,56,2,406)
      c.fillStyle='#fff9cead';c.fillRect(x+5,16+i%2*37,121,5)
      c.fillStyle='#fff9ce62';c.fillRect(x+15,83+i%2*5,65,3)
    }
  }):undefined
  const metal=new Batch(kamppiWorld,fluted),glass=new Batch(kamppiWorld,glazing),art=new Batch(kamppiWorld)
  const panels=new Batch(kamppiWorld,fascia)
  const sill=20.19
  for(const [index,d] of kamppiWestDoors.entries()){
    const {planar,remote,half}=kamppiApron(d)
    const {from,to,offset}=edges[d.label]
    const direction=d.axis===0?-d.side:d.side
    const front=d.label==='A'?remote:.063
    const p=(w:number,y:number,u:number):Point=>{
      const [x,z]=planar(u,direction*w)
      return [x,y,z]
    }
    const at=(w:number,y:number,r:number)=>p(w,y,offset(w)+r+.067)
    function rect(a:number,b:number,y:number,h:number,r:number,tint:number,batch=art,repeat=1){
      if(d.label==='B'&&a<2.068&&b>2.068){
        const t=(2.068-a)/(b-a)
        rect(a,2.068,y,h,r,tint,batch,repeat*t)
        rect(2.068,b,y,h,r,tint,batch,repeat*(1-t))
      }else batch.quad(at(a,y,r),at(b,y,r),at(b,h,r),at(a,h,r),tint,[.71,.69,1,.97],repeat)
    }
    const y=d.y
    for(let j=0;j<5;j++){
      const h=sill+4.242*j
      rect(from,to,h,h+4.242,.062,0xf9f8f6,metal,(to-from)/.84)
      for(let i=0;i<19;i++){
        const w=from+1.12+i*2.232
        if(w+1.04>to)break
        const s=(j+5*i+index)%7
        const r=s<3?.204:s<5?.572:.812
        rect(w-r-.061,w+r+.061,h+1.25,h+4.065,.077,0xb6b8b2)
        rect(w-r,w+r,h+1.28,h+4.025,.092,0x29302c)
        rect(w-r+.032,w+r-.032,h+1.309,h+3.957,.105,s%2?0xadd7db:0xccf7ec,glass,2*r*.26)
        rect(w-r,w+r,h+1.28,h+1.348,.147,0xfffcf6)
        if(r>.7)rect(w+.173,w+.212,h+1.36,h+3.97,.112,0x1e2523)
      }
    }
    const [left,right]=span(d)
    for(const [l,r] of [[from,left],[right,to]]){
      const n=Math.ceil((r-l)/1.44)
      for(let j=0;j<n;j++){
        const a=l+(r-l)*j/n,b=l+(r-l)*(j+1)/n
        rect(a,b,y-.51,y+.28,.068,silver)
        rect(a,b,y+.28,sill,.059,0x161a1c)
        rect(a+.042,b-.033,y+.32,sill-.16,.091,0xd2dcdf,glass,(b-a)/6)
        rect(a,b,y+.26,y+.32,.105,iron)
        rect(a,b,sill-.15,sill,.107,iron)
      }
    }
    const face=(l:number,r:number,b:number,t:number,u:number,tint:number,batch=art)=>
      batch.quad(p(l,y+b,u),p(r,y+b,u),p(r,y+t,u),p(l,y+t,u),tint,[.72,.75,1,1])
    for(const k of hand){
      const a=k<0?left:right
      const z=offset(a)+.162
      art.quad(p(a,y-.15,z),p(a,y-.15,front),p(a,sill,front),p(a,sill,z),iron)
      if(d.label==='A'){
        const edge=a+k*.011
        glass.quad(p(edge,y+.27,z),p(edge,y+.27,front-.102),p(edge,y+2.35,front-.102),p(edge,y+2.35,z),0xd2d6d7)
        for(const h of [.18,1.18,2.36])art.quad(p(edge,y+h,z),p(edge,y+h,front),p(edge,y+h+.053,front),p(edge,y+h+.053,z),silver)
      }
      face(k*half,a,-.17,sill-y,front,iron)
      face(k*half,k*(half+.071),-.16,2.42,front+.027,0x12161a)
      face(k*(half-.047),k*half,-.05,2.39,front+.035,silver)
      if(d.label!=='A'){
        face(k*(half+.081),k*2.123,.042,2.366,front+.022,0xd3dddd,glass)
        face(k*1.859,k*1.887,.051,2.366,front+.027,iron)
        for(let j=0;j<8;j++){
          const a=k*(half+.106+.074*j)
          face(a,a+k*.031,1.411,1.437,front+.032,0xd6e0e4)
        }
        face(k*(half+.081),k*2.123,.015,.092,front+.036,iron)
      }
      const u=d.label==='A'?0:offset(k*half)
      art.quad(p(k*half,y,u),p(k*half,y,front),p(k*half,y+2.42,front),p(k*half,y+2.42,u),iron)
    }
    if(d.label==='B'){
      face(left+.093,-2.208,.287,2.333,front+.022,0xd3dddd,glass)
      face(left+.093,-2.208,.015,.282,front+.036,silver)
    }
    if(d.label==='C')for(const s of [-4.3,-3.15]){
      face(s-.531,s+.531,.04,2.348,front+.022,0x939a9a,glass)
      face(s-.533,s+.533,.017,.302,front+.054,silver)
      face(s+.309,s+.341,.835,1.27,front+.062,silver)
      for(const q of [.835,1.27])face(s+.309,s+.415,q,q+.028,front+.064,silver)
      for(const h of [1,1.421])for(let i=0;i<15;i++)face(s-.487+.069*i,s-.46+.069*i,h,h+.025,front+.044,0xe5e4d9)
    }
    face(left,right,2.373,sill-y,front,0x11151c)
    for(let j=0;j<11;j++)face(left,right,2.97+j*.053,2.981+j*.053,front+.04,0x656765)
    const q=(w:number,h:number)=>p(w,y+h,front+.048)
    panels.quad(q(left+.03,2.45),q(right-.03,2.45),q(right-.03,2.935),q(left+.03,2.935),
      0xffffff,undefined,1,.98/3,(index+.01)/3)
    art.quad(p(left,sill,front),p(right,sill,front),at(right,sill,.074),at(left,sill,.074),0xd2d0c8)
    art.quad(q(-half,2.376),q(half,2.376),p(half,y+2.376,-.103),p(-half,y+2.376,-.103),iron)
    const mat=(w:number,t:number):Point=>p(w,y+(d.label==='A'?-.004:.034),front+t)
    const apron=d.label==='A'?half:2.11
    const l=d.label==='C'?left:-apron,r=d.label==='C'?right:apron
    art.quad(mat(l,0),mat(r,0),mat(r,1.4),mat(l,1.4),0x47474a)
    const strip=(w:number,t:number):Point=>{const [s,h,z]=mat(w,t);return [s,h+.003,z]}
    for(let i=0;i<42;i++){
      const t=i*.033
      art.quad(strip(l,t),strip(r,t),strip(r,t+.011),strip(l,t+.011),0x626367)
    }
    for(const k of hand){
      const x=k*(half-.048),s=front-.075
      const leaf=(w:number,h:number,b:number)=>p(w,y+h,s-b)
      art.quad(leaf(x,2.33,0),leaf(x-k*.83,2.33,0),leaf(x-k*.83,2.33,.115),leaf(x,2.33,.115),0xfffeec,[2,2,2,2])
      face(k*half,k*(half-.061),-.09,2.378,front+.047,0x15191e)
      const z=front-.293
      if(d.label==='A'){
        for(let j=1;j<=3;j++){
          const t=z-(j-1)*.718,b=k*(half-.026)
          art.quad(p(b,y+.024,t),p(b,y+.024,t-.048),p(b,y+2.356,t-.048),p(b,y+2.356,t),iron)
        }
      }
    }
    for(let w=left+.11;w<right-.14;w+=.092)rect(w,w+.041,sill+.036,sill+.756,.119,0x545754)
  }
  for(const [x,z,u,v] of [[-34.42,15.25,-31.12,18],[.375,-12.015,23.53,-8.42],[3.38,17.114,19.51,9.33]]){
    const w=Math.hypot(u-x,v-z)
    glass.quad([x,16,z-westOffset],[u,16,v-westOffset],[u,sill,v-westOffset],[x,sill,z-westOffset],0xd4dedf,undefined,w/6)
    metal.quad([x,sill,z-westOffset],[u,sill,v-westOffset],[u,41.4,v-westOffset],[x,41.4,z-westOffset],0xf6f5f2,undefined,w/.84,5)
  }
  for(const i of [1,10,11,13,14,16]){
    const [x,z]=kamppiWestHall[i],[a,v]=kamppiWestHall[(i+1)%kamppiWestHall.length]
    const u=withBusHall&&i===16?busBank.head:a
    const len=Math.hypot(u-x,v-z),n=Math.ceil(len/1.26),width=len/n
    const dx=(u-x)/len,dz=(v-z)/len
    const side=kamppiInHall(x+dx*.5-dz*.1,z+dz*.5+dx*.1)?1:-1
    const point=(s:number,h:number,r:number):Point=>{
      const a=x+s*dx-side*r*dz,b=z+s*dz+side*r*dx
      return [a,kamppiHallY(a,b)+h,b]
    }
    const panel=(a:number,b:number,y:number,h:number,r:number,color:number,batch=art)=>
      batch.quad(point(a,y,r),point(b,y,r),point(b,h,r),point(a,h,r),color,[.62,.65,1,.99],width*.214)
    const dark=i===13
    for(let j=0;j<n;j++){
      const a=width*j,b=a+width
      panel(a,b,-.035,.172,.03,silver)
      panel(a,b,.172,4.02,.028,dark?0x23252b:0x626469)
      if(dark){
        panel(a+.028,b-.028,.185,2.463,.041,0xe6e4df,glass)
        for(const h of [.223,1.012,2.416])panel(a,b,h,h+.038,.054,0x899190)
      }else{
        panel(a+.007,b-.007,.174,4.02,.04,0x22242b)
      }
    }
  }
  const ceiling=kamppiWestUpper+3.77
  for(const [x,z,end,to] of [[-11.39,-22.94,-11.39,-12.54],[-35.68,.74,-16.13,.41]]){
    const length=Math.hypot(end-x,to-z),dx=(end-x)/length,dz=(to-z)/length
    const q=(s:number,w:number,h:number):Point=>[x+dx*s-dz*w,ceiling-h,z+dz*s+dx*w]
    for(const side of hand){
      const w=side*.898
      art.quad(q(0,w-.067,.09),q(length,w-.067,.09),q(length,w+.067,.09),q(0,w+.067,.09),iron)
      for(let s=.38;s<length;s+=1.17){
        const centre=q(s,w,.104)
        const edge=(i:number)=>q(s+.051*Math.cos(i*.6283),w+.051*Math.sin(i*.6283),.104)
        for(let i=0;i<10;i++)art.quad(edge(i),edge(i+1),centre,centre,0xfffaeb,[1.44,1.44,1.44,1.44])
      }
    }
  }
  const board=canvas?batchArtwork(768,944,c=>{
    c.fillStyle='#f0eee3';c.fillRect(0,0,768,944)
    stationName(c,0,77,'Kamppi','Kampen',768)
    c.fillStyle='#a1b0b9';c.fillRect(17,92,734,608)
    c.fillStyle='#f6faf1';c.beginPath()
    for(const [x,z] of kamppiWestHall)c.lineTo(650+x*15,490+z*15)
    c.closePath();c.fill()
    for(const {s,d,label} of kamppiWestDoors){
      const x=650+s*15,y=490+d*15
      c.fillStyle=signBlue;c.fillRect(x-23,y-23,46,46)
      c.fillStyle='#fff';c.font='bold 31px Arial';c.fillText(label,x-11,y+12)
    }
    signSymbol(c,'M',625,465,50)
    signSymbol(c,'lift',568,551,45)
    c.fillStyle='#2e3442';c.font='bold 25px Arial'
    for(const [i,name] of ['A    Salomonkatu   /   Salomonsgatan','B    Runeberginkatu   /   Runebergsgatan','C    Kampinkuja   /   Kampgränden'].entries())
      c.fillText(name,37,758+i*65)
  }):undefined
  const maps=new Batch(kamppiWorld,board)
  for(const [i,shift] of [[2,1.56],[6,7.23],[14,1.96],[19,1.24]]){
    const [x,z]=kamppiWestHall[i],[u,v]=kamppiWestHall[(i+1)%kamppiWestHall.length]
    const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
    const centre=Math.min(len-.81,shift)
    const p=(s:number,h:number,r:number):Point=>[x+dx*(centre+s)-dz*r,kamppiWestUpper+h,z+dz*(centre+s)+dx*r]
    art.quad(p(-.638,.63,.079),p(.638,.63,.079),p(.638,2.21,.079),p(-.638,2.21,.079),iron)
    maps.quad(p(-.591,.692,.087),p(.591,.692,.087),p(.591,2.14,.087),p(-.591,2.14,.087),0xffffff)
  }
  const free=[facilities(group,art,board),metal.finish(group),glass.finish(group),art.finish(group),panels.finish(group),maps.finish(group)]
  return ()=>{for(const drop of free)drop();fascia?.dispose();glazing?.dispose();fluted?.dispose();board?.dispose()}
}

function facilities(group:Group,art:Batch,map?:Texture){
  const high=kamppiWestUpper
  const fascia=map&&batchArtwork(1280,128,c=>{
    stationName(c,0,64,'Kamppi','Kampen',1280)
    c.fillStyle='#fffcf6';c.fillRect(0,64,1280,64)
    signSymbol(c,'escape',0,64,64)
    signSymbol(c,'access',376,64,64)
    c.fillStyle=signBlue;c.fillRect(440,64,92,64)
    c.fillStyle='white';c.font='bold 41px Arial';c.fillText('WC',449,111)
    exitBoard(c,64,64,['B','Runeberginkatu','Runebergsgatan',['taxi']],'→',666,614)
  })
  const strip=new Batch(kamppiWorld,fascia)
  art.box(-22.28,high+2.308,2.218,4.582,.51,.159,iron)
  strip.quad([-20.03,high+2.336,2.131],[-24.53,high+2.336,2.131],
    [-24.53,high+2.786,2.131],[-20.03,high+2.786,2.131],0xffffff)
  const cladding=new Batch(kamppiWorld,map,undefined,([s,y])=>[s,y-high])
  for(const [s,w] of [[-23.56,1.18],[-22.13,.97],[-20.85,.97]]){
    const y=kamppiHallY(s,2.35)
    art.box(s,y,2.277,w+.102,2.325,.088,0x939597)
    const a=s-w/2,b=s+w/2
    cladding.quad([a,y+.028,2.221],[b,y+.028,2.221],[b,y+2.286,2.221],[a,y+2.286,2.221],silver)
    art.box(a+.049,y+.061,2.20,.021,2.198,.014,0xebe9e8)
    art.box(b-.11,y+.877,2.161,.031,.325,.043,silver)
    for(const z of [.877,1.173])art.box(b-.11,y+z,2.19,.031,.036,.105,silver)
    art.box(a+.131,y+1.236,2.19,.127,.256,.034,0x33343a)
    art.box(a+.131,y+1.433,2.16,.071,.036,.018,0x32d395)
  }
  const finish=strip.finish(group)
  const steel=polished(cladding,group,[westU,westV],`
    float s=vMapUv.x,h=vMapUv.y;
    float dent=.016*sin(s*14.)+.006*sin(25.*s+6.*h);
    vec3 ray=eyeRay/max(.01,eyeRay.x);
    vec2 hit=vec2(2.22,-h)+(s+4.25)*vec2(ray.z+dent,ray.y+dent*.3);
    vec2 uv=vec2(.5+(.95-hit.x)/1.4,(-hit.y-.69)/1.45);
    float face=1.-abs(normalize(eyeRay).z);
    float sheen=smoothstep(.35,1.,face);
    float visible=step(.02,eyeRay.x)*step(.0,min(uv.x,uv.y))*step(max(uv.x,uv.y),1.);
    float lights=step(.02,eyeRay.y)*abs(cos(1.288*(s+(3.67-h)/max(.001,ray.y)+dent*6.)));
    float halo=pow(lights,30.);
    float stripe=smoothstep(.95,1.,cos((s+dent)*4.8));
    vec3 tint=mix(vec3(.35,.36,.38),vec3(.118,.113,.12),smoothstep(.15,.83,h));
    tint+=vec3(.12,.12,.128)*(.38*stripe+halo*sheen+1.3*exp(-abs(h-1.6)*7.));
    outgoingLight=mix(tint,texture2D(map,uv).rgb,.56*visible*sheen);
  `)
  return ()=>{finish();steel();fascia?.dispose()}
}
