import assert from 'node:assert/strict'
import {test} from 'node:test'
import {AtlasReader,CompactWays,trace} from '../web/ui/map/compact.js'
import {facing,pace,zoomFor} from '../web/ui/map/mini.js'

test('the minimap names the way the player faces',()=>{
  assert.equal(facing(0),'north')
  assert.equal(facing(Math.PI/2),'east')
  assert.equal(facing(-Math.PI/2),'west')
  assert.equal(facing(Math.PI*7/4+.01),'north-west')
  assert.equal(facing(Math.PI*2-.01),'north')
})

test('a faster vehicle sees further, and a short stop keeps the zoom',()=>{
  const speeds=[0,10,17,30].map(v=>zoomFor(v,false,false))
  assert.deepEqual(speeds,[...speeds].sort((a,b)=>b-a))
  assert.equal(new Set(speeds).size,4)
  assert.ok(zoomFor(0,true,false)>speeds[0])
  let speed=0
  for(let t=0;t<20;t+=.2)speed=pace(speed,17,.2)
  const moving=zoomFor(speed,false,false)
  for(let t=0;t<15;t+=.2)speed=pace(speed,0,.2)
  assert.ok(zoomFor(speed,false,false)<zoomFor(0,false,false),'one stop does not zoom all the way in')
  assert.ok(moving<zoomFor(0,false,false))
})

const everywhere=[-32000,-32000,32000,32000] as [number,number,number,number]
function shapes(ways:CompactWays,box=everywhere,kinds=['main','green','sea'],least=0){
  const found:Record<string,number[][]>={}
  ways.near(box,new Set(kinds),(kind,points,from,to)=>{(found[kind]??=[]).push([...points.subarray(from,to)])},least)
  return found
}
const atlas=JSON.stringify({
  version:1,source:'a "quoted" ]}, value',bounds:[-900,-800.5,1000,700],
  sea:[[[0,0],[100,0],[100,-50]]],names:[[1,'Katu [1]',2,3,'x']],
  layers:{
    main:[[1,[[0,0],[1,1],[10,0]],'Tie \\ "]'],[2,[[500,500],[600,500]],null]],
    lane:[[3,[[7,7],[8,8]],null]],
    green:[['hsy:1',[[-20,-20],[-10,-20],[-10,-10]],null]],
  },
  relief:{bounds:[0,0,1,1],png:'A'.repeat(500)},platforms:[],
})

test('the map file gives the same shapes however the network cuts it',()=>{
  const bytes=new TextEncoder().encode(atlas)
  for(const size of [1,7,64,bytes.length]){
    const ways=new CompactWays(),reader=new AtlasReader(ways,{sea:0,main:3,green:0})
    let at=0
    while(!reader.feed(bytes.subarray(at,at+size)))at+=size
    assert.ok(at<atlas.indexOf('relief'),'reading stops after the last kind that is drawn')
    assert.deepEqual(reader.finish(),[-900,-800.5,1000,700])
    assert.deepEqual(shapes(ways),{
      sea:[[0,0,100,0,100,-50]],main:[[0,0,10,0],[500,500,600,500]],green:[[-20,-20,-10,-20,-10,-10]]})
    assert.deepEqual(shapes(ways,[450,450,520,520]),{main:[[500,500,600,500]]})
    assert.equal(shapes(ways,everywhere,['green'],20).green,undefined,'a park too small to see')
  }
})

test('a cut or foreign map file is refused',()=>{
  for(const text of [atlas.slice(0,atlas.indexOf('green')),'{}',atlas.replace('[100,0]','[100]'),atlas.replace('[100,0]','[99999,0]')]){
    assert.throws(()=>{
      const reader=new AtlasReader(new CompactWays(),{sea:0,main:0,green:0})
      reader.feed(new TextEncoder().encode(text))
      reader.finish()
    })
  }
})

test('many shapes and very long ones survive packing',()=>{
  const ways=new CompactWays(),long=Array.from({length:50000},(_,i)=>[i%30000,i%7])
  for(let i=0;i<9000;i++){ways.point(i,0);ways.point(i,9);ways.end('main',0)}
  for(const [x,z] of long)ways.point(x,z)
  ways.end('sea',0)
  ways.point(1,2);ways.point(3,4);ways.end('green',0)
  ways.pack()
  const {main,sea,green}=shapes(ways)
  assert.equal(main.length,9000)
  assert.ok(main.every((way,i)=>way.join()===[i,0,i,9].join()))
  assert.deepEqual(sea,[long.flat()])
  assert.deepEqual(green,[[1,2,3,4]])
})

test('a coast far outside the picture becomes straight and stays whole inside',()=>{
  const drawn:number[][]=[],path={moveTo:(x:number,z:number)=>{drawn.push([x,z])},lineTo:(x:number,z:number)=>{drawn.push([x,z])}}
  const coast=[[-500,0],[-400,30],[-300,-20],[-200,0],[0,0],[10,40],[50,50],[300,60],[400,90],[500,60]]
  const points=Int16Array.from(coast.flat())
  trace(path,points,0,points.length,0,[-100,-100,100,100])
  assert.deepEqual(drawn,[[-500,0],[-200,0],[0,0],[10,40],[50,50],[300,60],[500,60]])
})

test('the small map file stores steps between points',()=>{
  const text=JSON.stringify({version:1,steps:1,bounds:[0,0,99,99],sea:[[[5,5],[10,0],[0,-3]]],
    layers:{main:[[0,[[1,1],[2,3]],null],[0,[[50,50],[-20,1],[-1,-1]],null]]}})
  const ways=new CompactWays(),reader=new AtlasReader(ways,{sea:0,main:0})
  reader.feed(new TextEncoder().encode(text));reader.finish()
  assert.deepEqual(shapes(ways),{sea:[[5,5,15,5,15,2]],main:[[1,1,3,4],[50,50,30,51,29,50]]})
})
