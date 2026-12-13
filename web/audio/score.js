// The score runs on audio time. Changing the timetable, simulation speed or
// passenger seat cannot skip a phrase. Only the current piece lives in memory.
export const tracks={
  menu:['Kesä jää ikkunaan','2:03'],
  bay:['Selkävesi','1:52'],
  city:['Kivijalkojen välissä','1:46'],
  night:['Yövuoro','2:00']
}

const journeys=['bay','city','night']
export function choosePiece({night=0,watery=0},previous,random=Math.random){
  const best=night>.46?'night':watery>.28?'bay':'city'
  const other=journeys.filter(k=>k!==previous&&k!==best)
  if(previous!==best&&random()<.79)return best
  return other[Math.floor(random()*other.length)]
}

export function silence(menu,policy,first,random=Math.random){
  if(menu)return first?0:8+random()*11
  if(policy==='off')return Infinity
  if(policy==='often')return first?12+random()*9:27+random()*49
  return first?48+random()*39:160+random()*152
}

function smooth(param,value,clock,tau){
  param.cancelScheduledValues(clock)
  param.setTargetAtTime(value,clock,tau)
}

export class Score {
  constructor(settings,{read=fetch,random=Math.random}={}){
    this.settings=settings
    this.read=(...args)=>read(...args)
    this.random=random
    this.current=''
    this.previous=''
    this.failed=new Set()
    this.menu=true
    this.next=0
    this.duckUntil=0
    this.cue=null
    this.request=null
    this.closed=false
  }
  attach(ctx){
    if(this.closed||this.ctx===ctx||!ctx)return
    this.ctx=ctx
    this.output=ctx.createGain()
    this.output.gain.value=0
    this.output.connect(ctx.destination)
    this.configure()
  }
  scene(menu){
    if(this.menu===menu)return
    this.menu=menu
    this.cancel(menu?1.5:3.75)
    this.duckUntil=0
    this.next=(this.ctx?.currentTime||0)+silence(menu,this.settings.journeys,true,this.random)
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
    const duck=this.duckUntil>c.currentTime
    if(!force&&this.duck===duck)return
    this.duck=duck
    const target=this.level*(this.menu?.93:.67)*(duck?.43:1)
    smooth(this.output.gain,target,c.currentTime,target===0?.008:duck?.045:force?.07:.76)
  }
  soften(seconds){
    if(!this.ctx||!this.current||this.closed)return
    this.duckUntil=Math.max(this.duckUntil,this.ctx.currentTime+seconds)
    this.gain()
  }
  cancel(tail){
    if(this.request){
      this.request.abort()
      this.request=null
    }
    const cue=this.cue
    this.cue=null
    this.current=''
    if(!cue)return
    const now=this.ctx.currentTime
    smooth(cue.gain.gain,0,now,Math.max(.008,tail/5))
    cue.source.stop(now+tail)
  }
  preview(id){
    if(!this.menu||!this.ctx||!Object.hasOwn(tracks,id)||this.closed||!this.level)return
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
  async load(id){
    const c=this.ctx
    const controller=new AbortController()
    controller.id=id
    this.request=controller
    try{
      const data=await this.read(new URL('./tracks/'+id+'.mp3',import.meta.url),{signal:controller.signal})
      if(!data.ok)throw Error('Music HTTP '+data.status)
      const bytes=await data.arrayBuffer()
      if(this.request!==controller)return
      const buffer=await c.decodeAudioData(bytes)
      if(this.request!==controller)return
      const source=c.createBufferSource(),gain=c.createGain()
      source.buffer=buffer
      gain.gain.value=0
      gain.gain.setTargetAtTime(1,c.currentTime,this.menu?.21:1.04)
      source.connect(gain).connect(this.output)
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
      if(!this.menu)this.previous=id
    }catch(error){
      if(this.request!==controller)return
      this.failed.add(id)
      this.next=c.currentTime+30
      console.warn('Skipping unavailable music',id,error.message)
    }finally{
      if(this.request===controller)this.request=null
    }
  }
  update(context){
    const c=this.ctx
    if(!c||c.state!=='running'||this.closed)return
    this.gain()
    if(this.request||this.cue||!this.level||c.currentTime<this.next)return
    let id=this.menu?'menu':choosePiece(context,this.previous,this.random)
    if(this.failed.has(id))id=this.menu?null:journeys.find(x=>!this.failed.has(x)&&x!==this.previous)
    if(!id){this.next=Infinity;return}
    return this.load(id)
  }
  dispose(){
    this.closed=true
    this.cancel(0)
    this.output?.disconnect()
  }
}
