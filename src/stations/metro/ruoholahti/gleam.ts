import type {Node} from 'three/webgpu'
import {abs,clamp,float,floor,length,max,min,mix,normalize,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {type Finish} from '../../parts/platforms/gleam.js'

type Plan=readonly [number,number]
export interface HallPlan {west:number;south:number;north:number;returnWall:number;doorRise:number;front:number;lifts:boolean;lanes:readonly number[]}
export const columns=[-3.57,.04,3.65,7.26],columnLine=1.256,machines=[-11.49,-9.13]
export const lamps=[-14.8,-12.16,-9.51,-6.9,-4.27,-1.66,1.05,3.54,5.86]

/** The platform floor around the ceramic square. `size` is the length of the island and half its width at both ends; `pendants` are the steps between the lamps and their height. */
export const squareGleam=(seat:Plan,[long,near,far]:readonly [number,number,number],[pitchX,pitchZ,high]:readonly [number,number,number]):Finish=>({place,eyeRay,map,plain})=>{
  const grain=texture(map,place).g
  const deck=place.mul(2.4)
  const ray=eyeRay.xz.div(max(.05,eyeRay.y.negate()))
  const hit=deck.add(ray.mul(high)).add(vec2(.55,.3).mul(grain.sub(.91)))
  const pitch=vec2(pitchX,pitchZ)
  const lamp=clamp(floor(hit.div(pitch).add(.5)),vec2(-1),vec2(1))
  const d=hit.sub(lamp.mul(pitch))
  const blur=length(ray).mul(.14).add(.18)
  const pool=smoothstep(.06,blur.add(.26),length(d)).oneMinus()
  const raft=abs(deck.add(ray.mul(5.45)))
  const centre=smoothstep(1.38,1.96,max(raft.x,raft.y)).oneMinus()
  const tray=deck.add(vec2(...seat)).add(ray.mul(3.74))
  const margin=mix(float(near),far,tray.x.div(long)).sub(abs(tray.y))
  const rows=abs(abs(margin.sub(2.46)).sub(1.81))
  const inRoom=smoothstep(0,2,min(tray.x,float(long).sub(tray.x)))
  const strip=inRoom.mul(smoothstep(.06,blur.mul(.66).add(.41),rows).oneMinus())
  const board=abs(deck.add(ray.mul(3.24)).add(vec2(13.13,0)))
  const panel=smoothstep(.5,1.53,max(board.x,board.y.mul(.27))).oneMinus()
  const gloss=abs(normalize(eyeRay).y).oneMinus().mul(.21).add(.19).mul(grain).mul(grain)
  const cove=deck.add(ray.mul(2.08)).add(vec2(8.44,0))
  const side=abs(cove.y)
  const glass=smoothstep(.15,.83,abs(cove.x.add(side.sub(5.8).mul(.16).mul(side.sub(5.8))))).oneMinus().mul(smoothstep(2.6,4,side)).mul(smoothstep(7.5,8.7,side).oneMinus())
  const direct=vec3(.87,.93,1).mul(strip.mul(.41).add(pool.mul(.62).mul(step(.5,length(lamp)))))
  return plain.add(direct.add(vec3(1,.97,.91).mul(centre).mul(.21)).add(vec3(1,.5,.4).mul(panel)).add(glass.mul(.49)).mul(gloss))
}

/** The ticket hall floor: strips on the ceiling, and shade under columns, machines, gates and walls. */
export const hallGleam=(plan:HallPlan,gates:readonly Plan[]):Finish=>({place,eyeRay,map,plain})=>{
  const floorPos=place.mul(2.1)
  const grain=texture(map,place).g
  const hit=floorPos.add(eyeRay.xz.mul(3.55).div(max(.1,eyeRay.y.negate())))
  let pool:Node<'float'>=float(0)
  let reflected:Node<'float'>=float(0)
  for(const at of lamps){
    pool=pool.add(smoothstep(.2,1.95,abs(float(at).sub(floorPos.x))).oneMinus())
    reflected=reflected.add(smoothstep(.05,.59,abs(float(at).sub(hit.x).add(grain.sub(.71).mul(.67)))).oneMinus())
  }
  const edge=smoothstep(plan.north,plan.north+3.6,floorPos.y).oneMinus()
  const side=smoothstep(1.05,1.08,floorPos.y)
  let column:Node<'float'>=float(10)
  for(const at of plan.lifts?columns:columns.slice(0,1))column=min(column,abs(floorPos.x.sub(at)))
  const clearance=min(length(vec2(column,floorPos.y.sub(columnLine))),length(floorPos.sub(vec2(-4.07,1.26))))
  const border=mix(float(plan.front),plan.south,step(floorPos.x,plan.returnWall))
  const wall=min(min(floorPos.x.sub(plan.west),floorPos.y.sub(plan.north)),border.sub(floorPos.y))
  const flank=smoothstep(plan.returnWall,plan.returnWall+.04,floorPos.x).mul(side)
  const glaze=edge.mul(.14).mul(smoothstep(.1,2.4,abs(hit.y.add(4.83))).oneMinus())
  let seen:Node<'vec3'>=plain.mul(pool.mul(.19).add(.49).add(edge.mul(.16)).add(flank.mul(.62)).mul(mix(.28,1,smoothstep(.14,.66,clearance))))
  seen=seen.mul(mix(.63,1,smoothstep(0,.78,wall)))
  const kiosk=min(abs(floorPos.x.sub(machines[0])),abs(floorPos.x.sub(machines[1])))
  seen=seen.mul(mix(.42,1,smoothstep(.28,.92,length(vec2(kiosk,floorPos.y.sub(plan.south).add(.25))))))
  let reader:Node<'float'>=float(10)
  for(const gate of gates)reader=min(reader,length(floorPos.sub(vec2(...gate))))
  seen=seen.mul(mix(.24,1,smoothstep(.06,.5,reader)))
  const bin=abs(floorPos.sub(vec2(-2.78,1.26))).sub(vec2(.52,.23))
  seen=seen.mul(mix(.5,1,smoothstep(0,.35,length(max(bin,vec2(0))))))
  const lit=smoothstep(2,4,abs(hit.y)).oneMinus().mul(reflected)
  seen=seen.add(vec3(.93,.97,1).mul(grain).mul(lit.mul(.096).add(glaze)))
  return seen.add(vec3(.05,.074,.095).mul(edge).mul(smoothstep(.3,1.35,abs(hit.y.add(4.83))).oneMinus()))
}
