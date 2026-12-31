import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Texture,Vector3,type Material} from 'three'
import {flag,number} from '../web/render/gpu/nodes.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {createSky} from '../web/render/weather.js'
import {createFacade} from '../web/town/buildings/facade.js'
import {createGround} from '../web/town/ground/shader.js'
import {uniformsOf} from './fixtures/shader-uniforms.mjs'
import {FILM,FIRST,TODAY,goneIn,takesAt,yearAt} from '../web/scene/ages/pace.js'
import {houses,plotNumber,plots,slotOf,TILES} from '../web/render/standing.js'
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

const {u}=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})
/** The pictures that the ground and a wall read at a step, at their corners and in their pixels. */
function pictures(step:number){
  const before=levels.indexOf(initialLevel)
  startGraphics(step)
  try{
    const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)}).near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},new Texture(),false)
    const read=(kind:Material,part:'vertex'|'fragment',extra?:string[])=>new Set(uniformsOf(kind,part,extra).flatMap(node=>node&&'value' in node&&node.value instanceof Texture?[node.value]:[]))
    const wall=createFacade(u,u.grains.value,true,true)(new Texture())
    return {ground:{corner:read(ground,'vertex'),pixel:read(ground,'fragment')},wall:{corner:read(wall,'vertex',['plot']),pixel:read(wall,'fragment',['plot'])}}
  }finally{startGraphics(before)}
}
// A card that is asked for more than 16 pictures in a pixel draws nothing at all, and the sun map and the light of the street need some of them.
test('the years look up houses at the corners of the ground and of walls, never in a pixel',()=>{
  const {ground,wall}=pictures(5)
  assert.ok(ground.corner.has(plots.value)&&ground.corner.has(houses.value))
  assert.ok(wall.corner.has(houses.value))
  for(const {pixel} of [ground,wall])assert.ok(!pixel.has(plots.value)&&!pixel.has(houses.value))
})
test('a step without the film has none of it in its shaders',()=>{
  for(const {corner,pixel} of Object.values(pictures(levels.findLastIndex(level=>level.passes<2))))for(const read of [corner,pixel])assert.ok(!read.has(plots.value)&&!read.has(houses.value))
})
