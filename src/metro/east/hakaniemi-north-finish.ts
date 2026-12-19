import {ClampToEdgeWrapping,Float32BufferAttribute,Mesh,type Group} from 'three'
import type {concourseSigns} from '../access/concourse-signs.js'
import {paint} from '../stations/finishes.js'
import {clockHands} from './kurvi-bank.js'
import {hakaniemiNorthCrossHall as crossHall,hakaniemiNorthHall as hall,northWindow,type hakaniemiNorthFlightFit} from './hakaniemi-north-fit.js'
import {hakaniemiWindows,kioskSign} from './hakaniemi-market-finish.js'
import {exitBoard,hallStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import {Batch,type Point} from '../stations/frame.js'

type XY=readonly [number,number]
const rust=0x8c604b,steel=0x99a0a2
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
  g.fillStyle='#e2dacb';g.fillRect(0,0,512,512)
  for(let i=0;i<18200;i++){
    const a=91+Math.floor(rand()*137),x=rand()*512,y=rand()*512
    g.fillStyle='rgba('+a+','+(a+1)+','+a+','+(rand()*.31+.14)+')'
    g.fillRect(x,y,rand()*2.56+.34,rand()*2.03+.43)
  }
  const sheen=g.createLinearGradient(0,0,512,0)
  for(const [x,a] of [[0,0],[.26,.04],[.36,.21],[.41,.03],[.63,0],[.68,.17],[.72,.03],[1,0]])
    sheen.addColorStop(x,'rgba(250,248,255,'+a+')')
  g.fillStyle=sheen;g.fillRect(0,0,512,512)
  g.fillStyle='rgba(102,88,66,.45)'
  for(let i=0;i<4;i++){
    g.fillRect(i*128,0,1.39,512)
    g.fillRect(0,i*128,512,1.39)
  }
}
const diffuser:Paint=g=>{
  g.fillStyle='#fffef9';g.fillRect(0,0,512,512)
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    g.save()
    g.translate(i*64+32,j*64+32)
    g.scale(2,2)
    g.rotate((i%2-j%2)*Math.PI/2)
    for(let k=0;k<4;k++){
      g.rotate(Math.PI/2)
      g.fillStyle=(j+i+k)%3?'#666564':'#a7a5a1'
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
  const slab=new Batch(p=>p,stone),roof=new Batch(p=>p,light),metal=new Batch(p=>p),glass=new Batch(p=>p)
  return {
    slab,roof,metal,facade,windows,glass,
    finish(group:Group){
      const cleanup=[slab,roof,metal,facade,windows,glass].map((b,i)=>{
        const dispose=b.finish(group,b===glass?.23:1),mesh=group.children.at(-1),tex=i===0?stone:i===1?light:undefined
        if(mesh instanceof Mesh&&tex){
          const p=mesh.geometry.getAttribute('position'),uv=new Float32Array(p.count*2),scale=i===0?.71:1.04
          for(let j=0;j<p.count;j++){
            uv[j*2]=p.getX(j)*scale;uv[j*2+1]=p.getZ(j)*scale
            if(i===0){
              const c=mesh.geometry.getAttribute('color')
              const z=p.getZ(j),y=p.getY(j)
              const shade=y<0?.55+.13*Math.cos(p.getX(j)*1.5)**2:.58+.42*Math.exp(-((z+1286.7)**2)/17)
              c.setXYZ(j,shade,y<0?shade*1.04:shade,y<0?shade*1.17:shade)
            }else{
              const x=p.getX(j),z=p.getZ(j)
              const pool=.71+.53*Math.cos(1.34*x)**2*Math.cos(1.28*z)**2
              mesh.geometry.getAttribute('color').setXYZ(j,pool,pool*.987,pool*.989)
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
  const quad=(lo:number,hi:number,bot:number,top:number,depth:number,c:number,
              tone=[1,1,1,1])=>q.quad(t(lo,bot,depth),t(hi,bot,depth),t(hi,top,depth),t(lo,top,depth),c,tone)
  const band=high?.067:.11,n=Math.max(1,Math.ceil(d/band))
  for(let i=0;i<n;i++){
    const lo=i/n,hi=(i+.32)/n
    quad(lo,hi,2.82,3.70,.034,rust,[.72,.89,1.11,1.03])
  }
  quad(0,1,3.664,3.723,.045,0x19191c)
  quad(0,1,2.833,2.871,.055,0x2d2627)
  if(lyyraWindow(index))return
  if(index===10||index===12){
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

export const lyyraWindow=(i:number)=>i===0||i===1||i===3

export function lyyraShops({metal:q,glass}:ReturnType<typeof northFinish>,y:number,high:boolean){
  const rand=seed(704),frame=0x292c30
  for(const [i,a] of hall.entries()){
    if(!lyyraWindow(i))continue
    const b=hall[i+1],len=Math.hypot(b[0]-a[0],b[1]-a[1])
    const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,count=Math.round(len/1.09)
    const kiosk=i===3
    const p=(u:number,h:number,depth:number):Point=>{
      // The end window and its display case must clear the terrain seam at x=192.
      const d=i===0&&depth<0?depth*.2:depth
      return [a[0]+u*dx-d*dz,y+h,a[1]+u*dz+d*dx]
    }
    const pane=(l:number,r:number,h:number,v:number,d:number,color:number,light=[1,1,1,1],batch=q)=>
      batch.quad(p(l,h,d),p(r,h,d),p(r,v,d),p(l,v,d),color,light)
    pane(0,len,0,2.52,-1.62,0x444645,[.46,.32,.82,.59])
    for(const h of [0,2.47])q.quad(p(0,h,0),p(len,h,0),p(len,h,-1.62),p(0,h,-1.62),0x6a6259)
    for(const x of [0,len])q.quad(p(x,0,0),p(x,2.48,0),p(x,2.48,-1.62),p(x,0,-1.62),frame)
    for(let k=0;k<count;k++){
      const left=k*len/count,right=(k+1)*len/count,centre=Math.floor(count/2),door=k===centre||k===centre-1
      const shelf=door?-1.44:kiosk&&k===1?-.82:-.51
      pane(left+.034,right-.034,.1,2.15,shelf-.023,0x24262b,[.23,.37,.77,.81])
      pane(left,right,1.951,2.013,-.67,0xeff4e8)
      if(!door){
        pane(left+.041,left+.066,.226,2.006,shelf+.02,0xfffcf4)
        pane(right-.046,right-.02,.226,2.006,shelf+.02,0xfffcf4)
      }
      for(let j=0;j<(door?2:5);j++){
        const h=.29+j*.336,n=high?8:4
        const goods=[0xc9a233,0x9ca49a,0xd35838,0xc0b898,0x8bac6e,0x426b91,0x78442c,0x583f52]
        for(let l=0;l<n;l++){
          const x=left+(right-left)*l/n,v=left+(right-left)*(l+1)/n
          const c=goods[Math.floor(rand()*goods.length)]
          pane(x+.008,v-.009,h,h+.176+.11*rand(),shelf,c,[.62,.59,1.31,1.07])
          if(high){
            pane(x+.014,v-.017,h+.075,h+.115,shelf+.006,0xd9d6c3)
            if(l%2)pane(x+.036,v-.022,h+.135,h+.162,shelf+.012,0x252326)
          }
        }
        pane(left,right,h-.05,h,shelf+.09,0xa3a59f)
        if(high)for(let l=0;l<3;l++){
          const x=left+.07+l*.3
          pane(x,x+.135,h-.042,h-.008,shelf+.094,l===1?0xf9dd67:0xfffef3)
        }
      }
      pane(left+.04,right-.04,2.15,2.23,-.83,0xffffec)
      pane(left,right,0,2.46,.013,0x5790a0,[.18,.24,.71,.24],glass)
      pane(left+.06,right-.08,1.84,1.877,.026,0xecfff7,[.16,.33,.74,.58],glass)
      pane(left,left+.056,0,2.48,.041,frame)
      pane(left+.01,left+.024,.08,2.43,.044,steel)
      pane(left,right,.008,.117,.037,frame)
      pane(left,right,2.28,2.48,.044,frame)
      pane(left,right,2.433,2.478,.055,steel)
      pane(left,right,.087,.107,.049,0xbcbeba)
      if(kiosk){
        pane(left,right,2.034,2.414,.056,0xecc012,[.92,.8,1.29,1.37])
        pane(left,right,2.036,2.062,.062,0xffed96)
        if(!door){
          pane(left,right,.115,.314,.052,0x065da7)
          pane(left+.015,right-.02,.114,.137,.057,0x133871)
        }
      }
      for(const [h,c] of [[1.702,0xe35147],[1.637,0xe9f3ff],[1.57,0x376fbc]]){
        pane(left+.04,right-.03,h,h+.061,.059,c,[.71,.19,.53,.88],glass)
      }
      if(door){
        pane(left+.17,right-.17,1.15,1.71,-1.34,frame)
        pane(left+.206,right-.21,1.17,1.68,-1.33,k===centre?0xd4bb59:0xad594c)
        const x=k===centre?left+.145:right-.134
        pane(x,x+.044,.45,1.81,.079,steel)
        for(let j=0;j<9;j++)pane(left+.087+j*.103,left+.123+j*.103,1.25,1.288,.057,0xf5ebde)
      }else if(kiosk&&(k===2||k===count-2)){
        pane(left+.162,right-.162,.51,1.77,.062,frame)
        pane(left+.193,right-.193,.54,1.74,.067,k===2?0xa9dcee:0xebcd5f,[.6,.72,1.18,1.12])
        for(let l=0;l<3;l++)pane(left+.25,right-.26-l*.063,1.514-l*.089,1.57-l*.089,.071,0x0c3673)
        pane(left+.28,right-.26,.676,1.08,.071,0xfbefe2)
        pane(left+.34,right-.31,.715,1.04,.073,k===2?0x8e5734:0xd54b2b)
      }
    }
    if(kiosk){
      const x=201.48,z=-1290.19
      q.box(x,y+.01,z,.44,.066,.32,frame)
      for(const d of [-.219,.219])q.box(x+d,y+.06,z,.022,1.34,.026,steel)
      for(let j=0;j<4;j++){
        const h=y+.117+j*.316
        q.box(x,h,z,.483,.044,.34,steel)
        for(let u=0;u<3;u++){
          const m=x-.155+u*.155
          q.box(m,h+.043,z,.14,.208,.22,[0xede7df,0xb64c3c,0x9ca6a3,0xcdab4d][(j+u)%4])
          q.box(m,h+.161,z+.117,.131,.044,.015,0x263346)
        }
      }
    }
    const l=.04,r=len-.04
    glass.quad(p(l,.003,.032),p(r,.003,.032),p(r,.003,.88),p(l,.003,.88),0xb5a38c,[.08,.12,1.12,1.13])
  }
}

export function lyyraClocks(group:Group,q:Batch,y:number){
  const clocks=[202.31,208.83].flatMap(x=>{
    const z=-1283.63
    q.box(x,y+2.971,z,.027,.79,.027,steel)
    return [-1,1].map(side=>{
      const clock=clockHands({x,y:y-.179,z:z+side*.099,bearing:side===1?0:Math.PI})
      group.add(clock.hands)
      const p=(a:number,r:number,d=.08):Point=>[x+Math.sin(a)*r,y+2.701+Math.cos(a)*r,z+side*d]
      for(let k=0;k<60;k++){
        const a=k*Math.PI/30,b=(k+1)*Math.PI/30
        q.quad(p(a,.277),p(b,.277),p(b,.277,0),p(a,.277,0),steel)
        q.quad(p(a,.277),p(b,.277),p(b,.255),p(a,.255),0x3e4246)
        q.quad(p(a,.255),p(b,.255),p(0,0),p(0,0),0xfbfbf5)
        const r=k%5?.226:.196,w=k%5?.018:.059
        q.quad(p(a,.25,.083),p(a+w,.25,.083),p(a+w,r,.083),p(a,r,.083),0x222833)
      }
      return clock
    })
  })
  return {update(time:number){for(const c of clocks)c.update(time)},dispose(){for(const c of clocks)c.dispose()}}
}

export function bankSoffit(q:Batch,roof:Batch,fit:ReturnType<typeof hakaniemiNorthFlightFit>,d:number,
                           end:number,clearance:number,high:boolean){
  const crown=fit.level(0)+3.704,base=fit.level(end)+clearance,r=1.27
  const top=(s:number)=>crown-.098*s
  const p=(s:number,w:number,y:number):Point=>{
    const [x,,z]=fit.frame(s,w)
    return [x,y,z]
  }
  roof.quad(p(0,-d,crown),p(end,-d,top(end)),p(end,d,top(end)),p(0,d,crown),0xfffcf5)
  function lining(length:number,wall:(s:number,h:number,inset:number)=>Point){
    const n=Math.ceil(length/(high?.066:.136))
    for(let k=0;k<n;k++){
      const a=length*k/n,b=length*(k+1)/n,c=a+(b-a)*.49
      const dim=.52+.36*Math.cos(a*.49)**2
      q.quad(wall(a,0,0),wall(b,0,0),wall(b,1,0),wall(a,1,0),0x352522)
      q.quad(wall(a,0,.022),wall(c,0,.022),wall(c,1,.022),wall(a,1,.022),0xaa6444,[.38,.49,dim*1.14,dim])
    }
  }
  for(const side of [-1,1]){
    lining(end,(s,h,inset)=>p(s,side*(d-inset),fit.level(s)+(top(s)-fit.level(s))*h))
    const w=side*(d-.27)
    q.quad(p(0,w,crown-.011),p(end,w,top(end)-.011),p(end,side*d,top(end)-.011),p(0,side*d,crown-.011),0x242226)
    for(let i=0;i<7;i++){
      const s=.45+i*1.04
      const [x,,z]=p(s,side*(d-.40),0)
      q.box(x,top(s)-.142,z,.158,.17,.15,0x262524)
      q.box(x,top(s)-.15,z,.106,.019,.106,0xfff7dc)
    }
    lining(Math.PI*r/2,(s,h,inset)=>{
      const u=end-r+(r-inset)*Math.sin(s/r)
      return p(u,side*(d-r+(r-inset)*Math.cos(s/r)),base+h*(top(u)-base))
    })
  }
  lining((d-r)*2,(s,h,inset)=>p(end-inset,s-d+r,base+h*(top(end-inset)-base)))
}

interface Panel {
  point:Point
  outward:number
  half:number
  bottom:number
  height:number
  top:string
  bottomLine:string
  direction?:'left'|'straight'
  curve?:(u:number)=>number
  kind?:'metro'|'lift'|'shop'|'platform'|'hall'|'street'|'cab'|'junction'|'directory'
}
export function northPanels(group:Group,from:readonly Panel[]){
  if(typeof document==='undefined')return ()=>{}
  const count=from.length,atlas=paint(1024,144*count,g=>{
    for(const [i,p] of from.entries()){
      const y=(count-i-1)*144
      if(p.kind==='directory'){
        g.save();g.translate(0,y);g.scale(4,1)
        g.fillStyle='#146190';g.fillRect(0,0,256,144)
        g.textBaseline='middle';g.textAlign='center'
        g.fillStyle='white';g.font='bold 15px Arial';g.fillText('Hakaniemi   Hagnäs',128,16)
        for(const [x,letter,fi,sv] of [[6,'A','Toinen linja','Andra linjen'],[131,'B','Porthaninkatu','Porthansgatan']] as const){
          g.fillStyle='#faf9f2';g.fillRect(x,31,119,107)
          g.fillStyle='#007ac9';g.fillRect(x+23,42,35,35)
          g.fillStyle='white';g.font='bold 27px Arial';g.fillText(letter,x+40,61)
          signSymbol(g,letter==='A'?'escalator':'lift',x+61,42,35)
          g.fillStyle='#222526';g.font='bold 14px Arial';g.fillText(fi,x+59,96)
          g.font='13px Arial';g.fillText(sv,x+59,115)
        }
        g.restore()
        continue
      }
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
          const k=p.top==='A'?'escalator':'access'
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
        const a=p.direction==='straight'?'↑':'←'
        exitBoard(g,y,144,['A','Toinen linja','Andra linjen'],a,0,512,84)
        exitBoard(g,y,144,['B','Porthaninkatu','Porthansgatan'],a,512,512,84)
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
      if(p.top==='R-kioski'){
        kioskSign(g,y)
        continue
      }
      const shop=p.kind==='shop'
      g.fillStyle=shop?'#172f53':'#006eaa'
      g.fillRect(0,y,1024,144)
      g.textBaseline='middle'
      g.textAlign='center'
      if(shop){
        g.fillStyle='#ed7323';g.fillRect(0,y,1024,9)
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
    const at=(u:number,h:number):Point=>{
      const w=(1-2*u)*p.half,d=.138+(p.curve?.(w)??0)
      return [x+w*c+s*d,y+p.bottom+h,z+w*s-c*d]
    }
    const n=p.curve?14:1
    for(let k=0;k<n;k++){
      const l=k/n,r=(k+1)/n
      b.quad(at(l,0),at(r,0),at(r,p.height),at(l,p.height),0xffffff,undefined,r,.984/count,(i+.008)/count,l)
    }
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
    box(x,y+3.603,z,.189,.111,.16,0x1e1e21)
    box(x,y+3.575,z,.095,.071,.095,graphite)
    box(x,y+3.569,z,.074,.016,.074,0xfffcf4)
  }
  for(const x of [197.15,211.45,218.15]){
    stripe(x,-1286.35,.26,.26,0x626264)
    for(let j=0;j<6;j++)stripe(x-.101+j*.04,-1286.35,.014,.238,0x292a2a,.011)
  }
  stripe(mid,-1285.54,.29,8.74,0x403f42)
  stripe(207.185,-1287.8,25.99,.26,0x403e40,.009)
  stripe(194.19,-1287.16,.26,1.52,0x403e40,.009)
  stripe(216.51,-1286.76,.26,2.26,0x403e40,.009)
  stripe(mid,-1284.43,6.12,.084,0xd39841,.012)
  stripe(mid,-1283.72,6.48,.31,0x747477,.011)
  for(let i=0;i<7;i++)stripe(mid,-1283.85+.043*i,6.32,.014,0x36383a,.015)
  for(const x of [194.19,mid,216.51,220.18]){
    stripe(x,-1287.8,.61,.53,graphite,.014)
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)
      stripe(x+.079*i,-1287.8+.068*j,.029,.028,0xbcbab1,.017)
  }
  for(const offset of [-3.02,-1.22,1.22,3.02]){
    const x=mid+offset
    for(const z of [-1285.65,-1283.59]){
      box(x,y,z,.135,.041,.135,graphite)
      box(x,y+.04,z,.064,.98,.064,steel)
      box(x,y+1,z,.077,.038,.077,0xe6e1d7)
    }
    box(x,y+.55,-1284.62,.038,.35,2.01,blue)
    box(x,y+.98,-1284.62,.042,.044,2.04,steel)
    for(const t of [-1,1]){
      const at=(u:number,h:number):Point=>[x+t*.021,y+h,-1284.62+t*u]
      const line=(u:number,w:number,h:number,v:number,c:number)=>
        q.quad(at(u,h),at(u+w,h),at(u+w,h+v),at(u,h+v),c)
      line(-.933,.123,.674,.175,0xf5fbfe)
      line(-.905,.066,.693,.073,blue)
      for(let j=0;j<3;j++)line(-.738,1.32-.18*j,.812-.074*j,.021,0xbdd9ea)
    }
    if(Math.abs(offset)>2)continue
    stripe(x,-1286.11,.81,.38,0x505664)
    box(x,y+.95,-1285.66,.176,.32,.153,graphite)
    box(x,y+1.12,-1285.739,.138,.103,.012,blue)
    box(x,y+1.133,-1285.749,.116,.077,.016,0x0c3158)
    box(x,y+1.024,-1285.742,.074,.071,.011,0x98b2bd)
    box(x,y+1.03,-1285.75,.052,.054,.008,0x101d24)
    box(x,y+1.147,-1285.761,.072,.013,.01,0x7affba)
    box(x,y+1.24,-1285.66,.163,.029,.152,0x1eaeed)
    box(x,y,-1281.27,.077,1.54,.062,steel)
    box(x,y+1.36,-1281.313,.054,.065,.028,offset<0?0xff4034:0x28ffa5)
  }
}

export function crossGallery(q:Batch,y:number,signs:ReturnType<typeof concourseSigns>){
  const box=q.box.bind(q),[[west,lip],start,[east,north],[,south]]=crossHall,centre=(north+south)/2
  const navy=0x20345b,slate=0x343338,cream=0xfff9ef
  const wall=(a:XY,b:XY)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),n=Math.ceil(length/.84)
    const p=(u:number,h:number,inset=0):Point=>[a[0]+dx*u-dz*inset/length,y+h,a[1]+dz*u+dx*inset/length]
    const strip=(x:number,v:number,h:number,k:number,tint:number,gain=1)=>
      q.quad(p(x,h),p(v,h),p(v,k),p(x,k),tint,[.51,.59,gain,gain*.95])
    strip(0,1,0,3.22,slate)
    for(let i=0;i<n;i++){
      const left=i/n,right=(i+.988)/n,glow=.78+.32*Math.cos(i*1.41)**2
      const panel=(h:number,k:number,col:number,l=glow)=>
        q.quad(p(left,h,.01),p(right,h,.01),p(right,k,.01),p(left,k,.01),col,[.56*l,.68*l,l,l])
      panel(0,.26,0x948b82)
      panel(.26,2.25,navy)
      panel(2.25,2.46,cream,1.56)
      panel(2.46,2.68,0xce2418,1.46)
      panel(2.68,3.22,navy,.58)
    }
  }
  wall(start,[217.95,north])
  wall([east,north],[east,south])
  wall([east,south],[228.08,south])
  wall([217.95,south],[west,south])
  wall([west,south],[west,lip])
  box(207.31,y+3.18,-1241.31,7.31,1.29,.34,slate)
  for(const z of [north,south]){
    const a=217.93,b=z===north?east:224.51,mid=(a+b)/2
    box(mid,y-.015,z,b-a,.312,.126,0x736c6c)
    const count=Math.ceil((b-a)/1.34)
    for(let i=0;i<=count;i++)box(a+(b-a)*i/count,y+.28,z,.042,.76,.049,steel)
    box(mid,y+1,z,b-a,.051,.056,0xe2dfd8)
    box(mid,y+.31,z,b-a,.043,.052,0xbebebb)
    box(mid,y+3.13,z,b-a,.101,.21,slate)
  }
  for(const x of [213.34,214.31,215.05,216.02])box(x,y,south-.107,.073,1.15,.082,steel)
  for(const z of [north+.053,south-.053]){
    box(211.68,y+1.02,z,1.22,.048,.075,steel)
    box(217.36,y+1.02,z,1.14,.048,.075,steel)
    box(217.37,y+.582,z,.345,.455,.198,0x75797a)
    box(217.37,y+1.041,z,.361,.056,.223,slate)
  }
  signs.face([214.36,south-.035],[0,1],y+2.25,4.52,.43,'platform')
  signs.face([214.36,north+.035],[0,-1],y+2.25,4.52,.43,'platform')
  signs.face([229.302,centre],[1,0],y+2.25,4.52,.43,'platform')
  for(const z of [centre-1.68,centre+1.68]){
    box(229.31,y+.07,z,.087,2.09,1.08,0x141d2a)
    box(229.263,y+.16,z,.014,1.91,.944,0x202c42)
    box(229.23,y+1.03,z-.35,.05,.052,.17,steel)
  }
  for(const x of [212.48,214.07,215.66]){
    box(x,y+.51,north+.049,1.44,1.49,.067,steel)
    box(x,y+.56,north+.088,1.34,1.39,.018,cream)
    signs.face([x,north+.113],[0,-1],y+1.72,1.33,.217,'name')
    for(let i=0;i<5;i++){
      const w=i===4?.65:1.04
      box(x-.52+w/2,y+1.46-i*.157,north+.11,w,.066,.012,i%2?steel:0x227ab0)
    }
  }
  box(216.52,y+3.175,centre,25.64,.04,7.91,0x282628)
  for(let i=0;i<77;i++)box(216.52,y+3.14,north+.06+i*.1025,25.64,.035,.068,0x978e81)
  for(let i=0;i<13;i++){
    const x=204.88+i*1.94
    for(const z of [centre-2.37,centre,centre+2.37]){
      box(x,y+3.112,z,1.83,.051,.34,slate)
      box(x,y+3.104,z,1.72,.012,.276,cream)
    }
  }
}

export function northGlazing(q:Batch,{facade,glass}:ReturnType<typeof northFinish>,door:{point:Point;outward:number;halfWidth:number;post:number},signs:ReturnType<typeof concourseSigns>,letter:'A'|'B'){
  const {point:[x,y,z],outward,halfWidth:w}=door,s=Math.sin(outward),c=Math.cos(outward)
  const at=(u:number,h:number,d:number):Point=>[x+u*c+d*s,y+h,z+u*s-d*c]
  const round=letter==='A'
  const curve=(u:number)=>-.144*Math.min(2.19,Math.abs(u))**2
  const depth=(u:number)=>round?.91+curve(u):.418+.028*Math.max(0,-u)
  const head=(u:number)=>round?.974+curve(u):.596,post=door.post
  const pole=at(-.63,3.59,round?1.32:1.14)
  const [u,h,v]=pole
  q.box(u,h-.258,v,.522,1.036,.522,0xcf211b)
  q.box(u,h-.335,v,.538,.081,.538,0x39393b)
  q.box(u,h-.403,v,.16,.069,.16,0x858579)
  q.box(u,h-.468,v,.113,.067,.113,0x252731)
  for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]])
    signs.face([u-.269*dx,v-.269*dz],[dx,dz],h+.236,.517,.518,'metro')
  for(const y of [3.49,4.19]){
    for(const u of [-.67,-.59]){
      q.quad(at(u,y,.33),at(u,y,1.05),at(u,y+.082,1.05),at(u,y+.082,.33),0x212329)
    }
    q.quad(at(-.67,y,.33),at(-.67,y,1.05),at(-.59,y,1.05),at(-.59,y,.33),0x23252a)
  }
  const [u0,,v0]=at(0,0,-.074)
  const plate=letter==='A'?['A','Toinen linja','Andra linjen','↑'] as const:['B','Porthaninkatu','Porthansgatan','↑'] as const
  signs.face([u0,v0],[s,-c],y+2.408,w*2-.033,.381,plate)
  q.quad(at(-w-.151,2.354,-.066),at(w+.151,2.354,-.066),at(w+.151,3,-.066),at(-w-.151,3,-.066),0x212529)
  const span=w+.151,n=round?14:1
  for(const m of [-span,span]){
    q.quad(at(m,2.354,-.066),at(m,2.354,head(m)),at(m,3,head(m)),at(m,3,-.066),0x35373a)
  }
  q.quad(at(-span,3,-.066),at(span,3,-.066),at(span,3.43,-.066),at(-span,3.43,-.066),0x8c8984,[.48,.63,1.19,.82])
  for(let i=0;i<n;i++){
    const a=span*(2*i/n-1),b=span*(2*(i+1)/n-1)
    const p=(u:number,h:number)=>at(u,h,head(u))
    q.quad(p(a,2.354),p(b,2.354),p(b,3),p(a,3),0x22262a)
    q.quad(at(a,2.353,-.066),at(b,2.353,-.066),p(b,2.353),p(a,2.353),steel,[.51,.64,.75,.93])
    q.quad(at(a,2.348,head(a)-.11),at(b,2.348,head(b)-.11),at(b,2.348,head(b)-.053),at(a,2.348,head(a)-.053),0xfffce9)
    q.quad(at(a,3,-.066),at(b,3,-.066),p(b,3),p(a,3),0x33363b)
  }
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
    if(round){
      const count=Math.ceil(Math.abs(l-r)/.115)
      for(let j=0;j<count;j++){
        const a=l+(r-l)*j/count,b=l+(r-l)*(j+1)/count
        const glow=(x:number)=>.35+.53*Math.cos(x*3.1)**2+.71*Math.cos(x*6.7)**10
        const place=(u:number,h:number)=>at(u,h,depth(u)+.016)
        if(Math.abs(a)<1.86){
          q.quad(place(a,-.117),place(b,-.117),place(b,2.367),place(a,2.367),0xaaa79c,[.56*glow(a),.56*glow(b),glow(b),glow(a)])
          panel(a,b,.012,.093,.028,0x42464a)
        }else{
          facade.quad(place(a,-.117),place(b,-.117),place(b,2.367),place(a,2.367),0x85969a,[.33,.36,1.32,1.28])
          if(j%7===0)panel(a,a+k*.023,-.117,2.37,.042,0x1d2126)
        }
      }
    }else curtain(l,r,-.12,2.38,.006,0x50767e)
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
    const a=k*w,b=k*(w+.048)
    glass.quad(at(a,.023,-.18),at(b,.023,post+.092),at(b,2.33,post+.092),at(a,2.33,-.18),0x5b7276,[.2,.43,.75,.93])
    for(const h of [.031,1.027,2.277])q.quad(at(a,h,-.18),at(b,h,post+.107),at(b,h+.064,post+.107),at(a,h+.064,-.18),0x272d30)
    const jamb=k*(w+.18)
    q.quad(at(a,0,0),at(jamb,0,0),at(jamb,2.35,0),at(a,2.35,0),steel,[.51,.44,.84,.93])
    q.quad(at(a,0,-.18),at(a,0,0),at(a,2.35,0),at(a,2.35,-.18),0x2d3539)
    q.quad(at(a,.804,post-.04),at(a,.804,post+.017),at(a,1.322,post+.017),at(a,1.322,post-.04),0xd6d2c8)
    const edge=k*(w+.017)
    const base=at(edge,.07,post+.091)
    q.box(base[0],base[1],base[2],.062,2.29,.062,0x333333)
    for(let m=0;m<8;m++){
      const v=.96+m*.094
      q.quad(at(edge,v,.256),at(edge,v,.36),at(edge,v+.026,.36),at(edge,v+.026,.256),steel)
    }
    q.quad(at(a,.013,.087),at(b,.013,post+.08),at(b,.09,post+.08),at(a,.09,.087),steel)
  }
  const corner=round?left:right,dir=round?1:-1
  const turn=(d:number,h:number):Point=>xz(northWindow(letter,round?Math.max(.32,d):d),y+h)
  q.quad(turn(0,-.17),at(corner,-.17,depth(corner)),at(corner,6,depth(corner)),turn(0,6),0x21292e)
  for(let i=0;i<9;i++){
    const a=i*.68,b=(i+1)*.68
    const window=i>=3&&i<6
    facade.quad(turn(a,window?2.35:-.135),turn(b,window?2.35:-.135),turn(b,6.12),turn(a,6.12),0xffffff,[.23,.33,.84,1])
    if(window){
      q.quad(turn(a,-.135),turn(b,-.135),turn(b,.45),turn(a,.45),steel,[.36,.41,.8,.91])
      glass.quad(turn(a,.45),turn(b,.45),turn(b,2.35),turn(a,2.35),0x6da5b3)
      const [x,t,z]=turn(a+.34,2.35)
      q.box(x-dir*.11,t,z,.32,round?1.09:.702,.697,0x414446)
      for(let j=0;j<8;j++){
        q.box(x-dir*.274,t+.024+j*.081,z,.012,.023,.69,0x282b2c)
      }
      q.box(x-dir*.265,t-.048,z,.011,.036,.697,0xfffcf7)
      for(const h of [.41,1.52,2.31]){
        const [u,t,v]=turn(a+.34,h)
        q.box(u,t,v,.133,.066,.70,steel)
        if(h===1.52)q.box(u-.046*dir,t-.012,v,.046,.017,.70,0xfffcf4)
      }
    }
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
  return {point:at(0,0,head(0)-.127),outward,half:w+.09,bottom:2.41,height:.53,curve:round?curve:undefined,
    top:letter,bottomLine:'',kind:'street' as const}
}
