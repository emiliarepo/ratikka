import {test} from 'node:test'
import assert from 'node:assert/strict'
import {along,beside,spreadStops,stopGap,under,type Dot} from '../web/ui/map/spread.js'

const stop=(name:string,x:number,z:number,priority=0)=>({name,x,z,priority})
// Closer together than the stops in the centre, two platforms each, in metres.
const city=[...Array(6)].flatMap((_,i)=>[...Array(6)].flatMap((_,j)=>{
  const x=i*165+(j%3)*20,z=j*150+(i%2)*35,name='Stop '+i+j
  return [stop(name,x,z),stop(name,x+28,z+7)]
}))
const at=(k:number):Dot[]=>city.map(s=>({...s,u:s.x*k,v:s.z*k}))
const apart=(a:{u:number;v:number},b:{u:number;v:number})=>Math.hypot(a.u-b.u,a.v-b.v)

test('every stop keeps a dot of its own from the zoom where other lines show theirs',()=>{
  for(const k of [.05,.08,.12,.26,.43,1]){
    const dots=spreadStops(at(k),stopGap(k))
    assert.equal(new Set(dots.map(d=>d.name)).size,36,'zoom '+k)
    for(const a of dots)for(const b of dots)if(a.name<b.name)assert.ok(apart(a,b)>=stopGap(k)*.85,[k,a.name,b.name,apart(a,b)].join(' '))
    for(const d of dots)assert.ok(Math.hypot(d.u-d.u0!,d.v-d.v0!)<=12.01)
    for(const d of dots)assert.equal(under(dots,d.u,d.v).stop?.name,d.name)
  }
  assert.ok(spreadStops(at(1),16).length>36,'close up both platforms have a dot')
})

test('stops that stand clear stay where they are',()=>{
  const far=[{name:'A',u:0,v:0,priority:0},{name:'B',u:40,v:0,priority:0}]
  assert.deepEqual(spreadStops(far,16).map(({u,v})=>[u,v]),[[0,0],[40,0]])
})

test('two stops on one pixel part, and the chosen line keeps its place better',()=>{
  const [a,b]=spreadStops([{name:'Other',u:10,v:10,priority:0},{name:'Chosen',u:10,v:10,priority:10}],16)
  assert.equal(a.name,'Chosen')
  assert.ok(apart(a,b)>15)
  assert.ok(Math.hypot(a.u-10,a.v-10)<Math.hypot(b.u-10,b.v-10))
})

test('a finger between two stops brings the map closer',()=>{
  const dots=[{name:'A',u:0,v:0,priority:0},{name:'B',u:16,v:0,priority:0}]
  assert.equal(under(dots,2,3).stop?.name,'A')
  assert.equal(under(dots,15,-4).stop?.name,'B')
  assert.deepEqual(under(dots,8,1),{near:true})
  assert.deepEqual(under(dots,8,60),{})
})

test('a number finds places along its line that hold still, and then beside it',()=>{
  const line:[number,number][]=[[0,0],[100,0],[100,100]]
  const places=along(line,()=>true)
  assert.deepEqual(places.map(p=>p.at),[[12,0],[36,0],[60,0],[84,0],[100,8],[100,32],[100,56],[100,80]])
  assert.deepEqual(along(line,([x])=>x<50).map(p=>p.at),[[12,0],[36,0]],'the part in view keeps its places')
  const spots=[...beside(places)]
  assert.deepEqual(spots[0].from,[12,0])
  assert.ok(spots.every(({at,from},i)=>!i||Math.hypot(at[0]-from[0],at[1]-from[1])>=19.9),'clear of the line')
})
