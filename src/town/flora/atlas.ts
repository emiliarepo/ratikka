import {ROOT,type TreeModel} from './trees.js'
import {random} from '../../core/random.js'
// Original procedural drawings. Coordinates within each atlas cell are in pixels.
import {SRGBColorSpace,Vector3,type Texture} from 'three'
import {initialLevel} from '../../render/levels.js'
import {drawnPicture,paintAhead} from '../../render/drawn.js'
import {grows} from './shader.js'
import {palettes} from './seasons.js'
import {paintGrown} from './silhouette.js'
import {grownTrees,isGrown} from './habits.js'

/** Pixels along a side of the sheet. */
export const SHEET=2048
const size=SHEET/4,up=new Vector3(0,1,0)
export type Season='summer'|'autumn'|'spring'|'winter'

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
    line(c,x,y,u,v,Math.max(1.5,w*(1-i*.12)),order>1?'#4f4842':'#665d55')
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

type Ink=(light:number,warm?:number)=>string
/** Mixes the paint of a season. `warm` runs from old blue-green leaves at -1 to young yellow ones at 1. */
function ink(id:number,season:Season):Ink {
  const base=parseInt(palettes[season][id],16),parts=[base>>16,base>>8&255,base&255]
  const least=255/Math.max(...parts)
  return (light,warm=0)=>'rgb('+parts.map((v,i)=>Math.round(v*Math.min(light,least)*(1+warm*[.13,.03,-.2][i]))).join(',')+')'
}

/** The corner of a cell where a spray joins its twig. */
const root={x:size/2,y:size*(.97-.94*ROOT)}

/** What is left of a spray in a crown the size of a hand: some clusters of leaves, each with its own light, and air. */
function clusters(c:CanvasRenderingContext2D,id:number,season:Season,r:()=>number){
  // A phone draws the crowns beside the road from this picture too, where a big cluster would pass for one leaf.
  const fine=initialLevel.compact?.55:1
  const tint=ink(id,season),n=Math.round((season==='autumn'?12:15)/fine**1.5)
  const leaves=Array.from({length:n},(_,i)=>{
    const f=(i+r())/n
    return {x:root.x+(r()+r()-1)*(70+300*Math.sin(Math.PI*(.12+.8*f))),y:root.y-46-f*355,w:(34+r()*22)*fine,light:r()}
  }).sort((a,b)=>a.light-b.light)
  for(const {x,y,w,light} of leaves){
    c.fillStyle=tint(.62+.62*light,season==='autumn'?(r()<.2?-1.9:0):r()-.4)
    c.beginPath()
    c.ellipse(Math.max(60,Math.min(452,x)),y,w,w*(.55+r()*.3),r()*3,0,Math.PI*2)
    c.fill()
  }
  if(season==='spring'&&id===1)for(const {x,y,w} of leaves.slice(0,8)){
    c.beginPath()
    c.ellipse(Math.max(60,Math.min(452,x)),y,w*.6,w*.4,r()*3,0,Math.PI*2)
    c.fillStyle='#fff4f2'
    c.fill()
  }
}

/** A shoot of a birch, a linden or a shrub: a stem that forks, with a leaf at every step and air between the
 * forks. */
function foliage(c:CanvasRenderingContext2D,id:number,season:Season,r:()=>number) {
  const birch=id===0,shrub=id===4,tint=ink(id,season),thin=(season==='autumn'?.62:1)*(id===1?.74:1)
  const wood=birch?'#5b4e45':shrub?'#6a5a43':'#51453a'
  const leaves:[x:number,y:number,l:number,lean:number,light:number][]=[]
  const l=birch?8.4:shrub?12:9.6
  function shoot(x:number,y:number,angle:number,length:number,order:number){
    const steps=order?6:5
    for(let i=1;i<=steps;i++){
      const u=x+Math.sin(angle)*length/steps,v=y-Math.cos(angle)*length/steps
      line(c,x,y,u,v,Math.max(1.3,(order+1)*1.9-i*.35),wood)
      x=u;y=v
      angle+=(r()-.5)*.36+(birch?.07*Math.sign(angle):0)
      if(order&&i<steps){
        const side=i%2?1:-1
        shoot(x,y,angle+side*(.55+r()*.5),length*(.62-.06*i)*(.7+r()*.5),order-1)
        if(order>1||r()<.45)shoot(x,y,angle-side*(.6+r()*.5),length*(.44-.04*i)*(.6+r()*.5),order-1)
      }
      if(order<2)for(let k=0;k<(order?2:3);k++){
        if(r()>.8*thin)continue
        const lean=angle+(r()<.5?-1:1)*(.5+r()*1.1),own=l*(.68+r()*.55)
        leaves.push([x+Math.sin(lean)*own,y-Math.cos(lean)*own,own,lean,r()])
      }
    }
  }
  if(shrub)for(let i=0;i<7;i++)shoot(root.x+(i-3)*9,root.y,(i-3)*.2+(r()-.5)*.22,270+r()*130,1)
  else{
    shoot(root.x,root.y,(r()-.5)*.2,365,2)
    for(const side of [-1,1])shoot(root.x,root.y-14,side*(.72+r()*.3),225,1)
  }
  // The leaves on top catch the light. Those painted first lie in their shade.
  const inside=(v:number)=>v<40?40-(40-v)*.2:v>472?472+(v-472)*.2:v
  leaves.sort((a,b)=>a[4]-b[4])
  for(const [i,[x,y,own,lean,order]] of leaves.entries()){
    const w=own*(birch?.72:shrub?.62:.86),light=.44+.76*i/leaves.length+(r()-.5)*.36
    // A few show the paler side that is turned from the sun.
    const turned=r()<.09,warm=season==='autumn'?(r()<.2?-1.9:r()<.2?1.2:0):(r()-.45)*1.1+order*.25
    c.save()
    c.translate(inside(x),inside(y))
    c.rotate(lean)
    c.scale(1,.72+r()*.4)
    c.fillStyle=tint(turned?light*1.14:light,turned?-.8:warm)
    c.beginPath()
    c.moveTo(0,-own*1.15)
    c.bezierCurveTo(w*.42,-own*.55,w*1.2,-own*.1,w*.86,own*.5)
    c.quadraticCurveTo(w*.45,own*.95,0,own*.74)
    c.quadraticCurveTo(-w*.45,own*.95,-w*.86,own*.5)
    c.bezierCurveTo(-w*1.2,-own*.1,-w*.42,-own*.55,0,-own*1.15)
    c.fill()
    if(own>9){
      // One half of a folded leaf faces away from the light.
      c.beginPath()
      c.moveTo(0,-own*1.1)
      c.bezierCurveTo(w*.42,-own*.55,w*1.2,-own*.1,w*.86,own*.5)
      c.quadraticCurveTo(w*.45,own*.95,0,own*.74)
      c.fillStyle='rgba(22,30,12,.2)'
      c.fill()
    }
    c.restore()
  }
  if(season==='spring'&&id===1) {
    // Pale petals in loose clusters. Blossoming species tint them pink.
    for(let i=0;i<60;i++) {
      const [x,y]=leaves[Math.floor(r()*leaves.length)]??[root.x,root.y],b=7
      for(let j=0;j<5;j++){
        c.beginPath()
        c.ellipse(inside(x+Math.sin(j*1.3)*b),inside(y+Math.cos(j*1.3)*b*.8),b*(.7+r()*.4),b*(.5+r()*.3),j,0,Math.PI*2)
        c.fillStyle='#fff4f2'
        c.fill()
      }
    }
  }
}

/** A branch of a pine with a tuft of long needles on every shoot, or the flat comb of a spruce. In winter the share
 * `bare` of the shoots has no snow. */
function needles(c:CanvasRenderingContext2D,id:number,season:Season,r:()=>number,far:boolean,bare:number) {
  const pine=id===2,tint=ink(id,season),bark=pine?'#7d5f45':'#4f4234',caps:[number,number,number][]=[]
  const wide=far?4:1
  function tuft(x:number,y:number,angle:number,l:number,light:number){
    const n=far?30:34
    for(let i=0;i<n;i++){
      // Needles lean forward, and those underneath are older and darker.
      const lean=angle+(r()+r()-1)*2.1,own=l*(.6+r()*.5),up=i/n
      line(c,x,y,x+Math.sin(lean)*own,y-Math.cos(lean)*own,(1.1+r()*.9)*wide,tint(light*(.58+.56*up+(r()-.5)*.22),(r()-.5)*1.2))
    }
    caps.push([x+Math.sin(angle)*l*.3,y-Math.cos(angle)*l*.3,l*.62])
  }
  function comb(x:number,y:number,angle:number,length:number,light:number){
    const u=x+Math.sin(angle)*length,v=y-Math.cos(angle)*length,n=Math.round(length/(far?22:3.4))
    line(c,x,y,u,v,2.2*wide,bark)
    for(let i=0;i<=n;i++)for(const side of [-1,1]){
      const f=i/n,lean=angle+side*(.72-.3*f+(r()-.5)*.4),l=(far?22:6.5+r()*4.5)*(1-.35*f)
      const a=x+(u-x)*f,b=y+(v-y)*f
      // The shoots of this year are paler.
      line(c,a,b,a+Math.sin(lean)*l,b-Math.cos(lean)*l,(1+r()*.7)*wide,tint(light*(.68+.34*f*f+(r()-.5)*.3),f>.8?.9:-.2))
    }
    caps.push([x+(u-x)*.55,y+(v-y)*.55,length*.2])
  }
  if(pine){
    const tufts:[number,number,number,number][]=[]
    for(let i=0;i<7;i++){
      const a=(i-3)*.28+(r()-.5)*.2,length=215+r()*160
      let x=root.x,y=root.y
      for(let j=1;j<=4;j++){
        const u=x+Math.sin(a+(r()-.5)*.3)*length/4,v=y-Math.cos(a)*length/4
        if(!far)line(c,x,y,u,v,5.5-j,bark)
        x=u;y=v
        if(j>1)for(const side of far?[-1,1]:[-1,1,-.55,.6,-1.5,1.4]){
          if(j<4&&r()<.3)continue
          const lean=a+side*(.55+r()*.6),out=24+r()*44
          const p=Math.max(64,Math.min(448,x+Math.sin(lean)*out)),q=Math.max(60,y-Math.cos(lean)*out)
          if(!far)line(c,x,y,p,q,2,bark)
          tufts.push([p,q,lean,r()])
        }
      }
      tufts.push([x,Math.max(60,y),a,r()])
    }
    tufts.sort((a,b)=>a[3]-b[3])
    for(const [i,[x,y,a]] of tufts.entries())tuft(x,y,a,far?56+r()*13:21+r()*9,.72+.42*i/tufts.length)
  }else{
    const twigs:[number,number,number,number,number][]=[]
    const pairs=far?12:21
    for(let i=0;i<=pairs;i++)for(const side of [-1,1]){
      const f=i/pairs,y=root.y-20-f*372-r()*8,length=(196-140*f)*(.62+r()*.5)
      const a=side*(1.12-.42*f+(r()-.5)*.3)
      twigs.push([root.x,y,a,length,r()])
      for(const g of far?[.5]:[.26,.44,.6,.76])if(length>60)
        twigs.push([root.x+Math.sin(a)*length*g,y-Math.cos(a)*length*g,a-side*(.6+r()*.25),length*(.5-.34*g)*(.7+r()*.5),r()])
    }
    line(c,root.x,root.y,root.x,58,5*Math.sqrt(wide),bark)
    twigs.push([root.x,120,0,72,1])
    twigs.sort((a,b)=>a[4]-b[4])
    for(const [i,[x,y,a,length]] of twigs.entries())comb(x,y,a,length,.74+.36*i/twigs.length)
  }
  if(season!=='winter')return
  // Snow rests on the shoots in separate cushions. Blue shade and dark needles stay in view under them.
  for(const [x,y,l] of caps){
    if(r()<bare)continue
    const w=l*(1.15+r()*.5),h=l*(.62+r()*.3),snow=c.createLinearGradient(0,y-h,0,y+h)
    snow.addColorStop(0,'#ffffff')
    snow.addColorStop(.55,'#ecf3fa')
    snow.addColorStop(1,'#93abc1')
    c.fillStyle=snow
    c.beginPath()
    for(let j=-1;j<=1;j++)c.ellipse(x+j*w*.5,y+(r()-.5)*h*.5,w*.62,h*(.7+r()*.3),0,0,Math.PI*2)
    c.fill()
  }
}

/** One spray, or with `far` the few strokes that are left of it in a crown the size of a thumb. */
function spray(c:CanvasRenderingContext2D,id:number,season:Season,r:()=>number,far=false,bare=.5) {
  c.lineCap='round'
  if(id===2||id===3)needles(c,id,season,r,far,bare)
  else if(season!=='winter')(far?clusters:foliage)(c,id,season,r)
  // Winter shrubs use solid forks. Thin painted tips break into dots as the
  // card turns away from the viewer, leaving the snow suspended in the air.
  else if(id!==4)for(let i=0;i<5;i++)twig(c,root.x,root.y,(i-2)*.36+(r()-.5)*.3,250+r()*110,4,2,id===0,r)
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

/** The same tree seen from another side. */
function turnCrown(tree:TreeModel,angle:number):TreeModel{
  const turn=(p:Vector3)=>p.clone().applyAxisAngle(up,angle)
  return {
    width:tree.width,
    limbs:tree.limbs.map(([a,b,w,v,n])=>[turn(a),turn(b),w,v,n]),
    cards:tree.cards.map(q=>({...q,p:turn(q.p),u:turn(q.u),v:turn(q.v)})),
  }
}

const DAB=64,SORTS=4
/** Small sprays for crowns seen from afar, of each kind from the shade below a bough on the left to its lit top on the
 * right. Snow lies on top. */
function dabs(season:Season){
  const canvas=document.createElement('canvas')
  canvas.width=DAB*SORTS
  canvas.height=DAB*5
  const c=canvas.getContext('2d')
  if(c)for(let id=season==='winter'?2:0;id<5;id++)for(let i=0;i<SORTS;i++){
    c.save()
    c.translate(i*DAB,id*DAB)
    c.beginPath()
    c.rect(0,0,DAB,DAB)
    c.clip()
    c.scale(DAB/size,DAB/size)
    spray(c,id,season,random(97+id*31+i*7),true,[1,.95,.87,.68][i])
    c.globalCompositeOperation='source-atop'
    // On a phone a crown is a few dozen pixels high, and needs deeper shade and wider gaps to be more than a ball.
    const [low,middle]=initialLevel.compact?[.43,.2]:[.34,.16]
    c.fillStyle=[`rgba(12,20,12,${low})`,`rgba(12,20,12,${middle})`,'rgba(12,20,12,0)',`rgba(214,220,120,${season==='winter'?0:.13})`][i]
    c.fillRect(0,0,size,size)
    c.restore()
  }
  return canvas
}

type Half='whole'|'front'|'rear'
/** A whole tree in one cell, each spray where the model has it. The rear and the front half can go to two cells. */
function portrait(c:CanvasRenderingContext2D,dab:HTMLCanvasElement,tree:TreeModel,id:number,season:Season,half:Half='whole'){
  const {width,limbs,cards}=tree,sx=481/width,sy=481,X=(x:number)=>256+x*sx,Y=(y:number)=>497-y*sy
  const leafy=id<2,winter=season==='winter',shrub=id===4&&winter,phone=initialLevel.compact,finer=leafy&&phone?1.19:1
  const bark=id===0?'#c4c0b5':id===2?'#8c6a50':'#6b6257',twigs=id===0?'#5b5049':id===2?'#7d6049':shrub?'#5c5650':'#54483f'
  c.lineCap=id===4?'round':'butt'
  const wood=(front:boolean)=>{
    for(const [a,b,w,v,sides] of limbs){
      if(front?sides===8||a.z+b.z<.06:sides===8&&id===4)continue
      const x=X(a.x),y=Y(a.y),u=X(b.x),t=Y(b.y),thick=Math.max(shrub?3:1.8,(w+v)*sy*(id===4?.45:1))
      line(c,x,y,u,t,thick,sides===8?bark:twigs)
      if(sides===8){
        // The trunk is round, and dark where the crown shades it.
        line(c,x+thick*.27,y,u+thick*.27,t,thick*.42,'rgba(18,16,14,.42)')
        if(id===0&&thick>3)for(let k=0;k<3;k++){const f=(k+.5)/3;line(c,x-thick*.3+(u-x)*f,y+(t-y)*f,x+thick*.2+(u-x)*f,y+(t-y)*f,1.6,'#4c4640')}
      }else if(winter&&Math.abs(u-x)>.4*Math.abs(t-y))line(c,x,y-thick*.42,u,t-thick*.42,Math.max(1.5,thick*(shrub?1.1:.5)),'#e2eaf1')
    }
  }
  if(half!=='front')wood(false)
  const sorted=shrub?[]:cards.toSorted((a,b)=>a.p.z+a.v.z*.5-b.p.z-b.v.z*.5),layers=5
  for(let layer=0;layer<layers;layer++){
    const rear=layer<layers-2
    if(half==='rear'&&!rear||half==='front'&&rear)continue
    if(layer===layers-2&&half==='whole'&&leafy)wood(true)
    for(let i=Math.floor(sorted.length*layer/layers);i<Math.floor(sorted.length*(layer+1)/layers);i++){
      const {p,u,v,shade,lobe}=sorted[i]
      if(winter&&leafy){
        // A bare spray is one thin twig. Together they are a haze round the boughs.
        const side=(i%3-1)*.35
        line(c,X(p.x),Y(p.y),X(p.x+v.x+u.x*side),Y(p.y+v.y+u.y*side),1.3,twigs)
        continue
      }
      let ax=u.x*sx,ay=-u.y*sy
      let bx=v.x*sx,by=-v.y*sy,long=Math.hypot(bx,by)||1
      // One that points at the eye still shows its leaves, so it never shrinks to a stroke.
      const own=(id===2?.8:1)/finer,wide=u.length()*sy*.86*own,deep=v.length()*sy*.74*own
      if(long<deep||id===2){bx*=deep/long;by*=deep/long;long=deep}
      // Leaves of a spray seen on edge still stand out from its plane.
      const across=(ax*by-ay*bx)/long,least=wide*(leafy?.55:.8)
      // The full tree hides a spray that is seen on edge. Without the same gaps the crown would be a ball.
      if(leafy&&Math.abs(across)<wide*(phone?.37:.24))continue
      if(Math.abs(across)<least){const more=(across<0?-1:1)*least-across;ax+=by/long*more;ay-=bx/long*more}
      const k=1/(.94*DAB),x=X(p.x)-ax*.5/.94+bx*(.97/.94-ROOT),y=Math.max(24-by*.92+Math.abs(ay)*.5,Y(p.y))-ay*.5/.94+by*(.97/.94-ROOT)
      c.save()
      c.transform(ax*k,ay*k,-bx*k,-by*k,x,y)
      // Each bough is lit on top and dark below, which is what makes a crown more than a ball.
      const sort=Math.max(0,Math.min(SORTS-1,Math.floor((shade-.52)*3.4+(p.y+v.y*.5-lobe.y)*(id===4?5:15)+i%3*.45)))
      c.drawImage(dab,sort*DAB,id*DAB,DAB,DAB,0,0,DAB,DAB)
      c.restore()
    }
    if(layer<layers-1){
      // Every layer of leaves takes light from those behind it.
      c.globalCompositeOperation='source-atop'
      c.fillStyle=winter?'rgba(40,46,56,.08)':'rgba(15,24,12,.1)'
      c.fillRect(0,0,size,size)
      c.globalCompositeOperation='source-over'
    }
  }
  if(shrub)return
  const shadow=c.createLinearGradient(0,40,0,470)
  shadow.addColorStop(0,'rgba(18,26,14,0)')
  shadow.addColorStop(1,winter?'rgba(18,24,30,.14)':phone?'rgba(18,26,14,.22)':'rgba(18,26,14,.18)')
  c.globalCompositeOperation='source-atop'
  c.fillStyle=shadow
  c.fillRect(0,0,size,size)
  c.globalCompositeOperation='source-over'
}

/** What a square of the lower half holds. */
interface View {cell:number;x:number;y:number;side:number;paint:(c:CanvasRenderingContext2D)=>void}
function* views(models:readonly TreeModel[],season:Season,dab:HTMLCanvasElement,sprays:HTMLCanvasElement):Generator<View>{
  const crown=(id:number,model:number,turn:number,half?:Half)=>(c:CanvasRenderingContext2D)=>{
    // Until a tree has grown its simple model stands in. Growing it here would hold up the page.
    if(grows()&&id<4&&isGrown(model))paintGrown(c,model,turn,season)
    else portrait(c,dab,turnCrown(models[model],turn),id,season,half)
  }
  const herb=(id:number)=>(c:CanvasRenderingContext2D)=>{c.translate(14,14);c.scale(484/size,484/size);c.drawImage(sprays,(id-4)*size,size,size,size,0,0,size,size)}
  // In a park and pruned above a street.
  const kinds=[[0,0,12],[1,1,13],[1,7,14]] as const
  if(!initialLevel.compact){
    // Broadleaves from the front and from the side, in a park on the left and pruned above a street on the
    // right. The other kinds from four sides. The shader mirrors them for the way back.
    for(let q=0;q<4;q++){
      const at={x:q%2*256,y:(q>>1)*256,side:256}
      for(const [i,[id,park,street]] of kinds.entries())yield {...at,cell:[8,9,14][i],paint:crown(id,q%2?street:park,-(q>>1)*Math.PI/2)}
      for(const id of [2,3,4])yield {...at,cell:8+id,paint:crown(id,id,-q*Math.PI/4)}
      yield {...at,cell:13,paint:herb(q%2?6:5)}
    }
    return
  }
  // A phone draws the crowns nearby larger, in a rear and a front half.
  for(let i=0;i<4;i++)for(const [slot,[id,park,street]] of kinds.entries())
    yield {cell:8+i,x:slot%2*256,y:(slot>>1)*256,side:256,paint:c=>{if(season==='winter')winterCrown(c,slot,i);else crown(id,i<2?park:street,0,i%2?'front':'rear')(c)}}
  for(const [slot,[id,park,street]] of kinds.entries())for(let view=0;view<4;view++)
    yield {cell:slot<2?8+slot:13,x:256+view%2*128,y:(slot<2?256:0)+(view>>1)*128,side:128,paint:crown(id,view<2?park:street,view*Math.PI/4)}
  for(const id of [2,3,4])yield {cell:8+id,x:256,y:256,side:256,paint:crown(id,id,0)}
  for(const id of [5,6])yield {cell:8+id,x:256,y:256,side:256,paint:herb(id)}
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
      line(c,x+dx*f,y+dy*f-a*.74,x+dx*g,y+dy*g-b*.8,Math.max(2.6,a*.95),'#f2f6fa')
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

function bark(c:CanvasRenderingContext2D,white:boolean,season:Season,r:()=>number,photo?:HTMLImageElement){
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
  if(photo){
    c.globalAlpha=1
    c.drawImage(photo,white?0:512,0,512,512,14,14,484,404)
  }
  // The caps disappear with the snow, leaving just the bark.
  c.clearRect(0,size*.87,size,size*.13)
  if(season==='winter'){
    c.globalAlpha=1
    c.fillStyle='#e2eaf1'
    c.fillRect(0,size*.87,size,size*.13)
  }
}

function* draw(c:CanvasRenderingContext2D,canvas:HTMLCanvasElement,sprays:HTMLCanvasElement,models:readonly TreeModel[],season:Season,barkPhoto?:HTMLImageElement) {
  for(const i of [0,1,2,3,4,5,6,7,15]) {
    c.save()
    c.translate(i%4*size,Math.floor(i/4)*size)
    c.beginPath()
    c.rect(14,14,484,484)
    c.clip()
    const r=random(752+i)
    if(i<5)spray(c,i,season,r)
    else if(i>6)bark(c,i===7,season,r,barkPhoto)
    else if(season!=='winter')herbs(c,i,season,r)
    c.restore()
    yield
  }
  // Grass is drawn once more below. It comes from a copy, because a canvas that is drawn on itself is
  // copied whole for every single picture. That took an iPhone 15 seconds, longer than Safari puts up with.
  sprays.width=canvas.width
  sprays.height=canvas.height/2
  sprays.getContext('2d')?.drawImage(canvas,0,0)
  const dab=dabs(season)
  yield
  for(const {cell,x,y,side,paint} of views(models,season,dab,sprays)){
    c.save()
    c.translate(cell%4*size+x,Math.floor(cell/4)*size+y)
    c.scale(side/size,side/size)
    c.beginPath()
    c.rect(14,14,484,484)
    c.clip()
    paint(c)
    c.restore()
    yield
  }
  dab.width=dab.height=0
  // Clear texels are black. The filter would mix that black into every leaf
  // edge, so give the empty space a trace of the colour beside it. The trace
  // stays below every cutout.
  // On a phone, where shade is deeper, a brighter trace would draw a line round every dark leaf.
  const leaves:Record<Season,string>={summer:initialLevel.compact?'#3c4b2e':'#566a3a',autumn:'#8c6f30',spring:'#6d8a45',winter:'#5c5650'}
  c.save()
  c.globalCompositeOperation='destination-over'
  c.globalAlpha=7/255
  for(let i=0;i<16;i++){
    const kind=i&7
    c.fillStyle=kind===2||kind===3?'#4e5b3e':kind===7?'#6d6d6d':leaves[season]
    c.fillRect(i%4*size,Math.floor(i/4)*size,size,size)
  }
  c.restore()
}

/** Paint the sheet again, a picture at a time, and show it when all of it is there. */
export async function repaint(sheet:Texture){
  for(const step of paintAhead(sheet)){
    if(step!=='wait')await new Promise(done=>setTimeout(done))
  }
  sheet.needsUpdate=true
}

/** Set `needsUpdate` after the season has changed. */
export function atlas(models:readonly TreeModel[],season:()=>Season) {
  let bark:HTMLImageElement|undefined
  const texture=drawnPicture(size*4,size*4,function*(c,canvas){
    // A season change or the bark photograph can arrive between crown views.
    // In that case clear the old drawing and finish with the current colours.
    const sprays=document.createElement('canvas')
    try{for(;;){
      const when=season(),photo=bark,trees=grownTrees()
      yield* draw(c,canvas,sprays,models,when,photo)
      if(when===season()&&photo===bark&&(!grows()||trees===grownTrees()))return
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
    photo.onload=()=>{bark=photo;void repaint(texture)}
    texture.addEventListener('dispose',()=>{
      cancelAnimationFrame(start)
      photo.onload=null
      bark=undefined
    })
  }
  texture.colorSpace=SRGBColorSpace
  return texture
}
