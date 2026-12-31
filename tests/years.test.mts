import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FILM,FIRST,TODAY,goneIn,takesAt,yearAt} from '../web/scene/ages/pace.js'
import {plotNumber,slotOf,TILES} from '../web/town/years/cut.js'
import {Plots,cutOf} from '../web/town/years/plots.js'
import {USUAL,yearOf,yearsFor} from '../web/town/years/when.js'
import {treeAt} from '../web/town/years/wood.js'

test('the film goes back to the land and home again without a jump',()=>{
  assert.equal(yearAt(0),TODAY)
  assert.equal(yearAt(FILM),TODAY)
  let lowest=TODAY,turned=false,last=TODAY
  for(let t=0;t<=FILM;t+=1/60){
    const year=yearAt(t)
    assert.ok(year>=FIRST-1e-6&&year<=TODAY+1e-6)
    assert.ok(Math.abs(year-last)<1.6,`${Math.abs(year-last)} years in one picture at ${t.toFixed(2)} s`)
    if(year>last+1e-6)turned=true
    assert.ok(!turned||year>=last-1e-6,'time never turns back a second time')
    last=year
    lowest=Math.min(lowest,year)
    assert.ok(takesAt(t)>=1.5)
  }
  assert.ok(lowest<FIRST+.01)
  assert.equal(takesAt(17.6),1.5,'whatever was moving is finished in the landscape')
  assert.equal(goneIn(TODAY),0)
  assert.equal(goneIn(1990),1)
})

test('a house gets the best year that is known, and no year that means nobody knows',()=>{
  assert.equal(yearOf({id:'a',year:1912,register:[1900]}),1912)
  assert.equal(yearOf({id:'a',register:[1965]}),1965)
  assert.equal(yearOf({id:'a',register:[1900]}),undefined)
  assert.equal(yearOf({id:'a',year:0}),undefined)
  const block={x:0,z:0,size:5000,year:1908},shed={x:20,z:0,size:60,year:undefined},newer={x:12,z:0,size:90,year:1999}
  assert.deepEqual(yearsFor([block,shed,newer]),[1908,1908,1999],'a shed goes with its block and not with the kiosk beside it')
  assert.deepEqual(yearsFor([{x:900,z:0,size:60,year:undefined}],[block]),[USUAL])
})

test('a house goes storey by storey, the roof first',()=>{
  const house={base:4,storey:3,levels:5,top:22}
  let last=Infinity
  for(let done=1;done>=0;done-=.01){
    const cut=cutOf(house,done)
    assert.ok(cut<=last+1e-9)
    last=cut
  }
  assert.ok(cutOf(house,1)>house.top+10,'nothing of a whole house is cut')
  assert.ok(cutOf(house,.99)>=4+5*3,'the roof goes before any storey')
  assert.ok(cutOf(house,0)<-50)
})

/** Two houses of ten metres in one tile, 1908 and 1974. */
const square=(x:number,z:number)=>[[[[x,z],[x+10,z],[x+10,z+10],[x,z+10]]]]
const house=(id:string,x:number,year?:number)=>({id,year,seed:5,base:3,top:21,floors:6,rings:square(x,20)})
const town=()=>{
  const tile={i:-1,k:2,x:-192,z:384,key:'-1_2',buildings:[house('a',-180,1908),house('b',-160,1974),house('c',-140)].map(b=>({...b,rings:b.rings.map(p=>p.map(r=>r.map(([x,z])=>[x,z+384])))}))}
  return new Map([[tile.key,tile as never]])
}
test('every house of a street stands in its year and is gone before it',()=>{
  const plots=new Plots(),slot=slotOf(-1,2)
  assert.ok(slot>=0&&slot<TILES*TILES)
  assert.equal(plots.hold(town(),-150,400),true)
  assert.equal(plots.hold(town(),-150,400),false)
  const known=plots.known.get('-1_2')!
  assert.deepEqual(known.map(h=>h.year),[1908,1974,1974],'the one without a year goes with its neighbour')
  assert.equal(plots.show(TODAY,1.5),0)
  assert.ok(plots.show(1974,1.5)>0)
  assert.equal(plots.show(1950,1.5),0)
  assert.equal(plots.show(1900,30),1,'a slow house shows while the years fly')
  assert.equal(plots.busy[0].house.year,1908)
  assert.equal(plots.show(FIRST,1.5),0)
})

test('walls keep the number of their house and the height of their storeys apart',()=>{
  for(const [n,storey] of [[1,0],[163,1],[254,2.64],[7,3.43],[99,5.25]]){
    const v=plotNumber(n,storey),code=Math.floor(v/256)
    assert.ok(v<=32767)
    assert.equal(v%256,n)
    if(storey>1)assert.ok(Math.abs(2.64+(code-2)*.021-storey)<=.0106)
    else assert.equal(code,storey)
  }
})

test('trees grow where they would, and none in the sea',()=>{
  assert.equal(treeAt(.2,0,.5,.1),undefined)
  assert.equal(treeAt(20,.4,.9,.1),'pine')
  const kinds=new Set<string|undefined>(Array.from({length:50},(_,i)=>treeAt(8,.02,.7,i/50)))
  for(const kind of ['pine','spruce','birch'])assert.ok(kinds.has(kind))
})
