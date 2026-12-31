import {initialLevel} from '../../../render/levels.js'
import {stationFrame,type Point,type Station} from '../../parts/platforms/frame.js'
import {surroundings} from './approaches.js'
import {verticalLift} from '../../parts/access/vertical-lift.js'

interface End {
  top:number
  end:number
  north:number
  south:number
  exit:string
  side?:string
  stairsOnly?:true
  twin?:true
  // Ticket hall level above the island, where the supplement's estimate
  // stands clear of the surveyed streets.
  floor?:number
  // Roof carried past the main door.
  porch?:number
}

// Metres along the outward axis and to either side, fitted to OSM footways.
const approaches=new Map<string,[number,number,number]>([
  ['n418035072',[9,-9,6]],
  ['n559697857',[16,-4,5]],
  ['n4733502539',[6,-4,11]],
  ['n1074855849',[8.4,-3.5,3.5]],
  ['n1074854670',[6.2,-3.5,3.5]],
  ['n583918312',[7.1,-13,4]],
  ['n1102720649',[18.8,-3.5,3.5]],
])

// Bus stops and bays in the HSL transfer tables. No rail face numbers
// appear on the branch diagrams.
const transfers=new Map([
  ['1000115/A','H4299'],['1000115/B','H4298 · H4343'],
  ['1000116/A','1'],['1000116/B','2 · 4'],
  ['1000117/A','11–16'],
])

// X runs east along the island. Each pair is west then east.
const plans=new Map<string,[End,End]>([
  ['1000115',[
    {top:-24,end:-31.1,north:-7,south:7,exit:'B',porch:4.5},
    {top:157,end:173,north:-6,south:10.1,exit:'',side:'A'},
  ]],
  ['1000116',[
    {top:-9,end:-30.3,north:-7,south:3.9,exit:'B',side:'A',floor:5},
    {top:144,end:162.6,north:-6,south:6,exit:'C',stairsOnly:true},
  ]],
  ['1000117',[
    {top:35,end:16.6,north:-6,south:6,exit:'C',porch:16},
    {top:162,end:180,north:-11.6,south:6,exit:'A',side:'B',twin:true,porch:7},
  ]],
])

const ultra=initialLevel.passes===3
export function layout(station:Station){
  const plan=plans.get(station.id)
  if(!plan)throw Error('Unknown Vuosaari branch station')
  const {world,length,half}=stationFrame(station)
  const [ox,base,oz]=world([0,0,0]),[ex,,ez]=world([length,0,0])
  const dx=(ex-ox)/length,dz=(ez-oz)/length
  function local([x,y,z]:Point):Point{
    let u=(x-ox)*dx+(z-oz)*dz
    for(let i=0;i<2;i++){
      const [a,,b]=world([u,0,0]),[c,,d]=world([u,0,1])
      u+=((x-a)*(d-b)-(z-b)*(c-a))/(dx*(d-b)-dz*(c-a))
    }
    const [a,,b]=world([u,0,0]),[c,,d]=world([u,0,1])
    return [u,y-base,(x-a)*(c-a)+(z-b)*(d-b)]
  }
  const ends=plan.map((spec,i)=>{
    const sign=i===0?-1:1
    const entries=station.entrances.filter(e=>e.label===spec.exit||e.label===spec.side).map(e=>{
      const [x,,z]=local([e.x,e.y,e.z])
      const side=e.label===spec.side
      const bus=transfers.get(station.id+'/'+e.label)
      return {...e,y:spec.floor===undefined?e.y:base+spec.floor,x,z,side,bus,out:side?Math.sign(z):sign,apron:approaches.get(e.id)}
    })
    const rise=entries[0].y-base,run=rise*1.95
    const toe=spec.top-sign*run
    const lifts=(spec.twin?[-2.65,.55]:[-1.95]).map(z=>({
      z,x:spec.top+sign*1.4,sign,bottom:0,car:verticalLift([rise,0],1,rise*1.1),
    }))
    const street=entries.find(d=>d.y<base)
    const streetLift=street?{x:156.3,z:-12.85,sign:-1,bottom:street.y-base,
      car:verticalLift([rise,street.y-base],0,9)}:undefined
    const stairs=streetLift?{from:160.8,to:179.8,z:-12.8,bottom:streetLift.bottom,count:42}:undefined
    const cars=streetLift?[...lifts,streetLift]:lifts
    return {...spec,entries,rise,sign,run,toe,lifts,cars,streetLift,stairs,lane:spec.twin?2.9:1.05}
  })
  const span=length/Math.ceil(length/4)
  const furniture:{x:number;z?:number;seat:boolean;kind?:'bin'|'map'}[]=[]
  for(let j=0;j<Math.round(length/span);j++){
    const x=(j+.5)*span
    if(ends.some(e=>(x-e.toe)*e.sign>-4))continue
    if(ultra&&station.id==='1000117'&&j%3===0)furniture.push({x:j*span,z:-1.3,seat:false},{x:j*span,z:1.3,seat:false})
    else if(j%3===0||j%6===1)furniture.push({x,seat:j%6===1})
    if(ultra&&j%6===1)furniture.push({x:x+1.6,seat:false,kind:'bin'})
    if(ultra&&j%12===4)furniture.push({x,seat:false,kind:'map'})
    // Puotila has a column every six metres.
    if(ultra&&station.id==='1000115'&&j%3===1&&!ends.some(e=>(x+span/2-e.toe)*e.sign>-4))furniture.push({x:x+span/2,seat:false})
  }
  const [west,east]=ends
  return {station,world,length,half,local,base,ends,dx,dz,span,furniture,
    approach:surroundings(station.id,west.rise,east.rise)}
}
export type Layout=ReturnType<typeof layout>
