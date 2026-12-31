import {levels} from '../web/render/levels.js'
import {calm} from './calm-sky.mjs'
import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Group,Raycaster,Vector3} from 'three'
import {Works,complete} from '../web/core/works.js'
import {CityView,nearbyLandmark} from '../web/scene/city.js'
import {Ground,Levels,hydrate,localSurface,type Tile} from '../web/town/ground/spatial.js'
import {indexMesh,type Mesh} from '../web/core/triangles.js'
import {list} from '../web/core/rc.js'
import {decodeEdges} from '../web/town/ground/edges/index.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {noLand} from './far-land.mjs'

const zeros=(n:number)=>Buffer.alloc(n).toString('base64')
const plain={
  version:1,i:-1,k:2,factor:1,h:zeros(193**2*2),ground:zeros(194**2),
  blocked:zeros(4657),buildings:[],props:[],plants:[[-10,0,390,3,'pine',47]]
}
const ring=[[-2,384],[-1,384],[-1,385]]
const building={id:'b1',rings:[[ring]],tri:zeros(18)}

test('a station prepares only the distinct ground masks that the mesh cannot cut',()=>{
  const bounds:[number,number,number,number]=[-192,192,192,576]
  const flat='if(worldPos.x>5.&&worldPos.x<8.&&worldPos.z>205.&&worldPos.z<211.)discard;'
  const skirt='if(dFdx(worldPos.x)>0.)discard;'
  const kit=terrainKit({bounds},noLand(bounds),calm(),undefined,'',(_x,z)=>z===384?skirt:flat)
  const masks:unknown[]=[]
  complete(kit.entrances({x:0,z:384},10,mesh=>{
    masks.push(mesh.material.maskNode)
    assert.equal(mesh.receiveShadow,true)
    assert.ok(mesh.material.land instanceof DataTexture)
    assert.equal(mesh.material.land.image.width,1)
    mesh.geometry.dispose()
    mesh.material.dispose()
  }))
  const real=kit.create(hydrate({...plain}),0)
  assert.ok(real.material.maskNode)
  assert.equal(masks.length,1)
  assert.equal(masks[0],real.material.maskNode)
})

test('packed centimetres restore the entire grid including a negative height, edge and signed wrap',()=>{
  const {h:old,...tile}=plain
  const stride=Math.ceil(193**2/8),buf=Buffer.alloc(16*stride)
  // At (0,0) delta=-1. At (1,0) delta=+3. At (0,1) delta=-2.
  // The final two deltas +1 and +32767 cross the signed boundary.
  buf[0]=1
  buf[stride]=buf[2*stride]=2
  buf[24]=buf[stride+24]=2
  buf[stride*2-2]=128
  for(let i=1;i<16;i++)buf[(i+1)*stride-1]=1
  const decoded=hydrate({...tile,hPlanes:buf.toString('base64')})
  const expected=new Int16Array(193**2)
  expected.fill(2,0,193)
  expected[0]=-1
  for(let i=193;i<expected.length;i+=193)expected[i]=-3
  expected[expected.length-2]=1
  expected[expected.length-1]=-32768
  assert.deepEqual(decoded.h,expected)
  assert.equal('hPlanes' in decoded,false)
  assert.equal(hydrate({...tile,h:old}).h[0],0)
})

test('an RC tile needs exactly one complete, unambiguous height representation',()=>{
  const {h:old,...tile}=plain
  const count=16*Math.ceil(193**2/8)
  const planes=zeros(count)
  for(const t of [{...plain,hPlanes:planes},{...tile,hPlanes:0},{...tile,hPlanes:null},
    {...tile,hPlanes:zeros(count-1)},{...tile,hPlanes:zeros(count+1)},{...tile,h:old,hPlanes:''}]){
    assert.throws(()=>hydrate(t))
  }
  const bad=Buffer.alloc(count)
  bad[count-1]=2
  assert.throws(()=>hydrate({...tile,hPlanes:bad.toString('base64')}))
})

test('tile hydration retains identity, renderer fields and optional legacy data',()=>{
  const data={...plain,buildings:[{...building}],roads:[[3,[]]]}
  const tile=hydrate(data)
  assert.ok(Object.is(tile,data))
  assert.equal(tile.key,'-1_2')
  assert.equal(tile.edgePixels,null)
  assert.ok(list(tile.roads)&&list(tile.roads[0]))
  assert.equal(tile.roads[0][0],3)
  assert.ok(tile.buildings[0].tri instanceof Int16Array)
  assert.equal(tile.buildings[0].tri.length,9)
  assert.deepEqual(localSurface(tile,-192,384),{x:-192,z:384,y:0,id:0,blocked:false,tile:'-1_2'})
  const ground=new Ground({cells:[tile.key],sea:-1,materials:['grass']},{bridges:[],platforms:[]})
  ground.tiles.set(tile.key,tile)
  assert.equal(ground.identify(-10,390).feature?.id,'seed 47')
})

test('ground beside a slanting wall is walked where it is drawn',()=>{
  // The land north of the line z = 90 + x/3 lies 3 m higher.
  const h=new Int16Array(193**2),moved:number[]=[]
  const line=(x:number)=>90+x/3
  for(let z=0;z<193;z++)for(let x=0;x<193;x++){
    const off=z-line(x),n=z*193+x
    h[n]=(off<=0?500:200)+x
    if(off<=-1||off>=1)continue
    const dz=Math.round(-off*100)+(off<=0?-4:4)
    if(Math.abs(dz)<=100)moved.push(n&255,n>>8,0,dz&255)
  }
  const encoded=(rows:number[])=>Buffer.from(rows).toString('base64')
  const wall=hydrate({...plain,i:0,k:0,plants:[],h:Buffer.from(h.buffer).toString('base64'),shift:encoded(moved)})
  assert.equal(wall.shift?.points.size,moved.length/4)
  const mesh=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),calm()).create(wall,0)
  mesh.updateMatrixWorld()
  const ray=new Raycaster(),down=new Vector3(0,-1,0)
  for(let i=0;i<400;i++){
    const x=5+i*.4517%180,z=line(x)+(i*.6180339%1-.5)*5
    ray.set(new Vector3(x,20,z),down)
    const drawn=ray.intersectObject(mesh)[0].point.y
    assert.ok(Math.abs(localSurface(wall,x,z).y-drawn)<1e-3,`${x} ${z}`)
  }
  for(const level of [1,2] as const){
    const far=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),calm()).create(wall,level)
    far.updateMatrixWorld()
    // Nothing of the high ground stands in front of the wall, nor is there a gap.
    for(let i=0;i<600;i++){
      const x=5+i*.4517%180,off=(i*.6180339%1-.5)*16,z=line(x)+off
      ray.set(new Vector3(x,20,z),down)
      const drawn=ray.intersectObject(far)[0].point.y,height=localSurface(wall,x,z).y
      if(Math.abs(off)>.1)assert.ok(Math.abs(drawn-height)<.02,`level ${level}: ${x} ${z} is ${drawn}, not ${height}`)
    }
    assert.ok(far.geometry.index!.count<[0,1.2,2.2][level]*6*(192/[1,2,4][level])**2)
  }
  for(const shift of ['',5,encoded([1,2,3]),encoded([255,255,0,0]),encoded([0,0,101,0])])
    assert.throws(()=>hydrate({...plain,shift}),/shift/)
})

test('malformed tile payloads fail at ingress',()=>{
  for(const patch of [
    {version:2},{i:.5},{factor:0},{h:zeros(3)},{ground:''},{blocked:zeros(4656)},
    {edges:42},{edges:'AQ=='},{walls:[['b1',[[]]]]},{walls:[['b1',[[...ring,[null,0]]]]]},
    {buildings:[{...building,tri:zeros(16)}]},{buildings:[{...building,rings:[1]}]},
    {plants:[[0,1,2,null,'pine',3]]},{props:[['zebra',0,1,2,3,4,null]]}
  ])assert.throws(()=>hydrate({...plain,...patch}),/RC/)
  assert.throws(()=>hydrate(null),/RC/)
})

test('edge decoder rejects truncated runs and trailing bytes',()=>{
  const n=578**2, ground=new Uint8Array(n), encoded:number[]=[]
  for(let channel=0;channel<2;channel++)
    for(let i=0;i<n;i+=256)encoded.push(0,Math.min(n-i,256)-1)
  const decode=(bytes:number[])=>decodeEdges({ground,factor:3,edges:Uint8Array.from(bytes)})
  assert.equal(decode(encoded)?.data.length,n*4)
  assert.throws(()=>decode(encoded.slice(0,-1)),/edge run/)
  assert.throws(()=>decode([...encoded,0]),/edge length/)

  // Off-route factor=1 tiles decode identically (194x194 grid)
  const n1=194**2, ground1=new Uint8Array(n1), enc1:number[]=[]
  for(let channel=0;channel<2;channel++)
    for(let i=0;i<n1;i+=256)enc1.push(0,Math.min(n1-i,256)-1)
  const dec1=decodeEdges({ground:ground1,factor:1,edges:Uint8Array.from(enc1)})
  assert.equal(dec1?.width,194)
  assert.equal(dec1?.data.length,n1*4)
})

test('the picture of the edges goes once it is uploaded, and opens again when it is read',async()=>{
  const {edgePicture}=await import('../web/town/ground/terrain.js')
  const n=194**2,ground=new Uint8Array(n),packed:number[]=[]
  for(let channel=0;channel<2;channel++)for(let i=0;i<n;i+=256)packed.push(channel+i%7,Math.min(n-i,256)-1)
  const edges=Uint8Array.from(packed),edgePixels=decodeEdges({factor:1,edges,ground})
  const tile={x:0,z:0,ground,dim:194,factor:1,edges,edgePixels},map=edgePicture(tile)
  assert.ok(map&&edgePixels)
  const image=map.image as unknown as {data:Uint8Array,held:number,width:number}
  assert.equal(image.data,edgePixels.data)
  assert.deepEqual([image.width,image.held],[194,n*4])
  map.onUpdate?.(map)
  assert.deepEqual([image.held,tile.edgePixels],[0,null])
  assert.deepEqual(image.data,edgePixels.data)
  assert.equal(image.data,image.data)
  const again=edgePicture(tile)
  assert.deepEqual((again?.image as unknown as {data:Uint8Array}).data,edgePixels.data)
  assert.equal(edgePicture({...tile,edges:undefined}),null)
})

test('stacked triangles select the nearest level and retain feature IDs',()=>{
  const face=(y:number):Mesh['faces'][number]=>[6,'way-'+y,[0,y,0,16,y,0,0,y,16]]
  const mesh={faces:[face(2),face(8)]}
  const pick=indexMesh(mesh)
  assert.equal(pick(9,1)?.featureId,'way-8')
  assert.equal(pick(9,1,3)?.featureId,'way-2')
  assert.equal(pick(9,9,3),null)
  const crossing={...mesh,way:'way',outline:[[0,0],[16,0],[0,16]],rim:[],
    meshLevels:true,axis:[0,0,1,0,16,2,2,0]}
  const levels=new Levels({bridges:[],platforms:[],crossings:[crossing]})
  assert.equal(levels.secondary(9,1,3)?.featureId,'way-2')
  assert.equal(levels.secondary(9,1,5),null)
  crossing.faces[1][2].pop()
  assert.throws(()=>new Levels({bridges:[],platforms:[],crossings:[crossing]}),/geometry/)
  assert.throws(()=>new Ground({cells:[null]},{bridges:[],platforms:[]}),/metadata/)
})

test('long roofs use full centimetre offsets without overflowing short coordinates',()=>{
  const values=[-24938,283,-1390,38131,283,-1330,38131,1980,-1330]
  const tri=Buffer.from(new Int32Array(values).buffer).toString('base64')
  const tile=hydrate({...plain,buildings:[{...building,wide:true,tri}]})
  assert.ok(tile.buildings[0].tri instanceof Int32Array)
  assert.deepEqual([...tile.buildings[0].tri],values)
  for(const wide of [1,'true',null]){
    assert.throws(()=>hydrate({...plain,buildings:[{...building,wide,tri}]}))
  }
})

function streamingCity(mobile:boolean){
  const cells:string[]=[]
  for(let i=-5;i<=15;i++)for(let k=-5;k<=5;k++)cells.push(i+'_'+k)
  const ground=new Ground({cells,sea:-1,materials:['grass']},{bridges:[],platforms:[]})
  const disposed:string[]=[],skyline:number[]=[]
  const view:CityView=Object.assign(Object.create(CityView.prototype),{
    ground,level:levels[mobile?1:3],travel:{x:0,z:0},fast:false,skipped:0,fit:{},scenery:[],landmarks:[],generation:0,changed:0,stepCount:0,budget:{tiles:0,peak:0},
    active:new Map(),pending:new Map(),loaded:new Map(),failed:new Set(),unready:new Map(),
    reader:{async read(key:string){
      const [i,k]=key.split('_').map(Number)
      return hydrate({...plain,i,k,plants:[]})
    }},
    layers:{terrain:new Group()},buildings:{*steps(){return null}},
    terminus:{prepare(){}},university:{prepare(){}},flora:{async ready(){}},
    hills:{update(_reach:number,x:number){skyline.push(x)}},horizon:{async ready(){},update(){},pump(){},flush(){},hide(){},fell(){}},
    terrain:{mark(){},cull(){},prepare(){},arrived:()=>false,async ready(){},*shape(){},create(tile:Tile){
      const field=new Group()
      field.userData.dispose=()=>disposed.push(tile.key)
      return field
    }},
  })
  return {view,ground,disposed,skyline}
}

test('the first open selection rebuilds the skyline after moving underground',()=>{
  const {view,skyline}=streamingCity(false)
  view.select(0,0)
  view.select(570,0,1,0,Infinity,false,true)
  view.select(590,0,1,0,Infinity,false,true)
  assert.deepEqual(skyline,[0])
  view.select(590,0)
  assert.deepEqual(skyline,[0,590])
})

test('mobile tile reads wait for rendering and fast travel releases old ground',async()=>{
  const {view,ground,disposed}=streamingCity(true)
  view.select(0,0,1,0)
  assert.equal(view.pending.size,2)
  await Promise.all(view.pending.values())
  assert.equal(view.loaded.size,2)
  assert.equal(view.pending.size,0)
  view.process(Infinity)
  assert.equal(ground.tiles.size,1)
  assert.equal(view.pending.size,1)
  const oldKeys=[...ground.tiles.keys()]
  await view.prepare({x:1920,z:0,tx:1,tz:0},undefined,true)
  assert.deepEqual(disposed,oldKeys)
  assert.equal(ground.tiles.size,9)
  assert.equal(view.loaded.size,0)
  assert.equal(view.pending.size,0)
  assert.ok([...ground.tiles.keys()].every(key=>view.desired.has(key)))
  for(const x of [1869,1971])for(const z of [-51,51])assert.ok(ground.spawn(x,z,1))
})

test('desktop keeps eight parallel reads and the full selection',async()=>{
  const {view,ground}=streamingCity(false)
  view.select(0,0,1,0)
  assert.equal(view.pending.size,8)
  await Promise.all(view.pending.values())
  assert.equal(view.loaded.size,8)
  assert.equal(view.pending.size,0)
  view.process()
  assert.equal(ground.tiles.size,1)
  assert.equal(view.loaded.size,7)
  assert.equal(view.pending.size,1)
  await view.prepare({x:0,z:0,tx:1,tz:0},undefined,true)
  assert.ok(ground.tiles.size>9)
})

test('moving on mobile keeps the street and evicts the trailing scenery',async()=>{
  for(const [quality,limit] of [[0,9],[1,16]] as const){
    const {view,ground,disposed}=streamingCity(true)
    view.level=levels[quality+1]
    for(let x=0;x<=768;x+=48){
      await view.prepare({x,z:672,tx:1,tz:0},undefined,true)
      assert.ok(ground.tiles.size<=limit)
      assert.equal(view.layers.terrain.children.length,ground.tiles.size)
      for(const [dx,dz] of [[-110,0],[110,0],[0,-110],[0,110],[-80,80],[80,-80]]){
        assert.ok(ground.spawn(x+dx,672+dz,1))
      }
    }
    assert.ok(disposed.includes('0_3'))
    assert.ok(!ground.tiles.has('0_3'))
  }
})

/** Lets one tile arrive while its shaders are missing, and writes down what becomes of the ground and the distant view. */
async function newTile(eye:number){
  const {view}=streamingCity(true),marked:string[]=[],hidden:string[]=[],shaders={ready:false}
  view.hold={able:()=>true,ready:()=>shaders.ready}
  view.terrain.mark=(tile,on)=>void marked.push(tile.i+'_'+tile.k+on)
  view.horizon.hide=key=>void hidden.push(key)
  Object.assign(view.terrain,{distant:new Group()})
  view.select(0,0,1,0)
  await Promise.all(view.pending.values())
  view.origin.x=eye
  view.process()
  return {view,marked,hidden,shaders,first:[...view.active.keys()][0]}
}

test('the distant view stays until a new tile can be drawn',async()=>{
  const {view,marked,hidden,shaders,first}=await newTile(3000)
  assert.deepEqual([marked,hidden],[[],[]])
  shaders.ready=true
  await Promise.all(view.pending.values())
  view.process()
  assert.deepEqual(hidden,[...view.active.keys()])
  assert.equal(marked[0],first+'true')
  assert.equal(marked.length,2)
})

test('ground near the player is there at once, and the distant houses wait for the new ones',async()=>{
  const {view,marked,hidden,shaders,first}=await newTile(0)
  assert.deepEqual([marked,hidden],[[first+'true'],[]])
  shaders.ready=true
  await Promise.all(view.pending.values())
  view.process()
  assert.deepEqual(hidden,[...view.active.keys()])
  assert.equal(marked.length,2,'each ground is laid once')
})

/** One tile that takes ten steps of 2 ms, on a clock that only building moves. */
async function slowTile(t:TestContext,distance:number,mobile:boolean){
  const {view,ground,disposed}=streamingCity(mobile),clock={now:0,steps:0},dropped:string[]=[]
  t.mock.method(performance,'now',()=>clock.now)
  Object.assign(view,{pump(){},loadQueue:[],landmarks:[],origin:{x:0,z:0}})
  view.customTile=function*(tile){
    for(let i=0;i<10;i++){clock.now+=2;clock.steps++;yield}
    const props=new Group()
    props.userData.dispose=()=>dropped.push(tile.key)
    return props
  }
  view.layers.objects=new Group()
  const key='3_0',tile=hydrate({...plain,i:3,k:0,plants:[]})
  const ask=(level:0|1|2,of=key,at=distance)=>{view.renderQueue=[{key:of,distance:at,level,score:at}]}
  view.loaded.set(key,tile)
  ask(1)
  /** Pictures until the tile stands at this level, and the longest of them. */
  const pictures=(level:number)=>{
    let n=0,longest=0
    while(view.active.get(key)?.level!==level&&n<50){
      const start=clock.now
      view.process()
      n++
      longest=Math.max(longest,clock.now-start)
    }
    return {n,longest}
  }
  return {view,ground,disposed,clock,dropped,key,tile,ask,pictures}
}

for(const mobile of [true,false])test('a tile far away is built over several pictures'+(mobile?' on a phone':''),async t=>{
  const {view,ground,disposed,clock,key,ask,pictures}=await slowTile(t,150,mobile)
  view.process()
  assert.equal(ground.tiles.size,0)
  assert.equal(view.busy,false,'shadows and mirrors go on meanwhile')
  assert.equal(view.renderQueue.length,1)
  const {n,longest}=pictures(1)
  assert.ok(n>=3&&longest<=4,`${n} pictures, ${longest} ms`)
  assert.equal(clock.steps,10,'nothing is built twice')
  assert.ok(view.busy&&ground.tiles.has(key)&&!view.loaded.size&&!view.renderQueue.length)
  const old=view.active.get(key)
  ask(0)
  view.process()
  assert.equal(view.active.get(key),old,'the old tile stays')
  assert.ok(old?.field.parent&&old.props?.parent&&!disposed.length)
  pictures(0)
  assert.ok(!old?.field.parent&&!old?.props?.parent)
  assert.deepEqual(disposed,[key])
})

test('a street directly above a sealed platform builds in steps until the exit',async t=>{
  const {view,ground,clock}=await slowTile(t,20,true)
  const eye=new Vector3(3*192+10,-20,10)
  assert.equal(view.cover(eye),-Infinity)
  assert.ok(view.cover(eye,true)>10)
  view.process(undefined,true)
  assert.ok(clock.steps>0&&clock.steps<10)
  assert.equal(ground.tiles.size,0)
  view.process()
  assert.equal(ground.tiles.size,1)
  assert.equal(view.cover(eye),view.cover(eye,true))
  assert.equal(clock.steps,10)
})

test('a warming station finishes the first nearby batch under the cover and leaves distant streets for later',async t=>{
  const {view,key,clock}=await slowTile(t,20,true)
  view.loaded.set('4_0',hydrate({...plain,i:4,k:0,plants:[]}))
  view.renderQueue.push({key:'4_0',distance:150,level:1,score:150})
  await view.prepareMouth()
  assert.equal(clock.steps,10)
  assert.ok(view.active.has(key))
  assert.ok(!view.active.has('4_0'))
})

test('missing ground beside the player does not wait',async t=>{
  const {view,ground}=await slowTile(t,20,true)
  view.process()
  assert.equal(ground.tiles.size,1)
})

test('a tile that nobody wants any more is dropped, and one that is begun goes first',async t=>{
  const {view,clock,key,dropped}=await slowTile(t,150,true)
  view.process()
  const begun=clock.steps
  // A new selection puts another tile before it.
  view.loaded.set('4_0',hydrate({...plain,i:4,k:0,plants:[]}))
  view.renderQueue=[{key:'4_0',distance:140,level:1,score:140},...view.renderQueue]
  view.process()
  assert.equal(view.renderQueue[0].key,key)
  assert.ok(clock.steps>begun)
  view.renderQueue=[]
  view.process()
  assert.equal(view.active.size,0)
  assert.deepEqual(dropped,[])
})

test('a tile that fails is let go, and the next try starts from the beginning',async t=>{
  const {view,clock,key,dropped,pictures}=await slowTile(t,150,true),{create}=view.terrain
  view.terrain.create=()=>{throw Error('no ground')}
  assert.throws(()=>{for(let i=0;i<20;i++)view.process()},/no ground/)
  assert.deepEqual(dropped,[key],'what was made is let go')
  assert.equal(view.active.size,0)
  assert.equal(view.renderQueue.length,1,'it is still wanted')
  view.terrain.create=create
  const before=clock.steps
  assert.ok(pictures(1).n>=3)
  assert.equal(clock.steps-before,10,'all steps again')
  assert.equal(view.active.size,1)
})

test('without a limit the whole queue is built',async t=>{
  const {view}=await slowTile(t,150,true)
  view.level=levels[3]
  view.loaded.set('4_0',hydrate({...plain,i:4,k:0,plants:[]}))
  view.renderQueue=[...view.renderQueue,{key:'4_0',distance:340,level:1,score:340}]
  view.process(Infinity)
  assert.equal(view.active.size,2)
})

test('crossing collision indexes follow the walker and rebuild on return',()=>{
  const crossings=Array.from({length:12},(_,i)=>{
    const x=i*100
    return {way:String(i),outline:[[x,0],[x+10,0],[x,10]],rim:[],
      meshLevels:true,axis:[x,0,1,0,10,2,2,0],
      faces:[[6,'deck-'+i,[x,2,0,x+10,2,0,x,2,10]]]}
  })
  const levels=new Levels({bridges:[],platforms:[],crossings})
  assert.equal(levels.secondary(9,9),null)
  assert.equal(levels.meshLevels.size,0)
  for(const i of [...crossings.keys(),0]){
    assert.equal(levels.secondary(i*100+2,2,2)?.featureId,'deck-'+i)
    assert.ok(levels.meshLevels.size<=8)
  }
})

test('neighbouring landmarks finish on separate frames and attach only at the old distance',()=>{
  let t=0
  const work=new Works(()=>t)
  const log:string[]=[]
  const site=(name:string)=>nearbyLandmark(work,function*(){
    log.push(name)
    t+=4
    yield
    return {group:new Group(),dispose(){log.push('drop '+name)}}
  })
  const hall=site('hall'),ring=site('ring')
  hall.select(100)
  ring.select(84)
  work.run(3,1)
  assert.deepEqual(log,['ring'])
  work.run(3,1)
  assert.deepEqual(log,['ring'])
  work.run(3,1)
  work.run(3,1)
  assert.deepEqual(log,['ring','hall'])
  assert.equal(hall.group.children.length+ring.group.children.length,0)
  hall.select(60)
  ring.select(60)
  assert.equal(hall.group.children.length+ring.group.children.length,2)
  hall.select(210)
  hall.select(10)
  assert.deepEqual(log,['ring','hall','drop hall','hall'])
  assert.equal(hall.group.children.length,1)
  ring.dispose()
  ring.select(90)
  work.run(3,1)
  ring.select(210)
  assert.equal(ring.group.children.length,0)
  assert.ok(work.idle)
})

test('a jump underground leaves the landmark in the queue until the street is visible',()=>{
  let t=0
  const work=new Works(()=>t)
  const hall=nearbyLandmark(work,function*(){
    t+=4
    yield
    return {group:new Group(),dispose(){}}
  })
  hall.select(0,false,true)
  assert.equal(t,0)
  work.run(3,1)
  assert.equal(t,4)
  assert.equal(hall.group.children.length,0)
  hall.select(0)
  assert.equal(hall.group.children.length,1)
  assert.equal(t,4)
  assert.ok(work.idle)
})

test('the ground ends at each side of a wall at all three detail levels',()=>{
  const n=2*(192*20+20)
  // Two cuts share the diagonal at (20.5,20.5). The east shelf is 2 m higher.
  const splitGround=[
    [n,20,20,0,20,21,0,20.5,20.5,0, 20,20,0,20.5,20.5,0,20.5,20,0, 20.5,20,2,20.5,20.5,2,21,20,2],
    [n+1,20,21,0,20.5,21,0,20.5,20.5,0, 20.5,21,2,21,21,2,21,20,2, 20.5,21,2,21,20,2,20.5,20.5,2]
  ]
  const tile=hydrate({...plain,i:0,k:0,plants:[],splitGround})
  const kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),calm())
  for(const level of [0,1,2] as const){
    const mesh=kit.create(tile,level)
    mesh.updateMatrixWorld()
    for(const z of [20.1,20.8])for(const x of [20.49,20.51]){
      const ray=new Raycaster(new Vector3(x,10,z),new Vector3(0,-1,0))
      const expected=x<20.5?0:2
      assert.equal(localSurface(tile,x,z).y,expected)
      assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y-expected)<1e-5)
    }
    mesh.geometry.dispose()
  }
  for(const bad of [[splitGround[0],splitGround[0]],[[n,1,2,3]],[[n,0,0,1,0,1,1,1,0,1]]])
    assert.throws(()=>hydrate({...plain,splitGround:bad}))
})
