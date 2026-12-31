/** What the page tells the sound engine at each step, as one row of numbers, so that nothing has to be tidied up afterwards. */
export const kinds=['none','tram','road','steps','talk','bird','shore','vent','gutter','siren','church','door','horn','gong','dog','thing','crowd','hum'] as const
export type Kind=typeof kinds[number]
export const VOICES=16,WALLS=6
const index=<K extends string>(names:readonly K[])=>Object.fromEntries(names.map((name,i)=>[name,i])) as Record<K,number>
const world=['level','inside','shell','muffle','rain','wind','snow','city','leaves','speed','wiper','sweep','tail','echo','dull','wide','floor','effort','frost',
  'pedalling','riding','setts','roof','drum','tin','rockets','yaw','cold','soak','near left','near right','gap left','gap right','hush','vault','walk','near','tyres','dead','still','current'] as const
/** Where each number about the whole place stands. */
export const W=index(world)
const voice=['id','kind','type','part','machine','x','y','z','gain','cut','indoor','speed','power','brake','bend','doors','seed','amount','setts','sand','slip','rough','ground','spin','wavy','filled','keen'] as const
/** Where each number about one sound stands. */
export const S=index(voice)
/** A wall is the way to it as right and ahead, the metres to it, how much of it stands there, and from where to where it runs, in metres to the left of its foot. */
export const WALL=6,WALL_AT=world.length,VOICE_AT=WALL_AT+WALLS*WALL,VOICE=voice.length,EVENT_AT=VOICE_AT+VOICES*VOICE,EVENTS=40,EVENT=5
/** The first number of an event says what it is: an axle over a gap in the rail, a foot that comes down, a bell, the
 * lever of the cab in its next notch, or a door that strikes its track. */
export const IMPACT=1,FOOT=2,OWN_FOOT=3,TRAM_BELL=4,BIKE_BELL=5,NOTCH=6,RATTLE=7
/** What burns over the roofs, by the names of the plan of that night. */
export const fires=['peony','chrysanthemum','willow','palm','ring','crackle','comet','salute','crossette','strobe'] as const
const shot=['what','kind','x','y','z','calibre','long','gain','cut','delay'] as const
/** Where each number about one shot stands. Its place counts from the ears to the east, up and to the south. */
export const F=index(shot)
export const SHOTS=32,SHOT=shot.length,SHOT_AT=EVENT_AT+1+EVENTS*EVENT
export const PACKET=SHOT_AT+1+SHOTS*SHOT
