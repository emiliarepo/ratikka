import {BufferGeometry,CanvasTexture,Euler,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,MathUtils,Matrix4,Mesh,MeshBasicMaterial,SRGBColorSpace,Vector3,type Group} from 'three'
import {initialLevel} from '../../render/levels.js'
import {displayLater} from '../../render/optics/later.js'
import {dials,display,lamp,lamps,place,radio} from './bench.js'
import {tip} from './console.js'

/** What the instruments of the old desk show. */
export interface Reading {speed:number;effort:number;clock:number;stop:string;open:boolean;locked:boolean;reverse:boolean;emergency:boolean;wiping:boolean;automatic:boolean;/** How much the lamps in the dials count, from 0 by day to 1. */light:number}
type Box=readonly [x:number,y:number,w:number,h:number]
const WIDE=1024,HIGH=640
const at={speed:[0,0,400,400],current:[400,0,272,272],battery:[672,0,272,272],display:[400,280,560,228],radio:[0,404,396,116]} satisfies Record<string,Box>
const lampBox=(i:number):Box=>[i*168,524,160,110]
/** How far a needle turns from one end of a scale to the other. */
const SWEEP=4.36
interface Scale {box:Box;from:number;to:number;step:number;fine:number;unit:string}
const scales={
  speed:{box:at.speed,from:0,to:80,step:10,fine:5,unit:'km/h'},
  current:{box:at.current,from:0,to:500,step:100,fine:5,unit:'A'},
  battery:{box:at.battery,from:10,to:40,step:10,fine:10,unit:'V'}
} satisfies Record<string,Scale>
type Gauge=keyof typeof scales

/** The drawn faces of the instruments in one mesh: three dials, the display and six lamps. */
function shape(){
  const position:number[]=[],uv:number[]=[],index:number[]=[]
  const point=(u:number,v:number,up:number,x:number,y:number)=>{
    const [px,py,pz]=place(u,v,up)
    position.push(px,py,pz+tip)
    uv.push(x/WIDE,1-y/HIGH)
    return position.length/3-1
  }
  for(const name of Object.keys(scales) as Gauge[]){
    const {u,v,r}=dials[name],[x,y,w]=scales[name].box,n=48,middle=point(u,v,.0022,x+w/2,y+w/2)
    for(let i=0;i<=n;i++){
      const a=i*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a),own=point(u+r*c,v+r*s,.0022,x+w/2*(1+c*.99),y+w/2*(1-s*.99))
      if(i)index.push(middle,own-1,own)
    }
  }
  const sheet=(u:number,v:number,w:number,h:number,up:number,[x,y,a,b]:Box)=>{
    const first=point(u-w/2,v-h/2,up,x,y+b)
    point(u+w/2,v-h/2,up,x+a,y+b)
    point(u+w/2,v+h/2,up,x+a,y)
    point(u-w/2,v+h/2,up,x,y)
    index.push(first,first+1,first+2,first,first+2,first+3)
  }
  sheet(display.u,display.v,display.w+.002,display.h+.002,.0172,at.display)
  for(const [i,{u,v}] of lamps.entries())sheet(u,v,lamp.w,lamp.h,.0084,lampBox(i))
  const {at:middle,tilt,turn,w,h}=radio,frame=new Matrix4().makeRotationFromEuler(new Euler(tilt,turn,0,'YXZ')).setPosition(...middle),[x,y,a,b]=at.radio,first=position.length/3
  for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
    const {x:px,y:py,z:pz}=new Vector3((i-.5)*w,(j-.5)*h,.0006).applyMatrix4(frame)
    position.push(px,py,pz+tip)
    uv.push((x+i*a)/WIDE,1-(y+(1-j)*b)/HIGH)
  }
  index.push(first,first+1,first+2,first,first+2,first+3)
  const flat=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(position,3)).setAttribute('uv',new Float32BufferAttribute(uv,2)).setIndex(index)
  flat.computeVertexNormals()
  return flat
}

export function faces(group:Group){
  const canvas=document.createElement('canvas'),still=document.createElement('canvas')
  for(const each of [canvas,still])Object.assign(each,{width:WIDE,height:HIGH})
  const front=canvas.getContext('2d'),back=still.getContext('2d')
  if(!front||!back)throw Error('Cannot draw Valmet instruments without a 2D context')
  const c=front,s=back
  const map=new CanvasTexture(canvas)
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  const material=new MeshBasicMaterial({map,toneMapped:false}),mesh=new Mesh(shape(),material)
  mesh.name='print'
  mesh.renderOrder=-2
  group.add(mesh)
  if(initialLevel.passes===3)displayLater(mesh)
  const text=(on:CanvasRenderingContext2D,value:string,x:number,y:number,px:number,colour:string,align:CanvasTextAlign='center',most=1e3,face='Arial, sans-serif')=>{
    on.font=`bold ${px}px ${face}`
    on.fillStyle=colour
    on.textAlign=align
    on.textBaseline='middle'
    on.fillText(value,x,y,most)
  }
  /** The face of a dial without its needle: white marks on matt black, lit through from the rim at night. */
  function scale(name:Gauge,light:number){
    const {box:[left,top,w],from,to,step,fine,unit}:Scale=scales[name],r=w/2,x=left+r,y=top+r
    s.fillStyle='#0b0d0d'
    s.fillRect(left,top,w,w)
    const shade=s.createRadialGradient(x,y+r*.15,r*.1,x,y,r)
    shade.addColorStop(0,light>.5?'#22190f':'#222625')
    shade.addColorStop(.8,light>.5?'#140f0a':'#141716')
    shade.addColorStop(1,'#050606')
    s.fillStyle=shade
    s.fillRect(left,top,w,w)
    const white=`rgb(${Math.round(222+24*light)},${Math.round(224-30*light)},${Math.round(214-92*light)})`,n=(to-from)/step*fine
    s.strokeStyle=white
    for(let i=0;i<=n;i++){
      const a=(i/n-.5)*SWEEP,long=i%fine===0,half=fine===10&&i%5===0,sin=Math.sin(a),cos=-Math.cos(a)
      s.lineWidth=r*(long?.026:half?.017:.012)
      s.beginPath()
      s.moveTo(x+sin*r*.92,y+cos*r*.92)
      s.lineTo(x+sin*r*(long?.75:half?.8:.84),y+cos*r*(long?.75:half?.8:.84))
      s.stroke()
      if(long)text(s,String(from+i/fine*step),x+sin*r*.57,y+cos*r*.57,r*(name==='speed'?.215:.19),white)
    }
    text(s,unit,x,y+r*.66,r*.17,white)
  }
  function needle(name:Gauge,value:number,light:number){
    const {box:[left,top,w],from,to}:Scale=scales[name],r=w/2,x=left+r,y=top+r
    c.drawImage(still,left,top,w,w,left,top,w,w)
    const a=(MathUtils.clamp((value-from)/(to-from),-.02,1.02)-.5)*SWEEP
    const hand=(dx:number,dy:number,colour:string,wide:number)=>{
      c.save()
      c.translate(x+dx,y+dy)
      c.rotate(a)
      c.fillStyle=colour
      c.beginPath()
      c.moveTo(-r*.026*wide,r*.2)
      c.lineTo(-r*.022*wide,-r*.62)
      c.lineTo(0,-r*.85)
      c.lineTo(r*.022*wide,-r*.62)
      c.lineTo(r*.026*wide,r*.2)
      c.fill()
      c.restore()
    }
    hand(r*.03,r*.05,'#00000088',1.3)
    hand(0,0,light>.5?'#ff9a4d':'#e8762f',1)
    const hub=c.createRadialGradient(x-r*.04,y-r*.05,0,x,y,r*.13)
    hub.addColorStop(0,'#4a4e4d')
    hub.addColorStop(1,'#0c0e0e')
    c.fillStyle=hub
    c.beginPath()
    c.arc(x,y,r*.13,0,Math.PI*2)
    c.fill()
  }
  function screen(clock:number,stop:string,light:number){
    const [x,y,w,h]=at.display,ink=light>.5?'#e89a3c':'#ffb652'
    c.fillStyle='#0d0b07'
    c.fillRect(x,y,w,h)
    const glow=c.createLinearGradient(x,y,x,y+h)
    glow.addColorStop(0,'#1d150a')
    glow.addColorStop(1,'#120e07')
    c.fillStyle=glow
    c.fillRect(x+8,y+8,w-16,h-16)
    const face='Consolas, "DejaVu Sans Mono", monospace'
    text(c,`${String(Math.floor(clock/60)%24).padStart(2,'0')}:${String(clock%60).padStart(2,'0')}`,x+w/2,y+74,104,ink,'center',w-40,face)
    text(c,stop,x+w/2,y+168,70,ink,'center',w-36)
    // The rows of the panel.
    c.fillStyle='#00000030'
    for(let i=0;i<h;i+=6)c.fillRect(x,y+i,w,2)
  }
  function lit(i:number,name:string,on:boolean,colour:string){
    const [x,y,w,h]=lampBox(i)
    c.fillStyle=on?colour:'#4d5049'
    c.fillRect(x,y,w,h)
    const glow=c.createRadialGradient(x+w/2,y+h*.5,0,x+w/2,y+h*.5,w*.62)
    glow.addColorStop(0,on?'#ffffff70':'#ffffff12')
    glow.addColorStop(1,on?'#00000030':'#00000058')
    c.fillStyle=glow
    c.fillRect(x,y,w,h)
    text(c,name,x+w/2,y+h/2+4,54,on?'#151d16':'#c6c8bd','center',w-12)
  }
  /** Dark letters on the grey-green glass of the radio, lit from behind at night. */
  function call(light:number){
    const [x,y,w,h]=at.radio,face='Consolas, "DejaVu Sans Mono", monospace',ink=light>.5?'#0e140a':'#161b14'
    c.fillStyle=light>.5?'#2a3418':'#4d5644'
    c.fillRect(x,y,w,h)
    text(c,'KANAVA 1',x+14,y+34,42,ink,'left',w-28,face)
    text(c,'KESKUS',x+14,y+84,42,ink,'left',w-28,face)
    for(let i=0;i<4;i++)c.fillRect(x+w-70+i*14,y+98-i*8,9,8+i*8)
  }
  let lightThen=-1,then=''
  /** Draws what has changed. */
  function draw({speed,effort,clock,stop,open,locked,reverse,emergency,wiping,automatic,light}:Reading){
    const key=[speed,Math.round(effort*50),clock,stop,open,locked,reverse,emergency,wiping,automatic,light].join('/')
    if(key===then)return
    then=key
    if(light!==lightThen){
      for(const name of Object.keys(scales) as Gauge[])scale(name,light)
      call(light)
    }
    lightThen=light
    const pull=Math.abs(effort)
    needle('speed',speed,light)
    needle('current',pull*430,light)
    needle('battery',27.4-1.5*Math.max(0,effort),light)
    screen(clock,stop,light)
    const signals:readonly (readonly [string,boolean,string])[]=[
      [open?'OVET':'LUKKO',locked,'#d98a22'],[reverse?'PER':'AJO',true,reverse?'#d8702c':'#54a84a'],[emergency?'HÄTÄ':'JARRU',effort<0,'#d8452c'],
      ['VETO',effort>0,'#86b94e'],[automatic?'AUTO':'PYYHIN',wiping,'#5f98bb'],['VALMIS',!locked&&!emergency,'#bdb27a']]
    for(const [i,signal] of signals.entries())lit(i,...signal)
    map.needsUpdate=true
  }
  return {mesh,material,draw}
}
