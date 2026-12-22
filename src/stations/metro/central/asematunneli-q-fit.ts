import {passage,passageEscalators,passageFloor,passageCarry,inPassage,section,type Plan} from '../../parts/access/passage.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {Group} from 'three'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {createCentralQFinish} from './asematunneli-q-finish.js'

// Physical fit, not a survey: EPSG:3879 registration to the 2026 Helsinki
// 5 cm orthophoto and Kantakartta. K2S Sep 2025 plans pp. 96–97 confirm
// the opposed street wells; Sponda's exterior shows both low casings;
// City 2019 p.27 records the ordinary Q gate and fixed stone treads.
// OSM's Q pin lies INSIDE the casing. It is not an outdoor threshold.
function cityWell(low:Readonly<Point>,sill:Readonly<Point>,label:string){
  const run=Math.hypot(sill[0]-low[0],sill[2]-low[2])
  const ex=(sill[0]-low[0])/run,ez=(sill[2]-low[2])/run
  const halfInner=1.08,halfWall=1.35,stepFoot=.22,stepHead=run-.24,count=Math.ceil((sill[1]-low[1])/.165),wellFoot=.32
  const stepLen=(stepHead-stepFoot)/count
  const dz=(side:number)=>(label==='Q'?.028:-.012)*side
  const floorY=(u:number,v:number)=>{
    const t=Math.min(1,Math.max(0,Math.ceil(Math.max(0,u-stepFoot)/stepLen-1e-8)/count))
    return low[1]+(sill[1]-low[1]+dz(v))*t
  }
  const outward=[ex,ez] as const
  const halfWidth=halfInner
  const frame=(u:number,y:number,v=0):Point=>[low[0]+u*ex-v*ez,y,low[2]+u*ez+v*ex]
  function local(x:number,z:number){
    return [(x-low[0])*ex+(z-low[2])*ez,-(x-low[0])*ez+(z-low[2])*ex] as const
  }
  const roof=[
    frame(wellFoot,0,-halfWall),frame(run,0,-halfWall),
    frame(run,0,halfWall),frame(wellFoot,0,halfWall),
  ] as const

  // Only the surface patch physically occupied by the casing should be
  // opened. The player, tram lane and underpass outside the well are not
  // affected. An independently gated integration must own these cuts.
  function surfaceCut(x?:number,z?:number,size=0){
    if(x!==undefined&&z!==undefined&&(x>Math.max(low[0],sill[0])+2||x+size<Math.min(low[0],sill[0])-2||z>low[2]+2||z+size<low[2]-2))return ''
    return `{vec2 q=worldPos.xz-vec2(${low[0]},${low[2]});float ss=dot(q,vec2(${ex},${ez}));
        float dd=dot(q,vec2(${-ez},${ex}));if(ss>${wellFoot}&&ss<${run-.02}&&abs(dd)<${halfInner})discard;}`
  }
  function streetHole(x:number,z:number){
    const [u,v]=local(x,z)
    return u>wellFoot-.08&&u<run-.22&&Math.abs(v)<halfWall+.19
  }
  function roofContains(x:number,z:number,margin=0){
    const [u,v]=local(x,z)
    return u>wellFoot-margin&&u<run+margin&&Math.abs(v)<halfWall+margin
  }
  function create(art=true){
    const group=new Group(),b=new Batch(([u,y,v])=>frame(u,y,v))
    group.name='Rautatientori '+label+' · physically fitted stone stair and original Kaivokatu sill'
    const tread=0x9e978d,riser=0x776e65,side=0x6f6860,bronze=0x4b4034,nosing=0xbbafa2
    const uAt=(u:number,v:number)=>[u,floorY(u,v),v] as Point
    const floor=(a:number,c:number,h:(v:number)=>number)=>b.quad([a,h(-halfInner),-halfInner],[c,h(-halfInner),-halfInner],
      [c,h(halfInner),halfInner],[a,h(halfInner),halfInner],tread)
    for(let i=0;i<count;i++){
      const a=stepFoot+i*stepLen,c=a+stepLen
      floor(a,c,v=>floorY(a+.5*stepLen,v))
      for(const [r,l] of [[-halfInner,halfInner]]){
        b.quad(uAt(a,r),uAt(a,l),[a,floorY(a+.5*stepLen,l),l],[a,floorY(a+.5*stepLen,r),r],riser)
        b.quad([a,floorY(a+.5*stepLen,r)+.006,r],[a+.022,floorY(a+.5*stepLen,r)+.006,r],
          [a+.022,floorY(a+.5*stepLen,l)+.006,l],[a,floorY(a+.5*stepLen,l)+.006,l],nosing)
      }
    }
    floor(stepHead,run+.40,v=>floorY(run,v))
    for(const v of [-halfInner,halfInner]){
      // This is a fitted exposed well, not the railway pavilions or an
      // escalator. Preserve the lower glazed gate, lined low parapet,
      // outside opening, and distinctly visible fixed treads.
      const lowWall=(u:number)=>uAt(u,v)[1]-.18
      const top=sill[1]+.70
      b.quad([wellFoot,lowWall(wellFoot),v],[run,lowWall(run),v],[run,top,v],[wellFoot,top,v],side,[.68,.9,.92,.73])
      for(let i=0;i<9;i++){
        const a=wellFoot+(run-wellFoot)*i/9,c=wellFoot+(run-wellFoot)*(i+1)/9
        const y=(u:number)=>uAt(u,v)[1]+.87
        b.quad([a,y(a),v],[c,y(c),v],[c,y(c)+.038,v],[a,y(a)+.038,v],bronze)
      }
      b.box(0,.28,v,.11,2.15,.085,bronze)
    }
    b.box(0,1.38,0,.088,.095,2*halfInner,bronze)
    const release=b.finish(group),probe=eastMeshProbe(group)
    // The physical probe must use precisely the accepted fit. Glass,
    // sign and lining never create a second walk surface or collider.
    const finish=art?createCentralQFinish({frame,outward,label}):undefined
    if(finish)group.add(finish.group)
    const contains=(at:Point)=>{
      const [u,v]=local(at[0],at[2])
      return u>-.95&&u<run+.30&&Math.abs(v)<halfInner+.015&&Math.abs(at[1]-floorY(u,v))<.21
    }
    const contact:StationContact={
      floor(from,x,z){return probe.contact(from,x,z)},
      obstructed(from,to){return probe.body(from,to,false)}
    }
    return {group,contact,contains,dispose:()=>{finish?.dispose();release();group.removeFromParent();group.clear()}}
  }
  return {floorY,sill,outward,halfWidth,run,frame,local,roof,surfaceCut,streetHole,roofContains,create}
}
export const centralQId='n4733960685',centralRId='central-citycenter-r',centralPId='central-citycenter-p'
export const {
  floorY:centralQFitFloorY,sill:centralQFitSill,outward:centralQOutward,halfWidth:centralQHalfWidth,
  run:centralQFitRun,frame:centralQFitFrame,local:centralQFitLocal,roof:centralQFitRoof,
  surfaceCut:centralQFitSurfaceCut,streetHole:centralQFitStreetHole,roofContains:centralQFitRoofContains,create:createCentralQFit
}=cityWell([-228.55,-.8,-43.70],[-217.48,3.707,-44.22],'Q')
export const westWell=cityWell([-258.15,-.8,-42.77],[-269.2,4.1095,-42.25],'R')

export const pSill:Point=[-188.9,3.08,-39.55]
export function pCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x>-188||x+size<-203||z>-35||z+size<-42))return ''
  return '{if(worldPos.x > -202. && worldPos.x < -188.9 && worldPos.z > -41.15 && worldPos.z < -37.95 || worldPos.x > -192.1 && worldPos.x < -190. && worldPos.z > -37.95 && worldPos.z < -35.8)discard;}'
}

export function createCitycenterP(quality:'light'|'high',north:Plan,south:Plan){
  const group=new Group(),art=new Batch(p=>p)
  group.name='Citycenter · Keskuskatu P'
  const finish=passageFinish(art,{stone:0xf4eee2,ceiling:0x847970,walls:0x9d8b7b,way:0xbc9768},2.91)
  const cut=(x:number)=>section([x,pSill[2]],[-1,0],1.6)
  const stair=passage(cut(-192.55),cut(-201.6),3.08,-.8,{lanes:[-1,0]})
  const lobby=passage(cut(-188.46),cut(-192.55),3.08,3.08,{walls:[true,false]})
  const toe=passage(cut(-201.6),[north,south],-.8,-.8,{walls:[true,false]})
  const pad=passage([[-190.1,-35.85],[-190.1,-33.5]],[[-192,-35.85],[-192,-33.5]],-.8,-.8,{walls:[false,true]})
  const side=passage([[-192,-37.95],[-192,-33.5]],[[-201.6,-37.95],[-201.6,-33.5]],-.8,-.8,{walls:[false,true]})
  const turn=passage([[-201.6,-37.95],[-201.6,-33.5]],[south,[south[0],-33.5]],-.8,-.8,{walls:[false,true]})
  const sections=[stair,lobby,toe,pad,side,turn]
  sections.forEach(p=>finish.finish(p))
  finish.wall([south[0],-33.5],south,-.8,-.8)
  finish.wall([-190.1,-35.85],[-190.1,-33.5],-.8,-.8)
  finish.wall([-201.6,-37.95],[-192,-37.95],-.8,-.8)
  finish.wall([-192.55,-37.95],[-192,-37.95],3.08,3.08)
  finish.wall([-190.1,-37.95],[-188.46,-37.95],3.08,3.08)
  const signs=concourseSigns(art,'Rautatientori','Järnvägstorget')
  signs.entrance({point:pSill,halfWidth:1.46,outward:Math.PI/2},'P')
  signs.hanging([-202.25,-39.55],[1,0],-.8,2.9,['P','Keskuskatu','Centralgatan','↑'],'platform')
  const lift=createLiftCar({cx:-191.05,cz:-36.9,depth:1.05,width:.89,door:.58,upperSide:-1,levels:[3.08,-.8],
    travel:4.7,name:'Citycenter P · Hissi',cab:'P · Hiss',
    destinations:['Keskuskatu · Centralgatan','Asematunneli · Stationstunneln']})
  const belts=passageEscalators(group,[stair],quality)
  const dispose=[art.finish(group),finish.disposeWith(group),signs.finish(group)]
  const probe=eastMeshProbe(group)
  group.add(lift.group)
  const locate=([x,y,z]:Point)=>sections.find(p=>inPassage(p,[x,z])&&Math.abs((passageFloor(p,[x,z])??Infinity)-y)<.22)
  const contact:StationContact={
    floor(from,x,z){
      const p=locate([x,from[1],z])
      if(p)return passageFloor(p,[x,z])
    },
    carry([x,,z]){if(inPassage(stair,[x,z]))return passageCarry(stair,[x,z])},
    obstructed:(a,b)=>probe.body(a,b,false)
  }
  return {group,contact:joinStationContact(lift.contact,contact),contains:(p:Point)=>!!locate(p)||lift.contains(p),
    update(t:number){lift.update();belts.update(t)},dispose(){lift.dispose();belts.dispose();dispose.forEach(f=>f());group.removeFromParent();group.clear()}}
}
