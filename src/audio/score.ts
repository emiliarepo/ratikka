// The score runs on audio time. Changing the timetable, simulation speed or
// passenger seat cannot skip a phrase. Fetch on demand and allow the previous cue to fade.
export const tracks={
  menu:['Kesä jää ikkunaan','2:03'],
  dawn:['Aamun puolella','1:58'],
  bay:['Selkävesi','1:52'],
  city:['Kivijalkojen välissä','1:46'],
  night:['Yövuoro','2:00'],
  arcade:['Holvikäytävä','1:49'],
  lamps:['Viimeiset valot','2:00'],
  ferry:['Lautan vana','2:10'],
  rain:['Sateen jälki','2:04'],
  frost:['Pakkasaamu','2:02'],
  harbour:['Iltasatama','1:59']
}

export type TrackId = keyof typeof tracks
const titles=['menu','dawn'] as const
type Title=typeof titles[number]
type Journey = Exclude<TrackId,Title>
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
export interface ScoreContext<Buffer=AudioBuffer,Node=AudioNode> {
  readonly currentTime:number
  readonly state:AudioContextState
  destination:Node
  decodeAudioData(bytes:ArrayBuffer):Promise<Buffer>
  createGain():Node & CueGain<Node>
  createBufferSource():CueSource<Buffer,Node>
}
interface Cue<Buffer,Node> {
  source:ReturnType<ScoreContext<Buffer,Node>['createBufferSource']>
  gain:Node & CueGain<Node>
}

function isTrack(id: unknown): id is TrackId {
  return typeof id==='string' && Object.hasOwn(tracks,id)
}

function eligible<T extends TrackId>(pool:readonly T[],previous:TrackId|'',failed:ReadonlySet<TrackId>){
  const available=pool.filter(id=>!failed.has(id))
  return available.length>1?available.filter(id=>id!==previous):available
}

export function choosePiece({night=0,watery=0,weather,season}: ScoreScene,previous: TrackId | '',random=Math.random,
                            failed:ReadonlySet<TrackId>=new Set()): Journey|undefined{
  const pool:Journey[]=
    weather==='rain'||weather==='mist'?['rain',night>.46?'lamps':'arcade']:
    season==='winter'||weather==='snow'?['frost',night>.46?'night':'city']:
    night>.46?['night','lamps']:
    (night>.12&&watery>.28)||season==='autumn'?['harbour',watery>.28?'ferry':'arcade']:
    watery>.28?['bay','ferry']:
    ['city','arcade']
  const choices=eligible(pool,previous,failed)
  return choices.length<2?choices[0]:choices[random()<=.5?0:1]
}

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

export class Score<Buffer=AudioBuffer,Node=AudioNode> {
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
    const duck=this.duckUntil>c.currentTime
    if(!force&&this.duck===duck)return
    this.duck=duck
    const target=this.level*(this.menu?.93:.67)*(duck?.43:1)
    smooth(this.output.gain,target,c.currentTime,target===0?.008:duck?.045:force?.07:.76)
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
      gain.gain.setTargetAtTime(1,c.currentTime,this.menu?.21:1.04)
      source.connect(gain).connect(output)
      const cue={source,gain}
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
      if(id==='menu'||id==='dawn')this.previousTitle=id
      else this.previous=id
    }catch(error){
      if(this.request!==controller)return
      this.failed.add(id)
      this.next=c.currentTime+30
      console.warn('Skipping unavailable music',id,error instanceof Error?error.message:error)
    }finally{
      if(this.request===controller)this.request=null
    }
  }
  update(context: ScoreScene){
    const c=this.ctx
    if(!c||c.state!=='running'||this.closed)return
    this.gain()
    if(this.request||this.cue||!this.level||c.currentTime<this.next)return
    const id=this.menu?eligible(titles,this.previousTitle,this.failed)[0]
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
