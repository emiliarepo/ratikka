import {BufferGeometry,Color,Float32BufferAttribute,type Matrix4} from 'three'
import type {StreetPerson} from './index.js'
import {sides,V,type Part} from './kit.js'
import {POLES,type Stance} from './body/pose.js'

/** From the bottom of a paper bag to the hand. */
const GRIP=.415
/** How far a walking pole leans, with its tip behind the hand. */
const LEAN=.5
const bags=[0xc9c3b4,0xc9a14a,0xa9794f,0x33584c,0xcdb893]
export function purchase(id:number){return (Math.imul(id,0x9e3779b1)>>>16)%12}

export function shopping(p:StreetPerson){
  p.routine='shopping'
  const item=purchase(p.id)
  p.hands=item===0||item===1?undefined:item<5?{right:[.3,.86,-.09],left:[-.3,.86,-.09]}:
    item%2?{right:[.3,.86,-.09]}:{left:[-.3,.86,-.09]}
}

/** A paper bag that hangs from a hand at its middle: open above, with folded sides and a square bottom. */
function paper(){
  const at:number[]=[],tone:number[]=[]
  const quad=(a:number[],b:number[],c:number[],d:number[],ink:number,low=ink)=>{
    at.push(...a,...b,...c,...a,...c,...d)
    for(const t of [ink,ink,low,ink,low,low])tone.push(t,t,t)
  }
  // Height, half depth across the walk, half width along it, and how far the narrow sides fold in.
  const rows=[[.335,.056,.157,.034],[.17,.076,.166,.016],[.03,.074,.163,.004],[0,.068,.156,0]]
  const ring=([y,x,z,fold]:number[])=>[[x,-z],[0,fold-z],[-x,-z],[-x,0],[-x,z],[0,z-fold],[x,z],[x,0]].map(([u,v],i)=>[u*(i%4===3?1.09:1),y,v])
  const shade=[.9,.72,1,.97,.72,.9,1,.97]
  for(let j=0;j<3;j++){
    const a=ring(rows[j]),b=ring(rows[j+1])
    for(let i=0;i<8;i++){
      const k=(i+1)%8
      quad(a[k],a[i],b[i],b[k],shade[i]*(j===1?1:.95),shade[i]*(j===2?.72:1))
      // The inside of the rim, dark towards the bottom.
      if(!j)quad(a[i],a[k],b[k],b[i],.5,.12)
    }
  }
  const foot=ring(rows[3])
  quad(foot[0],foot[2],foot[4],foot[6],.5)
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(at,3))
  geometry.setAttribute('color',new Float32BufferAttribute(tone,3))
  geometry.setIndex(Array.from({length:at.length/3},(_,i)=>i))
  geometry.computeVertexNormals()
  return geometry
}

export function errands(part:Part){
  const bag=part(24,({add,rod})=>{
    add(paper())
    // The cords of both sides meet in the fist.
    const cord=new Color(.7,.7,.7),way=[[.053,.325,-.062],[.03,.388,-.05],[.005,GRIP,-.03],[.005,GRIP,.03],[.03,.388,.05],[.053,.325,.062]]
    for(const s of sides)for(let i=1;i<way.length;i++){
      const [a,b]=[way[i-1],way[i]].map(([x,y,z])=>new V(s*x,y,z))
      rod(cord,a,b,.0035,.0035,4)
    }
  })
  const box=part(64,({box})=>box(0xffffff,0,0,0,1,1,1))
  const steel=0x5d686b,red=0xe63326
  /** `palms` is where the left and the right hand are, in metres in the frame of the person, who is `size` times as large as the usual body. */
  return (base:Matrix4,p:StreetPerson,time:number,palms:Stance['palms'],size:number)=>{
    switch(p.routine){
      case 'shopping':{
        const item=purchase(p.id)
        if(item<2)break
        for(const side of [-1,1]){
          if(side<0?!p.hands?.left:!p.hands?.right)continue
          const [x,y,z]=palms[side<0?0:1],ink=bags[(item+side+((p.id>>>5)%5))%5]
          if(item===10&&p.id&8){
            box(base,0xc79962,x,y-.14,z,0,0,0,.17,.18,.4)
            box(base,0xeee7d9,x,y-.14,z,0,0,0,.174,.184,.045)
            continue
          }
          // It swings about the hand that holds it.
          bag(base,ink,x,y-GRIP,z,-.5*(z+.05),.06*side,0)
          // The end of a loaf looks out.
          if(item===11)box(base,0xb98246,x,y-.09,z-.06,.09,0,-.05,.056,.34,.056)
        }
        break
      }
      case 'poles':
        for(const [x,y,z] of palms){
          const half=POLES*size/2
          box(base,steel,x,y-half,z+half*Math.tan(LEAN),-LEAN,0,0,.018,2*half/Math.cos(LEAN),.018)
          box(base,red,x,y,z,-LEAN,0,0,.032,.15,.032)
        }
        break
      case 'pulkka':
        box(base,red,0,.08,1.14,0,0,0,.48,.12,.87)
        for(const side of [-1,1])box(base,red,side*.22,.15,1.14,0,0,0,.04,.16,.86)
        box(base,steel,.13,.51,.5,-Math.atan2(.44,.78),0,-Math.atan2(.26,Math.hypot(.78,.44)),.024,Math.hypot(.78,.44,.26),.024)
        break
      case 'kick':
        for(const side of [-1,1]){
          box(base,steel,side*.22,.045,-.26,0,0,0,.048,.06,1.65)
          box(base,red,side*.22,.53,-.39,0,0,0,.04,.98,.04)
        }
        box(base,steel,0,1,-.39,0,0,0,.62,.045,.045)
        box(base,0xd39853,0,.45,-.66,0,0,0,.49,.065,.43)
        break
      case 'sweep':case 'shovel':{
        const snow=p.routine==='shovel',z=-.63+.19*Math.sin(time*3)
        box(base,0xbc8e58,0,.69,z+.19,.29,0,0,.043,1.35,.043)
        if(!snow)box(base,steel,0,.11,z,-.36,0,0,.48,.2,.09)
        else{
          // Six thin strips follow the curve up from the steel cutting edge.
          box(base,steel,0,.014,z-.2,0,0,0,.5,.016,.045)
          for(let i=0;i<6;i++){
            const angle=(i+.5)*Math.PI/12
            box(base,red,0,.23-.215*Math.cos(angle),z-.19+.215*Math.sin(angle),-angle,0,0,.5,.014,.061)
          }
        }
      }
    }
  }
}
