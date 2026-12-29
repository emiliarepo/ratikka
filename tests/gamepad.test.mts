import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Controller,padButton,stick,trigger,type PadMode,type Pad} from '../web/ui/gamepad/input.js'
import {Cab,FixedClock} from '../web/travel/drive.js'
import {Route,type Point} from '../web/core/route.js'
import {stepWalker,type Walker} from '../web/core/stride.js'

type Device = {-readonly [K in keyof Omit<Pad,'axes'|'buttons'>]: Pad[K]} & {axes: number[]; buttons: {pressed: boolean; value: number; touched: boolean}[]}
function device(): Device{
  return {id:'Pad',index:2,mapping:'standard',connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))}
}
function fixture(mode: PadMode){
  const c=new Controller(),pad=device()
  const poll=(m=mode,t=0,swap=false)=>c.sample([null,pad],m,t,swap)
  poll()
  return {c,pad,poll}
}
const close=(a: number,b: number)=>assert.ok(Math.abs(a-b)<1e-10,`${a} vs ${b}`)

test('Radial dead zone, light touch, diagonal saturation and trigger range',()=>{
  assert.deepEqual(stick(.1,-.1),{x:0,y:0})
  assert.deepEqual(stick(NaN,Infinity),{x:0,y:0})
  assert.ok(stick(.17,0).x>0&&stick(.17,0).x<.01)
  close(stick(1,-1).x,Math.SQRT1_2)
  close(stick(1,-1).y,-Math.SQRT1_2)
  close(trigger(.049),0)
  close(trigger(.525),.5)
  close(trigger(2),1)
})

test('A held across UI and role changes never leaks to the next context',()=>{
  const {pad,poll,c}=fixture('ui')
  pad.buttons[0].pressed=true
  assert.equal(poll(),'accept')
  assert.equal(poll(),'')
  assert.equal(poll('ride'),'')
  pad.buttons[0].pressed=false
  poll('ride')
  pad.buttons[0].pressed=true
  assert.equal(poll('ride'),'transfer')
  assert.equal(poll('ride'),'')
  pad.buttons[0].pressed=false
  poll('drive')
  pad.buttons[0].pressed=true
  assert.equal(poll('drive',0,true),'doors')
  assert.equal(poll('ui'),'')
  pad.buttons[1].pressed=true
  assert.equal(poll(),'back')
  assert.equal(c.axes.emergency,false)
  poll('drive')
  assert.equal(c.axes.emergency,false)
})

test('Navigation repeat uses elapsed milliseconds and never repeats activation',()=>{
  const {pad,poll}=fixture('ui')
  pad.axes[1]=-1
  assert.equal(poll(),'up')
  assert.equal(poll('ui',374),'')
  assert.equal(poll('ui',375),'up')
  assert.equal(poll('ui',479),'')
  assert.equal(poll('ui',480),'up')
  pad.axes[1]=0
  pad.buttons[0].pressed=true
  assert.equal(poll('ui',900),'accept')
  assert.equal(poll('ui',2000),'')
})

test('Disconnect, remap, blur and pause clear power until RT is released independently',()=>{
  const {pad,poll,c}=fixture('drive')
  for(const lose of [()=>{pad.connected=false;poll();pad.connected=true},
    ()=>{pad.mapping='';poll();pad.mapping='standard'},()=>c.reset(),()=>poll('ui'),()=>{pad.index++}]){
    pad.buttons[7].value=1
    poll()
    assert.equal(c.axes.power,1)
    lose()
    poll()
    assert.equal(c.axes.power,0)
    pad.buttons[6].value=.525
    poll()
    close(c.axes.brake,.5)
    pad.buttons[6].value=pad.buttons[7].value=0
    poll()
  }
})

function journey(steps: number[]){
  const {pad,poll,c}=fixture('drive'),clock=new FixedClock()
  const rail=new Route('fixture',{length:200,first:0,last:200,
    points:Array.from({length:201},(_,x): Point=>[x,0,0]),speed:Array(201).fill(30),stops:[]})
  const cab=new Cab(rail,0)
  const walker={x:0,z:0,bearing:0},v={x:0,z:0},ground={move(p: Walker,x: number,z: number){p.x+=x;p.z+=z;return true}}
  let yaw=0,pitch=0
  for(const phase of ['power','brake','walk']){
    if(phase==='walk'){pad.axes.fill(0);poll('walk')}
    pad.buttons[7].value=phase==='power'?.82:0
    pad.buttons[6].value=phase==='brake'?.37:0
    pad.axes=[.28,-.7,.58,-.35]
    for(const dt of steps){
      poll(phase==='walk'?'walk':'drive')
      const a=c.axes
      yaw+=dt*a.turn
      pitch+=dt*a.pitch
      clock.add(dt,h=>phase==='walk'?stepWalker(walker,v,a,h,ground):cab.step(h,a))
    }
  }
  assert.ok(cab.s>0&&walker.z<0&&yaw>0&&pitch<0)
  return [cab.s,cab.speed,walker.x,walker.z,walker.bearing,yaw,pitch]
}
test('Power, brake, turning, gaze and walking agree at 15, 60 and variable frame rates',()=>{
  const base=journey(Array(60).fill(1/60))
  for(const steps of [Array(15).fill(1/15),Array(10).fill([1/15,1/30]).flat()]){
    journey(steps).forEach((value,i)=>close(value,base[i]))
  }
})

test('B starts the return trip while riding, on a button nothing else uses',()=>{
  const {pad,poll,c}=fixture('ride')
  for(const swap of [false,true])assert.equal(padButton('ride','reverse',swap),'B')
  assert.equal(padButton('drive','reverse',false),'LB')
  pad.buttons[1].pressed=true
  assert.equal(poll(),'reverse')
  assert.equal(poll(),'')
  assert.equal(c.axes.emergency,false)
  // Leaving a menu with B held must not start a trip.
  assert.equal(poll('ui'),'')
  assert.equal(poll('ride'),'')
})

test('the right bumper rings the bicycle bell only while riding',()=>{
  const {c,pad,poll}=fixture('walk')
  pad.buttons[5].pressed=true
  assert.equal(c.sample([pad],'walk',1,false,true),'bell')
  assert.equal(c.sample([pad],'walk',2,false,true),'')
  pad.buttons[5].pressed=false
  poll()
  pad.buttons[5].pressed=true
  assert.equal(poll(),'hud')
})

test('bike triggers allow full steering, brake first and leave walking alone',()=>{
  const {c,pad,poll}=fixture('walk')
  const ride=()=>c.sample([pad],'walk',1,false,true)
  pad.axes[0]=1
  pad.buttons[7].value=.525
  ride()
  close(c.axes.right,1)
  close(c.axes.forward,.5)
  pad.buttons[6].value=1
  ride()
  close(c.axes.forward,-1)
  poll()
  close(c.axes.forward,0)
  pad.axes[0]=0
  pad.axes[1]=-1
  pad.buttons[6].value=pad.buttons[7].value=0
  ride()
  close(c.axes.forward,1)
  pad.buttons[7].value=1
  poll('ui')
  ride()
  close(c.axes.forward,0)
})

test('the shoulders step through menu controls once and keep their driving actions',()=>{
  const {pad,poll}=fixture('ui')
  for(const [button,focus,drive] of [[4,'previous','reverse'],[5,'next','bell']] as const){
    pad.buttons[button].pressed=true
    assert.equal(poll(),focus)
    assert.equal(poll('ui',1000),'')
    assert.equal(poll('drive'),'')
    pad.buttons[button].pressed=false
    poll('drive')
    pad.buttons[button].pressed=true
    assert.equal(poll('drive'),drive)
    pad.buttons[button].pressed=false
    poll()
  }
})
