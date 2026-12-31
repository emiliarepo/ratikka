import type {Node} from 'three/webgpu'
import {Fn,If,float,mix,positionWorld,select,smoothstep,varying,vec3} from 'three/tsl'
import {among} from '../../render/gpu/nodes.js'
import {houseAt,now,plotAt,running} from '../../render/standing.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** The materials of the ground by their numbers in the city. */
const MEADOW=1,WOOD=2,ROCK=4,SOIL=15,GRAVEL=9,SETTS=11,ROAD_SETTS=22
/** The years between which each kind of street gives way to the one before it, the oldest places last. No map says when a street was paved, so this is
 * a rule: asphalt after the war, setts in the stone city, gravel before that, and in the end the ground as it was. */
const ASPHALT_YEARS=[1928,1958],SETTS_YEARS=[1868,1896],GRAVEL_YEARS=[1752,1812]
/** The years between which grass and mud come and go on a street of gravel: thin when the stone city begins, and half of it before. */
const COUNTRY=[1812,1884]
/** Metres above the sea below which the shore is bare, and how steep the ground is where soil no longer holds. */
const SHORE=1.4,STEEP=.34

/** What grows or lies here without a city: bare rock on slopes, crests and the shore, wood on the high ground, and meadow between. */
export function wildAt(height:F,slope:F,broad:F,fine:F):F{
  const rocky=smoothstep(.12,STEEP,slope).add(smoothstep(SHORE*1.8,SHORE*.5,height)).add(smoothstep(.56,.7,broad)).add(fine.sub(.5).mul(.7))
  return select(rocky.greaterThan(.62),ROCK,select(broad.add(fine.sub(.5).mul(.25)).greaterThan(.44),WOOD,MEADOW)) as unknown as F
}
/** Whether a corner of the ground lies on the plot of a house, how far the wood is back there, and how much of the house stands. The ground has a corner
 * on every metre, and its picture has no texture left to look this up for each pixel. */
const plotBelow=()=>varying(Fn(()=>{
  const {slot,index}=plotAt(positionWorld.xz),on=index.greaterThan(0).and(index.lessThan(253.5)),h=houseAt(slot,index)
  return select(running.greaterThan(0).and(on),vec3(1,h.z,h.w),vec3(0)) as unknown as Node<'vec3'>
})())
interface Place {id:F;second:F;blend:F;p:V2;height:F;slope:F;grown:(p:V2,scale:number,shift?:number)=>F}
/** Turns the ground of today into that of the year. Each place changes at a moment of its own, so that a street changes in patches. */
export function agedGround({id,second,blend,p,height,slope,grown}:Place){
  const plot=plotBelow()
  If(running.greaterThan(0),()=>{
    const broad=grown(p,.021,5).mul(.65).add(grown(p,.09,3).mul(.35)).toVar(),fine=grown(p,.9).mul(.6).add(grown(p,4.1).mul(.4)).toVar()
    const lot=smoothstep(.22,.78,broad.mul(.6).add(fine.mul(.4))).toVar(),wild=wildAt(height,slope,broad,fine).toVar()
    const tufts=grown(p,.34,11).mul(.4).add(broad.mul(.12)).add(fine.mul(.26)).add(grown(p,11).mul(.22)).toVar(),back=smoothstep(COUNTRY[0],COUNTRY[1],now).oneMinus()
    const gravel=select(tufts.lessThan(mix(.37,.475,back)),MEADOW,select(tufts.greaterThan(mix(.66,.575,back)),SOIL,GRAVEL)).toVar()
    const older=(years:readonly number[])=>now.lessThan(mix(years[0],years[1],lot))
    const change=(m:F)=>{
      const paved=m.greaterThan(5.5).and(among(m,14,15,20).not()).and(m.lessThan(30)).toVar()
      If(among(m,7,23,24,18,8,25).and(older(ASPHALT_YEARS)),()=>{m.assign(select(among(m,8,23,24),SETTS,ROAD_SETTS))})
      If(paved.and(older(SETTS_YEARS)),()=>{m.assign(gravel)})
      If(paved.and(older(GRAVEL_YEARS)),()=>{m.assign(wild)})
    }
    change(id as never)
    change(second as never)
    If(plot.x.greaterThan(.5),()=>{
      const h=plot.div(plot.x).toVar()
      // The plot of a house: soil first, and then what grows from it.
      If(h.z.lessThan(.999),()=>{
        id.assign(select(h.y.greaterThan(fine.mul(.6).add(.1)),wild,select(fine.greaterThan(.52),GRAVEL,SOIL)))
        second.assign(id)
        blend.assign(float(0))
      })
    })
  })
}
