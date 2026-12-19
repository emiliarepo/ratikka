import {ClampToEdgeWrapping,Float32BufferAttribute,Mesh,type Group} from 'three'
import type {concourseSigns} from '../access/concourse-signs.js'
import {paint} from '../stations/finishes.js'
import {hakaniemiWindows} from './hakaniemi-market-finish.js'
import {exitBoard,hallStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import {Batch,type Point} from '../stations/frame.js'

type XY=readonly [number,number]
const rust=0x875236,steel=0x99a0a2
const xz=([x,z]:XY,y:number):Point=>[x,y,z]
const mix=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
type Paint=(g:CanvasRenderingContext2D)=>void

function texture(draw:Paint){
  if(typeof document==='undefined')return
  const t=paint(512,512,draw)
  t.anisotropy=8
  return t
}
function seed(start:number){
  return ()=>((start=Math.imul(start,1664525)+1013904223|0)>>>0)/4294967296
}
const terrazzo:Paint=g=>{
  const rand=seed(216)
  g.fillStyle='#e6dccb';g.fillRect(0,0,512,512)
  for(let i=0;i<18200;i++){
    const a=91+Math.floor(rand()*137),x=rand()*512,y=rand()*512
    g.fillStyle='rgba('+a+','+(a+1)+','+a+','+(rand()*.15+.12)+')'
    g.fillRect(x,y,rand()*1.95+.34,rand()*1.33+.43)
  }
  const sheen=g.createLinearGradient(0,0,512,0)
  for(const [x,a] of [[0,0],[.26,.04],[.36,.21],[.41,.03],[.63,0],[.68,.17],[.72,.03],[1,0]])
    sheen.addColorStop(x,'rgba(250,248,255,'+a+')')
  g.fillStyle=sheen;g.fillRect(0,0,512,512)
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
const glazing:Paint=g=>{
  const sky=g.createLinearGradient(0,0,0,512)
  sky.addColorStop(0,'#87a5b7');sky.addColorStop(.59,'#36516b');sky.addColorStop(1,'#243235')
  g.fillStyle=sky;g.fillRect(0,0,512,512)
  for(const [x,y,w,c] of [[-22,198,161,'#354048'],[139,86,219,'#8e775a'],[358,161,182,'#453a36']] as const){
    g.fillStyle=c;g.fillRect(x,y,w,520-y)
    for(let i=0;i<5;i++){
      const left=x+i*w/5
      g.fillStyle='#25343b';g.fillRect(left,y+4,w/5-8,518-y)
      for(let j=0;j<4;j++){
        g.fillStyle='#5b635f';g.fillRect(left+1,y+17+j*97,w/5-11,34)
        g.fillStyle='#4b4d48';g.fillRect(left,y+67+j*97,w/5,21)
        g.fillStyle='#cac6af';g.fillRect(left-3,y+67+j*97,w/5,2)
      }
    }
  }
  for(const [x,w,c] of [[11,15,'#99acb5'],[238,51,'#f1e4c4'],[302,11,'#172d44'],[388,93,'#24343e']] as const){
    g.fillStyle=c;g.globalAlpha=.31;g.fillRect(x,0,w,512)
  }
  g.globalAlpha=1
}

export function northFinish(){
  const stone=texture(terrazzo),light=texture(diffuser),front=texture(glazing),wrap=texture(hakaniemiWindows)
  const facade=new Batch(p=>p,front,undefined,([x,y,z])=>[(x-z*.51)/4.3,(y-5.46)/6.7])
  const windows=new Batch(p=>p,wrap,undefined,([x,y])=>[x/2.69,(y-.68)/2.43])
  const slab=new Batch(p=>p,stone),roof=new Batch(p=>p,light),metal=new Batch(p=>p)
  return {
    slab,roof,metal,facade,windows,
    finish(group:Group){
      const cleanup=[slab,roof,metal,facade,windows].map((b,i)=>{
        const dispose=b.finish(group),mesh=group.children.at(-1),tex=i===0?stone:i===1?light:undefined
        if(mesh instanceof Mesh&&tex){
          const p=mesh.geometry.getAttribute('position'),uv=new Float32Array(p.count*2),scale=i===0?.71:1.04
          for(let j=0;j<p.count;j++){
            uv[j*2]=p.getX(j)*scale;uv[j*2+1]=p.getZ(j)*scale
            if(i===0){
              const c=mesh.geometry.getAttribute('color')
              const shade=.67+.35*Math.exp(-((p.getZ(j)+1286.7)**2)/17)
              c.setXYZ(j,shade,shade,shade)
            }else{
              const x=p.getX(j),z=p.getZ(j)
              const pool=.66+.53*Math.cos(1.34*x)**2*Math.cos(1.28*z)**2
              mesh.geometry.getAttribute('color').setXYZ(j,pool,pool*.984,pool*.94)
            }
          }
          mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
        }
        return dispose
      })
      return ()=>{cleanup.forEach(d=>d());stone?.dispose();light?.dispose();front?.dispose();wrap?.dispose()}
    },
  }
}

export function hallFrontage(q:Batch,windows:Batch,a:XY,b:XY,inward:XY,y:number,index:number,high:boolean){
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
  }else if(index===12||index===14){
    windows.quad(t(0,.12,.021),t(1,.12,.021),t(1,2.45,.021),t(0,2.45,.021),0xd6e9d8,[.48,.46,.99,.97])
    if(Math.floor(a[0])!==Math.floor(b[0]))quad(0,.112,.12,2.45,.026,0x272b2d)
    quad(0,1,2.45,2.51,.051,0x252327)
    if(Math.floor(a[0]*2)%4)quad(.01,.99,2.488,2.509,.063,0xfffcf4)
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
  direction?:'left'|'straight'|'split'
  kind?:'metro'|'lift'|'shop'|'platform'|'hall'|'street'|'cab'|'junction'
}
export function northPanels(group:Group,from:readonly Panel[]){
  if(typeof document==='undefined')return ()=>{}
  const count=from.length,atlas=paint(1024,144*count,g=>{
    for(const [i,p] of from.entries()){
      const y=(count-i-1)*144
      if(p.kind==='street'||p.kind==='cab'){
        const h=72
        const title=p.kind==='street'
        g.fillStyle='#d91f20';g.fillRect(0,y,1024,h)
        if(title){
          g.save();g.translate(h,0);stationName(g,y,h,'Hakaniemi','Hagnäs',1024-h);g.restore()
          signSymbol(g,'M',0,y,h)
        }
        g.fillStyle='white';g.fillRect(0,y+h,1024,h)
        if(title){
          const k=p.top==='A'?'↓':'access'
          signSymbol(g,k,800,y+h,71)
          signSymbol(g,'camera',874,y+h,71)
          g.fillStyle='#007ac9';g.fillRect(948,y+h,76,h)
          g.font='bold 59px Manrope,Arial';g.fillStyle='white';g.fillText(p.top,963,y+131)
        }else for(const [i,s] of (['M','lift','access'] as const).entries())signSymbol(g,s,89+i*282,y+h,278,h)
        continue
      }
      if(p.kind==='metro'){
        stationName(g,y,72,'Hakaniemi','Hagnäs')
        g.fillStyle='#fffcfb';g.fillRect(0,y+72,1024,72)
        signSymbol(g,'↑',0,y+72,72);signSymbol(g,'M',73,y+72,72)
        g.textBaseline='middle';g.fillStyle='#151923'
        g.font='bold 48px Arial';g.fillText('Laiturit',166,y+109,226)
        g.font='45px Arial';g.fillText('Plattformar',397,y+109,277)
        g.font='italic 45px Arial';g.fillText('Platforms',712,y+109,294)
        continue
      }
      if(p.kind==='junction'){
        const a=p.direction==='straight'?'↑':'←',b=p.direction==='split'?'→':a
        exitBoard(g,y,144,['A','Toinen linja','Andra linjen'],a,0,512,84)
        exitBoard(g,y,144,['B','Porthaninkatu','Porthansgatan'],b,512,512,84,p.direction==='split')
        continue
      }
      if(p.kind==='hall'||p.kind==='platform'){
        hallStrip(g,y,144,p.top,p.bottomLine)
        if(p.kind==='platform'){
          exitBoard(g,y+72,72,['A','Toinen linja','Andra linjen'],'↑',0,405)
          exitBoard(g,y+72,72,['B','Porthaninkatu','Porthansgatan'],'↑',405,397)
          signSymbol(g,'access',805,y+72,71,72)
          signSymbol(g,'lift',879,y+72,71,72)
          signSymbol(g,'↑',953,y+72,71,72)
        }else{
          exitBoard(g,y+72,72,['A','Toinen linja','Andra linjen'],'←',0,512)
          exitBoard(g,y+72,72,['B','Porthaninkatu','Porthansgatan'],'→',512,512,72,true)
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
  stripe(mid,-1285.54,.29,8.74,0x403f42)
  stripe(207.57,-1287.8,25.9,.26,0x403e40,.009)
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
    for(let i=0;i<7;i++){
      const z=-1283+i*1.04
      box(mid+s*3.23+.042*i,y+3.606,z,.158,.17,.15,graphite)
      box(mid+s*3.23+.042*i,y+3.597,z,.106,.019,.106,0xfff7dc)
    }
  }
}

export function crossGallery(q:Batch,y:number){
  const box=q.box.bind(q)
  box(216.62,y+3.391,-1235.505,25.44,.05,3.308,0x282628)
  for(let i=0;i<34;i++){
    const z=-1237.1+i*.096
    box(216.62,y+3.348,z,25.44,.044,.046,0x655f59)
  }
  for(let i=0;i<17;i++){
    const x=204.64+1.49*i
    for(const s of [-1,1]){
      box(x,y+3.327,-1235.48+s*.89,1.389,.031,.169,0xfff8ec)
      if(s>0&&i>13||s<0&&i<5)continue
      const z=s>0?-1233.9:-1237.11
      for(const h of [-1,1]){
        const left=x+.3725*h-.365,right=left+.73,v=z-s*.026
        const glow=.83+.36*Math.cos(i+h*.24)**2
        q.quad([left,y+.12,v],[right,y+.12,v],[right,y+2.28,v],[left,y+2.28,v],0xcac5be,[.51,.59,glow,glow])
      }
      box(x,y+2.295,z,1.49,.14,.075,0xd73421)
      box(x,y+.813,z-s*.085,1.49,.047,.046,steel)
      box(x,y+.758,z-s*.052,.038,.061,.092,0x545356)
      for(let j=0;j<17;j++){
        const a=x-.733+j*.087
        q.quad([a,y+2.46,z],[a+.032,y+2.46,z],[a+.032,y+3.389,z],[a,y+3.389,z],0x906952,[.79,1.01,.79,.63])
      }
    }
  }
  for(const z of [-1235.46,-1235.4,-1235.34]){
    box(216.82,y+.002,z,18.55,.006,.035,0x545353)
  }
}

export function northGlazing(q:Batch,facade:Batch,door:{point:Point;outward:number;halfWidth:number},signs:ReturnType<typeof concourseSigns>,letter:'A'|'B'){
  const {point:[x,y,z],outward,halfWidth:w}=door,s=Math.sin(outward),c=Math.cos(outward)
  const at=(u:number,h:number,d:number):Point=>[x+u*c+d*s,y+h,z+u*s-d*c]
  const round=letter==='A'
  const depth=(u:number)=>round?.661+.013*u-.012*Math.min(2.35,Math.abs(u))**2:.418+.028*Math.max(0,-u)
  const head=round?.79:.596,post=round?.524:.344
  const pole=at(-.63,3.59,1.14)
  const [u,h,v]=pole
  q.box(u,h-.258,v,.522,1.036,.522,0xcf211b)
  q.box(u,h-.335,v,.538,.081,.538,0x28272b)
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]])
    signs.face([u-.269*dx,v-.269*dz],[dx,dz],h+.236,.517,.518,'metro')
  for(const y of [3.49,4.19]){
    for(const u of [-.67,-.59]){
      q.quad(at(u,y,.33),at(u,y,1.05),at(u,y+.082,1.05),at(u,y+.082,.33),0x212329)
    }
    q.quad(at(-.67,y,.33),at(-.67,y,1.05),at(-.59,y,1.05),at(-.59,y,.33),0x23252a)
  }
  for(const d of [.156,head]){
    q.quad(at(-w-.151,2.356,d),at(w+.151,2.356,d),at(w+.151,3,d),at(-w-.151,3,d),0x22262a)
  }
  q.quad(at(-w-.151,2.355,.156),at(w+.151,2.355,.156),at(w+.151,2.355,head),at(-w-.151,2.355,head),steel)
  function panel(a:number,b:number,h:number,t:number,d:number,col:number,l=1,r=1){
    const p=(u:number,v:number)=>at(u,v,d+depth(u))
    q.quad(p(a,h),p(b,h),p(b,t),p(a,t),col,[l,l,r,r])
  }
  function curtain(left:number,right:number,lo:number,hi:number,sill:number,colour:number){
    const count=Math.ceil(Math.abs(right-left)/.58)
    for(let j=0;j<count;j++){
      const l=left+(right-left)*j/count,r=left+(right-left)*(j+1)/count
      const t=.56+.25*Math.cos(l*4.3)
      const along=(f:number)=>l+(r-l)*f
      const pt=(u:number,h:number)=>at(u,h,sill+depth(u))
      facade.quad(pt(l,lo),pt(r,lo),pt(r,hi),pt(l,hi),0xffffff,[t*.47,t*.55,t+.56,t+.52])
      panel(along(.07),along(.089),lo+.03,hi-.18,sill+.018,colour,.24,.63)
      panel(l,along(.063),lo,hi,sill+.025,0x1e252e)
      for(const h of [lo+.21,hi-.45])panel(l,r,h,h+.038,sill+.022,0x242729)
    }
  }
  const left=round?-2.36:-5.61,right=round?5.4:3.26
  curtain(left,right,2.97,6.12,.018,0x668eb0)
  for(const k of [-1,1]){
    const l=k*(w+.07),r=k<0?left:right
    curtain(l,r,-.12,2.38,.006,0x50767e)
    const n=Math.ceil(Math.abs(l-r)/.41)
    for(let i=0;i<n;i++){
      const a=l+(r-l)*i/n,b=l+(r-l)*(i+1)/n
      panel(a,b,2.35,3.02,.049,0x24272b)
      panel(a,b,2.425,2.693,.079,0xf5f2ee)
      panel(a,b,2.693,2.96,.079,0xd4321f)
    }
    for(let i=0;i<12;i++){
      const angle=Math.PI*i/6
      const p=(t:number,h:number):Point=>at(k*(w+.13)+.144*Math.sin(t),h,post+.144*Math.cos(t))
      const glow=.36+Math.sin(angle*1.5+.7)**4
      q.quad(p(angle,0),p(angle+Math.PI/6,0),p(angle+Math.PI/6,2.41),p(angle,2.41),0xa2a19b,[glow*.76,glow,glow*1.17,glow])
    }
    const a=k*(w-.049),b=k*(w-.011)
    q.quad(at(a,.023,.097),at(b,.023,post+.092),at(b,2.33,post+.092),at(a,2.33,.097),0x5b7276,[.2,.43,.75,.93])
    for(const h of [.031,1.027,2.277])q.quad(at(a,h,.053),at(b,h,post+.107),at(b,h+.064,post+.107),at(a,h+.064,.053),0x272d30)
    q.quad(at(a,.804,post-.04),at(a,.804,post+.017),at(a,1.322,post+.017),at(a,1.322,post-.04),0xd6d2c8)
    const edge=k*(w-.027)
    const base=at(edge,.07,.22)
    q.box(base[0],base[1],base[2],.062,2.29,.062,0x333333)
    for(let m=0;m<8;m++){
      const v=.96+m*.094
      q.quad(at(edge,v,.256),at(edge,v,.36),at(edge,v+.026,.36),at(edge,v+.026,.256),steel)
    }
    q.quad(at(edge,.015,.32),at(k*w,.015,-.22),at(k*w,2.32,-.22),at(edge,2.32,.32),0xafbabd,[.39,.51,1.07,.83])
  }
  const corner=round?left:right,dir=round?1:-1
  const turn=(d:number,h:number):Point=>round?[197.45-.05*d,y+h,-1271.54-d]:[215.225-.051*d,y+h,-1270.16-d]
  q.quad(turn(0,-.17),at(corner,-.17,depth(corner)),at(corner,6,depth(corner)),turn(0,6),0x21292e)
  for(let i=0;i<9;i++){
    const a=i*.68,b=(i+1)*.68
    facade.quad(turn(a,-.135),turn(b,-.135),turn(b,6.12),turn(a,6.12),0xffffff,[.23,.33,.84,1])
    for(const y of [.09,1.91,2.35,2.984,4.89]){
      const p=(d:number,h:number):Point=>{
        const [u,v,w]=turn(d,h)
        return [u+.024*dir,v,w]
      }
      q.quad(p(a,y),p(b,y),p(b,y+.064),p(a,y+.064),0x27323a)
    }
    const [x0,y0,z0]=turn(a,-.14)
    q.box(x0,y0,z0,.063,6.16,.061,0x232629)
  }
  q.quad(at(-w-.138,2.36,.018),at(w+.138,2.36,.018),at(w+.138,2.36,.156),at(-w-.138,2.36,.156),0x4d4a47)
  for(const h of [0,.28,.62]){
    const u=h===0?1.04:.051,t=h===0?.011:.019
    q.quad(at(-w,t,h),at(w,t,h),at(w,t,h+u),at(-w,t,h+u),h===0?0x757675:steel)
  }
  for(let i=0;i<22;i++){
    const d=i*.048
    q.quad(at(-w+.05,.017,d),at(w-.05,.017,d),at(w-.05,.017,d+.024),at(-w+.05,.017,d+.024),0x424443)
  }
  return {point:at(0,0,head-.127),outward,half:w+.09,bottom:2.41,height:.53,
    top:letter,bottomLine:'',kind:'street' as const}
}
