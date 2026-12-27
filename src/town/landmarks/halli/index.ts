import {complete} from '../../../core/works.js'
import {pavilionId,torihaSteps,furnitureHit} from '../toriha/index.js'
import * as T from 'three'
import {Fn,abs,cos,exp,float,materialEmissive,positionLocal,property,sin,smoothstep,vec3} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {drawnPicture} from '../../../render/drawn.js'
import {Batch,group,paint,type Vertex} from '../../../render/mesh.js'
import {tents,trading,occupied} from './market.js'

export const replacedIds=['b741097',pavilionId]
const stone=0xb1a296,edge=0xd1c2a9,shadow=0x59423a,roof=0x53695e,cap=0x809180
const pi=Math.PI

// Broad panes carry an illustrated sky reflection over a dim display
// band. Keep the lamp gradient in pane space so it stays put on turns.
const one=float(1),dusk=number(),room=property('vec3','hallRoom')
const pane=Fn(()=>{
  const y=positionLocal.y,u=positionLocal.x.add(positionLocal.z).toVar()
  const shade=sin(u.mul(1.1)).mul(.24).add(cos(u.mul(3.1)).mul(.08)).add(.68).toVar(),off=y.sub(4.8).mul(.89).toVar()
  const lamp=exp(off.mul(off).negate()).toVar(),upper=smoothstep(8.1,9.3,y).toVar()
  const sky=smoothstep(4,6,y).sub(upper.mul(one.sub(smoothstep(9,11.9,y))))
  room.assign(materialEmissive.mul(shade).mul(lamp.mul(.85).sub(upper.mul(.15)).add(.42)))
  return painted.mul(sky.mul(.65).add(sin(u.mul(2).add(y)).mul(.14)).add(.72)).add(vec3(.11,.105,.08).mul(lamp).mul(shade))
})()
function texture(w: number,h: number,draw: (ctx: CanvasRenderingContext2D)=>void){
  const map=drawnPicture(w,h,draw)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
function masonry(){
  const map=texture(512,512,g=>{
    g.fillStyle='#be9381';g.fillRect(0,0,512,512)
    let seed=2062
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    for(let i=0;i<32;i++)for(let j=-1;j<11;j++){
      const x=Math.round((j+.5*(i%2))*51.2),y=i*16
      g.fillStyle=['#a95338','#ac5e43','#b36148','#994d39','#ae583d'][Math.floor(random()*5)]
      g.fillRect(x,y,49,14)
      g.fillStyle='#63382666';g.fillRect(x,y,49,2)
    }
    for(let i=0;i<24000;i++){
      g.fillStyle=i%2?'#46271f22':'#f5c5a526'
      g.fillRect(random()*512,random()*512,3,2)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}
function letters(){
  return texture(1024,192,g=>{
    g.textAlign='center';g.fillStyle='#ffc947'
    g.font='bold 72px Arial, sans-serif'
    g.fillText('HAKANIEMEN KAUPPAHALLI',512,74,990)
    g.fillStyle='#f8e5c4';g.font='bold 44px Arial, sans-serif'
    g.fillText('A S U S T E I T A     E L I N T A R V I K K E I T A',512,127,970)
    g.fillText('E K I P E R I N G     L I V S M E D E L',512,177,970)
  })
}

interface HallContext {
  clock?: number
  hour?: number
  night?: number
  walker?: {x: number; z: number} | null
}

export function hallContact(){
  let open=false
  return {blocks:(x:number,z:number)=>furnitureHit(x,z)||open&&occupied(x,z),
    update(ctx:HallContext){
      open=trading(ctx)&&!!(open||!ctx.walker||!occupied(ctx.walker.x,ctx.walker.z))
      return open
    }}
}

export function createHalli(options:{stalls?:boolean}={},contact=hallContact()){
  return complete(halliSteps(options,contact))
}
export function* halliSteps({stalls=true}:{stalls?:boolean}={},contact=hallContact()){
  const root=group('Hakaniemen kauppahalli'),hall=group('Hämeentie 1a')
  hall.position.set(265.19,0,-1126.44)
  hall.rotation.y=Math.atan2(.5946,.804)
  root.add(hall)
  const b=new Batch(),brick=new Batch(),glass=new Batch(),sign=new Batch()
  const glow=new Batch(),lightUV: number[]=[]
  const uv: number[]=[],labels: number[]=[],map=masonry(),name=letters()
  function wall(x: number,z: number,a: number){
    const c=Math.cos(a),s=Math.sin(a),p={x,y:0,z,tx:-s,tz:-c}
    const at=(u: number,h: number,d: number): Vertex=>[x+c*u+s*d,h,z-s*u+c*d]
    const box=(u: number,h: number,d: number,w: number,H: number,D: number,color: number)=>b.axis(p,u,h,-d,w,H,D,color)
    function panel(batch: Batch,u: number,y: number,w: number,h: number,d: number,color: number){
      const l=u-w/2,r=u+w/2
      batch.quad(at(l,y,d),at(r,y,d),at(r,y+h,d),at(l,y+h,d),color)
    }
    function surface(w: number,h: number){
      panel(brick,0,2.95,w,h-2.95,0,0xffffff)
      uv.push(0,0,w/2.85,0,w/2.85,(h-2.95)/2.88,0,(h-2.95)/2.88)
      box(0,1.48,-.06,w,3.04,.16,0x776b66)
      box(0,3,.01,w,.18,.16,stone)
      box(0,4.92,.025,w,.18,.11,stone)
      box(0,h-.68,.025,w,.19,.24,shadow)
      box(0,h-.5,.04,w,.21,.38,stone)
      box(0,h-.31,.07,w,.19,.46,edge)
      box(0,h-.12,.06,w,.2,.53,roof)
    }
    function ribbon(u: number,width: number,n: number,y=9.57,h=2.14){
      box(u,y-.07,.1,width+.32,.16,.4,stone)
      box(u,y+h+.09,.03,width+.18,.17,.22,stone)
      panel(b,u,y,width,h,.028,shadow)
      for(let j=0;j<n;j++){
        const v=u+width*((j+.5)/n-.5),w=width/n-.18
        panel(glass,v,y+.08,w,h-.15,.05,j%3===0?0x38545c:0x49636e)
        panel(b,v,y+h*.79,w,.066,.082,edge)
        if(j)box(v-width/n*.5,y+h/2,.067,.17,h,.19,0x9d5037)
      }
    }
    function arch(u: number,r: number,portal=false,base=2.87){
      const y=portal?5.05:5.48,frame=portal?0x635046:0xd9d4bd
      panel(glow,u,y-r-1.6,2*r+3,2*r+3,.31,0xffffff)
      lightUV.push(0,0,1,0,1,1,0,1)
      const pt=(t: number,w: number,d: number)=>at(u+Math.cos(t)*w,y+Math.sin(t)*w,d)
      panel(glass,u,base,2*r,y-base,.052,0x32424a)
      for(let i=0;i<20;i++){
        const t=i*pi/20,q=(i+1)*pi/20
        glass.quad(pt(t,r,.052),pt(q,r,.052),at(u,y,.052),at(u,y,.052),0x637b80)
        for(const [lo,hi,d,color] of [[r-.08,r+.04,.12,frame],[r+.04,r+.21,.13,shadow],
          [r+.21,r+.36,.15,i%2?0xa9593c:0x99432a],[r+.36,r+.46,.17,portal?stone:0x853825]]){
          b.quad(pt(t,lo,d),pt(t,hi,d),pt(q,hi,d),pt(q,lo,d),color)
        }
      }
      for(const side of [-1,1]){
        box(u+side*(r+.1),(y+base)/2,.1,.24,y-base,.16,shadow)
        box(u+side*(r+.25),y,.17,.63,.24,.46,edge)
        box(u+side*(r+.24),(y+base)/2,.15,.19,y-base,.25,portal?stone:0x9f4f3a)
      }
      for(let j=-3;j<=3;j++){
        const dx=r*j/3,h=y+Math.sqrt(Math.max(0,r*r-dx*dx))-base
        box(u+dx,base+h/2,.109,j%3?.068:.12,h,.12,frame)
      }
      for(const dy of [-1.52,-.65,0,.92]){
        const w=dy<=0?r:Math.sqrt(r*r-dy*dy)
        box(u,y+dy,.11,w*2,dy===0?.14:.067,.11,frame)
      }
      box(u,y+r+.29,.2,.33,.68,.26,edge)
      if(portal){
        for(const side of [-1,1])box(u+side*.88,base+1.07,.2,.13,2.14,.2,0x53392a)
        box(u,base+2.14,.2,1.95,.13,.21,0x53392a)
        for(const side of [-1,1])box(u+side*.13,base+1,.2,.057,.54,.07,0xd7b477)
      }
    }
    function entrance(width: number,base: number){
      surface(width,15.24)
      arch(0,2.14,true,base)
      ribbon(0,3.05,5,8.48,3.12)
      box(0,12.13,.14,width+.22,.22,.52,shadow)
      box(0,12.33,.18,width+.38,.24,.62,edge)
      for(let j=-1;j<=1;j++)panel(b,j*.64,13.2,.35,.76,.045,shadow)
      for(const side of [-1,1]){
        box(side*1.54,13.66,.08,.28,2.43,.31,0x90412e)
        box(side*1.54,15.22,.1,.41,.42,.49,stone)
      }
      box(0,15.34,.1,.68,.54,.45,stone)
    }
    function bays(width: number,count: number){
      surface(width,12.78)
      const step=width/count
      for(let j=0;j<count;j++){
        const u=(j+.5)*step-width/2
        arch(u,Math.min(1.98,step*.385))
        ribbon(u,step-.86,6)
      }
    }
    function lettering(y: number,w: number){
      panel(sign,0,y,w,w*.1875,.16,0xffffff)
      labels.push(0,0,1,0,1,1,0,1)
      for(let j=-2;j<=2;j++)box(j*w*.22,y+w*.08,0,.068,w*.2,.07,roof)
      for(const h of [.035,.092,.146])box(0,y+w*h,0,w,.061,.07,roof)
    }
    return {box,surface,bays,entrance,ribbon,arch,lettering,at}
  }
  // The registration ring is reduced to its long straight runs. Keep the
  // projecting portal blocks and the low, faceted courtyard rotunda.
  yield
  const right=pi/2
  for(const [x,z,a,w,base] of [[8.1,-2.96,pi,10.48,2.77],[47.68,-2.87,pi,10.56,2.82],
    [8.1,19.24,0,10.48,2.52],[47.37,44.43,0,10.38,3.18]]){
    const face=wall(x,z,a)
    face.entrance(w,base)
    for(const side of [-1,1]){
      const [u,,v]=face.at(side*w/2,0,-1.51)
      const flank=wall(u,v,a+side*right)
      flank.surface(3.04,15.24)
      flank.ribbon(0,1.54,2,8.48,3.12)
    }
  }
  for(const [x,z,a,w,n] of [[27.88,.26,pi,29.09,5],[26.55,16.16,0,26.43,5],
    [55.37,20.79,right,41.28,8],[39.77,20.97,-right,9.7,2]]){
    yield
    wall(x,z,a).bays(w,n)
  }
  for(const [x,z,a,w] of [[1.43,0,pi,2.87],[1.43,16.18,0,2.87],[54.2,.16,pi,2.52],
    [53.98,41.42,0,2.85],[40.97,41.42,0,2.45]]){
    const face=wall(x,z,a)
    face.surface(w,12.78);face.ribbon(0,1.57,2)
  }
  const end=wall(.08,8.09,-right)
  end.surface(16.22,12.94)
  for(const side of [-1,1]){
    end.ribbon(side*3.35,5.64,6)
    end.arch(side*3.35,2.04)
  }
  end.lettering(12.97,12.6)
  wall(27.88,.23,pi).lettering(12.96,14.4)

  const upper=wall(39.77,33.62,-right)
  upper.surface(15.6,12.78)
  for(const u of [-5,0,5])upper.ribbon(u,4.35,6)
  const rim=[[39.77,25.82],[37.49,25.82],[34,26.45],[31.18,28.46],[29.85,31.5],
    [29.97,34.93],[31.28,37.74],[33.99,39.99],[37.51,40.85],[39.44,40.85],[39.77,41.42]]
  for(let i=1;i<rim.length;i++){
    const [x,z]=rim[i-1],[u,v]=rim[i],w=Math.hypot(u-x,v-z)
    const face=wall((x+u)/2,(z+v)/2,Math.atan2(z-v,u-x))
    face.surface(w,9.29)
    if(w>1)face.ribbon(0,w-.33,3,3.17,4.87)
    b.quad([x,9.29,z],[u,9.29,v],[39.77,9.75,33.4],[39.77,9.75,33.4],roof)
  }
  function ridge(x: number,z: number,a: number,len: number,width: number,eave: number,peak: number){
    const {at,box}=wall(x,z,a)
    const l=len/2,w=width/2
    box(0,eave-.15,0,len,.29,width,shadow)
    for(const side of [-1,1]){
      const A=at(-l,eave,side*w),B=at(l,eave,side*w)
      const C=at(l-w*.55,peak,0),D=at(-l+w*.55,peak,0)
      b.quad(A,B,C,D,roof)
      for(let j=1;j<Math.floor(len/2.5);j++){
        const f=j/Math.floor(len/2.5)-.5
        b.beam(at(len*f,eave,side*w),at((len-width*.55)*f,peak,0),.064,.074,0x61776a)
      }
      const tip=side>0?C:D
      b.quad(at(side*l,eave,w),at(side*l,eave,-w),tip,tip,roof)
      b.beam(A,D,.11,.11,cap);b.beam(B,C,.11,.11,cap)
    }
    box(0,peak,0,len-width*.55,eave>14?.23:.16,eave>14?.33:.28,cap)
  }
  ridge(23.61,8.12,0,47.32,16.32,12.81,16.86)
  ridge(47.57,20.81,right,41.49,15.96,12.81,16.86)
  for(const [x,z] of [[8.1,8.14],[47.57,20.78]])ridge(x,z,right,x<10?22.27:47.42,10.56,15.18,16.86)
  for(const [x,z] of [[20,7],[34,7],[48,19],[48,31]]){
    const {box}=wall(x,z,0)
    box(0,16.63,0,1.32,1.64,1.17,roof)
    box(0,17.42,0,1.57,.14,1.46,cap)
  }
  yield
  const windows=paint({emissive:0xffa756})
  steady(dress(windows,{colorNode:pane,emissiveNode:room}),dusk)
  const halo=texture(128,128,g=>{
    const radial=g.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'#ffd492')
    radial.addColorStop(.59,'#ffb96489')
    radial.addColorStop(1,'#ffad4c00')
    g.fillStyle=radial;g.fillRect(0,0,128,128)
  })
  const spill=new T.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true})
  const lights=yield* glow.adding(hall,spill,'Valo')
  if(!lights)throw new TypeError('Empty market hall lighting geometry')
  lights.geometry.setAttribute('uv',new T.Float32BufferAttribute(lightUV,2))
  const text=paint({map:name,transparent:true,depthWrite:false,forceSinglePass:true,emissive:0xffb541,emissiveMap:name})
  yield* b.adding(hall,paint(),'Graniitti ja kupari',true)
  const bricks=yield* brick.adding(hall,paint({map}),'Tiilimuuraus',true)
  if(!bricks)throw new TypeError('Empty market hall masonry geometry')
  bricks.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  yield* glass.adding(hall,windows,'Ikkunat')
  const signs=yield* sign.adding(hall,text,'Valokirjaimet')
  if(!signs)throw new TypeError('Empty market hall lettering geometry')
  signs.geometry.setAttribute('uv',new T.Float32BufferAttribute(labels,2))
  let market: T.Object3D | null | undefined
  if(stalls){
    const batch=new Batch()
    tents(batch)
    market=yield* batch.adding(root,paint(),'Torikojut',true)
    if(!market)throw new TypeError('Empty market stall geometry')
    market.visible=false
  }
  yield
  const square=yield* torihaSteps(root,market)
  return {group:root,
    blocks:contact.blocks,
    update(ctx: HallContext){
      if(market)market.visible=contact.update(ctx)
      const night=ctx.night??0
      square.update(night)
      dusk.value=night
      windows.emissiveIntensity=night*.85
      lights.visible=night>.03
      spill.opacity=night*.24
      text.emissiveIntensity=.33+night*1.35
    },
    dispose(){
      square.dispose();map.dispose();name.dispose();halo.dispose()
      root.traverse(o=>{
        if(!(o instanceof T.Mesh))return
        const material:unknown=o.material
        if(material instanceof T.Material)material.dispose()
      })
      root.userData.dispose()
    }}
}
