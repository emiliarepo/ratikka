import type {Group,Matrix4} from 'three'
import type {Position} from '../../vehicles/saloon/index.js'
import {createPeople} from '../people/crowd.js'
import type {Shape} from '../../render/gpu/lit.js'
import type {Spot,StreetPerson} from '../people/index.js'
import {lookOf} from '../people/body/look.js'
import {seed,transform,type Part} from '../people/kit.js'

/** The shoulders of an adult of 1.76 m, and of the figure that the props in hand were made for. */
const SHOULDER=1.375,MADE_FOR=1.24

/** A number that stays with one role of one scene. */
export function castId(scene:string,i:number){
  let n=17+i
  for(const letter of scene)n=Math.imul(n,31)+letter.charCodeAt(0)
  return seed(n)%900000+72000000
}
/** Height of a grown-up in a scene, as a share of 1.76 m. */
export const tallness=(id:number)=>.93+seed(id+41)%9*.0125
const heights=new Map<number,number>()
export function childHeight(id:number){
  let h=heights.get(id)
  if(h===undefined)heights.set(id,h=lookOf(id,'summer',{stage:'child'}).height)
  return h
}
/** How much larger things in hand are for a person of this height. */
export const fitted=(height:number)=>height*SHOULDER/MADE_FOR
export const scaled=([x,y,z]:Spot,k:number):Spot=>[x*k,y*k,z*k]

export type Member=Omit<StreetPerson,'speed'|'y'>&{y:number;speed?:number}

/** The people of all encounters. The cast of the last frame stays readable. */
export function company(group:Group,part:Part,light?:Shape){
  const people=createPeople(group,part,undefined,light),cast:StreetPerson[]=[]
  let night=0,season='summer',eye:Position
  people.setShadows(true)
  return {
    cast:cast as readonly StreetPerson[],
    begin(dark:number,when:string,from:Position){
      cast.length=0
      night=dark;season=when;eye=from
      people.begin(night)
    },
    draw(member:Member,time:number,distance=0){
      const person:StreetPerson={speed:0,...member}
      cast.push(person)
      people.draw(person,time,season,distance,eye)
    },
    finish:people.finish,
    dispose:people.dispose,
  }
}
export type Company=ReturnType<typeof company>
/** Where a person stands in the world, for things that go with them. */
export const standing=({x,y,z,yaw}:Pick<Member,'x'|'y'|'z'|'yaw'>,k=1):Matrix4=>transform(null,x,y,z,0,yaw,0,k,k,k)
