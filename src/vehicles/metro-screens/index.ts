import * as T from 'three'
import {stockGeometry,type MetroStock} from '../metro-stock.js'
import type {Batch} from '../artic/geometry.js'
import type {Picture,Slide} from './programme.js'

const sides=[-1,1]
const WIDE=.354,HIGH=.63,Y=2.652
/** The middle of a screen: across from the middle of the car, and along from the middle of the door.
 * The M300 has pillars at its doors, so its screens hang on the side of them that faces the seats. */
const middle=(stock:MetroStock)=>stock==='M300'?{across:1.14,along:1.012}:{across:1.254,along:.785}
/** The corners of the picture beside a door, from the lower left as people see it. */
export function screenCorners(stock:MetroStock,side:number,door:number){
  const {across,along}=middle(stock)
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]):T.Vector3Tuple=>
    [side*(across+u*WIDE/2),Y+v*HIGH/2,door+side*(along+.035)])
}
/** The picture faces the seats. The removable back faces the doorway. */
export function screenCase({box,strip}:Batch,stock:MetroStock,side:number,door:number){
  const {across,along}=middle(stock),z=door+side*along,x=side*across
  box(0x292e31,x,Y,z,.4,.69,.058,'glow')
  const panel=(colour:number,w:number,h:number,y:number,d:number)=>{
    const row=(v:number):T.Vector3Tuple[]=>sides.map(a=>[x+side*a*w/2,Y+y+v,z+side*d])
    strip(colour,row(-h/2),row(h/2),'glow')
  }
  panel(0x2d6f9e,WIDE,HIGH,0,.031)
  // The charcoal rim of the case shows through around the service panel.
  panel(0x9ca3a5,.372,.656,0,-.031)
  for(const y of [.224,.254])panel(0x343b3e,.25,.015,y,-.033)
  // Fold a steel strap from the back into the door post. Its top
  // flange meets the service panel along the full width of the strap.
  const post=door+side*(stock==='M300'?.93:.748)
  const span=(y:number,d:number):T.Vector3Tuple[]=>[-.068,.19].map(u=>[x+side*u,Y+y,z-side*d])
  const bracket=(y:number):T.Vector3Tuple[]=>[
    ...span(y,.069),[side*1.445,Y+y,post]]
  strip(0x4c5459,bracket(-.054),bracket(.019),'glow')
  strip(0xc1c5c6,span(.019,.069),span(.038,.031),'glow')
}

const WIDTH=432,HEIGHT=768,BAND=214
const address=(name:Picture)=>new URL(`../../adverts/ruutu${name}.webp`,import.meta.url)

export interface Stop {fi:string;sv:string;here:boolean;last:boolean}

/** The working screens of the train that the player rides. All of them show one picture, so they share a texture. */
export function trainScreens(stock:MetroStock,sections:readonly {readonly group:T.Object3D}[]){
  const canvas=document.createElement('canvas')
  canvas.width=WIDTH;canvas.height=HEIGHT
  const c=canvas.getContext('2d')!
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=new T.MeshBasicMaterial({map,toneMapped:false})
  const {centres,doors}=stockGeometry(stock)
  // The model lists its cars from the leading cab, and its doors from the other end.
  const meshes=[...sections].reverse().map(({group:car},i)=>{
    const p:number[]=[],uv:number[]=[],index:number[]=[]
    for(const s of doors.slice(i*3,i*3+3))for(const side of sides){
      const n=p.length/3
      p.push(...screenCorners(stock,side,centres[i]-s).flat())
      uv.push(0,0,1,0,1,1,0,1)
      index.push(n,n+1,n+2,n,n+2,n+3)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    const mesh=new T.Mesh(g,material)
    mesh.name='screens'
    car.add(mesh)
    return mesh
  })
  const loaded=new Map<Picture,ImageBitmap|undefined>()
  let shown='',now:{slide:Slide;stop:Stop}|undefined,gone=false
  function picture(name:Picture){
    if(!loaded.has(name)){
      loaded.set(name,undefined)
      void fetch(address(name)).then(r=>r.ok?r.blob():Promise.reject(Error(r.statusText))).then(blob=>createImageBitmap(blob)).then(image=>{
        if(gone)return image.close()
        loaded.set(name,image)
        shown=''
        if(now)show(now.slide,now.stop)
      }).catch(()=>{/* The stop is still shown. */})
    }
    return loaded.get(name)
  }
  function text(label:string,x:number,y:number,size:number,ink:string,width=WIDTH-48,weight='bold'){
    c.fillStyle=ink
    c.font=`${weight} ${size}px Arial, sans-serif`
    const w=c.measureText(label).width
    if(w>width)c.font=`${weight} ${size*width/w}px Arial, sans-serif`
    c.fillText(label,x,y)
  }
  /** Lines of at most `width`, broken between words. */
  function wrap(label:string,x:number,y:number,size:number,ink:string,width:number){
    c.font=`${size}px Arial, sans-serif`
    let row=''
    for(const word of label.split(' ')){
      if(row&&c.measureText(row+' '+word).width>width){text(row,x,y,size,ink,width,'normal');y+=size*1.25;row=word}
      else row=row?row+' '+word:word
    }
    text(row,x,y,size,ink,width,'normal')
  }
  function show(slide:Slide,stop:Stop){
    now={slide,stop}
    const key=[slide.picture,...slide.lines,stop.fi,stop.here,stop.last].join('|')
    if(key===shown)return
    shown=key
    const image=picture(slide.picture)
    // The stop comes first, whatever is sold below it.
    c.textAlign='left'
    c.fillStyle='#0d2238'
    c.fillRect(0,0,WIDTH,BAND)
    text(stop.last?'Pääteasema / Ändstation':stop.here?'Asema / Station':'Seuraava / Nästa',24,50,27,'#9cc3e8',undefined,'normal')
    text(stop.fi,24,118,58,'#ffffff')
    text(stop.sv,24,170,38,'#d3e4f4',undefined,'normal')
    c.fillStyle='#ff7a1a'
    c.fillRect(0,BAND-8,WIDTH,8)
    if(image)c.drawImage(image,0,BAND,WIDTH,HEIGHT-BAND)
    else{c.fillStyle='#12304c';c.fillRect(0,BAND,WIDTH,HEIGHT-BAND)}
    if(image)write(slide)
    map.needsUpdate=true
  }
  function write({picture,lines,done}:Slide){
    const [a='',b='']=lines
    if(picture==='paivitys'){
      text(a,26,BAND+170,150,'#ffffff')
      c.fillStyle='#3b2a78'
      c.fillRect(28,BAND+436,WIDTH-56,16)
      c.fillStyle='#ff8a3c'
      c.fillRect(28,BAND+436,(WIDTH-56)*(done??0)/100,16)
    }else if(picture==='ohita'){
      c.fillStyle='#f3f4f6'
      c.fillRect(WIDTH-258,BAND+432,234,62)
      c.textAlign='center'
      text(a,WIDTH-141,BAND+473,28,'#16181c',210)
      c.textAlign='left'
    }else if(picture==='sarja'){
      c.textAlign='center'
      text(a,WIDTH/2,BAND+432,34,'#f1e6cf')
      text(b,WIDTH/2,BAND+488,23,'#9fb4ba',undefined,'normal')
      c.textAlign='left'
    }else if(a){
      c.textAlign='center'
      wrap(a,WIDTH/2,BAND+434,30,'#ffffff',WIDTH-56)
      c.textAlign='left'
    }
  }
  return {show,dispose(){
    gone=true
    for(const image of loaded.values())image?.close()
    for(const mesh of meshes){mesh.removeFromParent();mesh.geometry.dispose()}
    material.dispose()
    map.dispose()
  }}
}
export type TrainScreens=ReturnType<typeof trainScreens>
