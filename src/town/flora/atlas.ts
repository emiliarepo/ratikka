import type {TreeModel} from './trees.js'
import {random} from '../../core/random.js'
// Original procedural drawings. Coordinates within each atlas cell are in pixels.
import { SRGBColorSpace } from 'three'
import {initialLevel} from '../../render/levels.js'
import {drawnPicture} from '../../render/drawn.js'

const size = 512
export type Season='summer'|'autumn'|'spring'|'winter'
const palettes:Record<Season,readonly string[]> = {
  summer: ['5b854c','4b773f','487565','365e57','63865a','91a565'],
  autumn: ['d4a543','bc782e','49683f','38573d','867537','bb984d'],
  spring: ['a6bc55','92b847','527447','406547','89a840','8fb64f'],
  winter: ['988067','8c755c','506851','405b50','836849','ac9674']
}

function line(c:CanvasRenderingContext2D,x:number,y:number,u:number,v:number,w:number,color:string|CanvasGradient) {
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}

/** A bare twig that forks again and again, each time finer. Birch twigs hang. */
function twig(c:CanvasRenderingContext2D,x:number,y:number,angle:number,l:number,w:number,order:number,hang:boolean,r:()=>number) {
  let forks=order?3+Math.floor(r()*2):0
  for(let i=0;i<4;i++) {
    const u=x+Math.sin(angle)*l*.25,v=y-Math.cos(angle)*l*.25
    line(c,x,y,u,v,Math.max(1.5,w*(1-i*.12)),order>1?'#514d4b':'#676765')
    x=u
    y=v
    // Turn towards the ground on a birch and towards the light elsewhere.
    angle+=(r()-.5)*.42+(hang?.2*Math.sin(angle)*(order<2?1.5:.5):-.1*Math.sin(angle))
    if(forks&&i<3||forks>1) {
      forks--
      twig(c,x,y,angle+(forks%2?1:-1)*(.42+r()*.5),l*(.5+r()*.2),w*.58,order-1,hang,r)
    }
  }
  if(forks>0)twig(c,x,y,angle,l*.5,w*.55,order-1,hang,r)
}

function spray(c:CanvasRenderingContext2D,id:number,season:Season,r:()=>number,fine:boolean) {
  const needles = id===2 || id===3
  const base = parseInt(palettes[season][id],16)
  const bare = season==='winter' && !needles
  // High shoots can exceed twice the base colour. Keep green from
  // clipping before red when painting the leaves and their distant views.
  const peak=season==='summer'&&id<2?255/(base>>8&255):Infinity
  const tint = (k:number) => 'rgb('+[base>>16,base>>8&255,base&255].map(n=>Math.round(n*Math.min(k,peak))).join(',')+')'
  c.lineCap='round'
  // Winter shrubs use solid forks. Thin painted tips break into dots as the
  // card turns away from the viewer, leaving the snow suspended in the air.
  if(bare&&id===4)return
  if(bare) {
    for(let i=0;i<5;i++)twig(c,256,256,i*1.26+(r()-.5)*.6,150+r()*60,4,2,id===0,r)
    return
  }
  if(!needles) {
    // Keep a dense middle for the smallest mips, with gaps between the outer tufts.
    const birch=id===0
    function oval(x:number,y:number,w:number,h:number,a:number,color:string) {
      c.beginPath()
      c.ellipse(x,y,w,h,a,0,Math.PI*2)
      c.fillStyle=color
      c.fill()
    }
    /** Broad at the stalk and pointed at the tip, as birch and linden leaves are. */
    function leaf(x:number,y:number,w:number,h:number,a:number,color:string) {
      c.save()
      c.translate(x,y)
      c.rotate(a)
      c.beginPath()
      c.moveTo(0,h)
      c.bezierCurveTo(-w*.35,h*.45,-w*1.25,h*.1,-w*.85,-h*.5)
      c.quadraticCurveTo(-w*.45,-h*.95,0,-h*.7)
      c.quadraticCurveTo(w*.45,-h*.95,w*.85,-h*.5)
      c.bezierCurveTo(w*1.25,h*.1,w*.35,h*.45,0,h)
      c.fillStyle=color
      c.fill()
      c.restore()
    }
    if(fine&&id!==4){
      // A shoot has space on either side of its stem. Dense rows of
      // overlapping leaves fuse to one ribbon when the texture shrinks.
      const wood=birch?'#817a6a':'#5d503b'
      for(let i=0;i<9;i++){
        const angle=i*2.4+r()*.43,span=136+r()*83
        const dx=Math.cos(angle)*span*(birch?.76:1),dy=Math.sin(angle)*span
        let x=256,y=256
        const light=.76+r()*.39-dy*.001
        for(let j=1;j<=6;j++){
          const f=j/6,u=256+dx*f+Math.sin(j)*9,v=256+dy*f+(birch?48:-19)*f*f
          line(c,x,y,u,v,3.8-.49*j,wood)
          const side=(j%2?1:-1)*(.51+r()*.88)
          const a=angle+side,reach=(1.34-f)*66
          const endX=u+Math.cos(a)*reach,endY=v+Math.sin(a)*reach+(birch?23:-7)
          line(c,x,y,endX,endY,1.7,wood)
          const shade=light*(.67+r()*.65)
          for(let k=0;k<14;k++){
            const t=r(),lean=a+(k%2?1:-1)*(.42+r()*.96)
            const length=11+r()*22
            const px=x+(endX-x)*t+Math.cos(lean)*length
            const py=y+(endY-y)*t+Math.sin(lean)*length
            const l=4.2+r()*4.6
            leaf(px,py,l*(birch?.67:.84),l*1.14,lean+1.57,tint(shade*(.66+r()*.69+t*.19)))
          }
          x=u
          y=v
        }
      }
    }else if(id!==4) {
      // The centre of a folded spray sits on the end of a wooden branch. Leave
      // air between its forks, with pendulous birch shoots and rising linden tips.
      const count=birch?7:8
      const wood=birch?'#817a6a':'#5d503b'
      for(let i=0;i<count;i++){
        const a=i*2.4+r()*.6,reach=105+r()*95
        const dx=Math.sin(a)*reach*(birch?.73:1),dy=Math.cos(a)*reach
        const x=256+dx*.44,y=256+dy*.39-17
        line(c,256,256,x,y,4,wood)
        // Each shoot carries alternating leaves along the stem. Varying
        // their length and pitch leaves daylight between neighbouring tips.
        for(const side of [-1,1]){
          const u=256+dx*.83+side*29,v=256+dy*.72+(birch?31:-25)+side*16
          line(c,x,y,u,v,2.4,wood)
          const light=.69+r()*.45+(256-v)*.0011
          for(let shoot=0;shoot<7;shoot++){
            const t=.32+shoot*.11,ax=x+(u-x)*t,ay=y+(v-y)*t
            const angle=a+(shoot%2?1:-1)*(.46+r()*.93)
            const length=31+r()*42
            const bx=ax+Math.sin(angle)*length,by=ay+Math.cos(angle)*length*.72+(birch?34:-16)
            line(c,ax,ay,bx,by,1.55,wood)
            const n=11,shade=light*(.72+.54*r())
            for(let j=0;j<n;j++){
              const f=(j+.7)/n,lean=(j%2?1:-1)*(.51+r())+Math.atan2(ax-bx,by-ay)
              const l=4.7+r()*4.1
              const px=ax+(bx-ax)*f-Math.sin(lean)*l,py=ay+(by-ay)*f+Math.cos(lean)*l
              leaf(px,py,l*(birch?.65:.82),l*1.24,lean,tint(shade*(.71+r()*.54+f*.23)))
            }
          }
        }
      }
    } else {
      const lobes=[]
      for(let i=0;i<17;i++) {
        const a=i*2.4,d=165*Math.sqrt(i/17)
        const x=256+Math.sin(a)*d,y=256+Math.cos(a)*d
        const w=32+34*r(),h=w*(.65+r()*.45)
        lobes.push({x,y,w,h,light:1.22-y*.00116+r()*.21})
      }
      for(const {x,y,w,h,light} of lobes.sort((a,b)=>b.y-a.y)) {
        line(c,256,300,x,y,4,'#594935')
        const core=.44
        oval(x,y,w*core,h*core,0,tint(light*.87))
        for(let j=0;j<54;j++) {
          const a=j*2.4,d=Math.sqrt(r()),dy=Math.cos(a)*d
          const u=x+w*Math.sin(a)*d,v=y+h*dy
          const l=10+r()*11
          const angle=(r()-.5)*3
          const k=light*(.99-dy*.18+(r()-.5)*.24)
          oval(u,v,l*.59,l,angle,tint(k))
          if(j%3===0) oval(u+12,v-8,l*.43,l*.86,angle+.8,tint(k*1.14))
          if(j%4===0) oval(u-10,v+15,l*.47,l*.92,angle-.7,tint(k*.95))
        }
      }
    }
    if(season==='spring'&&id===1) {
      // Pale petals in loose clusters. Blossoming species tint them pink.
      for(let i=0;i<46;i++) {
        const a=i*2.4,d=140*Math.sqrt(r()),x=256+Math.sin(a)*d,y=256+Math.cos(a)*d*.9
        for(let j=0;j<5;j++) oval(x+Math.sin(j*1.3)*11,y+Math.cos(j*1.3)*9,9+r()*5,6+r()*4,j,'#fff4f2')
      }
    }
    return
  }
  // Needle fans.
  const tips:[x:number,y:number][]=[]
  for(let i=-4;i<=4;i++) {
    const x=256+i*(id===2?43:32)+r()*34-17, y=(id===2?99+i*i*3:44+i*i*12)+r()*80
    const sx=256,sy=424
    tips.push([x,y])
    line(c,sx,sy,x,y,3,tint(.76))
    for(let j=0;j<11;j++) {
      const t=.18+j*.074, a=sx+(x-sx)*t,b=sy+(y-sy)*t
      const u=a+(j%2?1:-1)*(26+r()*55),v=b-15-r()*43
      line(c,a,b,u,v,2,tint(.74))
      const light=.71+.58*t+r()*.28
      for(let k=0;k<19;k++) {
        const f=r(), angle=(k%2?1:-1)*(.35+r()*1.25)
        const px=a+(u-a)*f,py=b+(v-b)*f,l=13+r()*13
        line(c,px,py,px+Math.sin(angle)*l,py-Math.cos(angle)*l,2+r()*3,tint(light*(.76+r()*.46)))
      }
    }
  }
  if(season==='winter') {
    // Several tips support one drift. Overlap lobes in a single bank,
    // leaving a blue-grey underside and the lower needles in view.
    const banks=id===2?[[0,3],[3,7],[7,9]]:[[1,4],[4,8]]
    for(const [first,end] of banks){
      const start=tips[first][0],finish=tips[end-1][0]
      const y=Math.min(...tips.slice(first,end).map(t=>t[1]))+40
      const w=(finish-start)*.5+43,h=29+r()*22,x=(start+finish)*.5
      const snow=c.createLinearGradient(0,y-h,0,y+h)
      snow.addColorStop(0,'#ffffff')
      snow.addColorStop(.58,'#ecf3fa')
      snow.addColorStop(1,'#93abc1')
      c.fillStyle=snow
      c.beginPath()
      for(let j=-1;j<=1;j++){
        const a=x+j*w*.52,b=y+(j?1:-1)*h*(.12+r()*.37)
        c.moveTo(a+w*.58,b)
        c.ellipse(a,b,w*.58,h*(1-r()*.23),0,0,Math.PI*2)
      }
      c.fill()
    }
  }
}

function herbs(c:CanvasRenderingContext2D,id:number,season:Season,r:()=>number) {
  const dry=season==='winter'||season==='autumn'
  for(let i=0;i<43;i++) {
    const x=116+r()*280,dx=(r()-.5)*210,y=46+r()**.58*413
    c.fillStyle=dry?['#967345','#ba995f','#d3ba7d'][i%3]:['#607d32','#91a643','#baca68','#718937'][i%4]
    c.beginPath()
    c.moveTo(x,505)
    c.quadraticCurveTo(x+dx*.2,y+40,x+dx,y)
    c.quadraticCurveTo(x+dx*.2+4,y+50,x+6,505)
    c.fill()
    if(id===6 && i%4===0 && !dry) {
      for(let j=0;j<7;j++) {
        const a=j*6.283/7
        c.beginPath()
        c.ellipse(x+dx+Math.sin(a)*11,y+Math.cos(a)*11,5,10,-a,0,Math.PI*2)
        c.fillStyle=i%3?'#fff9e6':'#b99add'
        c.fill()
      }
      c.fillStyle='#ffbe25'
      c.fillRect(x+dx-5,y-5,10,10)
    }
  }
}

/** Paint the existing fine shoots in groups. At the scale of a street
 * tree, each leaf covers only one or two pixels of the portrait. */
function roadside(c:CanvasRenderingContext2D,sprays:HTMLCanvasElement,id:number,view:number,photo?:HTMLImageElement){
  const front=view%2===1,rotation=view-Number(front)
  const r=random(315+rotation*13+id),birch=id===0,maple=id===2,street=view>=2
  const bark=birch?'#84837e':'#56534a'
  const foot=street?260:birch?342:364
  const axis=(y:number)=>256+Math.sin(y*.022+rotation)*15*(1-y/498)
  c.lineCap='round'
  // End the leader inside the upper fork, below the loose terminal sprays.
  for(let y=498;y>118;y-=10){
    const w=(birch?9:15)*y/498+2,x=axis(y),u=axis(y-10)
    line(c,x,y,u,y-10,w,bark)
    if(birch)line(c,x-w*.26,y,u-w*.26,y-10,w*.26,'#bcbdba')
    if(birch&&r()<.63)line(c,x,y,x+w*.42,y-1,2,'#514c47')
  }
  if(!birch){
    // Crop a narrow strip from the same bark used on the full mesh.
    // Follow the taper with a continuous highlight instead of separate dashes.
    c.save()
    c.beginPath()
    for(const side of [-1,1])for(let i=0;i<=40;i++){
      const y=side<0?498-i*9.5:118+i*9.5
      c.lineTo(axis(y)+side*(1+7.5*y/498),y)
    }
    c.clip()
    if(photo)c.drawImage(photo,592+rotation*68,0,66,512,239,98,34,400)
    const light=c.createLinearGradient(247,0,265,0)
    light.addColorStop(0,'rgba(200,192,161,.55)')
    light.addColorStop(.58,'rgba(65,60,48,.06)')
    light.addColorStop(1,'rgba(32,29,25,.75)')
    c.fillStyle=light
    c.fillRect(230,98,52,400)
    c.restore()
  }
  // Draw all the wood before the first leaf. A few front boughs cross
  // the trunk, breaking the gap between the left and right leaders.
  const shoots=[]
  for(let i=0;i<10;i++){
    const side=i%2?1:-1,t=i/9
    const spread=i===9?16:i===3||i===6?38:94+r()*51
    const x=256+side*spread*(1-t*t*(maple?.23:.49))
    const y=foot-(foot-85)*t+(r()-.5)*43
    const low=Math.max(118,Math.min(foot+32,y+54+r()*55)),joint=axis(low)
    const elbow=joint+(x-joint)*(.18+r()*.37),rise=y+(low-y)*(.22+.46*r())
    const limb=birch?'#524e4b':bark
    const knee=joint+(elbow-joint)*.36,high=low+(rise-low)*.59
    line(c,joint,low,knee,high,6-3*t,limb)
    line(c,knee,high,elbow,rise,5-1.5*t,limb)
    line(c,elbow,rise,x,y,4,limb)
    const length=(birch?68:maple?90:82)*(.76+.31*r())
    for(let j=0;j<10;j++){
      const a=j*2.4+r()*.64,d=Math.sqrt(j/10)*length
      const u=x+Math.sin(a)*d*.74,v=y+Math.cos(a)*d*(street?.55:.73)
      // The half-size atlas and its first mip must both retain a stem
      // across the gaps between sprays, even on a diagonal.
      line(c,x,y,u,v,4,limb)
      shoots.push({u,v,w:(birch?65:maple?91:79)*(.65+.57*r()),a:a*.31})
    }
  }
  // Adjacent atlas cells hold the sheltered branches and the leading
  // sprays of the same tree. Only the rear cell carries the wood.
  if(front)c.clearRect(0,0,size,size)
  for(const [i,{u,v,w,a}] of shoots.entries()){
    if(front!==(i%10<4))continue
    c.save()
    c.translate(u,v)
    c.rotate(a)
    c.scale(1,birch?1.36:maple?.77:.91)
    c.drawImage(sprays,birch?0:512,0,512,512,-w/2,-w/2,w,w)
    c.restore()
  }
  if(!front){
    c.globalCompositeOperation='source-atop'
    const shade=c.createLinearGradient(0,40,0,foot+38)
    shade.addColorStop(0,'rgba(24,43,51,.12)')
    shade.addColorStop(.58,'rgba(17,34,41,.51)')
    shade.addColorStop(1,'rgba(16,28,37,.68)')
    c.fillStyle=shade
    c.fillRect(0,0,size,size)
  }
}

/** Turn both ends of each branch together with the sprays it carries. */
function turnCrown(tree:TreeModel,view:number):TreeModel{
  const angle=view*Math.PI/4,c=Math.cos(angle),s=Math.sin(angle)
  const turn=(p:TreeModel['cards'][number]['p'])=>{
    const x=p.x*c+p.z*s,z=p.z*c-p.x*s
    return p.clone().set(x,p.y,z)
  }
  return {
    width:tree.width,
    limbs:tree.limbs.map(([a,b,w,v,n])=>[turn(a),turn(b),w,v,n]),
    cards:tree.cards.map(q=>({...q,p:turn(q.p),yaw:q.yaw+angle})),
  }
}

/** A winter silhouette for each bearing. Split the leader at unequal
 * heights, then divide the boughs towards the light. The root stays put. */
function winterCrown(c:CanvasRenderingContext2D,kind:number,view:number){
  const r=random(817+kind*113+view*41),birch=kind===0,street=view>=2
  const lean=(r()-.5)*68,low=(street?277:352)+r()*34
  const wood=birch?'#aaa59a':'#403a37'
  c.lineCap='round'
  function limb(x:number,y:number,u:number,v:number,a:number,b:number,colour:string){
    // Round the top and shoulders into the gutter without cutting off
    // the outer twigs. Shared endpoints must move together.
    const inset=(v:number)=>v<142?19+123*Math.exp((v-142)/123):v
    const side=(v:number)=>v<256?inset(v):512-inset(512-v)
    x=side(x);u=side(u);y=inset(y);v=inset(v)
    const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1
    x-=dx*a*.42/len;y-=dy*a*.42/len
    const nx=-dy/len,ny=dx/len
    c.fillStyle=colour
    c.beginPath()
    c.moveTo(x-nx*a,y-ny*a)
    c.lineTo(x+nx*a,y+ny*a)
    c.lineTo(u+nx*b,v+ny*b)
    c.lineTo(u-nx*b,v-ny*b)
    c.fill()
    if(a>2&&Math.abs(dx)>.46*Math.abs(dy)&&r()<.83){
      const f=r()*.22,g=.67+r()*.3
      // Snow settles on the upper edge. Taper it into the bark at
      // both ends so a fork does not read as a row of white dashes.
      const mid=f+(g-f)*.43
      c.fillStyle='#dce6ee'
      c.beginPath()
      c.moveTo(x+dx*f,y+dy*f-a*.6)
      c.quadraticCurveTo(x+dx*mid,y+dy*mid-a*1.72,x+dx*g,y+dy*g-b*.7)
      c.quadraticCurveTo(x+dx*mid,y+dy*mid-a*.28,x+dx*f,y+dy*f-a*.6)
      c.fill()
    }
  }
  function fork(x:number,y:number,angle:number,length:number,radius:number,order:number){
    const turn=(r()-.5)*.49
    const colour=order>1?'#403b38':'#554e48'
    for(let i=0;i<3;i++){
      angle+=turn*.33+(r()-.5)*.29-Math.sin(angle)*(birch&&order<2?-.21:.12)
      const u=x+Math.sin(angle)*length/3,v=y-Math.cos(angle)*length/3
      const next=radius*(order?.81:.61)
      limb(x,y,u,v,radius,next,colour)
      if(order&&i===1){
        const side=r()<.5?-1:1
        fork(u,v,angle+side*(.42+r()*.7),length*(.45+r()*.29),Math.max(1.29,next*.69),order-1)
      }
      x=u;y=v;radius=next
    }
    if(!order)return
    fork(x,y,angle+(r()-.5)*.42,length*(.55+r()*.3),Math.max(1.42,radius*.92),order-1)
    if(r()<.73)fork(x,y,angle+(r()<.5?-1:1)*(.44+r()*.58),length*.58,Math.max(1.34,radius*.78),order-1)
  }
  let x=256,y=498,width=birch?8:11
  const shoulder=.72+r()*.45
  for(let i=0;i<13;i++){
    const t=i/12,v=low-(low-128)*t,u=256+lean*(1-v/498)+(r()-.5)*(i?17:5)
    const w=(birch?6:8)*(1-t*.79)
    limb(x,y,u,v,width,w,wood)
    if(birch)for(let k=0;k<5;k++){
      const f=r(),left=x+(u-x)*f,top=y+(v-y)*f
      line(c,left-w*.85,top,left+w*(r()-.25),top-.8,1+r()*2,'#514a44')
    }
    const sign=i%2?1:-1
    const reach=sign<0?shoulder:1.9-shoulder
    fork(u,v,sign*(.54+r()*.91)*(1-t*.48),(.69+r()*.42)*reach*(109-60*t*t),w*.63+1,3)
    x=u;y=v;width=w
  }
  fork(x,y,lean*.008,33,2.4,2)
}

function* draw(c:CanvasRenderingContext2D,canvas:HTMLCanvasElement,sprays:HTMLCanvasElement,models:readonly TreeModel[],season:Season,fine:boolean,barkPhoto?:HTMLImageElement) {
  for(let i=0;i<16;i++) {
    if(i)yield
    // The crowns are made of the sprays in the first two rows. They come from a copy, because a canvas that is drawn on
    // itself is copied whole for every single spray. That took an iPhone 15 seconds, longer than Safari puts up with.
    if(i===8){
      sprays.width=canvas.width
      sprays.height=canvas.height/2
      sprays.getContext('2d')?.drawImage(canvas,0,0)
    }
    c.save()
    c.translate(i%4*size,Math.floor(i/4)*size)
    c.beginPath()
    if(i>=8&&i<15)c.rect(0,0,size,size)
    else c.rect(14,14,484,484)
    c.clip()
    const r=random(752+i)
    if(i<5) spray(c,i,season,r,fine)
    else if(i<7){if(season!=='winter')herbs(c,i,season,r)}
    else if(i===7 || i===15) {
      const white=i===7
      c.fillStyle=white?'#e2e2d5':'#64635e'
      c.fillRect(0,0,size,size)
      // Split ridges follow the grain. The bright lip beside each
      // fissure also drives the relief sampled by the trunk material.
      for(let j=0;j<(white?640:1170);j++){
        let x=r()*size,y=r()*size
        const w=.6+4*r()**2,drift=r()-.5
        c.globalAlpha=.22+r()*(white?.7:.47)
        for(let k=0;k<6;k++){
          const u=x+(white?12*r():drift*4+r()*5-2.5),v=y+(white?r()*2-1:r()*17)
          line(c,x+w,y-1,u+w,v-1,w*.62,white?'#fffafa':'#b0a28b')
          line(c,x,y,u,v,w*(1-k*.13),white?'#332f2b':'#302b26')
          x=u
          y=v
        }
      }
      if(barkPhoto){
        c.globalAlpha=1
        c.drawImage(barkPhoto,white?0:512,0,512,512,14,14,484,404)
      }
      // The caps disappear with the snow, leaving just the bark.
      c.clearRect(0,size*.87,size,size*.13)
      if(season==='winter'){
        c.globalAlpha=1
        c.fillStyle='#e2eaf1'
        c.fillRect(0,size*.87,size,size*.13)
      }
    } else {
      // Grass is flat. Its empty rear slice has room for a maple projection,
      // so compact tiles need neither another texture nor another draw.
      // Three depth slices and a far view. The distant trees share the
      // latter square between four bearings, each with its own silhouette.
      const ordered=[...models[i-8].cards].sort((a,b)=>a.p.z-b.p.z)
      for(let slot=0,view=0;slot<4;){
        // Compact streets use one card. The three unused depth slices
        // in each of four cells hold a larger birch, lime and maple.
        if(initialLevel.compact&&i<12&&slot<3){
          c.save()
          c.translate(slot%2*256,Math.floor(slot/2)*256)
          c.scale(.5,.5)
          c.beginPath()
          c.rect(14,14,484,484)
          c.clip()
          if(season==='winter')winterCrown(c,slot,i-8)
          else roadside(c,sprays,slot,i-8,barkPhoto)
          c.restore()
          slot++
          yield
          continue
        }
        const maple=i===13&&slot===1,layer=maple?3:slot,cell=maple?9:i
        // The lower two broadleaf views show the actual street trees.
        // Their first boughs start much higher than those in the park.
        const views=layer===3&&cell<12?4:1
        const pruned=views===4&&view>=2&&cell<10
        const tree=models[pruned?(maple?14:cell+4):maple?7:i-8]
        const {limbs,cards,width}=view?turnCrown(tree,view):tree
        const shoots=maple||view?[...cards].sort((a,b)=>a.p.z-b.p.z):ordered
        c.save()
        c.translate(slot%2*256,Math.floor(slot/2)*256)
        if(views===4)c.translate(view%2*128,Math.floor(view/2)*128)
        const scale=views===4?.25:.5
        c.scale(scale,scale)
        c.beginPath()
        c.rect(14,14,484,484)
        c.clip()
        // The tall outer sprays used to hit the top edge of the atlas.
        // Arch their supporting branches and tips together, keeping the trunk fixed.
        const broad=cell===8||cell===9
        const X=(x:number)=>256+x*500/width
        const Y=(y:number,x=0)=>{
          const shoulder=broad?Math.max(0,y-.8)*(.06+1.5*(x/width)**2):0
          return 498-(y-shoulder)*484
        }
        // The far shape is darkest at its foot. A bare shrub stands there in full sight, so its wood is painted lighter towards the ground.
        const shrub=i===12&&season==='winter'
        let bark:string|CanvasGradient=i===8?'#f4f3e7':'#514e48'
        if(shrub){
          bark=c.createLinearGradient(0,Y(0),0,Y(.45))
          bark.addColorStop(0,'#626667')
          bark.addColorStop(1,'#454542')
        }
        const bare=broad&&season==='winter'
        // On a single card the foliage and the supporting wood share
        // one normal. Bake light on the upper side of each visible fork.
        const portrait=layer===3&&broad
        if(layer===0||layer===3)for(const [a,b,w,v,sides] of limbs){
          const x=X(a.x),y=Y(a.y,a.x),u=X(b.x),t=Y(b.y,b.x)
          if(!bare){
            const thick=Math.max(1,w*(portrait?640:850)/width)
            line(c,x,y,u,t,thick,bark)
            if(portrait&&thick>3)line(c,x-thick*.21,y-thick*.21,u-thick*.21,t-thick*.21,thick*.47,'#bfac8d')
            if(shrub&&sides!==8&&(v===0||Math.abs(u-x)>.22*Math.abs(t-y))){
              // White ridges need to stay wider than a pixel in the small
              // projection. Keep the dark end of each shoot visible.
              const fraction=v===0?.73:.9,cap=Math.max(6,thick*1.35)
              line(c,x,y-thick*.45,x+(u-x)*fraction,y+(t-y)*fraction-thick*.45,cap,'#e2eaf1')
            }
            continue
          }
          // Taper the outer limbs into their forks. Draw the forks directly
          // at projection scale so they survive a second reduction to phone size.
          // Match the open sky between the nearby model's bare limbs.
          // Compact streets keep the heavier drawing for their single card.
          const slim=portrait&&!initialLevel.compact,trunk=sides===8,birch=cell===8
          const wood=birch&&trunk?'#d7d6c9':slim?'#646464':portrait?'#3d3c3a':'#424447'
          const radius=(slim?(trunk?715:292):trunk?840:portrait?400:565)/width
          for(let j=0;j<4;j++){
            const f=j/4,g=f+.25
            const thick=Math.max(slim?.86:1.35,(w+(v-w)*f)*radius)
            const left=x+(u-x)*f,top=y+(t-y)*f,right=x+(u-x)*g,end=y+(t-y)*g
            line(c,left,top,right,end,thick,wood)
            if(portrait&&thick>(fine?2.2:1.8)){
              const horizontal=Math.abs(u-x)>.46*Math.abs(y-t)
              const lift=horizontal?thick*.41:0,side=horizontal?0:thick*.28
              line(c,left-side,top-lift,right-side,end-lift,Math.max(horizontal&&!fine?1.8:1.2,thick*.39),horizontal?'#d6dfe1':'#827f79')
            }
            if(trunk&&birch&&thick>5){
              // Broken horizontal scars, clustered on older bark. Keep
              // their random sequence independent of the crown above.
              const side=r()<.5?1:-1,scar=random(Math.floor(r()*65536))
              const count=scar()<.41?0:scar()<.54?1:3
              for(let k=0;k<count;k++){
                const along=scar(),cx=left+(right-left)*along,cy=top+(end-top)*along
                const reach=thick*(.43+.46*scar()),start=cx+side*thick*.43
                c.fillStyle=scar()<.28?'#847a6e':'#433e39'
                c.fillRect(start,cy,-side*reach,.85+scar()*1.38)
                if(k===0)c.fillRect(start,cy-1,-side*reach*.46,1.3)
              }
            }else if(!portrait&&!trunk&&thick>2.8&&Math.abs(x-u)>Math.abs(y-t)*.64&&r()<.8){
              line(c,left,top-thick*.39,right,end-thick*.39,thick*.36,'#d7e2ea')
            }
          }
          if(!v&&(!portrait||r()<.36)){
            const angle=Math.atan2(u-x,y-t)*.48
            for(const sign of [-1,1]){
              const dir=angle+sign*(.28+r()*.64),length=portrait?19+r()*29:12+r()*21
              const tip=u+Math.sin(dir)*length,high=t-Math.cos(dir)*length
              line(c,u,t,tip,high,portrait?1.55:1.75,portrait?'rgba(73,68,61,.81)':wood)
              for(const fork of [-1,1]){
                const bend=dir+fork*(.24+r()*.66)+(birch?sign*1.1:0)
                line(c,tip,high,tip+Math.sin(bend)*14,high-Math.cos(bend)*14,portrait?1.14:1.35,portrait?'rgba(83,78,71,.72)':wood)
              }
            }
          }
        }
        let behind=portrait
        if(!bare&&!shrub)for(const {p,w,h,yaw,angle,shade} of shoots) {
          if(behind&&p.z>=0){
            // The front half of the crown shelters the leaves behind it.
            c.save()
            c.globalCompositeOperation='source-atop'
            c.fillStyle='rgba(18,34,43,.46)'
            c.fillRect(0,0,size,size)
            c.restore()
            behind=false
          }
          const slice=p.z < -.11*width ? 1 : p.z > .11*width ? 2 : 0
          if(layer!==3&&layer!==slice)continue
          c.save()
          // Match the folded broadleaf skirt and foreshorten edge-on sprays.
          // Keep some width for the raised centre of each fold.
          const inset=broad?w*.16*Math.sin(yaw):0
          // Pull the low sprays down around the stems of a projected
          // bush. Keep the high shoots and the surveyed crown unchanged.
          const drop=cell===8?.10:cell===9?.05:cell===12&&shade<.7?.37:0
          c.translate(X(p.x-inset),Y(p.y-h*drop,p.x))
          c.scale((broad?.38+.62*Math.abs(Math.cos(yaw)):1)/width,1)
          c.rotate(-angle)
          if(cell===12&&shade<.7){
            c.scale(1.08,1.22)
            // Individual, shaded shoots at the foot of the bush. Break
            // up the straight lower edge before the atlas is filtered.
            c.globalAlpha=.78
            c.drawImage(sprays,0,512,512,512,-181*w,26*h,360*w,390*h)
          }
          // Preserve gaps between whorls and between broadleaf sprays in the
          // flattened image. Keep the same branch anchors as the near mesh.
          if(broad||cell===10){
            const spread=fine?.88+.22*Math.sin(p.x*8+p.y*13+p.z*11):.88+.12*Math.sin(p.x*8+p.y*13+p.z*11)
            const fullness=fine?.76:cell===8?.84:.93
            const size=portrait?fullness+(fine?.13:.16)*Math.cos(p.z*18+p.x*25):1
            c.scale(.76*spread*size,(cell===10?.56:.78)*spread*size)
          }
          // Shade the rear shoots before the front layer is painted.
          // The phone sees one projection of the whole crown.
          c.globalAlpha=Math.min(1,.55+shade*.5)
          if(portrait&&!fine&&!bare&&p.z<0)c.globalAlpha*=.82
          if(portrait&&cell>=10&&cell<=12&&!bare){
            // Thin the outer whorls and let the sky show between them.
            c.globalAlpha*=.78
            c.scale(.88,.9)
          }
          c.drawImage(sprays,cell%4*512,Math.floor((cell-8)/4)*512,512,512,-250*w,-250*h,500*w,500*h)
          c.restore()
        }
        if(cell===12&&!shrub){
          // Low sprays overlap the edge of the card. Leave a ragged
          // skirt around the roots and let grass show under the sides.
          const tuft=random(2301+layer)
          c.globalCompositeOperation='destination-out'
          c.beginPath()
          c.moveTo(0,size)
          for(let x=0;x<=size;x+=4){
            const side=Math.abs(x-256)/256
            const gap=16*Math.sin(x*.066)+8*Math.cos(x*.204)+tuft()*14
            c.lineTo(x,Math.min(498,485-112*side*side-gap))
          }
          c.lineTo(size,size)
          c.fill()
          c.globalCompositeOperation='source-over'
        }
        // Preserve the open silhouette while shading the underside of the crown.
        if(cell<13&&!shrub&&(!bare||!portrait)) {
          const shadow=c.createLinearGradient(0,30,0,410)
          shadow.addColorStop(0,'rgba(15,44,49,0)')
          shadow.addColorStop(.54,'rgba(15,39,42,.22)')
          shadow.addColorStop(1,portrait?'rgba(26,38,33,.19)':'rgba(13,30,31,.49)')
          c.globalCompositeOperation='source-atop'
          c.fillStyle=shadow
          c.fillRect(0,0,size,size)
        }
        c.restore()
        yield
        if(++view===views){slot++;view=0}
      }
    }
    c.restore()
  }
  // Clear texels are black. The filter would mix that black into every leaf
  // edge, so give the empty space a trace of the colour beside it. The trace
  // stays below every cutout.
  const leaves:Record<Season,string>={summer:'#4b6d30',autumn:'#916d30',spring:'#6d9248',winter:'#6d6d6d'}
  c.save()
  c.globalCompositeOperation='destination-over'
  c.globalAlpha=7/255
  for(let i=0;i<16;i++){
    const kind=i&7
    c.fillStyle=kind===2||kind===3?'#486d48':kind===7?'#6d6d6d':leaves[season]
    const x=i%4*size,y=Math.floor(i/4)*size
    if(initialLevel.compact&&(i===8||i===10)){
      // The three rear portraits contain exposed wood. Filtering green
      // into their silhouettes puts a bright rim around every branch.
      c.fillRect(x+256,y+256,256,256)
      c.fillStyle='#494642'
      c.fillRect(x,y,size,256)
      c.fillRect(x,y+256,256,256)
    }else c.fillRect(x,y,size,size)
  }
  c.restore()
}

/** Set `needsUpdate` after the season has changed, or `fine`, which draws single leaves and twigs. */
export function atlas(models:readonly TreeModel[],season:()=>Season,fine:()=>boolean) {
  let bark:HTMLImageElement|undefined
  const texture=drawnPicture(size*4,size*4,function*(c,canvas){
    // A season change or the bark photograph can arrive between crown views.
    // In that case clear the old drawing and finish with the current colours.
    const sprays=document.createElement('canvas')
    try{for(;;){
      const when=season(),detail=fine(),photo=bark
      yield* draw(c,canvas,sprays,models,when,detail,photo)
      if(when===season()&&detail===fine()&&photo===bark)return
      c.clearRect(0,0,canvas.width,canvas.height)
    }}finally{sprays.width=sprays.height=0}
  })
  // The painted grain is ready for first use and doubles as an offline
  // fallback. The photographs go into the same atlas as the leaf sprays.
  if(typeof Image!=='undefined'){
    const photo=new Image()
    const start=requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!photo.onload)return
      photo.src=new URL('../../materials/bark.webp',import.meta.url).href
    }))
    photo.onload=()=>{bark=photo;texture.needsUpdate=true}
    texture.addEventListener('dispose',()=>{
      cancelAnimationFrame(start)
      photo.onload=null
      bark=undefined
    })
  }
  texture.colorSpace=SRGBColorSpace
  return texture
}
