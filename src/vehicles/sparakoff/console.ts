import {initialLevel} from '../../render/levels.js'
import {cabKit,ENAMEL,RUBBER} from '../desk/kit.js'
import {bench,driverSeat,panel,seat,surround,type Nose,type Panel,type Skin} from '../desk/console.js'
import {coat} from '../desk/belongings.js'
import {coffee,mug} from '../desk/cup.js'
import {runningSheet,visor} from '../desk/fittings.js'
import {chrome} from '../desk/dials.js'
import {cabMesh} from '../desk/trim.js'
import {oldWings} from '../desk/wings.js'
import {red} from './kit.js'
import {sparakoffSpec as spec} from './spec.js'

const {x:ASIDE,y,z}=spec.driver,RAISED=y-driverSeat.y,TIP=z-driverSeat.z
/** Where the point is that the desk is measured from. */
export const cabPlace=[0,RAISED,TIP] as const
export const pubPanel:Panel={...panel,w:.25,h:.12,step:.27}
const MAHOGANY=0x4c1d13,BROWN=0x3a2a20,floor=spec.highFloor-RAISED
const frame={paint:MAHOGANY,sill:1.615-RAISED,lintel:2.745-RAISED}
// The windows of the front stand on a line with a corner between each pair of them.
const corners=[[0,-6.75],[.6,-6.75],[.89,-6.55],[1.15,-5.82]] as const
const panes=corners.slice(1).map(([x1,z1],i)=>{
  const [x0,z0]=corners[i],length=Math.hypot(x1-x0,z1-z0)
  return {x:x0,z:z0-TIP,dx:(x1-x0)/length,dz:(z1-z0)/length,length}
})
/** `u` runs along the windows from the middle, in metres. */
const front:Skin=(u,y,inward)=>{
  let far=Math.abs(u)
  const pane=panes.find(({length},i)=>i===panes.length-1||far<=length||!(far-=length))??panes[0],{dx,dz}=pane
  return [Math.sign(u)*(pane.x+dx*far-dz*inward),y,pane.z+dz*far+dx*inward]
}
/** How far back the front is at a distance from the middle. */
const glassAt=(x:number)=>{
  const pane=panes.find((p,i)=>i===panes.length-1||Math.abs(x)<=panes[i+1].x)??panes[0]
  return pane.z+(Math.abs(x)-pane.x)*pane.dz/pane.dx
}
export function pubCab(){
  const kit=cabKit(),deep=frame.sill+.036-floor
  const [middle,cheek,side]=panes.map(({length})=>length)
  const post=.032,low=2.72-RAISED,high=2.965-RAISED,face=.745
  let far=middle
  surround(kit,frame,front,post-far,far-post,[post,post,.1,.02])
  for(const [length,end,below,above] of [[cheek,post,.1,.02],[side,.07,deep,high-frame.lintel+.04]]){
    surround(kit,frame,front,far+post,far+length-post,[post,end,below,above])
    surround(kit,frame,front,-far-length+post,-far-post,[end,post,below,above])
    far+=length
  }
  // Under the box of the destination sign, up its face and on to the saloon.
  const across=[-1.02,-.89,-.6,.6,.89,1.02],wide=(i:number)=>across[i]*1.08
  kit.use(MAHOGANY,ENAMEL)
  kit.sheet(2,2,(i,j)=>[-1.08,j?high:floor,i?1.08:1.95,.8])
  kit.use(red,ENAMEL)
  kit.sheet(across.length,6,(i,j)=>[j>2?wide(i):across[i],j<3?low+.008*Math.max(0,j-1):high-.008*Math.max(0,4-j),
    [Math.min(face,glassAt(across[i])),face-.01,face,face,face+.01,1.12][j],[.6,.8,1,.9,.7,.9][j]])
  kit.use(0x24201d,RUBBER)
  kit.sheet(across.length,2,(i,j)=>[wide(i),floor+.002,j?glassAt(across[i]):1.12,.5])
  const nose:Nose={at:(u,y)=>front(u,y,.03),panes:[middle+cheek,middle+cheek,middle+cheek+side],foot:frame.sill+.03,side:frame.sill,top:frame.lintel,floor}
  const desk=bench(kit,nose,pubPanel,{desk:BROWN,lining:MAHOGANY,width:.84,aside:ASIDE})
  oldWings(kit,desk,BROWN,floor)
  kit.on([ASIDE,0,0],0,()=>{
    seat(kit,floor)
    chrome(kit,pubPanel)
    kit.on([-.06,1.3425,.907],-Math.PI/2+.1,()=>runningSheet(kit))
  })
  if(!initialLevel.compact)coffee(kit,mug,desk.spot(.6,.86),{at:[ASIDE+.085,1.3425,.907],slope:.1},.5)
  kit.on([0,2.45,.25],0,()=>visor(kit,.5))
  kit.on([-1.078,2.3,1.5],0,()=>coat(kit,0x3b1418),Math.PI/2)
  return cabMesh(kit,{rake:0,bow:0,width:.89,foot:nose.foot,top:frame.lintel-.036,side:frame.sill+.036,hood:[desk.cheek,1.57,.77],aside:ASIDE,
    blade:{x:0,y:1.669-RAISED,radius:0,from:.28,to:.94,most:1.07}})
}
