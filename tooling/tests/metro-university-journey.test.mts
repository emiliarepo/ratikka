import assert from 'node:assert/strict'
import {test} from 'node:test'
import {approach,geometry,geometryDir,walkingRoom} from './fixtures/metro-geometry.mjs'
import {createUniversityPublicPortals} from '../web/metro/central/university-public-portal.js'
import {universityAWalk as A,universityBWalk as B,universityCWalk as C,universityDWalk as D,
  universityEWalk as E,universityFWalk as F,universityGWalk as G} from '../web/metro/central/university-public-geometry.js'
import {universityBank as bank} from '../web/metro/central/university-public-fit.js'
import {stationFrame,type Point} from '../web/metro/stations/frame.js'
import {add,dist,normal,unit,type Plan} from '../web/metro/access/passage.js'

const xy=([x,,z]:Point):Plan=>[x,z]
const axis=unit(xy(bank.from),xy(bank.to)),run=dist(xy(bank.from),xy(bank.to))
const along=(s:number,v:number)=>add(add(xy(bank.from),axis,s),normal(axis),v)
const routes:Record<string,Point[]>={A,B,C,D,E,F,G}
function setup(){
  const fixture=geometry(['0_-1','0_-2','-1_-1'])
  const station=fixture.data.stations.find(s=>s.id==='1000104')!
  const doors=createUniversityPublicPortals('high',station,true,true,true,true,true,true)
  return {doors,start:walkingRoom(fixture,doors),frame:stationFrame(station)}
}

test('All seven University doors lead to either platform direction and back from off-centre pavement',{skip:!geometryDir},()=>{
  const {doors,start,frame}=setup()
  try{
    assert.deepEqual(doors.map(d=>d.label).sort(),Object.keys(routes))
    for(const door of doors)for(const direction of [0,1] as const){
      const offset=direction?.38:-.38,apron=door.label==='E'?3.2:1.6
      const w=start(door,offset,direction,apron)
      const route=[approach(door.threshold,-.41,offset),...routes[door.label].slice(2,-3).map(xy),
        along(0,offset),along(run,offset),xy(bank.landing),xy(frame.world([8,0,-7.38+offset])),xy(frame.world([9,0,direction?18:-18]))]
      w.walk(route)
      assert.ok(Math.abs(w.person.y+22)<.02)
      w.walk(route.reverse())
      w.go(approach(door.threshold,apron,offset))
      assert.deepEqual(w.crossings,['in '+door.label,'out '+door.label])
    }
  }finally{doors[0].dispose()}
})

test('A and C escalators carry a standing walker down and back up the other lane',{skip:!geometryDir},()=>{
  const {doors,start}=setup()
  try{
    for(const label of ['A','C']){
      const door=doors.find(d=>d.label===label)!,w=start(door,-.32)
      const route=routes[label],from=xy(route[4]),to=xy(route[label==='A'?6:5])
      const dir=unit(from,to),shift=normal(dir)
      const other=(p:Plan)=>add(p,shift,label==='A'?-1.26:-1.34)
      w.walk([approach(door.threshold,-.41,-.32),...route.slice(2,5).map(xy),add(from,dir,4.4)])
      const carried=(down:boolean)=>{
        for(let i=0;i<30;i++)w.step()
        const {y,bearing,pitch}=w.person
        for(let i=0;i<90;i++)w.step()
        assert.ok((w.person.y-y)*(down?-1:1)>.25,label+' did not carry on the '+(down?'down':'up')+' lane')
        assert.equal(w.person.bearing,bearing)
        assert.equal(w.person.pitch,pitch)
      }
      carried(true)
      w.walk([to,other(to),other(add(to,dir,-4.4))])
      carried(false)
      w.walk([other(from),xy(route[3])])
    }
  }finally{doors[0].dispose()}
})

test('Kaisa and Vilhonkatu cars connect to both inclined lifts, including an empty call and the return trip',{skip:!geometryDir},()=>{
  const {doors,start}=setup()
  try{
    for(const [id,x,z,v] of [['B',75.48,-256.78,1.64],['A1',90.64,-141.79,3.83],['A2',92.68,-141.79,1.82]] as const){
      const door=doors.find(d=>d.label===id[0])!,w=start(door,.36)
      const top:Plan[]=[approach(door.threshold,-.41,.36),...id==='B'?
        [[73,-259.04],[x,-259.06]] as const:[[87.75,-145],[x,-145]] as const,[x,z-1.6]]
      const hall:Plan[]=id==='B'?[[x,-254.1],[83.6,-231.6],[86.52,-230.4],...B.slice(7,-3).map(xy)]:
        [[x,-139.7],[94.8,-139.7],[94.86,-159.46],[86.2,-159.46],...A.slice(8,-3).map(xy)]
      w.walk(top)
      if(id==='A2'){
        const before=w.person.y
        w.lift(8)
        assert.ok(Math.abs(w.person.y-before)<.02)
      }
      const lift:Plan=[x+.11,z]
      const path=[lift,8,lift,[x,z+1.6] as const,...hall,along(-1.3,v),along(.97,v),46,
        along(run-.97,v),along(run+1.6,v),xy(bank.landing)]
      w.walk(path)
      assert.ok(Math.abs(w.person.y+22)<.02)
      w.walk(path.reverse())
      w.walk(top.reverse())
      w.go(approach(door.threshold,1.6,.36))
      assert.deepEqual(w.crossings,['in '+id[0],'out '+id[0]])
    }
  }finally{doors[0].dispose()}
})
