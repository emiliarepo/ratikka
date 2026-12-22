import type {Ground} from '../../../town/ground/spatial.js'
import {add,dot,normal,sub,passage,section,unit,type Plan,type Section} from '../../parts/access/passage.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import type {StreetThreshold} from '../../parts/access/street-portal.js'
import type {NativeStreetDoor} from '../admission/native-activation.js'
import type {Point} from '../../parts/platforms/frame.js'

const station='1000106'
const square=['Vaasanpuistikko','Vasaskvären'] as const,hameentie=['Hämeentie','Tavastvägen'] as const
export const kurviStreets={A:square,B:square,C:hameentie,D:['Helsinginkatu','Helsingegatan'],E:hameentie} as const
type KurviDoor=NativeStreetDoor & {readonly label:keyof typeof kurviStreets}

function door(label:KurviDoor['label'],entrance:string,point:Point,outward:number,halfWidth:number):KurviDoor{
  const threshold:StreetThreshold={point,outward,halfWidth}
  return {entrance,station,label,surfaceKey:'8-0',threshold,owner:{kind:'packed',packedId:entrance},renderer:'east-station-native'}
}

// Street plan p.4 and ticket hall p.3, HMT 12.2.2021. D and E point out
// from opposite ends of two open stairwells. The pack pins lie over the runs.
export const kurviDoors=[
  door('B','n12045265841',[842.91,19.86,-1997.92],1.488,2.08),
  door('C','n269301672',[874.19,19.74,-1999.30],3.055,1.27),
  door('D','n249348929',[850,19.81,-1969],-1.655,1.23),
  door('E','n249348934',[909,19.33,-1972.3],1.14,1.27),
] as const

export function kurviEntrance(door:KurviDoor,ground:Pick<Ground,'surface'>){
  const {point:[x,y,z],outward,halfWidth}=door.threshold
  const axis:Plan=[-Math.sin(outward),Math.cos(outward)]
  const at=(d:number)=>add([x,z],axis,d)
  const rim=(d:number)=>section(at(d),axis,halfWidth)
  const start=at(-.72),pave=ground.surface(...start)
  if(pave.missing||pave.blocked||!Number.isFinite(pave.y)||Math.abs(y-pave.y)>.10)
    throw Error('Sörnäinen pavement changed at '+door.label)
  return {door,axis,y,rim,at,street:passage(rim(-.72),rim(0),pave.y,y,{kind:'street'})}
}

const liftXs=839
export const streetLiftOffset=1.04,streetLiftDoor=.63
export function kurviLifts(hall:number,b:ReturnType<typeof kurviEntrance>){
  const n=normal(b.axis)
  return [-streetLiftOffset,streetLiftOffset].map((v,i)=>{
    const centre=add(b.at(1),n,v)
    const car=createLiftCar({cx:0,cz:0,depth:1,width:.95,door:streetLiftDoor,levels:[kurviDoors[0].threshold.point[1],hall],
      upperSide:1,streetFront:true,glazed:true,travel:7.1,name:'Vaasanpuistikko B '+(i+1),cab:'Hissi · Hiss',
      destinations:['Vaasanpuistikko','Lippuhalli · Biljetthall']})
    car.group.position.set(centre[0],0,centre[1])
    car.group.rotation.y=Math.PI-b.door.threshold.outward
    const local=([x,y,z]:Point):Point=>{
      const q=sub([x,z],centre)
      return [dot(q,n),y,-dot(q,b.axis)]
    }
    return {...car,local}
  })
}

export const stairPartition=.26
export const westJunction:Section=[[liftXs,-1995.88],[liftXs,-2010.41]]
export function kurviPassages(hall:number,ground:Pick<Ground,'surface'>){
  const entrances=kurviDoors.map(d=>kurviEntrance(d,ground))
  const [b,c,d,e]=entrances
  const sections=entrances.map(o=>o.street)
  const caps:{a:Plan;b:Plan;y:number}[]=[]
  const cap=(a:Plan,b:Plan,y=hall)=>caps.push({a,b,y})
  const across=(a:Section,b:Section,walls:readonly [boolean,boolean]=[true,true])=>
    sections.push(passage(a,b,hall,hall,{walls}))
  const doorB=b.rim(2)
  const displayWall=add(doorB[0],normal(b.axis),1.46),junction:Plan=[liftXs,-2001.49]
  cap(doorB[0],displayWall)
  across([displayWall,doorB[1]],[junction,westJunction[0]])
  const back:Section=[[872.60,-2002.98],[875.14,-2003.20]]
  const turn=c.rim(0)
  sections.push(passage(turn,[back[1],back[0]],c.y,c.y,{walls:[true,false]}))
  cap(...back,c.y)
  const top:Section=[back[0],turn[1]]
  const west=normal(unit(top[0],top[1]))
  const toe:Section=[add(top[0],west,13.6),add(top[1],west,13.6)]
  sections.push(passage(top,toe,c.y,hall,{lanes:[-1,0],skirt:'metal'}))

  function well(o:typeof d){
    const flight=4.5,landing=1.1,rise=(o.y-hall)/3
    for(let i=0;i<3;i++){
      const s=.45+i*(flight+landing),y=o.y-rise*i
      sections.push(passage(o.rim(i?s-landing:0),o.rim(s),y,y,{kind:'landing',open:i===0?.45:i===1?landing:0}))
      sections.push(passage(o.rim(s),o.rim(s+flight),y,y-rise,{kind:'shaft',open:i===0?flight:i===1?2:0}))
    }
    return o.rim(.45+3*flight+2*landing)
  }
  const lowerD=well(d),lowerE=well(e)
  const branch:Section=[[846.6,-1999.35],[849.7,-2005.50]]
  const elbow:Section=[[849.7,-1995.05],[855.90,-1997.0]]
  across([junction,westJunction[1]],branch)
  across(branch,elbow,[true,false])
  across([branch[1],elbow[1]],toe)
  const south:Section=[[865.90,-1973.6],[871.8,-1979.20]]
  across(elbow,south)
  const fork:Section=[lowerD[1],[874.75,-1977.90]]
  across(south,fork)
  const join:Section=[lowerD[0],[881.6,-1974.50]]
  across(fork,join,[false,true])
  const bend:Section=[[883.20,-1967.4],[886.4,-1975.1]]
  const returnE:Section=[[889.38,-1962.31],[889.86,-1968.90]]
  across(join,bend)
  across(bend,returnE)
  across(returnE,[lowerE[1],lowerE[0]])
  return {entrances,sections,caps,doorB,back,top,toe,lowerD,lowerE}
}
