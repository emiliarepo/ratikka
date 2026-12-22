import type {PassageLayout} from '../../parts/passage/layout.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import type {aaltoSigns} from './guide.js'

const carbon=0x18181a
const posts=[-2.09,-.705,.705,2.09]

export function connectorDoors(route:PassageLayout){
  const [upper]=route.flights
  return [{s:upper.s+upper.run+8.2,dir:1},{s:route.breaks.at(-3)!-.32,dir:-1}].map(({s,dir})=>({
    s,dir,leaves:posts.map(offset=>({s:s+dir*.6,offset,halfS:.664,halfOffset:.061})),
  }))
}

export function glazedDoors(route:PassageLayout,b:Batch,panes:Batch,signs:ReturnType<typeof aaltoSigns>){
  const doors=connectorDoors(route)
  for(const {s,dir,leaves} of doors){
    b.box(s,2.24,0,.24,1.1,4.32,carbon)
    b.box(s,.002,0,.21,.005,4.21,0x95978d)
    signs.face([s-.126,2.47,-2.16],[s-.126,2.47,2.16],.522,10)
    signs.face([s+.126,2.47,2.16],[s+.126,2.47,-2.16],.522,11)
    for(const {offset:d,halfOffset} of leaves){
      const x=s+dir*1.22,e=d-.022*Math.sign(d)
      b.box(s,0,d,.128,2.26,2*halfOffset,carbon)
      b.box(x,.044,e,.047,2.171,.053,carbon)
      for(const h of [.044,2.143])b.box((s+x)/2,h,e,1.22,.072,.062,carbon)
      panes.quad([s,.114,e],[x,.114,e],[x,2.149,e],[s,2.149,e],0xc7d4cb,[.16,.33,.15,.25])
      b.box(x-.164*dir,.78,e,.034,.6,.116,0x252423)
      for(let j=1;j<=6;j++)b.box(s+dir*j*.17,1.45,e,.06,.044,.014,0xd7d8d1)
    }
  }
  return doors[1].s
}

export function connectorWall(b:Batch,s:number,t:number,d:number,e:number,y:number,h:number,panel:boolean){
  const k=Math.sign(d)
  const point=(at:number,height:number,inset=0):Point=>[s+at*(t-s),height,d+at*(e-d)-k*inset]
  const strip=(low:number,high:number,inset:number,color:number,a:number,z:number)=>{
    b.quad(point(0,low,inset),point(1,low,inset),point(1,high,inset),point(0,high,inset),color,[a,a,z,z])
  }
  const span=Math.hypot(t-s,e-d),g=1-.011/span
  const joint=(bottom:number,top:number,tint:number,inset=.006)=>
    b.quad(point(g,bottom,inset),point(1,bottom,inset),point(1,top,inset),point(g,top,inset),tint)
  const wash=Math.cos((s+t)*.55)**4
  strip(-.06,.104,0,0x847e76,.42,1.06)
  if(k>0){
    strip(.104,.26,0,0xebeeda,1.73,1.29)
    strip(.26,.95,0,0xd3dccb,1.52,.62)
    strip(.95,1.86,0,0xb8c6b8,.79,.64)
    strip(1.86,2.59,0,0xb8c6b8,.64,.59+wash*.18)
    b.quad(point(0,2.59),point(1,2.59),point(1,h),point(0,y),0xb8c6b8,[.59+wash*.18,.59+wash*.18,.69,.79])
    joint(.104,h,0x737e79)
    if(panel)for(const z of [.63,2.28])joint(z,z+.091,0xd2c7af,.013)
    for(const z of [.69,.905]){
      strip(z-.019,z+.006,.111,0x816956,.36,1.29)
      strip(z+.006,z+.023,.111,0xc0ad94,1.52,.68)
      b.quad(point(.04,z,.111),point(.04,z,.02),point(.04,z-.12,.02),point(.04,z-.073,.111),0x6a645b)
    }
  }else{
    strip(.104,1.32,0,0xc2bdb5,.36,.63+wash*.25)
    strip(1.32,2.51,0,0xc2bdb5,.63+wash*.25,.41+wash*.31)
    b.quad(point(0,2.51),point(1,2.51),point(1,h),point(0,y),0xc2bdb5,[.41+wash*.31,.41+wash*.31,.22,.21])
    strip(1.317,1.327,.004,0x74716e,.67,.67)
    strip(2.506,2.518,.004,0x74716e,.63,.63)
    joint(.104,h,0x74716e)
    if(panel){
      const v=.092/span
      const vent=(low:number,high:number,inset:number,tint:number)=>
        b.quad(point(.5-v,low,inset),point(.5+v,low,inset),point(.5+v,high,inset),point(.5-v,high,inset),tint)
      vent(2.522,2.73,.005,0x292a2b)
      for(let j=0;j<5;j++)vent(2.54+j*.035,2.548+j*.035,.009,0x575654)
    }
  }
}

export function landingBoards(b:Batch,maps:Batch,signs:ReturnType<typeof aaltoSigns>,world:(p:Point)=>Point,
                              width:(s:number)=>{neg:number;pos:number},lift:number,door:number,aspect:number){
  const right=(x:number,y:number,d:number):Point=>[x,y,d-width(x).neg]
  const path=[door+.12,door+.42,door+1.01,door+1.63,door+2.18,lift-6.75,lift-2.9,lift-.23]
  for(let i=1;i<path.length;i++){
    const s=path[i-1],t=path[i]
    b.quad(right(s,2.426,.034),right(t,2.426,.034),right(t,3.027,.034),right(s,3.027,.034),carbon)
  }
  signs.strip(path.map(x=>right(x,2.47,.049)),.522,13)
  const frame=(x:number,y:number,v=.157):Point=>[x,y,width(x).pos-v]
  const start=lift-2.94,end=lift-5.06
  const screen=(s:number,t:number,y:number,h:number,inset:number,color:number)=>
    b.quad(frame(s,y,inset),frame(t,y,inset),frame(t,h,inset),frame(s,h,inset),color)
  for(const x of [start,(start+end)/2,end]){
    screen(x+.016,x-.016,0,1.94,.143,0x353639)
    screen(x+.008,x-.002,0,1.94,.149,0xbfb8a7)
  }
  for(const [i,s] of [start,(start+end)/2].entries()){
    const t=s+(end-start)/2,a=s-.026,c=t+.026
    screen(s,t,.744,1.965,.156,0x4f5053)
    screen(t,s,.746,1.965,.14,0x6a6b69)
    if(i===1){
      const p=(x:number,y:number)=>world(frame(x,y,.171))
      const [x,,z]=p(a,0),[u,,v]=p(c,0),h=Math.hypot(u-x,v-z)/aspect
      maps.quad(p(a,1.35-h/2),p(c,1.35-h/2),p(c,1.35+h/2),p(a,1.35+h/2),0xf3f8ff)
    }else signs.face(frame(a,.79,.171),frame(c,.79,.171),1.122,12)
  }
}
