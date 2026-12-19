import {Batch,type Point} from '../stations/frame.js'
import {aaltoEndHalf} from './apron.js'

const wall=0xe0ded8,black=0x262724,orange=0xd04121,skirt=0x9e9c95
type Sign=(a:Point,b:Point,h:number,row:number)=>void

export {aaltoRoofHeight,aaltoCrown,lightChannel,aaltoFasciaInset} from './canopy.js'
export function aaltoThreshold(solid:Batch,sign:Sign,index:number,front:number,s:number,run:number,z:number,lanes:2|3){
  const box=solid.box.bind(solid),breadth=lanes===3?4.65:3.34
  const mid=front+s*run/2,back=front+s*run
  // Paired deep grey ashlar sides tie into the high pale platform flanks;
  // the lower section is deliberately open through to the moving belts.
  for(const k of [-1,1]){
    const d=z+k*breadth/2
    box(mid,0,d,run,.25,.32,skirt)
    box(mid,.25,d,run,3.84,.26,wall)
    box(front,2.8,d,.26,.45,.28,orange)
  }
  const span=lanes===3?1.21:1.41
  for(let i=0;i<lanes;i++){
    const d=z+(i-(lanes-1)/2)*span
    const steps=Math.ceil(run/.281)
    for(let j=0;j<steps;j++)box(front+s*(j+.5)*run/steps,0,d,run/steps,(j+1)*.178,span-.13,0x545754)
    for(const k of [-1,1]){
      const e=d+k*(span/2-.04)
      solid.quad([front,.92,e],[back,3.07,e],[back,3.16,e],[front,1.01,e],0x2d3030)
      box(front,0,e,.11,.91,.08,0x656765)
    }
  }
  solid.quad([front,3.58,z-breadth/2],[back,4.88,z-breadth/2],[back,4.58,z+breadth/2],[front,3.89,z+breadth/2],0x9f6243,[.9,.75,.66,.76])
  box(front-s*.04,3.15,z,.14,.56,breadth,0x303332)
  const face=front-s*.12,w=breadth*.47
  sign([face,3.18,z-s*w],[face,3.18,z+s*w],.43,index+1)
}

export function aaltoEnd(solid:Batch,glass:Batch,sign:Sign,block:(x:number,z:number,radius:number)=>void,x:number,half:number){
  const ahead=x===0?-1:1,face=(d:number)=>x-d*ahead
  const box=solid.box.bind(solid)
  const width=aaltoEndHalf
  const p=(d:number,y:number,z:number):Point=>[face(d),y,z]
  for(const s of [-1,1]){
    const z=s*(half+width)/2,w=half-width
    solid.quad(p(0,0,width*s),p(0,0,half*s),p(0,4.18,half*s),p(0,4.18,width*s),0x302a2d,[.84,.68,1.27,1.15])
    box(face(.06),0,z,.12,.17,w,0x151819)
    for(let i=0;i<4;i++)box(face(.013),.18,s*(width+i*w/4),.021,3.98,.014,0x1e1b1e)
    for(const y of [.94,1.91,2.88,3.85])box(face(.013),y,z,.021,.015,w,0x1c1c1d)
    box(face(.056),2.02,z,.09,.19,.53,0x171b1c)
    box(face(.109),2.061,z,.036,.105,.425,0xffefd7)
    for(let i=0;i<3;i++){
      const d=s*(width+.027+i*.076)
      box(face(.086),0,d,.16,2.74,.048,0xc0c1ba)
      box(face(.172),.026,d,.018,2.61,.011,0x786f62)
    }
  }
  const centre=ahead>0?.9:.66
  glass.quad(p(.016,.09,centre-.58),p(.016,.09,centre+.58),p(.016,2.7,centre+.58),p(.016,2.7,centre-.58),
    0x7d9bac,[.87,.64,1.3,1.06])
  for(const z of [centre-.58,centre+.58]){
    box(face(.016),0,z,.113,2.736,.092,0x151719)
    box(face(.081),.12,z+.028,.016,2.57,.013,0x606666)
  }
  for(const y of [.034,2.607])box(face(.016),y,centre,.093,.092,1.16,0x141619)
  for(const z of [-.49,-.16,.16,.49])block(face(.04),centre+z,.18)
  for(let i=0;i<8;i++){
    const l=width*(i*.25-1),r=l+.25*width
    glass.quad(p(.021,3.32,l),p(.021,3.32,r),p(.021,4.27,r),p(.021,4.27,l),
      0x546a76,[1.12,1.28,.43,.48])
    box(face(.036),3.29,l,.117,1.05,.05,0x1d1d1e)
  }
  box(face(.08),2.696,0,.151,.655,width*2+.24,0x1f1f22)
  for(const side of [-1,1]){
    const l=side<0?-width:0,r=side<0?0:width
    const a=ahead>0?l:r,b=ahead>0?r:l
    sign(p(.182,3.014,a),p(.182,3.014,b),.291,0)
    sign(p(.182,2.738,a),p(.182,2.738,b),.276,ahead>0?1:2)
  }
  solid.quad(p(.23,2.692,-width),p(.23,2.692,width),p(.02,2.692,width),p(.02,2.692,-width),0xfff1d8)
  box(face(.005),0,0,.195,.015,width*2,0xa7a297)
}
