// The score runs on audio time. Changing the timetable, simulation speed or
// passenger seat cannot skip a phrase. Fetch on demand and allow the previous cue to fade.
// Title, length and loudness in LUFS. Browsers keep these files for a year, so
// a changed recording needs a new name.
export const tracks={
  tango:['Vaihto Hakaniemessä','2:10',-19],
  standing:['Merinäköala, seisomapaikka','1:58',-19],
  window:['Ikkunapaikka merelle','2:07',-19],
  metro:['Seuraava asema, sama tunneli','2:10',-19],
  empty:['Tyhjä vaunu, valot päällä','2:08',-19],
  solo:['Vaihto Hakaniemessä, yksin','1:55',-19],
  kantele:['Lunta vaihteessa','2:07',-19],
  bay:['Selkävesi','1:52',-23],
  frost:['Pakkasaamu','2:02',-23],
  harbour:['Iltasatama','1:59',-23]
} as const

export type TrackId = keyof typeof tracks
const titles=['tango','standing'] as const
type Title=typeof titles[number]
/** Written but not approved yet. A line in `tracks` and the file make it play. */
type Slot='escalator'
/** How often each piece comes up in a scene, relative to the others. */
type Pool=Partial<Record<TrackId|Slot,number>>
export type JourneyPolicy = 'off' | 'sparse' | 'often'
type Policy = JourneyPolicy | 'menu'
export interface ScoreSettings {
  volume: number
  music: number
  muted?: boolean
  journeys: JourneyPolicy
}
export interface ScoreScene {
  night?: number
  watery?: number
  weather?: string
  season?: string
  /** In the Metro, or under the ground on foot, in a tram or in a train. */
  below?: boolean
  /** On a commuter train. */
  train?: boolean
}
type ReadTrack = (url: URL, init: {signal: AbortSignal}) => Promise<Pick<Response,'ok'|'status'|'arrayBuffer'>>
interface ScoreOptions {
  read?: ReadTrack
  random?: () => number
}
type GainControl=Pick<AudioParam,'value'> & {
  cancelScheduledValues(time:number):unknown
  setTargetAtTime(value:number,time:number,constant:number):unknown
}
interface Sound {readonly duration:number}
interface CueGain<Node> {
  gain:GainControl
  connect(destination:Node):Node
  disconnect():void
}
interface CueSource<Buffer,Node> {
  buffer:Buffer|null
  connect(destination:Node):{connect(destination:Node):unknown}
  onended:((event:Event)=>void)|null
  start():void
  stop(when:number):void
  disconnect():void
}
export interface ScoreContext<Buffer extends Sound=AudioBuffer,Node=AudioNode> {
  readonly currentTime:number
  readonly state:AudioContextState
  destination:Node
  decodeAudioData(bytes:ArrayBuffer):Promise<Buffer>
  createGain():Node & CueGain<Node>
  createBufferSource():CueSource<Buffer,Node>
}
interface Cue<Buffer extends Sound,Node> {
  source:ReturnType<ScoreContext<Buffer,Node>['createBufferSource']>
  gain:Node & CueGain<Node>
  ends:number
}

function isTrack(id: unknown): id is TrackId {
  return typeof id==='string' && Object.hasOwn(tracks,id)
}

const isTitle=(id:TrackId):id is Title=>titles.some(title=>title===id)

/** The tango and its solo version share a tune, so they never follow each other. */
const tune=(id:TrackId|'')=>id==='solo'?'tango':id

/** Leave out missing pieces and, while others remain, the tune that played last. */
function eligible<T extends TrackId>(pool:readonly T[],previous:TrackId|'',failed:ReadonlySet<TrackId>){
  const available=pool.filter(id=>!failed.has(id)),fresh=available.filter(id=>tune(id)!==tune(previous))
  return fresh.length?fresh:available
}

function poolFor({night=0,watery=0,weather,season,below,train}: ScoreScene):Pool{
  const dark=night>.46,waterside=watery>.28,winter=season==='winter'||weather==='snow'
  if(below)return dark?{metro:3,escalator:2,empty:3}:{metro:3,escalator:3,standing:1}
  if(weather==='rain'||weather==='mist')return {solo:1,empty:1}
  return {
    ...dark?{empty:3,solo:2,...!waterside&&{escalator:2}}:
      season==='autumn'?{solo:2,standing:2,window:1}:{tango:2,standing:2,window:2},
    ...waterside&&(night>.12?{harbour:2}:{bay:2}),
    ...train&&{escalator:3},
    // The kantele stays a rare sight of winter.
    ...winter&&{frost:2,kantele:1}
  }
}

export function choosePiece(scene: ScoreScene,previous: TrackId | '',random=Math.random,
                            failed:ReadonlySet<TrackId>=new Set()): TrackId|undefined{
  const pool=poolFor(scene),choices=eligible(Object.keys(pool).filter(isTrack),previous,failed)
  const weight=(id:TrackId)=>pool[id]??0
  let left=random()*choices.reduce((sum,id)=>sum+weight(id),0)
  return choices.find(id=>(left-=weight(id))<0)??choices.at(-1)
}

/** The loudness of a trip's music in LUFS before the volume settings. */
const JOURNEY=-23

export function silence(menu: boolean,policy: Policy,first: boolean,random=Math.random){
  if(menu)return first?0:8+random()*11
  if(policy==='off')return Infinity
  if(policy==='often')return first?12+random()*9:27+random()*49
  return first?48+random()*39:160+random()*152
}

function smooth(param: GainControl,value: number,clock: number,tau: number){
  param.cancelScheduledValues(clock)
  param.setTargetAtTime(value,clock,tau)
}

export class Score<Buffer extends Sound=AudioBuffer,Node=AudioNode> {
  ctx?: ScoreContext<Buffer,Node>
  output?: Node & CueGain<Node>
  policy?: Policy
  level=0
  duck?: boolean
  current: TrackId | ''=''
  previous: TrackId | ''=''
  previousTitle: Title | ''=''
  failed=new Set<TrackId>()
  menu=true
  next=0
  duckUntil=0
  talking=false
  /** Whether the trip is under the ground, and since when it has looked otherwise. */
  below=false
  crossed=Infinity
  cue: Cue<Buffer,Node> | null=null
  request: (AbortController & {id: TrackId}) | null=null
  closed=false
  settings: ScoreSettings
  read: ReadTrack
  random: () => number

  constructor(settings: ScoreSettings,{read=fetch,random=Math.random}: ScoreOptions={}){
    this.settings=settings
    this.read=(url,init)=>read(url,init)
    this.random=random
  }
  attach(ctx: ScoreContext<Buffer,Node> | undefined){
    if(this.closed||this.ctx===ctx||!ctx)return
    this.ctx=ctx
    this.output=ctx.createGain()
    this.output.gain.value=0
    this.output.connect(ctx.destination)
    this.configure()
  }
  scene(menu: boolean){
    if(this.menu===menu)return
    this.menu=menu
    this.cancel(menu?1.5:3.75)
    this.duckUntil=0
    this.crossed=Infinity
    this.next=Infinity
    this.configure()
  }
  configure(){
    const s=this.settings,c=this.ctx
    if(!c||this.closed)return
    const policy=this.menu?'menu':s.journeys
    const level=s.muted?0:s.volume*s.music
    const changed=this.policy&&this.policy!==policy
    this.policy=policy
    if((policy==='off'&&!this.menu)||!level){
      this.cancel(.06)
      this.next=Infinity
    }else if(!Number.isFinite(this.next)||changed&&this.next>c.currentTime){
      this.next=c.currentTime+silence(this.menu,policy,true,this.random)
    }
    this.level=level
    this.gain(true)
  }
  gain(force=false){
    const c=this.ctx
    if(!c||!this.output)return
    const duck=this.talking||this.duckUntil>c.currentTime
    if(!force&&this.duck===duck)return
    this.duck=duck
    const target=this.level*(this.menu?.93:.67)*(duck?.4:1)
    smooth(this.output.gain,target,c.currentTime,target===0?.008:duck?.045:force?.07:.76)
  }
  /** Lower the music from the first word of a line until just after the last. */
  speech(talking: boolean){
    if(this.talking===talking)return
    this.talking=talking
    if(!talking)this.soften(.5)
    this.gain()
  }
  soften(seconds: number){
    if(!this.ctx||!this.current||this.closed)return
    this.duckUntil=Math.max(this.duckUntil,this.ctx.currentTime+seconds)
    this.gain()
  }
  cancel(tail: number){
    if(this.request){
      this.request.abort()
      this.request=null
    }
    const cue=this.cue
    this.cue=null
    this.current=''
    if(!cue||!this.ctx)return
    const now=this.ctx.currentTime
    smooth(cue.gain.gain,0,now,Math.max(.008,tail/5))
    cue.source.stop(now+tail)
  }
  preview(id: unknown){
    if(!this.menu||!this.ctx||!isTrack(id)||this.closed||!this.level)return
    const stopping=this.current===id||this.request?.id===id
    this.cancel(.65)
    this.next=this.ctx.currentTime+1
    if(stopping){
      this.next+=silence(true,'menu',false,this.random)
      return
    }
    this.failed.delete(id)
    this.load(id)
  }
  async load(id: TrackId){
    const c=this.ctx,output=this.output
    if(!c||!output||this.closed)return
    const controller=Object.assign(new AbortController(),{id})
    this.request=controller
    try{
      const data=await this.read(new URL('./tracks/'+id+'.mp3',import.meta.url),{signal:controller.signal})
      if(this.request!==controller)return
      if(!data.ok)throw Error('Music HTTP '+data.status)
      const bytes=await data.arrayBuffer()
      if(this.request!==controller)return
      const buffer=await c.decodeAudioData(bytes)
      if(this.request!==controller)return
      const source=c.createBufferSource(),gain=c.createGain()
      source.buffer=buffer
      gain.gain.value=0
      const level=this.menu?1:10**((JOURNEY-tracks[id][2])/20)
      gain.gain.setTargetAtTime(level,c.currentTime,this.menu?.21:1.04)
      source.connect(gain).connect(output)
      const cue={source,gain,ends:c.currentTime+buffer.duration}
      source.onended=()=>{
        source.disconnect()
        gain.disconnect()
        if(this.cue!==cue)return
        this.cue=null
        this.current=''
        this.next=c.currentTime+silence(this.menu,this.settings.journeys,false,this.random)
      }
      source.start()
      this.cue=cue
      this.current=id
      this.previous=id
      if(this.menu&&isTitle(id))this.previousTitle=id
    }catch(error){
      if(this.request!==controller)return
      this.failed.add(id)
      this.next=c.currentTime+30
      console.warn('Skipping unavailable music',id,error instanceof Error?error.message:error)
    }finally{
      if(this.request===controller)this.request=null
    }
  }
  /** Fade a piece that belongs above the ground on the way down, and the other way round. */
  private cross(context: ScoreScene){
    const now=this.ctx?.currentTime??0,below=!!context.below
    if(below===this.below){this.crossed=Infinity;return}
    this.crossed=Math.min(this.crossed,now)
    // A bridge or a short underpass is not a change of place.
    if(now-this.crossed<8)return
    this.below=below
    this.crossed=Infinity
    if(!this.cue||!this.current||this.cue.ends-now<40||this.current in poolFor(context))return
    this.cancel(6)
    this.next=now+12+this.random()*13
  }
  update(context: ScoreScene){
    const c=this.ctx
    if(!c||c.state!=='running'||this.closed)return
    this.gain()
    if(!this.menu)this.cross(context)
    if(this.request||this.cue||this.talking||!this.level||c.currentTime<this.next)return
    const id=this.menu?eligible(eligible(titles,this.previous,this.failed),this.previousTitle,this.failed)[0]
      :choosePiece(context,this.previous,this.random,this.failed)
    if(!id){this.next=c.currentTime+30;return}
    return this.load(id)
  }
  dispose(){
    this.closed=true
    this.cancel(0)
    this.output?.disconnect()
  }
}
