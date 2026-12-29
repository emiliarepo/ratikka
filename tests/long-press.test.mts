import test,{mock} from 'node:test'
import assert from 'node:assert/strict'

/** A button in a page that has no more than these events. */
class Thing extends EventTarget {
  dataset:Record<string,string>={}
  isConnected=true
  disabled=false
  clicks=0
  hidden=false
  closest(selector:string){return selector==='button'||this.hidden?this:null}
  click(){this.clicks++}
}
Object.assign(globalThis,{Element:Thing})
const {answerLongPress}=await import('../web/ui/long-press.js')

function page(){
  let time=0
  const root=new EventTarget(),button=new Thing(),other=new Thing()
  let under=button
  Object.assign(root,{elementFromPoint:()=>under})
  answerLongPress(root as Document,()=>time)
  const send=(type:string,more={})=>{
    const e=Object.assign(new Event(type,{cancelable:true}),{pointerType:'touch',isPrimary:true,pointerId:1,clientX:0,clientY:0,...more})
    Object.defineProperties(e,{target:{value:button},isTrusted:{value:true}})
    root.dispatchEvent(e)
    return e
  }
  const wait=(ms:number)=>{time+=ms;mock.timers.tick(ms)}
  return {button,send,wait,slide(){under=other}}
}

test('a button answers once when a finger is lifted after a long press',()=>{
  mock.timers.enable({apis:['setTimeout']})
  try{
    const {button,send,wait}=page()
    send('pointerdown');wait(1000);send('pointerup');wait(200)
    assert.equal(button.clicks,1)
    assert.equal(send('click').defaultPrevented,true,'a late click of the browser does not count twice')
    wait(1000)
    assert.equal(send('click').defaultPrevented,false,'the next tap does')
  }finally{mock.timers.reset()}
})

test('a tap, a click from the browser, a finger that slid off and a held pedal are left alone',()=>{
  mock.timers.enable({apis:['setTimeout']})
  try{
    const tap=page()
    tap.send('pointerdown');tap.wait(80);tap.send('pointerup');tap.wait(200)
    const own=page()
    own.send('pointerdown');own.wait(1000);own.send('pointerup');own.send('click');own.wait(200)
    const slid=page()
    slid.send('pointerdown');slid.wait(1000);slid.slide();slid.send('pointerup');slid.wait(200)
    const lost=page()
    lost.send('pointerdown');lost.wait(1000);lost.send('pointercancel');lost.send('pointerup');lost.wait(200)
    const closed=page()
    closed.send('pointerdown');closed.wait(1000);closed.send('pointerup')
    closed.button.hidden=true;closed.wait(200)
    const pedal=page()
    pedal.button.dataset.hold='power'
    pedal.send('pointerdown');pedal.wait(1000);pedal.send('pointerup');pedal.wait(200)
    assert.deepEqual([tap,own,slid,lost,closed,pedal].map(p=>p.button.clicks),[0,0,0,0,0,0])
  }finally{mock.timers.reset()}
})

test('a fresh tap immediately after a long press still works',()=>{
  mock.timers.enable({apis:['setTimeout']})
  try{
    const {button,send,wait}=page()
    send('pointerdown');wait(800);send('pointerup');wait(140)
    assert.equal(button.clicks,1)
    send('pointerdown');wait(60);send('pointerup')
    assert.equal(send('click').defaultPrevented,false)
  }finally{mock.timers.reset()}
})
