import {Group} from 'three'
import {createLiftCar} from '../access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,section,type Plan} from '../access/passage.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import {kulosaariA as A} from './source-plan.js'
import {fitted,doorFace} from './native-underpass.js'
import {dressHall} from './hall.js'

const origin=doorFace
const dx=A.bankHead[0]-A.bankBottom[0],dz=A.bankHead[1]-A.bankBottom[1],len=Math.hypot(dx,dz),u=dx/len,v=dz/len
export const lobbyAxis=[u,v] as const
export const lobbyWorld=([s,y,d]:Point):Point=>[origin[0]+u*s-v*d,y,origin[1]+v*s+u*d]
export const lobbyLocal=(p:Plan):Plan=>[(p[0]-origin[0])*u+(p[1]-origin[1])*v,
  -(p[0]-origin[0])*v+(p[1]-origin[1])*u]
const [head]=lobbyLocal(A.bankHead),[upperDoor]=lobbyLocal(A.upperLeaf)
const [liftS]=lobbyLocal(A.lift.xz)
const [upperTurn]=lobbyLocal([3398.58736,-2099.79495])
const [receivedLink]=lobbyLocal(A.platformJoin)
const linkEnd=receivedLink+2.38
const lower=fitted.floor,upper=fitted.deck
// The packed south wall is at 2.91 m beside the shaft. Fit the full car and both skirts inside it.
const liftHalf=1.025,shaftHalf=.79,doorHalf=.56,liftD=2,axis=-.5
const liftFront=liftS-liftHalf,apron=1.05
// HKL sheet 2 measures to the edge of the steel apron, before the comb plate.
const toe=liftFront-2.55+apron
export const plan={toe,head,axis,upperDoor,liftS,liftD,upperTurn,upperSide:liftD,linkEnd,platformJoin:A.platformJoin,
  lightwell:8.6,apron,
  liftFront,liftBack:liftS+liftHalf,lower,upper,doorHalf} as const

const laneSection=(s:number)=>{
  const [x,,z]=lobbyWorld([s,0,axis])
  return section([x,z],[-u,-v],1.6)
}
const bank=passage(laneSection(head),laneSection(toe),upper,lower,{lanes:[-1,1],skirt:'metal'})

export function nativeALobby([x,,z]:Point){
  const root=new Group(),solid=new Batch(lobbyWorld),glass=new Batch(lobbyWorld)
  root.name='Kulosaari A · Lippuhalli · Biljetthall'
  const car=createLiftCar({cx:0,cz:0,width:shaftHalf,depth:liftHalf,door:doorHalf,upperSide:1,
    levels:[upper,lower],atBottom:true,glazed:true,travel:6.3,name:'Kulosaari A · Hissi · Hiss',cab:'Kulosaari · Kori · Korg',
    hint:'Kulosaari A',destinations:['Lift to platforms','Lift to ticket hall']})
  car.group.position.set(...lobbyWorld([liftS,0,liftD]))
  car.group.rotation.y=Math.atan2(u,v)
  root.add(car.group)
  const local=([x,y,z]:Point):Point=>{
    const [s,d]=lobbyLocal([x,z])
    return [liftD-d,y,s-liftS]
  }
  const hall=dressHall(root,solid,glass,plan,lobbyWorld,lobbyLocal([x,z])[0])
  const release=[solid.finish(root),glass.finish(root,.24)]
  const witness=eastMeshProbe(root,car.group)
  const belts=passageEscalators(root,[bank],'high')
  function movingFloor(from:Point,x:number,z:number){
    const p:Plan=[x,z]
    if(inPassage(bank,p)){
      const y=passageFloor(bank,p)
      if(y!==undefined&&Math.abs(y-from[1])<.205)return y
      return
    }
    const [l,,s]=local([x,from[1],z])
    return car.contact.floor(local(from),l,s)
  }
  function carry([x,y,z]:Point){
    const p:Plan=[x,z]
    if(inPassage(bank,p)&&Math.abs((passageFloor(bank,p)??Infinity)-y)<.2)return passageCarry(bank,p)
  }
  function obstructed(from:Point,to:Point){
    const [s,d]=lobbyLocal([to[0],to[2]])
    if(inPassage(bank,[to[0],to[2]])&&s>toe+.04&&s<head-.04){
      const offset=Math.abs(Math.abs(d-axis)-bank.laneWidth/2)
      if(offset+.26>(bank.laneWidth-.53)/2)return true
    }
    return car.contact.obstructed(local(from),local(to))||witness.body(from,to)
  }
  function interaction(at:Point,apply=false){
    const command=car.contact.interaction!(local(at),apply)
    if(command?.hint==='Lift · enter the cabin')return {hint:'Lift ready'}
    if(command?.label)return {label:command.label,handled:command.handled}
    return command
  }
  return {root,witness,movingFloor,carry,obstructed,interaction,
    departureScreens:[{at:hall.screen,bearing:Math.atan2(u,-v)+.28,width:1.41,wall:true as const}],
    canSave:(at:Point)=>car.contact.canSave!(local(at)),
    update(clock:number){hall.update(clock);belts.update(clock)},
    advanceSupport:(at:Point,dt:number)=>car.contact.advanceSupport!(local(at),dt),
    dispose(){root.removeFromParent();belts.dispose();car.dispose();hall.dispose();release.forEach(fn=>fn());root.clear()}}
}
