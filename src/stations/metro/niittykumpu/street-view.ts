import type {Group} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {streetFront} from '../../parts/access/street-front.js'
import {Batch} from '../../parts/platforms/frame.js'
import {niittykumpuDoors,portals} from './access.js'
import {mallFronts} from './openings.js'

const sheet=[0xf1f2ee,0xe2e4e0,0xf6f6f2,0xc9cdca,0xeceeea],red=[0x8f2c1a,0x842716,0x983520]
const mesh=[0xe7eae3,0xd3ddc4,0xeef0ea,0xc2d2a6,0xdfe4d8]

/** Folded sheet, ribbon windows and the red recess around the Niitty doors. */
export function createMallStreet(group:Group){
  const art=new Batch(p=>p),walls=Batch.streetWall(p=>p),glass=new Batch(p=>p)
  const signs=concourseSigns(art,'Niittykumpu','Ängskulla')
  const wall=(name:keyof typeof mallFronts)=>{
    const [a,b]=mallFronts[name]
    return streetFront(art,walls,glass,a,b)
  }
  for(const [index,portal] of portals.entries()){
    const {letter,y}=portal,{x,z}=niittykumpuDoors[index].entrance
    const front=wall(letter),door=front.along(x,z)
    // The portal glazing already spans 3.4 m to each side of the door.
    const near=Math.max(0,door-3.45),far=Math.min(front.length,door+3.45)
    if(letter==='C'){
      const end=far+7.5
      front.panels({from:far,to:end,y:y-.35,height:3.35,depth:.09},.6,red)
      front.slab(0,end,y+3.45,.34,0,2.1,0xf0f0ec)
      front.slab(0,end,y+3.4,.05,.1,1.95,0xfff4d6,art)
      front.windows({from:end,to:front.length-.2,y:y-.35,height:3.05},1.3,0x5b7682)
      front.panels({from:end,to:front.length-.2,y:y+2.72,height:7.6,depth:.14},.55,sheet)
    }else{
      if(near>.2)front.windows({from:0,to:near,y:y-.35,height:3.05},1.3,0x5b7682)
      if(far<front.length-.2)front.windows({from:far,to:front.length,y:y-.35,height:3.05},1.3,0x5b7682)
      front.slab(0,front.length,y+3.45,.3,0,1.9,0xe9ebe7)
      front.slab(0,front.length,y+3.4,.05,.1,1.75,0xfff4d6,art)
    }
    front.panels({from:0,to:letter==='C'?far+7.5:front.length,y:y+(letter==='A'?4.85:3.85),height:letter==='A'?5.5:6.5,depth:.14},.55,sheet)
    // A free-standing Metro cube marks the way in from the pavement.
    const side=letter==='A'?front.at(door-3.1,y,2.4):front.at(door+3.1,y,2.8)
    const [ax,,az]=front.at(0,y),[bx,,bz]=front.at(1,y)
    signs.entrance({point:side,outward:Math.atan2(bx-ax,az-bz)-Math.PI/2,halfWidth:0},letter,true)
  }
  const north=wall('north'),{y}=portals[0]
  north.windows({from:.2,to:north.length,y:y-.3,height:3},1.3,0x5b7682)
  north.panels({from:.2,to:north.length,y:y+2.72,height:7.6,depth:.14},.55,sheet)
  const park=wall('park'),level=portals[1].y
  park.windows({from:.1,to:park.length,y:level-.35,height:3.05},1.3,0x5b7682)
  park.panels({from:.1,to:park.length,y:level+2.72,height:7.6,depth:.16},.7,mesh)
  const prow=wall('prow')
  prow.windows({from:0,to:prow.length,y:y-.45,height:3.15},1.3,0x5b7682)
  prow.panels({from:0,to:prow.length,y:y+2.72,height:7.6,depth:.14},.55,sheet)
  const release=[art.finish(group),walls.finish(group),glass.finish(group,.4),signs.finish(group)]
  return ()=>{for(const free of release)free()}
}
