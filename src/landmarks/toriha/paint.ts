// One sheet for the pavilion, hand-painted cloth and chalk slates.
// All marks are original. No aerial or photographic pixels in the client.
import * as T from 'three'
import {Batch,paint,type Vertex} from '../../view/mesh.js'

const cream='#fff0c8'
function draw(g: CanvasRenderingContext2D){
  function rect(x: number,y: number,w: number,h: number,ink: string | CanvasGradient){
    g.fillStyle=ink
    g.fillRect(x,y,w,h)
  }
  function text(label: string,x: number,y: number,w: number,font: string,ink=cream){
    g.textAlign='center'
    g.fillStyle=ink
    g.font=font
    g.fillText(label,x,y,w)
  }
  function oval(x: number,y: number,w: number,h: number,a: number,ink: string){
    g.beginPath()
    g.ellipse(x,y,w,h,a,0,Math.PI*2)
    g.fillStyle=ink
    g.fill()
  }
  // Opposite rooflines in smoked glass, with long reflected sky streaks.
  const sky=g.createLinearGradient(0,0,0,340)
  const stops: [number,string][]=[[0,'#83adc5'],[.36,'#c1d9d4'],[.57,'#668492'],[.79,'#263f4c'],[1,'#577280']]
  for(const [t,col] of stops)sky.addColorStop(t,col)
  rect(0,0,1024,340,sky)
  for(let i=0;i<8;i++){
    const x=i*143-44,y=80+39*Math.sin(i*2.35)
    rect(x,y,142,250,['#273e5090','#485b6f91','#855c508c','#3d5d6e91','#67483499'][i%5])
    rect(x,y,142,6,'#28394788')
    for(let j=0;j<5;j++)for(let k=0;k<6;k++){
      rect(x+10+26*j,y+19+32*k,14,23,(j+i*3+k*5)%11?'#18354771':'#f3ce8c88')
    }
  }
  rect(0,197,1024,143,'#10293785')
  for(let i=0;i<8;i++){
    rect(19+i*137,153,75,4,'#ffe7aacc')
    rect(30+i*137,164,50,2,'#ffe7aa80')
    rect(i*128,0,63,340,'#e1fff80a')
  }
  g.save()
  g.transform(1,0,-.52,1,0,0)
  for(const x of [104,332,703,981]){
    rect(x,0,39,340,'#ddffff15')
    rect(x+46,0,8,340,'#ddffff23')
  }
  g.restore()
  rect(0,344,1024,102,'#c72524')
  text('M  Hakaniemi   Hagnäs',452,421,852,'bold 90px Arial','#ffffff')
  rect(910,344,114,102,'#1b5281')
  text('C',967,423,90,'bold 86px Arial','#ffffff')
  rect(0,450,1024,78,'#ffd663')
  text('C   SULJETTU   /   STÄNGD',512,509,960,'bold 58px Arial','#352c27')

  for(let i=0;i<3;i++){
    const x=i*340+170,y=691
    rect(x-170,532,340,316,['#b44226','#19645c','#264867'][i])
    for(const h of [-137,-128,126,135])rect(x-170,y+h,340,3,cream)
    // Carved-print berry, apple and radish emblems flanked by grain.
    for(const side of [-1,1]){
      for(let j=0;j<6;j++){
        oval(x+side*(90+j*8),y+56-j*18,14,6,-side*.6,cream)
        oval(x+side*(116+j*7),y+57-j*18,6,12,side*.5,'#ffb93d')
      }
      oval(x+side*25,y-77,33,12,-side*.44,'#bccd75')
    }
    const fruit=['#ff9165','#ffd04f','#ff705b'][i]
    for(const side of [-1,1])oval(x+side*21,y-20,39,43,-side*.31,fruit)
    if(i===0)oval(x,y+3,34,32,0,fruit)
    oval(x-31,y-36,6,14,.55,cream)
    text(['MARJOJA','OMENIA','JUUREKSIA'][i],x,y+100,284,'bold 47px Georgia')
    rect(x-170,852,340,172,'#203c36')
    text(['4,–','3,50','2,–'][i],x,983,297,'italic bold 136px Georgia')
  }
}

export function sheet(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new TypeError('Canvas 2D context unavailable')
  draw(ctx)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=paint({map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:0})
  function layer(){
    const b=new Batch(),uv: number[]=[]
    return {
      panel(points: readonly [Vertex,Vertex,Vertex,Vertex],x: number,y: number,w: number,h: number,tint=0xffffff){
        b.quad(...points,tint)
        const l=x/1024,r=(x+w)/1024,t=1-y/1024,d=t-h/1024
        uv.push(l,d,r,d,r,t,l,t)
      },
      add(root: T.Object3D,name: string){
        const m=b.add(root,material,name)
        if(!m)throw new TypeError('Empty pavilion panel geometry')
        m.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
        return m
      }
    }
  }
  return {layer,map,material}
}
