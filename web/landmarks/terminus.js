import * as T from 'three'
import {createAsema} from './asema/index.js'
import {createTeatteri} from './teatteri/index.js'
import {createEliel} from './eliel/index.js'
import {createBussikatos} from './bussikatos/index.js'
import {createYard} from './yard/index.js'
import {traction} from './yard/line.js'
import {createLaiturikatos} from './laiturikatos/index.js'
import {createTravellers} from '../matkustajat/index.js'
import {createRaide} from '../raide/index.js'
import {createTrain} from '../lahijuna/index.js'

const c=Math.cos(.052),s=Math.sin(.052)
const services=[
  [2,'K','Kerava',60],[5,'I','Lentoasema',36],[7,'R','Riihimäki',59],
  [10,'P','Lentoasema',79],[13,'E','Kauklahti',11],[15,'U','Kirkkonummi',51],[18,'A','Leppävaara',63]
]
export function createTerminus(data,quality){
  const group=new T.Group(),station=createAsema(),theatre=createTeatteri()
  group.name='Rautatientori ja Elielinaukio'
  const yard=data?createYard(data):null,roof=createLaiturikatos(),front=createEliel(data?.supports||[])
  const bus=createBussikatos(),stock=[]
  const models=[station,theatre,bus,front,roof]
  if(yard){
    models.push(yard)
    for(const [index,line,destination,number] of services){
      const pad=data.pads[index-1],sm5=createTrain({line,destination,number,detail:quality>0?1:0})
      yard.group.add(sm5.group)
      sm5.group.position.set(pad.x,pad.y,pad.z)
      sm5.group.rotation.y=pad.yaw
      stock.push({sm5,pad})
    }
  }
  for(const item of models)group.add(item.group)
  const wires=yard?traction(yard.group,data):null
  const boards=yard?createRaide(data,stock):null
  if(boards)yard.group.add(boards.group)
  const posts=[...roof.columns,...wires?.bases||[],...boards?.posts||[]]
  const travellers=yard?createTravellers({stock,surface,blocks},data):null
  if(travellers)group.add(travellers.group)
  function update(ctx,p){
    const dist=Math.hypot(p.x+270,p.z+226)
    group.visible=dist<2260
    if(!group.visible)return
    station.update(ctx)
    front.update(ctx)
    theatre.update(ctx)
    bus.group.visible=dist<850
    if(bus.group.visible)bus.update(ctx)
    roof.group.visible=dist<1250
    if(roof.group.visible)roof.update(ctx)
    if(yard){
      yard.group.visible=dist<1040
      wires.mesh.visible=dist<620
      boards.group.visible=dist<620
      if(boards.group.visible)boards.update(ctx)
      travellers.update(ctx,p)
      for(const {pad,sm5} of stock){
        sm5.group.visible=dist<740
        if(sm5.group.visible)sm5.update({night:ctx.night,doors:1,side:pad.side,leading:true})
      }
    }
  }
  function surface(x,z,y){
    if(!yard||z> -144||z< -613||x< -392||x> -192)return null
    const u=(x+200)*c-(z+100)*s,v=(x+200)*s+(z+100)*c
    const q=yard.surface(x,z,y)
    if(!q||q.blocked)return q
    q.object=data
    // Leave the walker radius in front of the projecting station wings.
    // A precise tolerance is essential across the rotated platform edge.
    if(v> -167.04&&u< -81.66 || v> -182.64&&u< -89.66 ||
       v> -231.84&&u> -13.34 || v> -53.66){
      q.blocked=true;q.kind='wall'
    }
    if(u< -104.18 && v> -199.17 || u< -146.78 && v> -231.57){
      q.blocked=true;q.kind='wall'
    }
    for(const [a,b,r] of posts){
      if((u-a)**2+(v-b)**2<(r+.29)**2){
        q.blocked=true;q.kind='support'
        break
      }
    }
    return q
  }
  function blocks(x,z){
    if(x< -393||x> -268||z< -335||z> -118)return false
    return bus.blocks(x,z)||front.blocks((x+200)*c-(z+100)*s,(x+200)*s+(z+100)*c)
  }
  function dispose(){
    travellers?.dispose()
    boards?.group.removeFromParent()
    boards?.dispose()
    for(const {sm5} of stock)sm5.dispose()
    for(const item of models)item.dispose()
    group.clear()
  }
  return {group,models,update,blocks,stock,surface,dispose}
}
