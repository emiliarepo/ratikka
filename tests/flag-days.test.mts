import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,type Mesh} from 'three'
import {flagDay,sunset} from '../web/town/streets/flags/days.js'
import {createFlags,isOut} from '../web/town/streets/flags/index.js'
import {handedOn} from './fixtures/shader-uniforms.mjs'
import type {Mast} from '../web/town/streets/flags/places.js'
import {skyUniforms} from '../web/render/weather.js'

const noon=(day:string)=>new Date(day+'T12:00:00+02:00')
const days=(year:number)=>{
  const out:Record<'official'|'customary',string[]>={official:[],customary:[]}
  for(let at=Date.UTC(year,0,1,10);at<Date.UTC(year+1,0,1);at+=864e5){
    const day=flagDay(new Date(at))
    if(day)out[day.official?'official':'customary'].push(new Date(at).toISOString().slice(5,10))
  }
  return out
}
test('the calendar has the days on which Finland flies its flag',()=>{
  assert.deepEqual(days(2026),{
    official:['02-28','05-01','05-10','06-04','06-19','06-20','11-08','12-06'],
    customary:['02-05','03-19','04-09','04-27','05-09','05-12','05-17','07-06','08-29','10-01','10-10','10-24','11-06','11-20','12-08'],
  })
  // Midsummer Day can be as late as the 26th.
  assert.deepEqual(days(2027).official,['02-28','05-01','05-09','06-04','06-25','06-26','11-14','12-06'])
  assert.equal(flagDay(noon('2026-12-30')),undefined)
})
test('a day begins at midnight in Helsinki and not in the browser',()=>{
  assert.ok(flagDay(new Date('2026-12-05T22:30:00Z')))
  assert.equal(flagDay(new Date('2026-12-06T22:30:00Z')),undefined)
})
test('they come in at sunset, at nine at the latest, and later on two days',()=>{
  // Worked out apart from the game, with the solar equations of NOAA. The sun of the game is up to twenty minutes off,
  // as it stands in the south at the same hour all winter. The flags follow the sun that the player sees.
  for(const [day,hour] of [['2026-02-28',17.7],['2026-05-01',21.26],['2026-10-10',18.48],['2026-12-06',15.29]] as const)assert.ok(Math.abs(sunset(noon(day))-hour)<.35,`${day}: ${sunset(noon(day))}`)
  assert.equal(flagDay(noon('2026-06-04'))?.to,21)
  assert.equal(flagDay(noon('2026-12-06'))?.to,20)
  const one={roll:.3}
  assert.ok(isOut(one,flagDay(noon('2026-06-19')),23.9)&&isOut(one,flagDay(noon('2026-06-20')),.1),'Midsummer night')
  assert.ok(!isOut(one,flagDay(noon('2026-06-19')),12))
  assert.ok(!isOut(one,flagDay(noon('2026-02-28')),7.9)&&isOut(one,flagDay(noon('2026-02-28')),9)&&!isOut(one,flagDay(noon('2026-02-28')),18))
})

const masts:Mast[]=Array.from({length:100},(_,i)=>({x:0,y:4,z:-50+i,east:1,south:0,size:1,roll:i/100}))
const row=[{props:{visible:true,userData:{masts}}}],eye={x:5,z:0},ahead=new Vector3(-1,0,0)
test('most houses keep an official day, fewer a customary one, and on other days nothing is made',()=>{
  const flags=createFlags(skyUniforms(),true)
  flags.update({date:noon('2026-12-30'),hour:12},eye,ahead,row)
  assert.equal(flags.group.children.length,0)
  flags.update({date:noon('2026-12-06'),hour:12.5},eye,ahead,row)
  assert.equal(flags.count,86)
  flags.update({date:noon('2026-12-08'),hour:11.5},eye,ahead,row)
  assert.equal(flags.count,42)
  flags.dispose()
})
test('nobody sees a flag vanish',()=>{
  const flags=createFlags(skyUniforms(),true),date=noon('2026-02-28'),down=sunset(date)
  const at=(hour:number,look:Vector3)=>{for(let i=0;i<12;i++)flags.update({date,hour},eye,look,row);return flags.count}
  assert.equal(at(down-.3,ahead),86)
  for(let hour=down-.3;hour<down+.3;hour+=.1)assert.equal(at(hour,ahead),86)
  assert.equal(at(down+.35,new Vector3(1,0,0)),0)
  flags.dispose()
})
test('both shaders can be written, and hand on no more than a graphics card takes',()=>{
  const flags=createFlags(skyUniforms(),true)
  flags.update({date:noon('2026-12-06'),hour:12.5},eye,ahead,row)
  assert.equal(flags.group.children.length,2)
  for(const mesh of flags.group.children)assert.ok(handedOn(mesh as Mesh)<=16)
  flags.dispose()
})
