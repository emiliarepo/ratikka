import {Color} from 'three'
import {Batch,type Point} from '../../../render/mesh.js'
import {box,dice,disc,patch,type Draw} from '../clutter/draw.js'
import {initialLevel} from '../../../render/levels.js'
import {TENT,type Goods} from './index.js'

const steel=0xa9b0ae,iron=0x2b3437,crate=0xb98a55,slat=0xd8b27c,card=0xf0ead8,ink=0x2a2d2e
/** The top of the counter, and its middle towards the customers. */
const TOP=.8,FRONT=TENT.deep-.47

/** Cloth over a frame of poles. It hangs a little between them. */
export const tent:Draw=m=>{
  const cloth=0xf26a1b,dull=0xd9581a,w=TENT.half+.1,d=TENT.deep+.12,eave=2.1
  for(const x of [-1.42,1.42])for(const z of [-1.05,1.05]){
    m.post([x,-.03,z],.021,eave+.06,steel,.021,6)
    box(m,x,.012,z,.12,.024,.12,iron)
  }
  for(const z of [-1.05,1.05])m.beam([-1.42,eave,z],[1.42,eave,z],.03,.03,steel)
  for(const x of [-1.42,1.42])m.beam([x,eave,-1.05],[x,eave,1.05],.03,.03,steel)
  const roof=(i:number,j:number):Point=>{
    const u=i/5,v=j/4,m=Math.max((Math.abs(u)*w-.45)/(w-.45),Math.abs(v),0)
    // Rain has stretched the panels.
    const sag=.075*Math.sin(Math.PI*Math.min(1,m))+(m>.99?.035*Math.cos(Math.PI/2*(Math.abs(v)>.99?u:v))**2:0)
    return [u*w,eave+.04+.62*(1-m)-sag,v*d]
  }
  for(let i=-5;i<5;i++)for(let j=-4;j<4;j++)m.quad(roof(i,j+1),roof(i+1,j+1),roof(i+1,j),roof(i,j),(i+j)&3?cloth:0xee6417)
  // The border has rounded flaps.
  const flap=(a:Point,b:Point)=>{
    const n=2,at=(t:number,h:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-h,a[2]+(b[2]-a[2])*t]
    for(let i=0;i<n;i++){
      const t=i/n,e=(i+1)/n
      m.quad(at(t,.17),at((t+e)/2,.225),at((t+e)/2,0),at(t,0),dull)
      m.quad(at((t+e)/2,.225),at(e,.17),at(e,0),at((t+e)/2,0),dull)
    }
  }
  for(let i=-5;i<5;i++){flap(roof(i,4),roof(i+1,4));flap(roof(i+1,-4),roof(i,-4))}
  for(let j=-4;j<4;j++){flap(roof(5,j+1),roof(5,j));flap(roof(-5,j),roof(-5,j+1))}
  // A sheet keeps the wind off the seller's back. It is tied down, more or less.
  for(let i=0;i<6;i++){
    const x=(k:number)=>-1.42+k*2.84/6,z=(k:number)=>-1.075-.035*Math.sin(k*2.1),low=(k:number)=>.16+.05*dice(k)
    m.quad([x(i),low(i),z(i)],[x(i+1),low(i+1),z(i+1)],[x(i+1),eave-.02,-1.07],[x(i),eave-.02,-1.07],i%2?dull:0xdf5c19)
  }
  // Two tables with a cloth to the ground in front, and what is kept under and behind them.
  box(m,0,TOP-.02,FRONT,2.62,.04,.84,0xc7a578)
  for(const x of [-1.2,1.2])for(const z of [-.32,.32])box(m,x,TOP/2,FRONT+z,.045,TOP,.045,iron)
  for(let i=0;i<10;i++){
    const x=(k:number)=>-1.32+k*.264,z=(k:number)=>FRONT+.43+.018*Math.sin(k*2.7),low=.07+.03*dice(i+20)
    m.quad([x(i),low,z(i)+.02],[x(i+1),low,z(i+1)+.02],[x(i+1),TOP+.004,FRONT+.425],[x(i),TOP+.004,FRONT+.425],i%2?0xe9e3d2:0xded7c3)
  }
  for(let i=0;i<4;i++){
    const x=-1.05+i*.5+dice(i+4)*.12,h=1+Math.floor(dice(i+7)*3)
    for(let k=0;k<h;k++)box(m,x,.11+k*.21,-.8,.4,.2,.3,[0x3f7d58,crate,0x2f6f8f,0xb0b4b0][(i+k)%4])
  }
  box(m,.95,.24,-.3,.34,.05,.34,0x3c4a55)
  for(const s of [-1,1])for(const t of [-1,1])m.beam([.95+s*.15,0,-.3+t*.15],[.95+s*.13,.24,-.3+t*.13],.022,.022,iron)
}

/** The same tent from so far away that no pole, fold or flap can be told apart. */
export const farTent:Draw=m=>{
  const cloth=0xf26a1b,dull=0xd9581a,w=TENT.half+.1,d=TENT.deep+.12,eave=2.12,top=2.73
  const a:Point=[-w,eave,d],b:Point=[w,eave,d],c:Point=[w,eave,-d],e:Point=[-w,eave,-d],l:Point=[-.45,top,0],r:Point=[.45,top,0]
  m.quad(a,b,r,l,cloth);m.quad(c,e,l,r,cloth);m.quad(e,a,l,l,cloth);m.quad(b,c,r,r,cloth)
  for(const [u,v] of [[a,b],[b,c],[c,e],[e,a]])m.quad([u[0],eave-.2,u[2]],[v[0],eave-.2,v[2]],v,u,dull)
  for(const x of [-1.42,1.42])patch(m,x,eave/2,1.05,.05,eave,steel)
  patch(m,0,1.13,-1.07,2.84,1.94,0xdf5c19)
  box(m,0,TOP/2+.02,FRONT,2.64,TOP,.86,0xe3dcca)
}

/** A price in a hand that was in a hurry. */
function price(m:Batch,x:number,y:number,z:number,i:number){
  m.beam([x,y-.1,z-.012],[x,y+.03,z-.012],.008,.008,slat)
  patch(m,x,y+.06,z,.15,.1,card,(dice(i)-.5)*.2)
  patch(m,x,y+.082,z+.002,.1,.014,ink,(dice(i)-.5)*.2)
  patch(m,x+.02,y+.045,z+.002,.07,.03,0xb3261e,(dice(i)-.5)*.2+.06)
}
/** A shallow box on a slope towards the customers, with a heap in it. */
function tray(m:Batch,x:number,z:number,w:number,d:number,rise:number,body:number){
  box(m,x,TOP+rise/2+.05,z,w,rise+.1,d,body)
  return TOP+rise+.1
}
function heap(m:Batch,x:number,y:number,z:number,w:number,d:number,size:number,tones:readonly number[],seed:number){
  const across=Math.max(2,Math.round(w/size)),deep=Math.max(2,Math.round(d/size))
  for(let i=0;i<across;i++)for(let j=0;j<deep;j++){
    const k=i*17+j*5+seed,u=(i+.5)/across-.5,v=(j+.5)/deep-.5,h=size*(.55+.8*(1-Math.max(Math.abs(u),Math.abs(v))*1.7))
    m.post([x+u*w+(dice(k)-.5)*size*.3,y-.01,z+v*d+(dice(k+3)-.5)*size*.3],size*.56,Math.max(.012,h),tones[Math.floor(dice(k+9)*tones.length)],size*.28,5)
    disc(m,x+u*w,y-.008+Math.max(.012,h),z+v*d,size*.32,tones[k%tones.length])
  }
}

/** Where every berry and root is too much for a phone, a heap is one pile in the colours of what lies there. The gaps
 * between them are dark, so the pile is darker than any of them. */
function pile(m:Batch,x:number,y:number,z:number,w:number,d:number,size:number,tones:readonly number[],seed:number){
  const top=y+size*.8,at=(u:number,v:number,h:number):Point=>[x+u*w/2,h,z+v*d/2],low=y-.01
  const [a,b,c,e]=[at(-.45,.4,top),at(.45,.4,top),at(.45,-.4,top),at(-.45,-.4,top)]
  const [f,g,h,k]=[at(-1,1,low),at(1,1,low),at(1,-1,low),at(-1,-1,low)],tone=(i:number,share:number)=>new Color(tones[(seed+i)%tones.length]).multiplyScalar(share)
  m.quad(a,b,c,e,tone(0,.72));m.quad(f,g,b,a,tone(1,.5));m.quad(g,h,c,b,tone(0,.5));m.quad(k,f,a,e,tone(1,.5))
}

const mound=(...at:Parameters<typeof heap>)=>(initialLevel.compact?pile:heap)(...at)

const berries:Draw=m=>{
  const rows:[readonly number[],number][]=[[[0xc21f2b,0xd8323a],.042],[[0x2c3560,0x3a4577],.03],[[0xc9252f,0xb01c28],.034],[[0xe8a02c,0xf0b445],.034],[[0x5a1f3a,0x75294a],.032]]
  for(let i=0;i<8;i++)for(let j=0;j<3;j++){
    const x=-1.12+i*.32+(dice(i+j*8)-.5)*.02,z=FRONT-.24+j*.25,rise=.16-j*.075
    if(i===7&&j===0)continue
    const [tones,size]=rows[Math.floor((i+(j===1?1:0))/2)%rows.length],y=tray(m,x,z,.25,.2,rise,j%2?0xdcd6c6:0xb7c9a2)
    mound(m,x,y-.035,z,.22,.17,size*1.6,tones,i+j*9)
  }
  for(let i=0;i<4;i++)price(m,-.96+i*.64,TOP+.34,FRONT-.35,i)
  // Peas in the pod come in a big basket that stands in front.
  m.post([1.12,0,FRONT+.02],.12,.02,crate,.12)
}

const roots:Draw=m=>{
  const rows:[readonly number[],number][]=[[[0xc9a86a,0xb8935a],.075],[[0xe07b26,0xd46a1c],.06],[[0xd23a26,0xe04b30],.075],[[0x6d9440,0x84a94e],.13],[[0xc58a4a,0xe0b878],.07],[[0x3f7a35,0x4f8d3f],.05]]
  for(let i=0;i<6;i++){
    const x=-1.08+i*.43,[tones,size]=rows[i]
    for(const [z,rise] of [[FRONT-.2,.16],[FRONT+.2,.05]]){
      const y=tray(m,x,z,.4,.36,rise,crate)
      for(let k=0;k<2;k++)box(m,x,TOP+.045+rise/2+k*.06,z+.184,.4,.03,.01,slat)
      mound(m,x,y-.05,z,.35,.31,size,tones,i*7)
    }
    if(i%2===0)price(m,x+.05,TOP+.4,FRONT-.36,i)
  }
  // Dill and carrots still have their leaves on.
  for(let i=0;i<7;i++)m.beam([-.72+i*.05,TOP+.17,FRONT+.1],[-.78+i*.065,TOP+.3+.05*dice(i),FRONT-.02],.04,.012,[0x3f7a35,0x5d9447][i%2])
}

const fish:Draw=m=>{
  for(let i=0;i<4;i++){
    const x=-.98+i*.65,z=FRONT+.02
    box(m,x,TOP+.05,z,.6,.1,.7,0xe6ebea)
    // Ice, then the catch.
    for(let k=0;k<12;k++)disc(m,x-.22+.15*(k%4),TOP+.104+.012*dice(k+i),z-.24+.24*Math.floor(k/4),.1,[0xf4fafb,0xdcebee][k%2],.8,k)
    if(i===1||i===3)for(let k=0;k<3;k++){
      const u=x-.17+k*.18
      m.beam([u,TOP+.135,z-.27],[u+.02,TOP+.125,z+.27],.14,.045,[0xf0794a,0xea6c3f][k%2])
      for(let l=0;l<5;l++)m.beam([u-.05,TOP+.159,z-.2+l*.1],[u+.07,TOP+.157,z-.17+l*.1],.01,.004,0xf7b08c)
    }else for(let k=0;k<6;k++){
      const v=z-.27+k*.105,skew=(dice(k+i)-.5)*.05
      m.beam([x-.21,TOP+.135,v],[x+.13,TOP+.135,v+skew],.062,.045,0xb9c6cb)
      m.beam([x-.19,TOP+.152,v],[x+.12,TOP+.152,v+skew],.03,.026,0x4d6068)
      m.beam([x+.13,TOP+.135,v+skew],[x+.21,TOP+.135,v+skew],.075,.014,0x6c7f86)
    }
    price(m,x-.1,TOP+.3,z-.33,i+4)
  }
}

const coffee:Draw=m=>{
  for(const x of [-.95,-.62]){
    m.post([x,TOP,FRONT-.12],.12,.4,0xc6cccb,.12,12)
    m.post([x,TOP+.4,FRONT-.12],.125,.05,iron,.05,12)
    m.beam([x,TOP+.08,FRONT],[x,TOP+.08,FRONT+.05],.03,.04,iron)
  }
  for(let i=0;i<5;i++)m.post([-1.12+i*.1,TOP,FRONT+.24+.03*dice(i)],.035,.1+.09*(i%3),0xf2efe6,.042,8)
  // Buns, pies and doughnuts under a lid that is off just now.
  for(let i=0;i<3;i++){
    const x=-.18+i*.5
    box(m,x,TOP+.015,FRONT+.05,.44,.03,.5,0xd9dedc)
    for(let k=0;k<12;k++){
      const u=x-.15+.1*(k%4),v=FRONT-.1+.15*Math.floor(k/4)
      m.post([u,TOP+.03,v],.044,.034+.018*(i%2),[0xb4753a,0xc78d4a,0x8f5528][i],i===1?.03:.036,7)
      disc(m,u,TOP+.066+.018*(i%2),v,.034,[0xd9a463,0xe9d9c0,0xa86a35][i])
    }
    price(m,x,TOP+.18,FRONT-.24,i+9)
  }
  // The list of what there is hangs from the front of the tent.
  box(m,.72,1.68,TENT.deep-.09,.82,.44,.025,0x24352f)
  for(let i=0;i<4;i++){
    box(m,.6,1.82-i*.09,TENT.deep-.074,.42-.1*dice(i),.02,.004,0xe8e3d2)
    box(m,1.02,1.82-i*.09,TENT.deep-.074,.09,.02,.004,0xf0bd54)
  }
}

const knits:Draw=m=>{
  const wool=[0xa8322d,0xe9e2d0,0x2f4d6e,0x6b7a4b,0xd6a24b,0x55565c,0x8c4a63]
  m.beam([-1.4,1.86,TENT.deep-.12],[1.4,1.86,TENT.deep-.12],.008,.008,ink)
  for(let i=0;i<11;i++){
    const x=-1.24+i*.25,c=wool[i%7],band=wool[(i+3)%7],h=.17+.05*dice(i)
    if(i%4===3){
      // Mittens go in pairs.
      for(const s of [-1,1]){box(m,x+s*.045,1.77,TENT.deep-.12,.07,.16,.03,c);box(m,x+s*.045,1.84,TENT.deep-.12,.074,.04,.034,band)}
      continue
    }
    m.post([x,1.86-h,TENT.deep-.12],.085,h*.62,c,.075,8)
    m.post([x,1.86-h*.38,TENT.deep-.12],.075,h*.3,c,.02,8)
    m.post([x,1.86-h-.012,TENT.deep-.12],.09,.05,band,.09,8)
    m.post([x,1.85,TENT.deep-.12],.026,.045,band,.018,6)
  }
  for(let i=0;i<8;i++)for(let j=0;j<2;j++)for(let k=0;k<2+(i+j)%3;k++)
    box(m,-1.12+i*.32,TOP+.028+k*.052,FRONT-.2+j*.38,.27,.048,.31,wool[(i*2+j+k)%7])
}

const flowers:Draw=m=>{
  const blooms=[0xf3c33b,0xe25a86,0xf4efe4,0xd9462f,0x8e63b0,0xf08a3c]
  const bunch=(x:number,y:number,z:number,h:number,c:number,seed:number)=>{
    for(let i=0;i<7;i++){
      const a=i*2.4+seed,r=h*(.12+.09*(i%3)),u=x+Math.sin(a)*r,v=z+Math.cos(a)*r,top=y+h*(1-i*.05)
      m.beam([x,y,z],[u,top,v],.02,.012,[0x3c6e33,0x5b8f45][i%2])
      m.post([u,top-.015,v],.02,.04,c,.05,6)
      disc(m,u,top+.026,v,.048,i%3?c:0xf6e8b4)
    }
  }
  for(let i=0;i<6;i++){
    const x=-1.1+i*.44,z=FRONT-.16+(i%2)*.24
    m.post([x,TOP,z],.075,.2,0x7d8785,.1,9)
    bunch(x,TOP+.12,z,.42,blooms[i],i)
  }
  for(let i=0;i<5;i++){
    const x=-.98+i*.49,z=FRONT+.22
    m.post([x,TOP,z],.05,.09,0x9c5439,.065,8)
    bunch(x,TOP+.07,z,.2,blooms[(i+2)%6],i+3)
  }
}

export const wares:Record<Goods,Draw>={coffee,berries,roots,fish,knits,flowers}
export const shapeOf=(draw:Draw)=>{const m=new Batch();draw(m);return m}
