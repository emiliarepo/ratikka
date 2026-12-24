import test from 'node:test'
import assert from 'node:assert/strict'

class Path{
  readonly steps:string[]=[]
  moveTo(x:number,z:number){this.steps.push('m'+x+','+z)}
  lineTo(x:number,z:number){this.steps.push('l'+x+','+z)}
  closePath(){this.steps.push('z')}
}
Object.assign(globalThis,{Path2D:Path,Image:class{src='';decode(){return Promise.resolve()}}})
const {Squares,needed,readSquare}=await import('../web/ui/map/squares.js')

const bounds=[-20480,-20480,20480,20480]
const small={version:1,steps:1,bounds,sea:[[[0,0],[90,0],[0,90]]],layers:{main:[[0,[[10,10],[50,0]],null],[0,[[5000,10],[50,0]],null]],
  street:[],bridge:[],rail:[],water:[],green:[],buildings:[]}}
const index={version:1,square:1024,bounds,sea:[[[0,0],[90,0],[0,90]]],names:[[1,'Kallio',5,5,'suburb']],platforms:[],relief:{bounds,webp:'AA'}}
const piece=(i:number,k:number)=>({version:1,names:[['Katu '+i,i*1024+9,k*1024+9,0,60+i]],layers:{lane:[[[i*1024+8,k*1024+8],[60,0]]]}})
const files:string[]=[]
for(let i=-20;i<20;i++)for(let k=-20;k<20;k++)files.push(`map-${i}-${k}.rc`)
const asked:string[]=[]
let broken='',dropped=''
Object.assign(globalThis,{fetch:async(url:URL,{signal}:{signal?:AbortSignal}={})=>{
  const name=new URL(url).pathname.split('/').at(-1)!
  asked.push(name)
  await new Promise(done=>setTimeout(done))
  signal?.throwIfAborted()
  if(name===broken)return new Response('',{status:404})
  if(name===dropped){dropped='';throw new TypeError('Load failed')}
  const at=/^map-(-?\d+)-(-?\d+)\.rc$/.exec(name)
  return new Response(JSON.stringify(at?piece(+at[1],+at[2]):name==='minimap.rc'?small:index))
}})
const meta={bounds:bounds as [number,number,number,number],cells:[],extras:['minimap.rc','map-index.rc',...files]}
const settle=()=>new Promise(done=>setTimeout(done,150))
const near={x:500,z:500,k:1,w:400,h:700}

test('only the squares in the picture are needed, the middle one first',()=>{
  const all=()=>true
  assert.deepEqual(needed({...near,k:.1},1024,all),[],'far out the small file is enough')
  assert.deepEqual(needed(near,1024,all),['0_0'])
  const more=needed({...near,x:1000},1024,all)
  assert.deepEqual(more.sort(),['0_0','1_0'])
  assert.equal(needed({x:512,z:512,k:.31,w:382*1.35,h:678*1.35},1024,all)[0],'0_0')
  assert(needed({x:512,z:512,k:.31,w:382*1.35,h:678*1.35},1024,all).length<=20)
})

test('a square gives back whole metres and its street names',()=>{
  const {groups,streets}=readSquare({version:1,names:[['Katu',1,2,0,50]],layers:{lane:[[[5,5],[3,0],[0,4]]]}},()=>10),c=new Path()
  assert.equal(streets[0][0],'Katu')
  const {path}=groups.lane
  if(typeof path==='function')path(c as unknown as CanvasRenderingContext2D)
  assert.deepEqual(c.steps,['m5,5','l8,5','l8,9'])
  assert.throws(()=>readSquare({version:1,names:[],layers:{lane:[[[5,5]]]}},()=>1),/Invalid way/)
  assert.throws(()=>readSquare({version:1,names:[],layers:{lane:[[[5,5],[1,null]]]}},()=>1),/Invalid way/)
})

test('a journey over the map keeps only what is in view',async()=>{
  let told=0
  const map=new Squares(meta,()=>told++)
  assert(Squares.has(meta)&&!Squares.has({...meta,extras:['minimap.rc']}))
  assert.equal(map.look(near),undefined)
  await map.open()
  const far=map.look({...near,k:.05})!
  assert(far.groups.main&&!far.groups.lane)
  assert(!asked.some(name=>/^map--?\d/.test(name)),'no square is read before one is needed')
  // The small file fills in until the square is here.
  assert.equal(map.look(near)!.groups.main.length,2)
  await settle()
  assert(told>0)
  const shown=map.look(near)!
  assert.equal(shown.groups.lane.length,1)
  assert.equal(shown.groups.main.length,1,'and then steps back')
  assert.deepEqual(map.streets.map(([name])=>name),['Katu 0'])
  for(let x=0;x<9000;x+=700){map.look({...near,x});await settle()}
  const end=map.look({...near,x:8*1024+500})!
  await settle()
  assert(end.groups.lane.length<=2)
  assert.deepEqual(map.streets.map(([name])=>name),['Katu 8'])
  map.look({...near,k:.05})
  assert.equal(map.streets.length,0,'far out no square stays')
  map.close()
  assert.equal(map.look(near),undefined)
})

test('a square that is missing is asked for once, and the small file stays in its place',async()=>{
  broken='map-0-0.rc'
  const map=new Squares(meta,()=>{})
  await map.open()
  asked.length=0
  for(let i=0;i<3;i++){map.look(near);await settle()}
  assert.equal(asked.filter(name=>name===broken).length,1)
  assert.equal(map.look(near)!.groups.main.length,2)
  map.close()
})

test('the map comes although the connection drops, for the small file and for a square',async t=>{
  t.mock.method(console,'warn',()=>{})
  broken=''
  const map=new Squares(meta,()=>{})
  dropped='minimap.rc'
  await map.open()
  assert.equal(map.look(near)!.groups.main.length,2,'no street is there twice')
  dropped='map-0-0.rc'
  map.look({...near,x:9000});await settle()
  map.look(near)
  await new Promise(done=>setTimeout(done,900))
  assert.equal(map.look(near)!.groups.lane.length,1)
  map.close()
})
