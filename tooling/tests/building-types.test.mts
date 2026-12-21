import test from 'node:test'
import assert from 'node:assert/strict'
import {pitch,readCap} from '../web/solid/pitched.js'
import {dress,neighbours} from '../web/residential/dress.js'
import {skylineRow} from '../web/view/horizon.js'
import {BLOCKS,HOUSES,PRIOR_GRID} from '../web/residential/priors.js'
import {ShapeUtils,Vector2} from 'three'

type Ring=[number,number][]
// Tile-local centimetres with the compiler's vertex order.
function prism(ring:Ring,low:number,top:number){
  const out:number[]=[]
  for(const face of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[]))
    for(const v of face)out.push(ring[v][0],top,ring[v][1])
  ring.forEach(([x,z],i)=>{
    const [a,c]=ring[(i+1)%ring.length]
    out.push(x,low,z,x,top,z,a,top,c,x,low,z,a,top,c,a,low,c)
  })
  return new Int16Array(out)
}
const box:Ring=[[-600,-400],[600,-400],[600,400],[-600,400]]
const porch:Ring=[[-700,-450],[700,-450],[700,450],[100,450],[100,250],[-700,250]]
const range=(a:ArrayLike<number>,axis:number)=>{
  const v=Array.from(a).filter((_,i)=>i%3===axis)
  return [Math.min(...v),Math.max(...v)]
}
const area=(a:ArrayLike<number>)=>{
  let sum=0
  for(let i=0;i<a.length;i+=9)sum+=Math.abs((a[i+3]-a[i])*(a[i+8]-a[i+2])-(a[i+5]-a[i+2])*(a[i+6]-a[i]))/2
  return sum
}
const house=(tri:Int16Array,seed:number,extra={})=>({id:'bw'+seed,kind:'timber',seed,floors:2,base:0,top:7.81,tri,...extra})

test('a pitched roof keeps the footprint and overall height, and covers every wall',()=>{
  for(const ring of [box,porch])for(const hip of [false,true]){
    const tri=prism(ring,-120,781),cap=readCap(tri)
    assert.ok(cap)
    const {walls,roof,fascia}=pitch(tri,cap,{rise:200,hip,overhang:50})
    assert.deepEqual([range(walls,0),range(walls,2)],[range(tri,0),range(tri,2)])
    assert.equal(range(roof,1)[1],781)
    assert.equal(range(walls,1)[0],-120)
    assert.ok(range(walls,1)[1]<=781)
    assert.ok(range(roof,0)[1]===range(tri,0)[1]+50)
    assert.ok(area(roof)>cap.area)
    // Eave boards hang from the rim and never rise above the ridge.
    assert.ok(fascia.length>0&&range(fascia,1)[1]<=781)
    // The highest wall point at each position lies on a roof plane. Lower
    // points occur where a wall diagonal crosses below the ridge.
    const tops=new Map<string,number[]>(),slope=200/(cap.width/2)
    for(let i=0;i<walls.length;i+=3){
      const [x,y,z]=walls.subarray(i,i+3),key=x+','+z
      if(y>(tops.get(key)?.[1]??-Infinity))tops.set(key,[x,y,z])
    }
    for(const [x,top,z] of tops.values()){
      const v=Math.abs(z*cap.dx-x*cap.dz-cap.v),u=Math.abs(x*cap.dx+z*cap.dz-cap.u)
      const y=781-slope*Math.max(v,hip?u-(cap.length-cap.width)/2:0)
      assert.ok(Math.abs(top-y)<2,`${top} is off the roof at ${y}`)
    }
  }
})

test('shared walls stay flush and carry the ridge through a terrace',()=>{
  // Three deep, narrow units. On its own each ridge would follow the depth.
  const units=[-600,0,600].map((x):Ring=>[[x,-450],[x+600,-450],[x+600,450],[x,450]])
  const near=neighbours(units.map((ring,i)=>({id:'u'+i,ring:ring.map(([x,z]):[number,number]=>[x/100,z/100])})),0,0)
  const caps=units.map((ring,i)=>readCap(prism(ring,0,781),near('u'+i)))
  for(const cap of caps)assert.ok(cap&&Math.abs(cap.dx)>.99)
  const middle=caps[1]
  assert.ok(middle)
  const {roof}=pitch(prism(units[1],0,781),middle,{rise:180,hip:false,overhang:50})
  assert.deepEqual(range(roof,0),[0,600])
  assert.deepEqual(range(roof,2),[-500,500])
  const looks=units.map((ring,i)=>dress(house(prism(ring,0,781),10+i,{id:'u'+i}),0,0,near('u'+i)))
  assert.deepEqual(looks[1]?.finish.tint,looks[0]?.finish.tint)
  assert.deepEqual(looks.map(l=>!!l?.roof),looks.map(()=>!!looks[0]?.roof))
})

test('types follow use, storeys and size, and repeat for the same building',()=>{
  const type=(ring:Ring,b:object)=>dress({...house(prism(ring,0,473),7),...b},-16600,3000)?.finish
  const wide:Ring=[[-1500,-500],[1500,-500],[1500,500],[-1500,500]]
  const slab:Ring=[[-3000,-600],[3000,-600],[3000,600],[-3000,600]]
  const shed:Ring=[[-250,-300],[250,-300],[250,300],[-250,300]]
  assert.equal(type(shed,{kind:'small',floors:null,top:3.8})?.kind,'small')
  // The packed city files single-storey homes as small, which has no windows.
  assert.equal(type(box,{kind:'small',floors:1,top:4.73})?.kind,'timber')
  assert.equal(type(slab,{kind:'apartment',floors:2})?.type,'row')
  assert.equal(type(wide,{kind:'modern',floors:8,top:26.3})?.type,'block')
  assert.equal(type(box,{kind:'office'}),undefined)
  assert.deepEqual(type(box,{kind:'timber'}),type(box,{kind:'timber'}))
  const colours=new Set(Array.from({length:60},(_,i)=>dress(house(prism(box,0,781),i*7919),-16600,3000)?.finish.tint?.wall))
  assert.ok(colours.size>5)
})

test('register facts replace the area average for one building',()=>{
  const walls=(register?:readonly [number|null,'brick'|'wood'|null])=>new Set(Array.from({length:80},(_,i)=>{
    const look=dress({...house(prism(box,0,781),i*7919),register,facade:null as string|null},-16600,3000)?.finish
    return `${look?.facade} ${look?.tint?.wall}`
  }))
  assert.ok([...walls([1985,'brick'])].every(w=>w.startsWith('brick')))
  assert.ok([...walls([1985,'wood'])].every(w=>!w.startsWith('brick')))
  // The two periods have separate timber colours.
  const old=walls([1932,'wood']),recent=walls([2018,'wood'])
  assert.ok([...old].every(w=>!recent.has(w)))
  assert.deepEqual(walls([null,null]),walls())
  const row=[0,7,'timber',[0,0,1,0,1,1],'bw1',3,null,2,null,null]
  assert.ok(skylineRow([...row,false,null,[1974,'brick']]))
  assert.ok(!skylineRow([...row,false,null,['1974','brick']]))
})

test('Light and mobile omit shed roofs and eave boards',()=>{
  let sheds=0
  for(let seed=0;seed<40;seed++){
    const shed={...house(prism([[-300,-200],[300,-200],[300,200],[-300,200]],0,380),seed),kind:'small',floors:null,top:3.8}
    if(dress(shed,0,0)?.roof)sheds++
    assert.equal(dress(shed,0,0,undefined,true)?.roof,undefined)
    assert.ok(!dress(house(prism(box,0,781),seed),0,0,undefined,true)?.roof?.fascia.length)
  }
  assert.ok(sheds>10)
})

test('an uneven or already shaped mesh is left alone',()=>{
  const tri=prism(box,0,781)
  tri[1]=700
  assert.equal(readCap(prism(box,700,781)),undefined)
  assert.equal(dress({...house(tri,3),kind:'civic'},0,0),undefined)
})

test('the register grid is complete',()=>{
  for(const rows of [HOUSES,BLOCKS]){
    assert.equal(rows.length,PRIOR_GRID.rows)
    for(const row of rows)assert.match(row,/^[A-Za-z0-3]{84}$/)
  }
})
