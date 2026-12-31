import test from 'node:test'
import assert from 'node:assert/strict'
import {Cab,STEP} from '../web/travel/drive.js'
import {Route,type Point} from '../web/core/route.js'
import {drive,spacing} from '../web/travel/separation.js'
import {grips,railheadAt,type Railhead} from '../web/travel/railhead.js'
import type {Stock} from '../web/vehicles/stock.js'

const rails=Object.keys(grips) as Railhead[],stocks:Stock[]=['x54','x34','valmet','sparakoff']
const track=(grade=0)=>new Route('test-0',{line:'12',destination:'Test',length:1600,first:10,last:1590,
  points:Array.from({length:1601},(_,x):Point=>[x,x*grade,0]),speed:Array(1601).fill(50),
  stops:[{s:10,side:1,code:'H0001',name:'Start'},{s:1590,side:1,code:'H0002',name:'End'}],serviceCount:2})
const level=track(),tracks={0:level,[-.03]:track(-.03),[-.06]:track(-.06)}
function cabOn(on:Railhead,stock:Stock='x54',speed=0,s=100,route=level){
  const cab=new Cab(route,s,{speed,holding:false},stock)
  cab.rail=()=>on
  return cab
}
const slides=(cab:Cab)=>cab.wheels.bogies.filter(b=>b.slides&&Math.abs(b.off(cab.speed))>.42).length

test('full speed towards a standing tram never ends in it, on any rail and slope',()=>{
  const bad:string[]=[]
  for(const stock of stocks)for(const on of rails)for(const grade of [0,-.03,-.06] as const)for(const kmh of [30,50,80]){
    const route=tracks[grade],cab=cabOn(on,stock,kmh/3.6,100,route),ahead={key:route.key,s:1100,speed:0}
    // It comes with full power, and the brake begins a little later.
    cab.s=Math.max(100,1100-spacing-cab.stopping()-20-kmh/8*(kmh%7))
    let most=0
    for(let i=0;i<120*240&&cab.speed>.02;i++){
      const before=cab.speed
      drive(cab,STEP,{power:1},[ahead])
      most=Math.max(most,before-cab.speed)
      if(cab.s>1100-spacing+1e-6)break
    }
    // More than this in one step is the wall at the end and not a brake.
    if(most>.06||cab.s>1100-spacing+1e-6)bad.push(`${stock} ${on} ${grade} ${kmh}: ${most.toFixed(2)} at ${(1100-spacing-cab.s).toFixed(2)} m`)
  }
  assert.deepEqual(bad,[])
})

const ride=(cab:Cab,input:object,seconds:number)=>{
  const from=cab.s
  let slips=0,time=0,least=0,jolt=0,was=slides(cab)
  for(;time<seconds&&(cab.speed>0||!('brake' in input));time+=STEP){
    const before=cab.acceleration
    cab.step(STEP,input)
    const now=slides(cab)
    if(now>was)slips+=now-was
    was=now
    if(cab.speed>0)least=Math.min(least,cab.acceleration)
    if(cab.speed>.5)jolt=Math.max(jolt,Math.abs(cab.acceleration-before)/STEP)
  }
  return {metres:cab.s-from,time,slips,least,jolt}
}

test('a Valmet brakes as measured, and leaves make the way longer but not endless',()=>{
  const way=(on:Railhead,stock:Stock,kmh:number,input:object={brake:1})=>ride(cabOn(on,stock,kmh/3.6),input,40).metres
  const dry=way('dry','valmet',45)
  assert(dry>41&&dry<49,`measured 45 m, drives ${dry}`)
  const quick=way('dry','valmet',45,{brake:1,emergency:true})
  assert(quick>24&&quick<33,`measured 29 m, drives ${quick}`)
  for(const stock of ['x54','valmet'] as const){
    const good=way('dry',stock,40),bad=way('leaves',stock,40)
    assert(bad>good+(stock==='valmet'?20:2)&&bad<(stock==='valmet'?85:60),`${stock} ${good} and ${bad}`)
    assert(way('leaves',stock,40,{brake:1,emergency:true})<good+3,'the magnets need no grip')
  }
})

test('a careful driver loses less than half a tram on first drops and frost',()=>{
  const way=(on:Railhead,stock:Stock)=>ride(cabOn(on,stock,45/3.6),{brake:.75},60).metres
  for(const [stock,half] of [['x54',17],['x34',13.5],['valmet',13.2]] as const)for(const on of ['first','frost'] as const){
    const more=way(on,stock)-way('dry',stock)
    assert(more<half,`${stock} on ${on} needs ${more} m more`)
  }
})

test('wheels slip on leaves with a full lever, a few long times, and not with half a lever or on a dry rail',()=>{
  const start=ride(cabOn('leaves'),{power:1},7),stop=ride(cabOn('leaves','x54',40/3.6),{brake:1},30)
  for(const {slips} of [start,stop])assert(slips>=3&&slips<=14,`${slips} slips of four bogies`)
  assert.equal(ride(cabOn('leaves'),{power:.5},12).slips,0)
  assert.equal(ride(cabOn('leaves','x54',40/3.6),{brake:.5},40).slips,0)
  for(const stock of stocks){
    assert.equal(ride(cabOn('dry',stock),{power:1},12).slips,0,stock)
    assert.equal(ride(cabOn('dry',stock,40/3.6),{brake:1},30).slips,0,stock)
  }
})

test('one bogie slips while others hold, and sand falls only before those that slipped',()=>{
  const cab=cabOn('leaves')
  let alone=false,some=false
  for(let i=0;i<120*8;i++){
    cab.step(STEP,{power:1})
    alone||=slides(cab)>0&&slides(cab)<4
    some||=cab.wheels.bogies.some(b=>b.sand>0)&&cab.wheels.bogies.some(b=>!b.sand&&!b.slipped)
  }
  assert(alone,'some bogies hold')
  assert(some,'and get no sand')
})

test('whoever lets go of the brake just before standing takes the nod out of the stop',()=>{
  const last=(gentle:boolean,stock:Stock)=>{
    const cab=cabOn('dry',stock,30/3.6)
    let end=0
    for(let i=0;i<120*30&&cab.speed>0;i++){
      end=cab.acceleration
      cab.step(STEP,{brake:gentle&&cab.speed<.55?0:1})
    }
    assert.equal(cab.speed,0)
    return Math.abs(end)
  }
  for(const stock of ['x54','valmet'] as const)assert(last(true,stock)<.6*last(false,stock),`${stock} ${last(true,stock)} after ${last(false,stock)}`)
})

test('a tram that changes hands on the move keeps its speed and its brake',()=>{
  const cab=new Cab(level,100,{speed:9,acceleration:-1,holding:false})
  cab.step(STEP,{brake:.75})
  assert(Math.abs(cab.acceleration+1)<.12,String(cab.acceleration))
})

test('the weather, the trees and the hour decide what is on the rail',()=>{
  const at=(change:object,leafy=false)=>railheadAt({weather:'clear',wet:0,season:'summer',fallen:0,hour:12,...change},leafy)
  assert.equal(at({}),'dry')
  assert.equal(at({weather:'rain',wet:.1}),'first')
  assert.equal(at({weather:'rain',wet:1}),'wet')
  assert.equal(at({wet:.6}),'wet')
  assert.equal(at({season:'autumn',fallen:1,weather:'rain',wet:1},true),'leaves')
  assert.equal(at({season:'autumn',fallen:1,weather:'rain',wet:1}),'wet')
  assert.equal(at({season:'autumn',fallen:1},true),'dry')
  assert.equal(at({season:'winter',hour:7}),'frost')
  assert.equal(at({season:'winter'}),'dry')
  assert.equal(at({season:'winter',weather:'snow'}),'snow')
})
