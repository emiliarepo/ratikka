import assert from 'node:assert/strict'
import test from 'node:test'

test('the phone earns the film pass on a steady ride and can drop it again',async()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})
  try{
    const {levels,maximum,startingReduction,recommended}=await import('../web/render/levels.js')
    const {createSteady}=await import('../web/render/steady.js')
    assert.equal(recommended,1)
    assert.equal(levels[maximum].passes,2)
    assert.equal(levels[maximum-startingReduction(maximum)].passes,0)
    const changes:number[]=[]
    const steady=createSteady(n=>changes.push(levels[maximum-n].passes),()=>{},()=>{})
    steady.choose(maximum)
    const ride=(seconds:number,rate:number)=>{
      for(let i=0;i<seconds*rate;i++)steady.frame(1000/rate)
    }
    ride(35,30)
    assert.deepEqual(changes,[0])
    ride(25,60)
    assert.deepEqual(changes,[0,2])
    ride(3,23)
    assert.deepEqual(changes,[0,2,0])
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'matchMedia',descriptor)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  }
})
