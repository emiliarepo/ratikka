import {CanvasTexture,ClampToEdgeWrapping,Float32BufferAttribute,Mesh,RepeatWrapping,SRGBColorSpace,type Group} from 'three'
import type {concourseSigns} from '../access/concourse-signs.js'
import {paint} from '../stations/finishes.js'
import {exitBoard,hallStrip,signSymbol} from '../stations/wayfinding.js'
import {Batch,type Point} from '../stations/frame.js'

type XY=readonly [number,number]
const rust=0xb67451,steel=0x99a0a2
const xz=([x,z]:XY,y:number):Point=>[x,y,z]
const mix=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
type Paint=(g:CanvasRenderingContext2D)=>void

function texture(paint:Paint){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')!
  paint(g)
  const t=new CanvasTexture(c)
  t.colorSpace=SRGBColorSpace;t.wrapS=t.wrapT=RepeatWrapping
  t.anisotropy=8
  return t
}
function seed(start:number){
  return ()=>((start=Math.imul(start,1664525)+1013904223|0)>>>0)/4294967296
}
const terrazzo:Paint=g=>{
  const rand=seed(216)
  g.fillStyle='#eee4d5';g.fillRect(0,0,512,512)
  for(let i=0;i<18200;i++){
    const a=91+Math.floor(rand()*137),x=rand()*512,y=rand()*512
    g.fillStyle='rgba('+a+','+(a+1)+','+a+','+(rand()*.15+.12)+')'
    g.fillRect(x,y,rand()*1.95+.34,rand()*1.33+.43)
  }
  g.fillStyle='rgba(102,88,66,.45)'
  for(let i=0;i<3;i++){
    g.fillRect(i*512/3,0,1.8,512)
    g.fillRect(0,i*512/3,512,1.8)
  }
}
const diffuser:Paint=g=>{
  g.fillStyle='#fffbf5';g.fillRect(0,0,512,512)
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    g.save()
    g.translate(i*64+32,j*64+32)
    g.scale(2,2)
    g.rotate((i%2-j%2)*Math.PI/2)
    for(let k=0;k<4;k++){
      g.rotate(Math.PI/2)
      g.fillStyle=(j+i+k)%3?'#8f8781':'#c5b6a7'
      g.beginPath();g.moveTo(-14,-14);g.lineTo(-8,-14);g.lineTo(1,-2);g.lineTo(-5,-3);g.fill()
      g.beginPath();g.moveTo(6,-14);g.lineTo(13,-14);g.lineTo(3,-4);g.fill()
      g.beginPath();g.moveTo(-5,-14);g.lineTo(1,-14);g.lineTo(1,-7);g.fill()
      g.fillRect(-6,-1,5,1.35)
    }
    g.restore()
  }
  g.fillStyle='#958e87'
  g.fillRect(0,0,512,2);g.fillRect(0,0,2,512)
}
export function northFinish(){
  const stone=texture(terrazzo),light=texture(diffuser)
  const slab=new Batch(p=>p,stone),roof=new Batch(p=>p,light),metal=new Batch(p=>p)
  return {
    slab,roof,metal,
    finish(group:Group){
      const cleanup=[slab,roof,metal].map((b,i)=>{
        const dispose=b.finish(group),mesh=group.children.at(-1),tex=i===0?stone:i===1?light:undefined
        if(mesh instanceof Mesh&&tex){
          const p=mesh.geometry.getAttribute('position'),uv=new Float32Array(p.count*2),scale=i===0?.71:1.04
          for(let j=0;j<p.count;j++){
            uv[j*2]=p.getX(j)*scale;uv[j*2+1]=p.getZ(j)*scale
            if(i===0){
              const c=mesh.geometry.getAttribute('color')
              const shade=.9+.1*Math.exp(-((p.getZ(j)+1286.7)**2)/13)
              c.setXYZ(j,shade,shade,shade)
            }else{
              const x=p.getX(j),z=p.getZ(j)
              const pool=.77+.34*Math.cos(1.34*x)**2*Math.cos(1.28*z)**2
              mesh.geometry.getAttribute('color').setXYZ(j,pool,pool*.984,pool*.94)
            }
          }
          mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
        }
        return dispose
      })
      return ()=>{cleanup.forEach(d=>d());stone?.dispose();light?.dispose()}
    },
  }
}

export function hallFrontage(q:Batch,a:XY,b:XY,inward:XY,y:number,index:number,high:boolean){
  const t=(along:number,dy:number,depth=0)=>{
    const [x,z]=mix(a,b,along)
    return xz([x+inward[0]*depth,z+inward[1]*depth],y+dy)
  }
  const d=Math.hypot(a[0]-b[0],a[1]-b[1])
  if(d<.03)return
  // Put shop glazing in the long upper north hall only. Rendered doors
  // here do not pretend to add interiors to the actual retail businesses.
  const shop=index===1||index===3||index===5
  const quad=(lo:number,hi:number,bot:number,top:number,depth:number,c:number,
              tone=[1,1,1,1])=>q.quad(t(lo,bot,depth),t(hi,bot,depth),t(hi,top,depth),t(lo,top,depth),c,tone)
  const band=high?.067:.11,n=Math.max(1,Math.ceil(d/band))
  for(let i=0;i<n;i++){
    const lo=i/n,hi=(i+.32)/n
    quad(lo,hi,2.82,3.70,.034,rust,[.72,.89,1.11,1.03])
  }
  if(shop){
    const bay=Math.floor(a[0]*4)
    const door=Math.abs(a[0]-196.72)<.95||Math.abs(a[0]-202.13)<.93||Math.abs(a[0]-219.07)<.91
    quad(0,1,.15,2.47,.013,0x405059,[.37,.57,.97,.45])
    const palette=[0xd6b444,0xa9d2cd,0x9b4435,0x567398,0x346774,0xdbd6c3]
    if(!door)for(let i=0;i<5;i++){
      const height=.39+.292*i
      quad(0,1,height-.04,height,.025,0xd3cdbf)
      const n=high?4:2
      for(let j=0;j<n;j++){
        const key=bay+j+5*i
        quad((j+.07)/n,(j+.92)/n,height,height+.113+.021*(key%6),.022,palette[key%6],[.51,.49,.93,.87])
      }
    }
    if(door){
      quad(0,1,.19,2.25,.022,0x61798a,[.33,.26,.88,.72])
      quad(.06,.87,.82,1.52,.024,0x454746)
      quad(.08,.14,.41,1.92,.025,steel)
      quad(.42,.51,1.18,1.24,.029,0xe8f0ed)
    }
    const tone=.48+.31*Math.cos(a[0]*3)
    quad(.06,.17,.23,2.28,.031,0x9fbabe,[.35,.32,tone,.62])
    quad(0,1,1.82,1.859,.028,0xc3d5cd,[.33,.61,.92,.71])
    quad(0,1,.14,.303,.028,0x11548a)
    quad(0,1,2.29,2.45,.031,0x393e3e)
    if(bay%4===0){
      quad(0,.18,.01,2.46,.035,0x282e32)
      quad(0,.041,.01,2.46,.036,steel)
    }
  }else{
    quad(0,1,.12,2.46,.012,0x989d9c,[.52,.63,1,.96])
    if(index%3===0)quad(0,.65,1.1,1.14,.02,0x878783)
  }
  quad(0,1,.021,.17,.027,0x554f49)
}

interface Panel {
  point:Point
  outward:number
  half:number
  bottom:number
  height:number
  top:string
  bottomLine:string
  kind?:'lift'|'shop'|'platform'|'hall'
}
export function northPanels(group:Group,from:readonly Panel[]){
  if(typeof document==='undefined')return ()=>{}
  const count=from.length,atlas=paint(1024,144*count,g=>{
    for(const [i,p] of from.entries()){
      const y=(count-i-1)*144
      if(p.kind==='hall'||p.kind==='platform'){
        hallStrip(g,y,144,p.top,p.bottomLine)
        if(p.kind==='platform'){
          exitBoard(g,y+72,72,['A B','Toinen linja','Andra linjen'],'↑',0,800)
          signSymbol(g,'access',805,y+72,71,72)
          signSymbol(g,'lift',879,y+72,71,72)
          signSymbol(g,'→',953,y+72,71,72)
        }else{
          exitBoard(g,y+72,72,['A','Toinen linja','Andra linjen'],'←',0,512)
          exitBoard(g,y+72,72,['B','Porthaninkatu','Porthansgatan'],'→',512,512)
        }
        continue
      }
      const kiosk=p.top==='R-kioski',shop=p.kind==='shop'
      g.fillStyle=kiosk?'#075498':shop?'#172f53':'#006eaa'
      g.fillRect(0,y,1024,144)
      g.textBaseline='middle'
      g.textAlign='center'
      if(shop){
        g.fillStyle=kiosk?'#f8d725':'#ed7323';g.fillRect(0,y,1024,9)
        g.fillStyle='white';g.font='bold 109px Arial';g.fillText(p.top,512,y+82,950)
      }else{
        g.fillStyle='#f8fbff';g.fillRect(183,y,841,144)
        signSymbol(g,'lift',21,y,142,144)
        g.fillStyle='#1f2c42';g.font='bold 64px Arial'
        g.fillText(p.top,606,y+41,789)
        g.font='54px Arial';g.fillText(p.bottomLine,606,y+108,789)
      }
    }
  })
  atlas.wrapS=atlas.wrapT=ClampToEdgeWrapping
  const b=new Batch(a=>a,atlas)
  for(const [i,p] of from.entries()){
    const [x,y,z]=p.point,s=Math.sin(p.outward),c=Math.cos(p.outward)
    const a=(w:number,h:number):Point=>[x+w*c+s*.138,y+p.bottom+h,z+w*s-c*.138]
    b.quad(a(p.half,0),a(-p.half,0),a(-p.half,p.height),a(p.half,p.height),0xffffff,undefined,1,.984/count,(i+.008)/count)
  }
  const dispose=b.finish(group)
  return ()=>{dispose();atlas.dispose()}
}

export function northFittings(q:Batch,y:number){
  const box=q.box.bind(q),mid=205.55,graphite=0x33373b,blue=0x0076bb
  const stripe=(x:number,z:number,w:number,d:number,tint:number,h=.007)=>{
    const a=x-w/2,b=x+w/2,u=z-d/2,v=z+d/2
    q.quad([a,y+h,u],[b,y+h,u],[b,y+h,v],[a,y+h,v],tint)
  }
  for(let i=0;i<13;i++)for(const s of [-1,1]){
    const x=193.45+i*2.166,z=s===1?-1284.43:-1290.33
    if(s===1&&(i===1||i===11||i===0||i===12))continue
    box(x,y+3.525,z,.095,.154,.095,graphite)
    box(x,y+3.512,z,.074,.016,.074,0xfffcf4)
  }
  for(const x of [197.15,211.45,218.15]){
    stripe(x,-1286.35,.26,.26,0x626264)
    for(let j=0;j<6;j++)stripe(x-.101+j*.04,-1286.35,.014,.238,0x292a2a,.011)
  }
  stripe(mid,-1285.54,.29,8.74,0x646467)
  stripe(207.57,-1287.8,25.9,.26,0x636265,.009)
  stripe(mid,-1284.43,6.12,.084,0xd39841,.012)
  stripe(mid,-1283.72,6.48,.31,0x747477,.011)
  for(const s of [-1,1]){
    const x=mid+s*1.22
    stripe(x,-1286.11,.81,.38,0x505664)
    for(const z of [-1285.65,-1283.59]){
      box(x,y,z,.135,.041,.135,graphite)
      box(x,y+.04,z,.064,.98,.064,steel)
      box(x,y+1,z,.077,.038,.077,0xe6e1d7)
    }
    box(x,y+.55,-1284.62,.038,.35,2.01,blue)
    box(x,y+.98,-1284.62,.042,.044,2.04,steel)
    for(const t of [-1,1]){
      const z=x+t*.021
      for(let j=0;j<12;j++){
        const a=-1285.51+j*.15
        q.quad([z,y+.73,a],[z,y+.73,a+.116],[z,y+.76,a+.116],[z,y+.76,a],0xfcfcff)
      }
    }
    for(const z of [-1285.66,-1281.27]){
      box(x,y,z,.06,1.06,.062,steel)
      box(x,y+.95,z,.176,.32,.153,graphite)
      box(x,y+1.12,z-.079,.138,.103,.012,blue)
      box(x,y+1.02,z-.079,.054,.054,.011,0x7ffcbb)
      box(x,y+1.24,z,.163,.029,.152,0x1eaeed)
    }
    const cx=mid+3.46*s,cz=-1284.82
    const dial=(a:number,r:number,d=0):Point=>[cx+Math.sin(a)*r,y+2.52+Math.cos(a)*r,cz-d]
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24,b=a+Math.PI/24
      q.quad(dial(a,.215),dial(b,.215),dial(b,.179),dial(a,.179),steel)
      q.quad(dial(a,.179),dial(b,.179),dial(0,0),dial(0,0),0xfdf9ee)
      if(i%4===0)q.quad(dial(a,.17,.002),dial(a+.066,.17,.002),dial(a+.066,.137,.002),dial(a,.137,.002),graphite)
    }
    for(const [a,r] of [[.98,.16],[-.83,.106]])q.quad(dial(a,r,.003),dial(a+.11,r,.003),dial(a+.9,.012,.003),dial(a-.9,.012,.003),graphite)
    box(cx,y+2.29,cz+.043,.042,.23,.053,steel)
    for(let i=0;i<3;i++){
      const x=mid+s*(3.46+.76*i),z=cz+.09-.42*i
      box(x,y,z,.764,2.393,.116,0x666462)
      box(x,y+.13,z-.065,.717,2.17,.03,0xf5f2ec)
      for(const h of [.28,2.13])box(x,y+h,z-.084,.702,.031,.013,0xb7b8b2)
      box(x,y+2.32,z-.085,.71,.023,.083,0xfff9ec)
    }
    for(let i=0;i<7;i++){
      const z=-1283+i*1.04
      box(mid+s*3.23+.042*i,y+3.606,z,.158,.17,.15,graphite)
      box(mid+s*3.23+.042*i,y+3.597,z,.106,.019,.106,0xfff7dc)
    }
  }
}

export function crossGallery(q:Batch,y:number){
  const box=q.box.bind(q)
  for(let i=0;i<17;i++){
    const x=204.6+1.47*i
    box(x,y+3.365,-1235.43,.17,.039,3.18,0xfff4dd)
    for(const s of [-1,1]){
      if(s>0&&i>12||s<0&&i<5)continue
      const z=s>0?-1233.9:-1237.11
      box(x,y+.14,z,1.43,2.13,.052,i%3?0xc7bfb1:0xd9d3c7)
      box(x,y+2.3,z,1.47,.14,.075,0xd73421)
      box(x,y+.78,z-s*.07,1.47,.044,.058,steel)
    }
  }
  for(const z of [-1235.46,-1235.4,-1235.34]){
    box(216.82,y+.002,z,18.55,.006,.035,0x545353)
  }
}

export function northGlazing(q:Batch,door:{point:Point;outward:number;halfWidth:number},signs:ReturnType<typeof concourseSigns>,letter:'A'|'B'){
  const {point:[x,y,z],outward,halfWidth:w}=door,s=Math.sin(outward),c=Math.cos(outward)
  const at=(u:number,h:number,d:number):Point=>[x+u*c+d*s,y+h,z+u*s-d*c]
  const depth=(u:number)=>letter==='A'?.554-.090*u*u:.308
  const forward:XY=[-s,c],mid=at(0,2.41,.63),pole=at(-.52,3.83,.92)
  signs.face([mid[0],mid[2]],forward,mid[1],2*w+.2,.537,{letter,fascia:true})
  const [u,h,v]=pole
  q.box(u,h-.258,v,.522,1.036,.522,0xcf211b)
  q.box(u,h-.335,v,.538,.081,.538,0x28272b)
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]])
    signs.face([u-.269*dx,v-.269*dz],[dx,dz],h+.236,.517,.518,'metro')
  for(const y of [3.69,4.39]){
    const a=at(-.52,y,.21),b=at(-.52,y,.71)
    q.quad(a,b,at(-.52,y+.058,.71),at(-.52,y+.058,.21),0x212329)
  }
  for(const d of [.156,.622]){
    q.quad(at(-w-.151,2.356,d),at(w+.151,2.356,d),at(w+.151,3,d),at(-w-.151,3,d),0x22262a)
  }
  q.quad(at(-w-.151,2.355,.156),at(w+.151,2.355,.156),at(w+.151,2.355,.622),at(-w-.151,2.355,.622),steel)
  function panel(a:number,b:number,h:number,t:number,d:number,col:number,l=1,r=1){
    const p=(u:number,v:number)=>at(u,v,d+depth(u))
    q.quad(p(a,h),p(b,h),p(b,t),p(a,t),col,[l,l,r,r])
  }
  for(const k of [-1,1]){
    for(let i=0;i<5;i++){
      const a=k*(w+.088+i*.26),b=a+.26*k
      panel(a,b,-.05,2.38,0,0x597789,.14,.68+i*.08)
      panel(a,b,.12,2.364,.008,i%3===0?0xafada0:0x86a1a5,.09,.38)
      panel(a,b,1.835,1.92,.013,0xb8c0bd,.14,.61)
      panel(a,b,.02,.12,.021,0x616668,.48,1.05)
      panel(a,b,2.38,3.04,.061,0x232627)
      panel(a,b,2.442,2.69,.074,0xf2eee6)
      panel(a,b,2.69,2.959,.074,0xd53522)
      if(i%2===0)panel(b,b-.036*k,.1,2.382,.023,0x242b2f)
    }
    for(let i=0;i<12;i++){
      const angle=Math.PI*i/6
      const p=(t:number,h:number):Point=>at(k*(w+.11)+.121*Math.sin(t),h,.347+.121*Math.cos(t))
      const glow=.36+Math.sin(angle*1.5+.7)**4
      q.quad(p(angle,0),p(angle+Math.PI/6,0),p(angle+Math.PI/6,2.41),p(angle,2.41),0xa2a19b,[glow*.76,glow,glow*1.17,glow])
    }
    for(let j=0;j<14;j++){
      const a=k*(j*.17)
      panel(a,a+.171*k,2.989,5.64,-.183,0x6891b0,.35,.92)
      panel(a+.08*k,a+.119*k,3.14,5.57,-.162,0xabb7b5,.27,.68)
      panel(a,a+.171*k,4.873,4.955,-.152,0x292f33)
      if(j%3===0)panel(a,a+.031*k,3.07,5.65,-.137,0x292f33)
    }
    const edge=k*(w-.027)
    const base=at(edge,.07,.22)
    q.box(base[0],base[1],base[2],.062,2.29,.062,0x333333)
    for(let m=0;m<8;m++){
      const v=.96+m*.094
      q.quad(at(edge,v,.256),at(edge,v,.36),at(edge,v+.026,.36),at(edge,v+.026,.256),steel)
    }
    q.quad(at(edge,.015,.32),at(k*w,.015,-.22),at(k*w,2.32,-.22),at(edge,2.32,.32),0xafbabd,[.39,.51,1.07,.83])
  }
}
