/** A lightning strike as somebody in the street sees it. */
export interface Strike {
  readonly id:number
  /** Seconds of the storm at which it begins to shine. */
  readonly at:number
  /** Where it stands, in metres of the city, and how high the cloud is from which it comes. */
  readonly x:number;readonly z:number;readonly top:number
  /** How bright it is, from 0 to 1. Only one that is `great` lights the street, and only that one has a channel. */
  readonly power:number
  readonly great:boolean
}
/** What the town knows of a thunderstorm while one is on its way. Every answer comes from the one plan of the storm, so all who ask agree. */
export interface Storm {
  /** Seconds since it began. */
  readonly t:number
  /** Seconds until the first heavy drops fall on a place. Zero or less once they have, and Infinity after the rain has left it. */
  rainIn(x:number,z:number):number
  /** How hard it rains on a place, from 0 to 1, and up to 2 under the wall of water. */
  rain(x:number,z:number):number
  /** The wind at a place: the way it blows as a unit vector, and its strength, where 1 is a fresh wind and 1.7 the first gust. */
  wind(x:number,z:number):{x:number;z:number;strength:number}
  /** The last great strike, for three seconds after it. Somebody who sees it flinches, and looks there. */
  readonly strike?:Strike
  /** What is left of the current of the street lamps at a place, from 0 to 1. */
  mains(x:number,z:number):number
}
/** What the light of the street gets from it, where the eye is. */
export interface Gloom {
  /** How dark the cloud overhead makes the day, from 0 to 1. */
  gloom:number
  /** How far the rain is more than a usual one, from 0 to 1. */
  pour:number
  /** How warm ground smokes in the sun after it, from 0 to 1. */
  steam:number
}
/** All of it at once: what the town knows, and what the light of the street gets. */
export interface StormNow extends Storm,Gloom {}
/** The way that the gale of a storm blows at a place, from its first gust until the rain has passed. */
export function galeAt(storm:Storm,{x,z}:{x:number;z:number}){
  const wind=storm.wind(x,z)
  return wind.strength>.72||storm.rain(x,z)>0?wind:undefined
}
