import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Lights,least,tramLeast,walkLeast,type Driver,type Tram,type Walker} from '../web/life/traffic/lights.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {trackFinder} from '../web/town/streets/signals/tracks.js'
import type {Approach,Signals} from '../web/town/streets/signals/roadside.js'
import {drawSignals} from '../web/town/streets/signals/posts.js'
import {Batch} from '../web/render/mesh.js'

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

test('with nobody about, the main road rests on green and whoever walks up may walk along it',()=>{
  const lights=lit()
  assert.deepEqual(run(lights,0,5),{main:'go',side:'stop',over:'stop',along:'stop',tram:'stop'})
  assert.equal(run(lights,5,1,[],[{x:5,y:0,z:-12,yaw:Math.PI/2,speed:1.3}]).along,'go')
})
test('whoever has won the junction has green, and whoever waits has red',()=>{
  const lights=lit()
  run(lights,0,5)
  assert.deepEqual(run(lights,5,4,[east(-19,0,-1),south(-22,5,1)]),{main:'stop',side:'go',over:'stop',along:'stop',tram:'stop'})
  const back=run(lights,9,8,[east(-19,2,1)])
  assert.equal(back.main,'go');assert.equal(back.side,'stop')
})
test('a lamp turns green for whoever comes before they are at the line, and for two who do not meet at once',()=>{
  const lights=lit()
  run(lights,0,5)
  // 34 m at 8 m/s, and nobody has settled yet who goes first.
  let left=34
  for(let t=5;left>0;t+=.1,left-=.8)lights.update(t,[south(-15.4-2.25-left,8)],[],[])
  assert.equal(lights.rows[1].drives[0].look,'go')
  const both=run(lights,10,8,[east(-19,2,1),south(-19,2,1)])
  assert.equal(both.main,'go');assert.equal(both.side,'go')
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
test('every lamp goes round in one order and keeps each colour for its time, however restless the street is',()=>{
  const orders={drive:['stop','ready','go','slow'],walk:['stop','go','blink'],tram:['stop','go','slow']} as const
  let seed=7
  const chance=(share:number)=>{seed=seed*16807%2147483647;return seed/2147483647<share}
  const lights=lit(),since=new Map<string,number>(),before=new Map<string,string>(),greens={drive:0,walk:0,tram:0}
  let cars:Driver[]=[],people:Walker[]=[],trams:Tram[]=[]
  for(let n=0;n<9000;n++){
    const t=n/10
    // Now and then somebody comes, stops, gives way or steps back.
    // Two whose ways cross never both have the right to go.
    if(chance(.25)){
      const first=chance(.5)
      cars=[...chance(.5)?[east(chance(.5)?-19:-26,chance(.5)?6:0,first?1:-1)]:[],...chance(.4)?[south(-22,chance(.5)?5:0,first?-1:1)]:[]]
    }
    if(chance(.1))people=chance(.3)?[walker(-12,1),walker(1,-12,chance(.5))]:[]
    if(chance(.05))trams=chance(.4)?[{half:13,speed:8,doors:0,room:chance(.7)?Infinity:12,along:d=>({x:-60+d,y:0,z:-3.6})}]:[]
    lights.update(t,cars,people,trams)
    for(const {signals:{id},drives:[{look}],walk,trams:[tram]} of lights.rows){
      assert.ok(look==='stop'||walk==='stop',`${id} at ${t}: drivers have ${look} while walkers have ${walk}`)
      for(const [kind,now,times] of [['drive',look,least],['walk',walk,walkLeast],['tram',tram?.look??'stop',tramLeast]] as const){
        const key=id+kind,was=before.get(key)
        before.set(key,now)
        if(was===undefined||was===now)continue
        const order:readonly string[]=orders[kind],spent=t-(since.get(key)??-Infinity),time:Readonly<Record<string,number>>=times
        assert.equal(now,order[(order.indexOf(was)+1)%order.length],`${key} at ${t}: ${was} to ${now}`)
        assert.ok(spent>time[was]-.01,`${key} at ${t}: ${was} for ${spent.toFixed(1)} s`)
        since.set(key,t)
        if(now==='go')greens[kind]++
      }
    }
    const looks=lights.rows.map(({drives})=>drives[0].look)
    assert.ok(!looks.includes('go')||looks.includes('stop'),`one road has ${looks.join(' and the other ')} at ${t}`)
  }
  assert.ok(Math.min(...Object.values(greens))>10,JSON.stringify(greens))
})

test('a sign that drivers read hangs below every signal on its post',()=>{
  const at={x:0,y:0,z:0},ahead={...at,dx:1,dz:0}
  // Each point of a drawing, with how far it stands from the middle of the post.
  const points=(island:boolean,level:number)=>{
    const m=new Batch()
    drawSignals({...main,approaches:[{...main.approaches[0],heads:[{...ahead,island}]}],walks:[{...at,dx:0,dz:1}],trams:[{...ahead,railX:0,railZ:-3,shared:true}]},m,level)
    return Array.from({length:m.p.length/3},(_,i)=>({key:m.p.slice(i*3,i*3+3).join(),y:m.p[i*3+1],out:Math.hypot(m.p[i*3],m.p[i*3+2])}))
  }
  for(const level of [0,1]){
    const plain=points(false,level),known=new Set(plain.map(p=>p.key)),sign=points(true,level).filter(p=>!known.has(p.key))
    // Whatever is wider than the post up here belongs to a head. The button is far below.
    const heads=plain.filter(p=>p.out>.1&&p.y>1.3)
    assert.ok(sign.length>30&&heads.length>30)
    assert.ok(Math.max(...sign.map(p=>p.y))<Math.min(...heads.map(p=>p.y)),`at level ${level}`)
    assert.ok(Math.min(...sign.map(p=>p.y))>1.3,'the sign leaves the button free')
  }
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
    for(const s of roadside.signals){
      arrows+=s.trams.length
      for(const h of s.approaches.flatMap(a=>a.heads))if(h.island)assert.ok(s.walks.some(w=>w.x===h.x&&w.z===h.z),'a sign on a post without a head for those on foot')
    }
  }
  // A few have no street on the map, or no firm ground on either side of them.
  assert.ok(crossings>20&&signals>crossings*.9&&arrows>10,`${signals} of ${crossings} crossings, ${arrows} heads for trams`)
})
