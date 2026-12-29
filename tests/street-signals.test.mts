import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Lights,type Driver,type Tram,type Walker} from '../web/life/traffic/lights.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {trackFinder} from '../web/town/streets/signals/tracks.js'
import type {Approach,Signals} from '../web/town/streets/signals/roadside.js'

// A main road runs east along z=0 and a side street south along x=0. Each has a crossing before the junction.
const approach=(x:number,z:number,dx:number,dz:number,rank:number):Approach=>({x,y:0,z,dx,dz,half:1.8,rank,heads:[{x,y:0,z,dx,dz}]})
const main:Signals={id:'main',x:-12,y:0,z:0,tx:1,tz:0,sx:0,sz:1,half:4,width:2,approaches:[approach(-15.4,2,1,0,5)],walks:[],
  trams:[{x:-15,y:0,z:-1.5,dx:1,dz:0,railX:-15,railZ:-3.6}]}
const side:Signals={id:'side',x:0,y:0,z:-12,tx:0,tz:1,sx:-1,sz:0,half:4,width:2,approaches:[approach(-2,-15.4,0,1,2)],walks:[],trams:[]}
const east=(x:number,speed:number,right?:Driver['right']):Driver=>({x,y:0,z:2,yaw:-Math.PI/2,speed,right,type:'car'})
const south=(z:number,speed:number,right?:Driver['right']):Driver=>({x:-2,y:0,z,yaw:Math.PI,speed,right,type:'car'})
const walker=(x:number,z:number,crossing=true):Walker=>({x,y:0,z,yaw:0,speed:1.3,crossing})
/** Shows the same people for some seconds and tells what every lamp ends up with. */
function run(lights:Lights,from:number,seconds:number,drivers:readonly Driver[]=[],walkers:readonly Walker[]=[],trams:readonly Tram[]=[]){
  for(let t=0;t<seconds;t+=.1)lights.update(from+t,drivers,walkers,trams)
  const [a,b]=lights.rows
  return {main:a.drives[0].look,side:b.drives[0].look,over:a.walk,along:b.walk,tram:a.trams[0].look}
}
const lit=()=>{const lights=new Lights();lights.place([main,side]);return lights}

test('with nobody about, the main road rests on green and people may walk along it',()=>{
  assert.deepEqual(run(lit(),0,5),{main:'go',side:'stop',over:'stop',along:'go',tram:'stop'})
})
test('whoever has won the junction has green, and whoever waits has red',()=>{
  const lights=lit()
  run(lights,0,5)
  assert.deepEqual(run(lights,5,4,[east(-19,0,-1),south(-22,5,1)]),{main:'stop',side:'go',over:'go',along:'stop',tram:'stop'})
  const back=run(lights,9,8,[east(-19,2,1)])
  assert.equal(back.main,'go');assert.equal(back.side,'stop')
})
test('drivers have red while somebody walks in front of them, also over the stop line',()=>{
  const lights=lit()
  run(lights,0,5)
  const look=run(lights,5,3,[east(-15.4,0,1)],[walker(-12,1)])
  assert.equal(look.main,'stop');assert.equal(look.over,'go')
})
test('a tram gets its arrow only when nothing holds it, and keeps people off the track',()=>{
  const tram=(room:number,doors=0):Tram=>({half:13,speed:doors?0:8,doors,room,along:d=>({x:-60+d,y:0,z:-3.6})})
  const free=run(lit(),0,3,[],[],[tram(Infinity)])
  assert.equal(free.tram,'go');assert.equal(free.over,'stop')
  assert.equal(run(lit(),0,3,[],[],[tram(12)]).tram,'stop')
  assert.equal(run(lit(),0,3,[],[],[tram(Infinity,1)]).tram,'stop')
})

const city='web/city/'
test('signals stand at every signalled crossing, clear of the trams and of the way across',{skip:!existsSync(city+'paths.rc')},()=>{
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(city+name+'.rc')).toString())
  const {routes}=read('paths') as {routes:Parameters<typeof trackFinder>[0]},find=trackFinder(routes,192)
  let crossings=0,signals=0,arrows=0
  for(const [i,k] of [[-2,-1],[-1,-1],[0,-2],[1,-3]]){
    const trams=find(i*192,k*192),{tracks}=trams,{roadside,crosswalks,props}=hydrate(read(`tiles/${i}_${k}`),false,trams)
    assert.ok(roadside&&crosswalks)
    const marked=new Set(Object.entries(crosswalks).flatMap(([id,row])=>Array.isArray(row)&&row[2]===true?[id]:[]))
    crossings+=props.filter(([kind,,,,,,id])=>kind==='zebra'&&marked.has(id)).length
    signals+=roadside.signals.filter(s=>s.half>0).length
    for(const [kind,x,,z] of props)if(kind==='signal'||kind==='sign'){
      for(let n=0;n<tracks.length;n+=4)assert.ok(Math.hypot(tracks[n]-x,tracks[n+1]-z)>2,`${kind} at ${x} ${z} in the way of trams`)
      for(const c of roadside.signals)if(c.half)assert.ok(Math.abs((x-c.x)*c.tx+(z-c.z)*c.tz)>c.width||Math.abs((x-c.x)*c.sx+(z-c.z)*c.sz)>c.half,`${kind} at ${x} ${z} on a crossing`)
    }
    for(const s of roadside.signals)arrows+=s.trams.length
  }
  // A few have no street on the map, or no firm ground on either side of them.
  assert.ok(crossings>20&&signals>crossings*.9&&arrows>10,`${signals} of ${crossings} crossings, ${arrows} heads for trams`)
})
