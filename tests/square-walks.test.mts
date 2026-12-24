import {test} from 'node:test'
import assert from 'node:assert/strict'
import {busyness,calls} from '../compiler/sources/walkers/busy.mjs'
import {walks,type XZ} from '../compiler/sources/walkers/squares.mjs'
import {Ground} from '../web/town/ground/spatial.js'
import {UNSEEN,besideOf,createFade} from '../web/life/walkers/fade.js'
import {createWalkers,pedestrianIndex} from '../web/life/walkers/index.js'

const outer:XZ[]=[[0,0],[90,0],[90,70],[0,70]]
const entry=(x:number,z:number)=>({x,z})
const middles=[entry(45,0),entry(90,35),entry(45,70),entry(0,35)],corners=[entry(0,0),entry(90,0),entry(90,70),entry(0,70)]
/** Every half metre of a walk. */
function* along(points:readonly XZ[]){
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i],n=Math.ceil(Math.hypot(u-x,v-z)*2)
    for(let j=0;j<=n;j++)yield [x+(u-x)*j/n,z+(v-z)*j/n]
  }
}

test('people cross an open square between the places where paths meet its edge',()=>{
  const found=walks({id:1,outer,inner:[]},[...middles,...corners],()=>true)
  assert.ok(found.length>=3&&found.length<=60)
  assert.ok(found.some(w=>w.length>110),'a diagonal is walked')
  for(const {a,b,points} of found){
    assert.deepEqual(points[0],[a.x,a.z]);assert.deepEqual(points.at(-1),[b.x,b.z])
    assert.ok([...along(points)].some(([x,z])=>Math.min(x,z,90-x,70-z)>4),'nobody only follows the edge')
  }
  for(const p of [...middles,...corners])assert.ok(found.filter(w=>w.a===p||w.b===p).length<=4)
})

test('walks go round a stall and a hole, and never through them',()=>{
  const stall=(x:number,z:number)=>Math.abs(x-45)<9&&Math.abs(z-50)<5
  const hole:XZ[]=[[35,20],[55,20],[55,32],[35,32]]
  const found=walks({id:1,outer,inner:[hole]},[...middles,...corners],(x,z)=>!stall(x,z))
  assert.ok(found.length>=3)
  for(const {points} of found)for(const [x,z] of along(points)){
    assert.ok(!stall(x,z),`through the stall at ${x},${z}`)
    assert.ok(!(x>35&&x<55&&z>20&&z<32),`through the hole at ${x},${z}`)
  }
  const wall=walks({id:1,outer,inner:[]},[entry(45,0),entry(45,70)],(_,z)=>Math.abs(z-35)>2)
  assert.deepEqual(wall,[],'a wall from side to side leaves no way')
})

test('one way in makes no walk, and entrances side by side count once',()=>{
  assert.deepEqual(walks({id:1,outer,inner:[]},[entry(45,0),entry(47,0),entry(50,0)],()=>true),[])
})

test('shops and well used stops make a place busy, and quiet streets stay quiet',()=>{
  const route={stops:[{s:0},{s:1000}],pose:(s:number)=>({x:s,z:0})}
  const day=Array.from({length:40},(_,i)=>({date:'2026-12-14',departures:[16*3600+i*180,2*3600]}))
  const stops=calls({'9-0':route},{week:'2026-12-14',routes:{'9-0':[...day,{date:'2026-12-15',departures:[16*3600,0]}],'99-0':day}})
  assert.deepEqual(stops,[[0,0,10]],'the evening of the first day, and only where a route runs')
  const busy=busyness([...stops,...Array.from({length:40},(_,i)=>[i*2,10,1] as const)])
  assert.ok(busy(20,0)>.6);assert.ok(busy(150,0)<busy(20,0));assert.equal(busy(400,0),0)
})

test('busier walks have more people, and older cities keep theirs',()=>{
  const points=[[0,0,1],[100,0,2],[100,80,3],[0,80,4]] as const
  const count=(loop:object)=>{
    const index=pedestrianIndex()
    index.append([{points,...loop}])
    return [...index.nearby({x:50,z:40})][0].actors.length
  }
  assert.equal(count({}),4);assert.equal(count({hot:true}),10)
  assert.equal(count({hot:true,busy:0}),4);assert.equal(count({busy:1}),7);assert.equal(count({busy:.5}),5)
})

test('whoever is in the picture is drawn first, also after the eye turns',()=>{
  // A square of 120 m full of walks, seen through a narrow phone.
  const loops=Array.from({length:49},(_,n)=>{
    const x=n%7*40-150,z=Math.floor(n/7)*40-150
    return {busy:1,points:[[x,z,n*4+1],[x+60,z+5,n*4+2],[x+55,z+60,n*4+3],[x,z+58,n*4+4]] as [number,number,number][]}
  })
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const town=()=>createWalkers({version:1,loops},ground,{},{platforms:[]}),focus={x:0,y:0,z:0},half=.35
  const visible=(people:readonly {x:number;z:number}[],a:number)=>people.filter(p=>{
    const on=p.x*Math.cos(a)+p.z*Math.sin(a)
    return on>0&&Math.abs(p.z*Math.cos(a)-p.x*Math.sin(a))<on*half
  }).length
  function look(frame?:number){
    const walkers=town(),fade=createFade(),seen:number[]=[],drawn=new Set<number>()
    let sudden=0
    for(let i=0;i<=240;i++){
      const a=Math.min(1,Math.max(0,(i-60)/60))*Math.PI/2
      const forward={x:Math.cos(a),y:0,z:Math.sin(a)}
      const people=walkers.update({clock:17*3600+i/30,focus,limit:22,forward,beside:frame?besideOf(focus,forward,frame):undefined})
      assert.ok(people.length<=22)
      const clock=17*3600+i/30,off=besideOf(focus,forward,half),now=fade(people,clock,22,frame?off:undefined)
      for(const p of now)if(!drawn.has(p.id)&&i>30&&off(p)<UNSEEN-.5&&Math.hypot(p.x,p.z)<55)sudden++
      drawn.clear()
      for(const p of now)drawn.add(p.id)
      if(i%60===0)seen.push(visible(people,a))
    }
    walkers.dispose()
    return {seen,sudden}
  }
  const {seen:usual}=look(),{seen:framed,sudden}=look(half)
  assert.ok(framed[0]>=1.5*usual[0],`${usual[0]} people in the picture became ${framed[0]}`)
  assert.ok(sudden<=2,`${sudden} people appeared in the middle of the picture`)
  assert.ok(framed[4]>=.6*framed[0],`${framed[0]} people became ${framed[4]} after the turn`)
})

test('the edge of the picture lies where the camera puts it, also when it looks down',()=>{
  const eye={x:0,y:10,z:0},off=besideOf(eye,{x:0,y:0,z:-1},.5),down=besideOf(eye,{x:0,y:-.6,z:-.8},.5)
  assert.equal(off({x:12,y:0,z:-20}),2);assert.equal(off({x:-8,y:0,z:-20}),-2)
  assert.equal(Math.round(down({x:12,y:0,z:-20})*1e6),1e6);assert.equal(off({x:0,y:0,z:9}),Infinity)
})
