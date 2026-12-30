/** Work cut into steps short enough for a frame. A step yields 'wait' when only time or another frame can help. */
export type Steps<T=void>=Generator<'wait'|void,T,void>
/** Steps that never wait. */
export type Work<T=void>=Generator<undefined,T,void>

/** What a builder of steps gives in the end. */
export type Finished<F extends (...args:never[])=>Generator<unknown,unknown,void>>=ReturnType<F> extends Generator<unknown,infer T,void>?T:never

/** Do all of it now. Only for steps that never wait. */
export function complete<T>(steps:Steps<T>):T{
  for(;;){
    const step=steps.next()
    if(step.done)return step.value
  }
}

/** Do all of it in slices of some milliseconds, and wait for `pause` between them. */
export async function sliced<T>(work:Work<T>,pause?:()=>Promise<unknown>,ms=8):Promise<T>{
  for(let end=performance.now()+ms;;){
    const step=work.next()
    if(step.done)return step.value
    if(!pause||performance.now()<end)continue
    await pause()
    end=performance.now()+ms
  }
}

type Eye={x:number;z:number}
interface Job {
  opensRoom?:boolean
  readonly make:()=>Steps
  /** Seconds until the player can see the result, for the order and the pace. */
  left:number
  steps?:Steps
}

// Begin at BEGIN metres, and up to LEAD earlier when time runs fast. A platform draws from NEED metres.
// Leave at END, or at HURRY when starting early, so no more rooms are held than at walking pace.
export const BEGIN=450,NEED=245
const LEAD=140,END=600,HURRY=460

/**
 * Builds stations a little at a time while the player approaches. One job runs at a time, because the
 * scratch arrays of an unfinished room stay alive between its steps.
 */
export class Works {
  /** Compile, paint and upload what a finished room will draw. Missing without a renderer. */
  prepare?:(group:import('three').Object3D)=>Steps
  /** Rooms that should be on screen now and are not finished. The caller hides them behind the loading cover. */
  readonly late=new Set<{readonly settled:boolean;hurry():void;finish():void}>()
  /** Whether that caller can show the cover. Otherwise a room that is late finishes on the spot. */
  covered=false
  /** Told of each room as soon as its model is complete, before it is prepared and shown. A room that was dropped
   * is built and told of again. Longer work comes back as steps, which belong to building the room. */
  readonly built=new Set<(room:import('three').Object3D)=>Steps|void>()
  /** The cover is up, so unfinished rooms do no harm. */
  settling=false
  private readonly jobs=new Set<Job>()
  private active?:Job
  private last?:{x:number;z:number;at:number}
  private speed=0
  private interval=16
  constructor(private readonly now=()=>performance.now()){}

  /** Follow the eye once a frame. A jump says nothing about speed. */
  follow({x,z}:Eye){
    const at=this.now(),last=this.last
    this.last={x,z,at}
    if(!last)return
    const ms=at-last.at,metres=Math.hypot(x-last.x,z-last.z)
    if(ms<=0)return
    if(ms<200)this.interval+=(ms-this.interval)*.1
    this.speed=metres>60?0:this.speed+(1000*metres/Math.max(ms,8)-this.speed)*.15
  }
  get begin(){return BEGIN+Math.min(LEAD,this.speed)}
  get end(){return this.speed>60?Math.max(HURRY,this.begin+10):END}
  /** Seconds until something this far away comes into view. */
  secondsTo(metres:number){return Math.max(0,metres-NEED)/Math.max(this.speed,2)}

  add(make:()=>Steps,left=Infinity):Job{
    const job={make,left}
    this.jobs.add(job)
    return job
  }
  cancel(job:Job){
    this.jobs.delete(job)
    if(this.active===job)this.stop()
  }
  /** Start over later. Only one job may hold scratch arrays. */
  private stop(){
    const steps=this.active?.steps
    if(this.active)this.active.steps=undefined
    this.active=undefined
    steps?.return()
  }
  /** Carry a job on, without waiting for a frame, until its result is there. */
  force(job:Job,done:()=>boolean){
    if(this.active!==job)this.stop()
    this.active=job
    job.steps??=job.make()
    while(!done()&&!job.steps.next().done);
    this.cancel(job)
  }
  get idle(){return !this.jobs.size}
  /** Milliseconds a frame may spend: a share of a slow frame, and more as the deadline nears. */
  private get budget(){
    let left=Infinity
    for(const job of this.jobs)left=Math.min(left,job.left)
    const base=Math.min(12,Math.max(4,this.interval*.35))
    return base+(left<1.2?Math.min(1,(1.2-left)/.8)*4:0)
  }
  /** A queue of large independent buildings stops after one, even if time remains. */
  run(budget=this.budget,limit=Infinity){
    const end=this.now()+budget
    while(this.jobs.size&&this.now()<end){
      let job=this.active
      if(!job){
        // The platform and the uploads for its station can have the same deadline.
        // Only the unopened room raises the loading cover. Compare to the nearest
        // millisecond because the two centres use different point arithmetic.
        for(const next of this.jobs){
          if(!job){job=next;continue}
          const a=Math.round(next.left*1000),b=Math.round(job.left*1000)
          if(a<b||a===b&&next.opensRoom&&!job.opensRoom)job=next
        }
        if(!job)return false
        this.active=job
      }
      job.steps??=job.make()
      const step=job.steps.next()
      if(step.done){
        this.jobs.delete(job)
        this.active=undefined
        if(--limit<=0)break
      }else if(step.value==='wait')return true
    }
    return false
  }
  /** Finish the late rooms while the loading cover is up. Shaders that take too long compile in the first frame. */
  async settle(frame:()=>void,patience=6000){
    const end=this.now()+patience
    this.settling=true
    try{
      while(this.late.size&&this.now()<end){
        for(const room of this.late)if(room.settled)this.late.delete(room);else room.hurry()
        if(!this.late.size)break
        this.run(80)
        // The browser finishes canvases and shader orders between tasks.
        // Draw again when the rooms open, in case that reveals another room.
        if(!this.late.size)frame()
        await new Promise(resolve=>setTimeout(resolve,0))
      }
      for(const room of this.late)room.finish()
      this.late.clear()
      frame()
    }finally{this.settling=false}
  }
}

/** The rooms of every station share one builder, whichever module draws them. */
export const works=new Works()

/**
 * Something built near the player and dropped behind them. Its group stays hidden until every part of it
 * is ready, so a half-built room never appears.
 */
export class Room<L extends {dispose():void}> {
  private built?:L
  private job?:Job
  private ready=false
  private told=false
  constructor(private readonly group:import('three').Object3D,private readonly build:()=>Steps<L>,
              private readonly works:Works,private readonly opened:(live:L)=>void=()=>{}){group.visible=false}
  /** The finished room. */
  get live(){return this.ready?this.built:undefined}
  /** No longer wanted, or done. */
  get settled(){return this.ready||!this.job}
  private *steps():Steps{
    if(!this.built){
      let done=false
      try{
        this.built=yield* this.build()
        done=true
      }finally{
        // Nothing reached the graphics chip yet, so dropping the parts is enough.
        if(!done)this.group.clear()
      }
    }
    if(!this.told)yield* this.tell()
    yield
    if(this.works.prepare)yield* this.works.prepare(this.group)
    this.open()
  }
  private *tell():Steps{
    for(const listener of this.works.built){
      const steps=listener(this.group)
      if(steps)yield* steps
    }
    this.told=true
  }
  private open(){
    this.job=undefined
    this.ready=true
    this.group.visible=true
    this.works.late.delete(this)
    if(this.built)this.opened(this.built)
  }
  /** Keep, start or drop the room for an eye this many metres away. `needed` when it could be on screen. */
  visit(distance:number,needed:boolean,wanted=distance<this.works.begin){
    if(this.ready){
      if(distance>this.works.end)this.drop()
      return
    }
    if(distance>this.works.end&&!needed)return this.drop()
    if(!wanted&&!this.job)return
    if(!this.job){
      this.job=this.works.add(()=>this.steps())
      this.job.opensRoom=true
    }
    this.job.left=this.works.secondsTo(distance)
    if(!needed)return
    if(this.works.covered)this.works.late.add(this)
    else this.finish()
  }
  hurry(){if(this.job)this.job.left=0}
  /** Build whatever is missing now. The first frame that draws it compiles and uploads the rest. */
  finish(){
    if(this.ready)return
    const {job}=this
    if(job)this.works.force(job,()=>this.told)
    this.built??=complete(this.build())
    if(!this.told)complete(this.tell())
    this.open()
  }
  drop(){
    if(this.job)this.works.cancel(this.job)
    this.job=undefined
    this.works.late.delete(this)
    this.built?.dispose()
    this.built=undefined
    this.ready=this.told=false
    this.group.clear()
    this.group.visible=false
  }
}
