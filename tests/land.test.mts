import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,type DataTexture} from 'three'
import {createLand,dryCells} from '../web/render/land.js'

const flat=(height:number)=>new Int16Array(193**2).fill(height)
const tile=(i:number,k:number,h:Int16Array<ArrayBuffer>)=>({tile:{i,k,h}})
/** The same lookup as the shader. */
function dry({uniforms}:ReturnType<typeof createLand>,x:number,z:number){
  const {data,width}=(uniforms.land.value as DataTexture).image,{x:u,y:v}=uniforms.landFrom.value
  const i=Math.floor(x/3),k=Math.floor(z/3)
  if(i<u||k<v||i>=u+width||k>=v+width||!data)return false
  return data[4*((k&width-1)*width+(i&width-1))]>0
}

test('A cell is dry only when all of its ground is above the sea',()=>{
  const h=flat(300),out=new Uint8Array(64*64)
  dryCells(h,20,out)
  assert.ok(out.every(v=>v===255))
  // One sample on a shared corner wets all four cells around it.
  h[30*193+60]=20
  dryCells(h,20,out)
  assert.deepEqual([...out.keys()].filter(n=>!out[n]),[9*64+19,9*64+20,10*64+19,10*64+20])
  dryCells(flat(-150),20,out)
  assert.ok(out.every(v=>v===0))
})

test('Land follows the eye and the loaded tiles, on both sides of the origin',()=>{
  const land=createLand(.2),active=new Map([['-1_0',tile(-1,0,flat(900))],['0_0',tile(0,0,flat(-200))]])
  land.update({x:5,z:5},active,1,true)
  assert.equal(dry(land,-10,10),true)
  assert.equal(dry(land,10,10),false,'sea bed')
  assert.equal(dry(land,-10,-10),false,'no tile here yet')
  active.set('-1_-1',tile(-1,-1,flat(900)))
  land.update({x:5,z:5},active,2,true)
  assert.equal(dry(land,-10,-10),true)
  // Eight tiles on, the same slots belong to other ground.
  land.update({x:5+8*192,z:5},active,2,true)
  assert.equal(dry(land,-10+8*192,10),false)
  assert.equal(dry(land,-10,10),false)
  land.update({x:5,z:5},active,2,true)
  assert.equal(dry(land,-10,10),true)
  active.delete('-1_0')
  land.update({x:5,z:5},active,3,true)
  assert.equal(dry(land,-10,10),false)
})

test('Nothing is copied while the eye stays in one tile',()=>{
  const land=createLand(.2),active=new Map([['0_0',tile(0,0,flat(500))]])
  land.update({x:5,z:5},active,1,true)
  const {version}=land.uniforms.land.value
  land.update({x:90,z:150},active,1,true)
  land.update({x:90,z:150},active,2,true)
  assert.equal(land.uniforms.land.value.version,version)
})

test('The sea is whole for an eye above the ground',()=>{
  const land=createLand(.2),active=new Map([['0_0',tile(0,0,flat(500))]])
  assert.equal(land.uniforms.underground.value,false)
  land.update({x:5,z:5},active,1,true)
  assert.equal(land.uniforms.underground.value,true)
  // The switch follows the eye at once, also when nothing else has changed.
  land.update({x:5,z:5},active,1,false)
  assert.equal(land.uniforms.underground.value,false)
})

test('water inherits its bed from the bank, while a quay stays deep',()=>{
  const land=createLand(.2),h=flat(34),dim=194,ground=new Uint8Array(dim*dim)
  const {image}=land.uniforms.land.value as DataTexture
  for(const [id,bed] of [[5,[252,0,0]],[4,[0,252,0]],[1,[0,0,252]],[17,[0,0,0]]] as const){
    ground.fill(id)
    land.update({x:1,z:1},new Map([['0_0',{tile:{i:0,k:0,h,ground,dim,factor:1}}]]),id,false)
    assert.deepEqual(Array.from(image.data!.slice(0,4)),[255,...bed])
  }
  land.update({x:1,z:1},new Map(),18,false)
  assert.deepEqual(Array.from(image.data!.slice(0,4)),[0,0,0,0])
})

test('a sealed station spreads the shore over frames and an open exit catches up at once',()=>{
  const land=createLand(.2),eye={x:5,z:5}
  const active=new Map([0,1,2].map(i=>[i+'_0',tile(i,0,flat(500))]))
  const shore=()=>[0,1,2].map(i=>dry(land,i*192+10,10))
  land.update(eye,active,1,true,true)
  assert.deepEqual(shore(),[true,false,false])
  land.update(eye,active,1,true,true)
  assert.deepEqual(shore(),[true,true,false])
  land.update(eye,active,1,true)
  assert.deepEqual(shore(),[true,true,true])
  land.dispose()
})

test('the mirror follows loaded water in front of the eye and fades in after a turn',()=>{
  const land=createLand(.2),camera=new PerspectiveCamera(60,1.6,.1,2000)
  camera.position.set(-470,8,210)
  const sea=tile(-3,0,flat(-160))
  land.update(camera.position,new Map([['-3_0',sea]]),1,false)
  camera.lookAt(-470,8,300)
  assert.equal(land.mirror(camera,0,true),0)
  camera.lookAt(-470,8,0)
  const first=land.mirror(camera,1/60,false)
  assert.ok(first>0&&first<.1)
  for(let i=1;i<60;i++)land.mirror(camera,1/60,false)
  assert.ok(land.mirror(camera,0,false)>.97)
  assert.equal(land.mirror(camera,0,true),1)
  camera.lookAt(-470,8,300)
  const leaving=land.mirror(camera,1/60,false)
  assert.ok(leaving>.9&&leaving<1)
  assert.equal(land.waterInView,false)
  camera.lookAt(-470,8,0)
  camera.position.z=510
  const distance=land.mirror(camera,0,true)
  assert.ok(distance>0&&distance<1)
  land.update(camera.position,new Map(),2,false)
  assert.equal(land.mirror(camera,1/60,false),0)
  land.dispose()
})

test('a newly loaded shore eases into a distant reflection and a hill blocks the sea',()=>{
  const land=createLand(.2),eye=new PerspectiveCamera(55,1,.1,1000)
  eye.position.set(96,10,530)
  const tiles=new Map([['0_0',tile(0,0,flat(-160))]])
  land.update(eye.position,tiles,1,false)
  const far=land.mirror(eye,0,true)
  assert.ok(far>0&&far<1)
  tiles.set('0_1',tile(0,1,flat(-160)))
  land.update(eye.position,tiles,2,false)
  const next=land.mirror(eye,1/30,false)
  assert.ok(next>far&&next<far+.13)
  tiles.set('0_2',tile(0,2,flat(2400)))
  land.update(eye.position,tiles,3,false)
  const behind=land.mirror(eye,1/60,false)
  assert.ok(behind>0&&behind<next)
  for(let i=0;i<120;i++)land.mirror(eye,1/60,false)
  assert.equal(land.mirror(eye,0,false),0)
  assert.equal(land.mirror(eye,0,true),0)
  land.dispose()
})

test('a late mirror refresh fades back in without an extra draw',()=>{
  const land=createLand(.2)
  assert.equal(land.freshness(0,true,false,true),1)
  for(let i=0;i<60;i++)land.freshness(1/60,false,i===0,false)
  const back=land.freshness(1/60,true,false,false)
  assert.ok(back>0&&back<.1)
  for(let i=0;i<60;i++)land.freshness(1/60,false,false,false)
  assert.ok(land.freshness(0,false,false,false)>.97)
  land.dispose()
})

test('shore distance ignores the viewing direction and traffic follows the street survey',()=>{
  const land=createLand(.2),eye={x:-96,y:3,z:96}
  const tiles=new Map([['-1_0',tile(-1,0,flat(-160))],['0_0',tile(0,0,flat(1000))]])
  land.update(eye,tiles,1,false)
  assert.ok(land.surroundings(eye).distance<10)
  assert.ok(land.surroundings({...eye,y:210}).distance>200)
  assert.equal(land.surroundings(eye).density,0)
  const road={...tile(0,0,flat(1000)).tile,dim:194,factor:1,ground:new Uint8Array(194**2).fill(7)}
  tiles.set('0_0',{tile:road})
  land.update(eye,tiles,2,false)
  const at=(x:number)=>land.surroundings({...eye,x})
  assert.ok(at(95).density>at(-95).density)
  assert.ok(Math.abs(at(1).density-at(-1).density)<.03)
  assert.equal(at(180).distance,Math.hypot(160,2.8))
  land.dispose()
})

test('winter ice uses regional shores, excludes bridges and needs loaded water',()=>{
  const land=createLand(.2),eye={x:0,z:0},sea=tile(0,0,flat(-120))
  const active=new Map([['0_0',sea],['-1_0',tile(-1,0,flat(100))]])
  land.update(eye,active,1,false)
  assert.equal(land.iceLevel(64,64,'winter'),undefined)
  const hills=new Uint8Array(80*80*2)
  const region={regional:true,step:8,columns:320,rows:320,bounds:[-1280,-1280,1280,1280] as const,hills}
  land.survey(region,[])
  assert.equal(land.iceLevel(64,64,'winter'),undefined)
  for(let z=0;z<80;z++)for(let x=0;x<80;x++)if(x<40||x>46)hills[(z*80+x)*2]=22
  land.survey(region,[])
  assert.equal(land.iceLevel(64,64,'winter'),.2)
  assert.equal(land.iceLevel(-10,96,'winter'),undefined)
  assert.equal(land.iceLevel(64,64,'summer'),undefined)
  land.survey(region,[],[{x:64,z:64,yaw:Math.PI/2,winterPassage:80}])
  for(const x of [1,64,140])assert.equal(land.iceLevel(x,64,'winter'),undefined)
  land.survey(region,[{way:'deck',kind:'road',a:0,b:192,left:5,right:5,points:[[0,5,64,1,0],[192,5,64,1,0]]}])
  assert.equal(land.iceLevel(64,64,'winter'),undefined)
  assert.equal(land.iceLevel(64,128,'winter'),.2)
  active.delete('0_0')
  land.update(eye,active,2,false)
  assert.equal(land.iceLevel(64,128,'winter'),undefined)
  land.dispose()
})

test('The sea is open where the loaded ground is below it, and as the relief of the region has it elsewhere',()=>{
  const land=createLand(.2),active=new Map([['0_0',tile(0,0,flat(500))],['1_0',tile(1,0,flat(-200))]])
  land.update({x:5,z:5},active,1,false)
  assert.equal(land.open(100,100),false)
  assert.equal(land.open(300,100),true)
  assert.equal(land.open(300,900),false,'unknown')
  // One cell of 48 m: dry in the first column, sea in the second.
  const hills=Uint8Array.from({length:2*4*4},(_,i)=>i%8===0?90:0)
  land.survey({regional:true,hills,step:12,columns:16,rows:16,bounds:[960,960,1140,1140]},[])
  assert.equal(land.open(965,1000),false)
  assert.equal(land.open(1010,1000),true)
  assert.equal(land.open(100,100),false,'the loaded tile still knows better')
})
