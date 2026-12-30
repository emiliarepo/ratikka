/** What the page tells the sound engine at each step, as one row of numbers, so that nothing has to be tidied up afterwards. */
export const kinds=['none','tram','road','steps','talk','bird','shore','vent','gutter','siren','church','door'] as const
export type Kind=typeof kinds[number]
export const VOICES=16,WALLS=4
const index=<K extends string>(names:readonly K[])=>Object.fromEntries(names.map((name,i)=>[name,i])) as Record<K,number>
const world=['level','inside','shell','muffle','rain','wind','snow','city','leaves','speed','wiper','sweep','tail','echo','dull','wide','floor','effort','frost',
  'pedalling','riding','setts','roof','drum','tin','cold'] as const
/** Where each number about the whole place stands. */
export const W=index(world)
const voice=['id','kind','type','part','machine','x','y','z','gain','cut','indoor','speed','power','brake','bend','doors','seed','amount','setts'] as const
/** Where each number about one sound stands. */
export const S=index(voice)
export const WALL_AT=world.length,VOICE_AT=WALL_AT+WALLS*4,VOICE=voice.length,EVENT_AT=VOICE_AT+VOICES*VOICE,EVENTS=40,EVENT=5
/** The first number of an event says what it is: an axle over a gap in the rail, a foot that comes down, a bell, or the
 * lever of the cab in its next notch. */
export const IMPACT=1,FOOT=2,OWN_FOOT=3,TRAM_BELL=4,BIKE_BELL=5,NOTCH=6
export const PACKET=EVENT_AT+1+EVENTS*EVENT
