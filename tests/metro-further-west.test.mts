import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/travel/metro/data.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService,type MetroService} from '../web/travel/metro/service.js'

const previous='.local/metro-koivusaari/metro.rc'
const load=(file:string)=>metroService(readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString())))
const xyz=(f:MetroJourney)=>f.route.pose(f.train!.s)
function compare(f:MetroJourney,g:MetroJourney){
  const p=xyz(f),q=xyz(g)
  assert.ok(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<.025)
  assert.equal(f.train!.run.id,g.train!.run.id)
  assert.ok(Math.abs(f.train!.speed-g.train!.speed)<.003)
  assert.ok(Math.abs(f.train!.doors-g.train!.doors)<.001)
}

for(const variant of ['keilaniemi','aalto']){
  const current='.local/metro-'+variant+'/metro.rc'
  function copy(service:MetroService){return new MetroJourney(service,[])}
  test('Continue with a delayed M1/M2 keeps previous checkpoints in the '+variant+' metro pack',
    {skip:!existsSync(previous)||!existsSync(current)},()=>{
    const old=load(previous),updated=load(current)
    for(const direction of [0,1] as const)for(const line of ['M1','M2'] as const){
      const o=copy(old)
      const route=old.routes[direction],index=route.stations.findIndex(s=>s.id==='1000103')
      o.start({mode:'drive',index,direction,line,time:43200})
      o.advance(270,{})
      o.train!.s-=6
      assert.ok(o.alight()&&o.board())
      const snapshot=o.save()!
      assert.ok(snapshot.holds?.length)
      for(const legacy of [false,true]){
        const source=copy(old),target=copy(updated)
        const save=structuredClone(snapshot)
        if(legacy)for(const hold of save.holds!)delete hold.section
        assert.ok(source.restore(save))
        assert.ok(target.restore(save))
        for(let i=0;i<200;i++){
          compare(source,target)
          source.advance(1,{})
          target.advance(1,{})
        }
      }
    }
  })
}


test('all doors must fit along the Keilaniemi 90 m platform in both directions',
  {skip:!existsSync('.local/metro-keilaniemi/metro.rc')},()=>{
    const service=load('.local/metro-keilaniemi/metro.rc')
    for(const direction of [0,1] as const)for(const offset of [-5.2,-4.9,4.9,5.2]){
      const j=new MetroJourney(service,[])
      // On the outbound-to-west route, Keilaniemi is currently the last
      // playable stop. Move the cab into an exact test position there.
      const index=service.routes[direction].stations.findIndex(s=>s.id==='2000101')
      j.start({mode:'drive',index:0,direction,time:43200})
      assert.ok(j.toggleDoors()) // Close the initial open request.
      j.train!.s=service.routes[direction].stops[index].s+offset
      j.train!.stop=index
      assert.equal(j.toggleDoors(),Math.abs(offset)<5)
    }
  })

// The production app clamps elapsed wall time to .33 s. Drive is always 1x;
// Journey, not the test, subdivides that time into <=1/60 s physics steps.
const cabFrame=(j:MetroJourney,elapsed:number,controls:{brake?:number;power?:number})=>
  j.advance(Math.min(.33, Math.max(0,elapsed)),controls)

test('a late command at 3.75 fps never opens the doors past a 90 m deck',
  {skip:!existsSync('.local/metro-aalto/metro.rc')},()=>{
    const service=load('.local/metro-aalto/metro.rc')
    const route=service.routes[0],j=new MetroJourney(service,[])
    j.start({mode:'drive',index:0,direction:0,time:route.runs[0].calls[0].arrive})
    const frame=4/15
    for(let i=0;i<4;i++)cabFrame(j,frame,{power:1})
    assert.ok(j.toggleDoors())
    const mark=route.stops[1].s
    for(let i=0;i<2000;i++){
      const {s,speed}=j.train!
      // Historical stress harness: approach at line speed and react on
      // discrete render samples, without preparing for the lost frame.
      const brake=mark-s<=speed*speed/(2*1.25)+speed*frame/2+1
      cabFrame(j,frame,brake?{brake:1}:{power:1})
      if(j.train!.s>mark&&j.train!.speed===0)break
    }
    assert.ok(Math.abs((j.train!.s-mark)-5.596)<.002,'reproduced the late 5.596 m stop')
    assert.equal(j.train!.stop,undefined)
    assert.equal(j.train!.doors,0)
    assert.equal(j.toggleDoors(),false)
    assert.equal(j.alight(),false)
})

test('normal manual approach can berth both ways under the real .33 s wall-time clamp',
  {skip:!existsSync('.local/metro-aalto/metro.rc')},()=>{
    const service=load('.local/metro-aalto/metro.rc')
    for(const direction of [0,1] as const)
      for(const line of ['M1','M2'] as const)
        for(const walls of [[.33],[.4,.15,.29,.31]]){
          const route=service.routes[direction],j=new MetroJourney(service,[])
          const target=route.stops.findIndex(s=>s.station==='2000101')
          j.start({mode:'drive',index:target-1,direction,line,time:43200})
          assert.ok(j.toggleDoors())
          const mark=route.stops[target].s
          for(let k=0;k<2000&&j.train!.stop!==target;k++){
            const clock=walls[k%walls.length],dt=Math.min(.33,clock),{s,speed}=j.train!
            const remaining=mark-s
            // Slow down before the platform; evaluate the cost of one
            // more *powered* frame, not just its translation. This is a
            // driver input sequence in the test, not auto-stop in the sim.
            const next=Math.min(route.limit(s),speed+1.12*dt)
            const stopNow=speed*speed/(2*1.25)
            const stopLater=(speed+next)*dt/2+next*next/(2*1.25)
            const brake=remaining<290&&speed>11||remaining<=(stopNow+stopLater)/2+1
            cabFrame(j,clock,brake?{brake:1}:{power:1})
          }
          assert.equal(j.train!.stop,target,line+' direction '+direction)
          assert.ok(Math.abs(j.train!.s-mark)<5.04)
          assert.ok(j.toggleDoors())
          for(let k=0;k<14;k++)cabFrame(j,.33,{})
          assert.equal(j.train!.doors,1)
        }
  })
