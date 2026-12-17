import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/metro/data.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService,type MetroService} from '../web/metro/service.js'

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
