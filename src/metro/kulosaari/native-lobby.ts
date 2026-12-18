import {CanvasTexture,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {verticalLift,type LiftFloor} from '../access/vertical-lift.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import {kulosaariA as A} from './source-plan.js'
import {fitted,doorFace} from './native-underpass.js'

const origin=doorFace
const dx=A.bankHead[0]-A.bankBottom[0],dz=A.bankHead[1]-A.bankBottom[1],len=Math.hypot(dx,dz),u=dx/len,v=dz/len
export const lobbyAxis=[u,v] as const
export const lobbyWorld=([s,y,d]:Point):Point=>[origin[0]+u*s-v*d,y,origin[1]+v*s+u*d]
export const lobbyLocal=(p:readonly [number,number])=>[(p[0]-origin[0])*u+(p[1]-origin[1])*v,
  -(p[0]-origin[0])*v+(p[1]-origin[1])*u] as const
const [toe,axis]=lobbyLocal(A.bankBottom),[head]=lobbyLocal(A.bankHead),[upperDoor]=lobbyLocal(A.upperLeaf)
const [liftS,liftD]=lobbyLocal(A.lift.xz)
const [upperTurn,upperSide]=lobbyLocal([3398.58736,-2099.79495])
const [receivedLink]=lobbyLocal(A.platformJoin)
const linkEnd=receivedLink+2.38 // overlap .8 m of the original, verified island floor
const lower=fitted.floor,upper=fitted.deck
const liftHalf=1.025,shaftHalf=.86,doorHalf=.62,doorH=2.175,cabH=2.29
export const plan={toe,head,axis,upperDoor,liftS,liftD,upperTurn,upperSide,linkEnd,platformJoin:A.platformJoin,
  liftFront:liftS-liftHalf,liftBack:liftS+liftHalf,lower,upper,doorHalf} as const

function atlas(){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas');c.width=1024;c.height=192
  const p=c.getContext('2d')!
  p.fillStyle='#dc2d1d';p.fillRect(0,0,1024,105);p.fillStyle='#f4f5ef';p.fillRect(0,105,1024,87)
  p.fillStyle='#fff';p.font='bold 70px Arial';p.fillText('M  Kulosaari  Brändö',16,77,980)
  p.fillStyle='#15558d';p.fillRect(900,105,124,87);p.fillStyle='#fff';p.font='bold 66px Arial';p.fillText('A',940,176)
  const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;return t
}
// Actual A hall is world-owned; matching scoped visual cuts are applied separately.
export function nativeALobby(){
  const root=new Group(), cab=new Group(), moving=new Group(), solid=new Batch(lobbyWorld), glass=new Batch(lobbyWorld)
  root.name='Kulosaari A · lobby, two escalators and the vertical Kone shaft'
  moving.name='Kulosaari A · physical lift, both interlocked thresholds'
  root.add(moving);moving.add(cab)
  const gray=0x9b9e99,cement=0xc5c5bf,floor=0x81796e,metal=0x666b69,frame=0x303836,mustard=0xb29150
  const box=solid.box.bind(solid)
  const slab=(a:number,b:number,l:number,r:number,y:number,col=floor)=>solid.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],col)
  const wall=(a:number,b:number,d:number,y:number,h:number,tint:number)=>box((a+b)/2,y,d,b-a,h,.095,tint)
  slab(-.83,.17,-1.05,1.05,lower,0x5c5954)
  slab(0,9.75,-1.75,3.8,lower)
  slab(9.75,14.88,-1.75,3.8,lower)
  slab(14.88,plan.liftFront,1.74,3.80,lower)
  slab(14.88,15.25,-1.75,1.74,lower)
  wall(.08,14.88,-1.78,lower,3.05,cement)
  wall(.08,plan.liftFront,3.82,lower,3.04,mustard)
  // Leave the double-height bank/shaft lit. It is not a third staircase.
  slab(.10,10.64,-1.77,3.82,lower+2.96,gray)
  for(let s=1.1;s<10.5;s+=2.05)box(s,lower+2.928,.33,.22,.022,2.66,0xf9f0d9)
  for(let s=.22;s<14.2;s+=.36)box(s,lower+.001,axis,.17,.006,.037,0xbbaa6a)
  box(13.1,lower+.001,.9,.081,.007,4.91,0xbf7c41)
  box(0,lower+2.19,.29,.12,.18,5.34,frame)
  box(0,lower+2.38,.29,.16,.77,5.34,frame)
  for(const l of [-1.76,-.89,.89,1.81,3.78])box(0,lower,l,.11,2.20,.079,frame)
  for(const [l,r] of [[-1.72,-.935],[.935,1.76],[1.86,3.73]]){
    glass.quad([0,lower+.047,l],[0,lower+.047,r],[0,lower+2.17,r],[0,lower+2.17,l],0x89a6a2)
  }
  const sign=atlas(), label=new Batch(lobbyWorld,sign)
  if(sign)label.quad([-.086,lower+2.48,2.30],[-.086,lower+2.48,-1.59],[-.086,lower+3.13,-1.59],[-.086,lower+3.13,2.3],0xffffff)
  // Photo shows two adjacent belts (left descending in the dated photo),
  // no third stair. Exact colour/skin and timing are visual fits.
  const landing=.915, a=toe+landing,b=head-landing
  for(const side of [-1,1]){
    const c=axis+side*.80,w=.69
    slab(14.70,a,c-w,c+w,lower,metal);slab(b,head+.17,c-w,c+w,upper,metal)
    const count=31
    for(let i=0;i<count;i++){
      const x=a+(b-a)*i/count,next=a+(b-a)*(i+1)/count
      const y=lower+(upper-lower)*(i+1)/count,last=lower+(upper-lower)*i/count
      slab(x,next,c-w,c+w,y,0x838883)
      solid.quad([x,last,c-w],[x,last,c+w],[x,y,c+w],[x,y,c-w],0x565c5a)
      slab(x,x+.024,c-w,c+w,y+.0003,0xaaaa90)
    }
    for(const d of [-w,w]){
      solid.quad([a,lower,c+d],[b,upper,c+d],[b,upper+.87,c+d],[a,lower+.87,c+d],0x3d4e4e)
      solid.quad([a,lower+.855,c+d-.026],[b,upper+.855,c+d-.026],
        [b,upper+.9,c+d+.026],[a,lower+.9,c+d+.026],frame)
    }
  }
  // L1 goes around the right side of the bank before turning into the
  // mapped upper door, not onto/through a moving belt or near track.
  slab(plan.liftBack,head+.16,1.68,3.67,upper)
  slab(head+.16,upperDoor,-1.65,3.67,upper)
  slab(upperDoor,linkEnd,-1.58,2.00,upper,0x85847b)
  wall(plan.liftBack,head+.14,3.71,upper,1.12,frame)
  wall(plan.liftBack,head+.03,1.58,upper,.94,frame)
  wall(head+.14,linkEnd,-1.69,upper,1.09,frame)
  box(upperDoor,upper+2.23,.22,.16,.13,3.38,frame)
  for(const l of [-1.4,1.83])box(upperDoor,upper,l,.126,2.25,.078,frame)
  for(const d of [-1,1])box(upperDoor,upper+.025,.22+d*1.22,.025,2.203,.67,metal)
  // A is the only public entrance; the east emergency arrangement is
  // not a branch of this model or enabled via the accessible route.
  const steel=0x9d9f98
  const shaftLo=lower-.21,shaftHi=upper+cabH+.19, front=plan.liftFront,back=plan.liftBack
  for(const s of [-1,1])box(liftS,shaftLo,liftD+s*(shaftHalf+.055),2*liftHalf+.17,shaftHi-shaftLo,.085,metal)
  const thresholds=[back,front] as const, floors=[upper,lower] as const
  for(const [i,s] of thresholds.entries()){
    const y=floors[i]
    for(const d of [-1,1])box(s,shaftLo,liftD+d*(shaftHalf+doorHalf)/2,.10,shaftHi-shaftLo,shaftHalf-doorHalf,frame)
    box(s,shaftLo,liftD,.10,y-shaftLo,2*doorHalf,metal)
    box(s,y+doorH,liftD,.10,shaftHi-y-doorH,2*doorHalf,metal)
    for(const d of [-1,1])box(s,y,liftD+d*(doorHalf+.052),.145,doorH,.086,steel)
    box(s,y+doorH-.008,liftD,.14,.101,1.45,steel)
  }
  const body=new Batch(lobbyWorld)
  body.box(liftS,-.065,liftD,2*liftHalf,.065,shaftHalf*2,0x706c61)
  body.box(liftS,cabH,liftD,2*liftHalf,.09,shaftHalf*2,0x6d7774)
  for(const d of [-1,1]){
    body.box(liftS,0,liftD+d*(shaftHalf-.047),liftHalf*2,cabH,.072,0x889591)
    body.box(liftS,.81,liftD+d*(shaftHalf-.11),.94,.075,.046,steel)
    for(const s of [front,back])body.box(s,0,liftD+d*(shaftHalf+doorHalf)/2,.058,cabH,shaftHalf-doorHalf,steel)
  }
  body.box(liftS,cabH-.031,liftD,1.16,.018,.19,0xefe8cc)
  const clean=[solid.finish(root),glass.finish(root),label.finish(root),body.finish(cab)]
  const pane=root.children.at(-2)
  if(pane instanceof Mesh&&pane.material instanceof MeshBasicMaterial){
    pane.material.transparent=true
    pane.material.opacity=.29
    pane.material.depthWrite=false
    pane.material.forceSinglePass=true
  }
  const leaves=([0,1] as const).map(which=>[-1,1].map(side=>{
    const layout=(car:boolean)=>{
      const g=new Group();(car?cab:moving).add(g)
      const slot=new Batch(lobbyWorld)
      slot.box(thresholds[which],car?.003:floors[which]+.003,liftD+side*doorHalf/2,.065,doorH+.012,doorHalf,steel)
      clean.push(slot.finish(g))
      return g
    }
    return {car:layout(true),landing:layout(false),side}
  }))
  const lift=verticalLift(floors,1,6.30)
  let passenger=false
  const advance=(time:number)=>{
    const state=lift.step(time)
    cab.position.y=state.y
    for(const [j,parts] of leaves.entries())for(const f of parts){
      const c=f.side*state.doors[j]*doorHalf
      const x=-v*c,z=u*c
      for(const leaf of [f.landing,f.car])leaf.position.set(x,0,z)
    }
    root.updateMatrixWorld(true)
    return state
  }
  advance(0)
  const witness=eastMeshProbe(root,moving)
  function ride(at:Point,target:LiftFloor){
    const [x,,z]=lobbyWorld([liftS,0,liftD])
    if(Math.abs(at[1]-lift.state().y)>=.023||Math.hypot(at[0]-x,at[2]-z)>=.60||!lift.request(target))return false
    passenger=true;return true
  }
  function advanceSupport(at:Point,dt:number){
    const before=lift.state(),state=advance(dt)
    const [s,d]=lobbyLocal([at[0],at[2]])
    const inCab=Math.abs(s-liftS)<liftHalf-.20&&Math.abs(d-liftD)<shaftHalf-.17
    const ride=inCab&&passenger&&Math.abs(at[1]-before.y)<.062
    if(state.phase==='ready')passenger=false
    if(ride)return state.y
  }
  function interaction(at:Point,apply=false){
    const state=lift.state(),[s,d]=lobbyLocal([at[0],at[2]])
    if(Math.abs(d-liftD)>.70)return
    const inCab=Math.abs(s-liftS)<liftHalf-.27&&Math.abs(at[1]-state.y)<.042
    const onTop=s>back+.08&&s<back+1.25&&Math.abs(at[1]-upper)<.046
    const onBottom=s<front-.08&&s>front-1.25&&Math.abs(at[1]-lower)<.046
    if(!inCab&&!onTop&&!onBottom)return
    if(state.phase!=="ready")return {hint:"Lift moving"}
    if(inCab){
      const other=(1-state.level) as LiftFloor
      return {label:other===0?"Lift to platforms":"Lift to ticket hall",handled:apply&&ride(at,other)}
    }
    const target:LiftFloor=onTop?0:1
    if(target!==state.level){
      if(apply)lift.request(target)
      return {label:"Call lift",handled:apply}
    }
    return {hint:"Lift ready"}
  }
  return {root,advance,ride,witness,advanceSupport,interaction,dispose(){
    root.removeFromParent();clean.forEach(fn=>fn());sign?.dispose();root.clear()
  }}
}
