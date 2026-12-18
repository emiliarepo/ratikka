import {CanvasTexture,ClampToEdgeWrapping,Float32BufferAttribute,Mesh,RepeatWrapping,SRGBColorSpace,type Group} from 'three'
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
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    g.save()
    g.translate(i*32+16,j*32+16)
    g.rotate((i%2-j%2)*Math.PI/2)
    for(let k=0;k<4;k++){
      g.rotate(Math.PI/2)
      g.fillStyle=k%2?'#a29b95':'#c3bcb3'
      g.beginPath();g.moveTo(-14,-14);g.lineTo(-8,-14);g.lineTo(1,-2);g.lineTo(-5,-3);g.fill()
      g.beginPath();g.moveTo(6,-14);g.lineTo(13,-14);g.lineTo(3,-4);g.fill()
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
          const p=mesh.geometry.getAttribute('position'),uv=new Float32Array(p.count*2),scale=i===0?.71:.82
          for(let j=0;j<p.count;j++){
            uv[j*2]=p.getX(j)*scale;uv[j*2+1]=p.getZ(j)*scale
            if(i===0){
              const c=mesh.geometry.getAttribute('color')
              const shade=.9+.1*Math.exp(-((p.getZ(j)+1286.7)**2)/13)
              c.setXYZ(j,shade,shade,shade)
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
  const shop=index===1||index===4||index===5
  const quad=(lo:number,hi:number,bot:number,top:number,depth:number,c:number,
              tone=[1,1,1,1])=>q.quad(t(lo,bot,depth),t(hi,bot,depth),t(hi,top,depth),t(lo,top,depth),c,tone)
  const band=high?.067:.11,n=Math.max(1,Math.ceil(d/band))
  for(let i=0;i<n;i++){
    const lo=i/n,hi=(i+.32)/n
    quad(lo,hi,2.82,3.70,.034,rust,[.72,.89,1.11,1.03])
  }
  if(shop){
    quad(0,1,.15,2.47,.013,0x687778,[.66,.79,1.15,.75])
    quad(.09,.91,.30,2.31,.017,0xb29777,[.27,.32,1,.69])
    quad(.27,.73,.59,2.15,.021,0xcfad81,[.41,.60,.92,.72])
    quad(.03,.97,1.82,1.855,.028,0xc3d5cd,[.33,.61,.92,.71])
    quad(.12,.78,1.11,1.22,.029,0xd6d3bd,[.23,.41,.32,.35])
    quad(0,1,2.29,2.43,.031,0x393e3e)
    quad(0,Math.min(.16,.039/d),.01,2.46,.035,steel,[.83,.78,.87,1])
  }else{
    quad(0,1,.12,2.46,.012,0x9a988e,[.52,.63,1,.96])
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
}
export function northPanels(group:Group,from:readonly Panel[]){
  const done=from.flatMap(p=>{
    const map=texture(g=>{
      g.fillStyle='#15343d';g.fillRect(0,0,512,512)
      g.fillStyle='#fffefa'
      g.font='bold 92px sans-serif'
      g.fillText(p.top,26,183,464)
      g.font='78px sans-serif'
      g.fillText(p.bottomLine,26,403,464)
    })
    if(!map)return []
    map.wrapS=map.wrapT=ClampToEdgeWrapping
    map.needsUpdate=true
    const [x,y,z]=p.point,s=Math.sin(p.outward),c=Math.cos(p.outward)
    const b=new Batch(a=>a,map)
    const a=(w:number,h:number):Point=>[x+w*c+s*.041,y+p.bottom+h,z+w*s-c*.041]
    b.quad(a(p.half,0),a(-p.half,0),a(-p.half,p.height),a(p.half,p.height),0xffffff)
    const dispose=b.finish(group)
    return [()=>{dispose();map.dispose()}]
  })
  return ()=>done.forEach(d=>d())
}

export function northFittings(q:Batch,y:number){
  const box=q.box.bind(q),mid=205.55,graphite=0x33373b,blue=0x0076bb
  const stripe=(x:number,z:number,w:number,d:number,tint:number,h=.007)=>{
    const a=x-w/2,b=x+w/2,u=z-d/2,v=z+d/2
    q.quad([a,y+h,u],[b,y+h,u],[b,y+h,v],[a,y+h,v],tint)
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
      box(mid+s*3.23+.042*i,y+4.24,z,.158,.17,.15,graphite)
      box(mid+s*3.23+.042*i,y+4.23,z,.106,.019,.106,0xfff7dc)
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
