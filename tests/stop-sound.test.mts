import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Engine} from '../web/audio/engine/engine.js'
import {Band,Noise} from '../web/audio/engine/dsp.js'
import {Tram} from '../web/audio/engine/tram.js'
import {Packer} from '../web/audio/pack.js'
import {createTrams} from '../web/scene/ears/trams.js'
import {S,VOICE_AT} from '../web/audio/engine/packet.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import type {Wheels} from '../web/audio/axles.js'
import type {Route} from '../web/core/route.js'

const RATE=48000,HZ=30
/** When a tram that comes from the left rests, opens, begins to shut and leaves, in seconds, and how fast it drives in m/s. */
export const RESTS=16,OPENS=17,SHUTS=22.5,LEAVES=25,PACE=9
const BRAKE=1.1,PULL=1
/** What the driver does, and where the middle of the tram is, in metres from where it stops. */
export function driven(t:number){
  const left=RESTS-t,braking=PACE/BRAKE
  if(left>braking)return {s:-(PACE*PACE/2/BRAKE+(left-braking)*PACE),speed:PACE,traction:.1,brake:0,doors:0}
  if(left>0)return {s:-BRAKE*left*left/2,speed:BRAKE*left,traction:0,brake:.7,doors:0}
  const gone=t-LEAVES
  if(gone<0)return {s:0,speed:0,traction:0,brake:1,doors:Math.max(0,Math.min(1,(t-OPENS)/1.4,1-(t-SHUTS)/1.4))}
  const up=Math.min(gone,PACE/PULL)
  return {s:PULL*up*up/2+(gone-up)*PACE,speed:PULL*up,traction:gone<PACE/PULL?.8:.1,brake:0,doors:0}
}
/** A stop in a street, heard with the eyes shut from the platform, 4 m beside the track. */
export function stop(seconds:number,{stock='x54',wet=0,aside=0,phone=true}:{stock?:'x54'|'x34'|'valmet';wet?:number;aside?:number;phone?:boolean}={}){
  const route={key:'12-0',length:4000,pose:(s:number)=>({x:s-2000,y:0,z:0,tx:1,tz:0,curvature:0,yaw:0}),bridgeAt:()=>false} as unknown as Route
  const eye={x:0,y:1.65,z:4},placed:Placed[]=[],trams=createTrams(undefined,(kind,id,x,y,z)=>{
    const sound={kind,id:id+1e9*kind.length,x:x-eye.x,y:y-eye.y,z:eye.z-z,gain:1,cut:2e4,seed:0} as Placed
    placed.push(sound)
    return sound
  })
  const engine=new Engine(RATE,phone),packer=new Packer(phone?10:16),n=Math.floor(seconds*RATE/128),left=new Float32Array(n*128),right=new Float32Array(n*128),most={voices:0}
  let steps=0
  for(let b=0;b<n;b++){
    for(;steps/HZ<=b*128/RATE;steps++){
      const now=driven(steps/HZ),s=2000+aside+now.s
      placed.length=0
      trams([{uid:'a',stock,wheels:{bogies:[12.3,0,-12.3],axle:.9} as Wheels,route,...now,s,far:Math.hypot(s-2000,4)}],'walk',1/HZ,eye)
      most.voices=Math.max(most.voices,placed.length)
      const frame:SoundFrame={view:'walk',dt:1/HZ,time:steps/HZ,city:.3,wind:.1,wet,placed,room:{tail:1.3,echo:.1,dull:4600,wide:20,leaves:.1,walls:[0,-1,6,.8,0,1,16,.8]}}
      engine.take(packer.pack(frame))
    }
    engine.render()
    left.set(engine.left,b*128)
    right.set(engine.right,b*128)
  }
  return {left,right,most}
}

const power=(x:Float32Array,a:number,b:number)=>10*Math.log10(x.subarray(Math.round(a*RATE),Math.round(b*RATE)).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
/** The strongest pitch between two, in the half second from `at` on. */
function pitch(x:Float32Array,at:number,low:number,high:number){
  let best=0,most=0
  const n=RATE/2,from=Math.round(at*RATE)
  for(let hz=low;hz<high;hz+=4){
    const c=2*Math.cos(2*Math.PI*hz/RATE)
    let a=0,b=0
    for(let i=0;i<n;i++){const y=x[from+i]*Math.sin(Math.PI*i/n)**2+c*a-b;b=a;a=y}
    const e=a*a+b*b-c*a*b
    if(e>most){most=e;best=hz}
  }
  return best
}
const {left,right,most}=stop(36)

test('with the eyes shut: rails, a tram that slows down, quiet, doors, doors, and away again',()=>{
  const both=left.map((v,i)=>v+right[i]),at=(a:number,b:number)=>power(both,a,b)
  // The rails sing long before it is there, and each stretch is louder than the one before.
  assert.ok(at(9,11)>at(5,7)&&at(5,7)>at(1,2)+2,`${at(1,2)} ${at(5,7)} ${at(9,11)}`)
  // Its note falls with the speed, and climbs again.
  const [high,low,back]=[10.3,12.3,30].map(t=>pitch(both,t,130,420))
  assert.ok(low<high*.8&&back>low*1.2,`${high} ${low} ${back}`)
  // At rest it only hums. Its sigh, its warning and its doors stand out of that.
  const rests=at(19.5,22)
  assert.ok(at(9,11)>rests+10,`${at(9,11)} ${rests}`)
  for(const [name,a,b] of [['sigh',RESTS+.25,RESTS+.6],['opens',OPENS,OPENS+.5],['shuts',SHUTS,SHUTS+1.5]] as const)assert.ok(at(a,b)>rests+3,`${name} ${at(a,b)} ${rests}`)
  assert.ok(at(28,31)>rests+10)
})
test('it comes from the left and leaves to the right',()=>{
  assert.ok(power(left,5,8)>power(right,5,8)+2)
  assert.ok(power(right,32,35)>power(left,32,35)+2)
})
test('nothing at a stop is a click: no moment stands far out of the tenth of a second around it',()=>{
  const part=RATE/1000*2,tops:number[]=[],row:number[]=[]
  for(let i=0;i+part<=left.length;i+=part){let top=0;for(let k=i;k<i+part;k++)top=Math.max(top,Math.abs(left[k]),Math.abs(right[k]));tops.push(top);row.push(power(left,i/RATE,(i+part)/RATE))}
  assert.ok(Math.max(...tops)<.35,`${Math.max(...tops)}`)
  const jumps=tops.filter((v,i)=>i>250&&v>.05&&20*Math.log10(v)>19+10*Math.log10(row.slice(i-25,i+25).reduce((sum,e)=>sum+10**(e/10),0)/50)).length
  assert.ok(jumps<36,`${jumps}`)
})
test('a brake sings at some stops and not at others, and more often in the wet',()=>{
  const sings=(wet:number)=>{
    const tram=new Tram(RATE,new Noise(11)),{motion}=tram,high=new Band(RATE,1100,.8)
    Object.assign(motion,{type:0,wet,brake:.7})
    let count=0
    for(let k=0;k<60;k++){
      motion.speed=5
      tram.render()
      let loud=-99
      for(let v=3;v>0;v-=.02){
        motion.speed=v
        const parts=tram.render(),x=parts[0].map((s,i)=>high.high(s+parts[2][i]))
        // The note is far above the rumble of slow wheels.
        loud=Math.max(loud,power(x,0,128/RATE))
      }
      motion.speed=0
      if(loud>-14)count++
    }
    return count
  }
  const dry=sings(0),wet=sings(1)
  assert.ok(dry>8&&dry<36&&wet>dry+5&&wet<58,`${dry} ${wet}`)
})
test('no more places for a tram that arrives than before, and one for the rails',()=>{assert.equal(most.voices,5)})
test('a tram that creeps does not sing all the way, and one that always stood there does not sigh',()=>{
  for(let seed=1;seed<20;seed++){
    const tram=new Tram(RATE,new Noise(seed)),{motion}=tram,high=new Band(RATE,1100,.8)
    Object.assign(motion,{type:0,wet:1,brake:.7,speed:5})
    tram.render()
    motion.speed=1
    const loud:number[]=[]
    for(let b=0;b<RATE*5/128;b++){const parts=tram.render();loud.push(power(parts[0].map((s,i)=>high.high(s+parts[2][i])),0,128/RATE))}
    assert.ok(Math.max(...loud.slice(-300))<-14,`${seed} ${Math.max(...loud.slice(-300))}`)
  }
  const first=(before:number)=>{
    const tram=new Tram(RATE,new Noise(3)),{motion}=tram
    Object.assign(motion,{type:0,brake:1,speed:before})
    tram.render()
    motion.speed=0
    let sum=0
    for(let b=0;b<RATE/128;b++)sum+=10**(tram.render().reduce((all,part)=>Math.max(all,power(part,0,128/RATE)),-99)/10)
    return 10*Math.log10(sum)
  }
  assert.ok(first(4)>first(0)+3,`${first(4)} ${first(0)}`)
})
test('what brushes the ear is no click: a beeper and a car stay soft at half a metre',()=>{
  const packer=new Packer(10),gain=(type:string,x:number)=>{
    const frame={view:'walk',dt:1/HZ,time:0,city:0,wind:0,wet:0,placed:[{id:1,kind:type==='car'?'road':'thing',type,x,y:0,z:0,gain:1,cut:2e4,pace:1}],room:{tail:1,echo:0,dull:4e3,wide:20,leaves:0,walls:[]}} as unknown as SoundFrame
    return packer.pack(frame)[VOICE_AT+S.gain]
  }
  for(const type of ['beeper','car'])assert.ok(gain(type,.5)<.55&&gain(type,12)>.98,`${type} ${gain(type,.5)} ${gain(type,12)}`)
})
