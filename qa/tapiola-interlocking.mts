// Plan-view simulation test double: no installed track, live signalling,
// passengers, public portals, or persisted player save is changed by this.
import assert from 'node:assert/strict'
import {dwell as departureDwell,week} from '../web/travel/metro/service.js'
import {cabChange,type Duty,type Plan} from './metro-tapiola-turnback.mjs'

type Side='west'|'east'
type Stage=0|1|2|3|4
type SavedTrain={id:string;cycle:number;stage:Stage;t:number;ready:number}
type Train=SavedTrain&{duty:Duty}
type Lease={kind:'through'|'handoff';owner:string}
export type Checkpoint={schema:1;clock:number;trains:SavedTrain[];retired:[string,number][];main:Partial<Record<Side,Lease>>}

const workWindow=3600
const eps=1e-7
const finiteClock=(x:number)=>Number.isFinite(x)&&Math.abs(x)<Number.MAX_SAFE_INTEGER/100
const atCycle=(cycle:number)=>Number.isSafeInteger(cycle)&&finiteClock(cycle*week)

export class TapiolaReplay {
  private now:number
  private active:Train[]=[]
  private main:Checkpoint['main']={}
  private retired=new Map<string,number>()
  private dues:Map<string,Duty>
  private seconds:number[]
  constructor(private plan:Plan,clock:number){
    assert.ok(finiteClock(clock))
    this.now=clock
    this.dues=new Map(plan.duties.map(d=>[d.id,d]))
    this.seconds=plan.motions.map(l=>l.seconds)
  }
  get clock(){return this.now}
  private running(r:Train){
    return r.stage<4&&r.t<this.seconds[r.stage]-eps
  }
  private claims(r:Train){
    return {
      west:r.stage===0&&this.running(r),
      entry:r.stage===0||(r.stage===1&&this.running(r)),
      fork:r.stage===1||r.stage===2||
        (r.stage===3&&this.plan.motions[3].frame(r.t).s<this.plan.eastRelease),
      exit:r.stage>=2,
      east:r.stage>=3,
    }
  }
  private blocked(resource:keyof ReturnType<TapiolaReplay['claims']>,except?:Train){
    if((resource==='west'||resource==='east')&&this.main[resource])return true
    return this.active.some(r=>r!==except&&this.claims(r)[resource])
  }
  claimThrough(side:Side,owner:string){
    if(!owner.length||this.blocked(side))return false
    this.main[side]={kind:'through',owner}
    return true
  }
  clearMain(side:Side,owner:string){
    if(this.main[side]?.owner!==owner)return false
    delete this.main[side]
    return true
  }
  admit(id:string,cycle:number,passengers:number,doorsClosed:boolean){
    const duty=this.dues.get(id)
    if(!duty||!atCycle(cycle)||this.retired.get(id)===cycle||this.active.some(r=>r.id===id)||this.blocked('entry')||this.blocked('west'))return false
    const base=cycle*week
    if(passengers!==0||!doorsClosed||this.now+eps<duty.starts[0]+base||
      this.now>duty.depart+base+workWindow)return false
    // A duplicate occurrence cannot restart while the original is handed
    // off. IDs refer only to this fitted operating pattern plus a week index.
    if(this.main.east?.owner===this.outgoing(duty,cycle))return false
    this.active.push({id,duty,cycle,stage:0,t:0,ready:this.now})
    return true
  }
  private outgoing(duty:Duty,cycle:number){return duty.outgoing+'@'+cycle}
  releasePassengerDuty(id:string,cycle:number){
    const r=this.active.find(t=>t.id===id&&t.cycle===cycle)
    if(!r||r.stage!==4||this.now+eps<r.ready||this.main.east)return null
    const owner=this.outgoing(r.duty,cycle)
    this.main.east={kind:'handoff',owner}
    this.active=this.active.filter(t=>t!==r)
    if(this.now<=r.duty.depart+cycle*week+workWindow)this.retired.set(id,cycle)
    return {owner,train:r.id,outgoing:r.duty.outgoing,clock:this.now,late:Math.max(0,this.now-r.duty.depart-cycle*week)}
  }
  frames(){
    return this.active.map(r=>{
      const stage=r.stage===4?3:r.stage
      const {x,z,yaw,speed,s}=this.plan.motions[stage].frame(r.t)
      return {id:r.id,cycle:r.cycle,stage:r.stage,x,z,yaw,speed,s,ready:r.ready}
    })
  }
  step(elapsed:number,paused=false){
    if(paused)return
    assert.ok(Number.isFinite(elapsed)&&elapsed>=0)
    const duration=Math.min(.33,elapsed),n=Math.ceil(60*duration),dt=duration/n
    for(const [id,cycle] of this.retired){
      if(this.now>this.dues.get(id)!.depart+cycle*week+workWindow)this.retired.delete(id)
    }
    for(let i=0;i<n;i++){
      this.now+=dt
      for(const row of this.active){
        if(this.running(row)){
          row.t=Math.min(this.seconds[row.stage],row.t+dt)
          if(this.running(row))continue
          row.ready=this.now
        }
        const offset=row.cycle*week
        const enter=(stage:Stage)=>{row.stage=stage;row.t=0;row.ready=this.now}
        switch(row.stage){
          case 0:
            if(this.now+eps>=row.duty.starts[1]+offset&&!this.blocked('fork',row))enter(1)
            break
          case 1:
            if(this.now+eps>=Math.max(row.duty.starts[2]+offset,row.ready+cabChange)&&
              !this.blocked('exit',row))enter(2)
            break
          case 2:
            if(this.now+eps>=row.duty.starts[3]+offset&&!this.blocked('east',row))enter(3)
            break
          case 3:
            row.stage=4
            row.ready=Math.max(row.duty.depart+offset,this.now+departureDwell)
            break
        }
      }
    }
  }
  checkpoint():Checkpoint{
    const trains=this.active.map(({id,cycle,stage,t,ready})=>({id,cycle,stage,t,ready}))
    return {schema:1,clock:this.now,trains,retired:[...this.retired],main:structuredClone(this.main)}
  }
  static restore(plan:Plan,save:Checkpoint){
    assert.ok(save&&save.schema===1&&Array.isArray(save.trains)&&save.trains.length<=3)
    const result=new TapiolaReplay(plan,save.clock)
    for(const side of ['west','east'] as const){
      const lock=save.main?.[side]
      if(lock){
        assert.ok(typeof lock.owner==='string'&&lock.owner.length>0&&lock.owner.length<300)
        assert.ok(lock.kind==='through'||(side==='east'&&lock.kind==='handoff'))
        if(lock.kind==='handoff'){
          const i=lock.owner.lastIndexOf('@')
          assert.ok(i>0&&atCycle(Number(lock.owner.slice(i+1)))&&
            plan.duties.some(d=>d.outgoing===lock.owner.slice(0,i)))
        }
        result.main[side]={...lock}
      }
    }
    assert.ok(Array.isArray(save.retired)&&save.retired.length<=plan.duties.length)
    for(const [id,cycle] of save.retired){
      const duty=result.dues.get(id)
      assert.ok(duty&&atCycle(cycle)&&!result.retired.has(id)&&duty.depart+cycle*week<=save.clock+eps)
      result.retired.set(id,cycle)
    }
    for(const {id,cycle,stage,t,ready} of save.trains){
      const duty=result.dues.get(id)
      assert.ok(duty&&atCycle(cycle)&&!result.active.some(r=>r.id===id)&&result.retired.get(id)!==cycle)
      assert.ok(Number.isInteger(stage)&&stage>=0&&stage<=4)
      const length=result.seconds[stage===4?3:stage]
      assert.ok(Number.isFinite(t)&&t>=0&&t<=length&&finiteClock(ready))
      const earliest=duty.starts[Math.min(stage,3)]+cycle*week
      // stage 4 has an explicit boarding dwell, otherwise ready is the
      // past actual motion start or stop timestamp, not a future authority.
      if(stage===4){
        assert.equal(t,length)
        assert.ok(ready>=duty.depart+cycle*week&&ready<=Math.max(duty.depart+cycle*week,save.clock+departureDwell+eps))
      }else assert.ok(earliest-eps<=ready&&ready<=save.clock)
      assert.ok(result.main.east?.owner!==result.outgoing(duty,cycle))
      const row={id,cycle,stage,t,ready,duty}
      const claims=result.claims(row)
      for(const key of ['west','entry','fork','exit','east'] as const)
        assert.ok(!claims[key]||!result.blocked(key),'contradictory checkpoint authority: '+key)
      result.active.push(row)
    }
    return result
  }
}
