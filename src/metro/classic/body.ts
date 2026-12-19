import type {Vector3Tuple as Point} from 'three'
import type {Batch,Finish} from '../../tram/geometry.js'
import {signUV} from '../m300/model.js'
import {bogies,coupler} from '../m300/gear.js'

export const sides=[-1,1]
export const rubber=0x171b21, charcoal=0x353942, chrome=0xb7bdbe, orange=0xff4a17, pane=0x203541
const red=0xb82d11,white=0xfaffff

function corners(w:number,h:number,r:number){
  return Array.from({length:17},(_,j)=>{
    const i=j%16, angle=(Math.floor(i/4)+i%4/3)*Math.PI/2
    return [(i<4||i>=12?1:-1)*(w/2-r)+r*Math.cos(angle),(i<8?1:-1)*(h/2-r)+r*Math.sin(angle)]
  })
}

export function printSide({strip}:Batch,side:number,y:number,z:number,w:number,h:number,uv:[number,number,number,number],distance=1.6){
  const row=(dy:number):Point[]=>sides.map(dir=>[side*distance,y+dy,z-side*dir*w/2])
  strip(white,row(-h/2),row(h/2),'print',uv)
}

export function windowPane({strip}:Batch,side:number,z:number,width:number,modern:boolean,near:boolean,door=false,cab=false){
  const y=door&&modern?2.16:cab?2.46:2.41
  const h=door?(modern?1.57:1.04):cab?1.23:1.01
  const rim=modern?.06:.036, r=modern?.045:.085
  const x=door?(modern?1.574:1.542):1.546
  const frame=(inset:number,distance:number,round=r):Point[]=>corners(width-2*inset,h-2*inset,round).map(([a,b])=>[side*distance,y+b,z+a])
  if(!near){
    const row=(y:number):Point[]=>sides.map(s=>[side*x,y,z+s*width/2])
    strip(pane,row(y-h/2),row(y+h/2),'glass')
    return
  }
  const glass=frame(rim,x,r*.68)
  strip(pane,glass.slice(0,9),glass.slice(8).reverse(),'glass')
  const outer=frame(0,x+.016)
  strip(door?orange:rubber,frame(-.001,x+.016,.001),outer)
  strip(rubber,outer,glass)
  strip(0x505054,frame(.01,x+.02,r*.88),frame(.017,x+.02,r*.8))
  const depth=door?.022:.064
  strip(0x4a4644,glass,frame(rim,x-depth,r*.68),'glow')
  strip(0x232226,frame(rim,x-depth,r*.68),frame(-.015,x-depth),'glow')
}

export function markings(kit:Batch,side:number,i:number,modern:boolean,z:number,near:boolean){
  printSide(kit,side,modern?3.11:1.56,modern?9.96:-9.69,.34,.17,signUV(i))
  if (!near)return
  printSide(kit,side,1.56,modern?-9.74:-9.02,.451,.144,[0,.50,167/768,312/512])
  if(modern)return
  const dot=(u:number,v:number)=>{
    const row=(dy:number):Point[]=>sides.map(a=>[side*1.6,1.715+v+dy,z+u+a*.023])
    kit.strip(white,row(-.021),row(.021))
  }
  for(const a of [-.40,.40]){
    for(let n=0;n<18;n++)dot(a+.25*Math.cos(n*Math.PI/9),.25*Math.sin(n*Math.PI/9))
  }
  for(let n=0;n<7;n++){
    const f=n/7
    dot(-.40+.40*f,0)
    dot(.4-.19*f,.52*f)
    dot(-.4+.59*f,.31*f)
    dot(-.21*f,.56*f)
    dot(.22-.42*f,.31)
  }
  for(let n=0;n<4;n++){dot(-.31+.062*n,.54);dot(.15+.06*n,.52)}
}

export function face(kit:Batch,modern:boolean,near:boolean,i:number,front:number){
  const {box,strip,rod,grid}=kit
  const bottom=modern?1.50:2.03,top=modern?3.24:3.47,half=modern?1.411:1.392
  const edge=modern?.48:.35
  const slope=modern?.052:.094
  const z=(y:number)=>front+Math.max(0,y-1.72)*slope
  const section=[
    [.85,front+.10,1.40],[1.09,front,1.43],[1.42,front,1.43],[bottom,z(bottom),half],
    [top,z(top),half],...[.25,.5,.75,1].map(f=>{
      const t=f*Math.PI/2
      return [top+(3.68-top)*Math.sin(t),z(top)+(edge-(z(top)-front))*(1-Math.cos(t)),1.07+(half-1.07)*Math.cos(t)]
    }),
  ]
  for(const side of sides){
    grid(orange,7,section.length,(k,j)=>{
      const [y,plane,w]=section[j],t=k*Math.PI/12
      const at=Math.asin(Math.min(1,Math.max(0,(y-3.302)/.378)))
      const halfWidth=1.07+.53*Math.cos(at)
      return [side*(w+(halfWidth-w)*Math.sin(t)),y,front+edge+(plane-front-edge)*Math.cos(t),j===0?.61:1]
    })
  }
  for(let j=1;j<section.length;j++){
    const row=(k:number):Point[]=>sides.map(s=>[s*section[k][2],section[k][0],section[k][1]])
    if(j!==4)strip(j===1?red:orange,row(j-1),row(j))
  }
  const shape=(d:number,offset:number,r:number):Point[]=>corners(half*2-2*d,top-bottom-2*d,r).map(([x,v])=>{
    const y=v+(bottom+top)/2
    return [x,y,z(y)-offset]
  })
  const wind=shape(.036,.008,.105)
  strip(pane,wind.slice(0,9),wind.slice(8).reverse(),'glass')
  strip(rubber,shape(-.021,.016,.138),wind)
  strip(orange,shape(-.059,.004,.161),shape(-.021,.016,.138))
  strip(rubber,shape(0,.004,.001),shape(-.021,.016,.138))
  const print=(x:number,y:number,w:number,h:number,plane:number,uv:[number,number,number,number])=>{
    const row=(v:number):Point[]=>sides.map(s=>[x-s*w/2,y+v,plane+v*(y>2.9?slope:0)])
    strip(white,row(-h/2),row(h/2),'print',uv)
  }
  const head=modern?1.376:1.195
  const sign=top-.224
  box(rubber,0,sign,z(sign)+.088,2.77,.418,.14,'paint',slope)
  print(0,sign,1.848,.363,z(sign)-.012,[0,314/512,1,1])
  box(0x0b1115,0,head,front-.011,2.82,.313,.04)
  print(-1.095,modern?1.129:1.57,.419,.197,front-.016,signUV(i))
  print(-.5,modern?head:1.57,.443,.15,front-(modern?.033:.016),[0,.5,167/768,312/512])
  for(const side of sides){
    const x=side*1.23
    rod(charcoal,[x,head,front-.024],[x,head,front-.048],.131,'paint',18)
    const lamp=(r:number,y:number,offset:number,color:number,type:Finish)=>
      rod(color,[x,y,front-offset],[x,y,front-offset-.012],r,type,near?24:12)
    lamp(.116,head,.048,chrome,'paint')
    lamp(.104,head,.06,i===0?0xff2016:i===3?0xf6fcff:0x303743,i===0||i===3?'glow':'paint')
    if(near){
      lamp(.081,head,.072,i===0?0xff3820:i===3?0xdaeeff:0x101215,'glow')
      for(let j=-2;j<=2;j++)lamp(.008,head+j*.028,.084,i===3?white:0x762324,'glow')
      for(let j=0;j<4;j++)box(modern?charcoal:red,side*1.035,.856+j*.058,front+.067,.63,.039,.294)
      box(rubber,side*1.556,2.494,front+1.042,.079,.589,.226)
      box(orange,side*1.56,2.518,front+1.012,.08,.51,.223)
      box(chrome,side*1.56,2.518,front+1.128,.074,.473,.015)
    }
  }
  if(!near)return
  if(!modern)print(-1.095,1.796,.19,.193,front-.016,[180/768,.50,236/768,312/512])
  if(!modern)box(0x7d1a09,0,1.978,z(1.978)-.008,2.828,.012,.013)
  const bladeX=modern?.97:-.241
  const line=(x:number,y:number,u:number,v:number,r:number,offset=.032)=>
    rod(0x161b22,[x,y,z(y)-offset],[u,v,z(v)-offset],r,'paint')
  line(-.822,bottom-.12,-.655,bottom+.13,.018)
  line(-.655,bottom+.13,bladeX,2.42,.012)
  line(bladeX-.043,bottom+.092,bladeX+.051,sign-.232,.016)
  line(bladeX-.013,bottom+.11,bladeX+.071,sign-.26,.006)
}

export function underframe(kit:Batch,bogie:number,near:boolean,front:number,tail:number,nose:number){
  const {box}=kit,metal=0x565960
  bogies(kit,bogie,1.1,near)
  box(rubber,0,.91,0,2.81,.276,20.66)
  box(charcoal,0,.69,0,2.56,.36,10.87)
  for(const side of sides){
    if(near)for(const a of [-4.56,-2.36,-.16,2.04,4.24]){
      box(charcoal,side*1.304,.65,a,.21,.492,2.07)
      box(metal,side*1.413,.656,a,.018,.434,2.014)
      for(let k=0;k<4;k++)box(rubber,side*1.427,.58+.052*k,a-.58,.018,.022,.591)
    }
  }
  coupler(kit,nose,-1,near)
  coupler(kit,tail,1,near)
  box(rubber,0,.962,front+.354,1.121,.158,.676)
}
