import {cityGlass} from '../../buildings/glass.js'
import {Batch,group,paint,type Point} from '../../../render/mesh.js'
import {angle,doorLine,east,landing,portico,south,wingEnd} from './ground.js'
import {colonnade} from './portico.js'
import {stairs} from './stairs.js'
import {arch,block,light,metal,panel,rect,rose,shade,storey,triangle,type Plan} from './stone.js'

export {eduskuntaSurface} from './ground.js'
export const replacedIds=['b739664']
const copper=0x786c67,roof=0x8c7d76,steel=0x544d4b
const southEnd=-38.85,southRear=-38.69,northEnd=38.06,rear=-57.73
const court=[
  rect(-63.77,-45.84,-51.62,-38.16),rect(-63.77,-52.52,-27.64,-9.5),
  rect(45.84,63.77,-51.62,-38.16),rect(45.84,63.77,-27.7,-9.67)
]

// The end walls step inward at the service court. Fit each window to its wall.
function upperWindows(m:Batch,glass:Batch,warm:Batch,detail:boolean){
  for(const s of [-1,0,1]){
    const side=s!==0
    for(let i=0;i<(side?16:21);i++){
      const z=side?-6.5-i*3.23:rear
      const x=side?(s>0?northEnd:z< -42.87?southRear:southEnd):(i-10)*3.46
      const p=(u:number,y:number,d:number):Point=>side?[x+s*d,y,z+u]:[x+u,y,z-d]
      const face=(batch:Batch,w:number,a:number,b:number,d:number,c:number)=>{
        batch.quad(p(-w,a,d),p(w,a,d),p(w,b,d),p(-w,b,d),c)
      }
      for(const y of [21.37,26.28,31.16,35.17,39.58]){
        const h=y>38?1.67:2.17,w=side ? .65 : .575
        const pane=(i+Math.floor(y)+s)%5===0?warm:glass
        if(detail){
          face(m,w+.075,y-.085,y+h+.085,.035,0x645454)
          face(m,.036,y,y+h,.11,metal)
          face(m,w+.14,y-.16,y-.06,.125,light)
        }
        face(pane,w,y,y+h,.075,0x515e66)
      }
    }
  }
}

// RATU 2736 is one continuous building, including both low side wings.
function envelope(m:Batch){
  const west:Plan[]=[[-69.9,rear],[-43.49,rear],[-43.49,-42.87],[southRear,-42.87],[southRear,rear],[70.17,rear]]
  storey(m,[...west,[70.17,-3.02],[62.32,-3.02],[62.32,4.56],[70.17,4.56],[70.17,7.9],
    [wingEnd,7.9],[wingEnd,doorLine],[portico,doorLine],[portico,0],
    [-portico,0],[-portico,doorLine],[-wingEnd,doorLine],[-wingEnd,7.9],
    [-69.9,7.9]],court,7.5,18.5,rose,0xc0b1a7)
  storey(m,[...west,[70.17,-4.1],[-69.9,-4.1]],court,18.5,20,shade,roof)
  // Outer block around the chamber, with four inner light wells.
  const inner=[rect(-26.81,-17.07,-46.4,-32.84),rect(-26.81,-17.07,-28.5,-17.02),
    rect(16.48,26.21,-46.4,-32.84),rect(16.48,26.21,-28.5,-17.02)]
  const hall:Plan[]=[[southEnd,-42.87],[southRear,-42.87],[southRear,rear],[northEnd,rear],[northEnd,-4.1],
    [southEnd,-4.1]]
  storey(m,hall,[...inner,rect(-15.9,15.9,-43.1,-15.2)],20,44.4,rose,roof)
  const rim=[rect(southRear+.42,northEnd-.42,rear+.46,-4.56)]
  storey(m,hall,rim,44.4,45.29,rose,steel)
  storey(m,hall,rim,45.29,45.4,steel,steel)
  m.quad([-15.9,38.08,-43.1],[-15.9,38.08,-15.2],[15.9,38.08,-15.2],[15.9,38.08,-43.1],copper)
  for(const s of [-1,1]){
    const x=s>0?northEnd:southEnd
    const a=31.12*s,w=Math.abs(x-a)
    // Ends of the cornice wrap around the two returns of the main hall.
    block(m,(x+a)/2,w+.39,37.52,37.91,-4.1,-3.78,light,'back')
    block(m,x,.39,37.52,37.91,rear+.06,-4.12,light)
  }
  block(m,-.32,77,37.52,37.91,rear-.21,rear+.05,light)
}

function wings(m:Batch,glass:Batch,warm:Batch,detail:boolean){
  for(const s of [-1,1]){
    const x=s*28.8
    block(m,x,6.53,18.36,18.63,7.87,11.32,light,'top')
    block(m,x,6.6,18.63,18.78,7.88,11.39,copper)
    panel(m,x,3.01,landing,17.78,11.28,0x362d2b)
    for(const k of [-1,1]){
      block(m,x+k*1.52,.27,landing,17.78,11.23,11.5,light,'top','base')
      panel(glass,x+k*.64,1.2,15.52,17.55,11.33,0x47535c)
    }
    block(m,x,3.31,17.78,17.98,11.23,11.52,light)
    const end=s>0?70.17:69.9,span=end-wingEnd,centre=s*(end+wingEnd)/2
    block(m,centre,span+.08,18.31,18.55,7.83,8.06,light,'top')
    block(m,centre,span+.16,18.55,18.64,7.82,8.11,copper)
    for(let j=0;j<11;j++){
      const u=s*(33.49+j*3.42),base=j===0?14.34:12.06
      arch(m,u,16.18,7.97,.64,.82,.16,detail?9:5)
      panel(m,u,1.28,base,16.18,7.97,metal)
      panel(j%4===0?warm:glass,u,1.1,base+.14,16.11,8.01,0x454e56)
      panel(m,u,.055,base,16.18,8.05,metal)
      panel(m,u,1.23,15.03,15.1,8.06,metal)
      if(detail)for(const d of [-1,1])block(m,u+d*.73,.18,base,16.18,7.94,8.13,light)
    }
    const u=s>0?70.21:-69.94
    for(let j=0;j<17;j++){
      const v=-6.4-j*3.1
      glass.quad([u,14.4,v-.78],[u,14.4,v+.78],[u,17.31,v+.78],[u,17.31,v-.78],0x454c4e)
      glass.quad([u,18.71,v-1.42],[u,18.71,v+1.42],[u,19.84,v+1.42],[u,19.84,v-1.42],0x4e575d)
    }
  }
}

function lantern(m:Batch,glass:Batch,detail:boolean){
  const n=detail?32:16
  const p=(i:number,r:number,y:number):Point=>[.15+Math.cos(i*Math.PI*2/n)*r,y,-30.19+Math.sin(i*Math.PI*2/n)*r]
  for(let i=0;i<n;i++){
    const j=i+1
    m.quad(p(i,12.9,38.08),p(j,12.9,38.08),p(j,6.3,42.7),p(i,6.3,42.7),copper)
    glass.quad(p(i,6.3,42.7),p(j,6.3,42.7),p(j,6.3,47.05),p(i,6.3,47.05),0x52636c)
    m.beam(p(i,6.32,42.7),p(i,6.32,47.2),.2,.23,metal)
    m.quad(p(i,6.3,47.05),p(j,6.3,47.05),p(j,6.55,47.15),p(i,6.55,47.15),copper)
    m.quad(p(i,6.55,47.15),p(j,6.55,47.15),p(j,6.55,47.4),p(i,6.55,47.4),metal)
    triangle(m,p(i,6.55,47.4),p(j,6.55,47.4),[.15,48.1,-30.19],roof)
  }
  for(const s of [-1,1])block(m,s*21.43,4.9,44.4,s>0?47.05:46.5,-16.93,-12.1,shade,'base')
  if(detail)for(let i=-8;i<=8;i++){
    const x=i*3.67
    m.quad([x-1,44.4,-7],[x+1,44.4,-7],[x+1,45.32,-8],[x-1,45.32,-8],0x78838a)
    m.quad([x-1,45.32,-8],[x+1,45.32,-8],[x+1,44.4,-9],[x-1,44.4,-9],steel)
    for(const u of [x-1,x+1])triangle(m,[u,44.4,-9],[u,45.32,-8],[u,44.4,-7],steel)
  }
}

export function createEduskunta(quality=1){
  const root=group('Eduskuntatalo'),detail=quality>0
  root.position.set(east,0,south)
  root.rotation.y=angle
  const stone=new Batch(),glass=new Batch(),warm=new Batch()
  envelope(stone)
  upperWindows(stone,glass,warm,detail)
  wings(stone,glass,warm,detail)
  lantern(stone,glass,detail)
  colonnade(stone,glass,warm,detail)
  stairs(stone,detail)
  const granite=paint(),windows=cityGlass(paint()),lights=cityGlass(paint())
  stone.add(root,granite,'Arkadianmäki · graniitti',true)
  glass.add(root,windows,'Eduskuntatalo · lasi')
  warm.add(root,lights,'Eduskuntatalo · valot')
  function update(night:number,_clockSeconds:number){
    granite.emissive.setHex(0xffdbc2).multiplyScalar(.008+.055*night)
    lights.emissive.setHex(0xffb46a).multiplyScalar(.49*night)
    windows.emissive.setHex(0x586776).multiplyScalar(.04*night)
  }
  function dispose(){
    root.removeFromParent()
    root.userData.dispose()
    granite.dispose();windows.dispose();lights.dispose()
  }
  update(0,0)
  return {group:root,update,dispose}
}
