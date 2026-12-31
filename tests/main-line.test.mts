import assert from 'node:assert/strict'
import {HALL,switchback,switchbacks} from '../web/stations/rail/dixi-ways.js'
import {test} from 'node:test'
import {Group,Ray,Vector3} from 'three'
import {finish} from '../web/stations/rail/ground-cuts.js'
import {platformLift,stationLifts} from '../web/stations/rail/station-lifts.js'
import {joinIslands,mainLine,islandOpenings,islandPaving} from '../web/stations/rail/main-line.js'
import {bridgeEnd,stairOpenings,accessDeck} from '../web/stations/rail/access.js'
import {Batch,xyz} from '../web/render/mesh.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'

for(const hz of [15,60])test('Independent through lifts at '+hz+' Hz',()=>{
  const root=new Group()
  const bank=finish(stationLifts(root,[0,20].map(x=>({
    center:[x,0],direction:[1,0],levels:[31,20],id:String(x),
    destinations:['Asemasilta','Raide 6']
  }))))
  const walker={x:0,y:31,z:0}
  assert.equal(bank.canSave(walker),false)
  for(const height of [20,31]){
    assert.equal(bank.lift(walker,true)?.handled,true)
    for(let i=0;i<10*hz;i++)bank.advanceStreetLifts(walker,1/hz)
    assert.equal(walker.y,height)
    assert.equal(bank.surface(20,0,31)?.y,31)
    const side=height===31?1:-1
    assert.equal(bank.contact([1.2*side,height,0],1.3*side,0),height)
    assert.equal(bank.contact([-1.2*side,height,0],-1.3*side,0),false)
  }
  bank.dispose()
  assert.equal(root.children.length,0)
})

test('Nobody looks into the walls of a lift from outside, and open doors stay open to them',()=>{
  const bank=finish(stationLifts(new Group(),[{center:[0,0],direction:[0,1],levels:[31,20],id:'a',destinations:['Hall','Platform']}]))
  const y=31
  // Beside the shaft: stopped before the wall, free to walk along it and away from it.
  assert.equal(bank.contact([1.5,y,0],1.2,0),false)
  assert.notEqual(bank.contact([1.5,y,0],1.3,0),false)
  assert.notEqual(bank.contact([1.2,y,0],1.2,.5),false)
  assert.notEqual(bank.contact([1.1,y,0],1.2,0),false)
  // The back of the shaft on this floor, and above it.
  assert.equal(bank.contact([0,y,-1.7],0,-1.4),false)
  assert.notEqual(bank.contact([1.5,40,0],1.2,0),false)
  // The car stands here with its doors open. Downstairs the same doors are closed.
  assert.notEqual(bank.contact([0,y,1.7],0,1.4),false)
  assert.equal(bank.contact([0,y,1.4],0,1.2),y)
  assert.notEqual(bank.contact([0,20,-1.7],0,-1.5),false)
  assert.equal(bank.contact([0,20,-1.5],0,-1.35),false)
  // Whoever steps off a train asks for the shaft. The floor below it stays as it was for the building of the station.
  assert.equal(bank.shaft(0,0,20),true)
  assert.equal(bank.shaft(1.2,0,20),false)
  assert.equal(bank.surface(0,0,20),undefined)
  bank.dispose()
})

test('Hiekkaharju keeps paving on both sides of the south openings',()=>{
  const m=new Batch(),p={x:5742,z:-14905,y:26,tx:.224,tz:-Math.sqrt(1-.224**2)}
  const a=xyz(p,-5,0,-140),b=xyz(p,5,0,-140),c=xyz(p,5,0,-90),d=xyz(p,-5,0,-90)
  const openings=islandOpenings(['w462493915'])
  assert.ok(openings)
  islandPaving(m,[a,b,c],openings)
  islandPaving(m,[a,c,d],openings)
  let area=0
  for(let i=0;i<m.i.length;i+=3){
    const [u,v,w]=m.i.slice(i,i+3).map(k=>3*k)
    area+=Math.abs((m.p[v]-m.p[u])*(m.p[w+2]-m.p[u+2])-(m.p[w]-m.p[u])*(m.p[v+2]-m.p[u+2]))/2
  }
  assert.ok(Math.abs(area-(500-20*3.1-2.1*2.48))<1e-6)
})

test('Only the shared island edge loses its platform markings',()=>{
  const west={ids:['w167646258'],points:[xyzAt(0,0),xyzAt(1,0),xyzAt(1,5),xyzAt(0,0)]}
  const east={ids:['w462148768'],points:[xyzAt(1,5),xyzAt(1,0),xyzAt(2,5),xyzAt(1,5)]}
  const [a,b]=joinIslands([west,east])
  assert.deepEqual(a.seams,[1])
  assert.deepEqual(b.seams,[0])
  assert.equal(joinIslands([west])[0],west)
  function xyzAt(x:number,z:number):[number,number,number]{return [x,20,z]}
})

test('Platforms that touch lose their common edge even with different points',()=>{
  const at=(x:number,z:number,y=7):[number,number,number]=>[x,y,z]
  const west={ids:['a'],points:[at(0,0),at(5,0),at(5,30),at(0,30),at(0,0)]}
  const east={ids:['b'],points:[at(5.04,0),at(10,0),at(10,30),at(5.04,30),at(5.04,17),at(5.04,0)]}
  const [a,b]=joinIslands([west,east])
  assert.deepEqual(a.seams,[1])
  assert.deepEqual(b.seams,[3,4])
  // Across a track, or under a bridge, the edges stay.
  const far={ids:['c'],points:east.points.map(([x,y,z])=>at(x+4,z,y))},below={ids:['d'],points:east.points.map(([x,,z])=>at(x,z,1))}
  assert.equal(joinIslands([west,far])[0],west)
  assert.equal(joinIslands([west,below])[0],west)
})

test('Puistola has no yellow edge between the seats despite different deck heights',()=>{
  const [a,b]=joinIslands([
    {ids:['w166810743'],points:[[0,19,0],[0,19,5],[4,19,5],[0,19,0]]},
    {ids:['w462170320'],points:[[0,19.004,5],[0,19.004,0],[-4,19,5],[0,19.004,5]]}
  ])
  assert.deepEqual(a.seams,[0])
  assert.deepEqual(b.seams,[0])
})

test('Tikkurila stairs and ramps meet both underpasses in either direction',()=>{
  const station=mainLine([],new StationBatch(),new Group(),true)
  const p={x:5485.475,y:0,z:-13714.488,tx:.2240284,tz:-.9745826}
  for(const [r,start,end,top,bottom] of [
    [-36.4,-118.1,-130.8,19.89,15.15],[-20,-119,-130.8,19.89,15.15],
    [-2.55,-118.18,-130.8,19.89,15.15],[13.6,-116.1,-130.8,19.77,15.15],
    [-21.88,130.5,191.55,20.4,15.1],[-3.65,130.5,191.55,20.4,15.1]
  ]){
    let y=top
    for(const direction of [1,-1]){
      const n=Math.ceil(Math.abs(end-start)*10)
      for(let j=0;j<=n;j++){
        const s=start+(end-start)*(direction===1?j:n-j)/n
        const [x,,z]=xyz(p,r,0,s)
        const hit=station.surface(x,z,y)
        assert.ok(hit&&!hit.blocked&&Math.abs(hit.y-y)<.41,JSON.stringify({r,s,y,hit}))
        y=hit.y
      }
      assert.ok(Math.abs(y-(direction===1?bottom:top))<.2)
    }
  }
  assert.equal(station.lifts.length,2)
  assert.deepEqual(mainLine([],new StationBatch(),new Group(),false).cuts,[])
})

test('the walls of both underpasses at Tikkurila reach the stairs and lifts, so that no ground shows beside them',()=>{
  const boxes:{r:number,y:number,s:number,w:number,h:number,l:number}[]=[]
  class Boxes extends StationBatch {
    override axis(...[p,r,y,s,w,h,l,ink]:Parameters<StationBatch['axis']>){
      boxes.push({r,y,s,w,h,l})
      super.axis(p,r,y,s,w,h,l,ink)
    }
  }
  mainLine([],new Boxes(),new Group(),true)
  // The line of each wall, the floor, its ends, and the middle and width of every way out.
  for(const [s,floor,from,to,ways] of [
    [-133.4,15.15,-51,17,[[-36.3,2.6],[-19.93,2.22],[-2.61,2.22]]],
    [-128.2,15.15,-51,17,[[-36.4,2.7],[-20,2.7],[-2.55,2.7],[13.6,2.7]]],
    [188.95,15.1,-51,12,[[-46.45,3.3],[-21.88,3.2],[-3.65,3.2]]],
    [194.15,15.1,-49,12,[]]
  ] as const){
    const tall=boxes.filter(b=>Math.abs(b.s-s)<b.l/2+.02&&b.y-b.h/2<floor+.1&&b.y+b.h/2>floor+2.6)
    for(let r=from;r<to;r+=.02){
      const closed=tall.some(b=>Math.abs(b.r-r)<=b.w/2+.001)
      assert.ok(closed||ways.some(([middle,width])=>Math.abs(middle-r)<=width/2),`open beside the way out, ${r.toFixed(2)} across at ${s}`)
    }
    // A person fits through every way out.
    for(const [middle] of ways)assert.ok(!tall.some(b=>Math.abs(b.r-middle)<b.w/2+.8),`${middle} at ${s}`)
  }
})

test('the stair towers of Tikkurila have headroom and even steps from the hall to the ground',()=>{
  for(const tower of switchbacks){
    const {flights,landings}=switchback(tower)
    const [first,...rest]=flights.map(({points:[foot,head],steps})=>({foot,head,steps}))
    assert.equal(first.head[1],HALL)
    assert.ok(Math.abs(rest[rest.length-1].foot[1]-tower.foot)<1e-9)
    for(const {foot,head,steps} of [first,...rest]){
      const rise=(head[1]-foot[1])/steps,tread=Math.abs(head[2]-foot[2])/steps
      assert.ok(rise>.15&&rise<.19&&tread>.26&&tread<.34,JSON.stringify({id:tower.id,rise,tread}))
    }
    // Where two floors lie over each other, people fit between them.
    const parts=[...flights,...landings].map(({points:[a,b],width})=>({a,b,width}))
    const over=(p:typeof parts[number],r:number,s:number)=>{
      const {a,b,width}=p,l=Math.hypot(b[0]-a[0],b[2]-a[2]),u=((r-a[0])*(b[0]-a[0])+(s-a[2])*(b[2]-a[2]))/l
      return u>=.05&&u<=l-.05&&Math.abs((r-a[0])*(b[2]-a[2])-(s-a[2])*(b[0]-a[0]))/l<width/2-.05?a[1]+(b[1]-a[1])*u/l:undefined
    }
    for(let r=-26;r<37;r+=.25)for(let s=-29;s<29;s+=.25){
      const floors=parts.flatMap(p=>over(p,r,s)??[]).sort((a,b)=>a-b)
      for(let i=1;i<floors.length;i++)assert.ok(floors[i]-floors[i-1]<.4||floors[i]-floors[i-1]>2.5,JSON.stringify({id:tower.id,r,s,floors}))
    }
  }
})

test('Puistola selects the occupied car when both lift call zones overlap',()=>{
  const bank=finish(stationLifts(new Group(),[-1.17,1.17].map(x=>({
    center:[x,0],direction:[0,1],levels:[18.98,13.65],id:String(x),
    destinations:['Raiteet 3–4','Alikulku']
  }))))
  const walker={x:1.17,y:18.98,z:0}
  assert.equal(bank.lift(walker,true)?.handled,true)
  for(let i=0;i<600;i++)bank.advanceStreetLifts(walker,1/60)
  assert.equal(walker.y,13.65)
  assert.equal(bank.surface(-1.17,0,18.98)?.y,18.98)
})

test('a level walkway is paved like the platforms, and stairs are not',()=>{
  const m=new StationBatch(),way=(steps:number)=>accessDeck({id:'w1',points:[[0,5,0],[0,5-steps*.15,-10]],width:3,steps,covered:false},m)
  way(20)
  assert.equal(m.floor.p.length,0)
  way(0)
  assert.deepEqual([...new Set(m.floor.p.filter((_,i)=>i%3===1))],[5])
  // The concrete stays below the paving.
  const plain=new StationBatch()
  accessDeck({id:'w1',points:[[0,5,0],[0,5,-10]],width:3,steps:0,covered:false},plain)
  assert.ok(Math.max(...plain.p.filter((_,i)=>i%3===1))<5)
})

test('Lift shafts reach both landings with the platform or sea level as the origin',()=>{
  for(const [frame,y] of [['haaga',28.81],['main',0]] as const){
    const m=new StationBatch(),p={x:10,y,z:20,tx:1,tz:0}
    const lift=platformLift(m,p,2,3,-1,{id:'test',levels:[28.81,22],destinations:['Platform','Street']},frame,0)
    assert.deepEqual(lift.center,[13,22])
    assert.ok(lift.direction[0]===-1&&lift.direction[1]===0)
    const heights=m.p.filter((_,i)=>i%3===1)
    assert.ok(Math.abs(Math.min(...heights)-(frame==='haaga'?22:21.95))<1e-6)
    assert.ok(Math.abs(Math.max(...heights)-(28.81+(frame==='haaga'?2.79:2.8)))<1e-6)
  }
})

test('a railway end wall opens around the flight, keeping the stone at either side and below it',()=>{
  const wall=new Batch()
  const stairs=stairOpenings([{id:'flight',points:[[0,1,-5],[0,5,5]],width:2,steps:24,covered:false}])
  bridgeEnd(wall,[-6,7,0],[6,7,0],0,stairs)
  const hit=(x:number,y:number,d:number)=>{
    const ray=new Ray(new Vector3(x,y,-d),new Vector3(0,0,d))
    const at=(i:number)=>new Vector3().fromArray(wall.p,wall.i[i]*3)
    for(let i=0;i<wall.i.length;i+=3)if(ray.intersectTriangle(at(i),at(i+1),at(i+2),false,new Vector3()))return true
    return false
  }
  for(const d of [-1,1]){
    for(const x of [-1,0,1])for(const y of [3,4.6,5.2])assert.ok(!hit(x,y,d))
    for(const x of [-1.2,1.2])assert.ok(hit(x,4.6,d))
    assert.ok(hit(0,2.5,d))
    assert.ok(hit(0,6,d))
  }
  const ordinary=new Batch(),control=new Batch()
  bridgeEnd(ordinary,[-6,12,0],[6,12,0],8,stairs)
  bridgeEnd(control,[-6,12,0],[6,12,0],8,[])
  assert.deepEqual(ordinary.p,control.p)
  assert.deepEqual(ordinary.i,control.i)
})
