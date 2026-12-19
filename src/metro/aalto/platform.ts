import {Batch,type Point} from '../stations/frame.js'
import type {endSigns} from './guide.js'
import {aaltoEndHalf,endScreen} from './apron.js'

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

export function aaltoEnd(solid:Batch,glass:Batch,signs:ReturnType<typeof endSigns>,block:(x:number,z:number,radius:number)=>void,x:number,half:number){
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
  const campus=ahead>0,{centre,half:leaf,leaves,depth}=endScreen(campus)
  for(const z of leaves){
    const hinge=z<centre?1:-1,d=z+.043*hinge
    box(face(-.012),.005,z,.14,2.69,.097,0x151719)
    box(face(.063),.071,z+.024,.017,2.556,.009,0x747573)
    box(face(-depth),.014,d,.058,2.59,.061,0x131314)
    for(const y of [.05,2.519])box(face(-depth/2),y,d,depth,.081,.067,0x141519)
    glass.quad(p(-.04,.132,d),p(-depth,.132,d),p(-depth,2.52,d),p(-.04,2.52,d),0x6a868e,[.61,.91,1.31,.72])
    const handle=d+.071*hinge
    box(face(.17-depth),.78,handle,.038,.648,.033,0xdbcdb8)
    for(const h of [.81,1.37])box(face(.17-depth),h,(handle+d)/2,.041,.039,.096,0xcbc4ad)
    for(let i=0;i<8;i++){
      const v=-depth*(i+.48)/8
      box(face(v),1.25,d+.013*hinge,.057,.014,.006,0xd7d8ce)
    }
  }
  glass.quad(p(.016,.09,centre-leaf),p(.016,.09,centre+leaf),p(.016,2.6,centre+leaf),p(.016,2.6,centre-leaf),
    0x7d9bac,[.87,.64,1.3,1.06])
  for(const y of [.034,2.522])box(face(.016),y,centre,.093,.092,2*leaf,0x141619)
  box(face(.014),0,centre,.048,2.596,.04,0x151719)
  for(const z of [-.49,-.16,.16,.49])block(face(.04),centre+z,.18)
  for(let i=0;i<8;i++){
    const l=width*(i*.25-1),r=l+.25*width
    glass.quad(p(.021,3.18,l),p(.021,3.18,r),p(.021,4.27,r),p(.021,4.27,l),
      0x546a76,[1.12,1.28,.43,.48])
    box(face(.036),3.175,l,.117,1.16,.05,0x1d1d1e)
  }
  box(face(.08),2.585,0,.151,.621,width*2+.18,0x1f1f22)
  for(const lift of [true,false]){
    const split=centre-leaf,l=lift?split:-width,r=lift?width:split
    const a=campus?l:r,b=campus?r:l
    signs.face(p(.168,2.646,a),p(.168,2.646,b),.512,{campus,lift})
  }
  solid.quad(p(.23,2.584,-width),p(.23,2.584,width),p(.02,2.584,width),p(.02,2.584,-width),0xfff1d8)
  const before=face(.58),l=centre-leaf-.035,r=-width+.026
  for(let i=0;i<45;i++)for(let j=0;j<3;j++){
    const u=.32+j*.124,d=r+(i+.5)*(l-r)/45
    solid.quad(p(u-.03,.01,d),p(u,.01,d-.03),p(u+.03,.01,d),p(u,.01,d+.03),0xc4b49e,[.65,.53,1.31,1.64])
  }
  solid.quad([before,.006,l],[before,.006,r],p(.24,.006,r),p(.24,.006,l),0xfff1d3)
  box(face(.005),0,0,.195,.015,width*2,0xa7a297)
}
