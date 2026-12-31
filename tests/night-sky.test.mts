import test from 'node:test'
import assert from 'node:assert/strict'
import {daysAt,moonWay,overCity,starWay,turnOf} from '../web/core/heavens.js'
import {CLOSES,CROWN,FOLDS,GONE,Nights,PATCHES,RAYS,ROUND,USUAL,outburst,silverShown} from '../web/core/nights.js'
import {listed} from '../web/render/night/stars.js'
import {moonlight} from '../web/render/night/moon.js'
import {momentOf} from '../web/render/helsinki.js'
import {sunPosition} from '../web/render/weather.js'

const DEGREES=180/Math.PI,up=(way:readonly number[])=>Math.asin(way[1])*DEGREES
const winter={season:'winter',frost:0}

test('the pole star stands where Helsinki has it, all night',()=>{
  const pole=starWay(37.95/DEGREES,89.264/DEGREES)
  for(let turn=0;turn<6.3;turn+=.7){
    const way=overCity(pole,turn)
    assert.ok(Math.abs(up(way)-60.17)<.8)
    assert.ok(way[2]<0,'in the north')
  }
})
test('Orion stands in the south on a winter night',()=>{
  const {ra,dec}=[...listed()].find(star=>Math.abs(star.ra*DEGREES-78.63)<.05&&Math.abs(star.dec*DEGREES+8.2)<.05)!
  const way=overCity(starWay(ra,dec),turnOf(daysAt(momentOf(22.5,'winter',undefined,USUAL))))
  assert.ok(way[2]>.8,'Rigel is in the south')
  assert.ok(up(way)>19&&up(way)<23)
})
test('the moon was new on 2 January 2022 and full on 3 January 2026',()=>{
  const full=(utc:number)=>{
    const date=new Date(utc),hour=date.getUTCHours()+2,days=daysAt(utc),moon=overCity(moonWay(days),turnOf(days)),sun=sunPosition(hour,'winter',undefined,date)
    return (1-moon[0]*sun.x-moon[1]*sun.y-moon[2]*sun.z)/2
  }
  assert.ok(full(Date.UTC(2022,0,2,18))<.02)
  assert.ok(full(Date.UTC(2026,0,3,10))>.98)
})
test('no moon or star jumps while the clock passes midnight',()=>{
  const at=(hour:number)=>momentOf(hour,'winter',undefined,USUAL)
  assert.equal(Math.round((at(0)-at(23.99))/1000),36)
  const eve=new Date(Date.UTC(2026,11,31,21,59)),late=new Date(Date.UTC(2026,11,31,22,1))
  assert.equal(momentOf(0+1/60,'winter',late,0)-momentOf(23+59/60,'winter',eve,0),120000)
})
test('a moon below the horizon or a new one gives no light',()=>{
  const sun={x:0,y:-.8,z:-.6}
  assert.equal(moonlight({x:0,y:-.3,z:.95},sun),0)
  assert.ok(moonlight({x:0,y:.8,z:.6},sun)>.99)
  assert.equal(moonlight(sun,sun),0)
})
function share(sky:Parameters<Nights['step']>[1],of:'lights'|'silver'){
  let state=7,seen=0
  const nights=new Nights(()=>(state=state*16807%2147483647)/2147483647)
  for(let i=0;i<6000;i++){nights.reset();if(nights.step(1,sky)[of]>0)seen++}
  return seen/6000
}
test('northern lights and silver clouds stay rare',()=>{
  assert.ok(Math.abs(share(winter,'lights')-1/15)<.012)
  assert.ok(Math.abs(share({season:'winter',frost:1},'lights')-.2)<.02)
  assert.equal(share({season:'summer',frost:0},'lights'),0)
  assert.ok(Math.abs(share({season:'summer',frost:0,month:5},'silver')-1/6)<.02)
  assert.equal(share({season:'summer',frost:0,month:7},'silver'),0)
  assert.equal(share(winter,'silver'),0)
})
test('silver clouds shine at a June midnight and never by day',()=>{
  assert.ok(silverShown(sunPosition(1.3,'summer').y)>.95)
  for(let hour=5;hour<=22;hour++)assert.equal(silverShown(sunPosition(hour,'summer').y),0)
})
test('a night stays what it is for the whole ride, and its light changes slowly',()=>{
  const nights=new Nights(()=>.01),first=nights.step(0,winter)
  assert.ok(first.lights>0)
  assert.equal(nights.step(300,winter).seed,first.seed)
  for(const great of [false,true])for(let age=0;age<2*ROUND;age+=.5){
    const a=outburst(age,3,great),b=outburst(age+.5,3,great)
    for(const part of ['lights','near','fold','rays','crown','patches'] as const){
      assert.ok(Math.abs(a[part]-b[part])<.08,part+' jumps at '+age)
      assert.ok(a[part]>=0&&a[part]<=1.001,part+' '+a[part]+' at '+age)
    }
    assert.ok(a.lights>.15)
  }
})
test('northern lights build from a quiet arc to a crown, and go in patches',()=>{
  const at=(age:number,great=true)=>outburst(age,3,great)
  for(let age=0;age<FOLDS;age+=5)assert.deepEqual([at(age).fold,at(age).rays,at(age).crown,at(age).patches],[0,0,0,0],'minutes of nothing but an arc')
  assert.ok(at(RAYS-8).fold>.9&&at(RAYS-8).rays===0,'folds come before rays')
  assert.ok(at(RAYS+14).rays===1&&at(RAYS+14).crown===0,'rays come within seconds')
  const full=Array.from({length:ROUND},(_,s)=>at(s).crown).filter(crown=>crown>.5).length
  assert.ok(full>=25&&full<=45,'the crown lasts half a minute and not '+full)
  assert.ok(at((CROWN+CLOSES)/2).lights>at(100).lights*2)
  assert.ok(at(PATCHES+40).patches===1&&at(PATCHES+40).crown===0)
  assert.equal(at(GONE).patches,0)
  for(let age=0;age<ROUND;age++)assert.ok(at(age,false).crown===0&&at(age,false).near<.25,'usual ones stay in the north')
})
