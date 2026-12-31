import {drawnPicture} from '../../../render/drawn.js'
import {complete} from '../../../core/works.js'
import * as T from 'three'
import type {Lamp} from "../../../render/optics/lamps.js"
import {Batch,group,paint,type Vertex,type LinePose} from '../../../render/mesh.js'
import {onMains} from '../../../render/dress.js'

export const replacedIds=['b786836','b832741']
const metal=0x304047,steel=0xadb4ad,stone=0xb3a99b,lip=0xe6e1d4,red=0xc62224
const pi=Math.PI

// Local right and outward normal, with zero looking south. Keep lettering
// on one shared atlas, including the night-lit route panels.
interface Frame extends LinePose {
  at(u: number,h: number,v: number): Vertex
  face(u: number,v: number,angle: number): Frame
}
function frame(x: number,y: number,z: number,a=.054): Frame{
  const c=Math.cos(a),s=Math.sin(a)
  return {x,y,z,tx:-s,tz:-c,at:(u,h,v)=>[x+c*u+s*v,y+h,z-s*u+c*v],
    face:(u,v,angle)=>frame(x+c*u+s*v,y,z-s*u+c*v,a+angle)}
}
function graphics(){
  const batch=new Batch(),uv: number[]=[]
  // Placing a panel says what to paint. The upload paints all of them in that order.
  const strokes: ((g: CanvasRenderingContext2D)=>void)[]=[]
  const map=drawnPicture(1024,1024,g=>{for(const stroke of strokes)stroke(g)})
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  function panel(x: number,y: number,w: number,h: number,bg: string){
    strokes.push(g=>{
      g.fillStyle=bg
      g.fillRect(x,y,w,h)
    })
    return (p: Frame,u: number,h0: number,v: number,width: number,height: number)=>{
      const corner=(a: number,b: number)=>p.at(u+a*width,h0+b*height,v)
      batch.quad(corner(-.5,-.5),corner(.5,-.5),corner(.5,.5),corner(-.5,.5),0xffffff)
      const l=(x+2)/1024,r=(x+w-2)/1024,b=1-(y+h-2)/1024,t=1-(y+2)/1024
      uv.push(l,b,r,b,r,t,l,t)
    }
  }
  function text(str: string,x: number,y: number,size: number,width: number,ink='white'){
    strokes.push(g=>{
      g.font='900 '+size+'px Arial, sans-serif'
      g.fillStyle=ink
      g.textAlign='center'
      g.fillText(str,x,y,width)
    })
  }
  const name=panel(0,0,768,110,'#c62224')
  text('PYSTYGRILLI',384,93,106,688)
  const menu=panel(0,112,384,420,'#a81c24')
  text('PYSTYGRILLI',192,171,47,340)
  text('HELSINKI',192,202,22,280,'#ffd182')
  for(const [i,row] of ['HAMPURILAISET','MAKKARAPERUNAT','RANSKALAISET','HOT DOG','JUOMAT'].entries()){
    const y=248+i*58
    strokes.push(g=>{g.fillStyle='#631822';g.fillRect(22,y-29,340,43)})
    text(row,192,y,25,310,'#fff4cd')
  }
  const poster=panel(386,112,384,420,'#bd2023')
  text('PYSTYGRILLI',578,173,47,340)
  strokes.push(g=>{
    g.fillStyle='#fff0c8';g.beginPath();g.arc(578,350,148,0,2*pi);g.fill()
    for(const [i,color] of ['#e78a26','#8a381d','#ffc833','#649532','#f4ac43'].entries()){
      g.fillStyle=color;g.beginPath()
      g.roundRect(454,410-i*32,248,i===4?54:32,i===4?[100,100,10,10]:18);g.fill()
    }
    for(let i=0;i<19;i++){g.fillStyle='#fff4c2';g.fillRect(491+i*9,292+(i*17)%23,5,3)}
    // The kiosk keeps the shutter artwork up during the day.
    for(let i=0;i<10;i++){
      g.fillStyle=i%2?'#eea321':'#ffce51'
      g.fillRect(397+i*7,345+10*Math.sin(i*4),6,79)
    }
    g.fillStyle='#892129';g.fillRect(396,396,76,71)
  })
  text('GRILLI',434,439,20,69)
  const wc=panel(776,0,244,148,'#18415a')
  text('WC',898,112,110,220)
  const transit=panel(776,152,244,370,'#0875a7')
  text('Rautatientori',898,192,34,220)
  text('Järnvägstorget',898,220,24,220)
  strokes.push(g=>{
    g.fillStyle='#eef1e6';g.fillRect(791,240,214,260)
    for(let i=0;i<16;i++){
      g.fillStyle=i%4?'#94a9b0':'#106894';g.fillRect(800,250+i*15,193-i%3*13,7)
    }
  })
  function bay(i: number,n: number,lines: string){
    const x=i%3*340,y=540+Math.floor(i/3)*158
    const sign=panel(x,y,338,150,'#10252d')
    strokes.push(g=>{g.fillStyle='#047bbe';g.fillRect(x,y,115,150)})
    text(String(n),x+57,y+110,94,105)
    text('Rautatientori',x+224,y+36,29,206)
    text('Järnvägstorget',x+224,y+62,22,206)
    text(lines,x+224,y+117,42,203,'#ffc460')
    return sign
  }
  return {name,menu,poster,wc,transit,bay,map,add(root: T.Group){
    const mesh=batch.add(root,onMains(new T.MeshBasicMaterial({map})),'Tori · opasteet')
    if(!mesh)throw new TypeError('Empty Rautatientori sign geometry')
    mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    return mesh.material
  }}
}

function triangle(b: Batch,a: Vertex,c: Vertex,d: Vertex,color: number){
  const i=b.p.length/3
  for(const point of [a,c,d])b.vertex(point,color)
  b.i.push(i,i+1,i+2)
}

// Rolled sheet edges around the corners of the broad projecting eaves.
function band(b: Batch,p: Frame,w: number,d: number,r: number,lo: number,hi: number,color: number){
  const points=[]
  for(let j=0;j<4;j++)for(let i=0;i<=5;i++){
    const a=(j+i/5)*pi/2
    points.push([(j===0||j===3?1:-1)*(w/2-r)+r*Math.cos(a),
      (j<2?1:-1)*(d/2-r)+r*Math.sin(a)])
  }
  for(let i=0;i<points.length;i++){
    const [x,z]=points[i],[u,v]=points[(i+1)%points.length]
    const a=p.at(x,lo,z),c=p.at(u,lo,v),e=p.at(x,hi,z),f=p.at(u,hi,v)
    b.quad(a,e,f,c,color)
    triangle(b,p.at(0,hi,0),f,e,color)
    triangle(b,p.at(0,lo,0),a,c,color)
  }
}
function grill(b: Batch,sign: ReturnType<typeof graphics>){
  const p=frame(-68.35,1.88,-128.14,.056)
  band(b,p,3.54,5.08,.32,-.12,.18,0x645c54)
  band(b,p,3.48,5,.3,.18,2.7,0xd4bb93)
  band(b,p,4.36,5.93,.48,2.61,2.69,0x55453d)
  band(b,p,4.43,6.03,.49,2.69,3.1,red)
  band(b,p,4.46,6.05,.5,3.1,3.15,steel)
  band(b,p,4.32,5.91,.46,3.15,3.18,metal)
  for(let j=0;j<4;j++){
    const side=j%2,d=side?1.74:2.5,w=side?4.4:2.88
    const q=p.face(0,0,j*pi/2)
    sign.name(q,0,2.89,side?2.224:3.024,side?3.18:2.88,.398)
    for(let i=0;i<w/.065;i++){
      const u=-w/2+i*.065
      box(b,q,u,1.39,d,.018,2.39,.015,i%5?0xaa906c:0xb89c77)
    }
    for(const h of [.57,1.01,2.53])box(b,q,0,h,d,w,.024,.021,0x987b62)
    if(j===3){
      box(b,q,0,1.26,d,1.06,2.4,.065,metal)
      box(b,q,0,1.25,d+.035,.98,2.32,.04,0x908b79)
      box(b,q,.37,1.1,d+.09,.035,.28,.05,lip)
      for(let i=0;i<9;i++)box(b,q,0,1.8+i*.046,d+.066,.7,.024,.035,metal)
      continue
    }
    const width=side?1.32:1.15,n=side?3:2
    box(b,q,0,1.78,d+.03,width*n+.1,1.54,.085,metal)
    box(b,q,0,.91,d+.105,width*n+.14,.26,.23,stone)
    box(b,q,0,1.07,d+.16,width*n+.21,.068,.36,steel)
    box(b,q,0,1.1,d+.33,width*n+.24,.04,.038,lip)
    for(let i=0;i<n;i++){
      const u=width*(i-(n-1)/2)
      box(b,q,u,1.803,d+.08,width-.013,1.434,.04,steel)
      const shutter=i===1?sign.menu:sign.poster
      shutter(q,u,1.806,d+.107,width-.056,1.385)
    }
  }
  const flue=p.at(-.54,3.18,.55)
  b.post(flue,.31,.52,steel,.31,18)
  for(let i=0;i<5;i++)b.post(p.at(-.54,3.4+.064*i,.55),.337,.039,metal,.337,18)
  b.post(p.at(-.54,3.7,.55),.34,.06,steel,.001,18)
  for(const x of [-1.12,1.12])b.axis(p,x,3.23,-1.47,.56,.11,.93,steel)
}

// Batch.axis measures depth along the forward vector, into the facade.
function box(b: Batch,p: Frame,u: number,y: number,v: number,w: number,h: number,d: number,color: number){b.axis(p,u,y,-v,w,h,d,color)}

function restroom(b: Batch,sign: ReturnType<typeof graphics>){
  const p=frame(-73.505,2.23,-202.45,.061)
  band(b,p,2.1,3.9,.45,-.12,.2,0x645f59)
  band(b,p,2.06,3.84,.44,.2,2.53,0x475f58)
  band(b,p,2.1,3.9,.45,2.53,2.65,lip)
  band(b,p,2.16,3.96,.49,2.65,2.78,metal)
  band(b,p,2.04,3.82,.48,2.78,2.84,steel)
  for(const a of [0,pi]){
    const q=p.face(0,0,a)
    box(b,q,0,1.42,1.93,1.14,1.91,.042,metal)
    for(let i=0;i<14;i++)box(b,q,0,.62+i*.07,1.962,1,.045,.04,0x687d75)
    sign.wc(q,0,2.01,1.96,.79,.48)
  }
  for(const a of [pi/2,-pi/2]){
    const q=p.face(0,0,a)
    box(b,q,0,1.25,1.032,2.83,2.11,.042,metal)
    for(const u of [-.68,.68]){
      box(b,q,u,1.24,1.06,1.31,2.04,.04,steel)
      box(b,q,u+.5,1.12,1.13,.043,.54,.065,metal)
      sign.wc(q,u,1.75,1.087,.46,.28)
    }
  }
}

const shelters: [number,number,number,number,string][]=[
  // Roof centres from the April ortho. Heights sampled on the decoded tile.
  [-176.2,2.50,-135.2,4,'23'],[-162.7,2.715,-124.9,7,'600'],[-150,2.68,-115.5,10,'65 66 67'],
  [-177.7,2.296,-164.2,5,'75 717'],[-164.55,2.44,-165.1,8,'77 611'],[-151.4,2.525,-165.5,11,'61 64'],
  [-179.5,2.109,-199.1,0,''],[-166.45,2.228,-199.8,0,''],[-153.5,2.248,-200.6,12,'633N 643N'],
  [-67.9,1.929,-138,0,'']
]
function waiting(b: Batch,glass: Batch,sign: ReturnType<typeof graphics>){
  shelters.forEach(([x,y,z,n,lines],i)=>{
    const p=frame(x,y,z),half=i===9?2.16:4.26
    box(b,p,0,2.49,0,1.53,.1,half*2,metal)
    box(b,p,0,2.56,0,1.48,.055,half*2-.05,0xb7c9c7)
    for(const u of [-.72,.72])box(b,p,u,2.46,0,.055,.086,half*2,steel)
    for(let k=-2;k<=2;k++){
      const v=k*(half-.12)/2
      b.post(p.at(-.58,-.12,v),.048,2.62,metal)
      box(b,p,0,2.41,v,1.42,.09,.062,metal)
      if(Math.abs(k)===2)b.post(p.at(.57,-.12,v),.045,2.62,metal)
    }
    for(const v of [-half+.12,half-.12]){
      box(glass,p,0,1.32,v,1.13,2.13,.018,0x95c1c5)
      box(b,p,0,1.23,v,1.15,.049,.03,lip)
    }
    box(glass,p,-.58,1.32,0,.016,2.14,2*half-.24,0x95c1c5)
    for(const h of [.24,1.23,2.37])box(b,p,-.58,h,0,.05,.05,2*half-.2,h===1.23?lip:metal)
    for(const v of [-1.17,1.17])box(b,p,-.25,.18,v,.32,.56,.091,metal)
    for(let k=0;k<4;k++)box(b,p,-.42+.108*k,.49,0,.099,.062,3.55,0xb18356)
    const end=p.face(0,half-.1,0)
    box(b,end,0,1.33,0,1.11,1.98,.12,metal)
    sign.transit(end,0,1.34,.067,1,1.81)
    if(n){
      const label=sign.bay(i,n,lines)
      box(b,p,0,2.94,half-.25,1.58,.74,.15,metal)
      for(const a of [0,pi])label(p.face(0,half-.25,a),0,2.94,.081,1.51,.67)
    }
  })
}

// The two groups stop short of the gap in the south apron. Each third
// coordinate is the tile elevation at the centre, before sinking the foot.
const tubs=[
  [-123.57,-92.02,2.286],[-121.25,-92.14,2.271],[-119.23,-92.25,2.252],
  [-117.2,-92.36,2.232],[-115.17,-92.47,2.221],[-112.71,-92.6,2.201],
  [-110.47,-92.72,2.181],[-108.44,-92.82,2.166],[-106.2,-92.94,2.143],
  [-104.18,-93.05,2.13],[-102.29,-93.15,2.119],[-100.34,-93.26,2.167],
  [-94.62,-93.56,2.092],[-92.45,-93.68,2.078],[-90.43,-93.78,2.07],
  [-87.82,-93.92,2.059],[-85.94,-94.02,2.06]
]
function apron(b: Batch){
  tubs.forEach(([x,z,y],i)=>{
    const p=frame(x,y,z)
    box(b,p,0,.22,0,.96,.64,.96,0x817e73)
    box(b,p,0,.56,0,1.04,.1,1.04,stone)
    box(b,p,0,.615,0,.92,.026,.92,0x4c4334)
    for(let j=0;j<7;j++){
      const a=j*2.4+i,r=j===0?0:.29
      const u=Math.cos(a)*r,v=Math.sin(a)*r,h=.81+.11*Math.sin(a*7)
      b.post(p.at(u,.59,v),.13,h-.59,0x485933,.215,6)
      b.post(p.at(u,h,v),.215,.17,[0x788b41,0x93a954,0x648047][(i+j)%3],.005,6)
    }
  })
  // Flush two-tone stone inlay. Fit the local crossfall over ten metres.
  const point=(x: number,z: number,h=0): Vertex=>[-108.22+x,2.206-.0075*x+.001*z+h,-105.23+z]
  const p=frame(-108.22,0,-105.23,.052)
  function corner(x: number,z: number){
    const [u,,v]=p.at(x,0,z)
    return point(u-p.x,v-p.z)
  }
  for(let i=0;i<10;i++)for(let j=0;j<10;j++){
    const x=i-5,z=j-5
    b.quad(corner(x,z),corner(x,z+1),corner(x+1,z+1),corner(x+1,z),
      [0x807f7b,0x868582,0x898781][(i*7+j*j)%3])
  }
  const arc=(a: number,r: number)=>point(Math.cos(a)*r,Math.sin(a)*r,.008)
  for(let i=0;i<48;i++){
    const a=pi*i/24,c=pi*(i+1)/24
    b.quad(arc(a,4.7),arc(c,4.7),arc(c,4.91),arc(a,4.91),0xd6c9b3)
  }
  const peak=point(.54,-4.76,.008),l=point(-4.76,-.55,.008),r=point(4.76,.55,.008)
  triangle(b,peak,r,l,0xafa18e)
  for(const [a,c] of [[peak,l],[peak,r],[l,r],[point(0,0,.008),point(-.54,4.76,.008)]])
    b.beam(a,c,.4,.014,0xd6c9b3)
}

export function createTori(){return complete(toriSteps())}
export function* toriSteps(){
  const root=group('Rautatientori'),b=new Batch(),glass=new Batch(),sign=graphics()
  apron(b)
  yield
  grill(b,sign)
  restroom(b,sign)
  yield
  waiting(b,glass,sign)
  yield* b.adding(root,paint(),'Tori · kioski ja katokset',true)
  yield* glass.adding(root,paint({transparent:true,forceSinglePass:true,opacity:.18,depthWrite:false}),'Tori · lasi')
  const lettering=sign.add(root)
  // Warm light leaking past the south and east service windows.
  const lamps:readonly Lamp[]=[[-68.25,4.24,-124.9,6.7,26,1,.46,.135],[-65.85,4.27,-128.14,6.6,22,1,.46,.135]]
  return {group:root,lamps,
    update(ctx: {night?: number}){lettering.color.setScalar(.93+.37*(ctx.night??0))},
    dispose(){
      sign.map.dispose()
      for(const child of root.children){
        if(!(child instanceof T.Mesh))continue
        const material:unknown=child.material
        if(material instanceof T.Material)material.dispose()
      }
      root.userData.dispose()
    }}
}
