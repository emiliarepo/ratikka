import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Controls} from '../web/ui/controls.js'

/** Controls without a page: somebody on foot with these keys down. */
function player(over={}){
  const axes={power:0,brake:0,forward:0,right:0,lift:0,turn:0}
  const looks:number[]=[]
  const app={settings:{sensitivity:1},stage:{game:{walking:true},lens:{look:(_g:unknown,dx:number)=>looks.push(dx)}},...over}
  const input=Object.assign(Object.create(Controls.prototype),{app,axes:{...axes},pad:{axes},desk:{sample(){}},holds:new Map(),keys:{},mx:0,my:0,turning:0})
  return {input,looks,turn:(dt:number):number=>input.sample(dt).turn}
}
test('the prompt keeps its keyboard shortcut when a pad takes over',()=>{
  const {input}=player()
  Object.assign(input.pad,{context:'drive',active:true})
  assert.equal(input.keyFor('reverse'),'LB')
  assert.equal(input.keyFor('reverse','keyboard'),'R')
  assert.equal(input.keyFor('doors'),'X')
  assert.equal(input.keyFor('doors','keyboard'),'Space')
})

for(const hz of [15,30,60,120])test(`${hz} Hz: an arrow key eases the turn in and out, and turns as far as it is held`,()=>{
  const {input,turn}=player(),speeds:number[]=[]
  let angle=0
  for(const right of [true,false]){
    input.keys={ArrowRight:right}
    for(let i=0;i<hz;i++){const v=turn(1/hz);speeds.push(v);angle+=v/hz}
  }
  const start=speeds.slice(0,hz)
  assert.ok(hz<60||start[0]<1,'no jerk')
  assert.ok(start.findIndex(v=>v>=1.8)/hz<=.1,'nine tenths of the speed within a tenth of a second')
  for(let i=1;i<hz;i++)assert.ok(start[i]>=start[i-1]&&start[i]<=2)
  assert.equal(speeds.at(-1),0)
  assert.ok(Math.abs(angle-2)<.01,`${angle}`)
})
test('a gamepad turns at once, and so does nothing else',()=>{
  const {input,turn}=player()
  input.pad={axes:{...input.pad.axes,turn:1.5}}
  assert.equal(turn(1/60),1.5)
})
test('the view from a seat eases too',()=>{
  const {input,looks,turn}=player({stage:{game:{walking:false},lens:{look:(_g:unknown,dx:number)=>looks.push(dx)}}})
  input.keys={ArrowLeft:true}
  for(let i=0;i<30;i++)assert.equal(turn(1/60),0)
  assert.equal(looks.length,30)
  assert.ok(looks[0]<0&&looks[0]>looks[29])
})

test('two presses on one pedal keep it down until both are released',()=>{
  const {input}=player()
  let pressed=true
  const button={dataset:{hold:'brake'},classList:{remove(){pressed=false}}}
  input.holds.set(5,button)
  input.holds.set('Enter',button)
  input.release(5)
  assert.equal(pressed,true)
  assert.equal(input.sample(1/60).brake,1)
  input.release('Enter')
  assert.equal(pressed,false)
  assert.equal(input.sample(1/60).brake,0)
})
