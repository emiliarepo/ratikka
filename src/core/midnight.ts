type Place=Readonly<{x:number;y:number;z:number}>
/** Who comes out for it, and where they look. Both answers are the same for everybody who asks at the same time. */
export interface Party {
  /** How many more people than on other nights stand outside in small groups at a place, from 0 to 1. It rises from ten to midnight, falls until half past, and is 0 where nobody lives. */
  crowd(x:number,z:number):number
  /** The burst that somebody at a place would look at now. It stays the same one for a second and a half. */
  brightest(x:number,z:number):Place|undefined
}
/** What the town sees of the night when every yard sends up rockets. It is handed on only while there are some. */
export interface Midnight {
  /** How busy the sky is: next to 0 for the first impatient ones and the last lonely one, 1 at midnight. */
  readonly busy:number
  /** The burst that is worth a look: large, near and fresh. It stays the same one for at least a second and a half. Left out while there is none. */
  readonly burst?:Place
  readonly party?:Party
}

/** The rockets of a night that goes by in seconds: how long after midnight they are, the clock of that night, and how much of them can be seen. */
export interface Lapse {t:number;clock:number;share:number}
