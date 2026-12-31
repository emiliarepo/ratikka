import test from 'node:test'
import assert from 'node:assert/strict'
import {paintedWalls} from '../web/town/buildings/index.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
const X=1600,Z=600,TOP=1700
/** A house of 32 by 12 m, in centimetres. The top left corner of its front leans out by `lean`, and its middle stands `turn` before the ends. */
function house(lean:number,turn=0){
  const front=turn?[...quad([-X,0,Z],[0,0,Z+turn],[0,TOP,Z+turn],[-X,TOP,Z]),...quad([0,0,Z+turn],[X,0,Z],[X,TOP,Z],[0,TOP,Z+turn])]:
    quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z+lean])
  const tri=new Int16Array([...front,...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
    ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z]),
    ...quad([-X,TOP,Z],[X,TOP,Z],[X,TOP,-Z],[-X,TOP,-Z])])
  const {walls}=paintedWalls({id:'warped',kind:'apartment',seed:7,floors:5,year:1955,base:0,top:17,mesh:true,facade:null,tri},0,0)!
  return walls.filter(w=>w.at((w.lo+w.hi)/2,8).z>5.5)
}

test('a front that the survey bent along a diagonal has one row of windows on every floor',()=>{
  const [flat]=house(0),from=(wall:typeof flat,side:string)=>side==='left'||side==='right'?wall.lo:0
  for(const lean of [3,40,230]){
    const fronts=house(lean)
    assert.equal(fronts.length,1,`leans out by ${lean} cm`)
    assert.equal(fronts[0].openings.length,flat.openings.length)
    fronts[0].openings.forEach((o,i)=>{for(const side of ['left','right','bottom','top'] as const)
      assert.ok(Math.abs(o[side]-from(fronts[0],side)-flat.openings[i][side]+from(flat,side))<.2,`${side} of window ${i} at a lean of ${lean} cm`)})
  }
})

test('sills and frames lie on the bent part of a front too',()=>{
  const [front]=house(40)
  for(const u of [-14,-6,2,10])for(const y of [2,8,15]){
    const at=front.at(u,y),left=(1-(at.x+16)/32),above=y/17
    // The front is flat right of the diagonal and leans out towards the top left corner.
    assert.ok(Math.abs(at.z-6-.4*Math.max(0,above+left-1))<.002,`${at.x} ${y} ${at.z}`)
  }
})

test('a front that turns at an upright edge keeps two rows',()=>assert.equal(house(0,40).length,2))

test('the course above the street floor runs at one height along a bent front on a slope',t=>{
  // Eight walls of 4 m on a gentle curve, and a street that climbs as much as asked over their 32 m.
  const at=(i:number):P=>[-X+i*400,0,Z-(i-4)**2*8],front=Array.from({length:8},(_,i)=>{
    const [a,,c]=at(i),[u,,v]=at(i+1)
    return quad([a,0,c],[u,0,v],[u,TOP,v],[a,TOP,c])
  }).flat()
  const back=Z-128,tri=new Int16Array([...front,...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),...quad([X,0,back],[X,0,-Z],[X,TOP,-Z],[X,TOP,back]),
    ...quad([-X,0,-Z],[-X,0,back],[-X,TOP,back],[-X,TOP,-Z])])
  const floors=(climb:number)=>{
    const h=new Int16Array(193*193)
    for(let i=0;i<h.length;i++)h[i]=Math.round(100*climb*Math.min(1,Math.max(0,(i%193-80)/32)))
    const {walls}=paintedWalls({id:'bent',kind:'functional',seed:7,floors:5,year:1930,base:0,top:17,mesh:true,facade:null,tri},0,0,undefined,h)!
    return walls.filter(w=>w.at((w.lo+w.hi)/2,8).z>4).map(w=>w.coping)
  }
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  t.after(()=>startGraphics(before))
  for(const climb of [0,1,2,3]){
    const front=floors(climb)
    assert.ok(front.length>=8)
    assert.equal(new Set(front).size,1,`${climb} m: ${front}`)
  }
  assert.equal(floors(0)[0],1)
  assert.equal(floors(3)[0],2,'the windows of the shops at the upper end stay below it')
})
