import type {Bicycle} from '../core/cycling.js'
import type {Rave} from '../life/encounters/popups.js'
import type {Call,Fall} from './engine/nature.js'
import type {Kind,fires} from './engine/packet.js'
import type {Floor} from './engine/people.js'
import type {Drum} from './engine/rain.js'
import type {Wheels} from './engine/road.js'
import type {Thing} from './engine/things.js'
import type {hums} from './engine/hum.js'
import type {Sole} from './engine/shoes.js'
import type {Machine} from './engine/tram.js'

export type TramVoice=Machine
export type {Call,Drum,Floor,Sole,Wheels}
/** Something in the city that makes a sound, and where it is from the ears: metres to the right, up and ahead. */
export interface Placed {
  /** The same for as long as it is the same thing. */
  id:number
  kind:Exclude<Kind,'none'>
  type?:Machine|Wheels|Call|Floor|Thing|Fall|typeof hums[number]
  x:number;y:number;z:number
  /** What a wall in between leaves of it, and from which pitch on it keeps the rest. */
  gain:number
  cut:number
  /** In the same car as the ears. */
  indoor?:boolean
  /** Which of three trams, and which part of it: front, middle, end or body. */
  machine?:number
  part?:number
  /** A tram that is far away, without its smallest sounds. */
  other?:boolean
  speed?:number
  power?:number
  brake?:number
  bend?:number
  doors?:number
  /** How rough the stones under it are. For a tram, 1 on a bridge. */
  setts?:number
  /** Two of a kind sound different when these differ. */
  seed?:number
  amount?:number
  /** How long a thing goes on, in seconds, and how fast. */
  long?:number
  pace?:number
  /** Axles that run over a gap in the rail in this step: how hard, and after how many seconds. */
  knocks?:readonly number[]
  /** How hard a loose door of the tram around the ears strikes in this step, from 0 to 1. */
  rattle?:number
  /** A foot that comes down in this step, and how much of a run it is. */
  foot?:number
  /** What that shoe has under it. */
  sole?:Sole
  /** How deep a puddle the shoe or the wheels are in, from 0 to 1. */
  deep?:number
  ring?:boolean
  /** Sand that a tram blows on the rail before this bogie, and how much its wheels slip, from 0 to 1. */
  sand?:number
  slip?:number
  /** Speed of the wheels that the motors turn, in m/s, if they slip. */
  spin?:number
  /** Decibels that a rail is rougher than others, and that the ground under it answers louder. */
  rough?:number
  ground?:number
  /** Short waves in the rail and a groove full of sand or leaves, from 0 to 1, and how readily a wheel sings there, 1 for an ordinary rail. */
  wavy?:number
  filled?:number
  keen?:number
}
/** A rocket that is heard in this step: its burst, its rise or the thump of its tube, metres to the east, up and to the south of the ears. */
export interface Shot {
  what:number;kind:typeof fires[number];x:number;y:number;z:number;calibre:number
  /** Seconds for which it rises or its stars burn. */
  long:number
  gain:number;cut:number
  /** Seconds until it is heard. */
  delay:number
}
/** How the place answers. */
export interface Room {
  /** Seconds until an echo has died away, how loud it is against its source at one metre, and up to which pitch it goes. */
  tail:number;echo:number;dull:number
  /** Metres from wall to wall. */
  wide:number
  /** Walls that face the ears: the way to each, as right and ahead, the metres to it and how much of it stands there. */
  walls:readonly number[]
  /** From where to where each of them runs, in metres to the left of its foot as seen from the ears. Without it a wall has no end. */
  spans?:readonly number[]
  /** How much stone is overhead, from 0 to 1. Then the answer belongs to what sounds under it. */
  vault?:number
  /** Leaves around the ears, from 0 to 1. */
  leaves:number
  /** How much of the rain something overhead keeps off the ears, from 0 to 1, and what the rain drums on there. */
  roof?:number
  drum?:Drum
  /** How near a parked car stands, whose tin rings under the drops, from 0 to 1. */
  tin?:number
}
export interface SoundFrame {
  stock?:TramVoice
  view?:'cab'|'saloon'|'walk'|'exterior'
  weather?:'clear'|'clouds'|'rain'|'snow'|'overcast'|'mist'
  time?:number
  dt?:number
  speed?:number
  traction?:number
  brake?:number
  curvature?:number
  doors?:number
  cycling?:Pick<Bicycle,'speed'|'surface'|'pedalling'|'railHits'|'crank'>
  /** The foot that has just come down, -1 for left and 1 for right, and how much of a run it is. */
  footfall?:-1|0|1
  running?:number
  distance?:number
  hour?:number
  wind?:number
  /** The wiper before the driver, if it moves: seconds since it left its rest, and how many it takes out and back. */
  wiper?:{at:number;sweep:number}
  volume?:number
  muted?:boolean
  city?:number
  rave?:{set:Rave['set'];distance:number;pan:number}
  /** Everything around the ears. Without it only the tram sounds, straight ahead. */
  placed?:readonly Placed[]
  room?:Room
  /** What the street has beyond that: how many walk there, how much of one of them gets here, and what all the cars together leave at the ears. */
  rest?:Readonly<{walk:number;near:number;tyres:number}>
  /** The night of the rockets: how busy the whole city is, what is heard of it now, and the bearing of the ears. */
  rockets?:{busy:number;shots:readonly Shot[];yaw:number}
  floor?:Floor
  /** The overhead wire has no current, so no fan and no compressor of a tram runs. */
  dead?:boolean
  /** What is left of the city beyond the street, and of the hum of its mains over the roofs, from 0 to 1. */
  still?:number
  current?:number
  /** How far deep new snow swallows the city, from 0 to 1. */
  deep?:number
  /** Snow on the ground, from 0 to 1, and how hard it rains or snows. */
  lying?:number
  fall?:number
  /** How hard drops from a tree fall on the roof of the car that the ears are in, next to steady rain, from 0 to 1. */
  patter?:number
  /** How wet the street is, from 0 to 1. Without it, it is wet while it rains. */
  wet?:number
  /** How hard it freezes in still air, from 0 to 1. Snow squeaks then, and one hears far. */
  cold?:number
}
